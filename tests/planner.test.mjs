import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planHorde, overlaps, intersectsCover, shortestPaths} from '../scripts/planner.mjs';
const r=(id,x,y,w=100,h=100)=>({id,name:id,x,y,w,h});
const base=({members=[r('a',100,300)],targets=[r('p',700,300)],obstacles=[],covers=[],budget=4,mode='rush',canStep=()=>true,canReach=()=>true,priorityId=null,distribution='balanced',canHide=()=>false,zones=[]}={}) => planHorde({members,targets,obstacles:[...members,...targets,...obstacles,...covers],covers,step:100,budget,mode,bounds:{x:0,y:0,w:1200,h:1200},canStep,canReach,priorityId,distribution,canHide,zones});
test('paths never exceed budget; cardinal shifts',()=>{const out=base()[0];assert.equal(out.path.length,4);let p=out.start;for(const q of out.path){assert.equal(Math.abs(p.x-q.x)+Math.abs(p.y-q.y),100);p=q;}assert.equal(out.end.x,500);});
test('horde keeps positions distinct',()=>{const members=[r('a',100,300),r('b',100,400),r('c',200,300)];const out=base({members,targets:[r('p',400,300)],budget:5});const ends=out.map(p=>r(p.id,p.end.x,p.end.y));for(let i=0;i<ends.length;i++)for(let j=i+1;j<ends.length;j++)assert.equal(overlaps(ends[i],ends[j]),false);assert.ok(out.some(p=>p.adjacent));});
test('walls are respected; go around a barrier',()=>{const canStep=(t,a,b)=>!(a.x===200&&b.x===300&&a.y===300&&b.y===300);const out=base({budget:5,canStep})[0];let a=out.start;for(const b of out.path){assert.ok(canStep(null,a,b));a=b;}assert.ok(out.path.some(p=>p.y!==300));});
test('covered position can be used without standing inside cover',()=>{const cover=r('table',400,400);const out=base({members:[r('a',200,400)],targets:[r('p',700,400)],covers:[cover],mode:'cover',budget:1})[0];assert.equal(out.coverName,'table');assert.equal(overlaps(r('a',out.end.x,out.end.y),cover),false);});
test('does not classify a nearby but wall-blocked token as ready',()=>{const out=base({members:[r('a',100,100)],targets:[r('p',200,100)],budget:1,canReach:()=>false})[0];assert.equal(out.adjacent,false);});
test('cover intersection, tangent and no cover cases',()=>{assert.equal(intersectsCover({x:0,y:50},{x:200,y:50},r('c',75,0,50,100)),true);assert.equal(intersectsCover({x:0,y:0},{x:200,y:0},r('c',75,0,50,100)),false);assert.equal(intersectsCover({x:0,y:0},{x:200,y:0},r('c',75,50,50,100)),false);});
test('empty group or targets',()=>{assert.deepEqual(base({targets:[]}),[]);assert.deepEqual(base({members:[]}),[]);});
test('bounds and invalid movement budget',()=>{assert.throws(()=>base({budget:25}));const out=shortestPaths({x:0,y:0},100,2,(_,p)=>p.x>=0&&p.y>=0);assert.ok(out.every(p=>p.x>=0&&p.y>=0));});

test('individual MOVE budgets including zero',()=>{const out=base({members:[{...r('a',100,300),budget:1},{...r('b',100,400),budget:0},{...r('c',100,500),budget:5}],budget:4});assert.equal(out.find(p=>p.id==='a').path.length,1);assert.equal(out.find(p=>p.id==='b').path.length,0);assert.ok(out.find(p=>p.id==='c').path.length<=5);});

