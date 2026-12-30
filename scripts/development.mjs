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
export function limitBehavior(behavior,value){
  const c=value&&typeof value==='object'?value:developmentCapabilities(value);
  const mode=behavior.mode;
  if((mode==='cover'&&!c.cover)||(mode==='retreat'&&!c.retreat)||(mode==='charge'&&!c.charge))
    return {mode:'rush',message:c.name+' — ta reakcja jeszcze niedostępna; Ares używa podstawowego ruchu wręcz.'};
  if(mode==='guardpatrol'&&!c.guards&&c.patrol)return {mode:'patrol',message:'Podstawowy patrol — zaawansowane pilnowanie punktów wymaga Strategii 3.'};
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
