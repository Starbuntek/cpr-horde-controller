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

test('first observed contact sends one game NPC to investigate and remaining NPCs to distinct marked Regions',async()=>{
 const {planContactInvestigation}=await import('../scripts/room-search.mjs');
 const members=[{id:'a',name:'a',x:300,y:400,w:100,h:100,budget:2},{id:'b',name:'b',x:100,y:100,w:100,h:100,budget:2},{id:'c',name:'c',x:700,y:100,w:100,h:100,budget:2}];
 const goal={id:'p',name:'PC',x:400,y:400,w:100,h:100};
 const zones=[{id:'r1',name:'A',kind:'room',contains:p=>p.x>=100&&p.x<200&&p.y>=100&&p.y<200},
 {id:'r2',name:'B',kind:'room',contains:p=>p.x>=700&&p.x<800&&p.y>=100&&p.y<200}];
 const out=planContactInvestigation({members,goals:[goal],zones,walls:[],obstacles:[...members,goal],step:100,bounds:{x:0,y:0,w:1000,h:1000},budget:2,canStep:()=>true,missing:3,radius:12});
 assert.equal(out.length,3);assert.equal(out.filter(p=>!p.room).length,1);assert.equal(new Set(out.filter(p=>p.room).map(p=>p.regionId)).size,2);assert.ok(out.every(p=>p.investigate&&!p.adjacent));
});
test('a search-only point is preferred to an unmarked Region entry',()=>{
 const zone={id:'region:r',name:'R',kind:'room',contains:p=>p.x>=200&&p.x<500&&p.y>=0&&p.y<200};
 const marker={id:'marker',point:{x:350,y:150},contains:p=>p.x>=300&&p.x<400&&p.y>=100&&p.y<200};
 const plan=planRoomSearch({members:[{...a,budget:4}],goal:g,zones:[zone],searchPoints:[marker],walls:[],obstacles:[a],step:100,bounds:{x:0,y:0,w:600,h:300},budget:4,canStep:()=>true});
 assert.equal(plan.output[0].end.x,300);
 assert.equal(plan.output[0].arrived,true);
 assert.match(plan.output[0].targetName,/punkt 0/);
});

test('random offset for a search marker stays inside its marked Region',()=>{
 const zone={id:'region:r',name:'R',kind:'room',contains:p=>p.x>=200&&p.x<500&&p.y>=100&&p.y<200};
 const marker={id:'marker',point:{x:350,y:150},contains:p=>p.x>=300&&p.x<400&&p.y>=100&&p.y<200};
 const input={members:[{...a,budget:4}],goal:g,zones:[zone],searchPoints:[marker],walls:[],obstacles:[a],step:100,bounds:{x:0,y:0,w:600,h:300},budget:4,canStep:()=>true,tolerance:1};
 const p1=planRoomSearch({...input,random:()=>0}).output[0],p2=planRoomSearch({...input,random:()=>.999}).output[0];
 assert.notDeepEqual(p1.end,p2.end);
 for(const p of [p1,p2]){assert.ok(p.arrived);assert.ok(zone.contains({x:p.end.x+50,y:p.end.y+50}));}
});
