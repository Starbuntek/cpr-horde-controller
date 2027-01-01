import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyOutcomes,appendOutcome,outcomeSummary,planOutcomeContext,outcomeReview,enqueueOutcome,pendingOutcomes,pendingOutcomeLimit,removePendingOutcome,resolvePendingOutcome,activeOutcomeTask,addTaskStep,undoTaskStep,finishOutcomeTask} from '../scripts/outcomes.mjs';
import {panelMarkup,outcomesMarkup,pendingOutcomeOptionsMarkup,activeTaskMarkup} from '../scripts/panel.mjs';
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

test('multiple fictional game executions stay one task until GM ends it',()=>{
 const first=planOutcomeContext({mode:'patrol',auto:true,output:[{id:'secret',x:10}],stats:{strategy:1}});
 const second=planOutcomeContext({mode:'noise',auto:false,output:[{id:'secret',y:20}],stats:{strategy:8}});
 const old=enqueueOutcome(emptyOutcomes(),first,'completed').journal; // existing v0.3.38 entry
 const a=addTaskStep(old,first,'completed');
 const b=addTaskStep(a.journal,second,'contact');
 assert.equal(activeOutcomeTask(b.journal).kind,'patrol');
 assert.equal(activeOutcomeTask(b.journal).steps,2);
 assert.equal(activeOutcomeTask(b.journal).interruptions,1);
 assert.equal(activeOutcomeTask(b.journal).lastKind,'noise');
 assert.equal(activeOutcomeTask(b.journal).stats.strategy,1);
 assert.equal(pendingOutcomes(b.journal).length,1);
 assert.deepEqual(outcomeSummary(b.journal),{});
 assert.doesNotMatch(JSON.stringify(b.journal),/secret|"x"|"y"/);
 assert.match(activeTaskMarkup(b.journal),/Wykonania: 2/);
 const restored=JSON.parse(JSON.stringify(b.journal));
 const finished=finishOutcomeTask(restored);
 assert.equal(activeOutcomeTask(finished),null);
 assert.equal(pendingOutcomes(finished).length,2);
 const queued=pendingOutcomes(finished).at(-1);
 assert.equal(queued.execution,'task');assert.equal(queued.steps,2);assert.equal(queued.interruptions,1);
 assert.match(pendingOutcomeOptionsMarkup(finished),/2 kroków/);
 const rated=resolvePendingOutcome(finished,queued.key,'partial','',{});
 assert.equal(rated.entries.length,1);assert.equal(rated.entries[0].source.steps,2);
 assert.equal(rated.entries[0].source.interruptions,1);
 assert.equal(outcomeReview(rated)[0].total,1);
 assert.equal(undoTaskStep(finished,b.revision,b.before),finished);
 assert.deepEqual(activeOutcomeTask(undoTaskStep(b.journal,b.revision,b.before)),a.journal.activeTask);
 assert.equal(undoTaskStep(b.journal,a.revision,a.before),b.journal);
 assert.equal(activeOutcomeTask(undoTaskStep(a.journal,a.revision,a.before)),null);
 assert.match(panelMarkup(),/data-action="task-finish"/);
});
test('full pending queue leaves active RPG task unclosed, no implicit grade',()=>{
 const ctx=planOutcomeContext({mode:'patrol',output:[{}],stats:{}});
 let journal=emptyOutcomes();
 for(let i=0;i<pendingOutcomeLimit;i++)journal=enqueueOutcome(journal,ctx).journal;
 journal=addTaskStep(journal,ctx,'completed').journal;
 assert.throws(()=>finishOutcomeTask(journal),/pełna/);
 assert.equal(activeOutcomeTask(journal).steps,1);
 assert.equal(pendingOutcomes(journal).length,pendingOutcomeLimit);
 assert.deepEqual(outcomeSummary(journal),{});
});