test('table cover is traversable; an actual wall still blocks the route',()=>{
  const cover=r('table',200,300); const members=[r('a',100,300)],targets=[r('p',400,300)];
  const out=base({members,targets,covers:[cover],budget:2})[0];
  assert.deepEqual(out.path,[{x:200,y:300},{x:300,y:300}]);
  const blocked=base({members,targets,covers:[cover],budget:2,canStep:(_t,a,b)=>!(a.x===100&&b.x===200&&a.y===300&&b.y===300)})[0];
  assert.ok(!blocked.path.some(p=>p.x===200&&p.y===300));
});
test('balanced allocation avoids a single target for a six-NPC group',()=>{
  const members=[r('a',100,100),r('b',100,200),r('c',100,300),r('d',100,400),r('e',100,500),r('f',100,600)];
  const targets=[r('p1',600,100),r('p2',600,350),r('p3',600,600)];
  const out=base({members,targets,budget:3});const counts=Object.fromEntries(targets.map(t=>[t.id,out.filter(p=>p.targetId===t.id).length]));
  assert.deepEqual(counts,{p1:2,p2:2,p3:2});
});
test('priority receives higher quota and preference without selecting everyone',()=>{
  const members=[r('a',100,100),r('b',100,200),r('c',100,300),r('d',100,400),r('e',100,500),r('f',100,600)];
  const targets=[r('p1',600,100),r('p2',600,350),r('p3',600,600)];
  const out=base({members,targets,budget:3,priorityId:'p2'});
  const n=out.filter(p=>p.targetId==='p2').length;
  assert.ok(n>=2 && n<=3);assert.ok(out.some(p=>p.targetId!=='p2'));
});

test('NPCs in one line disperse into approach sectors instead of queueing',()=>{
  const members=[r('a',400,500),r('b',300,500),r('c',200,500),r('d',100,500)];
  const target=r('p',700,500);
  const out=base({members,targets:[target],budget:5});
  assert.ok(out.some(p=>p.end.y<500));assert.ok(out.some(p=>p.end.y>500));
  assert.equal(out.filter(p=>p.adjacent).length,2);
  const wider=base({members,targets:[target],budget:6});
  assert.equal(wider.filter(p=>p.adjacent).length,3);
});


test('charge uses twice the individual MOVE, and only marks a nearby valid target for attack',()=>{
  const members=[{...r('a',100,300),budget:3}],targets=[r('p',700,300)];
  const normal=base({members,targets,budget:3})[0];
  const charge=base({members,targets,budget:3,mode:'charge'})[0];
  assert.equal(normal.budget,3);assert.equal(normal.adjacent,false);
  assert.equal(charge.budget,6);assert.equal(charge.adjacent,true);assert.equal(charge.mode,'charge');
  assert.ok(charge.path.length<=6);
});
test('retreat doubles MOVE, chooses distance, never offers melee action',()=>{
  const members=[{...r('a',500,500),budget:2}],targets=[r('p',600,500)];
  const out=base({members,targets,mode:'retreat'})[0];
  assert.equal(out.budget,4);assert.equal(out.path.length,4);assert.ok(out.end.x<500);assert.equal(out.adjacent,false);assert.equal(out.mode,'retreat');assert.equal(out.hidden,false);
});
test('retreat prefers actual sight-blocked destinations over farther exposed squares',()=>{
  const members=[r('a',400,400)],targets=[r('p',500,400),r('q',400,700)];
  const out=base({members,targets,budget:2,mode:'retreat',canHide:(_token,rect,_threat)=>rect.x===400&&rect.y===200})[0];
  assert.equal(out.hidden,true);assert.deepEqual(out.end,{x:400,y:200});
  const blocked=base({members,targets,budget:2,mode:'retreat',canHide:(_t,rect)=>rect.x===400&&rect.y===200,canStep:(_t,a,b)=>b.y!==200})[0];
  assert.equal(blocked.hidden,false);assert.notEqual(blocked.end.y,200);
});
test('retreat moves farthest NPC first to clear the way and keeps ending squares distinct',()=>{
  const members=[r('a',600,500),r('b',500,500)],targets=[r('p',700,500)];
  const out=base({members,targets,budget:2,mode:'retreat',canStep:(_t,_a,b)=>b.y===500});
  assert.equal(out[0].id,'b');assert.equal(out[0].end.x,100);assert.equal(out[1].end.x,200);
});


