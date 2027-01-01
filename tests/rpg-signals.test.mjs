import test from 'node:test';
import assert from 'node:assert/strict';
import {emptySignalJournal,signalConfidence,gameSignal,queueGameSignal,resolveGameSignal,gameSignalBehavior} from '../scripts/rpg-signals.mjs';
function complete(j,kind,id,result){
 const s=gameSignal(j,kind,id,1,true);return resolveGameSignal(queueGameSignal(j,s,'time'),id,result);
}
test('RPG signal dice start checking, become less reliable only after explicit resolved false labels, capped and per kind',()=>{
 let j=emptySignalJournal();assert.equal(gameSignal(j,'sound','start',1).skip,false);
 j=complete(j,'sound','1','falseAlarm');assert.equal(gameSignal(j,'sound','next',1).skip,false);
 j=complete(j,'sound','2','falseAlarm');assert.equal(gameSignal(j,'sound','next',1).skip,true);assert.equal(gameSignal(j,'sound','next',2).skip,false);
 j=complete(j,'sound','3','falseAlarm');j=complete(j,'sound','4','falseAlarm');j=complete(j,'sound','5','falseAlarm');
 assert.equal(signalConfidence(j,'sound').skipFaces,3);assert.equal(gameSignal(j,'sound','next',6).skip,false);assert.equal(gameSignal(j,'digital','next',1).skip,false);
 j=complete(j,'sound','6','unknown');assert.equal(signalConfidence(j,'sound').skipFaces,3);
 j=complete(j,'sound','7','real');assert.equal(signalConfidence(j,'sound').skipFaces,1);
});
test('Only completed game signal IDs may be reviewed once; no coordinates or contact data persisted',()=>{
 let j=emptySignalJournal(),s=gameSignal(j,'generic','a',1);
 assert.throws(()=>resolveGameSignal(j,'a','falseAlarm'));
 j=queueGameSignal(j,{...s,x:300,y:100,privateId:'x'},'time');assert.deepEqual(j.pending[0],{id:'a',kind:'generic',at:'time'});
 j=resolveGameSignal(j,'a','falseAlarm');assert.equal(j.entries.length,1);assert.throws(()=>resolveGameSignal(j,'a','real'));assert.equal(queueGameSignal(j,s,'time'),j);
});
test('Game signal changes only automatic noise branch; GM, real contacts, other mode and journal separation take precedence',()=>{
 let j=complete(complete(emptySignalJournal(),'sound','1','falseAlarm'),'sound','2','falseAlarm');
 const s=gameSignal(j,'sound','new',1,true),view={noise:{gameSignal:s},lost:[],hostile:false},noise={mode:'noise',message:'test'};
 const opts={assigned:1,override:null,testMode:true};
 assert.equal(gameSignalBehavior(noise,view,opts).mode,'patrol');
 assert.equal(gameSignalBehavior(noise,view,{...opts,testMode:false}),noise);
 assert.equal(gameSignalBehavior(noise,view,{...opts,override:1}),noise);
 assert.equal(gameSignalBehavior(noise,{...view,hostile:true},opts),noise);
 assert.equal(gameSignalBehavior(noise,{...view,lost:[{}]},opts),noise);
 assert.equal(gameSignalBehavior(noise,{...view,noise:{gameSignal:{...s,forced:true}}},opts),noise);
 assert.equal(gameSignalBehavior({mode:'search'},view,opts).mode,'search');
});
