import {test} from 'node:test';
import assert from 'node:assert/strict';
import {closedDoorBlocks,crossesSegment} from '../scripts/doors.mjs';
const p=(x,y)=>({x,y});
test('crossing closed or locked doors blocks both directions; open door passes',()=>{
  const door={door:1,ds:0,c:[200,0,200,300],move:0};
  assert.equal(closedDoorBlocks(p(150,150),p(250,150),[door]),true);
  assert.equal(closedDoorBlocks(p(250,150),p(150,150),[door]),true);
  assert.equal(closedDoorBlocks(p(150,350),p(250,350),[door]),false);
  door.ds=2;assert.equal(closedDoorBlocks(p(150,150),p(250,150),[door]),true);
  door.ds=1;assert.equal(closedDoorBlocks(p(150,150),p(250,150),[door]),false);
  door.door=0;door.ds=0;assert.equal(closedDoorBlocks(p(150,150),p(250,150),[door]),false);
});
test('segment geometry avoids false intersections and handles diagonal or collinear doors',()=>{
  assert.equal(crossesSegment(p(0,0),p(100,0),[30,-20,60,20]),true);
  assert.equal(crossesSegment(p(0,0),p(100,0),[30,10,60,20]),false);
  assert.equal(crossesSegment(p(0,0),p(100,0),[30,0,60,0]),true);
  assert.equal(crossesSegment(p(0,0),p(100,0),[0,-20,0,20]),false);
});


test('Only a door the RPG NPC opened closes after that NPC crosses and the doorway is clear',async()=>{
 const {advanceDoorQueue}=await import('../scripts/doors.mjs');
 const door={id:'d',door:1,ds:1,c:[200,100,200,200]};
 const queue=[{id:'d',c:door.c,owner:'npc',crossed:false}];
 const cross={id:'npc',from:p(150,150),to:p(250,150)};
 assert.equal(advanceDoorQueue(queue,[door],[{...cross,id:'other'}],[]).close.length,0);
 assert.equal(advanceDoorQueue(queue,[door],[cross],[{x:175,y:100,w:100,h:100}]).next[0].crossed,true);
 assert.equal(advanceDoorQueue(queue,[door],[cross],[{x:200,y:100,w:100,h:100}]).close.length,1);
 assert.equal(advanceDoorQueue(queue,[{...door,ds:2}],[cross],[]).close.length,0);
 assert.equal(advanceDoorQueue([], [door],[cross],[]).close.length,0);
});
test('Previously seen ordinary virtual doors yield a single change clue; own changes do not',async()=>{
 const {noteDoorStates}=await import('../scripts/doors.mjs');
 const door={id:'d',door:1,ds:0,c:[200,100,200,200]};
 let journal=noteDoorStates(null,[door]);assert.equal(journal.events.length,0);
 journal=noteDoorStates(journal,[{...door,ds:1}],{own:true});assert.equal(journal.events.length,0);
 journal=noteDoorStates(journal,[door],{own:true});assert.equal(journal.events.length,0);
 journal=noteDoorStates(journal,[{...door,ds:1}]);assert.equal(journal.events.length,1);
 journal=noteDoorStates(journal,[{...door,ds:1}]);assert.equal(journal.events.length,1);
 assert.equal(noteDoorStates(journal,[{...door,door:2,ds:2}]).events.length,1);
});
