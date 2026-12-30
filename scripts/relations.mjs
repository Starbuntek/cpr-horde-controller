/*
 * Fabularna ocena relacji fikcyjnego Aresa z drużyną RPG.
 * Wyłącznie zdarzenia potwierdzone przez MG; nie odczytuje ukrytych tokenów,
 * kart ani rzutów. Wynik to sugestia, a nie zmiana stanu walki.
 */
import {normalizeDomains} from './development.mjs';
export const relationEvents=Object.freeze({
  aggression:'Agresja drużyny',
  defense:'Samoobrona drużyny',
  dialogue:'Pokojowy kontakt',
  aid:'Pomoc Aresowi'
});
export const emptyRelations=()=>({entries:[]});
export function appendRelation(journal,{kind,note},now=new Date()){
  if(!Object.hasOwn(relationEvents,kind))throw new Error('Wybierz rodzaj zaobserwowanego zdarzenia.');
  const text=String(note??'').trim();
  if(text.length>500)throw new Error('Opis: maksymalnie 500 znaków.');
  const entries=Array.isArray(journal?.entries)?journal.entries:[];
  if(entries.length>=500)throw new Error('Dziennik relacji ma 500 wpisów. Zachowaj historię przed rozszerzeniem.');
  return {entries:[...entries,{kind,note:text,at:now.toISOString()}]};
}
export function assessRelations(journal,stats,{hostile=false,rejected=null}={}){
  const level=normalizeDomains(stats).behaviorism;
  const entries=(Array.isArray(journal?.entries)?journal.entries:[]).filter(e=>e&&Object.hasOwn(relationEvents,e.kind));
  const counts=Object.fromEntries(Object.keys(relationEvents).map(key=>[key,0]));
  // Wyższa behawiorystyka = większe rozróżnienie samoobrony od agresji.
  // Pokojowe zdarzenia mogą stopniowo naprawić relację. Na razie MG
  // ręcznie klasyfikuje to, co Ares miał okazję faktycznie zaobserwować.
  const weights={aggression:2,defense:2*(10-level)/10,dialogue:-1,aid:-2};
  let score=0;
  for(const entry of entries){counts[entry.kind]++;score=Math.max(0,Math.min(10,score+weights[entry.kind]));}
  score=Math.round(score*10)/10;
  const recommendation=entries.length?(score>=4?'hostile':score>0?'caution':'peaceful'):'unknown';
  const action=recommendation==='hostile'&&!hostile?'hostile':recommendation==='peaceful'&&hostile?'peaceful':null;
  // Klucz odrzucenia obowiązuje do kolejnego zdarzenia lub zmiany wiedzy.
  const key=entries.length+':'+level+':'+recommendation+':'+Boolean(hostile);
  return {score,level,counts,entries:entries.length,recommendation,action,key,dismissed:Boolean(action&&rejected===key)};
}
