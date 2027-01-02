import {test} from 'node:test';
import assert from 'node:assert/strict';
const handlers={};
globalThis.Hooks={once:(event,fn)=>(handlers[event]??=[]).push(fn),on:(event,fn)=>(handlers[event]??=[]).push(fn)};
const runHook=(event,...args)=>{for(const fn of handlers[event]??[])fn(...args);};
const settings=new Map();const moduleRecord={};
globalThis.game={user:{isGM:true,targets:new Set()},settings:{register:(_id,k,o)=>settings.set(k,o.default),get:(_id,k)=>settings.get(k),set:async(_id,k,v)=>settings.set(k,v)},modules:new Map([['cpr-horde-controller',moduleRecord]])};
globalThis.CONFIG={Canvas:{polygonBackends:{sight:{create:()=>({contains:()=>true})}}}};
globalThis.CONST={GRID_TYPES:{SQUARE:1},TOKEN_DISPLAY_MODES:{ALWAYS:50}};
globalThis.ui={notifications:{warn:()=>{},info:()=>{}}};
function token(id,x,y,actorName=id){
  const flags=new Map();const doc={x,y,actorId:id,width:1,height:1,hidden:false,sight:{enabled:true,range:null,angle:360},rotation:0,getFlag:(_id,k)=>flags.get(k),setFlag:async(_id,k,v)=>flags.set(k,v),unsetFlag:async(_id,k)=>flags.delete(k),update:async(ch)=>{Object.assign(doc,ch);runHook('updateToken',doc,ch);}};
  return {id,name:id,document:doc,actor:{name:actorName,system:{derivedStats:{hp:{value:10,max:10}}}},getSize:()=>({width:100,height:100}),getCenterPoint:p=>({x:(p??doc).x+50,y:(p??doc).y+50}),checkCollision:()=>false};
}
const a=token('a',100,300), b=token('b',100,400), p=token('p',700,300); const tokens=[a,b,p];
const sceneFlags=new Map();
const scene={id:'scene1',getFlag:(_ns,k)=>sceneFlags.get(k),setFlag:async(_ns,k,v)=>{sceneFlags.set(k,v);},unsetFlag:async(_ns,k)=>{sceneFlags.delete(k);},walls:[],grid:{type:1,distance:2},updateEmbeddedDocuments:async(_kind,updates)=>{for(const {_id,...ch} of updates)await tokens.find(t=>t.id===_id).document.update(ch);}};
let lit=false;
globalThis.canvas={ready:true,scene,effects:{testInsideLight:()=>lit},grid:{size:100},dimensions:{sceneRect:{x:0,y:0,width:1200,height:1200}},tokens:{placeables:tokens,controlled:[a,b],get:id=>tokens.find(t=>t.id===id)}};
await import('../scripts/main.mjs');runHook('init');runHook('ready');const api=moduleRecord.api;await game.settings.set('cpr-horde-controller','pointTolerance',0);await api.setPlaybackPace(11);
// Dotychczasowe scenariusze testują pełny zestaw odblokowanych mechanik.
await game.settings.set('cpr-horde-controller','developmentStats',{strategy:4,technology:5,adaptation:3,behaviorism:0});
test('marks selected NPCs; creates plan, applies it, undoes it, rejects stale plan',async()=>{
  assert.ok(api);await api.mark('horde');assert.equal(a.document.getFlag('cpr-horde-controller','role'),'horde');
  game.user.targets.add(p);const planned=api.plan(3);assert.equal(planned.length,2);assert.equal(a.document.x,100);
  const original=scene.updateEmbeddedDocuments,batches=[],visualOptions=[];
  scene.updateEmbeddedDocuments=async(kind,updates,options)=>{batches.push(updates.length);visualOptions.push(options);return original(kind,updates);};
  try{await api.setPlaybackPace(10);await api.apply();assert.ok(batches.some(n=>n>1));assert.ok(visualOptions.every(o=>o.animate===true&&o.animation.duration===85));}
  finally{scene.updateEmbeddedDocuments=original;await api.setPlaybackPace(11);}
  assert.ok(a.document.x>100);assert.ok(b.document.x>100);await api.undo();assert.equal(a.document.x,100);assert.equal(b.document.x,100);
  api.plan(2);p.document.x=800;await assert.rejects(api.apply(),/zmianie/);assert.equal(a.document.x,100);p.document.x=700;
});
test('manual movement after execution prevents undo',async()=>{api.plan(1);await api.apply();const before=a.document.x;await a.document.update({x:before+100});await assert.rejects(api.undo(),/zmieniono/);assert.equal(a.document.x,before+100);});
test('group initiative uses system roll, refuses overwrite',async()=>{
  const combatants = new Map([['ca',{id:'ca',initiative:null}],['cb',{id:'cb',initiative:null}]]);
  game.combat = {scene,started:false,combatants,getCombatantsByToken:id=>[combatants.get('c'+id)],rollInitiative:async(ids)=>{assert.deepEqual(ids,['ca']);combatants.get('ca').initiative=16;},updateEmbeddedDocuments:async(_kind,updates)=>{for(const {_id,initiative} of updates)combatants.get(_id).initiative=initiative;}};
  await api.initiative();assert.equal(combatants.get('cb').initiative,16);
  await assert.rejects(api.initiative(),/już inicjatywę/);
});
test('GM-only mechanics and scene controls registration',async()=>{
  const controls=[{name:'token',tools:[]}];runHook('getSceneControlButtons',controls);assert.equal(controls[0].tools[0].name,'cpr-horde-panel');
  game.user.isGM=false;assert.throws(()=>api.plan(2),/Tylko MG/);const other=[{name:'token',tools:[]}];runHook('getSceneControlButtons',other);assert.equal(other[0].tools.length,0);game.user.isGM=true;
});

test('automatic PC selection and individual MOVE',async()=>{game.user.targets.clear();game.users=[{isGM:false,character:{id:'p'}},{isGM:true,character:{id:'a'}}];game.user.updateTokenTargets=ids=>{game.user.targets=new Set(tokens.filter(t=>ids.includes(t.id)));};a.actor.system.stats={move:{value:1}};b.actor.system.stats={move:{value:0}};api.autoTargets();assert.deepEqual([...game.user.targets].map(t=>t.id),['p']);game.user.targets.clear();const result=api.plan(4,true);assert.equal(result.find(x=>x.id==='a').budget,1);assert.equal(result.find(x=>x.id==='b').budget,0);assert.equal(result.find(x=>x.id==='b').path.length,0);scene.grid.distance=1;assert.equal(api.plan(4,true).find(x=>x.id==='a').budget,1);scene.grid.distance=2;assert.equal(api.plan(4,false).find(x=>x.id==='b').budget,4);});
test('manual NPC allies join automatic PCs; cover token does not block actual movement',async()=>{
  const ally=token('ally',700,700), table=token('table',200,300,'Cover Helper');
  tokens.push(ally,table);a.document.x=100;a.document.y=300;b.document.x=100;b.document.y=650;p.document.x=400;p.document.y=300;
  a.actor.system.stats={move:{value:2}};b.actor.system.stats={move:{value:2}};
  canvas.tokens.controlled=[ally];await api.mark('target');
  game.users=[{isGM:false,character:{id:'p'}}];game.user.targets=new Set([p]);
  const proposed=api.plan(2,true);
  assert.ok(proposed.some(x=>x.targetId==='p'));assert.ok(proposed.some(x=>x.targetId==='ally'));
  const first=proposed.find(x=>x.id==='a');assert.ok(first.path.some(q=>q.x===200&&q.y===300));
  await api.apply();assert.equal(a.document.x,300);assert.equal(table.document.x,200);
});

test('regression: MOVE 5 is five squares even on scene grid distance 5',async()=>{a.actor.system.stats={move:{value:5}};scene.grid.distance=5;const out=api.plan(2,true);assert.equal(out.find(p=>p.id==='a').budget,5);scene.grid.distance=2;});

test('shared vision: hidden target omitted for everybody, one observer informs entire group, camera expands coverage', async()=>{
  const ally=tokens.find(t=>t.id==='ally');
  const camera=token('cam',700,700);
  tokens.push(camera);canvas.tokens.controlled=[camera];await api.mark('sensor');
  a.document.x=100;a.document.y=300;b.document.x=100;b.document.y=600;p.document.x=400;p.document.y=300;
  ally.document.x=700;ally.document.y=600;
  a.document.sight.range=0;b.document.sight.range=0;camera.document.sight.enabled=false;
  game.users=[{isGM:false,character:{id:'p'}}];game.user.targets.clear();
  assert.equal(api.visionState().visible.length,0); assert.throws(()=>api.plan(2,true),/nie widzi/);
  assert.equal(api.visionState().enabled,2);
  lit=true;assert.equal(api.visionState().visible.length,2);
  lit=false;assert.equal(api.visionState().visible.length,0);
  a.document.sight.range=8; // scene grid distance 2, four squares
  const first=api.visionState();assert.ok(first.visible.some(t=>t.id==='p'));assert.ok(!first.visible.some(t=>t.id==='ally'));
  const plan=api.plan(2,true);assert.ok(plan.every(x=>x.targetId==='p'));
  camera.document.sight.enabled=true;camera.document.sight.range=4;
  assert.ok(api.visionState().visible.some(t=>t.id==='ally'));
  // Simulate sight-blocking walls. Range alone must not reveal a player.
  CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:()=>false});
  a.document.rotation=90;camera.document.rotation=90;
  assert.equal(api.visionState().visible.length,0);assert.throws(()=>api.plan(2,true),/nie widzi/);
  CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:()=>true});
});

test('door restriction is used by planning and execution even with permissive native collision',async()=>{
  await game.settings.set('cpr-horde-controller','doorPolicy','open');
  game.settings.set('cpr-horde-controller','sharedVision',false);
  a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=900;p.document.x=400;p.document.y=100;
  const ally=tokens.find(t=>t.id==='ally');ally.document.x=900;ally.document.y=900;
  const door={id:'locked',door:1,ds:2,c:[200,0,200,1200],move:0};scene.walls.push(door);
  const closed=api.plan(3);assert.ok(closed.every(q=>q.end.x<200));
  door.ds=1;const open=api.plan(3);assert.ok(open.some(q=>q.end.x>=200));
  door.ds=0;await assert.rejects(api.apply(),/zmianie/);
  door.ds=1;api.plan(3);await api.apply();assert.ok(a.document.x>=200);
  scene.walls.splice(0);game.settings.set('cpr-horde-controller','sharedVision',true);
});

test('retreat and charge profiles use double movement via the Foundry adapter',async()=>{
  await game.settings.set('cpr-horde-controller','sharedVision',false);
  a.document.x=400;a.document.y=100;b.document.x=400;b.document.y=900;p.document.x=500;p.document.y=100;
  a.actor.system.stats={move:{value:2}};b.actor.system.stats={move:{value:3}};
  await game.settings.set('cpr-horde-controller','mode','retreat');
  CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:(x,y)=>x>=350});
  const out=api.plan(1,true);assert.equal(out.find(q=>q.id==='a').budget,4);assert.equal(out.find(q=>q.id==='b').budget,6);assert.ok(out.every(q=>q.mode==='retreat'&&!q.adjacent));assert.ok(out.some(q=>q.hidden));
  await api.apply();await api.undo();assert.equal(a.document.x,400);
  await game.settings.set('cpr-horde-controller','mode','charge');
  const charge=api.plan(1,true);assert.ok(charge.every(q=>q.mode==='charge'));assert.equal(charge.find(q=>q.id==='a').budget,4);assert.ok(charge.some(q=>q.adjacent));
  CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:()=>true});
  await game.settings.set('cpr-horde-controller','mode','rush');await game.settings.set('cpr-horde-controller','sharedVision',true);
});

test('marked tile and region are persisted, hostile occupied region is excluded, and retreat can continue without vision',async()=>{
  const tile=token('exit-tile',600,100);Object.assign(tile.document,{width:100,height:100,rotation:0,texture:{src:'exit.webp'}});
  const room=token('room-region',0,0);room.document.name='Pokój';room.testPoint=p=>p.x>=450&&p.x<=650&&p.y>=100&&p.y<=200;
  canvas.tiles={placeables:[tile],controlled:[tile]};canvas.regions={placeables:[room],controlled:[room]};
  await api.markZone('exit');await api.markZone('room');assert.equal(tile.document.getFlag('cpr-horde-controller','retreatZone'),'exit');assert.equal(room.document.getFlag('cpr-horde-controller','retreatZone'),'room');
  a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=900;p.document.x=500;p.document.y=100;
  a.actor.system.stats={move:{value:2}};b.actor.system.stats={move:{value:2}};
  await game.settings.set('cpr-horde-controller','mode','retreat');await game.settings.set('cpr-horde-controller','sharedVision',false);
  const initial=api.plan(2,true);assert.ok(initial.every(x=>x.targetId!=='region:room-region'));
  game.users=[];game.user.targets.clear();const ally=tokens.find(t=>t.id==='ally');await ally.document.unsetFlag('cpr-horde-controller','role');
  const out=api.plan(2,true);assert.equal(out.find(x=>x.id==='a').targetId,'tile:exit-tile');assert.equal(out.find(x=>x.id==='a').path.length,4);
  tile.document.x=800;await assert.rejects(api.apply(),/zmianie/);
  await api.markZone(null);assert.equal(tile.document.getFlag('cpr-horde-controller','retreatZone'),undefined);assert.equal(room.document.getFlag('cpr-horde-controller','retreatZone'),undefined);
});

test('GM can persist target threat rating by actor id across token instances',async()=>{
  const pc=token('pc2',800,800);pc.document.actorId=p.document.actorId;tokens.push(pc);
  await api.setThreat(p.id,20);await api.setThreat(pc.id,3);
  assert.equal(game.settings.get('cpr-horde-controller','threatRatings')[p.document.actorId],3);
  game.user.isGM=false;await assert.rejects(api.setThreat(p.id,19),/Tylko MG/);game.user.isGM=true;
});


test('current scene records only observed tokens, advances camera sweep, and searches the stale position',async()=>{
 await game.settings.set('cpr-horde-controller','alarmTrigger','contact');
  const stealth=token('stealth',500,100),cam=token('sweepCam',700,700);
  tokens.push(stealth,cam);game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
  a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=900;
  CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:()=>true});
  await game.settings.set('cpr-horde-controller','sharedVision',true);await game.settings.set('cpr-horde-controller','memoryEnabled',true);
  canvas.tokens.controlled=[cam];await api.mark('sensor');await api.configureCamera(180,45);
  await api.observe();let mem=scene.getFlag('cpr-horde-controller','memory');assert.equal(mem.records.find(r=>r.id==='stealth').x,500);assert.equal(mem.alerted,false);
  await api.stepObservation();mem=scene.getFlag('cpr-horde-controller','memory');assert.equal(cam.document.rotation,45);assert.equal(mem.tick,1);assert.equal(mem.alerted,true);
  stealth.document.hidden=true;stealth.document.x=900;await api.observe();mem=scene.getFlag('cpr-horde-controller','memory');assert.equal(mem.records.find(r=>r.id==='stealth').x,500);
  await game.settings.set('cpr-horde-controller','mode','search');const planned=api.plan(2);assert.ok(planned.every(q=>q.mode==='search'&&q.targetId==='memory:stealth'&&!q.adjacent));
  await api.stepObservation();await api.stepObservation();await api.stepObservation();assert.throws(()=>api.plan(2),/Brak niezweryfikowanej/);
  await game.settings.set('cpr-horde-controller','memoryEnabled',false);await api.resetMemory();await game.settings.set('cpr-horde-controller','mode','rush');
});

