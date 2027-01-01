import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectRoutes,planPatrol,routeName} from '../scripts/patrol.mjs';
const t=(id,x,y,order,route='A')=>({id,document:{id,x,y,width:100,height:100,rotation:0,getFlag:()=>({route,order})}});
const npc=(id,x,y,budget=2,route='A',cursor=null)=>({id,name:id,x,y,w:100,h:100,budget,route,cursor});
const opts={step:100,budget:2,bounds:{x:0,y:0,w:1200,h:1200},canStep:()=>true};
test('patrol points are ordered and assigned route is independent from other groups',()=>{
 const routes=collectRoutes([t('2',300,100,2),t('1',100,100,1),t('b',900,900,1,'B')],'x');assert.deepEqual(routes.get('A').map(p=>p.id),['1','2']);
 const a=npc('a',100,100),b=npc('b',500,500,2,'missing');
 const out=planPatrol({...opts,members:[a,b],obstacles:[a,b],routes});assert.equal(out.length,1);assert.deepEqual(out[0].end,{x:300,y:100});assert.equal(out[0].patrolCursor,'1');assert.equal(out[0].adjacent,false);
});
test('route wraps; first waypoint is not bypassed if not already reached',()=>{
 const routes=collectRoutes([t('1',100,100,1),t('2',300,100,2)],'x');const a=npc('a',300,100,2,'A','1');
 const out=planPatrol({...opts,members:[a],obstacles:[a],routes})[0];assert.deepEqual(out.end,{x:100,y:100});assert.equal(out.patrolCursor,'2');assert.equal(out.arrived,true);
});
test('patrol respects closed route and plans only a normal MOVE even if destination is distant',()=>{
 const routes=collectRoutes([t('1',100,100,1),t('2',700,100,2)],'x');const a=npc('a',100,100,2,'A','2');
 const out=planPatrol({...opts,members:[a],obstacles:[a],routes})[0];assert.equal(out.path.length,2);assert.equal(out.arrived,false);assert.equal(out.patrolCursor,'2');
 const blocked=planPatrol({...opts,members:[a],obstacles:[a],routes,canStep:(_t,from,to)=>!(from.x<200&&to.x>=200)&&to.y===100})[0];assert.equal(blocked.path.length,0);assert.equal(blocked.arrived,false);
});
test('empty route names are rejected and missing routes return no movement',()=>{
 assert.throws(()=>routeName('  '));assert.equal(routeName('  Patrol A '),'Patrol A');assert.deepEqual(planPatrol({...opts,members:[npc('a',0,0)],obstacles:[],routes:new Map()}),[]);
});

test('adaptive patrol gives distinct game points to three NPCs; high priority can be displaced by recent observation',async()=>{
 const {planAdaptivePatrol}=await import('../scripts/patrol.mjs');
 const make=(id,x,y,order,weight)=>({...t(id,x,y,order),document:{...t(id,x,y,order).document,getFlag:()=>({route:'A',order,weight})}});
 const routes=collectRoutes([make('exit',200,100,1,5),make('low',100,300,2,1),make('mid',500,100,3,3),make('other',600,300,4,2)],'x');
 const a=npc('a',100,100,2),b=npc('b',100,500,2),c=npc('c',500,500,2);
 const base={...opts,members:[a,b,c],obstacles:[a,b,c],routes,history:{clock:1,visits:{}},tick:5};
 const regular=planAdaptivePatrol(base);assert.equal(new Set(regular.map(p=>p.targetId)).size,3);
 assert.equal(regular[0].pointId,'exit');
 const diverted=planAdaptivePatrol({...base,recent:[{id:'p',x:150,y:350,tick:5}]});
 assert.equal(diverted[0].pointId,'low');
 assert.equal(new Set(diverted.map(p=>p.targetId)).size,3);
 const expired=planAdaptivePatrol({...base,tick:17,recent:[{id:'p',x:150,y:350,tick:5}]});
 assert.equal(expired[0].pointId,'exit');
});

