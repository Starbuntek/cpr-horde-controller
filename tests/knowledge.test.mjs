import {test} from 'node:test';
import assert from 'node:assert/strict';
import {knowledgeSnapshot,contactInterruptionMessage} from '../scripts/knowledge.mjs';
import {knowledgeMarkup,panelMarkup} from '../scripts/panel.mjs';
test('RPG knowledge distinguishes visible contacts, recorded history and declared expectations without coordinates',()=>{
 const input={shared:true,observers:2,memoryEnabled:true,visible:[{id:'one',name:'Known',x:10}],memory:{tick:3,records:[{id:'one',name:'Known',age:0},{id:'two',name:'Remembered',x:100,age:2}],noise:{x:10,until:7}},expected:5,profile:'auto',behavior:{mode:'search',message:'Existing fictional rule'},local:2,network:3,effective:3,relation:{entries:2,score:4,recommendation:'hostile'},outcomes:{entries:[{kind:'patrol',result:'failure'}]},candidates:[{name:'Hidden'}]};
 const s=knowledgeSnapshot(input);
 assert.deepEqual(s.observation.contacts,[{name:'Known'}]);
 assert.deepEqual(s.memory.contacts,[{name:'Remembered',age:2,checked:false}]);
 assert.equal(s.inference.known,2);assert.equal(s.inference.unconfirmed,3);
 assert.equal(s.memory.signalRemaining,4);assert.equal(s.decision.source,'network');
 assert.equal(s.judgment.outcomes.failure,1);assert.equal(s.judgment.hostile,false);
 assert.doesNotMatch(JSON.stringify(s),/Hidden|"id"|"x"|"y"/);
 assert.equal(knowledgeSnapshot({...input,expected:0}).inference.unconfirmed,null);
 assert.equal(knowledgeSnapshot({...input,override:1}).decision.source,'override');
});
test('unavailable vision is unknown, never manual omniscience; HTML escapes observed names',()=>{
 const input={visible:[{id:'one',name:'<script>'}],observers:1,profile:'rush',memoryEnabled:true,expected:2};
 for(const options of [{shared:false},{shared:true,observers:0},{shared:true,errors:1}]){
  const s=knowledgeSnapshot({...input,...options});
  assert.equal(s.observation.available,false);assert.equal(s.observation.contacts,null);assert.equal(s.inference.unconfirmed,null);
  assert.doesNotMatch(JSON.stringify(s),/<script>/);assert.equal(s.decision.source,'manual');
 }
 const html=knowledgeMarkup(knowledgeSnapshot({...input,shared:true}));
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
 assert.match(panelMarkup(),/data-action="view-analysis"/);
 assert.equal(knowledgeSnapshot({shared:true,observers:0,memoryEnabled:true,profile:'auto',network:4,override:3}).decision.source,'unavailable');
});

test('movement interruption explains newly visible contacts without mislabeling known contacts',()=>{
 const seen=[{id:'one',name:'Known'},{id:'two',name:'New contact'},{id:'two',name:'New contact'}];
 const msg=contactInterruptionMessage('search',seen,['one']);
 assert.match(msg,/Nowe kontakty względem planu: 1 \(New contact\)/);
 assert.doesNotMatch(msg,/Known/);
 assert.match(msg,/Przelicz plan/);
 assert.match(contactInterruptionMessage('patrol',[seen[0]],['one']),/Aktualnie widoczne kontakty: 1 \(Known\)/);
 assert.match(contactInterruptionMessage('door',seen,['one']),/Wykryto cel po otwarciu drzwi/);
});

test('knowledge view renders the historical RPG review without hidden notes or unsupported conclusions',()=>{
 const outcomes={entries:[{kind:'dialogue',result:'success',note:'PRIVATE-NOTE'},{kind:'dialogue',result:'unknown'}]};
 const snapshot=knowledgeSnapshot({outcomes});
 const html=knowledgeMarkup(snapshot);
 assert.equal(snapshot.experiences.length,1);
 assert.equal(snapshot.experiences[0].resolved,1);
 assert.match(html,/Analiza doświadczeń/);
 assert.match(html,/Za mało rozstrzygniętych ocen/);
 assert.doesNotMatch(html,/PRIVATE-NOTE|100%/);
 assert.match(knowledgeMarkup(knowledgeSnapshot({})),/Brak doświadczeń/);
 const result=knowledgeMarkup(knowledgeSnapshot({outcomes:{entries:['success','success','partial','unknown'].map(result=>({kind:'dialogue',result}))}}));
 assert.match(result,/67%/);
 assert.match(result,/Większość wpisów: powodzenie/);
});

