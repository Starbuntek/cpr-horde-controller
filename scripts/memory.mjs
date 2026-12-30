/* Pamięć fikcyjnych NPC w świecie gry. Dane wejściowe zawierają wyłącznie wykryte tokeny. */
const roomActive=(r,tick)=>Boolean(r.roomSearch&&tick<r.roomSearch.until);
const pending=(r,tick)=>!r.checked||roomActive(r,tick);
export const emptyMemory=()=>({tick:0,contactSince:null,alerted:false,records:[]});
export function observeMemory(previous,visible,{ttl=3,advance=false}={}){
  const base=previous??emptyMemory(),tick=(Number(base.tick)||0)+(advance?1:0);
  const seen=new Set(visible.map(t=>t.id));
  const records=new Map((base.records??[]).filter(r=>tick-r.lastSeen<ttl||roomActive(r,tick)||seen.has(r.id)).map(r=>[r.id,{...r}]));
  for(const t of visible){
    // Nigdy nie aktualizujemy współrzędnych osoby, której nie ma w widocznej puli.
    records.set(t.id,{id:t.id,name:t.name,x:t.x,y:t.y,w:t.w,h:t.h,lastSeen:tick,elevation:t.elevation??0,checked:false});
  }
  const contactSince=visible.length?(base.contactSince??tick):null;
  const outstanding=[...records.values()].some(r=>pending(r,tick));
  const alerted=Boolean((outstanding||visible.length)&&(base.alerted||(contactSince!==null&&tick>contactSince)));
  return {tick,contactSince,alerted,records:[...records.values()].sort((a,b)=>a.id.localeCompare(b.id))};
}
export function memoryView(memory,visibleIds=[],ttl=3){
  const m=memory??emptyMemory(),visible=new Set(visibleIds);
  const records=(m.records??[]).filter(r=>m.tick-r.lastSeen<ttl||roomActive(r,m.tick)||visible.has(r.id)).map(r=>({...r,visible:visible.has(r.id),age:m.tick-r.lastSeen}));
  const lost=records.filter(r=>!r.visible&&pending(r,m.tick));
  const status=visible.size?(m.alerted?'alarm':'suspicion'):lost.length?'search':'calm';
  return {tick:m.tick,status,records,lost};
}
export function checkMemory(memory,ids){
  const set=new Set(ids);return {...memory,records:memory.records.map(r=>set.has(r.id)?{...r,checked:true}:r)};
}
// Dodatkowy, ograniczony etap: sprawdzenie oznaczonych Regionów po dotarciu.
export function updateRoomMemory(memory,{start=[],visited=[],done=[]}={}){
  const begin=new Set(start),finish=new Set(done);
  return {...memory,records:memory.records.map(r=>{
    if(finish.has(r.id))return {...r,checked:true,roomSearch:null};
    if(begin.has(r.id))return {...r,checked:true,roomSearch:{until:memory.tick+6,visited:[]}};
    const region=visited.find(p=>p.goalId===r.id);
    if(region&&roomActive(r,memory.tick))return {...r,roomSearch:{...r.roomSearch,visited:[...new Set([...r.roomSearch.visited,region.regionId])]}};
    return r;
  })};
}
// Kąt kamery na mapie obracamy po zadanym łuku, z odbiciem na krańcach.
export function cameraSweep(base,span=180,step=45){
  return {base:((Number(base)||0)%360+360)%360,span:Math.max(1,Math.min(360,Number(span)||180)),step:Math.max(1,Math.min(180,Number(step)||45)),offset:0,direction:1};
}
export function nextCamera(s){
  const half=s.span/2,offset=Math.max(-half,Math.min(half,s.offset+s.step*s.direction));
  const direction=offset>=half?-1:offset<=-half?1:s.direction;
  return {sweep:{...s,offset,direction},rotation:((s.base+offset)%360+360)%360};
}

// Wspólny cykl sceny RPG. Alarm nie rozpoczyna walki bez decyzji MG.
export function aresBehavior({view,shared,memory,eyes,errors=0,assigned=0}){
  if(!shared||!memory)return {mode:null,message:'Włącz wspólny wzrok i zbieranie obserwacji.'};
  if(errors||!eyes)return {mode:null,message:'Sprawdź Vision obserwatorów przed wykonaniem kroku.'};
  if(view.status==='alarm')return {mode:null,message:'ALARM — kontakt potwierdzony. MG wybiera dalsze zachowanie.'};
  if(view.status==='suspicion')return {mode:null,message:'PODEJRZENIE — wykryto kontakt. Poczekaj na następny krok obserwacji.'};
  if(view.status==='search')return {mode:'search',message:view.lost?.some(r=>r.roomSearch)?'POSZUKIWANIE — sprawdzaj pobliskie Regiony.':'POSZUKIWANIE — sprawdź ostatni znany punkt.'};
  if(assigned)return {mode:'patrol',message:'SPOKÓJ — kontynuuj przypisane trasy.'};
  return {mode:null,message:'SPOKÓJ — brak przypisanych tras; NPC pozostają na miejscach.'};
}
