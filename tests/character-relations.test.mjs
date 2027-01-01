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
