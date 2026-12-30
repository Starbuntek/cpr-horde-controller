import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pointInTile,collectZones,usableZones} from '../scripts/zones.mjs';
test('tile geometry respects tile position, size and rotation',()=>{
 const t={x:100,y:100,width:200,height:100,rotation:0};assert.ok(pointInTile({x:110,y:110},t));assert.equal(pointInTile({x:200,y:90},t),false);
 t.rotation=90;assert.ok(pointInTile({x:200,y:70},t));assert.equal(pointInTile({x:110,y:110},t),false);
});
test('flagged tiles and region boundaries are recognized, occupied regions are not available',()=>{
 const t={id:'a',document:{id:'a',x:0,y:0,width:100,height:100,rotation:0,texture:{src:'path/exit.png'},getFlag:()=> 'exit'}};
 const r={id:'b',document:{id:'b',name:'Pokój',getFlag:()=> 'room'},testPoint:(p,e)=>p.x>100&&p.x<200&&e===0};
 const ignored={id:'c',document:{getFlag:()=>undefined}};
 const zones=collectZones({tiles:[t,ignored],regions:[r],namespace:'x'});assert.equal(zones.length,2);assert.equal(zones[0].name,'Odwrót: exit');
 assert.deepEqual(usableZones(zones,[{point:{x:150,y:50},elevation:0}]).map(z=>z.id),['tile:a']);
 assert.equal(usableZones(zones,[]).length,2);
});
