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

test('Native game rotation covers intermediate angles including crossing zero, with independent pacing',async()=>{
 const {rotationFrames,rotationPresentation}=await import('../scripts/playback.mjs');
 assert.deepEqual(rotationFrames(270,0),[285,300,315,330,345,0]);
 assert.deepEqual(rotationFrames(20,350),[5,350]);
 assert.deepEqual(rotationFrames(0,0),[]);
 assert.deepEqual(rotationFrames(0,90),[15,30,45,60,75,90]);
 assert.ok(rotationPresentation(3).duration>rotationPresentation(10).duration);
 assert.equal(rotationPresentation(11).duration,0);
 assert.equal(rotationPresentation(3).options.animate,true);
});

test('Foundry south-zero orientation follows cardinal and diagonal walking direction',async()=>{
 const {movementFacing}=await import('../scripts/playback.mjs'),o={x:0,y:0};
 assert.equal(movementFacing(o,{x:0,y:1}),0);assert.equal(movementFacing(o,{x:1,y:0}),270);
 assert.equal(movementFacing(o,{x:0,y:-1}),180);assert.equal(movementFacing(o,{x:-1,y:0}),90);
 assert.equal(movementFacing(o,{x:1,y:1}),315);assert.equal(movementFacing(o,o),null);
});
