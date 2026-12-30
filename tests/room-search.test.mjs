import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planRoomSearch,ordinaryDoor} from '../scripts/room-search.mjs';
import {crossesSegment} from '../scripts/doors.mjs';
const a={id:'a',name:'NPC',x:100,y:100,w:100,h:100,budget:2};
const g={id:'p',x:100,y:100,w:100,h:100,roomSearch:{visited:[]}};
const room={id:'region:r',name:'Pokój',kind:'room',contains:p=>p.x>=200&&p.x<300&&p.y>=100&&p.y<200};
const door={id:'d',door:1,ds:0,c:[200,100,200,200]};
const defaults={members:[a],goal:g,zones:[room],walls:[door],obstacles:[a],step:100,bounds:{x:100,y:100,w:200,h:100},budget:2,canStep:(t,from,to)=>door.ds===1||!crossesSegment({x:from.x+50,y:from.y+50},{x:to.x+50,y:to.y+50},door.c)};
test('room search approaches normal door without moving through it, opens then enters next plan',()=>{
 door.ds=0;const p=planRoomSearch(defaults).output[0];assert.equal(p.doorId,'d');assert.equal(p.arrived,false);assert.equal(p.path.length,0);
 door.ds=1;const next=planRoomSearch(defaults).output[0];assert.equal(next.arrived,true);assert.equal(next.end.x,200);assert.equal(next.doorId,undefined);
});
test('locked and secret doors are not opened or bypassed',()=>{
 door.ds=2;assert.equal(planRoomSearch(defaults).done,true);assert.equal(planRoomSearch(defaults).output.length,0);
 door.ds=0;door.door=2;assert.equal(planRoomSearch(defaults).done,true);door.door=1;
 assert.equal(ordinaryDoor({x:150,y:150},{x:250,y:150},[door,{...door,id:'locked',ds:2}]),null);
});
test('checked and original Regions are not revisited; no budget does not end search',()=>{
 door.ds=1;assert.equal(planRoomSearch({...defaults,goal:{...g,roomSearch:{visited:[room.id]}}}).done,true);
 const original={...room,id:'initial',contains:()=>true};assert.equal(planRoomSearch({...defaults,zones:[original]}).done,true);
 assert.equal(planRoomSearch({...defaults,members:[{...a,budget:0}]}).done,false);
});

test('pass-through rule does not propose opening a door',()=>{
 door.door=1;door.ds=0;
 const plan=planRoomSearch({...defaults,canStep:()=>true,allowDoorOpen:false});
 assert.equal(plan.output[0].arrived,true);
 assert.equal(plan.output[0].doorId,undefined);
 assert.equal(door.ds,0);
});
