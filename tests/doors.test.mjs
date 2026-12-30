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
