/* Niezależny etap rozwoju fikcyjnego Aresa w kampanii RPG. */
export function developmentStage(value){
  const level=Number(value);
  return Number.isInteger(level)&&level>=1&&level<=4?level:4;
}
export function developmentCapabilities(value){
  const level=developmentStage(value);
  return {
    level,mode:'presets',
    name:['Instynkt','Adaptacja','Analiza','Strategia'][level-1],
    formation:level>=2,cover:level>=2,retreat:level>=2,charge:level>=2,
    analysis:level>=3,patrol:level>=3,cameras:level>=3,guards:level>=3,search:level>=3,noise:level>=3,
    network:level>=4
  };
}
export function limitBehavior(behavior,value,view=null,{assigned=0}={}){
  const c=value&&typeof value==='object'?value:developmentCapabilities(value);
  const mode=behavior.mode;
  if((mode==='cover'&&!c.cover)||(mode==='retreat'&&!c.retreat)||(mode==='charge'&&!c.charge))
    return {mode:'rush',message:c.name+' — ta reakcja jeszcze niedostępna; Ares używa podstawowego ruchu wręcz.'};
  if(mode==='guardpatrol'&&!c.guards&&c.patrol)return {mode:'patrol',message:'Podstawowy patrol — zaawansowane pilnowanie punktów wymaga Strategii 3.'};
  if(mode==='search'&&!c.search&&c.noise&&view?.noise)
    return {mode:'noise',message:'Podstawowa dywersja - poszukiwanie zapamiętanej pozycji wymaga Adaptacji 2.'};
  // Na początkowym poziomie NPC nie poznaje pozycji ukrytej postaci.
  // Jeśli nie ma jeszcze wyuczonego poszukiwania, wraca do istniejącej trasy.
  if(mode==='search'&&!c.search&&c.patrol&&view&&assigned>0)
    return {mode:'patrol',resumePatrol:true,message:'Utracono kontakt. Kontynuuj zwykły patrol; poszukiwanie wymaga Adaptacji 2.'};
  if((mode==='patrol'&&!c.patrol)||(mode==='guardpatrol'&&!c.guards)||(mode==='noise'&&!c.noise)||(mode==='search'&&!c.search))
    return {mode:null,message:c.name+' — brak odblokowanego zachowania po utracie kontaktu. MG decyduje o ruchu.'};
  return behavior;
}

// Cztery niezależne dziedziny fabularnego rozwoju. Wyniki i progi są
// mechaniką gry, a zrozumienie ludzi pozostaje notatką fabularną MG.
export const defaultDomains=()=>({strategy:0,technology:5,adaptation:0,behaviorism:0});
export function normalizeDomains(raw={}){
  const defaults=defaultDomains();
  return Object.fromEntries(Object.entries(defaults).map(([k,v])=>{
    const n=Number(raw?.[k]??v);return [k,Number.isFinite(n)?Math.max(0,Math.min(10,Math.round(n))):v];
  }));
}
export function domainCapabilities(raw){
  const stats=normalizeDomains(raw),s=stats.strategy,t=stats.technology,a=stats.adaptation;
  return {mode:'domains',name:'Dziedziny',stats,
    formation:true,patrol:true,noise:true,adaptivePatrol:s>=1,fastResponse:s>=2,guards:s>=3,analysis:s>=4,
    cover:a>=1,retreat:a>=2,search:a>=2,charge:a>=3,
    cameras:t>=2,network:t>=5
  };
}

/** Dziennik kampanii: wyłącznie notatki MG, bez automatycznych zmian statystyk. */
export const domainNames=Object.freeze({strategy:'Strategia',technology:'Wiedza technologiczna',adaptation:'Adaptacja',behaviorism:'Behawiorystyka'});
export function appendExperience(journal,{session,domain,note},stats,now=new Date()){
  if(!Object.hasOwn(domainNames,domain))throw new Error('Wybierz dziedzinę rozwoju.');
  const title=String(session??'').trim(),text=String(note??'').trim();
  if(!title||title.length>80)throw new Error('Podaj nazwę sesji (1–80 znaków).');
  if(!text||text.length>1500)throw new Error('Podaj notatkę (1–1500 znaków).');
  const previous=Array.isArray(journal?.entries)?journal.entries:[];
  if(previous.length>=500)throw new Error('Dziennik ma 500 wpisów. Zachowaj historię przed dalszym rozszerzeniem.');
  return {entries:[...previous,{session:title,domain,note:text,at:now.toISOString(),stats:normalizeDomains(stats)}]};
}

// Fabularne progi rozumienia osób, niezależne od silnika ruchu i walki.
export const behaviorismStages=Object.freeze([
  Object.freeze({level:0,max:2,id:'collective',label:'Myślenie zbiorowe',description:'Ares interpretuje zapisane kontakty wspólnie, nie rozumie odrębnych intencji.'}),
  Object.freeze({level:3,max:5,id:'differences',label:'Rozpoznawanie różnic',description:'Ares rozpoznaje różne zachowania postaci, ale nie zna ich motywacji.'}),
  Object.freeze({level:6,max:10,id:'individual',label:'Rozumienie jednostek',description:'Ares interpretuje potwierdzony kontekst kontaktu każdej postaci; intencje pozostają hipotezą MG.'})
]);
export function behaviorismStage(raw){
  const level=normalizeDomains(raw).behaviorism;
  return behaviorismStages.find(s=>level>=s.level&&level<=s.max);
}
/** Prezentacja uzgodnionych progów RPG. Nie zmienia reguł ani poziomów. */
const domainFeatures={
  strategy:[
    {level:0,label:'Podstawowy patrol, koordynacja, dywersja',keys:['formation','patrol','noise']},
    {level:1,label:'Zmienne priorytety punktów',keys:['adaptivePatrol']},
    {level:2,label:'Wybór NPC wg MOVE przy dywersji',keys:['fastResponse']},
    {level:3,label:'Ważne punkty i przydziały',keys:['guards']},
    {level:4,label:'Analiza pomieszczeń i ocen',keys:['analysis']}
  ],
  technology:[
    {level:2,label:'Lokalne kamery na mapie',keys:['cameras']},
    {level:5,label:'Wspólny stan alarmu scen',keys:['network']}
  ],
  adaptation:[
    {level:1,label:'Osłony w grze',keys:['cover']},
    {level:2,label:'Wycofanie i ostatnia znana pozycja',keys:['retreat','search']},
    {level:3,label:'Kampanijna szarża',keys:['charge']}
  ],
  behaviorism:behaviorismStages.map(s=>({level:s.level,label:s.label,keys:[]}))
};
export function domainProgress(raw){
  const caps=domainCapabilities(raw);
  return Object.fromEntries(Object.keys(domainNames).map(key=>{
    const level=caps.stats[key],features=domainFeatures[key].map(f=>({level:f.level,label:f.label,unlocked:level>=f.level&&f.keys.every(k=>caps[k])}));
    return [key,{level,features,next:features.find(f=>!f.unlocked)?.level??null,narrative:key==='behaviorism'}];
  }));
}