test('automatic route allocation keeps manual assignment, prefers weighted routes and respects available capacity',async()=>{
 const {autoAssignRoutes}=await import('../scripts/patrol.mjs');
 const routes=new Map([['A',[{weight:5}]],['B',[{weight:2},{weight:2}]]]);
 const members=[{id:'a',route:'B'},{id:'b'},{id:'c'},{id:'d',excluded:true},{id:'e',available:false},{id:'f'}];
 const out=autoAssignRoutes(members,routes);
 assert.deepEqual(out,[{id:'b',route:'A'},{id:'c',route:'B'}]);
 assert.ok(out.every(p=>p.id!=='a'&&p.id!=='d'&&p.id!=='e'));
});

test('weight zero points are marked for search but never assigned to routine patrol',async()=>{
 const {patrolWeight,regularRoutes,autoAssignRoutes,planAdaptivePatrol}=await import('../scripts/patrol.mjs');
 assert.equal(patrolWeight(0),0);assert.equal(patrolWeight(undefined),3);
 const points=[{id:'search',weight:0,order:1,point:{x:150,y:150},contains:p=>p.x===150&&p.y===150},{id:'patrol',weight:3,order:2,point:{x:350,y:150},contains:p=>p.x===350&&p.y===150}];
 const routes=new Map([['A',points],['only-search',[points[0]]]]);
 assert.deepEqual([...regularRoutes(routes).keys()],['A']);
 assert.equal(autoAssignRoutes([{id:'b'},{id:'c'}],routes).length,1);
 const a=npc('a',100,100,2);
 assert.equal(planPatrol({...opts,members:[a],obstacles:[a],routes})[0].targetId,'patrol:patrol');
 assert.equal(planAdaptivePatrol({...opts,members:[a],obstacles:[a],routes})[0].targetId,'patrol:patrol');
});

test('random patrol offsets use only reachable cells within the chosen tolerance',()=>{
 const routes=collectRoutes([t('p',400,400,1)],'x'),a=npc('a',100,400,5);
 const base={...opts,members:[a],obstacles:[a],routes,tolerance:1};
 const low=planPatrol({...base,random:()=>0})[0],high=planPatrol({...base,random:()=>.999})[0];
 assert.notDeepEqual(low.end,high.end);
 for(const plan of [low,high]){
   assert.ok(Math.hypot(plan.end.x-400,plan.end.y-400)<=100);
   assert.ok(plan.arrived);
 }
 const exact=planPatrol({...base,tolerance:0,random:()=>.999})[0];assert.deepEqual(exact.end,{x:400,y:400});
});

test('guard assignments use only marked weight-five game tiles, leave search units and respect MOVE',async()=>{
 const {planGuards}=await import('../scripts/patrol.mjs');
 const members=[npc('a',100,100),npc('b',900,100),npc('c',100,900),npc('d',900,900)];
 const points=[...collectRoutes([t('guard',100,100,1),t('far',900,300,2),t('ordinary',100,900,3)],'x').values()].flat();
 points[0].weight=5;points[1].weight=5;points[2].weight=4;
 const guard=planGuards({...opts,members,points,obstacles:members});
 assert.equal(guard.length,2);
 assert.ok(guard.every(p=>p.mode==='guard'&&!p.adjacent&&p.path.length<=p.budget));
 assert.equal(guard[0].id,'a');assert.equal(guard[0].path.length,0);assert.ok(guard[0].arrived);
 assert.ok(guard.some(p=>p.targetId==='guard:far'));
 assert.deepEqual(planGuards({...opts,members:[members[0]],points,obstacles:members}),[]);
});


test('important patrol point retains an assigned RPG unit while other units are available',async()=>{
 const {protectedPatrolIds}=await import('../scripts/patrol.mjs');
 const routes=collectRoutes([t('key',100,100,1,'A'),t('other',300,100,2,'A'),t('normal',400,600,1,'B')],'x');
 routes.get('A')[0].weight=5;routes.get('A')[1].weight=1;
 const fast=npc('fast',100,100,8,'A'),slow=npc('slow',400,600,3,'B');
 assert.deepEqual([...protectedPatrolIds([fast,slow],routes,100)],['fast']);
 const between={...fast,x:300};
 assert.deepEqual([...protectedPatrolIds([between,slow],routes,100)],['fast']);
 const replacement=npc('replacement',100,100,4,'A');
 assert.deepEqual([...protectedPatrolIds([between,replacement,slow],routes,100)],['replacement']);
});