const zone=(id,kind,x,y,w=100,h=100)=>({id,name:id,kind,contains:p=>p.x>=x&&p.x<x+w&&p.y>=y&&p.y<y+h});
test('retreat plans two turns toward an exit, moves only current budget, and can continue without visible threats',()=>{
  const members=[r('a',100,500)],targets=[r('p',100,600)],zones=[zone('exit','exit',700,500),zone('room','room',300,500)];
  const out=base({members,targets,zones,budget:2,mode:'retreat'})[0];
  assert.equal(out.targetId,'exit');assert.equal(out.path.length,4);assert.deepEqual(out.end,{x:500,y:500});assert.equal(out.arrived,false);
  const next=base({members:[r('a',out.end.x,out.end.y)],targets:[],zones,budget:2,mode:'retreat'})[0];
  assert.equal(next.targetId,'exit');assert.equal(next.arrived,true);assert.equal(next.path.length,2);
});
test('unreachable exit falls back to reachable marked shelter, then to normal retreat',()=>{
  const members=[r('a',100,500)],targets=[r('p',100,600)],zones=[zone('exit','exit',700,500),zone('room','room',300,500)];
  const out=base({members,targets,zones,budget:2,mode:'retreat',canStep:(_t,_a,b)=>b.x<500})[0];assert.equal(out.targetId,'room');assert.equal(out.arrived,true);
  const fallback=base({members,targets,zones,budget:2,mode:'retreat',canStep:(_t,_a,b)=>b.x<300})[0];assert.equal(fallback.zone,null);assert.equal(fallback.mode,'retreat');assert.ok(fallback.path.length<=4);
});

test('lower risk room is preferred over an equally reachable high risk retreat tile',()=>{
 const rooms=[{...zone('exit','exit',500,500),risk:25},{...zone('room','room',100,800),risk:3}];
 const out=base({members:[r('a',100,500)],targets:[r('p',100,600)],zones:rooms,budget:3,mode:'retreat'})[0];
 assert.equal(out.targetId,'room');assert.equal(out.zoneRisk,3);
});
test('threat score changes target preference without changing baseline movement budget',()=>{
 const targets=[{...r('weak',500,400),threat:3},{...r('strong',500,600),threat:20}];
 const out=base({members:[r('a',100,500)],targets,budget:3})[0];assert.equal(out.targetId,'strong');assert.equal(out.budget,3);
});

test('visible target across a blocking window uses a walkable detour, not false adjacency',async()=>{
 const {planSearch,planHorde}=await import('../scripts/planner.mjs');
 const {crossesSegment}=await import('../scripts/doors.mjs');
 const npc={id:'a',name:'NPC',x:100,y:100,w:100,h:100,budget:2};
 const target={id:'p',name:'PC',x:200,y:100,w:100,h:100};
 const wall=[200,0,200,400];
 const canStep=(_token,from,to)=>!crossesSegment({x:from.x+50,y:from.y+50},{x:to.x+50,y:to.y+50},wall);
 const common={members:[npc],obstacles:[npc,target],step:100,budget:2,bounds:{x:0,y:0,w:600,h:700},canStep};
 const search=planSearch({...common,goals:[target],investigate:true,canContact:canStep})[0];
 assert.equal(search.arrived,false);
 assert.equal(search.path.length,2);
 assert.ok(search.end.y>npc.y); // toward the actual opening even though farther in a straight line
 const attack=planHorde({...common,targets:[target],covers:[],mode:'rush',canReach:canStep})[0];
 assert.equal(attack.adjacent,false);
 assert.equal(attack.path.length,2);
 assert.ok(attack.end.y>npc.y);
});

