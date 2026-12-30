/* Wspólne pole widzenia na mapie Foundry. Każdy obserwator ma własne źródło. */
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
export function createObserver({ token, gridSize, gridDistance, sceneDiameter, backend, isLit = () => false }) {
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
  const origin = token.getCenterPoint();
  const angle = Math.max(0, Math.min(360, Number(sight.angle ?? 360)));
  if (!angle) return null;
  const polygon = backend.create(origin, {
    type:'sight', radius, angle, rotation:Number(token.document.rotation ?? 0),
    useThreshold:true, includeDarkness:false
  });
  if (!polygon || typeof polygon.contains !== 'function') throw new Error('Nie udało się obliczyć pola widzenia.');
  return {
    id:token.id, name:token.name, lightOnly,
    sees(target) {
      // Wystarczy widoczny fragment tokenu. Każdy punkt ma własny test oświetlenia.
      return tokenSamples(target).some((p,index)=>Math.hypot(p.x-origin.x,p.y-origin.y)<=radius+1e-6 && polygon.contains(p.x,p.y) && (!lightOnly || isLit(target,p,index)));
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
