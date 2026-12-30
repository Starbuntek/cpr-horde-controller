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
