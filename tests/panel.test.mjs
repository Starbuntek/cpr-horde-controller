import {test} from 'node:test';
import assert from 'node:assert/strict';
import {panelMarkup,patrolEditorMarkup,tokenLabels,planMarkup,stateMarkup,visibilityMarkup,membersMarkup,metricsMarkup} from '../scripts/panel.mjs';
test('new panel keeps every control and makes setup collapsible',()=>{
  const markup=panelMarkup({hasMembers:true});
  for(const action of ['horde','target','auto-targets','cover','sensor','clear','select','reveal','initiative','plan','apply','undo'])assert.match(markup,new RegExp(`data-action="${action}"`));
  for(const data of ['mode','distribution','target-mode','priority','auto-move','budget','shared-vision','summary','state','vision-status','seen','members','plan','assignments'])assert.match(markup,new RegExp(`data-${data}(?:[\\s>])`));
  assert.match(panelMarkup(),/<details class="hc-section" data-debug-only open>/);
  assert.match(markup,/<details class="hc-section" data-debug-only >/);
  assert.match(markup,/data-view="session"/);
  assert.match(panelMarkup({hasMembers:true,debug:true}),/data-view="debug"/);
  assert.equal((markup.match(/data-mode(?=[\s>])/g)??[]).length,1);
});
test('duplicate NPC names are numbered consistently, independent of array order',()=>{
  const tokens=[{id:'b',name:'Gangster'},{id:'a',name:'Gangster'},{id:'c',name:'Solo'}];
  assert.deepEqual(tokenLabels(tokens),tokenLabels(tokens.reverse()));
  assert.equal(tokenLabels(tokens).get('a'),'Gangster #1');
  assert.equal(tokenLabels(tokens).get('b'),'Gangster #2');
  assert.equal(tokenLabels(tokens).get('c'),'Solo');
});
test('plan distinguishes draft and executed movement and escapes user names',()=>{
  const p={id:'a',name:'<NPC>',targetId:'p',targetName:'<Cel>',budget:4,path:[{}],adjacent:true,coverName:'<cover>'};
  const preview=planMarkup([p],true,new Map());const completed=planMarkup([p],false,new Map());
  assert.match(preview,/Podgląd planu/);assert.match(preview,/&lt;NPC&gt;/);assert.match(preview,/&lt;Cel&gt;/);assert.match(preview,/1\/4/);assert.doesNotMatch(preview,/data-action-card/);
  assert.match(completed,/data-action-card="a" data-target-id="p"/);assert.match(completed,/data-token="a"/);
});
test('status widgets expose visible targets, witness count and missing observers',()=>{
  assert.match(metricsMarkup({members:7,visible:6,candidates:7,covers:3,sensors:0}),/6\/7/);
  assert.match(stateMarkup({members:7,candidates:7,visible:0,enabled:0,shared:true}),/Brak aktywnych obserwatorów/);
  assert.match(stateMarkup({members:7,candidates:7,visible:6,enabled:7,shared:true,draft:true}),/Plan gotowy/);
  const target={id:'p',name:'PC'}, w={id:'a',name:'NPC'};
  assert.match(visibilityMarkup([target],new Map([['p',[w]]]),new Map(),true),/Widoczny · 1 oczu/);
  assert.match(visibilityMarkup([target],new Map(),new Map(),true),/Niewidoczny/);
  assert.match(membersMarkup([{id:'a',name:'NPC',hp:0,move:0}],new Map()),/0 PZ.*MOVE 0/);
});

test('retreat shows shelter status and cannot present an attack button',()=>{
  const p={id:'a',name:'NPC',targetId:'p',targetName:'PC',budget:10,path:[{}],adjacent:false,mode:'retreat',hidden:true};
  const markup=planMarkup([p],false,new Map());assert.match(markup,/Poza linią wzroku/);assert.match(markup,/Zagrożenie/);assert.doesNotMatch(markup,/data-action-card/);
  const charge=planMarkup([{...p,mode:'charge',adjacent:true,hidden:false}],false,new Map());assert.match(charge,/Szarża: przy celu/);assert.match(charge,/data-action-card/);
});
test('Ares exposes a manual observation step and automatic reaction profile',()=>{
 const markup=panelMarkup();
 assert.match(markup,/data-action="step-ares"/);
 assert.match(markup,/option value="auto"/);
 assert.match(stateMarkup({members:3,auto:true,autoMessage:'<alarm>'}),/&lt;alarm&gt;/);
});

