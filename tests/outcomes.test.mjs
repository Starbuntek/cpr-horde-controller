import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyOutcomes,appendOutcome,outcomeSummary,planOutcomeContext} from '../scripts/outcomes.mjs';
import {panelMarkup,outcomesMarkup} from '../scripts/panel.mjs';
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
