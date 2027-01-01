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
export function npcTaskRoster(members=[],plans=[],regions=[],objective=null,sceneId=null,planState='none'){
  const byId=new Map(regions.map(r=>[r.id,r]));
  const knownPlans=new Map(plans.map(p=>[p.id,p]));
  return members.map(member=>{
    const row={id:member.id,name:String(member.name??'NPC')};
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
