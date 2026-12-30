/* Oznaczone przez MG strefy na planszy Foundry. Nie zmieniamy ścian ani drzwi. */
export function pointInTile(point, tile) {
  const {x,y,width,height}=tile;
  if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return false;
  const a=-(Number(tile.rotation)||0)*Math.PI/180;
  const dx=point.x-x-width/2,dy=point.y-y-height/2;
  const px=dx*Math.cos(a)-dy*Math.sin(a),py=dx*Math.sin(a)+dy*Math.cos(a);
  return Math.abs(px)<=width/2+1e-6&&Math.abs(py)<=height/2+1e-6;
}
export function collectZones({tiles=[],regions=[],namespace}) {
  const zones=[];
  for(const t of tiles){
    const d=t.document;
    if(d.getFlag(namespace,'retreatZone')!=='exit')continue;
    const label=d.texture?.src?.split('/').pop()?.replace(/\.[^.]+$/,'')||'Tile';
    zones.push({id:`tile:${d.id??t.id}`,name:`Odwrót: ${label}`,kind:'exit',point:{x:d.x+d.width/2,y:d.y+d.height/2},elevation:d.elevation??0,bounds:t.bounds??{x:d.x,y:d.y,width:d.width,height:d.height},contains:(p,e)=>pointInTile(p,d),stamp:[d.x,d.y,d.width,d.height,d.rotation,d.elevation]});
  }
  for(const r of regions){
    const d=r.document;
    const kind=d.getFlag(namespace,'retreatZone');
    if(!['room','area'].includes(kind))continue;
    if(typeof r.testPoint!=='function')continue;
    zones.push({id:`region:${d.id??r.id}`,name:d.name||'Schronienie',kind,point:r.center,bounds:r.bounds,contains:(p,e)=>r.testPoint(p,e??0),stamp:[d.shapes,d.elevation,d.name]});
  }
  return zones;
}
export function usableZones(zones,knownTargets){
  const occupied=zones.filter(z=>knownTargets.some(t=>z.contains(t.point,t.elevation)));
  return zones.filter(z=>!occupied.includes(z) && !(z.kind==='exit'&&z.point&&occupied.some(room=>room.kind!=='exit'&&room.contains(z.point,z.elevation))));
}