test('GM creates patrol route, assigns NPC, advances cursor and restores it on undo',async()=>{
 const wa=token('wa',100,100),wb=token('wb',300,100);for(const t of [wa,wb])Object.assign(t.document,{width:100,height:100,rotation:0});
 canvas.tiles={placeables:[wa,wb],controlled:[wa]};await api.markPatrolPoints('Patrol A',1);canvas.tiles.controlled=[wb];await api.markPatrolPoints('Patrol A',2);
 a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=900;a.actor.system.stats={move:{value:2}};
 canvas.tokens.controlled=[a];await api.assignPatrol('Patrol A');
 game.user.targets.clear();game.users=[];await game.settings.set('cpr-horde-controller','mode','patrol');await game.settings.set('cpr-horde-controller','sharedVision',true);
 const planned=api.plan(2,true);assert.equal(planned.length,1);assert.equal(planned[0].mode,'patrol');assert.equal(planned[0].arrived,true);
 await api.apply();assert.equal(a.document.x,300);assert.equal(a.document.getFlag('cpr-horde-controller','patrolCursor'),'wa');
 await api.undo();assert.equal(a.document.x,100);assert.equal(a.document.getFlag('cpr-horde-controller','patrolCursor'),undefined);
});
test('patrol immediately stops after newly seeing a player during movement',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=false;stealth.document.x=900;stealth.document.y=100;game.users=[{isGM:false,character:{id:'stealth'}}];
 CONFIG.Canvas.polygonBackends.sight.create=origin=>({contains:()=>origin.x===250&&origin.y===150});
 a.document.x=100;a.document.y=100;a.document.sight.range=null;await game.settings.set('cpr-horde-controller','mode','patrol');
 const priorTask=game.settings.get('cpr-horde-controller','outcomeJournal').activeTask??null;
 const planned=api.plan(2,true);assert.equal(planned[0].path.length,2);
 await assert.rejects(api.apply(),/Wykryto cel podczas patrolu.*Nowe kontakty względem planu: 1 \(stealth\)/);assert.equal(a.document.x,200);
 const journal=game.settings.get('cpr-horde-controller','outcomeJournal');
 const interrupted=journal.activeTask;
 assert.equal(interrupted.lastExecution,'contact');assert.equal(interrupted.lastKind,'patrol');
 assert.equal(interrupted.steps,(priorTask?.steps??0)+1);
 assert.doesNotMatch(JSON.stringify(interrupted),/stealth|"x"|"y"/);
 await api.undo();assert.equal(a.document.x,100);assert.equal(a.document.getFlag('cpr-horde-controller','patrolCursor'),undefined);
 assert.deepEqual(game.settings.get('cpr-horde-controller','outcomeJournal').activeTask,priorTask);
 CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:()=>true});a.document.rotation=90;assert.throws(()=>api.plan(2,true),/Wykryto cel/);
});
test('Ares cycle previews patrol, stops at visible contact, searches remembered point then returns to patrol',async()=>{
 await game.settings.set('cpr-horde-controller','alarmTrigger','contact');
 const stealth=tokens.find(t=>t.id==='stealth');
 a.document.x=100;a.document.y=100;a.document.sight.range=null;
 b.document.x=100;b.document.y=900;
 stealth.document.x=600;stealth.document.y=100;stealth.document.hidden=true;
 game.users=[{isGM:false,character:{id:'stealth'}}];
 await game.settings.set('cpr-horde-controller','memoryEnabled',true);
 await game.settings.set('cpr-horde-controller','sharedVision',true);
 await api.resetMemory();
 await api.setProfile('auto');
 const before=a.document.x;
 const patrol=await api.stepAres(2,true);
 assert.equal(game.settings.get('cpr-horde-controller','mode'),'auto');
 assert.equal(scene.getFlag('cpr-horde-controller','memory').tick,1);
 assert.ok(patrol.length&&patrol.every(q=>q.mode==='patrol'));
 assert.equal(a.document.x,before);
 stealth.document.hidden=false;await api.observe();
 await assert.rejects(api.apply(),/zmianie/);
 assert.equal(a.document.x,before);
 assert.deepEqual(api.plan(2,true),[]); // suspicion: no movement before GM decision
 assert.equal(scene.getFlag('cpr-horde-controller','memory').alerted,false);
 assert.deepEqual(await api.stepAres(2,true),[]); // sustained visible contact: alarm
 assert.equal(scene.getFlag('cpr-horde-controller','memory').alerted,true);
 await assert.rejects(api.apply(),/Najpierw oblicz/);
 stealth.document.hidden=true;stealth.document.x=1000;
 const search=await api.stepAres(2,true);
 assert.ok(search.length&&search.every(q=>q.mode==='search'&&q.targetId==='memory:stealth'));
 assert.equal(scene.getFlag('cpr-horde-controller','memory').records.find(r=>r.id==='stealth').x,600);
 assert.equal(a.document.x,before);
 await api.stepAres(2,true);
 const resumed=await api.stepAres(2,true);
 assert.ok(resumed.length&&resumed.every(q=>q.mode==='patrol'));
 await game.settings.set('cpr-horde-controller','memoryEnabled',false);
 await assert.rejects(api.stepAres(2,true),/włącz/);
});

test('Ares enters a marked Region after reaching last known point, opens ordinary door only on execution',async()=>{
 await game.settings.set('cpr-horde-controller','doorPolicy','open');
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=true;
 a.document.x=100;a.document.y=100;b.document.x=900;b.document.y=900;
 a.actor.system.stats={move:{value:2}};b.actor.system.stats={move:{value:0}};
 const room=token('search-room',0,0);room.document.name='Zaplecze';room.testPoint=q=>q.x>=200&&q.x<300&&q.y>=100&&q.y<200;
 canvas.regions={placeables:[room],controlled:[room]};await api.markZone('area');
 const oldRegions=scene.regions,oldJournal=game.settings.get('cpr-horde-controller','outcomeJournal');
 scene.regions={contents:[{id:room.id,name:room.document.name,getFlag:room.document.getFlag}]};
 await game.settings.set('cpr-horde-controller','outcomeJournal',{entries:[]});
 const door={id:'search-door',door:1,ds:0,c:[200,100,200,200],update:async ch=>Object.assign(door,ch)};
 scene.walls.push(door);
 // A 2x1 scene contains only this entrance, so there is no alternate route.
 const oldRect=canvas.dimensions.sceneRect;canvas.dimensions.sceneRect={x:100,y:100,width:200,height:100};
 await game.settings.set('cpr-horde-controller','memoryEnabled',true);
 await game.settings.set('cpr-horde-controller','mode','auto');
 await scene.setFlag('cpr-horde-controller','memory',{tick:1,alerted:true,contactSince:null,records:[{id:'stealth',name:'PC',x:100,y:100,w:100,h:100,lastSeen:1,checked:false}]});
 // Leave only the one NPC active for a tiny isolated test map.
 b.document.hidden=true;
 const initial=api.plan(2,true);assert.equal(initial[0].arrived,true);await api.apply();
 assert.ok(scene.getFlag('cpr-horde-controller','memory').records[0].roomSearch);
 let out=await api.stepAres(2,true);assert.equal(out[0].doorId,door.id);assert.equal(door.ds,0);assert.equal(a.document.x,100);
 await api.apply();assert.equal(door.ds,1);assert.equal(a.document.x,100);
 out=await api.stepAres(2,true);assert.equal(out[0].room,true);assert.equal(out[0].arrived,true);
 await api.apply();assert.equal(a.document.x,200);
 assert.deepEqual(scene.getFlag('cpr-horde-controller','memory').records[0].roomSearch.visited,['region:search-room']);
 const task=game.settings.get('cpr-horde-controller','outcomeJournal').activeTask;
 assert.deepEqual(task.regionProposals,[{sceneId:scene.id,regionId:room.id,name:'Zaplecze'}]);
 const pending=await api.finishTask();assert.deepEqual(pending.regionProposals,task.regionProposals);
 assert.equal(game.settings.get('cpr-horde-controller','outcomeJournal').entries.length,0);
 await game.settings.set('cpr-horde-controller','outcomeJournal',oldJournal);
 scene.regions=oldRegions;
 out=await api.stepAres(2,true);assert.deepEqual(out,[]);await api.apply();
 assert.equal(scene.getFlag('cpr-horde-controller','memory').records[0]?.roomSearch??null,null);
 b.document.hidden=false;canvas.dimensions.sceneRect=oldRect;scene.walls.splice(0);
});

test('Krok preserves explicit manual profile; Ares alarm response is configurable',async()=>{
 await game.settings.set('cpr-horde-controller','alarmTrigger','contact');
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=false;stealth.document.x=600;stealth.document.y=100;
 a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=900;
 a.document.sight.range=null;game.users=[{isGM:false,character:{id:'stealth'}}];
 await game.settings.set('cpr-horde-controller','memoryEnabled',true);await api.resetMemory();
 await api.setProfile('rush');
 const manual=await api.stepAres(2,true);
 assert.equal(game.settings.get('cpr-horde-controller','mode'),'rush');assert.ok(manual.every(p=>p.mode==='rush'));
 assert.equal(scene.getFlag('cpr-horde-controller','memory').alerted,true);
 await api.setProfile('auto');await game.settings.set('cpr-horde-controller','alarmResponse','retreat');
 const automatic=api.plan(2,true);assert.ok(automatic.length&&automatic.every(p=>p.mode==='retreat'));
 await game.settings.set('cpr-horde-controller','alarmResponse','hold');assert.deepEqual(api.plan(2,true),[]);
});

test('adaptive patrol configuration stores point weights and visits in scene history',async()=>{
 const pa=token('adaptive1',100,100),pb=token('adaptive2',400,100);
 for(const t of [pa,pb])Object.assign(t.document,{width:100,height:100,rotation:0});
 canvas.tiles={placeables:[pa,pb],controlled:[pa,pb]};
 await api.markPatrolPoints('Ważne',1,5);
 canvas.tiles.controlled=[pb];await api.setPatrolWeight(2);
 assert.equal(pa.document.getFlag('cpr-horde-controller','patrolPoint').weight,5);
 assert.equal(pb.document.getFlag('cpr-horde-controller','patrolPoint').weight,2);
 assert.equal(pb.document.getFlag('cpr-horde-controller','patrolPoint').order,2);
 canvas.tokens.controlled=[a,b];await api.assignPatrol('Ważne');
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=true;
 a.document.x=100;a.document.y=100;b.document.x=300;b.document.y=100;
 a.actor.system.stats={move:{value:2}};b.actor.system.stats={move:{value:2}};
 await api.resetMemory();await api.setProfile('auto');await game.settings.set('cpr-horde-controller','patrolStrategy','adaptive');
 const out=await api.stepAres(2,true);assert.equal(new Set(out.map(p=>p.targetId)).size,2);assert.ok(out.every(p=>p.adaptive));
 await api.apply();const history=scene.getFlag('cpr-horde-controller','patrolHistory');assert.equal(history.clock,1);assert.equal(history.visits.adaptive1,1);
 await api.undo();assert.equal(scene.getFlag('cpr-horde-controller','patrolHistory').clock,0);
});

test('diagonal collision regression: observer on the wall cannot share a false sighting',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=false;stealth.document.x=400;stealth.document.y=100;
 game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 a.document.x=100;a.document.y=100;a.document.sight.range=null;
 b.document.hidden=true;
 for(const t of tokens.filter(t=>t.document.getFlag('cpr-horde-controller','role')==='sensor'))t.document.sight.enabled=false;
 const wall={id:'diagonal',sight:20,move:20,door:0,ds:0,c:[100,100,250,250]};scene.walls.push(wall);
 await game.settings.set('cpr-horde-controller','sharedVision',true);
 await api.resetMemory();
 assert.equal(api.visionState().visible.length,0);assert.ok(api.visionState().boundary.includes('a'));
 await api.observe();assert.equal(scene.getFlag('cpr-horde-controller','memory')?.records?.length??0,0);
 a.document.x=300;a.document.y=100;assert.ok(api.visionState().visible.some(t=>t.id==='stealth'));
 scene.walls.splice(0);b.document.hidden=false;
});

test('planned movement does not finish at center of a diagonal wall',async()=>{
 a.document.x=100;a.document.y=100;b.document.hidden=true;
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=false;stealth.document.x=400;stealth.document.y=100;
 const wall={id:'diag-move',move:20,sight:20,door:0,c:[200,100,300,200]};scene.walls.push(wall);
 await game.settings.set('cpr-horde-controller','sharedVision',false);await api.setProfile('rush');
 const plan=api.plan(2,true);
 assert.ok(plan.length&&plan[0].path.length);
 assert.ok(plan[0].path.every(p=>!(p.x===200&&p.y===100)));
 scene.walls.splice(0);b.document.hidden=false;
});

test('switching session and debug views does not alter game state or invalidate a prepared plan',async()=>{
 await game.settings.set('cpr-horde-controller','sharedVision',false);await api.setProfile('rush');
 const before=JSON.stringify(scene.getFlag('cpr-horde-controller','memory'));
 const plan=api.plan(1,true);
 assert.ok(plan.length);
 await api.setPanelView('debug');
 assert.equal(game.settings.get('cpr-horde-controller','panelView'),'debug');
 await api.setPanelView('session');
 assert.equal(game.settings.get('cpr-horde-controller','panelView'),'session');
 assert.equal(game.settings.get('cpr-horde-controller','mode'),'rush');
 assert.equal(JSON.stringify(scene.getFlag('cpr-horde-controller','memory')),before);
 await api.apply();await api.undo();
});

test('unlocked ordinary closed door allows a game move without changing sight or door state, but locked or overlapping wall blocks it',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=false;stealth.document.x=300;stealth.document.y=100;
 a.document.x=100;a.document.y=100;a.document.sight.range=null;a.actor.system.stats={move:{value:2}};
 b.document.hidden=true;
 const point=token('beyond-door',200,100);Object.assign(point.document,{width:100,height:100,rotation:0});
 canvas.tiles={placeables:[point],controlled:[point]};canvas.tokens.controlled=[a];
 await api.markPatrolPoints('Przejście',1);await api.assignPatrol('Przejście');
 const door={id:'closed-unlocked',door:1,ds:0,sight:20,move:20,c:[200,100,200,200]};
 scene.walls.push(door);
 const oldRect=canvas.dimensions.sceneRect;canvas.dimensions.sceneRect={x:100,y:100,width:300,height:100};
 const oldCollision=a.checkCollision;
 a.checkCollision=(p,{origin,type})=>type==='move'&&origin.x<200&&p.x>=200&&scene.walls.some(w=>Number(w.move)>0&&w.ds!==1);
 await game.settings.set('cpr-horde-controller','doorPolicy','pass');
 await game.settings.set('cpr-horde-controller','patrolStrategy','ordered');
 await game.settings.set('cpr-horde-controller','sharedVision',true);
 await api.resetMemory();await api.setProfile('patrol');
 assert.equal(api.visionState().visible.length,0); // closed sight wall
 const initial=api.plan(2,true);assert.equal(initial[0].end.x,200);
 // Reaching the other side can reveal a player, but the door itself never opens.
 await assert.rejects(api.apply(),/Wykryto cel podczas patrolu/);
 assert.equal(a.document.x,200);assert.equal(door.ds,0);
 assert.ok(api.visionState().visible.some(t=>t.id==='stealth'));
 stealth.document.hidden=true;await api.undo();await api.resetMemory();
 door.ds=2;assert.equal(api.plan(2,true)[0].path.length,0);
 door.ds=0;door.door=2;assert.equal(api.plan(2,true)[0].path.length,0);
 door.door=1;scene.walls.push({id:'extra-wall',door:0,ds:0,move:20,sight:20,c:[200,100,200,200]});
 assert.equal(api.plan(2,true)[0].path.length,0);
 scene.walls.pop();door.move=0;assert.equal(api.plan(2,true)[0].end.x,200);
 assert.equal(door.ds,0);
 scene.walls.splice(0);canvas.dimensions.sceneRect=oldRect;a.checkCollision=oldCollision;b.document.hidden=false;
});

