/* Pamięć fikcyjnych NPC w świecie gry. Dane wejściowe zawierają wyłącznie wykryte tokeny. */
const roomActive=(r,tick)=>Boolean(r.roomSearch&&tick<r.roomSearch.until);
const pending=(r,tick)=>!r.checked||roomActive(r,tick);
export const emptyMemory=()=>({tick:0,contactSince:null,alerted:false,hostile:false,seenContact:false,records:[],recent:[],noise:null});
// Older saved memory may already contain real observations.
const hadContact=m=>Boolean(m?.seenContact||m?.records?.length||m?.recent?.length||m?.contactSince!=null);
export function observeMemory(previous,visible,{ttl=3,advance=false,alarmTrigger="contact"}={}){
  const base=previous??emptyMemory(),tick=(Number(base.tick)||0)+(advance?1:0);
  const seen=new Set(visible.map(t=>t.id));
  const records=new Map((base.records??[]).filter(r=>tick-r.lastSeen<ttl||roomActive(r,tick)||seen.has(r.id)).map(r=>[r.id,{...r}]));
  for(const t of visible){
    // Nigdy nie aktualizujemy współrzędnych osoby, której nie ma w widocznej puli.
    records.set(t.id,{id:t.id,name:t.name,x:t.x,y:t.y,w:t.w,h:t.h,lastSeen:tick,elevation:t.elevation??0,checked:false,inspected:base.contactSince!==null?(records.get(t.id)?.inspected??[]):[]});
  }
  const contactSince=visible.length?(base.contactSince??tick):null;
  const outstanding=[...records.values()].some(r=>pending(r,tick));
  const hostile=base.hostile===true;
  const alerted=Boolean((outstanding||visible.length)&&(hostile||(alarmTrigger==='contact'&&(base.alerted||(contactSince!==null&&tick>contactSince)))));
  // Sygnały fikcyjnej planszy utrzymują chwilowe zainteresowanie po wygaśnięciu alarmu.
  const signals=new Map((base.recent??[]).filter(r=>tick-r.tick<12).map(r=>[r.id,r]));
  for(const t of visible)signals.set(t.id,{id:t.id,x:t.x+t.w/2,y:t.y+t.h/2,tick});
  const recent=[...signals.values()].sort((a,b)=>b.tick-a.tick||a.id.localeCompare(b.id)).slice(0,64);
  return {tick,contactSince,alerted,hostile,seenContact:hadContact(base)||visible.length>0,records:[...records.values()].sort((a,b)=>a.id.localeCompare(b.id)),recent,noise:base.noise&&tick<=base.noise.until?base.noise:null};
}
// Osobna operacja MG: usuwa wyłącznie pozycje utraconych kontaktów.
export function forgetLastPositions(memory,visibleIds=[]){
  const m=memory??emptyMemory(),visible=new Set(visibleIds);
  return {...m,seenContact:hadContact(m),records:(m.records??[]).filter(r=>visible.has(r.id)),recent:(m.recent??[]).filter(r=>visible.has(r.id))};
}
export function memoryView(memory,visibleIds=[],ttl=3){
  const m=memory??emptyMemory(),visible=new Set(visibleIds);
  const records=(m.records??[]).filter(r=>m.tick-r.lastSeen<ttl||roomActive(r,m.tick)||visible.has(r.id)).map(r=>({...r,visible:visible.has(r.id),age:m.tick-r.lastSeen}));
  const lost=records.filter(r=>!r.visible&&pending(r,m.tick));
  const noise=m.noise&&m.tick<=m.noise.until?m.noise:null;
  const status=visible.size?((m.alerted||m.hostile)?'alarm':'suspicion'):(lost.length||noise)?'search':'calm';
  return {tick:m.tick,status,records,lost,noise,seenContact:hadContact(m),hostile:m.hostile===true,sustained:visible.size>0&&m.contactSince!=null&&m.tick>m.contactSince};
}
// Etapy stanu sceny RPG; wrogość jest deklaracją MG, nie wynikiem samej obserwacji.
export function alertLevel(view,override=null){
  if(Number.isInteger(override)&&override>=1&&override<=4)return override;
  if(view.hostile||view.status==='alarm')return 4;
  if(view.status==='search'||(view.status==='suspicion'&&view.sustained))return 3;
  return view.status==='suspicion'||view.seenContact?2:1;
}
// Oddzielne, ręcznie zgłoszone zdarzenie gry: nigdy nie udaje gracza.
export function setNoise(memory,point,ttl=8){
  const m=memory??emptyMemory();
  return {...m,noise:point?{x:point.x,y:point.y,w:point.w,h:point.h,until:m.tick+Math.max(1,Math.min(60,Math.floor(Number(ttl)||8))),...(point.gameSignal?{gameSignal:point.gameSignal}:{})}:null};
}
export function setHostility(memory,hostile){
  const m=memory??emptyMemory();
  return {...m,hostile:Boolean(hostile),alerted:Boolean(hostile),contactSince:hostile?m.contactSince:null};
}
export function updateInspectionMemory(memory,visits){
  return {...memory,records:memory.records.map(r=>{
    const ids=visits.filter(v=>v.goalId===r.id).map(v=>v.regionId);
    return ids.length?{...r,inspected:[...new Set([...(r.inspected??[]),...ids])]}:r;
  })};
}
export function checkMemory(memory,ids){
  const set=new Set(ids);return {...memory,records:memory.records.map(r=>set.has(r.id)?{...r,checked:true}:r)};
}
// Dodatkowy, ograniczony etap: sprawdzenie oznaczonych Regionów po dotarciu.
export function updateRoomMemory(memory,{start=[],visited=[],done=[]}={}){
  const begin=new Set(start),finish=new Set(done);
  return {...memory,records:memory.records.map(r=>{
    if(finish.has(r.id))return {...r,checked:true,roomSearch:null};
    if(begin.has(r.id))return {...r,checked:true,roomSearch:{until:memory.tick+6,visited:r.inspected??[]}};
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
export function aresBehavior({view,shared,memory,eyes,errors=0,assigned=0,alarmResponse="hold",alarmTrigger="contact",override=null}){
  if(!shared||!memory)return {mode:null,message:'Włącz wspólny wzrok i zbieranie obserwacji.'};
  if(errors||!eyes)return {mode:null,message:'Sprawdź Vision obserwatorów przed wykonaniem kroku.'};
  // Polecenie MG jest nadpisaniem zachowania w grze, bez modyfikacji pamięci.
  if(Number.isInteger(override)&&override>=1&&override<=4){
    const visible=view.status==='alarm'||view.status==='suspicion';
    // Sygnał umieszczony przez MG to osobne zdarzenie gry, nie wykrycie postaci.
    if(override===1&&view.noise)return {mode:'noise',message:'RĘCZNY 1 - sprawdź zgłoszoną dywersję, pozostali patrolują.'};
    if(override===1)return assigned?{mode:'patrol',message:'RĘCZNY 1 — kontynuuj patrol.'}:{mode:null,message:'RĘCZNY 1 — spokój, brak tras.'};
    if(override===4&&visible){
      const response=['rush','cover','retreat','charge'].includes(alarmResponse)?alarmResponse:null;
      return {mode:response,message:'RĘCZNY 4 — reakcja alarmowa wybrana przez MG.'};
    }
    if(override<=3&&visible)return {mode:'investigate',message:'RĘCZNY '+override+' — sprawdzaj kontakt bez ataku.'};
    if(view.lost?.length)return {mode:'search',message:'RĘCZNY '+override+' — sprawdź zapamiętany punkt.'};
    if(view.noise)return {mode:'noise',message:'RĘCZNY '+override+' — sprawdź zgłoszone zdarzenie.'};
    if(override===3)return {mode:'guardpatrol',message:'RĘCZNY 3 — pilnuj oznaczonych punktów i patroluj.'};
    return {mode:null,message:'RĘCZNY '+override+' — brak znanych kontaktów.'};
  }
  if(view.status==='alarm'){
    const labels={rush:'Podejście',cover:'Podejście z osłonami',retreat:'Wycofanie',charge:'Szarża'};
    return labels[alarmResponse]?{mode:alarmResponse,message:'ALARM — wybrana reakcja: '+labels[alarmResponse]}:{mode:null,message:'ALARM — reakcja: czekaj na decyzję MG.'};
  }
  if(view.status==='suspicion')return alarmTrigger==='aggression'?{mode:'investigate',message:view.sustained?'POSZUKIWANIE — sprawdzaj kontakt i punkty 5.':'PODEJRZENIE — sprawdź kontakt, bez ataku.'}:{mode:null,message:'PODEJRZENIE — wykryto kontakt. Poczekaj na następny krok obserwacji.'};
  if(view.status==='search'&&view.noise&&!view.lost?.length)return {mode:'noise',message:'DYWERSJA — jeden NPC sprawdza zdarzenie, reszta patroluje.'};
  if(view.status==='search')return {mode:'search',message:view.lost?.some(r=>r.roomSearch)?'POSZUKIWANIE — sprawdzaj pobliskie Regiony.':'POSZUKIWANIE — sprawdź ostatni znany punkt.'};
  if(view.hostile)return assigned?{mode:'patrol',message:'ELIMINACJA — brak znanych celów, kontynuuj patrol.'}:{mode:null,message:'ELIMINACJA — brak znanych celów, oczekuj na obserwację.'};
  if(assigned)return {mode:'patrol',message:'SPOKÓJ — kontynuuj przypisane trasy.'};
  return {mode:null,message:'SPOKÓJ — brak przypisanych tras; NPC pozostają na miejscach.'};
}

// Łączymy tylko numer stanu fikcyjnej sieci scen, nigdy rekordy postaci.
export function mergedAlertLevel(view,override=null,network=1){
  if(Number.isInteger(override)&&override>=1&&override<=4)return override;
  return Math.max(alertLevel(view),Math.max(1,Math.min(4,Number(network)||1)));
}
export function localBroadcastLevel(view){
  // Zwykła lokalna dywersja nie jest faktycznym wykryciem postaci.
  if(view.status==='search'&&view.noise&&!view.lost?.length&&!view.hostile)return view.seenContact?2:1;
  return alertLevel(view);
}
// Only lower the fictional shared level after the recorded searches settle.
// Unknown/off-screen active memories never count as a completed search.
export function nextSharedAlert(previous,local,otherMemories=[],ttl=3){
  if(local>previous)return local;
  if(previous!==3||local>2)return previous;
  const unresolved=otherMemories.some(m=>m&&(m.hostile||m.alerted||m.contactSince!=null||localBroadcastLevel(memoryView(m,[],ttl))>=3));
  return unresolved?3:2;
}
export function networkBehavior(input,network=1){
  if(input.override!=null||network<=alertLevel(input.view)||!input.shared||!input.memory||!input.eyes||input.errors)
    return aresBehavior(input);
  const local=input.view,behavior=aresBehavior({...input,override:network});
  if(!behavior.mode&&local.status==='calm'){
    if(network>=3)return {mode:'guardpatrol',message:'SIEĆ '+network+' — brak lokalnego kontaktu, pilnuj oznaczonych punktów.'};
    if(input.assigned)return {mode:'patrol',message:'SIEĆ 2 — podwyższona gotowość, kontynuuj patrol.'};
  }
  return {...behavior,message:behavior.message.replace(/^RĘCZNY/,'SIEĆ')};
}
