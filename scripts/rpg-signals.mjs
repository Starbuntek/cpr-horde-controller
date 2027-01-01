// Abstract tabletop RPG signal cards. A fair d6 is rolled once per game event.
// No physical-world model, target location, or combat decision is learned.
export const signalKinds=Object.freeze({generic:'Inna dywersja RPG',sound:'Hałas RPG',digital:'Sygnał cyfrowy RPG'});
export const signalResults=Object.freeze({real:'Potwierdzony',falseAlarm:'Fałszywy',unknown:'Nierozstrzygnięty'});
export const emptySignalJournal=()=>({version:1,pending:[],entries:[]});
export function signalJournal(raw){
  try{const j=typeof raw==='string'?JSON.parse(raw):raw;return j?.version===1&&Array.isArray(j.pending)&&Array.isArray(j.entries)?j:emptySignalJournal();}
  catch{return emptySignalJournal();}
}
export function signalConfidence(journal,kind){
  let doubt=0,real=0,falseAlarm=0,unknown=0;
  for(const entry of journal?.entries??[]){
    if(entry.kind!==kind)continue;
    if(entry.result==='falseAlarm'){falseAlarm++;doubt=Math.min(4,doubt+1);}
    if(entry.result==='real'){real++;doubt=Math.max(0,doubt-2);}
    if(entry.result==='unknown')unknown++;
  }
  return {doubt,real,falseAlarm,unknown,skipFaces:Math.max(0,doubt-1)};
}
export function gameSignal(journal,kind,id,roll,testMode=false){
  if(!Object.hasOwn(signalKinds,kind))throw new Error('Wybierz rodzaj sygnału RPG.');
  if(typeof id!=='string'||!id||!Number.isInteger(roll)||roll<1||roll>6)throw new Error('Nieprawidłowy identyfikator lub rzut RPG.');
  const {skipFaces}=signalConfidence(journal,kind);
  return {id,kind,roll,skipFaces,skip:roll<=skipFaces,testMode:Boolean(testMode),forced:false};
}
export function queueGameSignal(journal,signal,at){
  const j=signalJournal(journal);
  if(!signal?.id||!Object.hasOwn(signalKinds,signal.kind)||j.pending.some(e=>e.id===signal.id)||j.entries.some(e=>e.id===signal.id))return j;
  if(j.pending.length>=50)throw new Error('50 sygnałów czeka na ocenę RPG. Oceń zakończone zdarzenie.');
  return {...j,pending:[...j.pending,{id:signal.id,kind:signal.kind,at:String(at)}]};
}
export function resolveGameSignal(journal,id,result){
  const j=signalJournal(journal),p=j.pending.find(e=>e.id===id);
  if(!p||!Object.hasOwn(signalResults,result))throw new Error('Wybierz zakończony sygnał i wynik RPG.');
  if(j.entries.length>=1000)throw new Error('Dziennik sygnałów ma 1000 wpisów.');
  return {...j,pending:j.pending.filter(e=>e.id!==id),entries:[...j.entries,{...p,result}]};
}
export function gameSignalBehavior(behavior,view,{assigned,override,testMode}){
  const s=view?.noise?.gameSignal;
  if(behavior?.mode!=='noise'||!s?.skip||s.forced||s.testMode!==Boolean(testMode)||override!==null||view.hostile||view.lost?.length)return behavior;
  return {mode:assigned?'patrol':null,message:'SYGNAŁ RPG: wynik k6 oznacza pominięcie; MG może wymusić sprawdzenie.'};
}
