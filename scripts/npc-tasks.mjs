// Explicit virtual RPG roleplay assignments. No autonomous combat or hidden-state inference.
export const npcTaskKinds=Object.freeze({patrol:'Powrót do planu / patrol',observe:'Obserwacja w miejscu',wait:'Oczekiwanie',interact:'Rozmowa / scena fabularna'});
export function buildNpcTask(kind,regionId,regions=[],sceneId){
  if(!Object.hasOwn(npcTaskKinds,kind))throw new Error('Wybierz prawidłowe zadanie NPC.');
  if(kind==='patrol')return null;
  if(regionId&&kind!=='observe')throw new Error('Region można przypisać tylko do obserwacji.');
  const region=regionId?regions.find(r=>r.id===regionId):null;
  if(regionId&&!region)throw new Error('Wybrany region nie jest dostępny na tej scenie.');
  return {kind,sceneId,region:region?{id:region.id,name:String(region.name??'Region')}:null};
}
export function holdingNpcTask(task,sceneId){return Boolean(task&&task.sceneId===sceneId&&['observe','wait','interact'].includes(task.kind));}
// Compare only the attributes on the fictional CPR actor cards. This is
// a recommendation for roleplay assignments, not a change to any gameplay state.
const knownStat=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
export function npcRoleSuggestions(members=[],sceneId=null){
  const cards=members.map(member=>({id:member.id,move:knownStat(member.move),hp:knownStat(member.hp),maxHp:knownStat(member.maxHp),manual:member.paused||holdingNpcTask(member.task,sceneId)}));
  const available=cards.filter(c=>!c.manual&&c.move!==null);
  const fastest=Math.max(0,...available.map(c=>c.move));
  return new Map(cards.map(c=>{
    const stats={move:c.move,hp:c.hp,maxHp:c.maxHp};
    let recommendation;
    if(c.manual)recommendation={kind:null,label:'Pozostaw ręczny przydział',reason:'NPC wykonuje zadanie wybrane przez MG.'};
    else if(c.move===null)recommendation={kind:null,label:'Brak danych MOVE',reason:'Nie zgaduję statystyki. Przydział pozostaje MG.'};
    else if(c.move===0)recommendation={kind:'observe',label:'Obserwacja w miejscu',reason:'MOVE 0 — postać RPG nie ma dostępnego ruchu.'};
    else if(c.move===fastest)recommendation={kind:'patrol',label:'Patrol / sprawdzanie sygnałów RPG',reason:available.length>1?'Najwyższe dostępne MOVE ('+c.move+') w grupie.':'MOVE '+c.move+'; brak innych NPC do porównania.'};
    else{
      const faster=available.filter(o=>o.move>c.move&&o.hp!==null);
      const fasterHp=faster.length?Math.max(...faster.map(o=>o.hp)):null;
      if(c.hp!==null&&fasterHp!==null&&c.hp>fasterHp)recommendation={kind:'observe',label:'Obserwacja stacjonarna RPG',reason:'MOVE '+c.move+' poniżej '+fastest+'; aktualne HP '+c.hp+' wyższe niż u szybszych porównanych NPC ('+fasterHp+').'};
      else recommendation={kind:'patrol',label:'Patrol / elastyczne zadanie RPG',reason:c.hp===null?'MOVE '+c.move+'; brak potwierdzonego HP.':'MOVE '+c.move+'; brak podstaw do przydziału stacjonarnego.'};
    }
    return [c.id,{stats,...recommendation}];
  }));
}
export function npcTaskRoster(members=[],plans=[],regions=[],objective=null,sceneId=null,planState='none'){
  const byId=new Map(regions.map(r=>[r.id,r]));
  const knownPlans=new Map(plans.map(p=>[p.id,p]));
  const suggestions=npcRoleSuggestions(members,sceneId);
  return members.map(member=>{
    const row={id:member.id,name:String(member.name??'NPC'),suggestion:suggestions.get(member.id),profile:member.profile??null};
    const task=holdingNpcTask(member.task,sceneId)?member.task:null;
    if(task){
      const region=task.region?byId.get(task.region.id):null;
      const linked=Boolean(region&&objective?.purpose==='protect'&&objective.status==='active'&&objective.regions?.some(r=>r.id===task.region.id));
      return {...row,label:npcTaskKinds[task.kind],reason:'Przydział MG',region:task.region?String(region?.name??task.region.name??'Region'):null,regionAvailable:!task.region||Boolean(region),goal:linked?objective.title:null,holding:true};
    }
    if(member.paused)return {...row,label:'Pauza MG',reason:'Ręczne wstrzymanie',holding:true};
    const plan=knownPlans.get(member.id);
    if(plan){
      const label=plan.mode==='patrol'?'Patrol':plan.noise?'Sprawdzenie sygnału RPG':plan.mode==='search'?'Poszukiwanie RPG':'Inne działanie RPG';
      const reason=planState==='draft'?'Podgląd planu MG':'Ostatni wykonany plan';
      return {...row,label,reason,destination:plan.mode==='patrol'?String(plan.targetName??'Punkt'):null,holding:false};
    }
    return {...row,label:'Gotowy do planu',reason:member.route?'Zachowana trasa patrolu':'Brak aktualnego przydziału',holding:false};
  });
}
