import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nativeQueueItems,normalizeQueue,executeNativeQueue} from '../scripts/rpg-roll-queue.mjs';
test('RPG roll queue lists only supported game items and rejects duplicate NPC choices',()=>{
 const weapon={id:'w',name:'RPG item',type:'weapon',createRoll(){},confirmRoll(){}};
 assert.deepEqual(nativeQueueItems({items:[weapon,{...weapon,id:'s',type:'skill'},{id:'invalid',type:'weapon'}]}),[{id:'w',name:'RPG item'}]);
 assert.throws(()=>normalizeQueue([{tokenId:'a',itemId:'w'},{tokenId:'a',itemId:'other'}]),/jednej akcji/);
});
test('Native tabletop dialogs run sequentially; cancellation stops queue without extra rolls',async()=>{
 const events=[],actors=['a','b','c'].map(id=>({id})),tokens=actors.map(a=>({id:a.id}));
 const items=actors.map((a,i)=>({id:'i'+i,createRoll(type,actor){events.push('prepare:'+actor.id);assert.equal(type,'attack');return {handleRollDialog:async()=>{events.push('prompt:'+a.id);return i!==1;},roll:async()=>events.push('roll:'+a.id)};},confirmRoll(r){events.push('confirm:'+a.id);return r;}}));
 const rows=actors.map((a,i)=>({tokenId:a.id,itemId:items[i].id}));
 const result=await executeNativeQueue(rows,{resolve({tokenId}){const i=actors.findIndex(a=>a.id===tokenId);return {actor:actors[i],token:tokens[i],item:items[i]};},speaker:(t,a)=>({actor:a.id,token:t.id,scene:'demo'}),render:async r=>events.push('render:'+r.entityData.token)});
 assert.deepEqual(result,{completed:1,total:3,status:'cancelled'});assert.deepEqual(events,['prepare:a','prompt:a','confirm:a','roll:a','render:a','prepare:b','prompt:b']);
});
test('Native queue validates all entries before executing and does not retry failures',async()=>{
 let attempts=0;
 await assert.rejects(executeNativeQueue([{tokenId:'a',itemId:'v'}],{resolve(){throw Error('missing');},render(){attempts++;}}),/missing/);assert.equal(attempts,0);
 const actor={},token={},item={id:'w',createRoll:()=>({handleRollDialog:async()=>true,roll:async()=>{attempts++;throw Error('failed')}}),confirmRoll:r=>r};
 const result=await executeNativeQueue([{tokenId:'a',itemId:'w'}],{resolve:()=>({actor,token,item}),speaker:()=>({}),render:()=>{}});
 assert.equal(result.status,'failed');assert.equal(attempts,1);
});

test('Native RPG queue accepts the exact released v-prefixed CPR manifest version',async()=>{
 const {isSupportedCpr}=await import('../scripts/rpg-roll-queue.mjs');
 assert.equal(isSupportedCpr({id:'cyberpunk-red-core',version:'v0.92.4'}),true);
 assert.equal(isSupportedCpr({id:'cyberpunk-red-core',version:'0.92.4'}),true);
 assert.equal(isSupportedCpr({id:'cyberpunk-red-core',version:'v0.93.0'}),false);
 assert.equal(isSupportedCpr({id:'dnd5e',version:'v0.92.4'}),false);
});
