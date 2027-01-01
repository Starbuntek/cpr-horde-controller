/* Ręcznie oznaczone trasy patroli NPC na planszy Foundry. */
import {shortestPaths,center,overlaps} from './planner.mjs';
import {pointInTile} from './zones.mjs';
import {movementFacing,normalizeRotation} from './playback.mjs';
import {patrolTrialSpec,patrolTrialChoices} from './patrol-journal.mjs';
export function routeName(raw){const name=String(raw??'').trim();if(!name||name.length>40)throw new Error('Nazwa trasy: od 1 do 40 znaków.');return name;}
export const patrolWeight=value=>value===undefined||value===null||value===''||!Number.isFinite(Number(value))?3:Math.max(0,Math.min(5,Math.round(Number(value))));
export const regularRoutes=routes=>new Map([...routes].map(([name,points])=>[name,points.filter(p=>patrolWeight(p.weight)>0)]).filter(([,points])=>points.length));
export function collectRoutes(tiles,namespace){
  const routes=new Map();
  for(const tile of tiles){
    const d=tile.document,flag=d.getFlag(namespace,'patrolPoint');
    if(!flag?.route||!Number.isFinite(flag.order))continue;
    const p={id:d.id??tile.id,route:flag.route,order:flag.order,weight:patrolWeight(flag.weight),point:{x:d.x+d.width/2,y:d.y+d.height/2},contains:point=>pointInTile(point,d),stamp:[d.x,d.y,d.width,d.height,d.rotation]};
    if(!routes.has(p.route))routes.set(p.route,[]);routes.get(p.route).push(p);
  }
  for(const points of routes.values())points.sort((a,b)=>a.order-b.order||String(a.id).localeCompare(String(b.id)));
  return routes;
}
// Routine patrol on a flat virtual RPG board. No Tile documents are created.
export const regionPatrolRoute='Regiony RPG';
export function collectRegionPatrolRoutes(regions,namespace,walls=[]){
  const doorways=Array.from(walls??[]).filter(w=>w.door===1&&Array.isArray(w.c)&&w.c.length===4&&w.c.every(Number.isFinite)).map(w=>({x:(w.c[0]+w.c[2])/2,y:(w.c[1]+w.c[3])/2}));
  const points=[];
  for(const r of regions){
    const d=r.document,id=d?.id??r.id,point=r.center;
    if(!id||!point||![point.x,point.y].every(Number.isFinite)||typeof r.testPoint!=='function')continue;
    if(d?.getFlag?.(namespace,'generatedRegion')!==true&&!['area','room'].includes(d?.getFlag?.(namespace,'retreatZone')))continue;
    points.push({id:'region-board:'+id,name:String(d.name??'Region'),route:regionPatrolRoute,regionWaypoint:true,doorways,weight:3,point:{x:point.x,y:point.y},contains:p=>r.testPoint(p,0),stamp:[d.shapes,d.elevation,d.name]});
  }
  points.sort((a,b)=>a.id.localeCompare(b.id));
  points.forEach((p,i)=>{p.order=i+1;});
  return points.length?new Map([[regionPatrolRoute,points]]):new Map();
}
const closest=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const pointReached=(p,pos,step,tolerance=0)=>p.contains(pos)||(tolerance>0&&closest(p.point,pos)<=tolerance*step+1e-6);
export function pickPoint(choices,token,point,step,tolerance=0,cap=Infinity,random=Math.random,within=()=>true){
  const inside=choices.filter(c=>{const p=center({...token,...c});return within(p)&&pointReached(point,p,step,tolerance);});
  if(!inside.length)return null;
  // RPG region waypoints use a walkable grid cell near the geometric center,
  // rather than ending the leg immediately at the first square inside a room.
  if(point.regionWaypoint){
    const saved=token.regionWaypoint;
    if(saved?.id===point.id){const exact=inside.find(c=>c.x===saved.x&&c.y===saved.y);if(exact)return exact;}
    const pool=patrolTrialChoices(inside,patrolTrialSpec(token,point));
    const options=pool.sort((a,b)=>closest(center({...token,...a}),point.point)-closest(center({...token,...b}),point.point)||a.path.length-b.path.length||a.x-b.x||a.y-b.y);
    // Every reachable cell inside this fictional board region is eligible.
    // The center has more weight, but cells near the edge remain possible.
    const weights=options.map(c=>{
      const pos=center({...token,...c}),centerWeight=1/(1+closest(pos,point.point)/Math.max(1,step))**2;
      // Ordinary Foundry door markers can also be narrative stopping points.
      // Candidate cells have already passed the board's movement and region checks.
      const byDoor=(point.doorways??[]).some(d=>closest(pos,d)<=.8*step);
      return Math.max(centerWeight,byDoor?.5:0);
    });
    let draw=Math.max(0,Math.min(.999999999,Number(random())||0))*weights.reduce((a,b)=>a+b,0);
    for(let i=0;i<options.length;i++){draw-=weights[i];if(draw<0)return options[i];}
    return options.at(-1);
  }
  if(!tolerance)return inside.sort((a,b)=>a.path.length-b.path.length||closest(center({...token,...a}),point.point)-closest(center({...token,...b}),point.point))[0];
  const reachable=inside.filter(c=>c.path.length<=cap),pool=reachable.length?reachable:inside;
  const moving=pool.filter(c=>c.path.length>0),options=moving.length?moving:pool;
  const index=Math.max(0,Math.min(options.length-1,Math.floor(random()*options.length)));
  return options[index];
}
function nextPoint(points,cursor,pos,step,tolerance){
  let i=points.findIndex(p=>p.id===cursor);
  const knownCursor=i>=0;
  if(i<0){i=0;for(let j=1;j<points.length;j++)if(closest(points[j].point,pos)<closest(points[i].point,pos))i=j;}
  if(points.length>1&&(!points[i].regionWaypoint||!knownCursor)&&pointReached(points[i],pos,step,tolerance))i=(i+1)%points.length;
  return {point:points[i],next:points[(i+1)%points.length]};
}
export function planPatrol({members,routes,obstacles,step,budget,bounds,canStep,doorAtStep=()=>null,tolerance=0,random=Math.random}){
  const occupied=new Map(obstacles.map(o=>[o.id,o])),claimed=new Set(),result=[];
  for(const token of [...members].sort((a,b)=>String(a.id).localeCompare(String(b.id)))){
    const points=(routes.get(token.route)??[]).filter(p=>patrolWeight(p.weight)>0);if(!points.length)continue;
    const cap=Number.isInteger(token.budget)?Math.min(24,Math.max(0,token.budget)):budget;
    let {point,next}=nextPoint(points,token.cursor,center(token),step,tolerance);
    const horizon=cap?Math.min(64,Math.max(20,4*cap)):0;
    const choices=shortestPaths(token,step,horizon,(from,to)=>{
      const p={...token,...to};
      if(p.x<bounds.x||p.y<bounds.y||p.x+p.w>bounds.x+bounds.w||p.y+p.h>bounds.y+bounds.h)return false;
      if([...occupied.values()].some(o=>o.id!==token.id&&overlaps(p,o)))return false;
      return canStep(token,from,to);
    });
    // Zwykła kolejność na planszy RPG: omijamy zajęte lub niedostępne
    // punkty, nie zmieniamy wag trasy ani nie analizujemy zagrożenia.
    const startIndex=points.indexOf(point);
    const ordered=[...points.slice(startIndex),...points.slice(0,startIndex)];
    let direct=null;
    if(cap>0){
      for(const candidate of ordered){
        if(claimed.has(candidate.id)||(!candidate.regionWaypoint&&pointReached(candidate,center(token),step,tolerance)))continue;
        const path=pickPoint(choices,token,candidate,step,tolerance,cap,random);
        if(!path?.path.length)continue;
        point=candidate;next=points[(points.indexOf(point)+1)%points.length];direct=path;break;
      }
    }
    // Jeśli punktów jest mniej niż NPC, nadal można podążać trasą,
    // ale żaden token nie może wejść na zajęte pole.
    if(!direct)direct=pickPoint(choices,token,point,step,tolerance,cap,random);
    const possible=choices.filter(c=>c.path.length<=cap);
    const best=direct??possible.sort((a,b)=>closest(center({...token,...a}),point.point)-closest(center({...token,...b}),point.point)||a.path.length-b.path.length)[0];
    if(best.path.length)claimed.add(point.id);
    let path=best.path.slice(0,cap),door=null,doorTo=null;
    // On the virtual board an unlocked closed door is a separate interaction.
    // Stop before crossing, preserve the waypoint, and reserve the real endpoint.
    for(let i=0;i<path.length;i++){
      const candidate=doorAtStep(token,path[i-1]??token,path[i]);
      if(candidate){door=candidate;doorTo=path[i];path=path.slice(0,i);break;}
    }
    const end=path.at(-1)??{x:token.x,y:token.y};
    const arrived=!door&&(point.regionWaypoint?Boolean(direct&&path.length===direct.path.length):pointReached(point,center({...token,...end}),step,tolerance));
    occupied.set(token.id,{...token,...end});
    const trial=direct&&patrolTrialSpec(token,point);
    const prior=token.patrolActiveTrial;
    const shared=trial?.shared,borrowed=shared&&direct.x===shared.best.x&&direct.y===shared.best.y;
    const gameTrial=trial?(prior?.targetId===`patrol:${point.id}`&&prior.trial?.stamp===trial.stamp&&prior.trial.end.x===direct.x&&prior.trial.end.y===direct.y&&prior.trial.end.elevation===(token.elevation??0)?prior.trial:{stamp:trial.stamp,boardStamp:trial.boardStamp,end:{x:direct.x,y:direct.y,elevation:token.elevation??0},...(borrowed?{borrowedFrom:shared.name}:{})}):null;
    result.push({id:token.id,name:token.name,start:{x:token.x,y:token.y},end,path,budget:cap,...(gameTrial?{gameTrial}:{}),...(door?{doorId:door.id,doorTo}:{}),targetId:`patrol:${point.id}`,targetName:point.name??`${token.route} · pkt ${point.order}`,mode:'patrol',adjacent:false,arrived,patrolCursor:arrived?next.id:point.id,...(point.regionWaypoint?{regionWaypointAfter:!arrived&&direct?{id:point.id,x:direct.x,y:direct.y}:null}:{}),coverName:null});
  }
  return result;
}

