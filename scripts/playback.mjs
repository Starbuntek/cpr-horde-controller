// Presentation only for the approved Foundry RPG token movement.
// Native v12 animation options: https://foundryvtt.com/api/v12/classes/client.Token.html#animate
export const defaultPlaybackPace=5;
const durations=[650,550,450,380,320,260,210,160,120,85,0];
export function normalizePlaybackPace(value){
  const n=Number(value);
  return Number.isInteger(n)&&n>=1&&n<=durations.length?n:defaultPlaybackPace;
}
export function playbackPaceLabel(value){
  const n=normalizePlaybackPace(value);
  const label=n===11?'Natychmiast':n>=9?'Bieg':n>=7?'Trucht':n>=4?'Chód':'Spokojny chód';
  return n+' / 11 · '+label;
}
export function movementPresentation(value){
  const pace=normalizePlaybackPace(value),duration=durations[pace-1];
  return {pace,duration,options:duration?{animate:true,animation:{duration,movementSpeed:1000/duration}}:{animate:false}};
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function awaitVisualStep(presentation,tokens,wait=delay){
  if(!presentation?.duration)return;
  // Wait once per concurrent batch, not once per NPC. The budget and
  // coordinates are unchanged; prevent a later update from cutting the animation short.
  const active=tokens.map(t=>t?.animationContexts?.get?.(t.animationName)?.promise).filter(p=>p&&typeof p.then==='function');
  const frameDelay=wait(presentation.duration+24);
  if(!active.length){await frameDelay;return;}
  await Promise.all([frameDelay,Promise.race([Promise.allSettled(active),wait(presentation.duration+1000)])]);
}
