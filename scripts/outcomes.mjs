/*
 * Długoterminowy dziennik fikcyjnej kampanii RPG. Wyniki wprowadza MG.
 * Nie jest źródłem decyzji bojowych. Nie zapisuje pozycji, kart ani ukrytych
 * postaci. Kontekst ostatniego planu zawiera wyłącznie ogólne dane gry.
 */
import {normalizeDomains} from './development.mjs';
export const outcomeKinds=Object.freeze({
  patrol:'Patrol',investigate:'Sprawdzenie kontaktu',search:'Poszukiwanie',noise:'Sprawdzenie dywersji',
  guardpatrol:'Ochrona punktów',rush:'Kontakt wręcz',cover:'Osłony',retreat:'Wycofanie',charge:'Szarża',
  dialogue:'Kontakt fabularny',other:'Inna decyzja'
});
export const outcomeResults=Object.freeze({success:'Powodzenie',partial:'Częściowe powodzenie',failure:'Niepowodzenie',unknown:'Brak rozstrzygnięcia'});
// Opcjonalny kontekst wyniku, jawnie wskazany przez MG. Brak pola nie oznacza żadnej przyczyny.
export const outcomeReasons=Object.freeze({map:'Warunki / przeszkoda na mapie',interruption:'Przerwanie zadania',decision:'Decyzja NPC (ocena MG)',other:'Inna przyczyna'});
// Independent fictional signal verdict, confirmed explicitly by the GM.
export const signalVerdicts=Object.freeze({real:'Rzeczywiste zdarzenie',falseAlarm:'Fałszywy alarm',unknown:'Nierozstrzygnięte'});
export const emptyOutcomes=()=>({entries:[]});
export const pendingOutcomeLimit=50;
export const pendingOutcomes=journal=>Array.isArray(journal?.pending)?journal.pending:[];
export const executionLabels=Object.freeze({completed:'Wykonany',contact:'Przerwany: wykryty kontakt',interrupted:'Przerwany: wykonanie nieukończone',task:'Zadanie zamknięte przez MG'});
// Aktywne zadanie jest metadanymi sesji RPG. Nie zmienia logiki planera.
export const activeOutcomeTask=journal=>journal?.activeTask??null;
export function taskCounts(context){
  if(!Number.isSafeInteger(context?.steps)||context.steps<1)return {};
  return {steps:context.steps,interruptions:Math.min(context.steps,Math.max(0,Math.trunc(Number(context.interruptions)||0)))};
}
// Only new, recorded RPG check events can become review suggestions.
// The event's fictional contact identifier is used transiently and never stored here.
export function newRegionProposals(sceneId,regions,previous,next,visits){
  if(!sceneId||!Array.isArray(visits)||!visits.length)return [];
  const checked=r=>new Set([...(r?.inspected??[]),...(r?.roomSearch?.visited??[])]);
  const oldById=new Map((previous?.records??[]).map(r=>[r.id,r]));
  const nextById=new Map((next?.records??[]).map(r=>[r.id,r]));
  const accepted=new Set(visits.filter(v=>v?.goalId&&typeof v.regionId==='string'&&
    checked(nextById.get(v.goalId)).has(v.regionId)&&!checked(oldById.get(v.goalId)).has(v.regionId)).map(v=>v.regionId));
  return regions.filter(r=>accepted.has('region:'+r.id)).map(r=>({sceneId,regionId:r.id,name:r.name}));
}
export function mergeRegionProposals(...lists){
  const unique=new Map();
  for(const list of lists)for(const r of Array.isArray(list)?list:[]){
    if(typeof r?.sceneId!=='string'||!r.sceneId||typeof r?.regionId!=='string'||!r.regionId)continue;
    unique.set(JSON.stringify([r.sceneId,r.regionId]),{sceneId:r.sceneId,regionId:r.regionId,name:String(r.name??'Region')});
  }
  return [...unique.values()];
}
// Stable scene references from executed RPG task steps, never from hidden tokens.
export function mergeTaskScenes(...lists){
  const unique=new Map();
  for(const list of lists)for(const s of Array.isArray(list)?list:[]){
    if(typeof s?.id!=='string'||!s.id)continue;
    unique.set(s.id,{id:s.id,name:String(s.name??'Scena')});
  }
  return [...unique.values()];
}
export function confirmedRegionChecks(entry){
  return mergeRegionProposals(entry?.regionChecks,entry?.regionCheck?[entry.regionCheck]:[]);
}
export function addTaskStep(journal,context,execution){
  if(!context||!Object.hasOwn(outcomeKinds,context.kind)||!['completed','contact','interrupted'].includes(execution))return {journal,revision:null};
  const before=activeOutcomeTask(journal);
  const revision=Math.max(Number(journal?.taskRevision)||0,Number(before?.revision)||0)+1;
  const task=before?{...before,revision,steps:before.steps+1,interruptions:before.interruptions+(execution==='completed'?0:1),lastKind:context.kind,lastExecution:execution}:
    {revision,kind:context.kind,auto:Boolean(context.auto),participants:Math.max(0,Math.trunc(Number(context.participants)||0)),at:String(context.at),stats:normalizeDomains(context.stats),steps:1,interruptions:execution==='completed'?0:1,lastKind:context.kind,lastExecution:execution};
  const scenes=mergeTaskScenes(before?.scenes,context.scenes);
  if(scenes.length)task.scenes=scenes;
  if((before&&(!before.scenes?.length||before.sceneIncomplete))||!context.scenes?.length)task.sceneIncomplete=true;
  const regionProposals=mergeRegionProposals(before?.regionProposals,execution==='completed'?context.regionProposals:[]);
  if(regionProposals.length)task.regionProposals=regionProposals;
  return {journal:{...journal,activeTask:task,taskRevision:revision},revision,before};
}
export function undoTaskStep(journal,revision,before){
  if(activeOutcomeTask(journal)?.revision!==revision)return journal;
  return {...journal,activeTask:before??null};
}
export function finishOutcomeTask(journal){
  const task=activeOutcomeTask(journal);
  if(!task)throw new Error('Nie ma aktywnego zadania do zakończenia.');
  const result=enqueueOutcome(journal,task,'task');
  if(result.full)throw new Error('Kolejka jest pełna; oceń lub pomiń wcześniejsze zadanie. Aktywne zadanie pozostaje otwarte.');
  if(result.key===null)throw new Error('Nie udało się zamknąć zadania.');
  return {...result.journal,activeTask:null};
}
// Kolejka ocen RPG: tylko ogólny kontekst, nie pozycje, identyfikatory postaci ani gotowe wyniki.
export function enqueueOutcome(journal,context,execution='completed'){
  if(!context||!Object.hasOwn(outcomeKinds,context.kind)||!Object.hasOwn(executionLabels,execution))return {journal,key:null};
  const pending=pendingOutcomes(journal);
  if(pending.length>=pendingOutcomeLimit)return {journal,key:null,full:true};
  const next= Math.max(Number(journal?.nextPending)||0,...pending.map(p=>Number(p.key)||0))+1;
  const item={key:next,kind:context.kind,auto:Boolean(context.auto),participants:Math.max(0,Math.trunc(Number(context.participants)||0)),at:String(context.at),stats:normalizeDomains(context.stats),execution,...taskCounts(context),...(context.scenes?.length?{scenes:mergeTaskScenes(context.scenes)}:{}),...(context.sceneIncomplete?{sceneIncomplete:true}:{}),...(execution==='task'&&context.regionProposals?.length?{regionProposals:mergeRegionProposals(context.regionProposals)}:{})};
  return {journal:{...journal,pending:[...pending,item],nextPending:next},key:next};
}
export function removePendingOutcome(journal,key){
  const pending=pendingOutcomes(journal);
  return pending.some(p=>p.key===key)?{...journal,pending:pending.filter(p=>p.key!==key)}:journal;
}
export function resolvePendingOutcome(journal,key,result,note,stats,now=new Date(),regionCheck=null,reason='',signal=''){
  const context=pendingOutcomes(journal).find(p=>p.key===key);
  if(!context)throw new Error('Nie znaleziono decyzji do oceny. Odśwież listę.');
  return removePendingOutcome(appendOutcome(journal,{kind:context.kind,result,note,context,regionCheck,reason,signal},stats,now),key);
}
export function planOutcomeContext({mode,auto,output,stats,scene=null},now=new Date()){
  if(!Object.hasOwn(outcomeKinds,mode))return null;
  if(!Array.isArray(output)||!output.length)return null;
  return {kind:mode,auto:Boolean(auto),participants:output.length,at:now.toISOString(),stats:normalizeDomains(stats),...(scene?.id?{scenes:mergeTaskScenes([scene])}:{})};
}
// MG sam potwierdza historyczne sprawdzenie regionu w zamknietym zadaniu RPG.
export function appendOutcome(journal,{kind,result,note,context=null,regionCheck=null,reason='',signal=''},stats,now=new Date()){
  const selected=Array.isArray(regionCheck)?regionCheck:regionCheck?[regionCheck]:[];
  if(selected.length&&(context?.execution!=='task'||!['success','partial'].includes(result)))throw new Error('Sprawdzenie regionu wymaga zamkniętego zadania z powodzeniem lub częściowym powodzeniem.');
  if(selected.some(r=>!r?.sceneId||!r?.regionId))throw new Error('Brak identyfikatora sceny lub regionu.');
  const checkedRegions=mergeRegionProposals(selected);
  if(checkedRegions.length&&context.scenes?.length&&!context.sceneIncomplete&&checkedRegions.some(r=>!context.scenes.some(s=>s.id===r.sceneId)))throw new Error('Region nie należy do scen zadania.');

  if(!Object.hasOwn(outcomeKinds,kind))throw new Error('Wybierz rodzaj decyzji.');
  if(!Object.hasOwn(outcomeResults,result))throw new Error('Wybierz wynik decyzji.');
  if(reason!==''&&!Object.hasOwn(outcomeReasons,reason))throw new Error('Wybierz prawidłową przyczynę wyniku.');
  if(signal!==''&&(!Object.hasOwn(signalVerdicts,signal)||kind!=='noise'||context?.execution!=='task'))throw new Error('Ocena sygnału wymaga zamkniętego zadania sprawdzenia dywersji.');
  const text=String(note??'').trim();
  if(text.length>1000)throw new Error('Opis: maksymalnie 1000 znaków.');
  if(!context&&!text)throw new Error('Dodaj opis ręcznie zapisanej decyzji.');
  if(context&&context.kind!==kind)throw new Error('Kontekst planu nie odpowiada decyzji.');
  const entries=Array.isArray(journal?.entries)?journal.entries:[];
  if(entries.length>=1000)throw new Error('Dziennik ma 1000 wpisów. Zachowaj historię przed rozszerzeniem.');
  // Jawna allowlista pól eliminuje prywatne identyfikatory oraz pozycje.
  const source=context?{auto:Boolean(context.auto),participants:Math.max(0,Math.trunc(Number(context.participants)||0)),at:String(context.at??now.toISOString()),...(Object.hasOwn(executionLabels,context.execution)?{execution:context.execution}:{}),...taskCounts(context),...(context.scenes?.length?{scenes:mergeTaskScenes(context.scenes)}:{}),...(context.sceneIncomplete?{sceneIncomplete:true}:{})}:null;
  return {...journal,entries:[...entries,{kind,result,note:text,...(reason?{reason}:{}),...(signal?{signal}:{}),at:now.toISOString(),stats:normalizeDomains(context?.stats??stats),source,...(checkedRegions.length===1?{regionCheck:checkedRegions[0]}:checkedRegions.length?{regionChecks:checkedRegions}:{})}]};
}
export function outcomeSummary(journal){
  const summary={};
  for(const entry of Array.isArray(journal?.entries)?journal.entries:[]){
    if(!entry||!Object.hasOwn(outcomeKinds,entry.kind)||!Object.hasOwn(outcomeResults,entry.result))continue;
    const counts=summary[entry.kind]??(summary[entry.kind]={success:0,partial:0,failure:0,unknown:0,total:0});
    counts[entry.result]++;counts.total++;
  }
  return summary;
}