test('automatic map point creation snaps grid, creates hidden Tile and appends route numbers',async()=>{
 canvas.tiles={placeables:[],controlled:[]};let created=[];
 const original=scene.createEmbeddedDocuments;
 scene.createEmbeddedDocuments=async(kind,docs)=>{
   assert.equal(kind,'Tile');const out=[];
   for(const data of docs){
     const t=token('tile-'+(created.length+1),data.x,data.y);
     Object.assign(t.document,{...data, id:t.id});await t.document.setFlag('cpr-horde-controller','patrolPoint',data.flags['cpr-horde-controller'].patrolPoint);
     canvas.tiles.placeables.push(t);created.push(data);out.push(t.document);
   }
   return out;
 };
 const first=await api.createPatrolPointAt({x:225,y:325},'Laboratorium',5);
 const second=await api.createPatrolPointAt({x:425,y:525},'Laboratorium',1);
 assert.equal(first.x,200);assert.equal(first.y,300);assert.equal(first.width,100);assert.equal(first.hidden,true);
 assert.match(first.texture.src,/patrol-point.svg$/);
 assert.equal(first.getFlag('cpr-horde-controller','patrolPoint').order,1);
 assert.equal(second.getFlag('cpr-horde-controller','patrolPoint').order,2);
 assert.equal(second.getFlag('cpr-horde-controller','patrolPoint').weight,1);
 await assert.rejects(api.createPatrolPointAt({x:229,y:329},'Laboratorium',5),/już punkt/);
 await assert.rejects(api.createPatrolPointAt({x:-10,y:100},'Laboratorium',5),/wewnątrz sceny/);
 assert.equal(created.length,2);
 scene.createEmbeddedDocuments=original;
});

test('Tile Controls provides separate GM-only patrol editor',()=>{
 const controls=[{name:'token',tools:[]},{name:'tiles',layer:'tiles',tools:[]}];
 runHook('getSceneControlButtons',controls);
 assert.equal(controls[1].tools[0].name,'cpr-patrol-editor');
 assert.equal(controls[1].tools[0].onClick,api.openPatrolEditor);
 game.user.isGM=false;const other=[{name:'tiles',tools:[]}];runHook('getSceneControlButtons',other);
 assert.equal(other[0].tools.length,0);game.user.isGM=true;
});
test('calm automatic step assigns available horde, preserves manual route and leaves reserve NPC',async()=>{
 const ta=token('route-a',100,100),tb=token('route-b',400,100),tc=token('route-c',500,100);
 for(const t of [ta,tb,tc])Object.assign(t.document,{width:100,height:100,rotation:0});
 canvas.tiles={placeables:[ta,tb,tc],controlled:[ta]};await api.markPatrolPoints('A',1,5);
 canvas.tiles.controlled=[tb,tc];await api.markPatrolPoints('B',1,3);
 canvas.tokens.controlled=[a];await api.assignPatrol('A');
 await b.document.unsetFlag('cpr-horde-controller','patrolRoute');
 await b.document.unsetFlag('cpr-horde-controller','patrolExcluded');
 a.actor.system.stats={move:{value:2}};b.actor.system.stats={move:{value:2}};
 a.document.x=100;a.document.y=100;b.document.x=300;b.document.y=100;
 const reserve=token('reserve',800,800),slow=token('immobile',900,900),dead=token('dead',1000,1000);
 tokens.push(reserve,slow,dead);slow.actor.system.stats={move:{value:0}};dead.actor.system.derivedStats.hp.value=0;
 canvas.tokens.controlled=[reserve,slow,dead];await api.mark('horde');
 canvas.tokens.controlled=[reserve];await api.clearPatrol('npc');
 await api.resetMemory();await api.setProfile('auto');await game.settings.set('cpr-horde-controller','sharedVision',true);
 await game.settings.set('cpr-horde-controller','memoryEnabled',true);await game.settings.set('cpr-horde-controller','patrolAutoAssign',true);
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=true;
 game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 const plan=await api.stepAres(2,true);
 assert.ok(plan.every(p=>p.mode==='patrol'));
 assert.equal(a.document.getFlag('cpr-horde-controller','patrolRoute'),'A');
 assert.equal(b.document.getFlag('cpr-horde-controller','patrolRoute'),'B');
 for(const t of [reserve,slow,dead])assert.equal(t.document.getFlag('cpr-horde-controller','patrolRoute'),undefined);
 await api.includePatrol();await api.autoAssignPatrols();
 assert.equal(reserve.document.getFlag('cpr-horde-controller','patrolRoute'),'B');
});

test('during first visible contact Ares investigates without attack until explicit aggression flag',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=false;stealth.document.x=600;stealth.document.y=100;
 for(const t of tokens.filter(t=>t.document.getFlag('cpr-horde-controller','role')==='horde'))if(t!==a&&t!==b)t.document.hidden=true;
 a.document.x=200;a.document.y=100;a.document.sight.enabled=true;a.document.sight.range=null;b.document.x=100;b.document.y=900;
 game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 await game.settings.set('cpr-horde-controller','alarmTrigger','aggression');
 await game.settings.set('cpr-horde-controller','memoryEnabled',true);
 await game.settings.set('cpr-horde-controller','sharedVision',true);
 await game.settings.set('cpr-horde-controller','alarmResponse','rush');
 await api.resetMemory();await api.setProfile('auto');
 let plan=await api.stepAres(2,true);
 assert.ok(plan.some(p=>p.investigate)&&plan.every(p=>!p.adjacent));
 plan=await api.stepAres(2,true);
 assert.ok(plan.some(p=>p.investigate)&&plan.some(p=>p.mode==='guard'));
 assert.equal(new Set(plan.map(p=>p.id)).size,plan.length);
 assert.equal(scene.getFlag('cpr-horde-controller','memory').alerted,false);
 await api.reportAggression(true);
 assert.equal(scene.getFlag('cpr-horde-controller','memory').hostile,true);
 assert.ok(api.plan(2,true).every(p=>p.mode==='rush'));
 await api.reportAggression(false);
 assert.ok(api.plan(2,true).every(p=>p.investigate));
});

test('window allows sight but explicit movement wall requires a game path around it',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=false;stealth.document.x=200;stealth.document.y=100;
 for(const t of tokens.filter(t=>t.document.getFlag('cpr-horde-controller','role')==='horde'))if(t!==a)t.document.hidden=true;
 a.document.x=100;a.document.y=100;a.document.sight.range=null;a.actor.system.stats={move:{value:2}};
 game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 const windowWall={id:'window',move:20,sight:0,door:0,dir:0,c:[200,0,200,400]};
 scene.walls.push(windowWall);
 const oldRect=canvas.dimensions.sceneRect;canvas.dimensions.sceneRect={x:0,y:0,width:600,height:700};
 await game.settings.set('cpr-horde-controller','sharedVision',true);
 await game.settings.set('cpr-horde-controller','memoryEnabled',true);
 await game.settings.set('cpr-horde-controller','alarmTrigger','aggression');
 await api.resetMemory();await api.setProfile('auto');
 assert.ok(api.visionState().visible.some(t=>t.id==='stealth'));
 const out=await api.stepAres(2,true);
 assert.equal(out[0].arrived,false);assert.equal(out[0].path.length,2);assert.ok(out[0].end.y>100);
 await api.reportAggression(true);
 const attack=api.plan(2,true);
 assert.equal(attack[0].adjacent,false);assert.equal(attack[0].path.length,2);
 scene.walls.splice(0);canvas.dimensions.sceneRect=oldRect;
});


test('GM declares and checks a temporary distraction on the map without adding player memory',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=true;
 for(const t of tokens.filter(t=>t.document.getFlag('cpr-horde-controller','role')==='horde'))if(t!==a)t.document.hidden=true;
 a.document.x=100;a.document.y=100;a.document.sight.enabled=true;a.actor.system.stats={move:{value:2}};
 game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 scene.walls.splice(0);
 for(const t of tokens.filter(t=>t!==a)){t.document.x=1100;t.document.y=1100;}
 canvas.tiles={placeables:[],controlled:[]};
 await api.resetMemory();await api.setProfile('auto');
 await api.reportNoise({x:350,y:150},8);
 assert.equal(scene.getFlag('cpr-horde-controller','memory').records.length,0);
 const tasks=await api.stepAres(2,true);
 assert.equal(tasks.length,1);assert.ok(tasks[0].noise&&tasks[0].arrived);
 await api.apply();
 assert.equal(scene.getFlag('cpr-horde-controller','memory').noise,null);
 assert.equal(scene.getFlag('cpr-horde-controller','memory').hostile,false);
 await api.reportNoise({x:550,y:150},8);await api.clearNoise();
 assert.equal(scene.getFlag('cpr-horde-controller','memory').noise,null);
});


test('standalone distraction assigns one investigator while the others continue routine patrols',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=true;
 for(const t of tokens.filter(t=>t!==a&&t!==b)){t.document.x=1100;t.document.y=1100;t.document.hidden=true;}
 a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=600;b.document.hidden=false;
 const c=token('noise-patrol-c',800,900);tokens.push(c);
 for(const t of [a,b,c]){t.actor.system.stats={move:{value:2}};t.document.sight.enabled=true;t.document.sight.range=null;}
 canvas.tokens.controlled=[c];await api.mark('horde');
 const tileB=token('noise-route-b',400,600),tileC=token('noise-route-c',900,600);
 for(const t of [tileB,tileC])Object.assign(t.document,{width:100,height:100,rotation:0});
 canvas.tiles={placeables:[tileB,tileC],controlled:[tileB]};await api.markPatrolPoints('NoiseB',1,5);
 canvas.tiles.controlled=[tileC];await api.markPatrolPoints('NoiseC',1,3);
 canvas.tokens.controlled=[b];await api.assignPatrol('NoiseB');
 canvas.tokens.controlled=[c];await api.assignPatrol('NoiseC');
 await api.resetMemory();await api.setProfile('auto');await game.settings.set('cpr-horde-controller','patrolStrategy','ordered');
 game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();scene.walls.splice(0);
 await api.reportNoise({x:650,y:150},8);
 const tasks=await api.stepAres(2,true);
 assert.equal(tasks.filter(t=>t.noise).length,1);assert.equal(tasks.find(t=>t.noise).id,'a');
 assert.equal(tasks.filter(t=>t.mode==='patrol').length,2);
 assert.ok(tasks.every(t=>t.path.length>0&&t.path.length<=t.budget));
 await api.apply();
 assert.equal(scene.getFlag('cpr-horde-controller','memory').noise.responder,'a');
 assert.equal(b.document.getFlag('cpr-horde-controller','patrolRoute'),'NoiseB');
 const second=await api.stepAres(2,true);
 assert.equal(second.find(t=>t.noise).id,'a');
});


test('new distraction cannot take the only patrol responsible for a weight-five game point',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=true;
 for(const t of tokens.filter(t=>t!==a&&t!==b)){t.document.x=1100;t.document.y=1100;t.document.hidden=true;}
 a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=600;b.document.hidden=false;
 a.actor.system.stats={move:{value:8}};b.actor.system.stats={move:{value:3}};
 a.document.sight.enabled=true;a.document.sight.range=null;b.document.sight.enabled=true;b.document.sight.range=null;
 const key=token('important-tile',100,100);Object.assign(key.document,{width:100,height:100,rotation:0});
 const ordinary=token('normal-tile',100,900);Object.assign(ordinary.document,{width:100,height:100,rotation:0});
 canvas.tiles={placeables:[key,ordinary],controlled:[key]};await api.markPatrolPoints('Key',1,5);
 canvas.tiles.controlled=[ordinary];await api.markPatrolPoints('Ordinary',1,1);
 canvas.tokens.controlled=[a];await api.assignPatrol('Key');
 canvas.tokens.controlled=[b];await api.assignPatrol('Ordinary');
 await api.resetMemory();await api.setProfile('auto');game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 scene.walls.splice(0);await api.reportNoise({x:350,y:150},8);
 const tasks=await api.stepAres(2,true);
 assert.equal(tasks.find(p=>p.noise)?.id,'b');
 assert.ok(tasks.some(p=>p.id==='a'&&p.mode==='patrol'));
});


test('GM can force an alert stage and restore AUTO without advancing memory or moving any token',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');
 for(const t of tokens.filter(t=>t!==a&&t!==b&&t!==stealth)){t.document.x=1100;t.document.y=1100;t.document.hidden=true;}
 a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=600;stealth.document.x=600;stealth.document.y=100;stealth.document.hidden=false;
 game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 a.document.sight.enabled=true;a.document.sight.range=null;await api.resetMemory();await api.setProfile('auto');
 await api.reportAggression(true);await game.settings.set('cpr-horde-controller','alarmResponse','rush');
 const saved=JSON.stringify(scene.getFlag('cpr-horde-controller','memory'));
 const start={x:a.document.x,y:a.document.y};
 api.plan(2,true);
 await api.setAlertOverride(2);
 assert.equal(scene.getFlag('cpr-horde-controller','alertOverride'),2);
 await assert.rejects(api.apply(),/Najpierw oblicz plan/);
 assert.equal(JSON.stringify(scene.getFlag('cpr-horde-controller','memory')),saved);
 assert.deepEqual({x:a.document.x,y:a.document.y},start);
 assert.ok(api.plan(2,true).every(p=>p.investigate&&!p.adjacent));
 await api.setAlertOverride(null);
 assert.equal(scene.getFlag('cpr-horde-controller','alertOverride'),undefined);
 assert.ok(api.plan(2,true).every(p=>p.mode==='rush'));
 assert.equal(JSON.stringify(scene.getFlag('cpr-horde-controller','memory')),saved);
});

test('forced calm allows game patrol despite a visible contact, forced search guards marked points without contacts',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');
 await api.setAlertOverride(1);
 const calm=api.plan(2,true);
 assert.ok(calm.length&&calm.every(p=>p.mode==='patrol'));
 await api.apply();
 stealth.document.hidden=true;
 await api.resetMemory();await api.setAlertOverride(3);
 const orange=api.plan(2,true);
 assert.ok(orange.some(p=>p.mode==='guard'));
 assert.ok(orange.some(p=>p.mode==='patrol'));
 assert.ok(orange.every(p=>!p.adjacent));
 await api.setAlertOverride(null);
});


