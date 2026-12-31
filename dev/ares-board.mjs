// Celowo uproszczona, fikcyjna plansza RPG. Tylko prezentacja widoczności; bez planera ruchu.
import {emptyPatterns, visibilityProposals, enqueueProposals, resolveProposal} from '../scripts/patterns.mjs';
import {emptyMemory, observeMemory, memoryView, alertLevel, forgetLastPositions} from '../scripts/memory.mjs';
export const BOARD_W=14, BOARD_H=9;
const cellKey=(c)=>c.x+','+c.y;
const eqCell=(a,b)=>a.x===b.x&&a.y===b.y;
const insideBoard=c=>Number.isInteger(c.x)&&Number.isInteger(c.y)&&c.x>=0&&c.x<BOARD_W&&c.y>=0&&c.y<BOARD_H;
// Przecięcie odcinka między środkami kratek z prostokątem ściany.
// Dotknięcie rogu traktujemy konserwatywnie jako przesłonięcie.
function intersectsTile(a,b,t){
  const origin=[a.x+.5,a.y+.5],delta=[b.x-a.x,b.y-a.y],min=[t.x,t.y];
  let low=0,high=1;
  for(let i=0;i<2;i++){
    if(delta[i]===0){if(origin[i]<min[i]||origin[i]>min[i]+1)return false;continue;}
    const v1=(min[i]-origin[i])/delta[i],v2=(min[i]+1-origin[i])/delta[i];
    low=Math.max(low,Math.min(v1,v2));high=Math.min(high,Math.max(v1,v2));
    if(low>high)return false;
  }
  return true;
}
export function tileVisible(a,b,walls){
  if(!insideBoard(a)||!insideBoard(b))return false;
  return !walls.some(t=>intersectsTile(a,b,t));
}
// Region jest wyłącznie spójnym zbiorem kratek fikcyjnej mapy. Drzwi pozostają granicą
// topologiczną niezależnie od stanu otwarcia. Nie jest to analiza ruchu ani zachowania NPC.
export function boardRegions(walls,doors=[]){
  const blocked=new Set([...walls,...doors].map(cellKey)),assigned=new Map(),regions=[];
  for(let y=0;y<BOARD_H;y++)for(let x=0;x<BOARD_W;x++){
    const start={x,y},key=cellKey(start);
    if(blocked.has(key)||assigned.has(key))continue;
    const id=regions.length+1,tiles=[start];assigned.set(key,id);
    for(let i=0;i<tiles.length;i++){
      const c=tiles[i];
      for(const [dx,dy] of [[0,1],[1,0],[0,-1],[-1,0]]){
        const next={x:c.x+dx,y:c.y+dy},k=cellKey(next);
        if(insideBoard(next)&&!blocked.has(k)&&!assigned.has(k)){assigned.set(k,id);tiles.push(next);}
      }
    }
    regions.push({id,tiles,anchor:start});
  }
  return {regions,assigned};
}
const sightWalls=state=>[...state.walls,...(state.doors??[]).filter(d=>!d.open)];
const mockToken=c=>({id:'lab-contact',name:'Pionek B',x:c.x,y:c.y,w:1,h:1,elevation:0});
const labStamp=new Date('2000-01-01T00:00:00Z');
export function labSample(state,advance=false){
  const seen=tileVisible(state.observer,state.contact,sightWalls(state));
  const visible=seen?[mockToken(state.contact)]:[];
  const sample={scene:'fictional-board',mode:'demo',visible:visible.map(t=>({id:t.id,name:t.name})),
    candidateIds:['lab-contact']};
  const changes=visibilityProposals(state.baseline,sample);
  const journal=enqueueProposals(state.journal,changes,labStamp);
  const memory=observeMemory(state.memory,visible,{ttl:3,advance,alarmTrigger:'aggression'});
  return {...state,seen,baseline:sample,journal,memory};
}
export function createLab(){
  const state={observer:{x:2,y:4},contact:{x:10,y:4},walls:[0,1,2,3,4,6,7,8].map(y=>({x:7,y})),doors:[{x:7,y:5,open:false}],
    journal:emptyPatterns(),memory:emptyMemory(),baseline:null};
  return labSample(state);
}
export function editLab(state,mode,cell){
  if(!insideBoard(cell))return state;
  const isWall=state.walls.some(t=>eqCell(t,cell)),doors=state.doors??[],door=doors.find(d=>eqCell(d,cell));
  if(mode==='wall'||mode==='door'){
    if(eqCell(state.observer,cell)||eqCell(state.contact,cell))return state;
    if(mode==='wall')return labSample({...state,doors:doors.filter(d=>!eqCell(d,cell)),walls:isWall?state.walls.filter(t=>!eqCell(t,cell)):[...state.walls,cell]});
    const nextDoors=door?(door.open?doors.filter(d=>!eqCell(d,cell)):doors.map(d=>eqCell(d,cell)?{...d,open:true}:d)):[...doors,{...cell,open:false}];
    return labSample({...state,walls:state.walls.filter(t=>!eqCell(t,cell)),doors:nextDoors});
  }
  if(!['observer','contact'].includes(mode)||isWall||door||eqCell(state[mode==='observer'?'contact':'observer'],cell))return state;
  return labSample({...state,[mode]:cell});
}
export function reviewLab(state,id,decision){
  return {...state,journal:resolveProposal(state.journal,id,decision,labStamp)};
}
export function labForget(state){
  return {...state,memory:forgetLastPositions(state.memory,state.seen?['lab-contact']:[])};
}
export function labView(state){
  const view=memoryView(state.memory,state.seen?['lab-contact']:[],3);
  return {seen:state.seen,view,level:alertLevel(view),visibleCells:Array.from({length:BOARD_W*BOARD_H},(_,i)=>({x:i%BOARD_W,y:Math.floor(i/BOARD_W)})).filter(c=>tileVisible(state.observer,c,sightWalls(state))).map(cellKey)};
}