// Alternatywna mechanika gry: wybór punktów z ręcznie nadaną wagą, zamiast kolejki.
// Optional RPG board look: a separate 90-degree glance costs one MOVE point.
export const regionLookDistance=value=>Number.isFinite(value)?Math.max(0,Math.min(24,Math.trunc(value))):0;
export function regionLookAfterMove(previous,plan){
  const travel=regionLookDistance(regionLookDistance(previous)+plan.path.length);
  const minimum=Math.max(3,regionLookDistance(plan.budget));
  return {travel,pending:plan.arrived===true&&travel>=minimum};
}
export function planRegionPatrolWithPause(options){
  const cap=token=>Number.isInteger(token.budget)?Math.min(24,Math.max(0,token.budget)):options.budget;
  // Reserve the point before path planning, so other NPCs never plan around a
  // position that the first NPC cannot actually reach within its MOVE.
  const members=options.members.map(token=>token.route===regionPatrolRoute&&token.lookPending&&cap(token)>0?{...token,budget:cap(token)-1}:token);
  return planPatrol({...options,members,tolerance:0}).map(p=>{
    const token=options.members.find(t=>t.id===p.id);
    if(token?.route!==regionPatrolRoute)return p;
    const budget=cap(token),plan={...p,budget};
    const progress=regionLookAfterMove(token.lookTravel,plan);
    const due=token.lookPending||progress.pending;
    if(!due||budget<=0)return plan;
    if(!p.path.length&&!(token.lookPending&&budget===1))return plan;
    if(p.path.length+1>budget)return {...plan,lookDeferred:true};
    const heading=p.path.length?movementFacing(p.path.at(-2)??p.start,p.path.at(-1)):null;
    return {...plan,...(!p.path.length?{arrived:false,patrolCursor:token.cursor,regionWaypointAfter:token.regionWaypoint}:{}),lookAfterMove:true,lookCost:1,rotationAfter:normalizeRotation((heading??Number(token.rotation??0))+90)};
  });
}
export function planAdaptivePatrol({members,routes,obstacles,step,budget,bounds,canStep,history={},recent=[],tick=0,tolerance=0,random=Math.random}){
  const occupied=new Map(obstacles.map(o=>[o.id,o])),claimed=new Set(),result=[];
  const clock=Number(history.clock)||0,visits=history.visits??{};
  for(const token of [...members].sort((a,b)=>String(a.id).localeCompare(String(b.id)))){
    const points=(routes.get(token.route)??[]).filter(p=>patrolWeight(p.weight)>0);if(!points.length)continue;
    const cap=Number.isInteger(token.budget)?Math.min(24,Math.max(0,token.budget)):budget;
    const horizon=cap?Math.min(48,Math.max(12,3*cap)):0;
    const choices=shortestPaths(token,step,horizon,(from,to)=>{
      const p={...token,...to};
      if(p.x<bounds.x||p.y<bounds.y||p.x+p.w>bounds.x+bounds.w||p.y+p.h>bounds.y+bounds.h)return false;
      if([...occupied.values()].some(o=>o.id!==token.id&&overlaps(p,o)))return false;
      return canStep(token,from,to);
    });
    let best=null;
    for(const point of points){
      if(claimed.has(point.id))continue;
      const direct=choices.filter(c=>pointReached(point,center({...token,...c}),step,tolerance)).sort((a,b)=>a.path.length-b.path.length||closest(center({...token,...a}),point.point)-closest(center({...token,...b}),point.point))[0];
      if(!direct)continue;
      const age=Math.max(0,Math.min(12,clock-(visits[point.id]??clock-8)));
      const interest=Math.max(0,...recent.map(r=>Math.max(0,1-(tick-r.tick)/12)*Math.max(0,1-closest(point.point,r)/(3*step))*24));
      const score=patrolWeight(point.weight)*3+age*.65+interest-direct.path.length*.35;
      if(!best||score>best.score)best={point,direct,score,interest};
    }
    if(!best)continue;
    const {point,interest}=best,direct=pickPoint(choices,token,point,step,tolerance,cap,random)??best.direct,path=direct.path.slice(0,cap),end=path.at(-1)??{x:token.x,y:token.y};
    const arrived=pointReached(point,center({...token,...end}),step,tolerance);
    claimed.add(point.id);occupied.set(token.id,{...token,...end});
    result.push({id:token.id,name:token.name,start:{x:token.x,y:token.y},end,path,budget:cap,targetId:`patrol:${point.id}`,targetName:`${token.route} · pkt ${point.order} (priorytet ${point.weight})`,mode:'patrol',adjacent:false,arrived,adaptive:true,pointId:point.id,patrolCursor:point.id,interest:Math.round(interest),coverName:null});
  }
  return result;
}
export function advancePatrolHistory(history,plans,validPointIds){
  const clock=(Number(history?.clock)||0)+1,valid=new Set(validPointIds);
  const visits=Object.fromEntries(Object.entries(history?.visits??{}).filter(([id])=>valid.has(id)));
  for(const p of plans)if(p.adaptive&&p.arrived&&valid.has(p.pointId))visits[p.pointId]=clock;
  return {clock,visits};
}