test('ordered patrol skips a shared inaccessible RPG waypoint and uses alternative route points',()=>{
  const routes=collectRoutes([t('blocked',600,100,1),t('near-a',200,300,2),t('near-b',200,600,3),t('near-c',200,900,4)],'x');
  const members=[npc('a',100,300,5,'A','blocked'),npc('b',100,600,5,'A','blocked'),npc('c',100,900,5,'A','blocked')];
  const out=planPatrol({...opts,members,obstacles:members,routes,canStep:(_t,from,to)=>!(from.x<400&&to.x>=400)});
  assert.equal(out.length,3);assert.ok(out.every(p=>p.path.length>0&&p.path.length<=p.budget));assert.equal(new Set(out.map(p=>p.targetId)).size,3);
  assert.ok(out.every(p=>p.targetId!=='patrol:blocked'));
});
test('ordered patrol starting with same reachable cursor distributes token destinations',()=>{
  const routes=collectRoutes([t('first',400,300,1),t('second',400,600,2),t('third',400,900,3)],'x');
  const members=[npc('a',100,300,2,'A','first'),npc('b',100,600,2,'A','first'),npc('c',100,900,2,'A','first')];
  const out=planPatrol({...opts,members,obstacles:members,routes});
  assert.equal(new Set(out.map(p=>p.targetId)).size,3);assert.ok(out.every(p=>p.path.length===2));
});

test('Ordinary region RPG route uses marked/generated regions without Tiles',async()=>{
 const {collectRegionPatrolRoutes,regionPatrolRoute,planPatrol}=await import('../scripts/patrol.mjs');
 const make=(id,name,x,flag)=>({document:{id,name,getFlag:(_ns,k)=>k==='generatedRegion'?flag:undefined},center:{x,y:50},testPoint:p=>p.x>=x-50&&p.x<x+50&&p.y>=0&&p.y<100});
 const routes=collectRegionPatrolRoutes([make('r2','Room B',250,true),make('r1','Room A',50,true),make('other','Unmarked',150,false)],'test');
 assert.equal(routes.get(regionPatrolRoute).length,2);
 const member={id:'npc',name:'NPC',route:regionPatrolRoute,x:0,y:0,w:100,h:100,budget:2};
 const p=planPatrol({members:[member],routes,obstacles:[member],step:100,budget:2,bounds:{x:0,y:0,w:400,h:100},canStep:()=>true,tolerance:0})[0];
 assert.equal(p.targetId,'patrol:region-board:r2');assert.equal(p.targetName,'Room B');assert.equal(p.arrived,true);
});

test('Pending RPG patrol look spends one MOVE in the same budget',async()=>{
 const {planRegionPatrolWithPause,regionPatrolRoute}=await import('../scripts/patrol.mjs');
 const paused={id:'a',name:'A',route:regionPatrolRoute,x:0,y:0,w:100,h:100,budget:3,lookPending:true,rotation:315,cursor:'r'};
 const b={id:'b',name:'B',route:regionPatrolRoute,x:100,y:100,w:100,h:100,budget:3};
 const points=[{id:'room',order:1,weight:3,point:{x:350,y:150},contains:p=>p.x>=300&&p.x<400&&p.y>=100&&p.y<200}];
 const plans=planRegionPatrolWithPause({members:[paused,b],routes:new Map([[regionPatrolRoute,points]]),obstacles:[paused,b],step:100,budget:3,bounds:{x:0,y:0,w:500,h:300},canStep:()=>true});
 const p=plans.find(p=>p.id==='a');assert.ok(p.lookAfterMove);assert.equal(p.rotationAfter,((Math.atan2(-(p.end.x-(p.path.at(-2)??p.start).x),p.end.y-(p.path.at(-2)??p.start).y)*180/Math.PI+90)%360+360)%360);assert.notDeepEqual(p.start,p.end);assert.ok(p.path.length>0);assert.equal(p.lookCost,1);assert.ok(p.path.length+p.lookCost<=3);assert.ok(plans.find(p=>p.id==='b').path.length>0);
});

