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
