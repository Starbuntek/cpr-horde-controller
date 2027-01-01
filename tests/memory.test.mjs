import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,observeMemory,memoryView,checkMemory,cameraSweep,nextCamera} from '../scripts/memory.mjs';
import {planSearch} from '../scripts/planner.mjs';
const pc={id:'p',name:'PC',x:200,y:300,w:100,h:100};
test('first sight suspicion, second sustained observation step alarm, lost target search, expiration calm',()=>{
 let m=observeMemory(emptyMemory(),[pc]);assert.equal(memoryView(m,['p']).status,'suspicion');
 m=observeMemory(m,[pc]);assert.equal(memoryView(m,['p']).status,'suspicion');
 m=observeMemory(m,[pc],{advance:true});assert.equal(memoryView(m,['p']).status,'alarm');
 m=observeMemory(m,[]);assert.equal(memoryView(m,[]).status,'search');assert.deepEqual(memoryView(m,[]).lost[0].x,200);
 for(let i=0;i<3;i++)m=observeMemory(m,[],{advance:true});assert.equal(memoryView(m,[]).status,'calm');assert.equal(m.records.length,0);
});
test('checked position is no longer a search goal until the target is detected again',()=>{
 let m=observeMemory(emptyMemory(),[pc]);m=observeMemory(m,[]);m=checkMemory(m,['p']);assert.equal(memoryView(m,[]).lost.length,0);
 m=observeMemory(m,[{...pc,x:600}]);assert.equal(m.records[0].x,600);assert.equal(m.records[0].checked,false);
});
test('camera remains stationary and rotation bounces at the ends of its arc',()=>{
 let s=cameraSweep(350,180,45);const rotations=[];for(let i=0;i<5;i++){const n=nextCamera(s);rotations.push(n.rotation);s=n.sweep;}
 assert.deepEqual(rotations,[35,80,35,350,305]);
});
test('search heads to exact recorded position and never suggests an attack',()=>{
 const npc={id:'a',name:'NPC',x:0,y:300,w:100,h:100,budget:2};
 const result=planSearch({members:[npc],goals:[pc],obstacles:[npc],step:100,budget:2,bounds:{x:0,y:0,w:1000,h:1000},canStep:()=>true})[0];
 assert.deepEqual(result.end,{x:200,y:300});assert.equal(result.arrived,true);assert.equal(result.adjacent,false);assert.equal(result.targetId,'memory:p');
});

test('Ares does not treat broken or disabled vision as calm',async()=>{
 const {aresBehavior}=await import('../scripts/memory.mjs');
 const input={view:{status:'calm'},memory:true,shared:true,eyes:1,assigned:1};
 assert.equal(aresBehavior(input).mode,'patrol');
 for(const change of [{eyes:0},{errors:1},{shared:false},{memory:false},{assigned:0}])
   assert.equal(aresBehavior({...input,...change}).mode,null);
 assert.equal(aresBehavior({...input,view:{status:'search'}}).mode,'search');
 assert.equal(aresBehavior({...input,view:{status:'suspicion'}}).mode,null);
 assert.equal(aresBehavior({...input,view:{status:'alarm'}}).mode,null);
});

test('room investigation lasts a bounded extra window then expires',async()=>{
 const {observeMemory,memoryView,updateRoomMemory}=await import('../scripts/memory.mjs');
 let m=observeMemory(null,[{id:'p',name:'PC',x:100,y:100,w:100,h:100}]);
 m=observeMemory(m,[],{advance:true});
 m=updateRoomMemory(m,{start:['p']});
 assert.equal(memoryView(m).status,'search');
 assert.equal(memoryView(m).lost[0].checked,true);
 m=updateRoomMemory(m,{visited:[{goalId:'p',regionId:'r'}]});
 assert.deepEqual(m.records[0].roomSearch.visited,['r']);
 for(let i=0;i<5;i++)m=observeMemory(m,[],{advance:true});
 assert.equal(memoryView(m).status,'search');
 m=observeMemory(m,[],{advance:true});
 assert.equal(memoryView(m).status,'calm');
});

test('alarm response is independent of remembered contact and limited to explicit game profiles',async()=>{
 const {aresBehavior}=await import('../scripts/memory.mjs');
 const input={view:{status:'alarm'},memory:true,shared:true,eyes:1,assigned:1};
 assert.equal(aresBehavior({...input,alarmResponse:'retreat'}).mode,'retreat');
 assert.equal(aresBehavior({...input,alarmResponse:'rush'}).mode,'rush');
 assert.equal(aresBehavior({...input,alarmResponse:'hold'}).mode,null);
 assert.equal(aresBehavior({...input,alarmResponse:'bad'}).mode,null);
});