test('task analysis excludes older single-plan grades without deleting history',()=>{
 const outcomes={entries:[
  {kind:'patrol',result:'failure',source:{execution:'completed'}},
  {kind:'patrol',result:'success',source:{execution:'task',steps:4}},
  {kind:'patrol',result:'partial',source:null}
 ]};
 const s=knowledgeSnapshot({outcomes});
 assert.equal(s.experiences[0].total,2);
 assert.equal(s.experiences[0].failure,0);
 assert.equal(s.legacyOutcomes,1);
 assert.equal(s.judgment.outcomes.total,3);
 assert.match(knowledgeMarkup(s),/Starsze oceny pojedynczych planów: 1/);
 assert.equal(outcomes.entries.length,3);
});

test('map inventory shows generated map regions separately from actual recorded fictional inspections, without coordinates or identifiers',()=>{
 const mapRegions=[{id:'room1',name:'Auto R1',generated:true,x:100},{id:'room2',name:'Auto R2',generated:true},{id:'manual',name:'<Room>',generated:false}];
 const memory={records:[{id:'fictional-contact',name:'Already known',inspected:['region:room1','region:deleted'],roomSearch:{visited:['region:manual','region:manual']}}]};
 const snapshot=knowledgeSnapshot({shared:true,memoryEnabled:true,observers:1,mapRegions,memory});
 assert.deepEqual(snapshot.regions,[{name:'Auto R1',source:'generated',status:'checked'},{name:'Auto R2',source:'generated',status:'unconfirmed'},{name:'<Room>',source:'manual',status:'checked'}]);
 assert.doesNotMatch(JSON.stringify(snapshot.regions),/room1|room2|deleted|fictional-contact|"x"|"id"/);
 const html=knowledgeMarkup(snapshot);assert.match(html,/Mapa sceny/);assert.match(html,/odnotowane sprawdzenia: 2/);assert.match(html,/&lt;Room&gt;/);
 assert.doesNotMatch(html,/<Room>/);
 const disabled=knowledgeSnapshot({shared:false,memoryEnabled:true,mapRegions,memory});
 assert.ok(disabled.regions.every(r=>r.status==='unavailable'));
});

test('historical GM region confirmations remain separate from current memory and other maps',()=>{
 const mapRegions=[{id:'one',name:'Room 1',generated:true},{id:'two',name:'Room 2',generated:true}];
 const entry={kind:'search',result:'success',source:{execution:'task'},regionCheck:{sceneId:'mapA',regionId:'one',name:'Old name'}};
 const s=knowledgeSnapshot({mapRegions,sceneId:'mapA',outcomes:{entries:[entry,{...entry,regionCheck:{...entry.regionCheck,sceneId:'mapB'}}]}});
 assert.deepEqual(s.regions,[{name:'Room 1',source:'generated',status:'unavailable',historicalChecks:1},{name:'Room 2',source:'generated',status:'unavailable'}]);
 assert.match(knowledgeMarkup(s),/historyczne sprawdzenia MG: 1/);
 assert.doesNotMatch(JSON.stringify(s.regions),/mapA|Old name/);
});

test('Starting RPG profile is an authored narrative reference, separate from reviews',async()=>{
 const {normalizeInitialKnowledge,initialKnowledgeLimit}=await import('../scripts/knowledge.mjs');
 assert.equal(normalizeInitialKnowledge('  fictional note  '),'fictional note');
 assert.throws(()=>normalizeInitialKnowledge({}),/tekstem/);
 assert.throws(()=>normalizeInitialKnowledge('x'.repeat(initialKnowledgeLimit+1)),/4000/);
 const s=knowledgeSnapshot({initialKnowledge:'<fictional>\nSecond line',outcomes:{entries:[]},outcomeTest:true});
 assert.equal(s.initialKnowledge,'<fictional>\nSecond line');
 assert.equal(s.judgment.outcomes.total,0);assert.equal(s.lessons.length,0);
 assert.match(knowledgeMarkup(s),/&lt;fictional&gt;/);assert.doesNotMatch(knowledgeMarkup(s),/<fictional>/);
 assert.match(panelMarkup(),/data-initial-knowledge/);
});

