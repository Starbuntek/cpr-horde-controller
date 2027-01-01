// Local fictional board-game observations and reversible region-waypoint experiments.
export const completedPatrolLimit=3;
export const patrolContactBonus=10;
const pointLimit=512,cellLimit=4000,experimentLimit=64;
// Stable fingerprints identify a comparable fictional scene and token configuration.
export function patrolTrialStamp(value){
  const s=JSON.stringify(value);let hash=2166136261;
  for(let i=0;i<s.length;i++)hash=Math.imul(hash^s.charCodeAt(i),16777619);
  return (hash>>>0).toString(16);
}
export function patrolTrialSpec(token,point){
  if(!token.patrolTrialContext||!point.regionWaypoint)return null;
  const stamp=patrolTrialStamp([token.patrolTrialContext,point.id,point.stamp]);
  const key=`patrol:${point.id}`,raw=token.patrolTrials?.[key];
  const reference=raw?.stamp===stamp?raw:null;
  const boardStamp=token.patrolBoardContext?patrolTrialStamp([token.patrolBoardContext,point.id,point.stamp]):null;
  // Only lend an observed game waypoint; never lend the other token's score.
  // .78 records can be reused when the complete personal context is identical.
  const peers=reference?[]:Object.entries(token.patrolSharedMembers??{}).flatMap(([id,member])=>{
    if(id===token.id)return [];
    const record=member?.trials?.[key],best=record?.best;
    if(!best||![best.x,best.y,best.coverage].every(Number.isFinite))return [];
    const compatible=record.stamp===stamp;
    if(!compatible&&(!boardStamp||record.boardStamp!==boardStamp))return [];
    return [{id,name:String(member.name??'NPC'),compatible,best}];
  });
  // Scores are comparable only between identical token configurations. For other
  // configurations the latest valid tabletop observation is simply a candidate.
  peers.sort((a,b)=>Number(b.compatible)-Number(a.compatible)||(a.compatible&&b.compatible?b.best.coverage-a.best.coverage:0)||String(b.best.at??'').localeCompare(String(a.best.at??''))||a.id.localeCompare(b.id));
  return {stamp,boardStamp,reference,shared:peers[0]??null,explore:!reference||reference.visits%2===1};
}
export function patrolTrialChoices(choices,spec){
  if(!spec?.reference){
    const shared=spec?.shared?.best;
    const candidate=shared&&choices.find(c=>c.path?.length>0&&c.x===shared.x&&c.y===shared.y);
    return candidate?[candidate]:choices;
  }
  const best=spec.reference.best;
  const sameCell=c=>c.x===best.x&&c.y===best.y;
  const alternatives=choices.filter(c=>c.path?.length>0&&!sameCell(c));
  const preferred=choices.find(c=>c.path?.length>0&&sameCell(c));
  return spec.explore?(alternatives.length?alternatives:choices):(preferred?[preferred]:choices);
}
function retainTrial(trials,leg,result){
  const trial=leg.trial;
  if(!trial||leg.trialIncomplete||!leg.trialSampled||!same(leg.points.at(-1),trial.end))return trials;
  const target=leg.targetId,reference=trials?.[target],old=reference?.stamp===trial.stamp?reference:null;
  const measured=leg.trialCells.length,endpoint={x:trial.end.x,y:trial.end.y,coverage:measured,at:result.at};
  const best=old?.best;
  const different=best&&(best.x!==endpoint.x||best.y!==endpoint.y);
  const delta=best?measured-best.coverage:null;
  const comparison={kind:!best?'baseline':different?'variant':'repeat',coverage:measured,previous:best?.coverage??null,delta,at:result.at,x:endpoint.x,y:endpoint.y,referenceX:best?.x??null,referenceY:best?.y??null};
  if(trial.borrowedFrom)comparison.borrowedFrom=trial.borrowedFrom;
  result.trialComparison=comparison;
  // A better observed RPG tile sample is the next reference; ties retain the old one.
  const next={stamp:trial.stamp,boardStamp:trial.boardStamp??old?.boardStamp??null,visits:(old?.visits??0)+1,best:!best||delta>0?endpoint:best,last:comparison,improvement:different&&delta>0?comparison:old?.improvement??null,name:leg.targetName};
  const retained=Object.entries(trials??{}).filter(([id])=>id!==target).slice(-(experimentLimit-1));
  return Object.fromEntries([...retained,[target,next]]);
}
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
export function notePatrolPoint(entry,point,visibleCells=null,contacts=null,trialCells=null){
  if(entry.trial){
    entry.trialCells??=new Set();
    if(!Array.isArray(trialCells))entry.trialIncomplete=true;
    for(const key of trialCells??[]){if(entry.trialCells.size<cellLimit||entry.trialCells.has(key))entry.trialCells.add(key);else entry.trialIncomplete=true;}
    if(Array.isArray(trialCells)&&(trialCells.length||point.trialRegion===true))entry.trialSampled=true;
  }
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
    const sameTrial=JSON.stringify(saved.active?.trial??null)===JSON.stringify(e.trial??null);
    const old=continuation&&sameTrial?saved.active:null;
    const points=[...(old?.points??[]),...e.points.slice(old?1:0)];
    const cells=[...new Set([...(old?.cells??[]),...e.cells])];
    const contacts=[...new Set([...(old?.contacts??[]),...e.contacts])];
    const incomplete=Boolean(old?.incomplete||e.incomplete||points.length>pointLimit||cells.length>cellLimit);
    const leg={targetId:e.targetId,targetName:String(e.targetName??'Punkt RPG'),points:points.length>pointLimit?[points[0],...points.slice(-(pointLimit-1))]:points,cells:cells.slice(0,cellLimit),contacts,incomplete};
    if(e.trial){
      const samples=[...new Set([...(old?.trialCells??[]),...(e.trialCells??[])])];
      Object.assign(leg,{trial:e.trial,trialCells:samples.slice(0,cellLimit),trialIncomplete:Boolean(old?.trialIncomplete||e.trialIncomplete||samples.length>cellLimit||continuation&&!sameTrial),trialSampled:Boolean(old?.trialSampled||e.trialSampled)});
    }
    const completed=Array.isArray(saved.completed)?saved.completed:[],trials=saved.trials??{};
    if(e.patrolArrived===true){
      const {cells:_,contacts:__,trialCells:___,trialSampled:____,trialIncomplete:_____,...path}=leg;
      const result={...path,at:String(at),visibleTiles:leg.cells.length,contactCount:contacts.length,pointsAwarded:leg.cells.length+contacts.length*patrolContactBonus};
      members[e.id]={name:String(e.name??'NPC'),completed:[...completed,result].slice(-completedPatrolLimit),active:null,trials:retainTrial(trials,leg,result)};
    }else members[e.id]={name:String(e.name??'NPC'),completed,active:leg,trials};
    changed=true;
  }
  return changed?{version:1,members}:journal;
}
