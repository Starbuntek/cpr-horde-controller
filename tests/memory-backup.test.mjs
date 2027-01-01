import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildMemoryBackup} from '../scripts/memory-backup.mjs';
import {panelMarkup} from '../scripts/panel.mjs';
const world={initialKnowledge:'RPG lore',developmentStats:{behaviorism:0},developmentJournal:{entries:[]},relationJournal:{entries:[]},patternJournal:{entries:[]},patternInterpretations:{},outcomeJournal:{entries:['campaign']},characterRelationJournal:{entries:['campaign character']},testOutcomeJournal:{entries:['test']},testCharacterRelationJournal:{entries:['test character']},password:'not part of backup',memory:{contacts:['do not export']}};
const flags={patrolTraversalJournal:'{"entries":["campaign"]}',rpgSignalJournal:{real:1},rpgDoorJournal:'{}',testPatrolTraversalJournal:'{"entries":["test"]}',testRpgSignalJournal:{false:1},testRpgDoorJournal:'{}',memory:{contact:'do not export'}};
const at=new Date('2045-01-02T03:04:05.123Z');
test('campaign and test memory exports use isolated explicit allowlists',()=>{
  const keys=[],sceneKeys=[],read=(key)=>{keys.push(key);return world[key];};
  const scene={id:'RPG-1',name:'Fictional map',readFlag:key=>{sceneKeys.push(key);return flags[key];}};
  const campaign=buildMemoryBackup({mode:'campaign',version:'0.3.84',worldRead:read,scenes:[scene,scene],now:at});
  assert.equal(campaign.filename,'ares-memory-campaign-2045-01-02T03-04-05-123Z.json');
  assert.equal(campaign.data.formatVersion,1);assert.equal(campaign.data.mode,'campaign');
  assert.deepEqual(campaign.data.world.outcomeJournal,world.outcomeJournal);
  assert.deepEqual(campaign.data.sharedWorld.developmentStats,world.developmentStats);
  assert.equal(campaign.data.sceneJournals.length,1);
  assert.equal(campaign.data.sceneJournals[0].flags.patrolTraversalJournal,flags.patrolTraversalJournal);
  assert.ok(keys.every(k=>!k.startsWith('test')&&k!=='password'&&k!=='memory'));
  assert.ok(sceneKeys.every(k=>!k.startsWith('test')&&k!=='memory'));
  keys.length=0;sceneKeys.length=0;
  const testCopy=buildMemoryBackup({mode:'test',worldRead:read,scenes:[scene],now:at});
  assert.deepEqual(testCopy.data.sharedWorld,{});
  assert.deepEqual(testCopy.data.world,{testOutcomeJournal:world.testOutcomeJournal,testCharacterRelationJournal:world.testCharacterRelationJournal});
  assert.ok(keys.every(k=>k.startsWith('test')));assert.ok(sceneKeys.every(k=>k.startsWith('test')));
  assert.equal(testCopy.data.sceneJournals[0].flags.testPatrolTraversalJournal,flags.testPatrolTraversalJournal);
  campaign.data.world.outcomeJournal.entries.push('new');
  assert.deepEqual(world.outcomeJournal.entries,['campaign']);
  assert.doesNotMatch(JSON.stringify(campaign.data),/do not export|not part of backup|test character/);
  assert.match(panelMarkup(),/data-action="export-memory-campaign"/);
  assert.match(panelMarkup(),/data-action="export-memory-test"/);
});
test('unknown mode rejected and absent scene journals omitted',()=>{
  assert.throws(()=>buildMemoryBackup({mode:'all',worldRead:()=>null}));
  const v=buildMemoryBackup({mode:'test',worldRead:()=>null,scenes:[{id:'empty',readFlag:()=>null}],now:at});
  assert.deepEqual(v.data.world,{});assert.deepEqual(v.data.sceneJournals,[]);
});

test('shipped module version matches manifest, panel and backup header',async()=>{
  const {readFileSync}=await import('node:fs');
  const {MODULE_VERSION}=await import('../scripts/version.mjs');
  const manifest=JSON.parse(readFileSync(new URL('../module.json',import.meta.url),'utf8'));
  assert.equal(MODULE_VERSION,manifest.version);
  assert.ok(panelMarkup().includes('v'+MODULE_VERSION+' · CPR'));
  const v=buildMemoryBackup({mode:'test',version:MODULE_VERSION,worldRead:()=>null});
  assert.equal(v.data.moduleVersion,manifest.version);
});