test('explicit region confirmation is only attached to a graded whole RPG task',()=>{
 const context=planOutcomeContext({mode:'search',output:[{}],stats:{}});
 const queued=finishOutcomeTask(addTaskStep(emptyOutcomes(),context,'completed').journal);
 const key=pendingOutcomes(queued)[0].key;
 const region={sceneId:'map',regionId:'room',name:'<Room>',x:100};
 assert.throws(()=>resolvePendingOutcome(queued,key,'unknown','',{},new Date(),region),/Sprawdzenie regionu/);
 assert.throws(()=>appendOutcome(emptyOutcomes(),{kind:'search',result:'success',note:'manual',regionCheck:region},{}),/Sprawdzenie regionu/);
 const rated=resolvePendingOutcome(queued,key,'partial','',{},new Date(),region);
 assert.deepEqual(rated.entries[0].regionCheck,{sceneId:'map',regionId:'room',name:'<Room>'});
 assert.equal(pendingOutcomes(rated).length,0);
 assert.match(outcomesMarkup(rated),/&lt;Room&gt;/);
 assert.equal(resolvePendingOutcome(queued,key,'success','',{}).entries[0].regionCheck,undefined);
});

test('only newly recorded RPG region checks become persistent ungraded task suggestions',async()=>{
 const {newRegionProposals}=await import('../scripts/outcomes.mjs');
 const {regionReviewOptions}=await import('../scripts/panel.mjs');
 const previous={records:[{id:'secret',inspected:['region:old']}]};
 const next={records:[{id:'secret',inspected:['region:old','region:new'],roomSearch:{visited:['region:other']}}]};
 const regions=[{id:'old',name:'Old'},{id:'new',name:'New'},{id:'other',name:'Other'},{id:'unseen',name:'Unseen'}];
 const visits=['old','new','unseen'].map(id=>({goalId:'secret',regionId:'region:'+id}));
 const proposals=newRegionProposals('mapA',regions,previous,next,visits);
 assert.deepEqual(proposals,[{sceneId:'mapA',regionId:'new',name:'New'}]);
 assert.deepEqual(newRegionProposals('mapA',regions,next,next,visits),[]);
 assert.deepEqual(newRegionProposals('mapA',regions,previous,next,[]),[]);
 const ctx={...planOutcomeContext({mode:'search',output:[{}],stats:{}}),regionProposals:proposals};
 const first=addTaskStep(emptyOutcomes(),ctx,'completed');
 const second=addTaskStep(first.journal,{...ctx,regionProposals:[...proposals,{...proposals[0],sceneId:'mapB',name:'Second map',goalId:'secret'}]},'completed');
 assert.equal(activeOutcomeTask(second.journal).regionProposals.length,2);
 assert.deepEqual(activeOutcomeTask(undoTaskStep(second.journal,second.revision,second.before)).regionProposals,proposals);
 const interrupted=addTaskStep(first.journal,{...ctx,regionProposals:[{sceneId:'mapA',regionId:'unseen',name:'Unseen'}]},'interrupted');
 assert.deepEqual(activeOutcomeTask(interrupted.journal).regionProposals,proposals);
 const closed=finishOutcomeTask(JSON.parse(JSON.stringify(second.journal)));
 const pending=pendingOutcomes(closed)[0];assert.equal(pending.regionProposals.length,2);
 assert.equal(closed.entries.length,0);assert.doesNotMatch(JSON.stringify(closed),/secret|goalId/);
 assert.match(regionReviewOptions('mapA',regions,pending.regionProposals),/New \(propozycja Aresa\)/);
 assert.doesNotMatch(regionReviewOptions('mapC',regions,pending.regionProposals),/propozycja Aresa/);
 const rated=resolvePendingOutcome(closed,pending.key,'success','',{});
 assert.equal(rated.entries[0].regionCheck,undefined);assert.equal(rated.entries[0].regionProposals,undefined);
});

