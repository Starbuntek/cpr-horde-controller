// Narrative objectives for virtual RPG scenes. No movement, dice or combat automation.
export const objectiveStates=Object.freeze({active:'Aktywny',paused:'Wstrzymany',completed:'Ukończony'});
export const objectivePriorities=Object.freeze({normal:'Zwykły',important:'Ważny'});
export function buildSceneObjective(input,regions=[]){
  const title=typeof input?.title==='string'?input.title.trim():'';
  const completion=typeof input?.completion==='string'?input.completion.trim():'';
  if(!title||title.length>120||!completion||completion.length>1000)throw new Error('Wpisz cel (1–120 znaków) i warunek ukończenia (1–1000 znaków).');
  if(!Object.hasOwn(objectiveStates,input.status)||!Object.hasOwn(objectivePriorities,input.priority))throw new Error('Wybierz prawidłowy stan i priorytet celu.');
  if(!Array.isArray(input.regionIds)||input.regionIds.length>50)throw new Error('Wybierz maksymalnie 50 regionów bieżącej sceny.');
  const available=new Map(regions.map(r=>[r.id,r]));
  const ids=[...new Set(input.regionIds)].filter(Boolean);
  if(ids.some(id=>typeof id!=='string'||!available.has(id)))throw new Error('Co najmniej jeden region nie jest dostępny na tej scenie.');
  return {title,completion,status:input.status,priority:input.priority,regions:ids.map(id=>({id,name:String(available.get(id).name??'Region')}))};
}
export function objectiveView(objective,regions=[]){
  if(!objective?.title)return null;
  const available=new Map(regions.map(r=>[r.id,r]));
  return {title:objective.title,completion:objective.completion,status:objective.status,priority:objective.priority,
    regions:(objective.regions??[]).map(r=>({name:String(available.get(r.id)?.name??r.name??'Region'),available:available.has(r.id)}))};
}

// Protected room assignments are scene-local RPG objectives, not physical barriers.
export function buildProtectedRooms(ids,regions=[]){
  if(!Array.isArray(ids)||ids.length>50)throw new Error('Wybierz maksymalnie 50 regionów bieżącej sceny.');
  const available=new Map(regions.map(r=>[r.id,r]));
  const unique=[...new Set(ids)];
  if(unique.some(id=>typeof id!=='string'||!available.has(id)))throw new Error('Co najmniej jeden region nie jest dostępny na tej scenie.');
  return unique.map(id=>({id,name:String(available.get(id).name??'Region')}));
}
export function protectedRoomView(stored=[],regions=[],visible=[],visionAvailable=false){
  const known=new Map(regions.map(r=>[r.id,r]));
  return stored.map(ref=>{
    const region=known.get(ref.id),observable=Boolean(visionAvailable&&region&&typeof region.contains==='function');
    return {name:String(region?.name??ref.name??'Region'),available:!!region,contacts:observable?visible.filter(t=>region.contains(t.point,t.elevation)).map(t=>String(t.name??'Kontakt')):null};
  });
}
