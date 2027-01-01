/* Read-only checklist for the GM of a fictional Foundry RPG scene.
 * Reports configuration metadata; does not determine player positions,
 * change scene settings, simulate movement, or issue actions. */
export function buildSceneReadiness(input){
  const checks=[];
  const add=(id,status,label,detail)=>checks.push({id,status,label,detail});
  const generation=Number(input.generation),hasGeneration=input.generation!==null&&input.generation!==undefined&&Number.isFinite(generation);
  add('version',hasGeneration?(generation===12?'ok':'warn'):'info','Wersja Foundry',hasGeneration?'V'+generation+(generation===12?' — zgodna z modułem.':' — moduł przeznaczony dla V12.'):'Wersja nieustalona.');
  add('system',input.systemId?(input.systemId==='cyberpunk-red-core'?'ok':'warn'):'info','System RPG',input.systemId?(input.systemId==='cyberpunk-red-core'?'Cyberpunk RED Core.':'Inny system; zgodność niepotwierdzona.'):'Nie ustalono systemu.');
  add('grid',input.squareGrid===true?'ok':input.squareGrid===false?'warn':'info','Siatka mapy',input.squareGrid===true?'Kwadratowa.':input.squareGrid===false?'Moduł zakłada siatkę kwadratową.':'Nie ustalono typu siatki.');
  add('journal',input.testMode?'warn':'ok','Dziennik ocen',input.testMode?'TEST — wyniki nie trafiają do dziennika kampanii.':'KAMPANIA — zapis ocen sesji.');
  const native=Number(input.regions)||0,recognized=Number(input.recognizedRegions)||0;
  add('regions',input.regionMode&&recognized===0?'warn':recognized>0?'ok':'info','Regiony RPG',native+' na scenie; '+recognized+' rozpoznanych przez moduł. '+(input.regionMode?'Tryb regionów włączony.':'Tryb regionów wyłączony; regiony opcjonalne.'));
  const marked=Number(input.marked)||0,available=Number(input.available)||0,paused=Number(input.paused)||0;
  add('members',marked===0?'info':available===0?'warn':'ok','Oznaczenia NPC',marked+' oznaczonych; '+available+' z widocznym tokenem i kartą.'+(marked===0?' Brak oznaczeń może być zamierzony.':''));
  if(paused>0)add('paused','info','Pauza fabularna MG',paused+' oznaczonych NPC ma wstrzymane zadanie.');
  const sight=Number(input.sightEnabled)||0;
  add('vision',!input.sharedVision?'info':available>0&&sight===0?'warn':'ok','Konfiguracja widoczności',input.sharedVision?'Wspólny wzrok włączony; Vision aktywne na '+sight+'/'+available+' widocznych oznaczonych tokenach. To nie jest test widoczności na mapie.':'Wspólny wzrok wyłączony; ustawienie ręczne MG.');
  add('objective',input.objectiveMissingRefs?'warn':input.hasObjective?'ok':'info','Cel fabularny sceny',input.objectiveMissingRefs?'Zapisany cel odnosi się do niedostępnego regionu.':input.hasObjective?'Zapisano cel fabularny.':'Brak celu; opcjonalny.');
  if(input.active===false)add('viewed','info','Status sceny','Przeglądana scena nie jest aktualnie aktywna dla graczy.');
  return {scene:String(input.sceneName??'Scena RPG'),checks,warnings:checks.filter(c=>c.status==='warn').length};
}