test('aggression trigger does not escalate on mere continued detection, but declared hostility immediately alarms',async()=>{
 const {setHostility,aresBehavior}=await import('../scripts/memory.mjs');
 let m=observeMemory(emptyMemory(),[pc],{alarmTrigger:'aggression'});
 for(let i=0;i<4;i++)m=observeMemory(m,[pc],{advance:true,alarmTrigger:'aggression'});
 assert.equal(memoryView(m,['p']).status,'suspicion');
 const input={view:memoryView(m,['p']),shared:true,memory:true,eyes:1,alarmTrigger:'aggression',alarmResponse:'rush'};
 assert.equal(aresBehavior(input).mode,'investigate');
 m=observeMemory(setHostility(m,true),[pc],{alarmTrigger:'aggression'});
 assert.equal(memoryView(m,['p']).status,'alarm');
 assert.equal(aresBehavior({...input,view:memoryView(m,['p'])}).mode,'rush');
 m=observeMemory(setHostility(m,false),[pc],{alarmTrigger:'aggression'});
 assert.equal(memoryView(m,['p']).status,'suspicion');
});

test('checked inspection Regions persist during continued contact and carry into subsequent room search',async()=>{
 const {updateInspectionMemory,updateRoomMemory}=await import('../scripts/memory.mjs');
 let m=observeMemory(null,[pc],{alarmTrigger:'aggression'});
 m=updateInspectionMemory(m,[{goalId:'p',regionId:'a'},{goalId:'p',regionId:'b'}]);
 m=observeMemory(m,[pc],{advance:true,alarmTrigger:'aggression'});
 assert.deepEqual(m.records[0].inspected,['a','b']);
 m=observeMemory(m,[],{advance:true,alarmTrigger:'aggression'});
 m=updateRoomMemory(m,{start:['p']});
 assert.deepEqual(m.records[0].roomSearch.visited,['a','b']);
});

test('four-stage meter progresses from calm to suspicion, search and explicit hostility',async()=>{
 const {alertLevel,setHostility}=await import('../scripts/memory.mjs');
 let m=emptyMemory();
 assert.equal(alertLevel(memoryView(m,[])),1);
 m=observeMemory(m,[pc],{alarmTrigger:'aggression'});
 assert.equal(alertLevel(memoryView(m,['p'])),2);
 m=observeMemory(m,[pc],{advance:true,alarmTrigger:'aggression'});
 assert.equal(alertLevel(memoryView(m,['p'])),3);
 m=observeMemory(m,[],{advance:true,alarmTrigger:'aggression'});
 assert.equal(alertLevel(memoryView(m,[])),3);
 m=setHostility(m,true);
 assert.equal(alertLevel(memoryView(m,[])),4);
 m=setHostility(m,false);
 assert.equal(alertLevel(memoryView(m,[])),3);
});


test('fictional noise remains distinct from detected players, expires and yields to actual observations',async()=>{
 const {setNoise,aresBehavior,alertLevel}=await import('../scripts/memory.mjs');
 let m=setNoise(emptyMemory(),{x:100,y:100,w:100,h:100},2);
 const input={shared:true,memory:true,eyes:1,alarmTrigger:'aggression'};
 let view=memoryView(m);
 assert.equal(view.records.length,0);assert.equal(view.lost.length,0);assert.equal(alertLevel(view),3);
 assert.equal(aresBehavior({...input,view}).mode,'noise');
 m=observeMemory(m,[pc],{advance:true,alarmTrigger:'aggression'});
 assert.equal(aresBehavior({...input,view:memoryView(m,['p'])}).mode,'investigate');
 m=observeMemory(m,[],{advance:true,alarmTrigger:'aggression'});
 assert.equal(aresBehavior({...input,view:memoryView(m)}).mode,'search');
 m=observeMemory(m,[],{advance:true,alarmTrigger:'aggression'});
 assert.equal(memoryView(m).noise,null);
 assert.equal(m.hostile,false);
});