test('two automatically discovered game scenes share alarm only, leaving local observations private to their scene',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');
 const flags=new Map(),other={...scene,id:'scene2',name:'Drugie piętro',tokens:[a.document],getFlag:(_ns,k)=>flags.get(k),setFlag:async(_ns,k,v)=>flags.set(k,v),unsetFlag:async(_ns,k)=>flags.delete(k)};
 scene.name='Pierwsze piętro';scene.tokens=[a.document,b.document];game.scenes=[scene,other];
 canvas.scene=scene;stealth.document.hidden=false;stealth.document.x=600;stealth.document.y=100;
 game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 await api.setAlertGroup('');await api.setAlertOverride(null);await api.resetMemory();await api.reportAggression(true);
 assert.equal(game.settings.get('cpr-horde-controller','alertNetworks').auto,4);
 assert.ok(scene.getFlag('cpr-horde-controller','memory').records.some(r=>r.id==='stealth'));
 canvas.scene=other;stealth.document.hidden=true;
 await api.observe();
 assert.deepEqual(other.getFlag('cpr-horde-controller','memory')?.records??[],[]);
 assert.equal(other.getFlag('cpr-horde-controller','memory')?.hostile??false,false);
 const plans=api.plan(2,true);
 assert.ok(plans.length&&plans.every(p=>['guard','patrol'].includes(p.mode)&&!p.adjacent));
 await api.resetAlertNetwork();
 assert.equal(game.settings.get('cpr-horde-controller','alertNetworks').auto,1);
 assert.equal(scene.getFlag('cpr-horde-controller','memory').hostile,true);
 await api.setAlertGroup('Oddzielna lokacja');
 assert.equal(other.getFlag('cpr-horde-controller','alertNetwork'),'Oddzielna lokacja');
 await api.setAlertGroup(false);assert.equal(other.getFlag('cpr-horde-controller','alertNetwork'),false);
 canvas.scene=scene;game.scenes=undefined;
});


test('GM development domains restrict automatic behavior while retaining manual profiles and narrative memory',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=false;stealth.document.x=600;stealth.document.y=100;
 for(const t of tokens.filter(t=>t!==a&&t!==stealth)){t.document.x=1100;t.document.y=1100;if(t.document.getFlag('cpr-horde-controller','role')==='horde')t.document.hidden=true;}
 a.document.x=100;a.document.y=100;a.document.sight.enabled=true;a.document.sight.range=null;game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 await api.setAlertGroup(false);await api.resetMemory();await api.setAlertOverride(null);await api.reportAggression(true);
 await game.settings.set('cpr-horde-controller','alarmResponse','cover');
 const saved=JSON.stringify(scene.getFlag('cpr-horde-controller','memory'));
 await api.setDevelopmentStat('adaptation',0);assert.ok(api.plan(2,true).length&&api.plan(2,true).every(p=>p.mode==='rush'));
 assert.equal(JSON.stringify(scene.getFlag('cpr-horde-controller','memory')),saved);
 await api.setProfile('cover');assert.ok(api.plan(2,true).every(p=>p.mode==='cover'));
 await api.setProfile('auto');await api.setDevelopmentStat('adaptation',1);assert.ok(api.plan(2,true).every(p=>p.mode==='cover'));
 stealth.document.hidden=true;await api.observe();
 assert.ok(api.plan(2,true).length&&api.plan(2,true).every(p=>p.mode==='patrol'));
 await api.setDevelopmentStat('adaptation',2);assert.ok(api.plan(2,true).some(p=>p.mode==='search'));
 await api.setDevelopmentStat('adaptation',3);
});


test('separate development tab and independent domains preserve memory and only change available game behavior',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=false;stealth.document.x=600;stealth.document.y=100;
 await api.setProfile('auto');await api.resetMemory();await api.reportAggression(true);await game.settings.set('cpr-horde-controller','alarmResponse','cover');
 const saved=JSON.stringify(scene.getFlag('cpr-horde-controller','memory'));
 await api.setPanelView('development');assert.equal(game.settings.get('cpr-horde-controller','panelView'),'development');
 await api.setDevelopmentStat('strategy',0);await api.setDevelopmentStat('adaptation',0);assert.equal(game.settings.get('cpr-horde-controller','developmentStats').technology,5);
 assert.ok(api.plan(2,true).length&&api.plan(2,true).every(p=>p.mode==='rush'));
 await api.setDevelopmentStat('adaptation',1);
 assert.ok(api.plan(2,true).every(p=>p.mode==='cover'));
 await api.setDevelopmentStat('behaviorism',10);
 assert.ok(api.plan(2,true).every(p=>p.mode==='cover'));
 assert.equal(JSON.stringify(scene.getFlag('cpr-horde-controller','memory')),saved);
 assert.equal(game.settings.get('cpr-horde-controller','developmentStats').behaviorism,10);
});


test('Strategy zero allows a routine patrol and one basic fictional event check',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=true;
 for(const t of tokens.filter(t=>t!==a&&t!==b)){t.document.x=1100;t.document.y=1100;t.document.hidden=true;}
 a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=600;b.document.hidden=false;
 for(const t of [a,b]){t.actor.system.stats={move:{value:2}};t.document.sight.enabled=true;t.document.sight.range=null;}
 await api.setDevelopmentStat('strategy',0);await api.setDevelopmentStat('adaptation',0);
 await api.resetMemory();await api.setProfile('auto');game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 const waypoint=token('basic-patrol',400,600);Object.assign(waypoint.document,{width:100,height:100,rotation:0});
 canvas.tiles={placeables:[waypoint],controlled:[waypoint]};await api.markPatrolPoints('Baseline',1,5);
 canvas.tokens.controlled=[b];await api.assignPatrol('Baseline');await game.settings.set('cpr-horde-controller','patrolStrategy','adaptive');
 const calm=await api.stepAres(2,true);assert.ok(calm.some(p=>p.id==='b'&&p.mode==='patrol'&&!p.adaptive));
 await api.reportNoise({x:350,y:150},8);
 const tasks=await api.stepAres(2,true);
 assert.ok(tasks.some(p=>p.noise));assert.ok(tasks.some(p=>p.mode==='patrol'));
});

test('GM journals a session without changing domain levels or scene memory',async()=>{
  const stats=JSON.stringify(game.settings.get('cpr-horde-controller','developmentStats'));
  const memory=JSON.stringify(scene.getFlag('cpr-horde-controller','memory'));
  await api.addExperience('Sesja 3','adaptation','Obserwacja fabularna.');
  const entry=game.settings.get('cpr-horde-controller','developmentJournal').entries[0];
  assert.equal(entry.session,'Sesja 3');assert.equal(entry.domain,'adaptation');assert.equal(JSON.stringify(entry.stats),stats);
  assert.equal(JSON.stringify(game.settings.get('cpr-horde-controller','developmentStats')),stats);
  assert.equal(JSON.stringify(scene.getFlag('cpr-horde-controller','memory')),memory);
  await assert.rejects(api.addExperience('','adaptation','note'));await assert.rejects(api.addExperience('Sesja 3','invalid','note'));
  game.user.isGM=false;try{await assert.rejects(api.addExperience('Sesja 3','adaptation','note'),/Tylko MG/);}finally{game.user.isGM=true;}
  assert.equal(game.settings.get('cpr-horde-controller','developmentJournal').entries.length,1);
});

test('manual stage one permits one RPG noise investigator at initial development levels',async()=>{
  await api.resetMemory();await api.setAlertOverride(1);
  await api.setDevelopmentStat('strategy',0);await api.setDevelopmentStat('adaptation',0);
  await api.reportNoise({x:350,y:150},25);
  const out=await api.stepAres(2,true);
  assert.equal(out.filter(p=>p.noise).length,1);assert.ok(out.some(p=>p.mode==='patrol'));
  assert.equal(scene.getFlag('cpr-horde-controller','alertOverride'),1);
  assert.equal(scene.getFlag('cpr-horde-controller','memory').hostile,false);
  await api.clearNoise();await api.setAlertOverride(null);
});

test('GM session clear last positions preserves unrelated RPG settings and current signal',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');
 stealth.document.hidden=false;stealth.document.x=400;stealth.document.y=100;
 await api.resetMemory();await api.setAlertOverride(3);await api.reportAggression(true);
 await api.setAlertOverride(3);await api.observe();
 stealth.document.hidden=true;stealth.document.x=1100;stealth.document.y=1100;
 await api.reportNoise({x:350,y:150},8);
 const before=scene.getFlag('cpr-horde-controller','memory');
 assert.ok(before.records.some(r=>r.id==='stealth'));
 const stats=JSON.stringify(game.settings.get('cpr-horde-controller','developmentStats'));
 const net=JSON.stringify(game.settings.get('cpr-horde-controller','alertNetworks'));
 await api.clearLastPositions();
 const after=scene.getFlag('cpr-horde-controller','memory');
 assert.ok(!after.records.some(r=>r.id==='stealth'));assert.ok(!after.recent.some(r=>r.id==='stealth'));
 assert.equal(after.hostile,before.hostile);assert.deepEqual(after.noise,before.noise);assert.equal(after.tick,before.tick);
 assert.equal(scene.getFlag('cpr-horde-controller','alertOverride'),3);
 assert.equal(JSON.stringify(game.settings.get('cpr-horde-controller','developmentStats')),stats);
 assert.equal(JSON.stringify(game.settings.get('cpr-horde-controller','alertNetworks')),net);
});

test('full initial RPG session: patrol, one fictional event, actual contact, lost contact, return to patrol',async()=>{
 const stealth=tokens.find(t=>t.id==='stealth');
 for(const t of tokens.filter(t=>t!==a&&t!==b)){t.document.x=1100;t.document.y=1100;t.document.hidden=true;}
 a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=600;b.document.hidden=false;
 for(const t of [a,b]){t.actor.system.stats={move:{value:2}};t.document.sight.enabled=true;t.document.sight.range=null;}
 scene.walls.splice(0);canvas.tiles={placeables:[],controlled:[]};canvas.regions={placeables:[],controlled:[]};
 game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 await game.settings.set('cpr-horde-controller','alarmTrigger','aggression');
 await game.settings.set('cpr-horde-controller','patrolStrategy','ordered');
 await game.settings.set('cpr-horde-controller','pointTolerance',0);
 await api.setAlertGroup(false);await api.resetMemory();await api.setAlertOverride(null);await api.setProfile('auto');
 await api.setDevelopmentStat('strategy',0);await api.setDevelopmentStat('adaptation',0);
 const left=token('scenario-left',500,100),right=token('scenario-right',500,600);
 for(const t of [left,right])Object.assign(t.document,{width:100,height:100,rotation:0});
 canvas.tiles.placeables=[left,right];canvas.tiles.controlled=[left];await api.markPatrolPoints('Scenario A',1,3);
 canvas.tiles.controlled=[right];await api.markPatrolPoints('Scenario B',1,3);
 canvas.tokens.controlled=[a];await api.assignPatrol('Scenario A');
 canvas.tokens.controlled=[b];await api.assignPatrol('Scenario B');
 const normal=await api.stepAres(2,true);assert.ok(normal.length===2&&normal.every(p=>p.mode==='patrol'&&p.path.length>0));
 await api.apply();
 await api.reportNoise({x:350,y:350},8);
 const event=await api.stepAres(2,true);assert.equal(event.filter(p=>p.noise).length,1);assert.equal(event.filter(p=>p.mode==='patrol').length,1);
 await api.apply();await api.clearNoise();
 stealth.document.hidden=false;stealth.document.x=700;stealth.document.y=100;
 const contact=await api.stepAres(2,true);assert.ok(contact.some(p=>p.investigate));assert.ok(contact.every(p=>!p.adjacent));assert.equal(scene.getFlag('cpr-horde-controller','memory').hostile,false);
 stealth.document.hidden=true;stealth.document.x=1100;stealth.document.y=1100;
 const lost=await api.stepAres(2,true);assert.ok(lost.length&&lost.every(p=>p.mode==='patrol'));
 assert.equal(scene.getFlag('cpr-horde-controller','memory').records.find(r=>r.id==='stealth').x,700);
 await api.apply();
 await api.clearLastPositions();assert.ok(!scene.getFlag('cpr-horde-controller','memory').records.some(r=>r.id==='stealth'));
 const calm=await api.stepAres(2,true);assert.ok(calm.length&&calm.every(p=>p.mode==='patrol'));
});

test('decision report is read-only and omits hidden coordinates, actor names and raw IDs',async()=>{
 const saved=JSON.stringify(scene.getFlag('cpr-horde-controller','memory'));
 const stats=JSON.stringify(game.settings.get('cpr-horde-controller','developmentStats'));
 const coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 const report=api.decisionReport();
 assert.equal(report.profile,'auto');assert.equal(report.decision.mode,'patrol');assert.equal(report.planState,'draft');
 assert.ok(report.members.every(m=>/^NPC \d+$/.test(m.npc)));
 assert.equal(report.vision.visible,0);assert.equal(report.memory.hostile,false);
 assert.equal(JSON.stringify(scene.getFlag('cpr-horde-controller','memory')),saved);
 assert.equal(JSON.stringify(game.settings.get('cpr-horde-controller','developmentStats')),stats);
 assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 const json=JSON.stringify(report);assert.doesNotMatch(json,/"x":|"y":|"actor":|"id":|"name":"stealth"/);
 game.user.isGM=false;try{assert.throws(()=>api.decisionReport(),/Tylko MG/);}finally{game.user.isGM=true;}
});

test('fictional relationship recommendation never changes hostility until explicit approval',async()=>{
 const ns='cpr-horde-controller';
 await api.resetMemory();await api.setAlertOverride(null);
 const previous=JSON.stringify(scene.getFlag(ns,'memory'));
 await api.recordRelation('aggression','First observed event');
 await api.recordRelation('aggression','Second observed event');
 const opinion=api.relationAssessment();
 assert.equal(opinion.action,'hostile');
 assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),previous);
 await api.resolveRelation(false,opinion.key);
 assert.equal(api.relationAssessment().dismissed,true);
 assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),previous);
 await assert.rejects(api.resolveRelation(true,opinion.key),/zmieniła/);
 await api.recordRelation('aggression','Another observation');
 const next=api.relationAssessment();assert.equal(next.dismissed,false);
 const coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 await api.resolveRelation(true,next.key);
 assert.equal(scene.getFlag(ns,'memory').hostile,true);
 assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 await api.recordRelation('aid');await api.recordRelation('aid');await api.recordRelation('aid');
 const peace=api.relationAssessment();assert.equal(peace.action,'peaceful');
 await api.resolveRelation(true,peace.key);assert.equal(scene.getFlag(ns,'memory').hostile,false);
 const journal=JSON.stringify(game.settings.get(ns,'relationJournal'));
 await api.clearLastPositions();assert.equal(JSON.stringify(game.settings.get(ns,'relationJournal')),journal);
 game.user.isGM=false;try{await assert.rejects(api.recordRelation('aid'),/Tylko MG/);}finally{game.user.isGM=true;}
});

