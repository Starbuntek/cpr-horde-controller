/* Poszukiwanie na ręcznie oznaczonych Regionach planszy RPG.
 * Nie używa aktualnych pozycji niewidocznych postaci. Otwieranie jest oddzielną
 * akcją, nigdy nie zakładamy, że zamknięte drzwi można już przekroczyć.
 */
import { shortestPaths, overlaps, center } from './planner.mjs';
import { crossesSegment } from './doors.mjs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const dirs=[[0,-1],[-1,0],[1,0],[0,1]];
export function ordinaryDoor(from,to,walls,{normal=1,closed=0,open=1}={}){
  const closedDoors=[...walls].filter(w=>Number(w.door)>0&&w.ds!==open&&crossesSegment(from,to,w.c));
  if(closedDoors.length!==1)return null;
  const door=closedDoors[0];
  return Number(door.door)===normal&&door.ds===closed?door:null;
}
export function planRoomSearch({members,goal,zones,walls,obstacles,step,bounds,budget,canStep,doorStates,radius=6,allowDoorOpen=true}){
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
      const distance=dist(last,at)/step;
      if(distance>radius)return;
      // Krótsza droga od znanej pozycji i mniej kroków, nie ukryty token.
      const score=distance+choice.path.length*.35+(door?.id?0.25:0);
      if(!best||score<best.score)best={token,cap,choice,zone,door,doorTo,score};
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
  const {token,cap,choice,zone,door,doorTo}=best;
  const path=choice.path.slice(0,cap),end=path.at(-1)??{x:token.x,y:token.y};
  const reached=path.length===choice.path.length;
  return {done:false,output:[{id:token.id,name:token.name,start:{x:token.x,y:token.y},end,path,budget:cap,
    targetId:zone.id,targetName:zone.name,goalId:goal.id,regionId:zone.id,mode:'search',adjacent:false,
    arrived:reached&&!door,room:true,...(door&&reached?{doorId:door.id,doorTo}:{}),coverName:null}]};
}
