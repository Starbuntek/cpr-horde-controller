import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSceneReadiness} from '../scripts/scene-readiness.mjs';
import {sceneReadinessMarkup,panelMarkup} from '../scripts/panel.mjs';
const input={sceneName:'<Scene>',generation:12,systemId:'cyberpunk-red-core',squareGrid:true,testMode:false,regions:4,recognizedRegions:4,regionMode:true,marked:2,available:2,paused:0,sharedVision:true,sightEnabled:2,hasObjective:true,objectiveMissingRefs:false,active:true};
test('read-only scene configuration readiness reports existing data without modifications',()=>{
  const before=JSON.stringify(input),v=buildSceneReadiness(input);
  assert.equal(v.warnings,0);assert.equal(v.checks.length,8);assert.equal(JSON.stringify(input),before);
  assert.match(sceneReadinessMarkup(v),/&lt;Scene&gt;/);
  assert.match(panelMarkup(),/data-scene-readiness/);
});
test('scene readiness distinguishes missing configuration and test journal',()=>{
  const v=buildSceneReadiness({...input,generation:13,systemId:'other',squareGrid:false,testMode:true,regions:0,recognizedRegions:0,available:0,sightEnabled:0,objectiveMissingRefs:true,active:false});
  assert.equal(v.warnings,7);
  for(const id of ['version','system','grid','journal','regions','members','objective'])assert.equal(v.checks.find(c=>c.id===id).status,'warn');
  assert.match(sceneReadinessMarkup(v),/TEST/);
});
test('optional region, no NPC, no goal: not a configuration error',()=>{
  const v=buildSceneReadiness({...input,regions:0,recognizedRegions:0,regionMode:false,marked:0,available:0,sightEnabled:0,hasObjective:false,sharedVision:false});
  assert.equal(v.warnings,0);
  assert.equal(v.checks.find(c=>c.id==='regions').status,'info');
  assert.equal(v.checks.find(c=>c.id==='members').status,'info');
});
test('configured Vision is count only, not a sight calculation',()=>{
  const v=buildSceneReadiness({...input,sightEnabled:0,paused:1});
  assert.equal(v.warnings,1);assert.equal(v.checks.find(c=>c.id==='vision').status,'warn');
  assert.equal(v.checks.find(c=>c.id==='paused').status,'info');
});