test('blocked contact beyond the local wall uses an accessible nearby square when all exact contact squares are occupied',async()=>{
 const {crossesSegment}=await import('../scripts/doors.mjs');
 const npc=r('a',100,200),target=r('p',200,200);
 const wall=[200,0,200,500];
 const canStep=(_token,from,to)=>!crossesSegment({x:from.x+50,y:from.y+50},{x:to.x+50,y:to.y+50},wall);
 // Wszystkie bezpośrednio przylegające pola po drugiej stronie są zajęte.
 const obstacles=[r('occupied-n',200,100),r('occupied-e',300,200),r('occupied-s',200,300)];
 const out=base({members:[npc],targets:[target],obstacles,budget:2,canStep,canReach:canStep})[0];
 assert.equal(out.adjacent,false);
 assert.equal(out.path.length,2);
 assert.ok(out.end.y>npc.y);
});
test('movement report distinguishes a blocked starting square from an unreachable destination',()=>{
 const root=base({budget:5,canStep:()=>false,canReach:()=>false})[0];
 assert.equal(root.blocked,'Brak wolnego pola');
 const wall=base({members:[r('a',100,300)],targets:[r('p',300,300)],budget:5,
  canStep:(_t,_a,b)=>b.x<200,canReach:()=>false})[0];
 assert.equal(wall.blocked,'Brak dojścia');
});

test('MOVE 5 can find a game-map doorway more than 25 squares away, without exceeding current MOVE',async()=>{
 const {crossesSegment}=await import('../scripts/doors.mjs');
 const npc=r('a',100,100),target=r('p',200,100),step=100;
 const wall=[200,0,200,2700];
 const canStep=(_token,from,to)=>!crossesSegment({x:from.x+50,y:from.y+50},{x:to.x+50,y:to.y+50},wall);
 const result=planHorde({members:[npc],targets:[target],obstacles:[npc,target],covers:[],step,budget:5,mode:'rush',
  bounds:{x:0,y:0,w:400,h:3000},canStep,canReach:canStep})[0];
 assert.equal(result.path.length,5);
 assert.equal(result.end.y,600);
 assert.equal(result.adjacent,false);
});
test('a temporarily occupied path allows movement toward a game doorway but never through an occupied square',async()=>{
 const {crossesSegment}=await import('../scripts/doors.mjs');
 const npc=r('a',100,100),target=r('p',200,100),step=100;
 const wall=[200,0,200,600];
 const canStep=(_token,from,to)=>!crossesSegment({x:from.x+50,y:from.y+50},{x:to.x+50,y:to.y+50},wall);
 const blockers=[r('occupied-1',200,300),r('occupied-2',300,300)];
 const params={members:[npc],targets:[target],obstacles:[npc,target,...blockers],covers:[],step,budget:5,mode:'rush',
  bounds:{x:0,y:0,w:400,h:800},canStep,canReach:canStep};
 const first=planHorde(params)[0];
 assert.equal(first.path.length,5);
 assert.ok(first.queued);
 assert.equal(first.adjacent,false);
 assert.equal(first.end.y,600);
 const moved={...npc,...first.end};
 const second=planHorde({...params,members:[moved],obstacles:[moved,target,...blockers]})[0];
 assert.ok(second.path.length>0&&second.path.length<=5);
 for(const q of second.path)assert.ok(blockers.every(b=>!overlaps({...npc,...q},b)));
 assert.equal(second.adjacent,false);
});


