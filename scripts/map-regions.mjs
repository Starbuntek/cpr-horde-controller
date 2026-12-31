/* Edytor geometryczny fikcyjnych map RPG. Nie odczytuje tokenów i nie steruje grą. */
import {crossesSegment} from './doors.mjs';
const palette=['#63c7ef','#ca8ce4','#bbd66d','#f1b66d','#66d4ad','#ed9292','#a5acf2','#e1cb70'];
const limit=40000;
export function mapBoundaries(walls=[]){
  return Array.from(walls).filter(w=>Number(w.door)>0||Number(w.move)>0||Number(w.sight)>0)
    .map(w=>Array.from(w.c??[])).filter(c=>c.length===4&&c.every(Number.isFinite)&&(c[0]!==c[2]||c[1]!==c[3]));
}
const distanceToLine=(p,c)=>{
  const dx=c[2]-c[0],dy=c[3]-c[1],t=Math.max(0,Math.min(1,((p.x-c[0])*dx+(p.y-c[1])*dy)/(dx*dx+dy*dy)));
  return Math.hypot(p.x-c[0]-t*dx,p.y-c[1]-t*dy);
};
function mergeCells(cells,cols,bounds,step){
  const rows=new Map();
  for(const id of cells){const row=Math.floor(id/cols),col=id%cols; if(!rows.has(row))rows.set(row,[]);rows.get(row).push(col);}
  const shapes=[];let previous=new Map(),lastRow=-2;
  for(const [row,values] of [...rows].sort((a,b)=>a[0]-b[0])){
    values.sort((a,b)=>a-b);const runs=[];
    for(const col of values){const end=runs.at(-1);if(end&&col===end[1]+1)end[1]=col;else runs.push([col,col]);}
    if(row!==lastRow+1)previous=new Map();
    const current=new Map();
    for(const [start,end] of runs){
      const key=start+':'+end,height=Math.min(step,bounds.height-row*step);
      let shape=previous.get(key);
      if(shape)shape.height+=height;
      else {shape={type:'rectangle',hole:false,x:bounds.x+start*step,y:bounds.y+row*step,width:Math.min((end-start+1)*step,bounds.width-start*step),height,rotation:0};shapes.push(shape);}
      current.set(key,shape);
    }
    previous=current;lastRow=row;
  }
  return shapes;
}
// Próbkowanie geometrii mapy, niezależne od widoczności i stanu drzwi.
// Sąsiedztwo czterokierunkowe zapobiega zlewaniu obszarów przez narożnik.
export function partitionMap({bounds,step,segments=[],doorSegments=[],existing=[]}){
  if(!bounds||![bounds.x,bounds.y,bounds.width,bounds.height,step].every(Number.isFinite)||step<1||bounds.width<=0||bounds.height<=0)throw Error('Niepoprawne wymiary mapy.');
  if(!segments.length)throw Error('Brak ścian lub drzwi wyznaczających obszary.');
  const cols=Math.ceil(bounds.width/step),rows=Math.ceil(bounds.height/step),size=cols*rows;
  if(size>limit)throw Error('Mapa jest za duża dla tej dokładności. Wybierz większą kratkę próbki.');
  if(segments.length>4000)throw Error('Za dużo odcinków ścian do jednego podziału.');
  const point=id=>{const x=id%cols,y=Math.floor(id/cols);return {x:bounds.x+x*step+Math.min(step,bounds.width-x*step)/2,y:bounds.y+y*step+Math.min(step,bounds.height-y*step)/2};};
  const blocked=new Uint8Array(size),east=new Uint8Array(size),south=new Uint8Array(size),byDoor=new Uint8Array(size);
  const doorKeys=new Set(doorSegments.map(c=>c.join(',')));
  let cost=0;
  for(const c of segments){
    if(c.length!==4||!c.every(Number.isFinite))continue;
    const isDoor=doorKeys.has(c.join(','));
    const minX=Math.max(0,Math.floor((Math.min(c[0],c[2])-bounds.x)/step)-1), maxX=Math.min(cols-1,Math.floor((Math.max(c[0],c[2])-bounds.x)/step)+1);
    const minY=Math.max(0,Math.floor((Math.min(c[1],c[3])-bounds.y)/step)-1), maxY=Math.min(rows-1,Math.floor((Math.max(c[1],c[3])-bounds.y)/step)+1);
    cost+=Math.max(0,maxX-minX+1)*Math.max(0,maxY-minY+1);
    if(cost>4e6)throw Error('Zbyt złożona geometria. Wybierz większą kratkę próbki.');
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      const id=y*cols+x,p=point(id);
      if(distanceToLine(p,c)<step*.08)blocked[id]=1;
      if(x+1<cols&&crossesSegment(p,point(id+1),c)){east[id]=1;if(isDoor){byDoor[id]=1;byDoor[id+1]=1;}}
      if(y+1<rows&&crossesSegment(p,point(id+cols),c)){south[id]=1;if(isDoor){byDoor[id]=1;byDoor[id+cols]=1;}}
    }
  }
  const visited=new Uint8Array(size),regions=[];
  for(let id=0;id<size;id++){
    if(visited[id]||blocked[id])continue;
    const cells=[id];visited[id]=1;let touchesEdge=false,overlap=false,hasDoor=false;
    for(let i=0;i<cells.length;i++){
      const cur=cells[i],x=cur%cols,y=Math.floor(cur/cols),p=point(cur);
      if(x===0||x===cols-1||y===0||y===rows-1)touchesEdge=true;
      if(byDoor[cur])hasDoor=true;
      if(!overlap)overlap=existing.some(contains=>contains(p));
      const neighbors=[x>0&&!east[cur-1]?cur-1:-1,x+1<cols&&!east[cur]?cur+1:-1,y>0&&!south[cur-cols]?cur-cols:-1,y+1<rows&&!south[cur]?cur+cols:-1];
      for(const next of neighbors)if(next>=0&&!visited[next]&&!blocked[next]){visited[next]=1;cells.push(next);}
    }
    const index=regions.length+1,shapes=mergeCells(cells,cols,bounds,step);
    regions.push({id:index,color:palette[(index-1)%palette.length],samples:cells.length,area:shapes.reduce((sum,r)=>sum+r.width*r.height,0),
      edge:touchesEdge,overlap,hasDoor,shapes,anchor:point(id)});
    if(regions.length>200)throw Error('Zbyt wiele drobnych obszarów. Sprawdź ściany lub zmniejsz dokładność.');
  }
  return {bounds,step,segments,regions};
}
export function proposedRegionDocuments(partition,ids,existingNames=[],namespace='cpr-horde-controller'){
  const selection=new Set(ids.map(Number)),names=new Set(existingNames),docs=[];
  for(const r of partition.regions){
    if(!selection.has(r.id))continue;
    if(r.overlap)throw Error('Propozycja pokrywa istniejący Region. Nie nadpisano go.');
    if(r.shapes.length>500)throw Error('Region jest zbyt złożony. Zmniejsz dokładność próbkowania.');
    let name='Auto R'+r.id,i=2;
    while(names.has(name))name='Auto R'+r.id+' ('+(i++)+')';
    names.add(name);docs.push({name,color:r.color,shapes:r.shapes.map(s=>({...s})),behaviors:[],flags:{[namespace]:{generatedRegion:true}}});
  }
  if(docs.length!==selection.size)throw Error('Nieaktualny wybór regionów.');
  if(docs.length>60)throw Error('Wybierz maksymalnie 60 regionów jednocześnie.');
  return docs;
}

/* Tylko domyślny wybór w edytorze mapy. MG może zaznaczyć obszar bez drzwi.
 * Zamknięty obrys wyposażenia nie jest automatycznie uznawany za pomieszczenie.
 */
export function regionRecommended(region,gridSize,{minimum=4,requireDoor=true}={}){
  return !region.overlap&&!region.edge&&(!requireDoor||region.hasDoor)&&region.area/(gridSize*gridSize)>=minimum;
}
