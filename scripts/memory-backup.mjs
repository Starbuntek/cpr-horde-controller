/* Local GM export for virtual RPG journals. Explicit allowlists only.
 * Never exports whole worlds, actor cards, accounts, or current contact memory.
 * No import, network request, or state mutation. */
const sharedKeys=Object.freeze(['initialKnowledge','developmentStats','developmentJournal','relationJournal','patternJournal','patternInterpretations']);
const worldKeys=Object.freeze({campaign:['outcomeJournal','characterRelationJournal'],test:['testOutcomeJournal','testCharacterRelationJournal']});
const sceneKeys=Object.freeze({campaign:['patrolTraversalJournal','rpgSignalJournal','rpgDoorJournal'],test:['testPatrolTraversalJournal','testRpgSignalJournal','testRpgDoorJournal']});
const clone=value=>JSON.parse(JSON.stringify(value));
function collect(keys,read){
  const entries=[];
  for(const key of keys){
    const value=read(key);
    if(value!==undefined&&value!==null)entries.push([key,clone(value)]);
  }
  return Object.fromEntries(entries);
}
export function buildMemoryBackup({mode,version,worldRead,scenes=[],now=new Date()}){
  if(!Object.hasOwn(worldKeys,mode))throw new Error('Wybierz eksport kampanii albo testów.');
  const at=now.toISOString(),sceneJournals=[];
  const seen=new Set();
  for(const scene of scenes){
    if(!scene?.id||seen.has(scene.id))continue;
    seen.add(scene.id);
    const flags=collect(sceneKeys[mode],key=>scene.readFlag(key));
    if(Object.keys(flags).length)sceneJournals.push({sceneId:String(scene.id),sceneName:String(scene.name??''),flags});
  }
  const data={format:'cpr-ares-memory-backup',formatVersion:1,moduleVersion:String(version??'unknown'),mode,exportedAt:at,
    // These older records are not test-mode-specific in the module.
    sharedWorld:mode==='campaign'?collect(sharedKeys,worldRead):{},
    world:collect(worldKeys[mode],worldRead),
    sceneJournals};
  return {filename:'ares-memory-'+mode+'-'+at.replace(/[:.]/g,'-')+'.json',data};
}
