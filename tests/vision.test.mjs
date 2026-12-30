import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createObserver,sharedSight,rangeInPixels} from '../scripts/vision.mjs';
const token=(id,x,y,sight={enabled:true,range:5,angle:90},rotation=90)=>({id,name:id,document:{sight,rotation},getCenterPoint:()=>({x,y})});
test('sight range is a hard limit in scene units',()=>{
  assert.equal(rangeInPixels(15,100,5,1000),300);
  assert.equal(rangeInPixels(null,100,5,1000),1000);
  assert.equal(rangeInPixels(0,100,5,1000),0);
});
test('native sight polygon receives angle, rotation and range; walls can exclude targets',()=>{
  let cfg;const backend={create:(_origin,config)=>(cfg=config,{contains:(x,y)=>x<200&&y>0})};
  const observer=createObserver({token:token('o',0,0),gridSize:100,gridDistance:2,sceneDiameter:1200,backend});
  assert.equal(cfg.type,'sight');assert.equal(cfg.angle,90);assert.equal(cfg.rotation,90);assert.equal(cfg.radius,250);
  assert.equal(observer.sees(token('p',100,20)),true);
  assert.equal(observer.sees(token('p',210,20)),false); // polygon blocks
  assert.equal(observer.sees(token('p',100,300)),false); // range blocks
});
test('disabled and missing backend fail closed',()=>{
  const backend={create:()=>({contains:()=>true})}; const make=t=>createObserver({token:t,gridSize:100,gridDistance:2,sceneDiameter:1200,backend});
  assert.equal(make(token('a',0,0,{enabled:false,range:5})),null);
  assert.throws(()=>createObserver({token:token('c',0,0),gridSize:100,gridDistance:2,sceneDiameter:1200}),/widoczności/);
});
test('one observer reveals target to the collective, none reveals nobody',()=>{
  const targets=[token('p',10,10),token('q',30,20)];
  const out=sharedSight(targets,[{id:'a',name:'A',sees:()=>false},{id:'camera',name:'Kamera',sees:t=>t.id==='q'}]);
  assert.deepEqual(out.get('p'),[]);assert.deepEqual(out.get('q'),[{id:'camera',name:'Kamera'}]);
});

test('range zero is ordinary light-only vision, not a disabled observer',()=>{
  const backend={create:(_o,c)=>({contains:(x,y)=>x<200})};
  const eye=createObserver({token:token('o',0,0,{enabled:true,range:0,angle:360}),gridSize:100,gridDistance:2,sceneDiameter:1200,backend,isLit:t=>t.id!=='dark'});
  assert.equal(eye.lightOnly,true);
  assert.equal(eye.sees(token('lit',100,20)),true);
  assert.equal(eye.sees(token('dark',100,20)),false);
  assert.equal(eye.sees(token('blocked',250,20)),false);
});
test('explicit light perception range and disabled light perception are respected',()=>{
  const t=token('o',0,0,{enabled:true,range:0,angle:360});
  t.document.detectionModes=[{id:'lightPerception',enabled:true,range:4}];
  const opts={token:t,gridSize:100,gridDistance:2,sceneDiameter:1200,backend:{create:()=>({contains:()=>true})},isLit:()=>true};
  assert.equal(createObserver(opts).sees(token('lit',190,0)),true);
  assert.equal(createObserver(opts).sees(token('far',210,0)),false);
  t.document.detectionModes[0].enabled=false;
  assert.equal(createObserver(opts),null);
});

test('partial token exposure at a diagonal wall counts as visible',async()=>{
  const {tokenSamples,fullyOutsideSight}=await import('../scripts/vision.mjs');
  const t=token('p',100,100);t.getSize=()=>({width:100,height:100});
  const polygon={contains:(x,y)=>x+y>220}; // center hidden; upper edge exposed
  assert.equal(polygon.contains(100,100),false);
  assert.equal(tokenSamples(t).length,17);
  assert.equal(fullyOutsideSight(t,undefined,polygon),false);
  assert.equal(fullyOutsideSight(t,undefined,{contains:(x,y)=>x+y>300}),true);
  const eye=createObserver({token:token('o',0,0,{enabled:true,range:null,angle:360}),gridSize:100,gridDistance:2,sceneDiameter:1200,backend:{create:()=>polygon}});
  assert.equal(eye.sees(t),true);
});
test('partial target visibility requires the same visible sample to be illuminated',()=>{
  const t=token('p',100,100);t.getSize=()=>({width:100,height:100});
  const eye=createObserver({token:token('o',0,0,{enabled:true,range:0,angle:360}),gridSize:100,gridDistance:2,sceneDiameter:1200,backend:{create:()=>({contains:x=>x>110})},isLit:(_t,p)=>p.x<100});
  assert.equal(eye.sees(t),false);
});