test('GM records a fictional completed-plan outcome once without modifying game state',async()=>{
 const ns='cpr-horde-controller';
 await game.settings.set(ns,'outcomeJournal',{entries:[]}); // odrębna, pusta kampania testowa
 runHook('canvasReady');
 await api.resetMemory();await api.setAlertOverride(null);await api.setProfile('auto');
 await assert.rejects(api.recordOutcome('last','success'),/Brak ostatniego/);
 const planned=await api.stepAres(2,true);assert.ok(planned.length);
 await assert.rejects(api.recordOutcome('last','success'),/Brak ostatniego/);
 await api.apply();
 const saved=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 const stats=JSON.stringify(game.settings.get(ns,'developmentStats'));
 assert.equal(game.settings.get(ns,'outcomeJournal').activeTask.steps,1);
 assert.equal(game.settings.get(ns,'outcomeJournal').pending?.length??0,0);
 await api.finishTask();
 const result=await api.recordOutcome('last','partial','Outcome reviewed by GM');
 assert.equal(result.source.execution,'task');assert.equal(result.source.steps,1);
 assert.equal(result.kind,'patrol');assert.equal(result.source.auto,true);assert.equal(result.stats.strategy,0);
 assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),saved);assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 assert.equal(JSON.stringify(game.settings.get(ns,'developmentStats')),stats);
 await assert.rejects(api.recordOutcome('last','success'),/Brak ostatniego/);
 const manual=await api.recordOutcome('dialogue','success','Narrative contact');assert.equal(manual.source,null);
 // Dwie tury w otwartym zadaniu nie tworzą dwóch wyników.
 await api.stepAres(2,true);await api.apply();
 runHook('canvasReady');
 assert.equal(game.settings.get(ns,'outcomeJournal').activeTask.steps,1);
 await api.stepAres(2,true);await api.apply();
 assert.equal(game.settings.get(ns,'outcomeJournal').activeTask.steps,2);
 assert.equal(game.settings.get(ns,'outcomeJournal').pending.length,0);
 const first=await api.finishTask();
 assert.equal(first.steps,2);
 await api.stepAres(2,true);await api.apply();
 const second=await api.finishTask();
 assert.notEqual(first.key,second.key);assert.equal(game.settings.get(ns,'outcomeJournal').pending.length,2);
 runHook('canvasReady');
 assert.equal(game.settings.get(ns,'outcomeJournal').pending.length,2);
 const older=await api.recordOutcome('pending:'+first.key,'partial');
 assert.equal(older.source.execution,'task');assert.equal(older.source.steps,2);
 await assert.rejects(api.recordOutcome('pending:'+first.key,'success'),/Nie znaleziono/);
 await api.skipOutcome('pending:'+second.key);
 assert.equal(game.settings.get(ns,'outcomeJournal').pending.length,0);
 const history=JSON.stringify(game.settings.get(ns,'outcomeJournal'));
 await api.clearLastPositions();assert.equal(JSON.stringify(game.settings.get(ns,'outcomeJournal')),history);
 game.user.isGM=false;try{await assert.rejects(api.recordOutcome('other','failure','Test'),/Tylko MG/);}finally{game.user.isGM=true;}
});

test('knowledge view is read-only, distinguishes unknown vision, and excludes hidden token info',async()=>{
 const ns='cpr-horde-controller';
 const stealth=tokens.find(t=>t.id==='stealth');stealth.document.hidden=true;
 await game.settings.set(ns,'expectedTargets',6);
 await api.setProfile('auto');
 const saved=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 const knowledge=api.aresKnowledge();
 assert.equal(knowledge.inference.expected,6);
 assert.equal(knowledge.observation.contacts.length,0);
 assert.doesNotMatch(JSON.stringify(knowledge),/"x":|"y":|"id":|"name":"stealth"/);
 assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),saved);assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 await game.settings.set(ns,'sharedVision',false);await api.setProfile('rush');
 const manual=api.aresKnowledge();assert.equal(manual.observation.contacts,null);assert.equal(manual.inference.unconfirmed,null);
 assert.equal(manual.decision.source,'manual');
 await game.settings.set(ns,'sharedVision',true);
 await api.setPanelView('analysis');assert.equal(game.settings.get(ns,'panelView'),'analysis');
 game.user.isGM=false;try{assert.throws(()=>api.aresKnowledge(),/Tylko MG/);}finally{game.user.isGM=true;}
});

test('GM-confirmed pattern observations never change fictional movement, development or hostility',async()=>{
 const ns='cpr-horde-controller';
 const before=JSON.stringify(scene.getFlag(ns,'memory')),stats=JSON.stringify(game.settings.get(ns,'developmentStats'));
 const relations=JSON.stringify(game.settings.get(ns,'relationJournal')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 await api.recordPattern('dialogue','character','Fictional A','S3-01','Narrative observation');
 await api.recordPattern('aggression','group','','S3-02','GM-confirmed fictional event');
 await assert.rejects(api.recordPattern('dialogue','character','Fictional A','S3-01'),/już zapisane/);
 assert.equal(api.aresKnowledge().patterns.length,2);
 assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),before);
 assert.equal(JSON.stringify(game.settings.get(ns,'developmentStats')),stats);
 assert.equal(JSON.stringify(game.settings.get(ns,'relationJournal')),relations);
 assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 game.user.isGM=false;try{await assert.rejects(api.recordPattern('dialogue','group','','S3-03'),/Tylko MG/);}finally{game.user.isGM=true;}
});

test('GM narrative hypothesis review is persistent and never alters game or campaign relationship state',async()=>{
 const ns='cpr-horde-controller';
 for(const incident of ['S6-01','S6-02','S6-03'])await api.recordPattern('aid','character','Fictional D',incident);
 const h=api.aresKnowledge().hypotheses.find(x=>x.subject==='Fictional D');
 assert.ok(h);
 const keys=['developmentStats','relationJournal','outcomeJournal','patternJournal'];
 const settings=keys.map(k=>JSON.stringify(game.settings.get(ns,k)));
 const memory=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 game.user.isGM=false;try{await assert.rejects(api.resolveHypothesis(h.id,'accepted'),/Tylko MG/);}finally{game.user.isGM=true;}
 await api.resolveHypothesis(h.id,'accepted');
 assert.equal(api.aresKnowledge().hypotheses.find(x=>x.id===h.id).review,'accepted');
 assert.deepEqual(keys.map(k=>JSON.stringify(game.settings.get(ns,k))),settings);
 assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),memory);
 assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
});

test('opt-in automatic RPG proposals accept only reviewed observations and never change other game data',async()=>{
 const ns='cpr-horde-controller';
 const stealth=tokens.find(t=>t.id==='stealth');
 for(const t of tokens.filter(t=>t!==a&&t!==b))t.document.hidden=true;
 a.document.x=100;a.document.y=100;b.document.x=100;b.document.y=600;
 for(const t of [a,b]){t.document.hidden=false;t.document.sight.enabled=true;t.document.sight.range=null;}
 scene.walls.splice(0);game.users=[{isGM:false,character:{id:'stealth'}}];game.user.targets.clear();
 stealth.document.hidden=false;stealth.document.x=800;stealth.document.y=100;
 CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:x=>x<500});
 await game.settings.set(ns,'memoryEnabled',true);await game.settings.set(ns,'sharedVision',true);
 await api.resetMemory();await api.setProfile('auto');
 const original=game.settings.get(ns,'patternJournal');const before=original.entries.length;
 await api.setAutoProposals(true);
 assert.equal((game.settings.get(ns,'patternJournal').proposals??[]).length,0);
 stealth.document.x=300;await api.observe();
 assert.deepEqual(game.settings.get(ns,'patternJournal').proposals.map(p=>p.kind),['contactSeen']);
 await api.observe();
 assert.equal(game.settings.get(ns,'patternJournal').proposals.length,1);
 stealth.document.x=800;await api.observe();
 const journal=game.settings.get(ns,'patternJournal');assert.equal(journal.entries.length,before);
 assert.deepEqual(journal.proposals.map(p=>p.kind),['contactSeen','contactLost']);
 const mem=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 const keys=['developmentStats','relationJournal','outcomeJournal','patternInterpretations'];
 const values=keys.map(k=>JSON.stringify(game.settings.get(ns,k)));
 game.user.isGM=false;try{await assert.rejects(api.resolveObservationProposal(journal.proposals[0].id,'accepted'),/Tylko MG/);}finally{game.user.isGM=true;}
 await api.resolveObservationProposal(journal.proposals[0].id,'accepted');
 await api.resolveObservationProposal(journal.proposals[1].id,'rejected');
 assert.equal(game.settings.get(ns,'patternJournal').entries.length,before+1);
 assert.equal(game.settings.get(ns,'patternJournal').proposals.length,0);
 assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),mem);
 assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 assert.deepEqual(keys.map(k=>JSON.stringify(game.settings.get(ns,k))),values);
 await api.setAutoProposals(false);
 stealth.document.x=300;await api.observe();
 assert.equal(game.settings.get(ns,'patternJournal').proposals.length,0);
});

test('generated RPG Region list appears automatically in read-only analysis and does not change NPC flags or state',async()=>{
 const ns='cpr-horde-controller';
 const original=scene.regions;
 const doc={id:'generated-test',name:'Auto R1',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined};
 const unrelated={id:'unrelated',name:'Unrelated Region',getFlag:()=>undefined};
 scene.regions={contents:[doc,unrelated]};
 const before=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 try{
  const s=api.aresKnowledge();assert.equal(s.regions.length,1);assert.equal(s.regions[0].name,'Auto R1');
  assert.equal(s.regions[0].source,'generated');assert.notEqual(s.regions[0].status,'checked');
  assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),before);
  assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
  assert.equal(doc.getFlag(ns,'retreatZone'),undefined);
 }finally{scene.regions=original;}
});

test('GM can record an explicitly checked RPG region with a closed task without changing the map',async()=>{
 const ns='cpr-horde-controller';
 const {emptyOutcomes,planOutcomeContext,addTaskStep,finishOutcomeTask,pendingOutcomes}=await import('../scripts/outcomes.mjs');
 const original=scene.regions,old=game.settings.get(ns,'outcomeJournal');
 const doc={id:'review-region',name:'Review Room',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined};
 const secondDoc={...doc,id:'review-region-two',name:'Second Room'};
 scene.regions={contents:[doc,secondDoc]};
 const queue=finishOutcomeTask(addTaskStep(emptyOutcomes(),planOutcomeContext({mode:'search',output:[{}],stats:{},scene:{id:scene.id,name:'Test Scene'}}),'completed').journal);
 await game.settings.set(ns,'outcomeJournal',queue);
 const kind='pending:'+pendingOutcomes(queue)[0].key;
 const before=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 try{
  await assert.rejects(api.recordOutcome(kind,'success','','wrong-scene:review-region'),/Region nie jest/);
  game.user.isGM=false;try{await assert.rejects(api.recordOutcome(kind,'success','',scene.id+':review-region'),/Tylko MG/);}finally{game.user.isGM=true;}
  const entry=await api.recordOutcome(kind,'success','',[scene.id+':review-region',scene.id+':review-region-two']);
  assert.equal(entry.regionChecks.length,2);
  const snapshot=api.aresKnowledge();
  assert.equal(snapshot.regions[1].historicalChecks,1);
  assert.equal(snapshot.sceneExperiences[0].name,'Test Scene');
  assert.equal(snapshot.sceneExperiences[0].total,1);
  assert.equal(snapshot.regions[0].historicalChecks,1);
  assert.notEqual(snapshot.regions[0].status,'checked');
  assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),before);
  assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
  assert.equal(scene.regions.contents[0],doc);
 }finally{scene.regions=original;await game.settings.set(ns,'outcomeJournal',old);}
});

test('test journal isolates task reviews and approved descriptive lessons from campaign journal',async()=>{
 const ns='cpr-horde-controller';
 const {emptyOutcomes,planOutcomeContext,addTaskStep}=await import('../scripts/outcomes.mjs');
 const oldCampaign=game.settings.get(ns,'outcomeJournal'),oldTest=game.settings.get(ns,'testOutcomeJournal');
 const before=JSON.stringify(oldCampaign);
 try{
  await game.settings.set(ns,'testOutcomeJournal',emptyOutcomes());
  await api.setOutcomeTestMode(true);
  for(const result of ['success','success','partial']){
    const j=game.settings.get(ns,'testOutcomeJournal');
    const ctx=planOutcomeContext({mode:'patrol',output:[{}],stats:{},scene:{id:scene.id,name:'Test only'}});
    await game.settings.set(ns,'testOutcomeJournal',addTaskStep(j,ctx,'completed').journal);
    const task=await api.finishTask();
    const entry=await api.recordOutcome('pending:'+task.key,result,'','',result==='partial'?'map':'');
    assert.equal(entry.reason,result==='partial'?'map':undefined);
  }
  let view=api.aresKnowledge();
  assert.equal(view.outcomeTest,true);assert.equal(view.lessons.length,1);
  assert.equal(view.lessons[0].report.success,2);
  assert.deepEqual(view.lessons[0].reasonReview.counts,[{reason:'map',result:'partial',count:1}]);
  const p=view.lessons[0];
  game.user.isGM=false;
  try{await assert.rejects(api.resolveOutcomeLesson(p.id,'accepted'),/Tylko MG/);}finally{game.user.isGM=true;}
  await api.resolveOutcomeLesson(p.id,'accepted');
  assert.equal(JSON.stringify(game.settings.get(ns,'outcomeJournal')),before);
  await api.setOutcomeTestMode(false);
  assert.equal(api.aresKnowledge().outcomeTest,false);
  await api.setOutcomeTestMode(true);
  view=api.aresKnowledge();assert.equal(view.lessons[0].status,'accepted');assert.equal(view.lessonHistory.length,1);
 }finally{await api.setOutcomeTestMode(false);await game.settings.set(ns,'testOutcomeJournal',oldTest);await game.settings.set(ns,'outcomeJournal',oldCampaign);}
});

test('GM-only initial RPG knowledge persists separately without gameplay or outcome changes',async()=>{
 const ns='cpr-horde-controller';
 const old=game.settings.get(ns,'initialKnowledge');
 const keys=['developmentStats','outcomeJournal','testOutcomeJournal','relationJournal','patternJournal','developmentJournal'];
 const values=keys.map(k=>JSON.stringify(game.settings.get(ns,k)));
 const memory=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 try{
  game.user.isGM=false;try{await assert.rejects(api.setInitialKnowledge('not authorized'),/Tylko MG/);}finally{game.user.isGM=true;}
  assert.equal(await api.setInitialKnowledge(' Fictional RPG reference ',old),'Fictional RPG reference');
  assert.equal(api.aresKnowledge().initialKnowledge,'Fictional RPG reference');
  await assert.rejects(api.setInitialKnowledge('stale','old draft'),/zmieniona/);
  await api.setOutcomeTestMode(true);assert.equal(api.aresKnowledge().initialKnowledge,'Fictional RPG reference');
  await api.setOutcomeTestMode(false);
  assert.deepEqual(keys.map(k=>JSON.stringify(game.settings.get(ns,k))),values);
  assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),memory);
  assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 }finally{await api.setOutcomeTestMode(false);await game.settings.set(ns,'initialKnowledge',old);}
});