test('manual stage temporarily overrides RPG behavior without changing stored hostility or contact',async()=>{
 const {alertLevel,aresBehavior,setHostility}=await import('../scripts/memory.mjs');
 const m=setHostility(observeMemory(emptyMemory(),[pc],{alarmTrigger:'aggression'}),true);
 const view=memoryView(m,['p']),input={view,shared:true,memory:true,eyes:1,assigned:1,alarmResponse:'rush'};
 const before=JSON.stringify(m);
 assert.equal(alertLevel(view,1),1);assert.equal(aresBehavior({...input,override:1}).mode,'patrol');
 assert.equal(aresBehavior({...input,override:2}).mode,'investigate');
 assert.equal(aresBehavior({...input,override:3}).mode,'investigate');
 assert.equal(aresBehavior({...input,override:4}).mode,'rush');
 assert.equal(aresBehavior(input).mode,'rush');
 assert.equal(aresBehavior({...input,view:{status:'calm',lost:[]},override:3}).mode,'guardpatrol');
 assert.equal(aresBehavior({...input,view:{status:'calm',lost:[]},override:4}).mode,null);
 assert.equal(JSON.stringify(m),before);
});


test('fictional network alert shares a level, never grants unseen player contact and respects GM override',async()=>{
 const {mergedAlertLevel,networkBehavior,localBroadcastLevel,setNoise}=await import('../scripts/memory.mjs');
 const local=memoryView(emptyMemory()),input={view:local,shared:true,memory:true,eyes:1,assigned:1,alarmResponse:'rush'};
 assert.equal(mergedAlertLevel(local,null,4),4);
 assert.equal(mergedAlertLevel(local,1,4),1);
 assert.equal(networkBehavior(input,4).mode,'guardpatrol');
 assert.equal(networkBehavior(input,2).mode,'patrol');
 assert.equal(networkBehavior({...input,override:1},4).mode,'patrol');
 const noise=memoryView(setNoise(emptyMemory(),{x:100,y:100,w:100,h:100},8));
 assert.equal(localBroadcastLevel(noise),1);
 const contact=memoryView(observeMemory(emptyMemory(),[pc],{alarmTrigger:'aggression'}),['p']);
 assert.equal(localBroadcastLevel(contact),2);
 assert.equal(networkBehavior({...input,view:contact},4).mode,'rush');
 assert.equal(local.records.length,0);
});


test('fictional development stages unlock automatic game behavior without changing stored memory',async()=>{
 const {developmentCapabilities,limitBehavior}=await import('../scripts/development.mjs');
 assert.equal(developmentCapabilities(undefined).level,4);
 assert.equal(developmentCapabilities(1).formation,false);
 assert.equal(developmentCapabilities(2).retreat,true);
 assert.equal(developmentCapabilities(2).analysis,false);
 assert.equal(developmentCapabilities(3).cameras,true);
 assert.equal(developmentCapabilities(3).network,false);
 assert.equal(developmentCapabilities(4).network,true);
 assert.equal(limitBehavior({mode:'cover'},1).mode,'rush');
 assert.equal(limitBehavior({mode:'retreat'},2).mode,'retreat');
 assert.equal(limitBehavior({mode:'search'},2).mode,null);
 assert.equal(limitBehavior({mode:'noise'},3).mode,'noise');
 assert.equal(limitBehavior({mode:null},1).mode,null);
});


test('independent development domains start at the requested values and affect distinct capabilities',async()=>{
 const {defaultDomains,domainCapabilities,limitBehavior}=await import('../scripts/development.mjs');
 assert.deepEqual(defaultDomains(),{strategy:0,technology:5,adaptation:0,behaviorism:0});
 const initial=domainCapabilities(defaultDomains());
 assert.equal(initial.cameras,true);assert.equal(initial.network,true);
 assert.equal(initial.formation,true);assert.equal(initial.patrol,true);assert.equal(initial.noise,true);assert.equal(initial.adaptivePatrol,false);assert.equal(initial.fastResponse,false);assert.equal(initial.cover,false);assert.equal(initial.search,false);
 const learned=domainCapabilities({strategy:2,technology:0,adaptation:2,behaviorism:0});
 assert.equal(learned.patrol,true);assert.equal(learned.adaptivePatrol,true);assert.equal(learned.fastResponse,true);assert.equal(learned.cover,true);assert.equal(learned.search,true);
 assert.equal(learned.network,false);assert.equal(learned.guards,false);
 const social=domainCapabilities({...learned.stats,behaviorism:10});
 assert.equal(social.patrol,learned.patrol);assert.equal(social.cover,learned.cover);assert.equal(social.search,learned.search);
 assert.equal(limitBehavior({mode:'cover'},initial).mode,'rush');
 assert.equal(limitBehavior({mode:'search'},learned).mode,'search');
});

