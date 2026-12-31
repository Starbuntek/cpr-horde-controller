import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLab,editLab,labSample,labView,reviewLab,labForget,tileVisible} from '../dev/ares-board.mjs';
import {pendingProposals} from '../scripts/patterns.mjs';
test('sandbox fictional grid walls block only the toy line of sight; editable board stays isolated',()=>{
 const first=createLab();assert.equal(first.seen,false);assert.equal(pendingProposals(first.journal).length,0);
 assert.equal(tileVisible({x:2,y:4},{x:10,y:4},first.walls),false);
 const next=editLab(first,'contact',{x:4,y:4});assert.equal(next.seen,true);assert.equal(first.seen,false);
 assert.equal(labView(next).level,2);assert.equal(pendingProposals(next.journal)[0].kind,'contactSeen');
 const again=labSample(next,true);assert.equal(pendingProposals(again.journal).length,1);assert.equal(again.memory.hostile,false);
 const cut=editLab(again,'wall',{x:3,y:4});assert.equal(cut.seen,false);
 assert.equal(pendingProposals(cut.journal).at(-1).kind,'contactLost');
 assert.equal(labView(cut).level,3);assert.equal(labView(cut).view.lost[0].x,4);
 assert.equal(labForget(cut).memory.records.length,0);
 assert.equal(labForget(cut).journal.entries.length,0);
 assert.equal(editLab(first,'contact',{x:7,y:4}),first);
});
test('sandbox GM review uses real proposal logic; reset never writes game data',()=>{
 let s=editLab(createLab(),'contact',{x:4,y:4});
 const p=pendingProposals(s.journal)[0];s=reviewLab(s,p.id,'accepted');
 assert.equal(s.journal.entries.length,1);assert.equal(s.memory.hostile,false);
 s=editLab(s,'contact',{x:10,y:4});s=reviewLab(s,pendingProposals(s.journal)[0].id,'rejected');
 assert.equal(s.journal.entries.length,1);assert.equal(pendingProposals(s.journal).length,0);
 assert.equal(createLab().journal.entries.length,0);
});
