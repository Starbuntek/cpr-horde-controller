/*
 * Read-only model wiedzy fikcyjnego Aresa na planszy RPG.
 * Nie używa puli ukrytych kandydatów, aktualnych pozycji ani kart postaci.
 * Nie podejmuje decyzji, tylko rozdziela źródła istniejących danych.
 */
import {outcomeSummary,outcomeReview,taskReviewJournal,confirmedRegionChecks,sceneOutcomeReview,outcomeLessons,outcomeReasonReview,signalReview} from './outcomes.mjs';
import {patternReview,patternHypotheses} from './patterns.mjs';
// Wyłącznie spis geometrii gry i jawnych wpisów w bieżącej pamięci.
// Odnotowane sprawdzenie nie oznacza, że region jest pusty ani bezpieczny.
export function regionInventory(regions=[],records=[],memoryAvailable=false,sceneId=null,outcomes={}){
  const historical=new Map();
  if(sceneId)for(const e of outcomes.entries??[]){
    if(e?.source?.execution==='task'&&['success','partial'].includes(e.result))
      for(const r of confirmedRegionChecks(e))if(r.sceneId===sceneId)
        historical.set(r.regionId,(historical.get(r.regionId)??0)+1);
  }
  const confirmed=new Set(memoryAvailable?records.flatMap(r=>[...(r.inspected??[]),...(r.roomSearch?.visited??[])]):[]);
  return regions.map(r=>({name:String(r.name??'Region'),source:r.generated?'generated':'manual',
    status:!memoryAvailable?'unavailable':confirmed.has('region:'+r.id)?'checked':'unconfirmed',...(historical.has(r.id)?{historicalChecks:historical.get(r.id)}:{})}));
}
// The GM's authored starting profile is a narrative reference, not a scored experience.
export const initialKnowledgeLimit=4000;
export function normalizeInitialKnowledge(value){
  if(typeof value!=='string')throw new Error('Wiedza początkowa musi być tekstem.');
  const text=value.trim();
  if(text.length>initialKnowledgeLimit)throw new Error('Wiedza początkowa: maksymalnie 4000 znaków.');
  return text;
}
export function knowledgeSnapshot({shared=false,observers=0,errors=0,memoryEnabled=false,visible=[],memory={},expected=0,profile='auto',behavior={},local=1,network=1,override=null,effective=0,relation={},outcomes={},patterns={},interpretations={},mapRegions=[],sceneId=null,outcomeTest=false,initialKnowledge='',sceneObjective=null,protectedRooms=[]}={}){
  const valid=Boolean(shared&&observers>0&&!errors);
  const seen=valid?visible:[];
  const knownIds=new Set(seen.map(t=>t.id));
  const history=memoryEnabled&&shared?(memory.records??[]):[];
  const remembered=history.filter(r=>!knownIds.has(r.id));
  for(const record of remembered)knownIds.add(record.id);
  const declared=Number(expected);
  const expectedCount=Number.isFinite(declared)&&declared>0?Math.floor(declared):null;
  const counts=Object.values(outcomeSummary(outcomes)).reduce((acc,r)=>{
    for(const k of Object.keys(acc))acc[k]+=r[k]??0;return acc;
  },{total:0,success:0,partial:0,failure:0,unknown:0});
  const taskReview=taskReviewJournal(outcomes);
  return {
    initialKnowledge:typeof initialKnowledge==='string'?initialKnowledge:'',
    sceneObjective,protectedRooms,
    observation:{
      available:valid,reason:!shared?'disabled':errors?'error':!observers?'noObservers':null,observers:Math.max(0,Number(observers)||0),
      contacts:valid?seen.map(t=>({name:String(t.name??'Kontakt')})):null
    },
    memory:{enabled:Boolean(memoryEnabled&&shared),tick:Number(memory.tick)||0,
      contacts:remembered.map(r=>({name:String(r.name??'Zapamiętany kontakt'),age:Math.max(0,Number(r.age)||0),checked:!!r.checked})),
      signal:Boolean(memoryEnabled&&shared&&memory.noise),signalRemaining:memoryEnabled&&shared&&memory.noise?Math.max(0,Number(memory.noise.until)-Number(memory.tick)):null
    },
    inference:{expected:expectedCount,known:knownIds.size,unconfirmed:valid&&expectedCount!==null?Math.max(0,expectedCount-knownIds.size):null},
    regions:regionInventory(mapRegions,history,memoryEnabled&&shared,sceneId,outcomes),
    outcomeTest,lessons:outcomeLessons(outcomes),lessonHistory:(outcomes.lessons??[]).filter(l=>l.status==='accepted'||l.status==='rejected').slice(-25),experiences:outcomeReview(taskReview),outcomeReasons:outcomeReasonReview(taskReview),signalReview:signalReview(taskReview),sceneExperiences:sceneOutcomeReview(outcomes),legacyOutcomes:taskReview.legacy,patterns:patternReview(patterns),hypotheses:patternHypotheses(patterns,interpretations),
    judgment:{hostile:!!memory.hostile,score:Number(relation.score)||0,entries:Number(relation.entries)||0,recommendation:relation.recommendation??'unknown',dismissed:!!relation.dismissed,outcomes:counts},
    decision:{profile,mode:profile==='auto'?(behavior.mode??null):profile,reason:profile==='auto'?String(behavior.message??'Brak uzasadnienia.'):'Profil ręczny wybrany przez MG.',
      source:profile!=='auto'?'manual':!valid||!memoryEnabled?'unavailable':override!==null?'override':network>local?'network':'local',local,network,override,effective}
  };
}

/* Wyjaśnia przerwanie zatwierdzonego ruchu na planszy RPG; nie zmienia decyzji. */
export function contactInterruptionMessage(mode,visible=[],visibleAtPlan=[]){
  const prefix=mode==='door'?'Wykryto cel po otwarciu drzwi — zatrzymano poszukiwanie.':
    mode==='patrol'?'Wykryto cel podczas patrolu — ruch zatrzymany.':
    'Wykryto cel podczas poszukiwania — ruch zatrzymany.';
  const known=new Set(visibleAtPlan),contacts=[...new Map(visible.map(t=>[t.id,t])).values()];
  const added=contacts.filter(t=>!known.has(t.id)),shown=added.length?added:contacts;
  const names=shown.map(t=>String(t.name??'Kontakt')).join(', ');
  return prefix+' '+(added.length?'Nowe kontakty względem planu: ':'Aktualnie widoczne kontakty: ')+shown.length+
    (names?' ('+names+')':'')+'. Przelicz plan, aby uwzględnić obserwację.';
}