test('session has main actions and one view switch; debug exposes all configuration',()=>{
  const session=panelMarkup(),debug=panelMarkup({debug:true});
  assert.match(session,/data-action="view-session" aria-pressed="true"/);
  assert.match(debug,/data-action="view-debug" aria-pressed="true"/);
  assert.equal((debug.match(/<details class="hc-section" data-debug-only open>/g)??[]).length,7);
  for(const action of ['step-ares','apply','undo','plan'])assert.match(session,new RegExp('data-action="'+action+'"'));
  assert.ok(session.includes('data-memory-summary'));
});

test('debug contains door rule and automatic patrol point tool',()=>{
 const debug=panelMarkup({debug:true});
 assert.match(debug,/data-door-policy/);
 assert.match(debug,/data-action="open-patrol-editor"/);
 assert.doesNotMatch(debug,/data-action="patrol-create"/);
 const editor=patrolEditorMarkup();
 assert.match(editor,/data-action="patrol-create"/);
 assert.match(editor,/data-placement-status/);
 assert.match(editor,/data-patrol-auto/);
});

test('session shows only detected names and explicitly labeled remembered targets',async()=>{
 const {detectedMarkup}=await import('../scripts/panel.mjs');
 const html=detectedMarkup([{id:'a',name:'<NPC>'}],new Map(),true,[{id:'b',name:'Previous'}]);
 assert.match(html,/Wykryto.*&lt;NPC&gt;/);
 assert.match(html,/Poszukiwani.*Previous/);
 assert.doesNotMatch(html,/<NPC>/);
 assert.match(detectedMarkup([],new Map(),false),/Cele ręczne/);
 assert.match(panelMarkup(),/data-action="report-aggression"/);
});

test('search-only point placement has a separate tool',()=>{
 assert.match(patrolEditorMarkup(),/data-action="search-create"/);
 assert.match(patrolEditorMarkup(),/Umieść punkty poszukiwań/);
});

test('blocked movement status is reported in the plan instead of generic no movement',()=>{
 const p={id:'a',name:'NPC',targetId:'p',targetName:'PC',budget:5,path:[],mode:'rush',adjacent:false,blocked:'Brak wolnego pola'};
 assert.match(planMarkup([p],true,new Map()),/Brak wolnego pola/);
});

test('four stage meter identifies one active segment and a mixed search and guard plan',async()=>{
 const {alertMeterMarkup}=await import('../scripts/panel.mjs');
 assert.match(panelMarkup(),/data-alert-meter/);
 for(let i=1;i<=4;i++){
  const h=alertMeterMarkup(i);
  assert.equal((h.match(/aria-current="step"/g)??[]).length,1);
  assert.match(h,new RegExp('stage-'+i+' current'));
 }
 assert.doesNotMatch(alertMeterMarkup(0),/aria-current/);
 const p={id:'a',name:'NPC',path:[],budget:5,adjacent:false,arrived:true};
 const mixed=planMarkup([{...p,mode:'guard'},{...p,id:'b',mode:'search',investigate:true}],true,new Map());
 assert.match(mixed,/Pilnuje punktu/);assert.match(mixed,/Kontakt sprawdzony/);assert.match(mixed,/Zadanie \/ cel/);
});


test('MG has a one-click distraction control and time limit in session view',()=>{
 const html=panelMarkup();assert.match(html,/data-action="noise-placement"/);assert.match(html,/data-noise-ttl/);assert.match(html,/data-action="clear-noise"/);
});


test('alert meter buttons expose forced level and return to AUTO',async()=>{
 const {alertMeterMarkup}=await import('../scripts/panel.mjs');
 const html=alertMeterMarkup(3,true,false,3);
 assert.match(html,/RĘCZNY 3/);assert.match(html,/data-action="alert-level-3"/);
 assert.match(html,/data-action="alert-auto" aria-pressed="false"/);
 assert.match(alertMeterMarkup(1,true),/data-action="alert-auto" aria-pressed="true"/);
});


test('network scene group control is provided in debug and its status in session view',()=>{
 assert.match(panelMarkup(),/data-network-status/);
 const debug=panelMarkup({debug:true});
 for(const action of ['network-save','network-reset','network-off','network-broadcast'])assert.match(debug,new RegExp('data-action="'+action+'"'));
 assert.match(debug,/data-network-scenes/);
});