test('RPG region leg continues inside the room until reaching its interior waypoint',async()=>{
 const {collectRegionPatrolRoutes,regionPatrolRoute,planPatrol}=await import('../scripts/patrol.mjs');
 const room={document:{id:'big',name:'Room',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined},center:{x:450,y:50},testPoint:p=>p.x>=100&&p.x<600&&p.y>=0&&p.y<100};
 const another={document:{id:'next',name:'Next',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined},center:{x:750,y:50},testPoint:p=>p.x>=700&&p.x<800&&p.y>=0&&p.y<100};
 const routes=collectRegionPatrolRoutes([room,another],'test'),first={id:'a',route:regionPatrolRoute,cursor:'region-board:big',x:0,y:0,w:100,h:100,budget:2};
 const make=(member,random=()=>0)=>planPatrol({members:[member],routes,obstacles:[member],step:100,budget:2,bounds:{x:0,y:0,w:900,h:200},canStep:()=>true,random})[0];
 const leg=make(first);assert.equal(leg.path.length,2);assert.equal(leg.arrived,false);assert.equal(leg.patrolCursor,'region-board:big');
 assert.deepEqual(leg.regionWaypointAfter,{id:'region-board:big',x:400,y:0});
 const continuation=make({...first,...leg.end,cursor:leg.patrolCursor,regionWaypoint:leg.regionWaypointAfter},()=>.99);assert.equal(continuation.path.length,2);assert.equal(continuation.arrived,true);assert.equal(continuation.patrolCursor,'region-board:next');
});
test('RPG look pauses require accumulated travel, not each adjacent region arrival',async()=>{
 const {regionLookAfterMove}=await import('../scripts/patrol.mjs');
 const check=(previous,count,arrived,budget=7)=>regionLookAfterMove(previous,{path:Array(count).fill({}),budget,arrived});
 assert.deepEqual(check(0,1,true),{travel:1,pending:false});
 assert.deepEqual(check(1,2,true),{travel:3,pending:false});
 assert.deepEqual(check(3,4,false),{travel:7,pending:false});
 assert.deepEqual(check(7,1,true),{travel:8,pending:true});
 assert.deepEqual(check(0,2,true,2),{travel:2,pending:false});
 assert.deepEqual(check(2,1,true,2),{travel:3,pending:true});
});

test('RPG waypoint selection favors the center but can choose an edge cell, and saved destination is stable',async()=>{
 const {pickPoint}=await import('../scripts/patrol.mjs');
 const token={id:'a',x:0,y:0,w:100,h:100},point={id:'r',regionWaypoint:true,point:{x:350,y:50},contains:p=>p.x>=150&&p.x<=550&&p.y===50};
 const choices=[100,200,300,400,500].map(x=>({x,y:0,path:Array(x/100).fill({})}));
 const first=pickPoint(choices,token,point,100,0,7,()=>0);
 const edge=pickPoint(choices,token,point,100,0,7,()=>.999);
 assert.equal(first.x,300);assert.notEqual(edge.x,first.x);assert.ok(point.contains({x:edge.x+50,y:50}));
 const saved=pickPoint(choices,{...token,regionWaypoint:{id:'r',x:edge.x,y:edge.y}},point,100,0,7,()=>0);
 assert.equal(saved.x,edge.x);
 const distribution=Array.from({length:100},(_,i)=>pickPoint(choices,token,point,100,0,7,()=>i/100).x);
 assert.ok(distribution.filter(x=>x===300).length>distribution.filter(x=>x===100).length);
});

