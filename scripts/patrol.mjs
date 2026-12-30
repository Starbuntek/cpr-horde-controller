/* Ręcznie oznaczone trasy patroli NPC na planszy Foundry. */
import {shortestPaths,center,overlaps} from './planner.mjs';
import {pointInTile} from './zones.mjs';
export function routeName(raw){const name=String(raw??'').trim();if(!name||name.length>40)throw new Error('Nazwa trasy: od 1 do 40 znaków.');return name;}
export const patrolWeight=value=>Math.max(1,Math.min(5,Math.round(Number(value)||3)));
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
const closest=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function nextPoint(points,cursor,pos){
  let i=points.findIndex(p=>p.id===cursor);
  if(i<0){i=0;for(let j=1;j<points.length;j++)if(closest(points[j].point,pos)<closest(points[i].point,pos))i=j;}
  if(points.length>1&&points[i].contains(pos))i=(i+1)%points.length;
  return {point:points[i],next:points[(i+1)%points.length]};
}
export function planPatrol({members,routes,obstacles,step,budget,bounds,canStep}){
  const occupied=new Map(obstacles.map(o=>[o.id,o])),result=[];
  for(const token of [...members].sort((a,b)=>String(a.id).localeCompare(String(b.id)))){
    const points=routes.get(token.route);if(!points?.length)continue;
    const cap=Number.isInteger(token.budget)?Math.min(24,Math.max(0,token.budget)):budget;
    const {point,next}=nextPoint(points,token.cursor,center(token));
    const horizon=cap?Math.min(64,Math.max(12,3*cap)):0;
    const choices=shortestPaths(token,step,horizon,(from,to)=>{
      const p={...token,...to};
      if(p.x<bounds.x||p.y<bounds.y||p.x+p.w>bounds.x+bounds.w||p.y+p.h>bounds.y+bounds.h)return false;
      if([...occupied.values()].some(o=>o.id!==token.id&&overlaps(p,o)))return false;
      return canStep(token,from,to);
    });
    const inside=choices.filter(c=>point.contains(center({...token,...c})));
    const direct=inside.sort((a,b)=>a.path.length-b.path.length||closest(center({...token,...a}),point.point)-closest(center({...token,...b}),point.point))[0];
    const possible=choices.filter(c=>c.path.length<=cap);
    const best=direct??possible.sort((a,b)=>closest(center({...token,...a}),point.point)-closest(center({...token,...b}),point.point)||a.path.length-b.path.length)[0];
    const path=best.path.slice(0,cap),end=path.at(-1)??{x:token.x,y:token.y};
    const arrived=point.contains(center({...token,...end}));
    occupied.set(token.id,{...token,...end});
    result.push({id:token.id,name:token.name,start:{x:token.x,y:token.y},end,path,budget:cap,targetId:`patrol:${point.id}`,targetName:`${token.route} · pkt ${point.order}`,mode:'patrol',adjacent:false,arrived,patrolCursor:arrived?next.id:point.id,coverName:null});
  }
  return result;
}

// Alternatywna mechanika gry: wybór punktów z ręcznie nadaną wagą, zamiast kolejki.
export function planAdaptivePatrol({members,routes,obstacles,step,budget,bounds,canStep,history={},recent=[],tick=0}){
  const occupied=new Map(obstacles.map(o=>[o.id,o])),claimed=new Set(),result=[];
  const clock=Number(history.clock)||0,visits=history.visits??{};
  for(const token of [...members].sort((a,b)=>String(a.id).localeCompare(String(b.id)))){
    const points=routes.get(token.route);if(!points?.length)continue;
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
      const direct=choices.filter(c=>point.contains(center({...token,...c}))).sort((a,b)=>a.path.length-b.path.length||closest(center({...token,...a}),point.point)-closest(center({...token,...b}),point.point))[0];
      if(!direct)continue;
      const age=Math.max(0,Math.min(12,clock-(visits[point.id]??clock-8)));
      const interest=Math.max(0,...recent.map(r=>Math.max(0,1-(tick-r.tick)/12)*Math.max(0,1-closest(point.point,r)/(3*step))*24));
      const score=patrolWeight(point.weight)*3+age*.65+interest-direct.path.length*.35;
      if(!best||score>best.score)best={point,direct,score,interest};
    }
    if(!best)continue;
    const {point,direct,interest}=best,path=direct.path.slice(0,cap),end=path.at(-1)??{x:token.x,y:token.y};
    const arrived=point.contains(center({...token,...end}));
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
