/** Read-only topology of explicitly scoped fictional Foundry V12 scenes.
 * No token coordinates, movement, permission changes or game-state writes. */
const rows=value=>Array.from(value?.contents??value??[]);
const id=doc=>String(doc?.id??doc?._id??'');
const label=(doc,fallback)=>String(doc?.name??fallback);
const regionUuid=(scene,region)=>'Scene.'+id(scene)+'.Region.'+id(region);

export function buildSceneLinks(scenes,currentSceneId,groupName=null){
  const sceneMap=new Map(rows(scenes).filter(s=>id(s)).map(s=>[id(s),s]));
  const regionMap=new Map();
  for(const scene of sceneMap.values()){
    for(const region of rows(scene.regions)){
      if(id(region))regionMap.set(regionUuid(scene,region),{scene,region});
    }
  }
  const links=[];
  for(const [from,{scene,region}] of regionMap){
    for(const behavior of rows(region.behaviors)){
      if(behavior.type!=='teleportToken')continue;
      const destination=String(behavior.system?.destination??'');
      const match=/^Scene\.([^.]+)\.Region\.([^.]+)$/.exec(destination);
      const target=regionMap.get(destination);
      let status='linked';
      if(behavior.disabled===true)status='disabled';
      else if(!match)status='missing';
      else if(!sceneMap.has(match[1]))status='outside';
      else if(!target)status='missing';
      else if(id(scene)===id(target.scene))status='local';
      links.push({
        from,fromScene:id(scene),fromName:label(scene,'Scena RPG'),fromRegion:label(region,'Region'),
        to:target?destination:null,toScene:target?id(target.scene):null,
        toName:target?label(target.scene,'Scena RPG'):null,toRegion:target?label(target.region,'Region'):null,
        choice:behavior.system?.choice===true,status
      });
    }
  }
  const between=links.filter(link=>link.status==='linked');
  const paired=between.map(link=>({...link,returnLink:between.some(other=>other.fromScene===link.toScene&&other.toScene===link.fromScene)}));
  // Landing regions without teleport behaviors are not exits. Do not invent links.
  const sceneRows=[...sceneMap.values()].map(scene=>({
    id:id(scene),name:label(scene,'Scena RPG'),
    outgoing:between.filter(link=>link.fromScene===id(scene)).length,
    incoming:between.filter(link=>link.toScene===id(scene)).length
  }));
  return {currentSceneId,groupName,scenes:sceneRows,links:links.map(link=>link.status==='linked'?paired[between.indexOf(link)]:link),linked:between.length};
}
