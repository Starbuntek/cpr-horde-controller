import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultPlaybackPace,normalizePlaybackPace,playbackPaceLabel,movementPresentation,awaitVisualStep} from '../scripts/playback.mjs';
test('The visual slider has slow walk, run, and the original instantaneous mode',()=>{
 assert.equal(normalizePlaybackPace(0),defaultPlaybackPace);
 assert.equal(normalizePlaybackPace('10'),10);
 assert.ok(movementPresentation(1).duration>movementPresentation(5).duration);
 assert.ok(movementPresentation(5).duration>movementPresentation(10).duration);
 assert.equal(movementPresentation(10).options.animate,true);
 assert.deepEqual(movementPresentation(11).options,{animate:false});
 assert.match(playbackPaceLabel(1),/Spokojny/);assert.match(playbackPaceLabel(10),/Bieg/);
});
test('Visual wait runs once per parallel group, with no delay in instant mode',async()=>{
 const waits=[],wait=async ms=>waits.push(ms);
 await awaitVisualStep(movementPresentation(1),[{},{},{}],wait);
 assert.deepEqual(waits,[674]);
 await awaitVisualStep(movementPresentation(11),[{},{}],wait);
 assert.deepEqual(waits,[674]);
});