/* Opis statystyczny ocen MG w kampanii RPG, nie prognoza ani reguła zachowania.
 * Nierozstrzygnięte wyniki nie są porażkami; mała próbka nie daje wniosku.
 */
// Starsze oceny pojedynczych ruchów zostają w historii, lecz nie są ocenami całych zadań.
export function taskReviewJournal(journal){
  const entries=Array.isArray(journal?.entries)?journal.entries:[];
  return {entries:entries.filter(e=>!e?.source||e.source.execution==='task'),legacy:entries.filter(e=>e?.source&&e.source.execution!=='task').length};
}
// Descriptive counts of explicit GM labels; never infer causal relationships.
// Only actual graded, closed fictional signal review tasks. No operational conclusions.
export function signalReview(journal){
  const report={total:0,real:0,falseAlarm:0,unknown:0,unlabeled:0};
  for(const entry of journal?.entries??[]){
    if(entry?.kind!=='noise'||entry.source?.execution!=='task'||!Object.hasOwn(outcomeResults,entry.result))continue;
    report.total++;
    if(Object.hasOwn(signalVerdicts,entry.signal))report[entry.signal]++;
    else report.unlabeled++;
  }
  return report;
}
export function outcomeReasonReview(journal){
  const groups=new Map();
  for(const entry of journal?.entries??[]){
    if(!Object.hasOwn(outcomeKinds,entry?.kind)||!Object.hasOwn(outcomeResults,entry?.result))continue;
    const g=groups.get(entry.kind)??{kind:entry.kind,total:0,unlabeled:0,counts:[]};
    g.total++;
    if(Object.hasOwn(outcomeReasons,entry.reason)){
      let row=g.counts.find(r=>r.reason===entry.reason&&r.result===entry.result);
      if(!row){row={reason:entry.reason,result:entry.result,count:0};g.counts.push(row);}
      row.count++;
    }else g.unlabeled++;
    groups.set(entry.kind,g);
  }
  return [...groups.values()];
}
export function outcomeReview(journal){
  const summary=outcomeSummary(journal);
  return Object.keys(outcomeKinds).filter(kind=>summary[kind]).map(kind=>{
    const counts=summary[kind];
    const resolved=counts.success+counts.partial+counts.failure;
    const rate=resolved?Math.round(counts.success/resolved*100):null;
    const majority=['success','partial','failure'].find(result=>counts[result]*2>resolved);
    return {kind,...counts,resolved,rate,observation:resolved===0?'unresolved':resolved<3?'insufficient':majority??'mixed'};
  });
}