test('group step moves independent tokens together without entering another occupied field',async()=>{
 const {selectStepBatch}=await import('../scripts/planner.mjs');
 const a=r('a',100,100),b=r('b',100,300);
 const plans=[{id:'a',path:[{x:200,y:100},{x:300,y:100}]},{id:'b',path:[{x:200,y:300},{x:300,y:300}]}];
 const out=selectStepBatch({plans,indices:new Map(),positions:[a,b]});
 assert.equal(out.length,2);
 assert.deepEqual(out.map(q=>q.to),[{x:200,y:100},{x:200,y:300}]);
});
test('single-width path waits for the leading token and reserves its remaining planned squares',async()=>{
 const {selectStepBatch}=await import('../scripts/planner.mjs');
 const a=r('a',200,100),b=r('b',100,100);
 const plans=[{id:'a',path:[{x:300,y:100},{x:400,y:100}]},{id:'b',path:[{x:200,y:100},{x:300,y:100}]}];
 const first=selectStepBatch({plans,indices:new Map(),positions:[a,b]});
 assert.deepEqual(first.map(q=>q.id),['a']);
 const second=selectStepBatch({plans,indices:new Map([['a',1]]),positions:[{...a,x:300},b]});
 assert.deepEqual(second.map(q=>q.id),['a','b']);
 const collision=selectStepBatch({plans,indices:new Map(),positions:[a,b],canStep:()=>false});
 assert.deepEqual(collision,[]);
});
test('a later token cannot claim a field reserved for an earlier token or exchange occupied positions',async()=>{
 const {selectStepBatch}=await import('../scripts/planner.mjs');
 const a=r('a',100,100),b=r('b',200,300);
 const plans=[{id:'a',path:[{x:200,y:100},{x:200,y:200}]},{id:'b',path:[{x:200,y:200}]}];
 assert.deepEqual(selectStepBatch({plans,indices:new Map(),positions:[a,b]}).map(p=>p.id),['a']);
 const swap=[{id:'a',path:[{x:200,y:100}]},{id:'b',path:[{x:100,y:100}]}];
 assert.deepEqual(selectStepBatch({plans:swap,indices:new Map(),positions:[a,{...b,y:100}]}),[]);
});


test('fictional distraction uses an accessible RPG tile and proposes only one NPC, within MOVE',async()=>{
 const {planNoise}=await import('../scripts/planner.mjs');
 const a=r('a',100,100),b=r('b',900,900),noise=r('event',400,100);
 const out=planNoise({members:[a,b],noise,obstacles:[a,b],step:100,budget:2,bounds:{x:0,y:0,w:1200,h:1200},canStep:()=>true});
 assert.equal(out.length,1);assert.equal(out[0].id,'a');assert.ok(out[0].noise);
 assert.equal(out[0].path.length,2);assert.equal(out[0].adjacent,false);
});


test('fictional event keeps a previously assigned investigator until completion',async()=>{
 const {planNoise}=await import('../scripts/planner.mjs');
 const a=r('a',100,100),b=r('b',600,100),noise={...r('event',700,100),responder:'a'};
 const out=planNoise({members:[a,b],noise,obstacles:[a,b],step:100,budget:2,bounds:{x:0,y:0,w:1200,h:1200},canStep:()=>true});
 assert.equal(out.length,1);assert.equal(out[0].id,'a');assert.ok(out[0].noise);
});


test('fictional event prioritizes available MOVE then shortest walkable route and keeps a current assignment',async()=>{
 const {planNoise}=await import('../scripts/planner.mjs');
 const slow={...r('slow',400,100),budget:2},fast={...r('fast',100,700),budget:6},near={...r('near',400,300),budget:6};
 const noise=r('event',600,100),bounds={x:0,y:0,w:1200,h:1200};
 const base={noise,step:100,budget:4,bounds,canStep:()=>true};
 const run=(members, extra={})=>planNoise({...base,members,obstacles:members,...extra})[0];
 assert.equal(run([slow,fast]).id,'fast');
 assert.equal(run([slow,fast,near]).id,'near');
 assert.equal(run([slow,fast],{canStep:t=>t.id!=='fast'}).id,'slow');
 assert.equal(run([slow,fast],{noise:{...noise,responder:'slow'}}).id,'slow');
});


test('basic RPG event assignment prioritizes accessible route distance instead of MOVE',async()=>{
 const {planNoise}=await import('../scripts/planner.mjs');
 const near={...r('near',400,100),budget:2},far={...r('far',100,700),budget:6},noise=r('event',600,100);
 const out=planNoise({members:[near,far],noise,obstacles:[near,far],step:100,budget:4,bounds:{x:0,y:0,w:1200,h:1200},canStep:()=>true,prioritizeMove:false});
 assert.equal(out[0].id,'near');
});
