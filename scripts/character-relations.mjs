/* Pamięć fabularna postaci RPG. Wyłącznie ręcznie potwierdzone zdarzenia MG.
 * Nie jest wejściem dla planera, alarmu, kart postaci ani mechaniki walki. */
import {normalizeDomains,behaviorismStage} from './development.mjs';
export const characterRelationKinds=Object.freeze({
  dialogue:'Próba rozmowy', aid:'Współpraca / pomoc', aggression:'Agresja fabularna',
  defense:'Samoobrona', neutral:'Neutralne spotkanie'
});
export const emptyCharacterRelations=()=>({entries:[]});
function characterName(value){
  if(typeof value!=='string')throw new Error('Podaj nazwę postaci RPG.');
  const name=value.normalize('NFC').trim().replace(/\s+/gu,' ');
  if(!name||name.length>80||/[\u0000-\u001f\u007f]/u.test(name))throw new Error('Nazwa postaci: od 1 do 80 znaków.');
  return name;
}
const characterKey=name=>name.toLocaleLowerCase('pl-PL');
export function appendCharacterRelation(journal,{character,kind,note},now=new Date()){
  const name=characterName(character),key=characterKey(name);
  if(!Object.hasOwn(characterRelationKinds,kind))throw new Error('Wybierz rodzaj zdarzenia fabularnego.');
  const text=String(note??'').trim();
  if(text.length>500)throw new Error('Opis: maksymalnie 500 znaków.');
  const entries=Array.isArray(journal?.entries)?journal.entries:[];
  if(entries.length>=1000)throw new Error('Dziennik ma 1000 wpisów. Zachowaj historię przed rozszerzeniem.');
  return {entries:[...entries,{character:name,key,kind,note:text,at:now.toISOString()}]};
}
export function summarizeCharacterRelations(journal,stats){
  const level=normalizeDomains(stats).behaviorism;
  const weights={dialogue:1,aid:2,aggression:-2,defense:-2*(10-level)/10,neutral:0};
  const rows=new Map();
  for(const entry of Array.isArray(journal?.entries)?journal.entries:[]){
    if(!entry||typeof entry.character!=='string'||!Object.hasOwn(characterRelationKinds,entry.kind))continue;
    let name;try{name=characterName(entry.character);}catch{continue;}
    const key=characterKey(name);
    let row=rows.get(key);
    if(!row){row={key,character:name,score:0,counts:Object.fromEntries(Object.keys(characterRelationKinds).map(k=>[k,0])),entries:0,recent:[]};rows.set(key,row);}
    row.entries++;row.counts[entry.kind]++;
    row.score=Math.max(-10,Math.min(10,row.score+weights[entry.kind]));
    row.recent.unshift({kind:entry.kind,note:String(entry.note??''),at:String(entry.at??'')});
    if(row.recent.length>3)row.recent.pop();
  }
  const characters=[...rows.values()].map(row=>{
    const score=Math.round(row.score*10)/10;
    return {...row,score,stance:score>=3?'open':score<=-3?'distant':'uncertain'};
  }).sort((a,b)=>a.character.localeCompare(b.character,'pl-PL'));
  return {level,characters,perspective:characterPerspective(characters,stats)};
}
// Gry fabularne: opis zarejestrowanych kontaktów, bez rekomendacji działań.
// Nie przypisujemy zdarzeń nieobserwowanym osobom ani nie odgadujemy motywów.
function characterPerspective(characters,stats){
  const stage=behaviorismStage(stats);
  const totals=Object.fromEntries(Object.keys(characterRelationKinds).map(k=>[k,0]));
  for(const row of characters)for(const kind of Object.keys(totals))totals[kind]+=row.counts[kind];
  const positive=totals.dialogue+totals.aid,conflict=totals.aggression+(stage.id==='collective'?totals.defense:0);
  const pattern=positive&&conflict?'mixed':positive?'contact':conflict?'conflict':totals.defense?'defense':totals.neutral?'neutral':'unknown';
  const base={stage,totals,pattern,insights:[]};
  if(stage.id==='collective')return base;
  return {...base,insights:characters.map(row=>{
    const {dialogue,aid,aggression,defense}=row.counts;
    const cooperation=dialogue+aid,discord=aggression;
    // At least two records before describing repeated behavior; mixed evidence remains mixed.
    const behavior=cooperation&&discord?'mixed':row.entries<2?'limited':cooperation>=2?'contact':discord>=2?'conflict':defense>=2?'defense':'limited';
    const context=stage.id!=='individual'?'unknown':
      cooperation&&discord?'ambiguous':defense&&discord?'ambiguous':defense?'selfDefense':cooperation>=2?'cooperation':discord>=2?'conflict':'unknown';
    return {character:row.character,behavior,context};
  })};
}
