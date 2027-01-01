/* Pamięć fabularna postaci RPG. Wyłącznie ręcznie potwierdzone zdarzenia MG.
 * Nie jest wejściem dla planera, alarmu, kart postaci ani mechaniki walki. */
import {normalizeDomains} from './development.mjs';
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
  return {level,characters:[...rows.values()].map(row=>{
    const score=Math.round(row.score*10)/10;
    return {...row,score,stance:score>=3?'open':score<=-3?'distant':'uncertain'};
  }).sort((a,b)=>a.character.localeCompare(b.character,'pl-PL'))};
}
