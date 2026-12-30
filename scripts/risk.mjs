/* Ocena ryzyka fikcyjnych stref RPG. Dane wejściowe: wyłącznie jawna liczba
   drużyny i pozycje celów wykrytych przez NPC/kamery, nie pozycje ukrytych tokenów. */
export const threatValue = value=>value===undefined||value===null||value===''?10:Math.max(0,Math.min(100,Number.isFinite(Number(value))?Number(value):10));
function distanceToZone(zone,point,step){
  if(zone.bounds&&[zone.bounds.x,zone.bounds.y,zone.bounds.width,zone.bounds.height].every(Number.isFinite)){
    const b=zone.bounds;
    return Math.hypot(Math.max(0,b.x-point.x,point.x-b.x-b.width),Math.max(0,b.y-point.y,point.y-b.y-b.height))/step;
  }
  if(zone.point)return Math.hypot(zone.point.x-point.x,zone.point.y-point.y)/step;
  return Infinity;
}
export function assessRisk(zones,known,{expected=known.length,radius=12,step=100}={}){
  const missing=Math.max(0,Math.trunc(expected)-known.length), range=Math.max(1,radius), unit=Math.max(1,step);
  const mean=known.length?known.reduce((n,t)=>n+threatValue(t.threat),0)/known.length:10;
  const assessed=zones.map(z=>{
    const inside=known.filter(t=>z.contains(t.point,t.elevation));
    const direct=inside.reduce((n,t)=>n+threatValue(t.threat),0);
    const nearby=known.filter(t=>!inside.includes(t)).map(t=>({t,d:distanceToZone(z,t.point,unit)})).filter(({d})=>d<=range);
    const proximity=nearby.reduce((sum,{t,d})=>sum+threatValue(t.threat)*(1-d/(range+1)),0);
    const nearest=nearby.length?Math.min(...nearby.map(x=>x.d)):Infinity;
    const uncertainty=missing>0?(known.length? (nearest<=range?missing*mean*(1-nearest/(range+1)):0):missing*mean):0;
    const status=inside.length?'occupied':missing>0&&nearby.length?'potential':nearby.length?'near':missing>0&&!known.length?'unknown':'lower';
    return {...z,direct,visibleCount:inside.length,nearbyCount:nearby.length,missing,uncertainty,proximity,risk:direct+proximity+uncertainty,status,blocked:inside.length>0};
  });
  // Punkt odwrotu wewnątrz oznaczonego pokoju z wykrytym graczem także odpada.
  const occupied=assessed.filter(z=>z.blocked&&z.kind!=='exit');
  for(const z of assessed)if(z.kind==='exit'&&z.point&&occupied.some(room=>room.contains(z.point,z.elevation))){z.blocked=true;z.status='occupied';}
  return {expected:Math.max(expected,known.length),seen:known.length,missing,zones:assessed};
}