test('GM-only signal review remains in its fictional test journal and cannot change gameplay',async()=>{
 const ns='cpr-horde-controller';
 const {emptyOutcomes,planOutcomeContext,addTaskStep}=await import('../scripts/outcomes.mjs');
 const oldCampaign=game.settings.get(ns,'outcomeJournal'),oldTest=game.settings.get(ns,'testOutcomeJournal');
 const memory=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 try{
  await api.setOutcomeTestMode(true);
  const ctx=planOutcomeContext({mode:'noise',output:[{}],scene:{id:scene.id,name:'Test only'},stats:{}});
  await game.settings.set(ns,'testOutcomeJournal',addTaskStep(emptyOutcomes(),ctx,'completed').journal);
  const task=await api.finishTask();
  game.user.isGM=false;try{await assert.rejects(api.recordOutcome('pending:'+task.key,'success','','','','falseAlarm'),/Tylko MG/);}finally{game.user.isGM=true;}
  const entry=await api.recordOutcome('pending:'+task.key,'success','','','','falseAlarm');assert.equal(entry.signal,'falseAlarm');
  assert.equal(api.aresKnowledge().signalReview.falseAlarm,1);
  await api.setOutcomeTestMode(false);
  assert.deepEqual(game.settings.get(ns,'outcomeJournal'),oldCampaign);
  assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),memory);
  assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 }finally{await api.setOutcomeTestMode(false);await game.settings.set(ns,'testOutcomeJournal',oldTest);await game.settings.set(ns,'outcomeJournal',oldCampaign);}
});

test('Scene RPG objective is GM-authored metadata, stays scene-local and cannot change gameplay',async()=>{
 const ns='cpr-horde-controller',old=game.settings.get(ns,'sceneObjectives'),original=scene.regions;
 const doc={id:'objective-room',name:'Fictional objective region',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined};
 scene.regions={contents:[doc]};
 const memory=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 const keys=['developmentStats','outcomeJournal','testOutcomeJournal','relationJournal','patternJournal','developmentJournal'],values=keys.map(k=>JSON.stringify(game.settings.get(ns,k)));
 const input={purpose:'protect',title:'Example board goal',completion:'GM decides',status:'active',priority:'normal',regionIds:[doc.id]};
 try{
  game.user.isGM=false;try{await assert.rejects(api.setSceneObjective(input),/Tylko MG/);}finally{game.user.isGM=true;}
  await assert.rejects(api.setSceneObjective(input,'wrong-scene'),/Scena/);
  const goal=await api.setSceneObjective(input,scene.id,null);
  assert.equal(api.aresKnowledge().sceneObjective.title,goal.title);assert.equal(api.aresKnowledge().sceneObjective.purpose,'protect');assert.equal(api.aresKnowledge().sceneObjective.monitor.status,'unknown');
  await assert.rejects(api.setSceneObjective(input,scene.id,null),/zmieniony/);
  canvas.scene={...scene,id:'separate-test-scene'};
  try{assert.equal(api.aresKnowledge().sceneObjective,null);}
  finally{canvas.scene=scene;}
  assert.deepEqual(keys.map(k=>JSON.stringify(game.settings.get(ns,k))),values);
  assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),memory);
  assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 }finally{canvas.scene=scene;scene.regions=original;await game.settings.set(ns,'sceneObjectives',old);}
});

test('Protected RPG rooms persist per scene without changing objectives or game state',async()=>{
 const ns='cpr-horde-controller',old=game.settings.get(ns,'protectedRooms'),original=scene.regions;
 const doc={id:'protected-room',name:'Example RPG region',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined};
 scene.regions={contents:[doc]};
 const memory=JSON.stringify(scene.getFlag(ns,'memory')),coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 const keys=['sceneObjectives','developmentStats','outcomeJournal','relationJournal','patternJournal'],values=keys.map(k=>JSON.stringify(game.settings.get(ns,k)));
 try{
  game.user.isGM=false;try{await assert.rejects(api.setProtectedRooms([doc.id]),/Tylko MG/);}finally{game.user.isGM=true;}
  await assert.rejects(api.setProtectedRooms([doc.id],'wrong-scene'),/Scena/);
  await api.setProtectedRooms([doc.id],scene.id,[]);
  assert.equal(api.aresKnowledge().protectedRooms[0].name,doc.name);
  await assert.rejects(api.setProtectedRooms([],scene.id,[]),/zmieniona/);
  canvas.scene={...scene,id:'separate-test-scene'};
  try{assert.deepEqual(api.aresKnowledge().protectedRooms,[]);}finally{canvas.scene=scene;}
  assert.deepEqual(keys.map(k=>JSON.stringify(game.settings.get(ns,k))),values);
  assert.equal(JSON.stringify(scene.getFlag(ns,'memory')),memory);assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 }finally{canvas.scene=scene;scene.regions=original;await game.settings.set(ns,'protectedRooms',old);}
});

test('Quick GM reset clears current RPG scene contact memory and override, not long-term records or tokens',async()=>{
 const ns='cpr-horde-controller';
 const oldMemory=scene.getFlag(ns,'memory'),oldOverride=scene.getFlag(ns,'alertOverride'),oldMode=game.settings.get(ns,'mode'),oldNetworks=game.settings.get(ns,'alertNetworks');
 const keys=['sceneObjectives','protectedRooms','developmentStats','outcomeJournal','testOutcomeJournal','relationJournal','patternJournal','developmentJournal','initialKnowledge'],values=keys.map(k=>JSON.stringify(game.settings.get(ns,k)));
 const coords=tokens.map(t=>[t.id,t.document.x,t.document.y]);
 try{
  await scene.setFlag(ns,'memory',{tick:3,seenContact:true,hostile:true,records:[{id:'example',name:'RPG contact',lastSeen:2}],recent:[],noise:null});
  await api.setAlertOverride(3);
  game.user.isGM=false;try{await assert.rejects(api.resetSceneAlert(),/Tylko MG/);}finally{game.user.isGM=true;}
  await api.resetSceneAlert();assert.equal(scene.getFlag(ns,'memory'),undefined);assert.equal(scene.getFlag(ns,'alertOverride'),undefined);assert.equal(game.settings.get(ns,'mode'),'auto');
  assert.deepEqual(keys.map(k=>JSON.stringify(game.settings.get(ns,k))),values);assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),coords);
 }finally{if(oldMemory!==undefined)await scene.setFlag(ns,'memory',oldMemory);else await scene.unsetFlag(ns,'memory');if(oldOverride!==undefined)await scene.setFlag(ns,'alertOverride',oldOverride);else await scene.unsetFlag(ns,'alertOverride');await game.settings.set(ns,'mode',oldMode);await game.settings.set(ns,'alertNetworks',oldNetworks);}
});

test('Region RPG patrol is opt-in and keeps existing Tile routes and cursors intact',async()=>{
 const ns='cpr-horde-controller',oldRegions=canvas.regions,oldFlag=scene.getFlag(ns,'regionPatrolEnabled'),oldLook=scene.getFlag(ns,'regionLookEnabled'),oldMode=game.settings.get(ns,'mode'),oldOverride=scene.getFlag(ns,'alertOverride'),oldMemory=scene.getFlag(ns,'memory');
 const oldTravel=a.document.getFlag(ns,'regionLookTravel'),oldPending=a.document.getFlag(ns,'regionLookPending'),oldWaypoint=a.document.getFlag(ns,'regionPatrolWaypoint');
 const oldRoute=a.document.getFlag(ns,'patrolRoute'),oldCursor=a.document.getFlag(ns,'patrolCursor'),oldRegionCursor=a.document.getFlag(ns,'regionPatrolCursor'),oldExcluded=a.document.getFlag(ns,'patrolExcluded');
 const tileCount=canvas.tiles?.placeables?.length??0;
 const px=a.document.x+50,py=a.document.y+50,otherX=px<600?px+200:px-200;
 const make=(id,name,x)=>({document:{id,name,getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined},center:{x,y:py},testPoint:p=>Math.abs(p.x-x)<50&&Math.abs(p.y-py)<50});
 canvas.regions={placeables:[make('r1','Room A',px),make('r2','Room B',otherX)]};
 try{
  game.user.isGM=false;try{await assert.rejects(api.setRegionPatrolEnabled(true),/Tylko MG/);}finally{game.user.isGM=true;}
  await a.document.unsetFlag(ns,'patrolExcluded');await api.setAlertOverride(1);await api.setRegionPatrolEnabled(true);await api.setRegionLookEnabled(true);await a.document.setFlag(ns,'regionLookPending',true);await a.document.unsetFlag(ns,'regionLookTravel');
  const plan=api.plan(2,false);assert.ok(plan.some(p=>p.id==='a'&&p.patrolCursorFlag==='regionPatrolCursor'&&p.targetId.startsWith('patrol:region-board:')));
  assert.equal(a.document.getFlag(ns,'patrolRoute'),oldRoute);assert.equal(a.document.getFlag(ns,'patrolCursor'),oldCursor);assert.equal(a.document.getFlag(ns,'regionPatrolCursor'),oldRegionCursor);
  const movement=plan.find(p=>p.id==='a');assert.ok(movement.path.length);assert.equal(movement.lookPause,undefined);await api.apply();assert.equal(a.document.getFlag(ns,'regionLookTravel'),movement.path.length);assert.equal(a.document.getFlag(ns,'regionLookPending'),false);assert.equal(a.document.getFlag(ns,'patrolCursor'),oldCursor);assert.ok(a.document.getFlag(ns,'regionPatrolCursor')?.startsWith('region-board:'));await api.undo();assert.equal(a.document.getFlag(ns,'regionLookTravel'),undefined);assert.equal(a.document.getFlag(ns,'regionLookPending'),true);assert.equal(a.document.getFlag(ns,'regionPatrolWaypoint'),oldWaypoint);assert.equal(a.document.getFlag(ns,'regionPatrolCursor'),oldRegionCursor);assert.equal(a.document.getFlag(ns,'patrolCursor'),oldCursor);
  await api.setRegionPatrolEnabled(false);assert.equal(scene.getFlag(ns,'regionPatrolEnabled'),false);assert.equal(canvas.tiles?.placeables?.length??0,tileCount);
 }finally{canvas.regions=oldRegions;for(const [doc,key,value] of [[scene,'regionLookEnabled',oldLook],[a.document,'regionLookTravel',oldTravel],[a.document,'regionLookPending',oldPending],[a.document,'regionPatrolWaypoint',oldWaypoint]]){if(value===undefined)await doc.unsetFlag(ns,key);else await doc.setFlag(ns,key,value);}if(oldFlag===undefined)await scene.unsetFlag(ns,'regionPatrolEnabled');else await scene.setFlag(ns,'regionPatrolEnabled',oldFlag);if(oldExcluded===undefined)await a.document.unsetFlag(ns,'patrolExcluded');else await a.document.setFlag(ns,'patrolExcluded',oldExcluded);if(oldOverride!==undefined)await scene.setFlag(ns,'alertOverride',oldOverride);else await scene.unsetFlag(ns,'alertOverride');if(oldMemory!==undefined)await scene.setFlag(ns,'memory',oldMemory);else await scene.unsetFlag(ns,'memory');await game.settings.set(ns,'mode',oldMode);}
});

test('Approved RPG patrol move then rotates and undo restores position, rotation and travel',async()=>{
 const ns='cpr-horde-controller',oldRegions=canvas.regions,oldMode=game.settings.get(ns,'mode'),oldOverride=scene.getFlag(ns,'alertOverride'),oldRegion=scene.getFlag(ns,'regionPatrolEnabled'),oldLook=scene.getFlag(ns,'regionLookEnabled'),oldPending=a.document.getFlag(ns,'regionLookPending'),oldTravel=a.document.getFlag(ns,'regionLookTravel'),oldRotation=a.document.rotation,oldExcluded=a.document.getFlag(ns,'patrolExcluded'),oldBExcluded=b.document.getFlag(ns,'patrolExcluded'),oldCursor=a.document.getFlag(ns,'patrolCursor');
 const px=a.document.x+50,py=a.document.y+50,position=[a.document.x,a.document.y],otherX=px<600?px+200:px-200;
 canvas.regions={placeables:[{document:{id:'pause-room',name:'Room',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined},center:{x:otherX,y:py},testPoint:p=>Math.abs(p.x-otherX)<50&&Math.abs(p.y-py)<50}]};
 const restore=async(doc,k,v)=>{if(v===undefined)await doc.unsetFlag(ns,k);else await doc.setFlag(ns,k,v);};
 try{
  await a.document.unsetFlag(ns,'patrolExcluded');await b.document.setFlag(ns,'patrolExcluded',true);await a.document.setFlag(ns,'regionLookPending',true);await a.document.setFlag(ns,'regionLookTravel',7);await a.document.update({rotation:315});
  await api.setAlertOverride(1);await api.setRegionPatrolEnabled(true);await api.setRegionLookEnabled(true);
  const plan=api.plan(2,false),pause=plan.find(p=>p.id==='a');assert.ok(pause.lookAfterMove);assert.equal(pause.lookCost,1);assert.equal(pause.path.length,1);assert.equal(pause.path.length+pause.lookCost,pause.budget);assert.equal(pause.rotationAfter,((Math.atan2(-(pause.end.x-(pause.path.at(-2)??pause.start).x),pause.end.y-(pause.path.at(-2)??pause.start).y)*180/Math.PI+90)%360+360)%360);assert.equal(a.document.rotation,315);
  await api.apply();assert.equal(a.document.rotation,pause.rotationAfter);assert.deepEqual([a.document.x,a.document.y],[pause.end.x,pause.end.y]);assert.notDeepEqual([a.document.x,a.document.y],position);assert.equal(a.document.getFlag(ns,'regionLookPending'),false);assert.equal(a.document.getFlag(ns,'regionLookTravel'),0);assert.equal(a.document.getFlag(ns,'patrolCursor'),oldCursor);
  await api.undo();assert.equal(a.document.rotation,315);assert.equal(a.document.getFlag(ns,'regionLookPending'),true);assert.equal(a.document.getFlag(ns,'regionLookTravel'),7);assert.deepEqual([a.document.x,a.document.y],position);
   const only=api.plan(1,false).find(p=>p.id==='a');assert.equal(only.path.length,0);assert.equal(only.lookCost,1);assert.equal(only.rotationAfter,45);await api.apply();assert.equal(a.document.rotation,45);assert.deepEqual([a.document.x,a.document.y],position);assert.equal(a.document.getFlag(ns,'regionLookPending'),false);await api.undo();assert.equal(a.document.rotation,315);assert.equal(a.document.getFlag(ns,'regionLookPending'),true);
 }finally{canvas.regions=oldRegions;await restore(scene,'regionPatrolEnabled',oldRegion);await restore(scene,'regionLookEnabled',oldLook);await restore(scene,'alertOverride',oldOverride);await restore(a.document,'regionLookPending',oldPending);await restore(a.document,'regionLookTravel',oldTravel);await restore(a.document,'patrolExcluded',oldExcluded);await restore(b.document,'patrolExcluded',oldBExcluded);await a.document.update({rotation:oldRotation});await game.settings.set(ns,'mode',oldMode);}
});

test('Native RPG queue roster excludes assigned PCs and player-owned actors',async()=>{
 const oldUsers=game.users,oldItems=a.actor.items,oldOwner=a.actor.hasPlayerOwner,oldBItems=b.actor.items,oldBOwner=b.actor.hasPlayerOwner;
 const item={id:'w',type:'weapon',name:'Example RPG item',createRoll(){},confirmRoll(){}};
 try{
  a.actor.items=[item];b.actor.items=[item];a.actor.hasPlayerOwner=false;b.actor.hasPlayerOwner=true;game.users=[];
  assert.ok(api.nativeQueueRoster().some(r=>r.id==='a'&&r.items[0].id==='w'));assert.ok(!api.nativeQueueRoster().some(r=>r.id==='b'));
  game.users=[{isGM:false,character:{id:a.document.actorId}}];assert.ok(!api.nativeQueueRoster().some(r=>r.id==='a'));
  game.user.isGM=false;try{assert.throws(()=>api.nativeQueueRoster(),/Tylko MG/);}finally{game.user.isGM=true;}
 }finally{game.users=oldUsers;a.actor.items=oldItems;a.actor.hasPlayerOwner=oldOwner;b.actor.items=oldBItems;b.actor.hasPlayerOwner=oldBOwner;}
});

