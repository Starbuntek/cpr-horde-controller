import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyCharacterRelations,appendCharacterRelation,summarizeCharacterRelations} from '../scripts/character-relations.mjs';
import {panelMarkup,characterRelationsMarkup} from '../scripts/panel.mjs';
const add=(journal,character,kind,note='')=>appendCharacterRelation(journal,{character,kind,note},new Date('2045-01-01'));
test('RPG character narrative memories are independent and case-normalized',()=>{
  let j=emptyCharacterRelations();
  j=add(j,' Edgerunner A ','dialogue');j=add(j,'edgerunner a','aid');j=add(j,'Edgerunner B','aggression');
  j=add(j,'Edgerunner B','aggression');
  const view=summarizeCharacterRelations(j,{behaviorism:0});
  assert.equal(view.characters.length,2);
  assert.deepEqual(view.characters.map(x=>[x.character,x.score,x.stance,x.entries]),[['Edgerunner A',3,'open',2],['Edgerunner B',-4,'distant',2]]);
  assert.equal(view.characters[0].counts.aggression,0);
  assert.equal(view.characters[1].counts.aid,0);
  assert.equal(emptyCharacterRelations().entries.length,0);
});
test('fictional self-defense interpretation develops with behaviorism; history stays unchanged',()=>{
  const j=add(add(emptyCharacterRelations(),'NPC','defense'),'NPC','defense');
  assert.equal(summarizeCharacterRelations(j,{behaviorism:0}).characters[0].score,-4);
  assert.equal(summarizeCharacterRelations(j,{behaviorism:10}).characters[0].score,0);
  assert.equal(j.entries.length,2);
});
test('bounded latest events, validation and escaped narrative markup',()=>{
  let j=emptyCharacterRelations();for(let i=0;i<8;i++)j=add(j,'<NPC>','aid','<script>');
  const view=summarizeCharacterRelations(j,{behaviorism:0});
  assert.equal(view.characters[0].score,10);assert.equal(view.characters[0].recent.length,3);
  assert.equal(view.characters[0].entries,8);
  assert.throws(()=>add(j,'','aid'));assert.throws(()=>add(j,'NPC','invalid'));assert.throws(()=>add(j,'NPC','aid','x'.repeat(501)));
  const html=characterRelationsMarkup(view);assert.match(html,/&lt;NPC&gt;/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>|data-action="relation-approve"/);
  assert.match(panelMarkup(),/data-action="character-relation-record"/);
});

test('three narrative stages reinterpret identical fictional records without altering them',()=>{
  let j=emptyCharacterRelations();
  j=add(add(j,'A','dialogue'),'A','aid');j=add(add(j,'B','defense'),'B','defense');
  const before=JSON.stringify(j);
  for(const level of [0,2]){
    const v=summarizeCharacterRelations(j,{behaviorism:level});
    assert.equal(v.perspective.stage.id,'collective');
    assert.equal(v.perspective.pattern,'mixed');
    assert.deepEqual(v.perspective.insights,[]);
    assert.match(characterRelationsMarkup(v),/Myślenie zbiorowe/);
  }
  for(const level of [3,5]){
    const v=summarizeCharacterRelations(j,{behaviorism:level});
    assert.equal(v.perspective.stage.id,'differences');
    assert.deepEqual(v.perspective.insights.map(r=>[r.character,r.behavior,r.context]),[['A','contact','unknown'],['B','defense','unknown']]);
  }
  for(const level of [6,10]){
    const v=summarizeCharacterRelations(j,{behaviorism:level});
    assert.equal(v.perspective.stage.id,'individual');
    assert.deepEqual(v.perspective.insights.map(r=>[r.character,r.context]),[['A','cooperation'],['B','selfDefense']]);
    assert.match(characterRelationsMarkup(v),/MG potwierdził samoobronę/);
  }
  assert.equal(JSON.stringify(j),before);
});
test('single and contradictory fictional records do not imply confidence about motivations',()=>{
  let j=add(emptyCharacterRelations(),'A','dialogue');
  let v=summarizeCharacterRelations(j,{behaviorism:10});
  assert.equal(v.perspective.insights[0].behavior,'limited');assert.equal(v.perspective.insights[0].context,'unknown');
  j=add(j,'A','aggression');
  v=summarizeCharacterRelations(j,{behaviorism:10});
  assert.equal(v.perspective.insights[0].behavior,'mixed');assert.equal(v.perspective.insights[0].context,'ambiguous');
  assert.equal(summarizeCharacterRelations(emptyCharacterRelations(),{behaviorism:6}).perspective.pattern,'unknown');
});
test('narrative level thresholds are displayed in development and do not alter capability rules',async()=>{
  const {domainProgress,domainCapabilities}=await import('../scripts/development.mjs');
  const {domainProgressMarkup}=await import('../scripts/panel.mjs');
  assert.equal(domainProgress({behaviorism:0}).behaviorism.next,3);
  assert.equal(domainProgress({behaviorism:3}).behaviorism.next,6);
  assert.equal(domainProgress({behaviorism:6}).behaviorism.next,null);
  assert.match(domainProgressMarkup('behaviorism',{behaviorism:3}),/Rozpoznawanie różnic/);
  const {stats:s0,...c0}=domainCapabilities({behaviorism:0});
  const {stats:s10,...c10}=domainCapabilities({behaviorism:10});
  assert.deepEqual(c0,c10);
});
