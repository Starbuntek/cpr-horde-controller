import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyPatrolJournal,roomGridCells,notePatrolPoint,recordPatrolTraversals} from '../scripts/patrol-journal.mjs';
import {patrolJournalMarkup} from '../scripts/panel.mjs';
const point=(x,rotation=0)=>({x,y:0,rotation,elevation:0,region:'Room'});
function entry(a,b,{arrived=false,target='r',cells=['0,0'],contacts=['pc'],missing=false}={}){
 const e={id:'npc',name:'NPC',patrol:true,targetId:target,targetName:'Room',patrolArrived:arrived};
 notePatrolPoint(e,point(a),missing?null:cells,contacts);notePatrolPoint(e,point(b),cells,contacts);return e;
}
test('Several actual moves form one completed leg; repeat cells and contacts score once',()=>{
 let j=emptyPatrolJournal();j=recordPatrolTraversals(j,[entry(0,1)],'a');assert.equal(j.members.npc.completed.length,0);
 j=recordPatrolTraversals(j,[entry(1,2,{arrived:true,cells:['0,0','1,0']})],'b');
 const r=j.members.npc.completed[0];assert.equal(r.visibleTiles,2);assert.equal(r.contactCount,1);assert.equal(r.pointsAwarded,12);assert.equal(r.points.length,3);assert.equal(j.members.npc.active,null);
 assert.match(patrolJournalMarkup(j),/1\/3 ukończone/);
});
test('Only three completed legs retained; changed destination or discontinuity starts new leg; no stationary fabricated reward',()=>{
 let j=emptyPatrolJournal();j=recordPatrolTraversals(j,[entry(0,1)],'a');
 j=recordPatrolTraversals(j,[entry(9,10,{arrived:true,target:'new',contacts:[]})],'b');
 assert.equal(j.members.npc.completed[0].points[0].x,9);assert.equal(j.members.npc.completed[0].pointsAwarded,1);
 for(let i=0;i<3;i++)j=recordPatrolTraversals(j,[entry(i,i+1,{arrived:true})],String(i));
 assert.equal(j.members.npc.completed.length,3);assert.equal(j.members.npc.completed[0].at,'0');
 assert.equal(recordPatrolTraversals(j,[entry(1,1,{arrived:true})],'x'),j);
});
test('Room grid counts only actual centers inside region and declines oversize maps',()=>{
 const cells=roomGridCells({x:0,y:0,width:200,height:200},{x:0,y:0},100,p=>p.x<100);
 assert.deepEqual(cells.map(c=>c.key),['0,0','0,1']);
 assert.equal(roomGridCells({x:0,y:0,width:100000,height:100000},{x:0,y:0},100,()=>true),null);
 const j=recordPatrolTraversals(emptyPatrolJournal(),[entry(0,1,{arrived:true,missing:true})],'a');
 assert.equal(j.members.npc.completed[0].incomplete,true);assert.match(patrolJournalMarkup(j),/niepełny pomiar/);
});

test('Distinct game observations at the same position still add only new tiles and contacts',()=>{
 const e=entry(0,1,{arrived:true,cells:['a'],contacts:['pc1']});
 notePatrolPoint(e,point(1),['b'],['pc2']);
 const j=recordPatrolTraversals(emptyPatrolJournal(),[e],'a');
 assert.equal(j.members.npc.completed[0].visibleTiles,2);assert.equal(j.members.npc.completed[0].contactCount,2);assert.equal(j.members.npc.completed[0].pointsAwarded,22);
});

test('RPG waypoint trials compare measured tiles in the same room and preserve the better observation',()=>{
 const make=(a,b,cells,stamp='map',missing=false)=>{
   const e={id:'npc',name:'NPC',patrol:true,targetId:'patrol:region-board:r',targetName:'Room',patrolArrived:true,trial:{stamp,end:{x:b,y:0,elevation:0}}};
   notePatrolPoint(e,point(a),[],[],[]);
   notePatrolPoint(e,{...point(b),trialRegion:true},cells,[],missing?null:cells);return e;
 };
 let j=recordPatrolTraversals(emptyPatrolJournal(),[make(0,1,['x','y'])],'one');
 const key='patrol:region-board:r';
 assert.equal(j.members.npc.trials[key].best.coverage,2);
 j=recordPatrolTraversals(j,[make(0,2,['x','y','z'])],'two');
 assert.equal(j.members.npc.trials[key].best.x,2);
 assert.equal(j.members.npc.trials[key].last.delta,1);
 assert.equal(j.members.npc.trials[key].last.kind,'variant');
 assert.match(patrolJournalMarkup(j),/poprawa do oceny MG/);
 j=recordPatrolTraversals(j,[make(0,3,['x'])],'three');
 assert.equal(j.members.npc.trials[key].best.x,2);
 assert.equal(j.members.npc.trials[key].last.delta,-2);
 assert.equal(j.members.npc.trials[key].improvement.delta,1);
 assert.match(patrolJournalMarkup(j),/poprawa do oceny MG/);
 j=recordPatrolTraversals(j,[make(0,4,['x','y','z','q'],'map',true)],'four');
 assert.equal(j.members.npc.trials[key].best.x,2);
 j=recordPatrolTraversals(j,[make(0,5,['x'],'edited-map')],'five');
 assert.equal(j.members.npc.trials[key].last.kind,'baseline');
 assert.equal(j.members.npc.trials[key].best.x,5);
});
test('RPG trial spanning steps retains actual observations without duplicate tiles',()=>{
 const make=(a,b,cells,arrived)=>{
   const e={id:'npc',patrol:true,targetId:'r',targetName:'Room',patrolArrived:arrived,trial:{stamp:'map',end:{x:3,y:0,elevation:0}}};
   notePatrolPoint(e,point(a),cells,[],cells);notePatrolPoint(e,point(b),cells,[],cells);return e;
 };
 let j=recordPatrolTraversals(emptyPatrolJournal(),[make(0,1,['a'],false)],'a');
 assert.equal(j.members.npc.trials.r,undefined);
 j=recordPatrolTraversals(j,[make(1,3,['a','b'],true)],'b');
 assert.equal(j.members.npc.trials.r.best.coverage,2);
});

test('Borrowed game waypoint creates its own reference without inheriting another NPC score',()=>{
 const make=(a,b,cells)=>{
   const e={id:'new',name:'New NPC',patrol:true,targetId:'r',targetName:'Room',patrolArrived:true,trial:{stamp:'own-config',boardStamp:'board',end:{x:b,y:0,elevation:0},borrowedFrom:'Guide'}};
   notePatrolPoint(e,point(a),[],[],[]);
   notePatrolPoint(e,{...point(b),trialRegion:true},cells,[],cells);return e;
 };
 const previous={stamp:'other-config',boardStamp:'board',best:{x:2,y:0,coverage:99,at:'earlier'},visits:2};
 const before={version:1,members:{guide:{name:'Guide',completed:[],trials:{r:previous}}}};
 const j=recordPatrolTraversals(before,[make(0,2,['a','b'])],'now');
 assert.equal(j.members.new.trials.r.best.coverage,2);
 assert.equal(j.members.new.trials.r.last.previous,null);
 assert.equal(j.members.new.trials.r.last.kind,'baseline');
 assert.equal(j.members.new.trials.r.last.borrowedFrom,'Guide');
 assert.equal(j.members.guide.trials.r.best.coverage,99);
 assert.match(patrolJournalMarkup(j),/punkt z pamięci: Guide/);
});
