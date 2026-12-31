/* Wyłącznie jawne obserwacje MG dotyczące postaci fikcyjnej sesji RPG.
 * Nie jest mechanizmem oceny realnych osób, nie czyta ukrytych tokenów
 * i nie zmienia zachowania NPC ani alarmu.
 */
export const patternKinds=Object.freeze({
  dialogue:'Próba rozmowy',aid:'Pomoc / współpraca',aggression:'Agresja w grze',defense:'Samoobrona',
  contactLost:'Utrata kontaktu',cover:'Korzystanie z osłony',repeatedPlan:'Powtórzenie zachowania',
  together:'Trzymanie się razem',apart:'Rozdzielenie grupy'
});
export const patternScopes=Object.freeze({group:'Drużyna',character:'Postać',unknown:'Nieznany podmiot'});
export const emptyPatterns=()=>({entries:[]});
const normalize=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ');
const key=value=>normalize(value).toLocaleLowerCase('pl-PL');
const entriesOf=journal=>Array.isArray(journal?.entries)?journal.entries:[];
function identity(scope,subject){return scope==='character'?key(subject):scope;}
export function appendPattern(journal,{kind,scope,subject,incident,note},now=new Date()){
  if(!Object.hasOwn(patternKinds,kind))throw new Error('Wybierz rodzaj obserwacji RPG.');
  if(!Object.hasOwn(patternScopes,scope))throw new Error('Wybierz, kogo dotyczy obserwacja.');
  const label=scope==='character'?normalize(subject):'';
  if(scope==='character'&&(!label||label.length>80))throw new Error('Podaj nazwę fikcyjnej postaci (1–80 znaków).');
  const event=normalize(incident);
  if(!event||event.length>80)throw new Error('Podaj oznaczenie odrębnego zdarzenia, np. S3-01 (1–80 znaków).');
  const text=String(note??'').trim();
  if(text.length>500)throw new Error('Opis: maksymalnie 500 znaków.');
  const entries=entriesOf(journal);
  if(entries.length>=1000)throw new Error('Dziennik ma 1000 obserwacji. Zachowaj historię przed rozszerzeniem.');
  if(entries.some(e=>e?.kind===kind&&e.scope===scope&&identity(scope,e.subject)===identity(scope,label)&&key(e.incident)===key(event)))
    throw new Error('To zachowanie zostało już zapisane dla tego zdarzenia i podmiotu.');
  return {entries:[...entries,{kind,scope,subject:label,incident:event,note:text,at:now.toISOString(),source:'gm'}]};
}
// Każdy odrębny incydent jest liczony najwyżej raz dla danego zachowania i podmiotu.
// Liczba powtórzeń opisuje historię; nie przesądza o przyczynach, intencjach czy przyszłości.
export function patternReview(journal){
  const groups=new Map();
  for(const entry of entriesOf(journal)){
    if(!entry||!Object.hasOwn(patternKinds,entry.kind)||!Object.hasOwn(patternScopes,entry.scope)||!key(entry.incident))continue;
    const who=identity(entry.scope,entry.subject);
    if(!who)continue;
    const groupKey=JSON.stringify([entry.scope,who,entry.kind]);
    let row=groups.get(groupKey);
    if(!row){row={scope:entry.scope,subject:entry.scope==='character'?normalize(entry.subject):'',kind:entry.kind,incidents:new Set()};groups.set(groupKey,row);}
    row.incidents.add(key(entry.incident));
  }
  return [...groups.values()].map(({incidents,...row})=>({...row,count:incidents.size,status:incidents.size>=3?'repeated':incidents.size===2?'twice':'single'}))
    .sort((a,b)=>a.scope.localeCompare(b.scope)||a.subject.localeCompare(b.subject,'pl')||a.kind.localeCompare(b.kind));
}

/* Hipotezy fabularne: wyłącznie powtarzalność potwierdzonych zdarzeń.
 * Tu nie ma oceny rzeczywistych osób ani wpływu na rozgrywkę.
 */
export const emptyInterpretations=()=>({entries:[]});
const narrativeHypotheses=Object.freeze({
  dialogue:'Rozmowa może być możliwa. Warto pozostawić możliwość dialogu fabularnego.',
  aid:'Współistnienie lub współpraca mogą być możliwe. Motyw pozostaje nieznany.',
  defense:'Zaobserwowano powtarzającą się samoobronę. Nie dowodzi to zamiaru rozpoczęcia konfliktu.',
  aggression:'Agresja w fikcyjnej historii powtórzyła się. Nie rozstrzyga to motywacji ani dalszych zamiarów.'
});
function interpretationKey(row,rows){
  // Każde nowe zdarzenie fabularne tego podmiotu (także przeciwna przesłanka)
  // wymaga ponownego rozpatrzenia, nie nadpisuje wcześniejszej oceny.
  const relevant=rows.filter(r=>r.scope===row.scope&&identity(r.scope,r.subject)===identity(row.scope,row.subject)&&Object.hasOwn(narrativeHypotheses,r.kind))
    .map(r=>[r.kind,r.count]);
  return JSON.stringify([row.scope,identity(row.scope,row.subject),row.kind,relevant]);
}
export function patternHypotheses(patternJournal,interpretations=emptyInterpretations()){
  const rows=patternReview(patternJournal),saved=entriesOf(interpretations);
  return rows.filter(r=>r.scope!=='unknown'&&r.count>=3&&Object.hasOwn(narrativeHypotheses,r.kind)).map(row=>{
    const id=interpretationKey(row,rows);
    const previous=saved.find(e=>e.id===id);
    const alternative=rows.some(r=>r.scope===row.scope&&identity(r.scope,r.subject)===identity(row.scope,row.subject)&&
      ((['dialogue','aid'].includes(row.kind)&&['aggression','defense'].includes(r.kind))||
       (['aggression','defense'].includes(row.kind)&&['dialogue','aid'].includes(r.kind))));
    return {...row,id,hypothesis:narrativeHypotheses[row.kind],
      caveat:alternative?'W historii tego podmiotu są również odmienne zachowania.':'Nie znamy wszystkich zdarzeń ani intencji podmiotu.',
      review:previous?.decision??'pending'};
  });
}
export function reviewHypothesis(patternJournal,interpretations,id,decision,now=new Date()){
  if(!['accepted','rejected'].includes(decision))throw new Error('Wybierz ocenę hipotezy.');
  const proposal=patternHypotheses(patternJournal,interpretations).find(r=>r.id===id);
  if(!proposal||proposal.review!=='pending')throw new Error('Hipoteza jest nieaktualna lub już oceniona. Odśwież analizę.');
  const entries=entriesOf(interpretations);
  if(entries.length>=1000)throw new Error('Dziennik ocen ma 1000 wpisów.');
  return {entries:[...entries,{id,decision,at:now.toISOString(),source:'gm'}]};
}
