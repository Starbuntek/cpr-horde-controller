import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,observeMemory,memoryView,checkMemory,cameraSweep,nextCamera} from '../scripts/memory.mjs';
import {planSearch} from '../scripts/planner.mjs';
const pc={id:'p',name:'PC',x:200,y:300,w:100,h:100};
test('first sight suspicion, second sustained observation step alarm, lost target search, expiration calm',()=>{
 let m=observeMemory(emptyMemory(),[pc]);assert.equal(memoryView(m,['p']).status,'suspicion');
 m=observeMemory(m,[pc]);assert.equal(memoryView(m,['p']).status,'suspicion');
 m=observeMemory(m,[pc],{advance:true});assert.equal(memoryView(m,['p']).status,'alarm');
 m=observeMemory(m,[]);assert.equal(memoryView(m,[]).status,'search');assert.deepEqual(memoryView(m,[]).lost[0].x,200);
 for(let i=0;i<3;i++)m=observeMemory(m,[],{advance:true});assert.equal(memoryView(m,[]).status,'calm');assert.equal(m.records.length,0);
});
test('checked position is no longer a search goal until the target is detected again',()=>{
 let m=observeMemory(emptyMemory(),[pc]);m=observeMemory(m,[]);m=checkMemory(m,['p']);assert.equal(memoryView(m,[]).lost.length,0);
 m=observeMemory(m,[{...pc,x:600}]);assert.equal(m.records[0].x,600);assert.equal(m.records[0].checked,false);
});
test('camera remains stationary and rotation bounces at the ends of its arc',()=>{
 let s=cameraSweep(350,180,45);const rotations=[];for(let i=0;i<5;i++){const n=nextCamera(s);rotations.push(n.rotation);s=n.sweep;}
 assert.deepEqual(rotations,[35,80,35,350,305]);
});
test('search heads to exact recorded position and never suggests an attack',()=>{
 const npc={id:'a',name:'NPC',x:0,y:300,w:100,h:100,budget:2};
 const result=planSearch({members:[npc],goals:[pc],obstacles:[npc],step:100,budget:2,bounds:{x:0,y:0,w:1000,h:1000},canStep:()=>true})[0];
 assert.deepEqual(result.end,{x:200,y:300});assert.equal(result.arrived,true);assert.equal(result.adjacent,false);assert.equal(result.targetId,'memory:p');
});

test('Ares does not treat broken or disabled vision as calm',async()=>{
 const {aresBehavior}=await import('../scripts/memory.mjs');
 const input={view:{status:'calm'},memory:true,shared:true,eyes:1,assigned:1};
 assert.equal(aresBehavior(input).mode,'patrol');
 for(const change of [{eyes:0},{errors:1},{shared:false},{memory:false},{assigned:0}])
   assert.equal(aresBehavior({...input,...change}).mode,null);
 assert.equal(aresBehavior({...input,view:{status:'search'}}).mode,'search');
 assert.equal(aresBehavior({...input,view:{status:'suspicion'}}).mode,null);
 assert.equal(aresBehavior({...input,view:{status:'alarm'}}).mode,null);
});

test('room investigation lasts a bounded extra window then expires',async()=>{
 const {observeMemory,memoryView,updateRoomMemory}=await import('../scripts/memory.mjs');
 let m=observeMemory(null,[{id:'p',name:'PC',x:100,y:100,w:100,h:100}]);
 m=observeMemory(m,[],{advance:true});
 m=updateRoomMemory(m,{start:['p']});
 assert.equal(memoryView(m).status,'search');
 assert.equal(memoryView(m).lost[0].checked,true);
 m=updateRoomMemory(m,{visited:[{goalId:'p',regionId:'r'}]});
 assert.deepEqual(m.records[0].roomSearch.visited,['r']);
 for(let i=0;i<5;i++)m=observeMemory(m,[],{advance:true});
 assert.equal(memoryView(m).status,'search');
 m=observeMemory(m,[],{advance:true});
 assert.equal(memoryView(m).status,'calm');
});

test('alarm response is independent of remembered contact and limited to explicit game profiles',async()=>{
 const {aresBehavior}=await import('../scripts/memory.mjs');
 const input={view:{status:'alarm'},memory:true,shared:true,eyes:1,assigned:1};
 assert.equal(aresBehavior({...input,alarmResponse:'retreat'}).mode,'retreat');
 assert.equal(aresBehavior({...input,alarmResponse:'rush'}).mode,'rush');
 assert.equal(aresBehavior({...input,alarmResponse:'hold'}).mode,null);
 assert.equal(aresBehavior({...input,alarmResponse:'bad'}).mode,null);
});
