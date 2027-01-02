import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSceneLinks} from '../scripts/scene-links.mjs';
import {sceneLinksMarkup,panelMarkup} from '../scripts/panel.mjs';
const teleport=(destination,opts={})=>({type:'teleportToken',disabled:opts.disabled??false,system:{destination,choice:opts.choice??false}});
const region=(id,behaviors=[],name=id)=>({id,name,behaviors:{contents:behaviors}});
const scene=(id,regions,name=id)=>({id,name,regions:{contents:regions}});
test('read-only scene links model directed Foundry v12 teleport connections and landing regions',()=>{
 const floors=[scene('a',[region('exit',[teleport('Scene.b.Region.landing')]),region('arrival')],'Parter'),scene('b',[region('landing'),region('up',[teleport('Scene.a.Region.arrival',{choice:true})])],'Minus 1'),scene('c',[region('empty')],'Minus 2')];
 const before=JSON.stringify(floors);const report=buildSceneLinks(floors,'a','LAB');
 assert.equal(report.linked,2);
 assert.deepEqual(report.links.map(l=>[l.fromScene,l.toScene,l.returnLink,l.choice]),[['a','b',true,false],['b','a',true,true]]);
 assert.deepEqual(report.scenes.map(s=>[s.outgoing,s.incoming]),[[1,1],[1,1],[0,0]]);
 assert.equal(JSON.stringify(floors),before);
});
test('disabled, incomplete, out-of-scope and same-scene links are not interscene connections',()=>{
 const a=scene('a',[region('exit',[teleport('Scene.b.Region.in',{disabled:true}),teleport(''),teleport('Scene.a.Region.missing'),teleport('Scene.other.Region.sensitive'),teleport('Scene.a.Region.in'),{type:'executeMacro',system:{destination:'Scene.b.Region.in'}}]),region('in')]);
 const b=scene('b',[region('in')]);
 const r=buildSceneLinks([a,b],'a','LAB');
 assert.equal(r.linked,0);assert.deepEqual(r.links.map(l=>l.status),['disabled','missing','missing','outside','local']);
 assert.equal(r.links[3].toScene,null);assert.equal(r.links[3].to,null);assert.equal(JSON.stringify(r).includes('sensitive'),false);
});
test('direction is not inferred for a one-way link and no links for a landing-only scene',()=>{
 const a=scene('a',[region('exit',[teleport('Scene.b.Region.in')])]);
 const b=scene('b',[region('in')]);
 assert.equal(buildSceneLinks([a,b],'a').links[0].returnLink,false);
 assert.equal(buildSceneLinks([b],'b').linked,0);
});
test('scene links panel escapes map labels; displays direction, nearby configuration and no actions',()=>{
 const r=buildSceneLinks([scene('a',[region('exit',[teleport('Scene.b.Region.in')],'<exit>')],'<floor>'),scene('b',[region('in')],'Minus 1')],'a','<group>');
 const html=sceneLinksMarkup(r);
 assert.match(html,/&lt;floor&gt;/);assert.match(html,/&lt;exit&gt;/);assert.match(html,/&lt;group&gt;/);assert.match(html,/Minus 1/);
 assert.doesNotMatch(html,/<floor>|<exit>|data-action=/);
 assert.match(panelMarkup(),/data-scene-links/);
});