// Przydział wirtualnych NPC do ręcznie przygotowanych tras gry.
// Zachowujemy istniejące przydziały i nie używamy wykluczonych jednostek.
export function autoAssignRoutes(members,routes){
  routes=regularRoutes(routes);
  const count=new Map([...routes].map(([name])=>[name,0]));
  for(const token of members)if(token.available!==false&&routes.has(token.route))count.set(token.route,count.get(token.route)+1);
  const out=[];
  for(const token of [...members].sort((a,b)=>String(a.id).localeCompare(String(b.id)))){
    if(token.excluded||token.available===false||routes.has(token.route))continue;
    const available=[...routes].filter(([name,p])=>p.length>count.get(name));
    available.sort(([a,pa],[b,pb])=>{
      const score=(n,points)=>Math.max(...points.map(p=>patrolWeight(p.weight)))*Math.sqrt(points.length)/(1+count.get(n));
      return score(b,pb)-score(a,pa)||a.localeCompare(b);
    });
    if(!available.length)break;
    const route=available[0][0];count.set(route,count.get(route)+1);out.push({id:token.id,route});
  }
  return out;
}

// Pilnowanie ręcznie zaznaczonych punktów gry z priorytetem 5.
// Co najmniej jedna ruchoma jednostka pozostaje do innych zadań.
export function planGuards({members,points,obstacles,step,budget,bounds,canStep}){
  const pool=members.filter(t=>(t.budget??budget)>0).slice();
  const limit=Math.floor(pool.length/2),available=points.filter(p=>patrolWeight(p.weight)===5).slice();
  const occupied=new Map(obstacles.map(o=>[o.id,o])),result=[];
  while(result.length<limit&&available.length&&pool.length){
    let best=null;
    for(const token of pool){
      const cap=token.budget??budget;
      const choices=shortestPaths(token,step,Math.min(64,Math.max(24,cap*5)),(from,to)=>{
        const r={...token,...to};
        return r.x>=bounds.x&&r.y>=bounds.y&&r.x+r.w<=bounds.x+bounds.w&&r.y+r.h<=bounds.y+bounds.h
          &&![...occupied.values()].some(o=>o.id!==token.id&&overlaps(r,o))&&canStep(token,from,to);
      });
      for(const point of available){
        const choice=choices.find(c=>pointReached(point,center({...token,...c}),step,0));
        if(choice&&(!best||choice.path.length<best.choice.path.length))
          best={token,point,choice,cap};
      }
    }
    if(!best)break;
    const {token,point,choice,cap}=best,path=choice.path.slice(0,cap),end=path.at(-1)??{x:token.x,y:token.y};
    pool.splice(pool.indexOf(token),1);available.splice(available.indexOf(point),1);
    occupied.set(token.id,{...token,...end});
    result.push({id:token.id,name:token.name,start:{x:token.x,y:token.y},end,path,budget:cap,
      mode:'guard',targetId:'guard:'+point.id,targetName:point.route+' · pkt '+point.order+' (5)',
      arrived:pointReached(point,center({...token,...end}),step,0),adjacent:false,coverName:null});
  }
  return result;
}

