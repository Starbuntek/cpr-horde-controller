import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mapBoundaries,partitionMap,proposedRegionDocuments,regionRecommended} from '../scripts/map-regions.mjs';
const bounds={x:100,y:200,width:600,height:400};
const walls=[{move:20,c:[400,200,400,320]}, {door:1,ds:1,c:[400,320,400,440]}, {move:20,c:[400,440,400,600]}];
test('native grid map geometry splits along walls and open doors; offset and area are preserved',()=>{
 const segments=mapBoundaries(walls);
 const r=partitionMap({bounds,step:50,segments});
 assert.equal(r.regions.length,2);
 assert.equal(r.regions.reduce((n,r)=>n+r.area,0),bounds.width*bounds.height);
 assert.equal(r.regions[0].shapes[0].x,100);
 assert.equal(r.regions[1].shapes[0].x,400);
 assert.deepEqual(mapBoundaries(walls.map(w=>({...w,ds:0}))),segments);
 assert.equal(partitionMap({bounds,step:50,segments:mapBoundaries(walls.filter(w=>!w.door))}).regions.length,1);
});
test('enclosed RPG map region is separated from outside, overlap is not creatable, native Region shapes use no gameplay flags',()=>{
 const room=[[200,300,450,300],[450,300,450,500],[450,500,200,500],[200,500,200,300]];
 const p=partitionMap({bounds,step:50,segments:room,existing:[p=>p.x<200]});
 assert.equal(p.regions.length,2);
 const inside=p.regions.find(r=>!r.edge),outside=p.regions.find(r=>r.edge);
 assert.equal(inside.area,250*200);assert.equal(outside.overlap,true);
 assert.throws(()=>proposedRegionDocuments(p,[outside.id]),/pokrywa/);
 const [doc]=proposedRegionDocuments(p,[inside.id],['Auto R'+inside.id]);
 assert.equal(doc.name,'Auto R'+inside.id+' (2)');assert.equal(doc.shapes[0].type,'rectangle');
 assert.deepEqual(doc.behaviors,[]);assert.deepEqual(doc.flags,{'cpr-horde-controller':{generatedRegion:true}});
 assert.throws(()=>proposedRegionDocuments(p,[99]),/Nieaktualny/);
});
test('diagonal barrier results are bounded and non-overlapping; large and empty map rejected',()=>{
 const p=partitionMap({bounds:{x:0,y:0,width:400,height:400},step:25,segments:[[0,0,400,400]]});
 assert.equal(p.regions.length,2);assert.ok(p.regions.every(r=>r.shapes.length>1));
 assert.ok(p.regions.reduce((n,r)=>n+r.area,0)<=160000);
 assert.throws(()=>partitionMap({bounds:{x:0,y:0,width:10000,height:10000},step:1,segments:[[0,0,100,100]]}),/za duża/);
 assert.throws(()=>partitionMap({bounds,step:50,segments:[]}),/Brak ścian/);
});

import {previewMapRegions,createMapRegions} from '../scripts/region-editor.mjs';
test('GM editor adapter previews read-only, writes only approved native Regions, and rejects stale geometry or non-GM',async()=>{
 const room=[[200,300,450,300],[450,300,450,500],[450,500,200,500],[200,500,200,300]];
 let writes=[];
 const scene={id:'synthetic',grid:{type:1},walls:room.map(c=>({c,move:20})),regions:{contents:[]},
    createEmbeddedDocuments:async(kind,docs)=>{writes.push({kind,docs});return docs;}};
 globalThis.game={user:{isGM:true}};
 globalThis.CONST={GRID_TYPES:{SQUARE:1}};
 globalThis.canvas={ready:true,scene,grid:{size:100},dimensions:{sceneRect:bounds},regions:{placeables:[]}};
 const p=previewMapRegions(2);
 assert.equal(writes.length,0);const inside=p.regions.find(r=>!r.edge);
 assert.ok(inside);
 // User-supplied preview shapes are never trusted.
 inside.shapes=[{x:-90000}];
 const created=await createMapRegions(p,[inside.id]);
 assert.equal(writes.length,1);assert.equal(writes[0].kind,'Region');assert.equal(created[0].shapes[0].x,200);
 assert.equal(created[0].flags['cpr-horde-controller'].retreatZone,undefined);
 scene.walls.push({move:20,c:[200,400,450,400]});
 await assert.rejects(createMapRegions(p,[inside.id]),/zmieniły/);assert.equal(writes.length,1);
 game.user.isGM=false;assert.throws(()=>previewMapRegions(2),/Tylko MG/);
 await assert.rejects(createMapRegions(p,[inside.id]),/Tylko MG/);
});

test('closed furniture outline is not recommended even above minimum area; marked doorway preserves room classification across sampling resolutions',()=>{
 const bounds={x:0,y:0,width:900,height:600};
 const door=[100,200,100,300];
 const room=[[100,100,400,100],[400,100,400,400],[400,400,100,400],[100,400,100,300],door,[100,200,100,100]];
 const table=[[550,150,850,150],[850,150,850,450],[850,450,550,450],[550,450,550,150]];
 for(const step of [50,100]){
  const p=partitionMap({bounds,step,segments:[...room,...table],doorSegments:[door]});
  const interior=p.regions.filter(r=>!r.edge);
  assert.equal(interior.length,2);
  assert.equal(interior.filter(r=>regionRecommended(r,100)).length,1);
  const fixture=interior.find(r=>!r.hasDoor);
  assert.ok(fixture.area/(100**2)>=4);
  assert.equal(regionRecommended(fixture,100),false);
  assert.equal(regionRecommended(fixture,100,{minimum:4,requireDoor:false}),true);
 }
});
