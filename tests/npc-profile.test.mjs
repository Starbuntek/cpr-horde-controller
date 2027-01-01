import test from 'node:test';
import assert from 'node:assert/strict';
import {cprNpcProfile} from '../scripts/npc-profile.mjs';
import {npcTaskRoster} from '../scripts/npc-tasks.mjs';
import {npcProfileMarkup,npcTaskRosterMarkup} from '../scripts/panel.mjs';
const skill=(name,stat,level)=>({type:'skill',name,system:{stat,level}});
const weapon=(name,weaponSkill,isRanged,equipped='equipped')=>({type:'weapon',name,system:{weaponSkill,isRanged,equipped}});
const actor=()=>({type:'mook',system:{stats:{move:{value:8},int:{value:6},dex:{value:8},ref:{value:7},body:{value:10}},derivedStats:{hp:{value:40,max:50}},externalData:{currentArmorBody:{value:9}}},items:[
  skill('Perception','int',6),skill('Evasion','dex',7),skill('Melee Weapon','dex',5),skill('Handgun','ref',4),skill('Shoulder Arms','ref',10),
  weapon('Blade','Melee Weapon',false),weapon('Pistol','Handgun',true),weapon('Stored','Shoulder Arms',true,'owned')
]});
const scores=p=>Object.fromEntries(p.roles.map(r=>[r.id,r.score]));
test('RPG profile uses CPR skill and current character-card values, not inventory-only weapons',()=>{
  const a=actor(),original=structuredClone(a),p=cprNpcProfile(a);
  assert.deepEqual(scores(p),{scout:83,melee:78,ranged:61,guard:77});
  assert.equal(p.stats.sp,9);assert.equal(p.stats.evasion,15);
  assert.match(p.roles[2].evidence,/Handgun/);assert.doesNotMatch(p.roles[2].evidence,/Shoulder Arms/);
  assert.deepEqual(a,original);
  a.system.derivedStats.hp.value=10;a.system.externalData.currentArmorBody.value=0;
  assert.equal(scores(cprNpcProfile(a)).guard,40);
});
test('Missing RPG skills or equipment yield unknown, localized names work, unsupported actors decline',()=>{
  const a=actor();a.items=a.items.filter(i=>i.name!=='Evasion'&&i.name!=='Perception'&&i.type!=='weapon');
  a.items.push(skill('Unik','dex',6),skill('Spostrzegawczość','int',4));
  const p=cprNpcProfile(a,{localize:k=>k.endsWith('.evasion')?'Unik':k.endsWith('.perception')?'Spostrzegawczość':k});
  assert.equal(p.stats.evasion,14);assert.equal(p.stats.perception,10);assert.equal(scores(p).ranged,null);assert.equal(scores(p).melee,null);
  assert.equal(cprNpcProfile({type:'container'}),null);
  const unknown=cprNpcProfile({type:'mook',items:[],system:{}});assert.deepEqual(scores(unknown),{scout:null,melee:null,ranged:null,guard:null});
});
test('Profiles are independently visible under a collapsed RPG detail, never a task command',()=>{
  const p=cprNpcProfile(actor());p.roles[0].evidence='<script>';
  const roster=npcTaskRoster([{id:'npc',name:'NPC',move:8,hp:40,profile:p,paused:true}],[],[],null,'scene');
  assert.equal(roster[0].suggestion.kind,null);
  const html=npcTaskRosterMarkup(roster,true);assert.match(html,/<details/);assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/data-npc-suggestion="npc"/);assert.match(npcProfileMarkup(p),/83\/100/);
});