test('Narrative scene goals validate region references and display unavailable zones safely',async()=>{
 const {buildSceneObjective,objectiveView}=await import('../scripts/scene-objective.mjs');
 const {objectiveEditorMarkup,objectiveMarkup}=await import('../scripts/panel.mjs');
 const regions=[{id:'one',name:'<Room>'},{id:'two',name:'Second'}];
 const input={title:'<Game objective>',completion:'GM decides',status:'active',priority:'normal',regionIds:['one','one','two']};
 const o=buildSceneObjective(input,regions);assert.equal(o.regions.length,2);
 assert.throws(()=>buildSceneObjective({...input,regionIds:['outside']},regions),/region/);
 assert.throws(()=>buildSceneObjective({...input,title:''},regions),/Wpisz cel/);
 const view=objectiveView(o,[{id:'one',name:'Renamed'}]);assert.deepEqual(view.regions,[{name:'Renamed',available:true},{name:'Second',available:false}]);
 assert.match(objectiveMarkup(view),/&lt;Game objective&gt;/);assert.match(objectiveMarkup(view),/niedostępny/);
 assert.match(objectiveEditorMarkup('Scene',o,regions),/&lt;Room&gt;/);
 assert.equal(knowledgeSnapshot({sceneObjective:view}).sceneObjective,view);
});

test('Protected RPG rooms are distinct designations and report only supplied observed contacts',async()=>{
 const {buildProtectedRooms,protectedRoomView}=await import('../scripts/scene-objective.mjs');
 const {protectedRoomsMarkup,protectedRoomsEditorMarkup}=await import('../scripts/panel.mjs');
 const regions=[{id:'one',name:'<Room>',contains:(p,e)=>p.x===1&&e===0},{id:'two',name:'Other'}];
 const saved=buildProtectedRooms(['one','one','two'],regions);
 assert.equal(saved.length,2);assert.throws(()=>buildProtectedRooms(['missing'],regions),/region/);
 const contacts=[{name:'<Visible token>',point:{x:1},elevation:0},{name:'Outside',point:{x:2},elevation:0},{name:'Other level',point:{x:1},elevation:1}];
 const view=protectedRoomView(saved,regions,contacts,true);
 assert.deepEqual(view[0].contacts,['<Visible token>']);assert.equal(view[1].contacts,null);
 assert.equal(protectedRoomView(saved,regions,contacts,false)[0].contacts,null);
 assert.equal(protectedRoomView(saved,[],contacts,true)[0].available,false);
 assert.match(protectedRoomsMarkup(view),/&lt;Visible token&gt;/);assert.doesNotMatch(protectedRoomsMarkup(view),/Outside|Other level/);
 assert.match(protectedRoomsEditorMarkup('Scene',saved,regions),/&lt;Room&gt;/);
 assert.deepEqual(buildProtectedRooms([],regions),[]);
});

test('Structured observe-and-protect RPG goal reports only confirmed contacts in its selected regions',async()=>{
 const {buildSceneObjective,objectiveView}=await import('../scripts/scene-objective.mjs');
 const {objectiveMarkup,objectiveEditorMarkup}=await import('../scripts/panel.mjs');
 const regions=[{id:'room',name:'<Room>',contains:(p,e)=>p.x===1&&e===0},{id:'other',name:'Not selected',contains:p=>p.x===2}];
 const input={purpose:'protect',title:'',completion:'',status:'active',priority:'important',regionIds:['room']};
 assert.throws(()=>buildSceneObjective({...input,regionIds:[]},regions),/region/);
 assert.throws(()=>buildSceneObjective({...input,purpose:'unrecognized'},regions),/typ/);
 const saved=buildSceneObjective(input,regions);assert.equal(saved.title,'Obserwuj i chroń region');assert.equal(saved.purpose,'protect');
 const contacts=[{name:'<Visible NPC>',point:{x:1},elevation:0},{name:'Outside',point:{x:2},elevation:0},{name:'Other floor',point:{x:1},elevation:1}];
 const view=objectiveView(saved,regions,contacts,true);assert.equal(view.monitor.status,'contact');assert.deepEqual(view.monitor.rooms[0].contacts,['<Visible NPC>']);
 const markup=objectiveMarkup(view);assert.match(markup,/&lt;Visible NPC&gt;/);assert.match(markup,/decyzja MG/);assert.doesNotMatch(markup,/Outside|Other floor/);
 assert.equal(objectiveView(saved,regions,contacts,false).monitor.status,'unknown');
 assert.equal(objectiveView(saved,regions,[],true).monitor.status,'noVisibleContact');
 assert.equal(objectiveView(saved,[],contacts,true).monitor.status,'unknown');
 const inactive=objectiveView({...saved,status:'paused'},regions,contacts,true);assert.equal(inactive.monitor.status,'inactive');assert.deepEqual(inactive.monitor.rooms,[]);
 assert.doesNotMatch(objectiveMarkup(inactive),/Visible NPC/);
 assert.match(objectiveEditorMarkup('Scene',saved,regions),/data-objective-purpose/);
 assert.equal(objectiveView({title:'Legacy',status:'active',priority:'normal',regions:[]}).purpose,'narrative');
});

