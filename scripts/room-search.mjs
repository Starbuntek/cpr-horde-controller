/* Poszukiwanie na ręcznie oznaczonych Regionach planszy RPG.
 * Nie używa aktualnych pozycji niewidocznych postaci. Otwieranie jest oddzielną
 * akcją, nigdy nie zakładamy, że zamknięte drzwi można już przekroczyć.
 */
import { shortestPaths, overlaps, center, planSearch } from './planner.mjs';
import { crossesSegment } from './doors.mjs';
import {pointReached,pickPoint} from './patrol.mjs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const dirs=[[0,-1],[-1,0],[1,0],[0,1]];
export function ordinaryDoor(from,to,walls,{normal=1,closed=0,open=1}={}){
  const closedDoors=[...walls].filter(w=>Number(w.door)>0&&w.ds!==open&&crossesSegment(from,to,w.c));
  if(closedDoors.length!==1)return null;
  const door=closedDoors[0];
  return Number(door.door)===normal&&door.ds===closed?door:null;
}
export function planRoomSearch({members,goal,zones,searchPoints=[],walls,obstacles,step,bounds,budget,canStep,doorStates,radius=6,allowDoorOpen=true,tolerance=0,random=Math.random}){
  const last=center(goal),checked=new Set(goal.roomSearch?.visited??[]);
  const eligible=zones.filter(z=>['room','area'].includes(z.kind)&&!checked.has(z.id)&&!z.contains(last,goal.elevation??0));
  const insideBounds=r=>r.x>=bounds.x&&r.y>=bounds.y&&r.x+r.w<=bounds.x+bounds.w&&r.y+r.h<=bounds.y+bounds.h;
  let best=null;
  for(const token of members){
    const cap=Number.isInteger(token.budget)?Math.min(24,Math.max(0,token.budget)):budget;
    if(!cap)continue;
    const valid=p=>insideBounds(p)&&!obstacles.some(o=>o.id!==token.id&&overlaps(p,o));
    const choices=shortestPaths(token,step,Math.min(24,Math.max(cap,2*cap,6)),(from,to)=>valid({...token,...to})&&canStep(token,from,to));
    const consider=(choice,zone,at,door=null,doorTo=null)=>{
      const markers=searchPoints.filter(p=>zone.contains(p.point,token.elevation??0));
      const marker=markers.sort((a,b)=>dist(a.point,at)-dist(b.point,at))[0];
      const distance=dist(last,marker?.point??at)/step;
      if(distance>radius)return;
      if(marker&&!door&&!pointReached(marker,at,step,tolerance)&&!choice.path.length)return;
      // Waga 0 to punkt gry przeznaczony wyłącznie do sprawdzenia.
      const score=distance+choice.path.length*.35+(door?.id?0.25:0)+(marker?Math.max(0,dist(marker.point,at)/step-tolerance)*1.6-5:0);
      if(!best||score<best.score)best={token,cap,choice,zone,door,doorTo,score,marker,choices};
    };
    for(const choice of choices){
      const pos=center({...token,...choice}),e=token.elevation??0;
      for(const zone of eligible){
        // Wchodzimy co najmniej o pole do Regionu, jeśli jest dostępny.
        if(zone.contains(pos,e))consider(choice,zone,pos);
        if(!allowDoorOpen)continue;
        for(const [dx,dy] of dirs){
          const to={x:choice.x+dx*step,y:choice.y+dy*step};
          const next=center({...token,...to});
          if(zone.contains(pos,e)||!zone.contains(next,e)||!valid({...token,...to}))continue;
          const door=ordinaryDoor(pos,next,walls,doorStates);
          if(door)consider(choice,zone,next,door,to);
        }
      }
    }
  }
  if(!best)return {output:[],done:members.some(t=>(t.budget??budget)>0)};
  const {token,cap,zone,door,doorTo,marker}=best;
  const choice=marker&&!door?(pickPoint(best.choices,token,marker,step,tolerance,cap,random,p=>zone.contains(p,token.elevation??0))??best.choice):best.choice;
  const path=choice.path.slice(0,cap),end=path.at(-1)??{x:token.x,y:token.y};
  const reached=path.length===choice.path.length;
  return {done:false,output:[{id:token.id,name:token.name,start:{x:token.x,y:token.y},end,path,budget:cap,
    targetId:zone.id,targetName:marker?`${zone.name} · punkt 0`:zone.name,goalId:goal.id,regionId:zone.id,mode:'search',adjacent:false,
    arrived:reached&&!door&&zone.contains(center({...token,...end}),token.elevation??0)&&(!marker||pointReached(marker,center({...token,...end}),step,tolerance)),room:true,...(door&&reached?{doorId:door.id,doorTo}:{}),coverName:null}]};
}

// Wstępne sprawdzenie kontaktu na planszy RPG: pojedyncze jednostki podchodzą
// do zauważonych postaci, reszta sprawdza oznaczone Regiony, bez ataków.
export function planContactInvestigation({members,goals,zones,obstacles,missing=0,budget,...options}){
  const pool=members.filter(t=>(t.budget??budget)>0).slice();
  const occupied=new Map(obstacles.map(o=>[o.id,o])),result=[],reserved=new Set(goals.flatMap(g=>g.inspected??[]));
  const add=plan=>{
    const token=pool.find(t=>t.id===plan.id);
    if(!token)return;
    pool.splice(pool.indexOf(token),1);
    occupied.set(token.id,{...token,...plan.end});
    result.push({...plan,investigate:true});
  };
  for(const goal of goals){
    if(!pool.length)break;
    const token=[...pool].sort((a,b)=>dist(center(a),center(goal))-dist(center(b),center(goal))||String(a.id).localeCompare(String(b.id)))[0];
    const plan=planSearch({members:[token],goals:[goal],obstacles:[...occupied.values()],budget,investigate:true,...options})[0];
    if(plan)add(plan);
  }
  if(missing<1)return result;
  const rooms=zones.filter(z=>!goals.some(g=>z.contains(center(g),g.elevation??0)));
  while(pool.length){
    let best=null;
    for(const goal of goals){
      const planned=planRoomSearch({members:pool,goal:{...goal,roomSearch:{visited:[...reserved]}},zones:rooms,obstacles:[...occupied.values()],budget,...options}).output[0];
      if(planned&&(!best||planned.path.length<best.path.length))best=planned;
    }
    if(!best)break;
    reserved.add(best.regionId);add(best);
  }
  return result;
}