test('GM roleplay pause preserves patrol cursor and allows other NPCs to continue',async()=>{
 const ns='cpr-horde-controller',oldRegions=canvas.regions,oldMode=game.settings.get(ns,'mode'),oldOverride=scene.getFlag(ns,'alertOverride'),oldRegion=scene.getFlag(ns,'regionPatrolEnabled'),oldLook=scene.getFlag(ns,'regionLookEnabled'),oldControl=canvas.tokens.controlled,oldUsers=game.users;
 const tracked=['roleplayPaused','npcRoleplayTask','patrolExcluded','regionPatrolCursor','regionLookPending','regionLookTravel','regionPatrolWaypoint','patrolCursor','patrolRoute'];
 const oldFlags=[a,b].map(t=>tracked.map(k=>t.document.getFlag(ns,k)));
 const originalPositions=[a,b].map(t=>({x:t.document.x,y:t.document.y}));
 const px=a.document.x+50,py=a.document.y+50;
 canvas.regions={placeables:[{document:{id:'rp-room',name:'Room',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined},center:{x:px,y:py},testPoint:p=>Math.abs(p.x-px)<50&&Math.abs(p.y-py)<50}]};
 const restore=async(doc,k,v)=>{if(v===undefined)await doc.unsetFlag(ns,k);else await doc.setFlag(ns,k,v);};
 try{
  game.users=[];canvas.tokens.controlled=[a];await a.document.unsetFlag(ns,'patrolExcluded');await b.document.unsetFlag(ns,'patrolExcluded');await a.document.setFlag(ns,'regionPatrolCursor','region-board:rp-room');await a.document.setFlag(ns,'regionPatrolWaypoint',{id:'region-board:rp-room',x:a.document.x,y:a.document.y});await a.document.setFlag(ns,'regionLookPending',true);await a.document.setFlag(ns,'regionLookTravel',7);
  await api.setAlertOverride(1);await api.setRegionPatrolEnabled(true);await api.setRegionLookEnabled(true);
  game.user.isGM=false;try{await assert.rejects(api.setRoleplayPause(true),/Tylko MG/);}finally{game.user.isGM=true;}
  api.plan(2,false);await api.setRoleplayPause(true);assert.equal(a.document.getFlag(ns,'roleplayPaused'),true);await assert.rejects(api.apply(),/Najpierw/);
  assert.equal(a.document.getFlag(ns,'regionPatrolCursor'),'region-board:rp-room');assert.deepEqual(a.document.getFlag(ns,'regionPatrolWaypoint'),{id:'region-board:rp-room',x:a.document.x,y:a.document.y});assert.equal(a.document.getFlag(ns,'regionLookPending'),true);
  const partial=api.plan(2,false);assert.ok(partial.some(q=>q.id==='b'));assert.ok(!partial.some(q=>q.id==='a'));assert.deepEqual({x:a.document.x,y:a.document.y},originalPositions[0]);
  canvas.tokens.controlled=[b];await api.setRoleplayPause(true);assert.deepEqual(api.plan(2,false),[]);await assert.rejects(api.apply(),/Najpierw/);
  canvas.tokens.controlled=[a];await api.setRoleplayPause(false);await api.setNpcTask({npcIds:['a'],kind:'observe',regionId:null});assert.equal(api.npcTasksSnapshot().find(r=>r.id==='a').label,'Obserwacja w miejscu');assert.equal(api.npcTasksSnapshot().find(r=>r.id==='a').suggestion.kind,null);assert.deepEqual(api.plan(2,false),[]);await assert.rejects(api.setNpcTask({npcIds:['p'],kind:'wait'}),/gracza/);await api.setRoleplayPause(false);assert.equal(a.document.getFlag(ns,'npcRoleplayTask'),undefined);const resumed=api.plan(2,false).find(q=>q.id==='a');assert.equal(resumed.path.length,0);assert.equal(resumed.lookAfterMove,undefined);assert.equal(resumed.patrolCursor,'region-board:rp-room');
  canvas.tokens.controlled=[p];await api.setRoleplayPause(true);assert.notEqual(p.document.getFlag(ns,'roleplayPaused'),true);
 }finally{
  canvas.tokens.controlled=oldControl;game.users=oldUsers;canvas.regions=oldRegions;await restore(scene,'regionPatrolEnabled',oldRegion);await restore(scene,'regionLookEnabled',oldLook);await restore(scene,'alertOverride',oldOverride);
  for(const [i,t] of [a,b].entries())for(const [j,k] of tracked.entries())await restore(t.document,k,oldFlags[i][j]);await game.settings.set(ns,'mode',oldMode);
 }
});


test('GM-approved regional RPG patrol opens an ordinary door before crossing; locked door stays shut',async()=>{
 const ns='cpr-horde-controller';
 const oldRegions=canvas.regions,oldRect=canvas.dimensions.sceneRect,oldWalls=[...scene.walls],oldCollision=a.checkCollision,oldMode=game.settings.get(ns,'mode'),oldPolicy=game.settings.get(ns,'doorPolicy'),oldUsers=game.users,oldTargets=game.user.targets;
 const flags=['patrolExcluded','npcRoleplayTask','roleplayPaused','regionPatrolCursor','regionPatrolWaypoint','regionLookPending','regionLookTravel'];
 const saved=flags.map(k=>[k,a.document.getFlag(ns,k)]),oldB=b.document.getFlag(ns,'patrolExcluded');
 const sceneKeys=['regionPatrolEnabled','regionLookEnabled','alertOverride','memory','rpgDoorQueue','rpgDoorJournal','testRpgDoorJournal'];
 const savedScene=sceneKeys.map(k=>[k,scene.getFlag(ns,k)]);
 const oldPos={x:a.document.x,y:a.document.y,rotation:a.document.rotation};
 const oldSight=a.document.sight,oldVision=game.settings.get(ns,'sharedVision'),oldMemoryEnabled=game.settings.get(ns,'memoryEnabled'),oldBackend=CONFIG.Canvas.polygonBackends.sight.create;
 const hidden=tokens.map(t=>[t,t.document.hidden,t.document.x,t.document.y]);
 const restore=async(doc,k,v)=>v===undefined?doc.unsetFlag(ns,k):doc.setFlag(ns,k,v);
 const door={id:'virtual-rpg-door',door:1,ds:2,move:20,sight:20,c:[200,100,200,200],update:async(ch)=>Object.assign(door,ch)};
 try{
  for(const [t] of hidden){t.document.hidden=t!==a;if(t!==a){t.document.x=900;t.document.y=900;}}
  await a.document.update({x:100,y:100,rotation:0});
  for(const k of flags)await a.document.unsetFlag(ns,k);await b.document.setFlag(ns,'patrolExcluded',true);
  game.users=[];game.user.targets=new Set();await game.settings.set(ns,'doorPolicy','open');await api.setAlertOverride(1);
  canvas.dimensions.sceneRect={x:100,y:100,width:300,height:100};scene.walls.splice(0,scene.walls.length,door);
  canvas.regions={placeables:[{document:{id:'beyond-virtual-door',name:'Room',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined},center:{x:350,y:150},testPoint:p=>p.x>=300&&p.x<400&&p.y>=100&&p.y<200}]};
  a.checkCollision=(p,{origin,type})=>type==='move'&&door.ds!==1&&origin.x<200&&p.x>=200;
  await api.setRegionPatrolEnabled(true);await api.setRegionLookEnabled(false);
  let plan=api.plan(3,false).find(q=>q.id==='a');assert.ok(plan);assert.equal(plan.doorId,undefined);assert.equal(plan.path.length,0);assert.equal(door.ds,2);
  door.ds=0;plan=api.plan(3,false).find(q=>q.id==='a');assert.equal(plan.doorId,door.id);assert.equal(plan.path.length,0);assert.equal(a.document.x,100);assert.equal(door.ds,0);
  await api.apply();assert.equal(door.ds,1);assert.equal(a.document.x,100);
  const next=api.plan(3,false).find(q=>q.id==='a');assert.equal(next.arrived,true);assert.equal(next.end.x,300);
  await api.apply();assert.equal(a.document.x,300);assert.equal(door.ds,0);await api.undo();assert.equal(a.document.x,100);assert.equal(door.ds,1);
  // A new, independently opened door is a virtual RPG clue, not a player target.
  await scene.unsetFlag(ns,'rpgDoorQueue');await scene.unsetFlag(ns,'rpgDoorJournal');await scene.unsetFlag(ns,'testRpgDoorJournal');await scene.unsetFlag(ns,'memory');
  await game.settings.set(ns,'memoryEnabled',true);await game.settings.set(ns,'sharedVision',true);
  a.document.sight={enabled:true,range:null,angle:360};CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:()=>true});
  door.ds=0;await api.setProfile('auto');await api.setAlertOverride(null);await api.observe();
  door.ds=1;await api.observe();door.ds=0;await api.observe();
  const clue=api.plan(3,false).find(q=>q.id==='a');assert.ok(clue.doorClueKey!==undefined);assert.equal(clue.arrived,false);assert.equal(clue.doorId,door.id);assert.match(clue.targetName,/Sprawd/);
  assert.equal(a.document.x,100);await api.apply();assert.equal(door.ds,1);const continuation=api.plan(3,false).find(q=>q.id==='a');assert.equal(continuation.doorClueKey,clue.doorClueKey);assert.equal(continuation.arrived,true);await api.apply();assert.equal(a.document.x,300);
  assert.equal(api.doorJournalSnapshot().events.find(e=>e.key===clue.doorClueKey).status,'checked');
  assert.equal(api.plan(3,false).some(q=>q.doorClueKey===clue.doorClueKey),false);
 }finally{
  scene.walls.splice(0,scene.walls.length,...oldWalls);canvas.regions=oldRegions;canvas.dimensions.sceneRect=oldRect;a.checkCollision=oldCollision;game.users=oldUsers;game.user.targets=oldTargets;
  for(const [t,v,x,y] of hidden){t.document.hidden=v;t.document.x=x;t.document.y=y;}await a.document.update(oldPos);for(const [k,v] of saved)await restore(a.document,k,v);await restore(b.document,'patrolExcluded',oldB);for(const [k,v] of savedScene)await restore(scene,k,v);await game.settings.set(ns,'mode',oldMode);await game.settings.set(ns,'doorPolicy',oldPolicy);a.document.sight=oldSight;CONFIG.Canvas.polygonBackends.sight.create=oldBackend;await game.settings.set(ns,'sharedVision',oldVision);await game.settings.set(ns,'memoryEnabled',oldMemoryEnabled);
 }
});

test('Automatic RPG region patrol performs a new game waypoint variant, records comparison in test journal and undoes it',async()=>{
 const ns='cpr-horde-controller';
 const oldRegions=canvas.regions,oldRect=canvas.dimensions.sceneRect,oldWalls=[...scene.walls],oldUsers=game.users,oldTargets=game.user.targets,oldScenes=game.scenes;
 const oldFlags=new Map(sceneFlags),oldSettings=new Map(settings),oldParent=a.document.parent,oldSight=a.document.sight,oldBParent=b.document.parent,oldBSight=b.document.sight,oldBackend=CONFIG.Canvas.polygonBackends.sight.create,oldLit=lit,oldRandom=Math.random;
 const flags=['patrolExcluded','npcRoleplayTask','roleplayPaused','regionPatrolCursor','regionPatrolWaypoint','regionLookPending','regionLookTravel'];
 const saved=flags.map(k=>[k,a.document.getFlag(ns,k)]),savedB=flags.map(k=>[k,b.document.getFlag(ns,k)]);
 const positions=tokens.map(t=>[t,t.document.hidden,t.document.x,t.document.y,t.document.rotation]);
 const restore=async(doc,k,v)=>v===undefined?doc.unsetFlag(ns,k):doc.setFlag(ns,k,v);
 const journal=()=>JSON.parse(scene.getFlag(ns,'testPatrolTraversalJournal'));
 const key='patrol:region-board:trial-room';
 try{
  for(const [t] of positions){t.document.hidden=t!==a;if(t!==a){t.document.x=900;t.document.y=900;}}
  await a.document.update({x:100,y:100,rotation:0});for(const k of flags)await a.document.unsetFlag(ns,k);
  a.document.parent=scene;game.scenes=Object.assign([scene],{get:id=>id===scene.id?scene:null});
  game.users=[];game.user.targets=new Set();scene.walls.splice(0);sceneFlags.clear();lit=true;
  a.document.sight={enabled:true,range:20,angle:360};Math.random=()=>0;
  let boardLimit=300;CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:(x)=>x<boardLimit});
  canvas.dimensions.sceneRect={x:100,y:100,width:500,height:100};
  canvas.regions={placeables:[{document:{id:'trial-room',name:'Test Room',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined},center:{x:350,y:150},bounds:{x:200,y:100,width:300,height:100},testPoint:p=>p.x>=200&&p.x<500&&p.y>=100&&p.y<200}]};
  await game.settings.set(ns,'memoryEnabled',true);await game.settings.set(ns,'sharedVision',true);
  await api.setProfile('auto');await api.setAlertOverride(null);await api.setRegionPatrolEnabled(true);await api.setRegionLookEnabled(false);await api.setOutcomeTestMode(true);
  await api.observe();
  const first=api.plan(6,false).find(q=>q.id==='a');assert.ok(first?.gameTrial);assert.equal(first.arrived,true);
  await api.apply();const baseline=journal().members.a.trials[key];assert.equal(baseline.best.coverage,1);
  assert.equal(scene.getFlag(ns,'patrolTraversalJournal'),undefined);
  await a.document.update({x:100,y:100,rotation:0});boardLimit=500;
  const second=api.plan(6,false).find(q=>q.id==='a');assert.ok(second?.gameTrial);assert.notDeepEqual(second.gameTrial.end,first.gameTrial.end);
  await api.apply();const variant=journal().members.a.trials[key];
  assert.equal(variant.last.kind,'variant');assert.equal(variant.last.delta,2);assert.equal(variant.best.coverage,3);
  assert.equal(scene.getFlag(ns,'patrolTraversalJournal'),undefined);
  await api.undo();assert.deepEqual(journal().members.a.trials[key],baseline);
  // A second virtual NPC with different vision learns the waypoint, not the score.
  a.document.hidden=true;b.document.hidden=false;b.document.parent=scene;
  for(const k of flags)await b.document.unsetFlag(ns,k);
  b.document.sight={enabled:true,range:10,angle:360};await b.document.update({x:100,y:100,rotation:0});
  const borrowed=api.plan(6,false).find(q=>q.id==='b');
  assert.equal(borrowed.gameTrial.borrowedFrom,'a');
  assert.deepEqual(borrowed.gameTrial.end,first.gameTrial.end);
  await api.apply();const secondNpc=journal().members.b.trials[key];
  assert.equal(secondNpc.last.kind,'baseline');assert.equal(secondNpc.last.previous,null);
  assert.equal(secondNpc.last.borrowedFrom,'a');assert.equal(secondNpc.best.coverage,3);
  assert.equal(journal().members.a.trials[key].best.coverage,1);
  assert.equal(scene.getFlag(ns,'patrolTraversalJournal'),undefined);
 }finally{
  Math.random=oldRandom;game.scenes=oldScenes;game.users=oldUsers;game.user.targets=oldTargets;canvas.regions=oldRegions;canvas.dimensions.sceneRect=oldRect;scene.walls.splice(0,scene.walls.length,...oldWalls);
  for(const [t,v,x,y,rotation] of positions){t.document.hidden=v;await t.document.update({x,y,rotation});}
  for(const [k,v] of saved)await restore(a.document,k,v);for(const [k,v] of savedB)await restore(b.document,k,v);
  a.document.parent=oldParent;a.document.sight=oldSight;b.document.parent=oldBParent;b.document.sight=oldBSight;CONFIG.Canvas.polygonBackends.sight.create=oldBackend;lit=oldLit;
  sceneFlags.clear();for(const [k,v] of oldFlags)sceneFlags.set(k,v);
  settings.clear();for(const [k,v] of oldSettings)settings.set(k,v);
 }
});

