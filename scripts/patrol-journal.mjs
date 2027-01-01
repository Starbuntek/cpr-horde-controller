// Local fictional board-game observations, with no autonomous behavior changes.
export const completedPatrolLimit=3;
export const patrolContactBonus=10;
const pointLimit=512,cellLimit=4000;
const same=(a,b)=>a?.x===b?.x&&a?.y===b?.y&&a?.elevation===b?.elevation;
const valid=p=>p&&[p.x,p.y,p.rotation,p.elevation].every(Number.isFinite);
export function roomGridCells(bounds,origin,step,contains,limit=1200){
  if(!bounds||![bounds.x,bounds.y,bounds.width,bounds.height,origin?.x,origin?.y,step].every(Number.isFinite)||step<=0||bounds.width<=0||bounds.height<=0)return null;
  const x0=Math.ceil((bounds.x-origin.x)/step-.5),y0=Math.ceil((bounds.y-origin.y)/step-.5);
  const x1=Math.floor((bounds.x+bounds.width-origin.x)/step-.5),y1=Math.floor((bounds.y+bounds.height-origin.y)/step-.5);
  if((x1-x0+1)*(y1-y0+1)>limit)return null;
  const cells=[];
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const p={x:origin.x+(x+.5)*step,y:origin.y+(y+.5)*step};
    if(contains(p))cells.push({key:x+','+y,...p});
  }
  return cells;
}
export function emptyPatrolJournal(){return {version:1,members:{}};}
export function notePatrolPoint(entry,point,visibleCells=null,contacts=null){
  if(!valid(point))return;
  entry.points??=[];entry.cells??=new Set();entry.contacts??=new Set();
  const roomKnown=Array.isArray(visibleCells),contactKnown=Array.isArray(contacts);
  if(!roomKnown||!contactKnown)entry.incomplete=true;
  const sample={...point,visible:roomKnown?new Set(visibleCells).size:null,contacts:contactKnown?new Set(contacts).size:null};
  const prev=entry.points.at(-1);
  if(!(prev&&same(prev,sample)&&prev.rotation===sample.rotation&&prev.visible===sample.visible&&prev.contacts===sample.contacts)){
    if(entry.points.length>=pointLimit){entry.points.splice(1,1);entry.incomplete=true;}
    entry.points.push(sample);
  }
  for(const key of visibleCells??[]){if(entry.cells.size<cellLimit||entry.cells.has(key))entry.cells.add(key);else entry.incomplete=true;}
  for(const id of contacts??[])entry.contacts.add(id);
}
export function recordPatrolTraversals(journal,entries,at){
  const before=journal?.version===1?journal:emptyPatrolJournal(),members={...before.members};
  let changed=false;
  for(const e of entries){
    if(!e?.patrol||typeof e.id!=='string'||!e.targetId||!Array.isArray(e.points)||e.points.length<2||!e.points.some(p=>!same(p,e.points[0])))continue;
    const saved=Object.hasOwn(members,e.id)?members[e.id]:{completed:[],active:null};
    const continuation=saved.active?.targetId===e.targetId&&same(saved.active.points.at(-1),e.points[0]);
    const old=continuation?saved.active:null;
    const points=[...(old?.points??[]),...e.points.slice(old?1:0)];
    const cells=[...new Set([...(old?.cells??[]),...e.cells])];
    const contacts=[...new Set([...(old?.contacts??[]),...e.contacts])];
    const incomplete=Boolean(old?.incomplete||e.incomplete||points.length>pointLimit||cells.length>cellLimit);
    const leg={targetId:e.targetId,targetName:String(e.targetName??'Punkt RPG'),points:points.length>pointLimit?[points[0],...points.slice(-(pointLimit-1))]:points,cells:cells.slice(0,cellLimit),contacts,incomplete};
    const completed=Array.isArray(saved.completed)?saved.completed:[];
    if(e.patrolArrived===true){
      const {cells:_,contacts:__,...path}=leg;
      const result={...path,at:String(at),visibleTiles:leg.cells.length,contactCount:contacts.length,pointsAwarded:leg.cells.length+contacts.length*patrolContactBonus};
      members[e.id]={name:String(e.name??'NPC'),completed:[...completed,result].slice(-completedPatrolLimit),active:null};
    }else members[e.id]={name:String(e.name??'NPC'),completed,active:leg};
    changed=true;
  }
  return changed?{version:1,members}:journal;
}
