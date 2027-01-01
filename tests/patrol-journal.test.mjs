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
