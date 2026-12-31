import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyOutcomes,appendOutcome,outcomeSummary,planOutcomeContext,outcomeReview,enqueueOutcome,pendingOutcomes,pendingOutcomeLimit,removePendingOutcome,resolvePendingOutcome} from '../scripts/outcomes.mjs';
import {panelMarkup,outcomesMarkup,pendingOutcomeOptionsMarkup} from '../scripts/panel.mjs';
test('RPG outcome context captures only a generic completed-plan summary',()=>{
 const context=planOutcomeContext({mode:'patrol',auto:true,output:[{id:'secret',x:200,y:100}],stats:{strategy:1}});
 assert.equal(context.kind,'patrol');assert.equal(context.participants,1);assert.equal(context.stats.strategy,1);
 assert.doesNotMatch(JSON.stringify(context),/secret|"x"|"y"/);
 assert.equal(planOutcomeContext({mode:'patrol',output:[]}),null);
 const journal=appendOutcome(emptyOutcomes(),{kind:'patrol',result:'partial',note:'',context},{strategy:8});
 assert.equal(journal.entries[0].stats.strategy,1);assert.equal(journal.entries[0].source.auto,true);
});
test('RPG journal counts outcomes, escapes note and requires explicit manual observation',()=>{
 let j=emptyOutcomes();
 j=appendOutcome(j,{kind:'dialogue',result:'success',note:'<script>'},{behaviorism:1});
 j=appendOutcome(j,{kind:'dialogue',result:'failure',note:'No agreement'},{behaviorism:2});
 j=appendOutcome(j,{kind:'dialogue',result:'unknown',note:'No conclusion'},{behaviorism:2});
 assert.deepEqual(outcomeSummary(j).dialogue,{success:1,partial:0,failure:1,unknown:1,total:3});
 assert.throws(()=>appendOutcome(j,{kind:'dialogue',result:'success',note:''},{}));
 assert.throws(()=>appendOutcome(j,{kind:'dialogue',result:'bad',note:'x'},{}));
 assert.match(outcomesMarkup(j),/&lt;script&gt;/);assert.doesNotMatch(outcomesMarkup(j),/<script>/);
 assert.match(panelMarkup(),/data-action="outcome-save"/);
});

test('experience review is descriptive and excludes unresolved from the denominator',()=>{
 const journal={entries:[
  {kind:'dialogue',result:'success',note:'secret-note'},
  {kind:'dialogue',result:'success'},
  {kind:'dialogue',result:'partial'},
  {kind:'dialogue',result:'failure'},
  {kind:'dialogue',result:'unknown'},
  {kind:'other',result:'unknown'},
  {kind:'patrol',result:'success'},
  {kind:'patrol',result:'success'},
  {kind:'bad',result:'success'},
  {kind:'dialogue',result:'invalid'}
 ]};
 const before=JSON.stringify(journal);
 const report=outcomeReview(journal);
 const dialogue=report.find(x=>x.kind==='dialogue');
 assert.deepEqual(dialogue,{kind:'dialogue',success:2,partial:1,failure:1,unknown:1,total:5,resolved:4,rate:50,observation:'mixed'});
 assert.equal(report.find(x=>x.kind==='other').rate,null);
 assert.equal(report.find(x=>x.kind==='other').observation,'unresolved');
 assert.equal(report.find(x=>x.kind==='patrol').observation,'insufficient');
 assert.doesNotMatch(JSON.stringify(report),/secret-note|invalid/);
 assert.equal(JSON.stringify(journal),before);
 assert.deepEqual(outcomeReview({}),[]);
});
test('historical majority requires three or more resolved entries and a strict majority',()=>{
 const make=(results)=>({entries:results.map(result=>({kind:'dialogue',result}))});
 assert.equal(outcomeReview(make(['partial','partial','success','unknown']))[0].observation,'partial');
 assert.equal(outcomeReview(make(['failure','failure','success']))[0].observation,'failure');
 assert.equal(outcomeReview(make(['success','success','failure']))[0].observation,'success');
 assert.equal(outcomeReview(make(['success','partial','failure']))[0].observation,'mixed');
});

test('interrupted and completed RPG plans queue independently with no automatic grades',()=>{
 const context=planOutcomeContext({mode:'dialogue',auto:true,output:[{id:'secret',x:200,y:100}],stats:{behaviorism:2}});
 const first=enqueueOutcome(emptyOutcomes(),{...context,name:'secret-name'},'contact');
 const second=enqueueOutcome(first.journal,context,'completed');
 assert.equal(first.key,1);assert.equal(second.key,2);
 assert.equal(pendingOutcomes(second.journal).length,2);
 assert.deepEqual(outcomeSummary(second.journal),{});
 assert.doesNotMatch(JSON.stringify(second.journal),/secret|"x"|"y"/);
 const restored=JSON.parse(JSON.stringify(second.journal));
 const rated=resolvePendingOutcome(restored,first.key,'success','',{behaviorism:8});
 assert.equal(rated.entries[0].source.execution,'contact');
 assert.equal(rated.entries[0].stats.behaviorism,2);
 assert.equal(pendingOutcomes(rated)[0].key,second.key);
 assert.throws(()=>resolvePendingOutcome(rated,first.key,'failure','',{}),/Nie znaleziono/);
 const manuallyRated=appendOutcome(rated,{kind:'other',result:'unknown',note:'Manual note'},{});
 assert.equal(pendingOutcomes(manuallyRated).length,1);
 const skipped=removePendingOutcome(manuallyRated,second.key);
 assert.equal(pendingOutcomes(skipped).length,0);
 assert.deepEqual(skipped.entries,manuallyRated.entries);
 assert.equal(enqueueOutcome(skipped,context).key,3);
 assert.match(pendingOutcomeOptionsMarkup(restored),/pending:1/);
 assert.match(pendingOutcomeOptionsMarkup(restored),/Przerwany: wykryty kontakt/);
 assert.match(outcomesMarkup(rated),/Przerwany: wykryty kontakt/);
 assert.match(panelMarkup(),/data-action="outcome-skip"/);
});
test('full pending queue does not evict prior contexts',()=>{
 const ctx=planOutcomeContext({mode:'other',output:[{}],stats:{}});
 let journal=emptyOutcomes();
 for(let i=0;i<pendingOutcomeLimit;i++)journal=enqueueOutcome(journal,ctx).journal;
 const result=enqueueOutcome(journal,ctx);
 assert.equal(result.full,true);assert.equal(result.key,null);assert.equal(result.journal,journal);
 assert.equal(pendingOutcomes(journal)[0].key,1);
});
