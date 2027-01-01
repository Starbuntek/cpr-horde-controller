/* Wspólne pole widzenia na mapie Foundry. Każdy obserwator ma własne źródło. */
import { crossesSegment } from './doors.mjs';

// Minimalny odstęp środka od ściany. Na ukośnej ścianie (dokładnie na
// krawędzi poligonu) obie strony poligonu mogą zostać ujawnione.
export function distanceToSegment(p,c){
  if(!c||c.length!==4||!Array.from(c).every(Number.isFinite))return Infinity;
  const [x,y,bx,by]=c,dx=bx-x,dy=by-y,l=dx*dx+dy*dy;
  const t=l?Math.max(0,Math.min(1,((p.x-x)*dx+(p.y-y)*dy)/l)):0;
  return Math.hypot(p.x-x-t*dx,p.y-y-t*dy);
}
const isOpen=(w,open)=>Number(w.door)>0&&w.ds===open;
export function nearWall(point,walls,gridSize,{type='sight',normal=20,open=1}={}){
  return Array.from(walls).some(w=>!isOpen(w,open)&&
    (type==='move'?(Number(w.move)>0||Number(w.door)>0):Number(w.sight)===normal)&&
    distanceToSegment(point,w.c)<=Math.max(2,gridSize*.18));
}
export function adjustedOrigin(token){
  const center=token.getCenterPoint();
  try{
    const adjusted=token.getMovementAdjustedPoint?.(center);
    return adjusted&&Number.isFinite(adjusted.x)&&Number.isFinite(adjusted.y)?adjusted:center;
  }catch{return center;}
}
export function solidSightBlocks(from,to,walls,{normal=20,open=1}={}){
  return Array.from(walls).some(w=>Number(w.sight)===normal&&!Number(w.dir)&&!isOpen(w,open)&&crossesSegment(from,to,w.c));
}
export function rangeInPixels(range, gridSize, gridDistance, sceneDiameter) {
  if (range === null) return sceneDiameter;
  if (!Number.isFinite(Number(range)) || Number(range) <= 0) return 0;
  const units = Number(gridDistance) > 0 ? Number(gridDistance) : 1;
  return Math.min(sceneDiameter, Number(range) * gridSize / units);
}

// Próbki środka i obrysu: widoczność skraju tokenu ma znaczenie przy skośnych ścianach.
export function tokenSamples(token,position){
  const c=token.getCenterPoint(position),size=token.getSize?.();
  if(!size||!Number.isFinite(size.width)||!Number.isFinite(size.height))return [c];
  const points=[c];
  for(let i=0;i<16;i++){
    const a=2*Math.PI*i/16;
    points.push({x:c.x+Math.cos(a)*size.width*0.46,y:c.y+Math.sin(a)*size.height*0.46});
  }
  return points;
}
export function fullyOutsideSight(token,position,polygon){
  return Boolean(polygon && tokenSamples(token,position).every(p=>!polygon.contains(p.x,p.y)));
}

// Używa niezależnego poligonu ścian Foundry – nie widoczności użytkownika MG.
export function createObserver({ token, gridSize, gridDistance, sceneDiameter, backend, isLit = () => false, walls=[], origin:inputOrigin, normal=20, open=1, onBoundary=()=>{} }) {
  const sight = token.document.sight;
  if (!sight?.enabled) return null;
  // Foundry: zero to brak widzenia w ciemności, a nie brak wzroku.
  // Dodatnia wartość pozostaje twardym limitem Aresa (przydatnym na mapach skradankowych).
  const lightOnly = sight.range !== null && Number(sight.range) === 0;
  const mode = Array.from(token.document.detectionModes ?? []).find(m => m.id === 'lightPerception');
  if (lightOnly && mode?.enabled === false) return null;
  const radius = lightOnly
    ? rangeInPixels(mode?.range ?? null, gridSize, gridDistance, sceneDiameter)
    : rangeInPixels(sight.range, gridSize, gridDistance, sceneDiameter);
  if (!radius) return null;
  if (!backend?.create) throw new Error('Brak mechanizmu widoczności V12.');
  const rawCenter=token.getCenterPoint();
  const origin=inputOrigin??adjustedOrigin(token);
  if(nearWall(rawCenter,walls,gridSize,{normal,open})||nearWall(origin,walls,gridSize,{normal,open})){
    onBoundary(token);
    return null;
  }
  const angle = Math.max(0, Math.min(360, Number(sight.angle ?? 360)));
  if (!angle) return null;
  const polygon = backend.create(origin, {
    type:'sight', radius, angle, rotation:Number(token.document.rotation ?? 0),
    useThreshold:true, includeDarkness:false
  });
  if (!polygon || typeof polygon.contains !== 'function') throw new Error('Nie udało się obliczyć pola widzenia.');
  const solidWalls=Array.from(walls).filter(w=>Number(w.sight)===normal&&!Number(w.dir)&&!isOpen(w,open));
  const seesPoint=(p,lit)=>Math.hypot(p.x-origin.x,p.y-origin.y)<=radius+1e-6&&polygon.contains(p.x,p.y)&&!solidWalls.some(w=>crossesSegment(origin,p,w.c))&&(!lightOnly||lit===true);
  return {
    id:token.id, name:token.name, lightOnly,seesPoint,
    sees(target) {
      // Wystarczy widoczny fragment tokenu. Każdy punkt ma własny test oświetlenia.
      return tokenSamples(target).some((p,index)=>seesPoint(p,!lightOnly||isLit(target,p,index)));
    }
  };
}

// Wystarczy jeden obserwator. Cel niewidziany przez nikogo nie zostaje przekazany planerowi.
export function sharedSight(targets, observers) {
  const results = new Map();
  for (const target of targets) {
    const witnesses = observers.filter(o => o.sees(target));
    results.set(target.id,witnesses.map(o=>({id:o.id,name:o.name})));
  }
  return results;
}
