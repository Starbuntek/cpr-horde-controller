/* Niezależny etap rozwoju fikcyjnego Aresa w kampanii RPG. */
export function developmentStage(value){
  const level=Number(value);
  return Number.isInteger(level)&&level>=1&&level<=4?level:4;
}
export function developmentCapabilities(value){
  const level=developmentStage(value);
  return {
    level,
    name:['Instynkt','Adaptacja','Analiza','Strategia'][level-1],
    formation:level>=2,cover:level>=2,retreat:level>=2,charge:level>=2,
    analysis:level>=3,patrol:level>=3,cameras:level>=3,guards:level>=3,
    network:level>=4
  };
}
export function limitBehavior(behavior,value){
  const c=developmentCapabilities(value);
  const mode=behavior.mode;
  if((mode==='cover'&&!c.cover)||(mode==='retreat'&&!c.retreat)||(mode==='charge'&&!c.charge))
    return {mode:'rush',message:c.name+' — ta reakcja jeszcze niedostępna; Ares używa podstawowego ruchu wręcz.'};
  if(['patrol','guardpatrol','noise','search'].includes(mode)&&!c.analysis)
    return {mode:null,message:c.name+' — brak odblokowanego zachowania po utracie kontaktu. MG decyduje o ruchu.'};
  return behavior;
}
