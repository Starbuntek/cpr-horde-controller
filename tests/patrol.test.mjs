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

test('Optional RPG patrol pause turns a token one step in place and leaves other tokens on routine route',async()=>{
 const {planRegionPatrolWithPause,regionPatrolRoute}=await import('../scripts/patrol.mjs');
 const paused={id:'a',name:'A',route:regionPatrolRoute,x:0,y:0,w:100,h:100,budget:3,lookPending:true,rotation:315,cursor:'r'};
 const b={id:'b',name:'B',route:regionPatrolRoute,x:100,y:100,w:100,h:100,budget:3};
 const points=[{id:'room',order:1,weight:3,point:{x:350,y:150},contains:p=>p.x>=300&&p.x<400&&p.y>=100&&p.y<200}];
 const plans=planRegionPatrolWithPause({members:[paused,b],routes:new Map([[regionPatrolRoute,points]]),obstacles:[paused,b],step:100,budget:3,bounds:{x:0,y:0,w:500,h:300},canStep:()=>true});
 const p=plans.find(p=>p.id==='a');assert.ok(p.lookPause);assert.equal(p.rotationAfter,45);assert.deepEqual(p.start,p.end);assert.equal(p.path.length,0);assert.equal(plans.find(p=>p.id==='b').path.length,2);
});