test('Several distinct RPG regions count as one reviewed task and old records remain readable',async()=>{
 const {confirmedRegionChecks,sceneOutcomeReview}=await import('../scripts/outcomes.mjs');
 const {regionInventory}=await import('../scripts/knowledge.mjs');
 const first={sceneId:'a',regionId:'one',name:'<one>'},second={sceneId:'a',regionId:'two',name:'Two'};
 const ctx=planOutcomeContext({mode:'patrol',output:[{}],scene:{id:'a',name:'<Scene A>'},stats:{}});
 const firstStep=addTaskStep(emptyOutcomes(),ctx,'completed');
 const closed=finishOutcomeTask(addTaskStep(firstStep.journal,ctx,'completed').journal);
 const key=pendingOutcomes(closed)[0].key;
 assert.throws(()=>resolvePendingOutcome(closed,key,'failure','',{},new Date(),[first]),/Sprawdzenie regionu/);
 assert.throws(()=>resolvePendingOutcome(closed,key,'success','',{},new Date(),[{...second,sceneId:'b'}]),/Region nie należy/);
 const rated=resolvePendingOutcome(closed,key,'success','',{},new Date(),[first,second,first]);
 assert.deepEqual(confirmedRegionChecks(rated.entries[0]),[first,second]);
 assert.equal(outcomeSummary(rated).patrol.total,1);
 assert.equal(sceneOutcomeReview(rated)[0].total,1);
 assert.deepEqual(regionInventory([{id:'one'},{id:'two'}],[],false,'a',rated).map(r=>r.historicalChecks),[1,1]);
 assert.deepEqual(confirmedRegionChecks({regionCheck:first}),[first]);
 assert.match(outcomesMarkup(rated),/&lt;one&gt;, Two/);
 assert.match(panelMarkup(),/select multiple size="5" data-outcome-region/);
});
test('Scene review keeps multi-scene, unknown and legacy task outcomes separate without duplicating',async()=>{
 const {sceneOutcomeReview}=await import('../scripts/outcomes.mjs');
 const context=(scene)=>planOutcomeContext({mode:'patrol',output:[{}],scene,stats:{}});
 const a=context({id:'a',name:'Same name'}),b=context({id:'b',name:'Same name'}),unknown=context(null);
 const complete=(steps,j=emptyOutcomes())=>{
  for(const s of steps)j=addTaskStep(j,s,'completed').journal;
  j=finishOutcomeTask(j);
  return resolvePendingOutcome(j,pendingOutcomes(j).at(-1).key,'success','',{});
 };
 let j=complete([a,a]);
 j=complete([b],j);j=complete([a,b],j);j=complete([unknown,a],j);
 j=appendOutcome(j,{kind:'dialogue',result:'partial',note:'manual'}, {});
 const report=sceneOutcomeReview(j);
 assert.equal(report.length,4);
 assert.deepEqual(report.map(r=>r.total),[1,1,1,2]);
 assert.equal(report.reduce((sum,r)=>sum+r.total,0),5);
 assert.equal(report[0].review[0].resolved,1);
 const first=addTaskStep(emptyOutcomes(),a,'completed');
 const second=addTaskStep(first.journal,b,'completed');
 assert.deepEqual(activeOutcomeTask(undoTaskStep(second.journal,second.revision,second.before)).scenes,a.scenes);
});

test('RPG lesson suggestions need three resolved same-scene tasks and explicit review',async()=>{
 const {outcomeLessons,reviewOutcomeLesson}=await import('../scripts/outcomes.mjs');
 const make=(scene,result)=>({kind:'patrol',result,at:'2027-01-01T00:00:00Z',source:{execution:'task',scenes:[{id:scene,name:scene}]}});
 const j={entries:[make('a','success'),make('a','unknown'),make('b','success'),make('b','success'),make('a','partial'),{kind:'patrol',result:'success'}]};
 assert.deepEqual(outcomeLessons(j),[]);
 j.entries.push(make('a','success'));
 const p=outcomeLessons(j)[0];assert.equal(p.status,'pending');assert.equal(p.report.observation,'success');
 assert.deepEqual(p.evidence.map(e=>e.number),[1,5,7]);
 const accepted=reviewOutcomeLesson(j,p.id,'accepted');
 assert.equal(outcomeLessons(accepted)[0].status,'accepted');
 assert.equal(j.lessons,undefined);
 assert.throws(()=>reviewOutcomeLesson(accepted,p.id,'accepted'),/nieaktualny/);
 const revised={...accepted,entries:[...accepted.entries,make('a','failure')]};
 const next=outcomeLessons(revised)[0];assert.notEqual(next.id,p.id);assert.equal(next.status,'pending');
 assert.equal(revised.lessons[0].status,'accepted');
 assert.equal(reviewOutcomeLesson(revised,next.id,'rejected').lessons.length,2);
});