test('Ordinary RPG doorway marker gives an eligible adjacent grid cell a greater selection weight',async()=>{
 const {collectRegionPatrolRoutes,regionPatrolRoute,pickPoint}=await import('../scripts/patrol.mjs');
 const room={document:{id:'r',name:'Room',getFlag:(_ns,k)=>k==='generatedRegion'?true:undefined},center:{x:350,y:50},testPoint:p=>p.x>=150&&p.x<=550&&p.y===50};
 const doors=[{door:1,c:[100,0,100,100]},{door:0,c:[600,0,600,100]}];
 const point=collectRegionPatrolRoutes([room],'test',doors).get(regionPatrolRoute)[0];
 assert.deepEqual(point.doorways,[{x:100,y:50}]);
 const token={id:'a',x:0,y:0,w:100,h:100},choices=[100,200,300,400,500].map(x=>({x,y:0,path:Array(x/100).fill({})}));
 const withDoor=Array.from({length:100},(_,i)=>pickPoint(choices,token,point,100,0,7,()=>i/100).x);
 assert.ok(withDoor.filter(x=>x===100).length>withDoor.filter(x=>x===500).length);
 assert.ok(withDoor.filter(x=>x===300).length>withDoor.filter(x=>x===100).length);
});

test('Two full-budget RPG patrols defer their look and a zero-MOVE NPC cannot rotate',async()=>{
 const {planRegionPatrolWithPause,regionPatrolRoute}=await import('../scripts/patrol.mjs');
 const a={id:'a',route:regionPatrolRoute,cursor:'a-room',x:0,y:0,w:100,h:100,budget:2,lookTravel:1,rotation:0};
 const b={id:'b',route:regionPatrolRoute,cursor:'b-room',x:0,y:200,w:100,h:100,budget:2,lookTravel:1,rotation:90};
 const c={id:'c',route:regionPatrolRoute,cursor:'b-room',x:0,y:400,w:100,h:100,budget:0,lookPending:true,lookTravel:7,rotation:180};
 const points=[{id:'a-room',weight:3,point:{x:250,y:50},contains:p=>p.x===250&&p.y===50},{id:'b-room',weight:3,point:{x:250,y:250},contains:p=>p.x===250&&p.y===250}];
 const plans=planRegionPatrolWithPause({members:[a,b,c],obstacles:[a,b,c],routes:new Map([[regionPatrolRoute,points]]),step:100,budget:2,bounds:{x:0,y:0,w:600,h:600},canStep:()=>true});
 for(const id of ['a','b']){const plan=plans.find(p=>p.id===id);assert.equal(plan.path.length,2);assert.equal(plan.lookAfterMove,undefined);assert.equal(plan.lookDeferred,true);assert.equal(plan.budget,2);}
 const stationary=plans.find(p=>p.id==='c');assert.equal(stationary.path.length,0);assert.equal(stationary.lookAfterMove,undefined);
});


test('A pending RPG glance can spend the sole MOVE without changing cell; zero cannot',async()=>{
 const {planRegionPatrolWithPause,regionPatrolRoute}=await import('../scripts/patrol.mjs');
 const token={id:'a',route:regionPatrolRoute,cursor:'r',x:0,y:0,w:100,h:100,budget:1,lookPending:true,lookTravel:7,rotation:270};
 const point={id:'r',regionWaypoint:true,weight:3,point:{x:350,y:50},contains:p=>p.x===350&&p.y===50};
 const make=member=>planRegionPatrolWithPause({members:[member],obstacles:[member],routes:new Map([[regionPatrolRoute,[point]]]),step:100,budget:1,bounds:{x:0,y:0,w:500,h:100},canStep:()=>true})[0];
 const p=make(token);assert.equal(p.path.length,0);assert.equal(p.lookCost,1);assert.equal(p.rotationAfter,0);assert.equal(p.arrived,false);assert.equal(p.patrolCursor,'r');
 assert.equal(make({...token,budget:0}).lookAfterMove,undefined);
});


