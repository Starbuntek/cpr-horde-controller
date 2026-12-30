/* Dodatkowa kontrola drzwi dla programowego ruchu MG. */
const cross = (a,b) => a.x*b.y-a.y*b.x;
const minus = (a,b) => ({x:a.x-b.x,y:a.y-b.y});
// Punkt środka tokenu porusza się po odcinku. Nie przepuszczamy przecięć drzwi,
// nawet gdy ich typ ruchu w konfiguracji Foundry sprawia, że natywny test je pomija.
export function crossesSegment(from,to,coords) {
  if (!coords || coords.length!==4 || !Array.from(coords).every(Number.isFinite)) return false;
  const a={x:coords[0],y:coords[1]}, b={x:coords[2],y:coords[3]};
  const v=minus(to,from), w=minus(b,a), delta=minus(a,from), den=cross(v,w);
  const eps=1e-8;
  if(Math.abs(den)>eps){
    const t=cross(delta,w)/den, u=cross(delta,v)/den;
    return t>eps && t<=1+eps && u>=-eps && u<=1+eps;
  }
  if(Math.abs(cross(delta,v))>eps)return false;
  const d=v.x*v.x+v.y*v.y;
  if(d<=eps)return false;
  const ta=(delta.x*v.x+delta.y*v.y)/d;
  const db=minus(b,from), tb=(db.x*v.x+db.y*v.y)/d;
  return Math.min(1,Math.max(ta,tb))>eps && Math.max(0,Math.min(ta,tb))<=Math.min(1,Math.max(ta,tb));
}
export function closedDoorBlocks(from,to,walls,openState=1) {
  return Array.from(walls).some(w=>Number(w.door)>0 && w.ds!==openState && crossesSegment(from,to,w.c));
}

// Opcjonalna reguła gry: zwykłe odblokowane drzwi zachowują swój stan
// widzenia, ale nie zatrzymują ruchu NPC. Klucz i sekret pozostają blokadą.
export function passableClosedDoor(w,{normal=1,closed=0}={}){
  return Number(w.door)===normal&&w.ds===closed;
}