// Zachowaj obsadę ręcznie oznaczonych ważnych punktów gry (waga 5).
// Najpierw jednostka znajdująca się przy punkcie, potem przydzielony patrol;
// jeśli na trasie z ważnym punktem jest tylko jeden patrol, nie odrywaj go.
export function protectedPatrolIds(members,routes,step,tolerance=0){
  const keep=new Set();
  const nearest=(list,p)=>[...list].sort((a,b)=>closest(center(a),p.point)-closest(center(b),p.point)||String(a.id).localeCompare(String(b.id)))[0];
  for(const [route,points] of routes){
    const important=points.filter(p=>patrolWeight(p.weight)===5);
    if(!important.length)continue;
    const assigned=members.filter(t=>t.route===route);
    for(const point of important){
      const standing=members.filter(t=>pointReached(point,center(t),step,tolerance));
      const approaching=assigned.filter(t=>t.cursor===point.id);
      const keeper=nearest(standing.length?standing:approaching,point);
      if(keeper)keep.add(keeper.id);
    }
    // Nawet gdy patrol jest między punktami, zachowujemy jedną jednostkę
    // odpowiadającą za trasę z punktem oznaczonym jako ważny.
    if(!assigned.some(t=>keep.has(t.id))){
      const keeper=assigned.map(t=>({t,d:Math.min(...important.map(p=>closest(center(t),p.point)))}))
        .sort((a,b)=>a.d-b.d||String(a.t.id).localeCompare(String(b.t.id)))[0]?.t;
      if(keeper)keep.add(keeper.id);
    }
  }
  return keep;
}