test('development domains have a separate status from the alert meter',()=>{
 const html=panelMarkup({debug:true});assert.match(html,/data-development-status/);
 assert.match(html,/Adaptacja/);assert.match(html,/Strategia/);assert.doesNotMatch(html,/Dotychczasowe etapy/);
});


test('separate development tab contains only independent editable domain values',()=>{
 const html=panelMarkup();
 assert.match(html,/data-action="view-development"/);
 for(const key of ['strategy','technology','adaptation','behaviorism'])assert.match(html,new RegExp('data-domain="'+key+'"'));
 assert.match(html,/data-domain="technology"[^>]+value="5"/);
 assert.match(html,/data-domain="behaviorism"[^>]+value="0"/);
 assert.doesNotMatch(html,/data-action="development-domains"|data-action="development-presets"|Dotychczasowe etapy/);
});

test('experience journal controls and escaped note; newest entries appear first',async()=>{
  const {experienceMarkup}=await import('../scripts/panel.mjs');
  const {appendExperience}=await import('../scripts/development.mjs');
  const markup=panelMarkup();assert.match(markup,/data-experience-session/);assert.match(markup,/data-experience-domain/);assert.match(markup,/data-experience-note/);assert.match(markup,/data-action="experience-save"/);
  let journal=appendExperience({entries:[]},{session:'Session One',domain:'adaptation',note:'<script>unsafe</script>'},{adaptation:2});
  journal=appendExperience(journal,{session:'Session Two',domain:'behaviorism',note:'Narrative note'},{behaviorism:1});
  const html=experienceMarkup(journal);assert.ok(html.indexOf('Session Two')<html.indexOf('Session One'));assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/A 2/);
});

test('debug panel exposes a local diagnostic report download',()=>{assert.match(panelMarkup({debug:true}),/data-action="export-decision-report"/);});

test('domain progress reflects actual game capabilities and highlights next known threshold',async()=>{
 const {domainProgressMarkup}=await import('../scripts/panel.mjs');
 const {domainProgress}=await import('../scripts/development.mjs');
 const initial=domainProgress({strategy:0,technology:5,adaptation:0,behaviorism:0});
 assert.equal(initial.strategy.features.filter(f=>f.unlocked).length,1);assert.equal(initial.strategy.next,1);
 assert.equal(initial.technology.features.filter(f=>f.unlocked).length,2);assert.equal(initial.technology.next,null);
 assert.equal(initial.adaptation.next,1);assert.equal(initial.behaviorism.narrative,true);
 const advanced=domainProgress({strategy:4,technology:2,adaptation:2,behaviorism:10});
 assert.equal(advanced.strategy.next,null);assert.equal(advanced.technology.next,5);assert.equal(advanced.adaptation.next,3);assert.equal(advanced.behaviorism.features.filter(f=>f.unlocked).length,3);assert.equal(initial.behaviorism.next,3);assert.equal(advanced.behaviorism.next,null);
 const html=domainProgressMarkup('adaptation',{adaptation:2});assert.match(html,/aria-valuenow="2"/);assert.match(html,/class="unlocked"/);assert.match(html,/class="locked"/);
 assert.match(panelMarkup(),/data-domain-progress="strategy"/);
});

test('network name draft survives ordinary refresh and reloads when scene or stored group changes',async()=>{
 const {syncNetworkName}=await import('../scripts/panel.mjs');
 let input='';const values=new Map();
 const field={val(v){if(arguments.length)input=v;return input;},data(k,v){if(arguments.length>1)values.set(k,v);return values.get(k);}};
 syncNetworkName(field,'floor0',undefined);assert.equal(input,'');
 field.val('ARES LAB TEST');syncNetworkName(field,'floor0',undefined);assert.equal(input,'ARES LAB TEST');
 syncNetworkName(field,'floor0','ARES LAB TEST');assert.equal(input,'ARES LAB TEST');
 field.val('unsaved');syncNetworkName(field,'floor1',undefined);assert.equal(input,'');
 syncNetworkName(field,'floor1','different');assert.equal(input,'different');
 syncNetworkName(field,'floor1',false);assert.equal(input,'');
});