test('RPG signal-card reviews affect only future game signals of that type, separately in test mode',async()=>{
 const ns='cpr-horde-controller';
 const oldRegions=canvas.regions,oldRect=canvas.dimensions.sceneRect,oldWalls=[...scene.walls],oldUsers=game.users,oldTargets=game.user.targets;
 const oldFlags=new Map(sceneFlags),oldSettings=new Map(settings),oldSight=a.document.sight,oldBackend=CONFIG.Canvas.polygonBackends.sight.create,oldLit=lit,oldRandom=Math.random;
 const flags=['patrolExcluded','npcRoleplayTask','roleplayPaused','regionPatrolCursor','regionPatrolWaypoint','regionLookPending','regionLookTravel'];
 const saved=flags.map(k=>[k,a.document.getFlag(ns,k)]);
 const positions=tokens.map(t=>[t,t.document.hidden,t.document.x,t.document.y,t.document.rotation]);
 const restore=async(doc,k,v)=>v===undefined?doc.unsetFlag(ns,k):doc.setFlag(ns,k,v);
 const read=()=>JSON.parse(scene.getFlag(ns,'testRpgSignalJournal'));
 try{
  for(const [t] of positions){t.document.hidden=t!==a;if(t!==a){t.document.x=900;t.document.y=900;}}
  await a.document.update({x:100,y:100,rotation:0});for(const k of flags)await a.document.unsetFlag(ns,k);
  game.users=[];game.user.targets=new Set();scene.walls.splice(0);sceneFlags.clear();lit=true;
  a.document.sight={enabled:true,range:20,angle:360};Math.random=()=>0;
  CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:()=>true});
  canvas.dimensions.sceneRect={x:100,y:100,width:500,height:300};
  canvas.regions={placeables:[{document:{id:'signal-room',name:'Test Room',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined},center:{x:350,y:250},bounds:{x:300,y:200,width:200,height:100},testPoint:p=>p.x>=300&&p.x<500&&p.y>=200&&p.y<300}]};
  await game.settings.set(ns,'memoryEnabled',true);await game.settings.set(ns,'sharedVision',true);
  await api.setProfile('auto');await api.setAlertOverride(null);await api.setRegionPatrolEnabled(true);await api.setRegionLookEnabled(false);await api.setOutcomeTestMode(true);
  await api.observe();
  for(let i=0;i<2;i++){
    await a.document.update({x:100,y:100,rotation:0});
    await api.reportNoise({x:450,y:150},12,'sound');
    const signal=scene.getFlag(ns,'memory').noise.gameSignal;
    assert.equal(signal.skip,false);
    const plan=api.plan(6,false).find(q=>q.noise);assert.ok(plan?.arrived);
    await api.apply();assert.equal(read().pending.at(-1).id,signal.id);
    await api.reviewGameSignal(signal.id,'falseAlarm');
  }
  assert.equal(read().entries.length,2);
  assert.equal(scene.getFlag(ns,'rpgSignalJournal'),undefined);
  await a.document.update({x:100,y:100,rotation:0});
  await api.reportNoise({x:450,y:150},12,'sound');
  assert.equal(scene.getFlag(ns,'memory').noise.gameSignal.skip,true);
  assert.ok(api.plan(6,false).every(q=>q.mode==='patrol'));
  await api.forceActiveGameSignal();assert.equal(scene.getFlag(ns,'memory').noise.gameSignal.forced,true);
  const forced=api.plan(6,false).find(q=>q.noise);assert.ok(forced?.arrived);
  await api.apply();await api.reviewGameSignal(read().pending.at(-1).id,'real');
  await a.document.update({x:100,y:100,rotation:0});
  await api.reportNoise({x:450,y:150},12,'sound');assert.equal(scene.getFlag(ns,'memory').noise.gameSignal.skip,false);
  await api.reportNoise({x:450,y:150},12,'digital');assert.equal(scene.getFlag(ns,'memory').noise.gameSignal.skip,false);
  await api.clearNoise();assert.equal(read().pending.length,0);
  assert.equal(scene.getFlag(ns,'rpgSignalJournal'),undefined);
  await api.setOutcomeTestMode(false);
  await api.reportNoise({x:450,y:150},12,'sound');assert.equal(scene.getFlag(ns,'memory').noise.gameSignal.skip,false);
 }finally{
  Math.random=oldRandom;game.users=oldUsers;game.user.targets=oldTargets;canvas.regions=oldRegions;canvas.dimensions.sceneRect=oldRect;scene.walls.splice(0,scene.walls.length,...oldWalls);
  for(const [t,v,x,y,rotation] of positions){t.document.hidden=v;await t.document.update({x,y,rotation});}
  for(const [k,v] of saved)await restore(a.document,k,v);
  a.document.sight=oldSight;CONFIG.Canvas.polygonBackends.sight.create=oldBackend;lit=oldLit;
  sceneFlags.clear();for(const [k,v] of oldFlags)sceneFlags.set(k,v);
  settings.clear();for(const [k,v] of oldSettings)settings.set(k,v);
 }
});

test('MG-only character RPG journal persists independently of map and group relation, with isolated test data',async()=>{
  const keys=['characterRelationJournal','testCharacterRelationJournal','outcomeTestMode'];
  const original=keys.map(k=>[k,settings.get(k)]);
  const group=settings.get('relationJournal'),flags=JSON.stringify([...sceneFlags]),positions=tokens.map(t=>[t.id,t.document.x,t.document.y]);
  try{
    await api.setOutcomeTestMode(false);
    await api.recordCharacterRelation('Fictional NPC A','dialogue','First contact');
    await api.recordCharacterRelation('Fictional NPC A','aid');
    assert.equal(api.characterRelationAssessment().characters[0].stance,'open');
    await api.setOutcomeTestMode(true);
    assert.equal(api.characterRelationAssessment().characters.length,0);
    await api.recordCharacterRelation('Fictional NPC B','aggression');
    assert.equal(api.characterRelationAssessment().characters[0].character,'Fictional NPC B');
    await api.setOutcomeTestMode(false);
    assert.equal(api.characterRelationAssessment().characters[0].character,'Fictional NPC A');
    assert.deepEqual(settings.get('relationJournal'),group);
    // Mode switching may update unrelated state; the record itself leaves scene flags and positions untouched.
    const before=JSON.stringify([...sceneFlags]);
    await api.recordCharacterRelation('Fictional NPC A','neutral');
    assert.equal(JSON.stringify([...sceneFlags]),before);
    assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),positions);
    game.user.isGM=false;await assert.rejects(api.recordCharacterRelation('NPC','aid'),/Tylko MG/);
  }finally{game.user.isGM=true;for(const [k,v] of original)settings.set(k,v);}
});

test('GM scene readiness uses only configuration and leaves state unmodified',async()=>{
  const before=JSON.stringify([...sceneFlags]),positions=tokens.map(t=>[t.id,t.document.x,t.document.y]),originalSettings=[...settings];
  const report=api.sceneReadiness();
  assert.ok(report.checks.some(c=>c.id==='journal'));
  assert.ok(report.checks.some(c=>c.id==='regions'));
  assert.equal(JSON.stringify([...sceneFlags]),before);
  assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),positions);
  assert.deepEqual([...settings],originalSettings);
  game.user.isGM=false;try{assert.throws(()=>api.sceneReadiness(),/Tylko MG/);}finally{game.user.isGM=true;}
});

test('MG local backup adapter invokes only file download and preserves test versus campaign',async()=>{
  const original=globalThis.saveDataToFile,files=[],previousVersion=moduleRecord.version;
  const {MODULE_VERSION}=await import('../scripts/version.mjs');
  const before=JSON.stringify([...sceneFlags]),originalSettings=[...settings],positions=tokens.map(t=>[t.id,t.document.x,t.document.y]);
  try{
    moduleRecord.version='0.3.73'; // stale host metadata must not label export
    globalThis.saveDataToFile=(data,mime,filename)=>files.push({data:JSON.parse(data),mime,filename});
    const campaign=api.exportMemoryBackup('campaign'),testFile=api.exportMemoryBackup('test');
    assert.match(campaign,/ares-memory-campaign-/);assert.match(testFile,/ares-memory-test-/);
    assert.deepEqual(files.map(f=>f.data.mode),['campaign','test']);
    assert.ok(files.every(f=>f.mime==='application/json'&&f.data.moduleVersion===MODULE_VERSION));
    assert.ok(Object.hasOwn(files[0].data.sharedWorld,'developmentStats'));assert.deepEqual(files[1].data.sharedWorld,{});
    assert.ok(Object.hasOwn(files[0].data.world,'outcomeJournal'));assert.ok(!Object.hasOwn(files[0].data.world,'testOutcomeJournal'));
    assert.ok(Object.hasOwn(files[1].data.world,'testOutcomeJournal'));assert.ok(!Object.hasOwn(files[1].data.world,'outcomeJournal'));
    assert.equal(JSON.stringify([...sceneFlags]),before);assert.deepEqual([...settings],originalSettings);
    assert.deepEqual(tokens.map(t=>[t.id,t.document.x,t.document.y]),positions);
    game.user.isGM=false;assert.throws(()=>api.exportMemoryBackup('test'),/Tylko MG/);assert.equal(files.length,2);
  }finally{game.user.isGM=true;moduleRecord.version=previousVersion;if(original===undefined)delete globalThis.saveDataToFile;else globalThis.saveDataToFile=original;}
});

test('named RPG floor network transmits contact level to its sibling only and keeps local records separate',async()=>{
 const ns='cpr-horde-controller';
 const oldScene=canvas.scene,oldScenes=game.scenes,oldTokens=canvas.tokens.placeables,oldControlled=canvas.tokens.controlled,oldUsers=game.users,oldTargets=game.user.targets,oldSettings=[...settings],oldBackend=CONFIG.Canvas.polygonBackends.sight.create;
 function floor(id,docs){const f=new Map();return {...scene,id,name:id,tokens:docs.map(t=>t.document),walls:[],getFlag:(_n,k)=>f.get(k),setFlag:async(_n,k,v)=>f.set(k,v),unsetFlag:async(_n,k)=>f.delete(k)};}
 const g0=token('test-floor0-npc',100,100),g1=token('test-floor1-npc',100,100),gc=token('campaign-npc',100,100),pc=token('test-floor0-contact',200,100);
 for(const t of [g0,g1,gc])await t.document.setFlag(ns,'role','horde');
 await pc.document.setFlag(ns,'role','target');
 const f0=floor('test-floor0',[g0,pc]),f1=floor('test-floor1',[g1]),campaign=floor('campaign-fixture',[gc]);
 const show=(s,docs)=>{canvas.scene=s;canvas.tokens.placeables=docs;canvas.tokens.controlled=[];};
 try{
  game.scenes=[f0,f1,campaign];game.users=[];game.user.targets=new Set();CONFIG.Canvas.polygonBackends.sight.create=()=>({contains:()=>true});
  for(const [key,value] of Object.entries({developmentStats:{strategy:0,technology:5,adaptation:0,behaviorism:0},memoryEnabled:true,sharedVision:true,mode:'auto',alarmTrigger:'aggression',alertNetworks:{auto:1},outcomeTestMode:true,autoProposals:false}))await game.settings.set(ns,key,value);
  show(f1,[g1]);await api.setAlertGroup('TEST isolated floors');
  show(f0,[g0,pc]);await api.setAlertGroup('TEST isolated floors');await api.observe();
  assert.ok(f0.getFlag(ns,'memory').records.some(r=>r.id===pc.id));
  const contact=api.decisionReport().alert.network;assert.ok(contact>=2);
  assert.equal(api.decisionReport().alert.groupSize,2);
  show(f1,[g1]);await api.observe();const remote=api.decisionReport();
  assert.equal(remote.alert.network,contact);assert.equal(remote.alert.local,1);
  assert.equal(remote.vision.visible,0);assert.equal(remote.memory.remembered,0);
  show(campaign,[gc]);await api.observe();
  assert.equal(api.decisionReport().alert.network,1);assert.equal(api.decisionReport().alert.groupSize,1);
  assert.equal(game.settings.get(ns,'alertNetworks').auto,1);
 }finally{canvas.scene=oldScene;game.scenes=oldScenes;canvas.tokens.placeables=oldTokens;canvas.tokens.controlled=oldControlled;game.users=oldUsers;game.user.targets=oldTargets;CONFIG.Canvas.polygonBackends.sight.create=oldBackend;settings.clear();for(const [k,v] of oldSettings)settings.set(k,v);}
});

test('GM read-only scene links respects named group and never reads outside scene regions',async()=>{
 const ns='cpr-horde-controller';
 const oldScene=canvas.scene,oldScenes=game.scenes,oldSettings=[...settings],beforeFlags=JSON.stringify([...sceneFlags]);
 const make=(id,name,group,regions)=>({id,name,regions,tokens:[],getFlag:(_n,k)=>k==='alertNetwork'?group:undefined});
 const upper=make('upper','Parter','LAB',[{id:'exit',behaviors:[{type:'teleportToken',system:{destination:'Scene.lower.Region.arrival'}}]}]);
 const lower=make('lower','Minus 1','LAB',[{id:'arrival'}]);
 const outside=make('outside','Unrelated',undefined,[]);Object.defineProperty(outside,'regions',{get(){throw Error('Outside region read')}});Object.defineProperty(outside,'tokens',{get(){throw Error('Outside token read')}});
 try{
   canvas.scene=upper;game.scenes={contents:[upper,lower,outside]};
   const before=JSON.stringify([upper,lower]);
   const report=api.sceneLinks();assert.equal(report.linked,1);assert.equal(report.scenes.length,2);
   assert.equal(report.links[0].toScene,'lower');assert.equal(report.links[0].returnLink,false);
   assert.equal(JSON.stringify([upper,lower]),before);assert.deepEqual([...settings],oldSettings);
   assert.equal(JSON.stringify([...sceneFlags]),beforeFlags);
   game.user.isGM=false;assert.throws(()=>api.sceneLinks(),/Tylko MG/);
 }finally{game.user.isGM=true;canvas.scene=oldScene;game.scenes=oldScenes;}
});