test('Individual RPG task roster distinguishes GM assignment, scene goal and actual plan history',async()=>{
 const {buildNpcTask,npcTaskRoster,holdingNpcTask}=await import('../scripts/npc-tasks.mjs');
 const {npcTaskRosterMarkup,npcTaskEditorMarkup}=await import('../scripts/panel.mjs');
 const regions=[{id:'room',name:'<Room>'}],goal={title:'Example goal',purpose:'protect',status:'active',regions:[{id:'room'}]};
 const task=buildNpcTask('observe','room',regions,'scene');
 assert.ok(holdingNpcTask(task,'scene'));assert.equal(holdingNpcTask(task,'other'),false);
 assert.throws(()=>buildNpcTask('wait','room',regions,'scene'),/Region/);assert.throws(()=>buildNpcTask('observe','missing',regions,'scene'),/region/);
 assert.equal(buildNpcTask('patrol',null,regions,'scene'),null);
 const roster=npcTaskRoster([{id:'a',name:'<NPC>',task,paused:true},{id:'b',name:'B',paused:false},{id:'c',name:'C',paused:true},{id:'d',name:'D',route:'R'}],[{id:'b',mode:'patrol',targetName:'Room B'}],regions,goal,'scene','draft');
 assert.equal(roster[0].goal,'Example goal');assert.equal(roster[1].reason,'Podgląd planu MG');assert.equal(roster[2].label,'Pauza MG');assert.equal(roster[3].reason,'Zachowana trasa patrolu');
 assert.equal(npcTaskRoster([{id:'a',task}],[],[],goal,'scene')[0].regionAvailable,false);
 assert.match(npcTaskRosterMarkup(roster),/&lt;NPC&gt;/);assert.match(npcTaskEditorMarkup('Scene',roster,regions,['a']),/data-npc-task-members/);
});

test('RPG role suggestions compare actual MOVE and HP without overriding manual assignments or guessing missing stats',async()=>{
 const {npcRoleSuggestions,npcTaskRoster}=await import('../scripts/npc-tasks.mjs');
 const {npcTaskEditorMarkup}=await import('../scripts/panel.mjs');
 const members=[{id:'fast',name:'Fast',move:7,hp:20,maxHp:25},{id:'durable',name:'Durable',move:4,hp:40,maxHp:45},{id:'balanced',move:5,hp:10},{id:'unknown',move:null,hp:100},{id:'paused',move:10,hp:90,paused:true},{id:'zero',move:0,hp:12}];
 const s=npcRoleSuggestions(members,'test');
 assert.equal(s.get('fast').kind,'patrol');assert.equal(s.get('durable').kind,'observe');assert.match(s.get('durable').reason,/40/);
 assert.equal(s.get('balanced').kind,'patrol');assert.equal(s.get('unknown').kind,null);assert.equal(s.get('paused').kind,null);assert.equal(s.get('zero').kind,'observe');
 assert.doesNotMatch(s.get('fast').reason,/10\)/);assert.equal(s.get('fast').stats.maxHp,25);
 const view=npcTaskRoster(members,[],[],null,'test');assert.equal(view[1].suggestion.kind,'observe');
 assert.match(npcTaskEditorMarkup('Board',view),/data-npc-suggestion="durable"/);
 const same=npcRoleSuggestions([{id:'one',move:5,hp:10},{id:'two',move:5,hp:50}],null);assert.equal(same.get('two').kind,'patrol');
});
