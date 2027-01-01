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


// Scene-local bookkeeping for ordinary doors on the virtual RPG map.
export const ordinaryDoorGeometry=w=>Number(w?.door)===1&&typeof w.id==='string'&&Array.isArray(w.c)&&w.c.length===4&&w.c.every(Number.isFinite)&&Math.hypot(w.c[2]-w.c[0],w.c[3]-w.c[1])>0;
export const sameDoor=(r,w)=>ordinaryDoorGeometry(w)&&r.id===w.id&&Array.isArray(r.c)&&r.c.length===4&&r.c.every((v,i)=>v===w.c[i]);
export function doorSurfaceSamples(w){
  if(!ordinaryDoorGeometry(w))return [];
  const [x,y,bx,by]=w.c,dx=bx-x,dy=by-y,len=Math.hypot(dx,dy),mx=(x+bx)/2,my=(y+by)/2;
  return [{x:mx-2*dy/len,y:my+2*dx/len},{x:mx+2*dy/len,y:my-2*dx/len}];
}
export function doorOccupied(w,rects){
  if(!ordinaryDoorGeometry(w))return true;
  const [x,y,bx,by]=w.c,a={x,y},b={x:bx,y:by};
  return rects.some(r=>{
    const l=r.x+1e-4,h=r.x+r.w-1e-4,t=r.y+1e-4,d=r.y+r.h-1e-4;
    const inside=p=>p.x>l&&p.x<h&&p.y>t&&p.y<d;
    return inside(a)||inside(b)||[[l,t,h,t],[h,t,h,d],[h,d,l,d],[l,d,l,t]].some(c=>crossesSegment(a,b,c)||crossesSegment(b,a,c));
  });
}
export function advanceDoorQueue(queue,walls,crossings,rects,{open=1}={}){
  const next=[],close=[];
  for(const record of queue){
    const w=walls.find(w=>sameDoor(record,w)&&w.ds===open);
    if(!w)continue;
    const crossed=Boolean(record.crossed||crossings.some(p=>p.id===record.owner&&crossesSegment(p.from,p.to,w.c)));
    const updated={...record,crossed};
    if(crossed&&!doorOccupied(w,rects))close.push(updated);else next.push(updated);
  }
  return {next,close};
}
export function noteDoorStates(journal,observations,{own=false}={}){
  let records=(journal?.records??[]).slice(),events=(journal?.events??[]).slice(),sequence=Number(journal?.sequence)||0;
  for(const w of observations){
    if(!ordinaryDoorGeometry(w)||![0,1,2].includes(w.ds))continue;
    const previous=records.find(r=>sameDoor(r,w));
    if(previous&&previous.ds===w.ds)continue;
    records=records.filter(r=>r.id!==w.id);
    records.push({id:w.id,c:[...w.c],ds:w.ds});
    if(previous&&!own)events.push({key:++sequence,id:w.id,c:[...w.c],from:previous.ds,to:w.ds,...(w.witness?{witness:w.witness}:{}),status:'pending'});
  }
  return {records:records.slice(-1000),events:events.slice(-30),sequence};
}


// On a flat virtual RPG board, the region beyond a witnessed doorway is
// the narrative place to inspect. This never uses any player token data.
export function oppositeDoorRegion(c,witness,points,step){
  if(!Array.isArray(c)||c.length!==4||!witness||![witness.x,witness.y,step].every(Number.isFinite)||step<=0)return null;
  const [x,y,bx,by]=c,dx=bx-x,dy=by-y,len=Math.hypot(dx,dy);
  if(!len)return null;
  const mx=(x+bx)/2,my=(y+by)/2,nx=-dy/len,ny=dx/len;
  const side=Math.sign((witness.x-mx)*nx+(witness.y-my)*ny);
  if(!side)return null;
  const originRegion=new Set(points.filter(r=>r.contains(witness)).map(r=>r.id));
  // Generated regions can stop short of the geometric door midpoint.
  // Sample within the opening along its length, then a short distance either side.
  for(const distance of [.15,.35,.55,.8,1.15,1.4]){
    for(const offset of [0,-.25,.25,-.4,.4]){
      const px=mx+dx*offset,py=my+dy*offset;
      const before={x:px+side*nx*step*distance,y:py+side*ny*step*distance};
      const after={x:px-side*nx*step*distance,y:py-side*ny*step*distance};
      const here=new Set(points.filter(r=>r.contains(before)).map(r=>r.id));
      const there=points.find(r=>!originRegion.has(r.id)&&!here.has(r.id)&&r.contains(after));
      if(there)return there;
    }
  }
  return null;
}
export function updateDoorClue(journal,key,patch){
  return {...journal,events:(journal.events??[]).map(e=>e.key===key?{...e,...patch}:e)};
}