test('GM fictional event still works under forced calm and shared alert without mutating state',async()=>{
 const {setNoise,aresBehavior,networkBehavior}=await import('../scripts/memory.mjs');
 const m=setNoise(emptyMemory(),{x:100,y:100,w:100,h:100},25);
 const view=memoryView(m),input={view,shared:true,memory:true,eyes:1,assigned:1,override:1};
 assert.equal(m.noise.until,25);assert.equal(aresBehavior(input).mode,'noise');
 assert.equal(networkBehavior(input,4).mode,'noise');
 assert.equal(networkBehavior({...input,override:null},4).mode,'noise');
 assert.equal(m.hostile,false);assert.equal(m.records.length,0);
});
test('fictional event remains available when remembered search capability is locked',async()=>{
 const {limitBehavior,domainCapabilities}=await import('../scripts/development.mjs');
 const {setNoise,aresBehavior}=await import('../scripts/memory.mjs');
 let m=observeMemory(emptyMemory(),[pc],{alarmTrigger:'aggression'});
 m=observeMemory(m,[],{advance:true,alarmTrigger:'aggression'});
 m=setNoise(m,{x:100,y:100,w:100,h:100},8);
 const view=memoryView(m),behavior=aresBehavior({view,shared:true,memory:true,eyes:1,assigned:1});
 assert.equal(behavior.mode,'search');assert.equal(limitBehavior(behavior,domainCapabilities({adaptation:0}),view).mode,'noise');
 assert.equal(limitBehavior(behavior,domainCapabilities({adaptation:2}),view).mode,'search');
});

test('forget last positions preserves visible contacts, noise, hostility and clock',async()=>{
 const {forgetLastPositions,setNoise,setHostility}=await import('../scripts/memory.mjs');
 let m=observeMemory(emptyMemory(),[pc,{...pc,id:'other',x:400}],{alarmTrigger:'aggression'});
 m=observeMemory(m,[{...pc,id:'other',x:400}],{advance:true,alarmTrigger:'aggression'});
 m=setNoise(setHostility(m,true),{x:500,y:500,w:100,h:100},8);
 const next=forgetLastPositions(m,['other']);
 assert.deepEqual(next.records.map(r=>r.id),['other']);assert.deepEqual(next.recent.map(r=>r.id),['other']);
 assert.equal(next.tick,m.tick);assert.equal(next.hostile,true);assert.equal(next.alerted,m.alerted);assert.equal(next.noise,m.noise);assert.equal(memoryView(next,['other']).lost.length,0);
 assert.equal(m.records.length,2);
});

test('locked search falls back to regular RPG route only if assigned; memory is unchanged',async()=>{
 const {limitBehavior,domainCapabilities}=await import('../scripts/development.mjs');
 let m=observeMemory(emptyMemory(),[pc],{alarmTrigger:'aggression'});
 m=observeMemory(m,[],{advance:true,alarmTrigger:'aggression'});
 const view=memoryView(m),saved=JSON.stringify(m),behavior={mode:'search'};
 const base=domainCapabilities({strategy:0,adaptation:0});
 assert.deepEqual(limitBehavior(behavior,base,view,{assigned:1}).mode,'patrol');
 assert.equal(limitBehavior(behavior,base,view,{assigned:1}).resumePatrol,true);
 assert.equal(limitBehavior(behavior,base,view,{assigned:0}).mode,null);
 assert.equal(limitBehavior(behavior,domainCapabilities({adaptation:2}),view,{assigned:1}).mode,'search');
 assert.equal(JSON.stringify(m),saved);
});

test('Confirmed RPG contact leaves level two after search expires, until explicit reset; noise alone does not latch',async()=>{
 const {alertLevel,setNoise,nextSharedAlert,localBroadcastLevel,forgetLastPositions}=await import('../scripts/memory.mjs');
 let m=observeMemory(emptyMemory(),[pc],{alarmTrigger:'aggression'});
 assert.equal(alertLevel(memoryView(m,['p'])),2);
 m=observeMemory(m,[],{advance:true,alarmTrigger:'aggression'});assert.equal(alertLevel(memoryView(m)),3);
 for(let i=0;i<4;i++)m=observeMemory(m,[],{advance:true,alarmTrigger:'aggression'});
 assert.equal(memoryView(m).records.length,0);assert.equal(alertLevel(memoryView(m)),2);
 assert.equal(alertLevel(memoryView(forgetLastPositions(m))),2);
 assert.equal(alertLevel(memoryView(emptyMemory())),1);
 assert.equal(localBroadcastLevel(memoryView(setNoise(emptyMemory(),{x:0,y:0,w:1,h:1}))),1);
 assert.equal(nextSharedAlert(3,2,[]),2);assert.equal(nextSharedAlert(3,1,[observeMemory(emptyMemory(),[pc])]),3);
 assert.equal(nextSharedAlert(4,2,[]),4);assert.equal(nextSharedAlert(2,1,[]),2);
});
