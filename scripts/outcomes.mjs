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
export const emptyOutcomes=()=>({entries:[]});
export function planOutcomeContext({mode,auto,output,stats},now=new Date()){
  if(!Object.hasOwn(outcomeKinds,mode))return null;
  if(!Array.isArray(output)||!output.length)return null;
  return {kind:mode,auto:Boolean(auto),participants:output.length,at:now.toISOString(),stats:normalizeDomains(stats)};
}
export function appendOutcome(journal,{kind,result,note,context=null},stats,now=new Date()){
  if(!Object.hasOwn(outcomeKinds,kind))throw new Error('Wybierz rodzaj decyzji.');
  if(!Object.hasOwn(outcomeResults,result))throw new Error('Wybierz wynik decyzji.');
  const text=String(note??'').trim();
  if(text.length>1000)throw new Error('Opis: maksymalnie 1000 znaków.');
  if(!context&&!text)throw new Error('Dodaj opis ręcznie zapisanej decyzji.');
  if(context&&context.kind!==kind)throw new Error('Kontekst planu nie odpowiada decyzji.');
  const entries=Array.isArray(journal?.entries)?journal.entries:[];
  if(entries.length>=1000)throw new Error('Dziennik ma 1000 wpisów. Zachowaj historię przed rozszerzeniem.');
  // Jawna allowlista pól eliminuje prywatne identyfikatory oraz pozycje.
  const source=context?{auto:Boolean(context.auto),participants:Math.max(0,Math.trunc(Number(context.participants)||0)),at:String(context.at??now.toISOString())}:null;
  return {entries:[...entries,{kind,result,note:text,at:now.toISOString(),stats:normalizeDomains(context?.stats??stats),source}]};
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
