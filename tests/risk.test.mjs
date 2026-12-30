import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessRisk,threatValue} from '../scripts/risk.mjs';
const z=(id,x,y,w=100,h=100,kind='room')=>({id,name:id,kind,bounds:{x,y,width:w,height:h},contains:p=>p.x>=x&&p.x<x+w&&p.y>=y&&p.y<y+h});
const t=(x,y,threat)=>({point:{x,y},elevation:0,threat});
test('direct threat sums the actual ratings of detected targets in a region',()=>{
 const hall=z('hall',0,0,500,500,'area');const risks=assessRisk([hall],[t(100,100,20),t(200,100,3),t(300,100,7)],{expected:4,radius:12,step:100});
 assert.equal(risks.missing,1);assert.equal(risks.zones[0].direct,30);assert.equal(risks.zones[0].visibleCount,3);assert.equal(risks.zones[0].blocked,true);
});
test('missing sixth player increases estimated risk near the observed group, not far-away rooms',()=>{
 const known=[t(50,50,20),t(150,50,3),t(250,50,10),t(350,50,10),t(450,50,10)];
 const near=z('near',500,100),far=z('far',2200,100);
 const result=assessRisk([near,far],known,{expected:6,radius:12,step:100});
 assert.equal(result.seen,5);assert.equal(result.missing,1);assert.equal(result.zones[0].status,'potential');assert.ok(result.zones[0].risk>result.zones[1].risk);assert.equal(result.zones[1].status,'lower');
 const allSeen=assessRisk([near],known,{expected:5,radius:12,step:100});assert.equal(allSeen.zones[0].status,'near');assert.ok(allSeen.zones[0].risk<result.zones[0].risk);
});
test('no detected targets means unknown, not guaranteed safety; score bounds',()=>{
 const a=assessRisk([z('a',100,100)],[],{expected:6,radius:12,step:100});assert.equal(a.zones[0].status,'unknown');assert.equal(a.zones[0].missing,6);assert.equal(a.zones[0].direct,0);
 assert.equal(threatValue(20),20);assert.equal(threatValue(3),3);assert.equal(threatValue(undefined),10);assert.equal(threatValue(150),100);assert.equal(threatValue(-1),0);
});