test('Optional GM reason labels remain descriptive and preserve older RPG review history',async()=>{
 const {outcomeReasonReview,outcomeLessons,reviewOutcomeLesson}=await import('../scripts/outcomes.mjs');
 const {knowledgeSnapshot}=await import('../scripts/knowledge.mjs');
 const {knowledgeMarkup}=await import('../scripts/panel.mjs');
 const ctx=planOutcomeContext({mode:'patrol',output:[{}],scene:{id:'toy',name:'Toy board'},stats:{}});
 let j=emptyOutcomes();
 const grade=(result,reason)=>{
   const closed=finishOutcomeTask(addTaskStep(j,ctx,'completed').journal),key=pendingOutcomes(closed)[0].key;
   assert.throws(()=>resolvePendingOutcome(closed,key,result,'',{},new Date(),null,'invalid'),/przyczyn/);
   assert.equal(pendingOutcomes(closed).length,1);
   return resolvePendingOutcome(closed,key,result,'',{},new Date(),null,reason);
 };
 j=grade('failure','map');j=grade('partial','interruption');j=grade('success','');
 assert.equal(j.entries[2].reason,undefined);
 assert.deepEqual(outcomeReasonReview(j),[{kind:'patrol',total:3,unlabeled:1,counts:[{reason:'map',result:'failure',count:1},{reason:'interruption',result:'partial',count:1}]}]);
 assert.equal(outcomeReview(j)[0].resolved,3);
 const p=outcomeLessons(j)[0];assert.equal(p.evidence[0].reason,'map');assert.equal(p.evidence[2].reason,undefined);
 assert.equal(p.reasonReview.unlabeled,1);
 const accepted=reviewOutcomeLesson(j,p.id,'accepted');
 assert.deepEqual(accepted.lessons[0].reasonReview,p.reasonReview);
 assert.match(outcomesMarkup(j),/Przyczyna \(MG\): Warunki/);
 assert.match(panelMarkup(),/data-outcome-reason/);
 const html=knowledgeMarkup(knowledgeSnapshot({outcomes:accepted}));
 assert.match(html,/Przyczyny wyników/);assert.match(html,/Bez określonej przyczyny: 1 z 3/);
 assert.match(html,/Warunki \/ przeszkoda na mapie/);
 const newer={...accepted,entries:[...accepted.entries,{kind:'patrol',result:'unknown',reason:'map'}]};
 assert.equal(outcomeLessons(newer)[0].id,p.id);
});

test('Distinct explicit fictional signal verdicts are not inferred from task success or absent contact',async()=>{
 const {signalReview,outcomeLessons}=await import('../scripts/outcomes.mjs');
 const {knowledgeSnapshot}=await import('../scripts/knowledge.mjs');
 const {knowledgeMarkup}=await import('../scripts/panel.mjs');
 let j=emptyOutcomes();
 const ctx=planOutcomeContext({mode:'noise',output:[{}],scene:{id:'toy',name:'Toy board'},stats:{}});
 for(const [result,signal] of [['success','falseAlarm'],['partial','real'],['failure','unknown'],['failure','']]){
  const closed=finishOutcomeTask(addTaskStep(j,ctx,'completed').journal),key=pendingOutcomes(closed)[0].key;
  assert.throws(()=>resolvePendingOutcome(closed,key,result,'',{},new Date(),null,'','invalid'),/Ocena sygnału/);
  j=resolvePendingOutcome(closed,key,result,'',{},new Date(),null,'',signal);
 }
 assert.throws(()=>appendOutcome(j,{kind:'noise',result:'success',note:'manual',signal:'real'},{}),/Ocena sygnału/);
 const patrol=finishOutcomeTask(addTaskStep(j,{...ctx,kind:'patrol'},'completed').journal);
 assert.throws(()=>resolvePendingOutcome(patrol,pendingOutcomes(patrol).at(-1).key,'success','',{},new Date(),null,'','real'),/Ocena sygnału/);
 assert.equal(j.entries[3].signal,undefined);assert.deepEqual(signalReview(j),{total:4,real:1,falseAlarm:1,unknown:1,unlabeled:1});
 assert.deepEqual(outcomeLessons(j)[0].evidence.map(e=>e.signal),['falseAlarm','real','unknown',undefined]);
 assert.match(outcomesMarkup(j),/Fałszywy alarm/);
 assert.match(panelMarkup(),/data-outcome-signal/);
 assert.match(knowledgeMarkup(knowledgeSnapshot({outcomes:j})),/fałszywe alarmy: 1/);
});