test('Region patrol stops before an unlocked RPG door and preserves its selected cell',async()=>{
 const {planPatrol,regionPatrolRoute}=await import('../scripts/patrol.mjs');
 const token={id:'a',route:regionPatrolRoute,cursor:'r',x:0,y:0,w:100,h:100,budget:5};
 const point={id:'r',regionWaypoint:true,weight:3,point:{x:350,y:50},contains:p=>p.x===350&&p.y===50};
 const options={members:[token],obstacles:[token],routes:new Map([[regionPatrolRoute,[point]]]),step:100,budget:5,bounds:{x:0,y:0,w:500,h:100},canStep:()=>true};
 const p=planPatrol({...options,doorAtStep:(_t,from,to)=>from.x===100&&to.x===200?{id:'door'}:null})[0];
 assert.equal(p.doorId,'door');assert.deepEqual(p.doorTo,{x:200,y:0});assert.equal(p.path.length,1);assert.equal(p.end.x,100);assert.equal(p.arrived,false);assert.equal(p.patrolCursor,'r');assert.deepEqual(p.regionWaypointAfter,{id:'r',x:300,y:0});
 const next={...token,...p.end,regionWaypoint:p.regionWaypointAfter};
 const open=planPatrol({...options,members:[next],obstacles:[next]})[0];assert.equal(open.arrived,true);assert.equal(open.end.x,300);
});

test('Automatic fictional region trial picks a different valid waypoint and periodically repeats the reference',async()=>{
 const {pickPoint}=await import('../scripts/patrol.mjs');
 const {patrolTrialSpec}=await import('../scripts/patrol-journal.mjs');
 const point={id:'r',regionWaypoint:true,point:{x:350,y:50},contains:p=>p.x>=150&&p.x<=550&&p.y===50,stamp:['room']};
 const choices=[100,200,300,400,500].map(x=>({x,y:0,path:Array(x/100).fill({})}));
 const token={id:'a',x:0,y:0,w:100,h:100,patrolTrialContext:'map'};
 const stamp=patrolTrialSpec(token,point).stamp;
 const record={stamp,visits:1,best:{x:300,y:0,coverage:7}};
 const trial={...token,patrolTrials:{'patrol:r':record}};
 const p=pickPoint(choices,trial,point,100,0,7,()=>0);
 assert.notEqual(p.x,300);
 assert.ok(choices.includes(p));
 const repeat={...trial,patrolTrials:{'patrol:r':{...record,visits:2}}};
 assert.equal(pickPoint(choices,repeat,point,100,0,7,()=>.999).x,300);
 assert.equal(pickPoint(choices,{...trial,regionWaypoint:{id:'r',x:400,y:0}},point,100,0,7,()=>0).x,400);
 assert.equal(pickPoint(choices,{...trial,patrolTrialContext:'different-map'},point,100,0,7,()=>0).x,300);
});

test('Shared fictional game waypoint is eligible only with same scene stamp and reachable cell; personal reference wins',async()=>{
 const {pickPoint}=await import('../scripts/patrol.mjs');
 const {patrolTrialSpec}=await import('../scripts/patrol-journal.mjs');
 const point={id:'r',regionWaypoint:true,point:{x:350,y:50},contains:p=>p.x>=150&&p.x<=550&&p.y===50,stamp:['room']};
 const choices=[100,200,300,400,500].map(x=>({x,y:0,path:Array(x/100).fill({})}));
 const token={id:'new',x:0,y:0,w:100,h:100,patrolTrialContext:'own-config',patrolBoardContext:'board'};
 const spec=patrolTrialSpec(token,point);
 const peer={stamp:'different-vision',boardStamp:spec.boardStamp,best:{x:500,y:0,coverage:15,at:'newer'},visits:1};
 const shared={...token,patrolSharedMembers:{peer:{name:'Guide',trials:{'patrol:r':peer}}}};
 assert.equal(pickPoint(choices,shared,point,100,0,7,()=>0).x,500);
 assert.equal(pickPoint(choices.filter(c=>c.x!==500),shared,point,100,0,7,()=>0).x,300);
 assert.equal(pickPoint(choices,{...shared,patrolBoardContext:'edited-board'},point,100,0,7,()=>0).x,300);
 const own={...shared,patrolTrials:{'patrol:r':{stamp:spec.stamp,best:{x:200,y:0,coverage:3},visits:2}}};
 assert.equal(pickPoint(choices,own,point,100,0,7,()=>0).x,200);
 const legacy={...token,patrolSharedMembers:{peer:{name:'Guide',trials:{'patrol:r':{stamp:spec.stamp,best:peer.best}}}}};
 assert.equal(pickPoint(choices,legacy,point,100,0,7,()=>0).x,500);
});