/* One reviewed task is counted once. Multi-scene and legacy tasks are separate
 * categories; region confirmations never fabricate scene provenance. */
export function sceneOutcomeReview(journal){
  const groups=new Map();
  for(const entry of taskReviewJournal(journal).entries){
    if(!Object.hasOwn(outcomeKinds,entry?.kind)||!Object.hasOwn(outcomeResults,entry?.result))continue;
    const scenes=mergeTaskScenes(entry.source?.scenes);
    const known=!entry.source?.sceneIncomplete&&scenes.length>0;
    const key=known&&scenes.length===1?'scene:'+scenes[0].id:known?'multiple':'unknown';
    const name=known&&scenes.length===1?scenes[0].name:known?'Wiele scen':'Bez pełnego przypisania sceny';
    const group=groups.get(key)??{name,entries:[]};
    group.name=name;group.entries.push(entry);groups.set(key,group);
  }
  return [...groups.values()].map(g=>({name:g.name,total:g.entries.length,review:outcomeReview(g)}));
}

/* Descriptive suggestions for fictional RPG task results. These are never
 * consumed by the gameplay planner; each requires explicit GM review. */
export function outcomeLessons(journal){
  const groups=new Map();
  for(const [index,e] of (journal?.entries??[]).entries()){
    const scenes=mergeTaskScenes(e?.source?.scenes);
    if(e?.source?.execution!=='task'||e.source.sceneIncomplete||scenes.length!==1||
       !Object.hasOwn(outcomeKinds,e.kind)||!['success','partial','failure'].includes(e.result))continue;
    const scene=scenes[0],key=JSON.stringify([scene.id,e.kind]);
    const g=groups.get(key)??{scene,kind:e.kind,entries:[],evidence:[]};
    g.scene=scene;g.entries.push(e);g.evidence.push({number:index+1,at:String(e.at??''),result:e.result,...(Object.hasOwn(outcomeReasons,e.reason)?{reason:e.reason}:{}),...(e.kind==='noise'&&Object.hasOwn(signalVerdicts,e.signal)?{signal:e.signal}:{})});groups.set(key,g);
  }
  const decisions=Array.isArray(journal?.lessons)?journal.lessons:[];
  return [...groups.values()].filter(g=>g.entries.length>=3).map(g=>{
    const report=outcomeReview(g)[0];
    const id=JSON.stringify([g.scene.id,g.kind,g.evidence.map(e=>[e.number,e.at,e.result])]);
    return {id,scene:g.scene.name,kind:g.kind,evidence:g.evidence,report,reasonReview:outcomeReasonReview(g)[0],status:decisions.find(d=>d.id===id)?.status??'pending'};
  });
}
export function reviewOutcomeLesson(journal,id,status,now=new Date()){
  if(!['accepted','rejected'].includes(status))throw new Error('Nieznana ocena wniosku.');
  const proposal=outcomeLessons(journal).find(p=>p.id===id&&p.status==='pending');
  if(!proposal)throw new Error('Wniosek nieaktualny lub już oceniony.');
  const lessons=Array.isArray(journal?.lessons)?journal.lessons:[];
  if(lessons.length>=1000)throw new Error('Dziennik wniosków jest pełny.');
  return {...journal,lessons:[...lessons,{...proposal,status,reviewedAt:now.toISOString()}]};
}
