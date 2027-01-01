// Read-only fictional RPG character-sheet profiles for CPR Core 0.92.4.
// Independent descriptive game ratings, not game rules, orders or targeting.
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const normalized=s=>typeof s==='string'?s.trim().toLowerCase():'';
const val=(v,anchor)=>v===null?null:Math.min(1,v/anchor);
const rating=values=>values.some(v=>v===null)?null:Math.round(100*values.reduce((a,b)=>a+b,0)/values.length);
const shown=v=>v===null?'brak danych':String(v);
export function cprNpcProfile(actor,{localize=key=>key}={}){
  if(!actor||!['character','mook'].includes(actor.type))return null;
  const items=Array.from(actor.items?.contents??actor.items??[]);
  const stat=key=>num(actor.system?.stats?.[key]?.value);
  const skills=items.filter(i=>i.type==='skill');
  const matches=(item,name,slug)=>[item.name,item.flags?.babele?.originalName].some(s=>{
    const n=normalized(s);return n&&(n===normalized(name)||(slug&&n===normalized(localize('CPR.global.itemType.skill.'+slug))));
  });
  const skill=(name,slug=null)=>{
    const entries=skills.filter(i=>matches(i,name,slug)).map(i=>{
      const level=num(i.system?.level),attribute=stat(i.system?.stat);
      return level===null||attribute===null?null:attribute+level;
    }).filter(v=>v!==null);
    return entries.length?Math.max(...entries):null;
  };
  const weapons=items.filter(i=>i.type==='weapon'&&i.system?.equipped==='equipped');
  const best=(ranged)=>{
    const options=weapons.filter(i=>i.system?.isRanged===ranged).map(i=>{
      const name=i.system?.weaponSkill,base=skill(name);
      return base===null?null:{name,base};
    }).filter(Boolean).sort((a,b)=>b.base-a.base||String(a.name).localeCompare(String(b.name)));
    return options[0]??null;
  };
  const move=stat('move'),ref=stat('ref'),dex=stat('dex'),body=stat('body'),
    hp=num(actor.system?.derivedStats?.hp?.value),maxHp=num(actor.system?.derivedStats?.hp?.max),
    sp=num(actor.system?.externalData?.currentArmorBody?.value),
    perception=skill('Perception','perception'),evasion=skill('Evasion','evasion');
  const melee=best(false),ranged=best(true);
  const brawling=skill('Brawling','brawling');
  const close=melee??(brawling===null?null:{name:'Brawling',base:brawling});
  const role=(id,label,score,evidence)=>({id,label,score,evidence});
  return {
    stats:{move,ref,dex,body,hp,maxHp,sp,perception,evasion},
    roles:[
      role('scout','Zwiadowca',rating([val(move,8),val(perception,18)]),'MOVE '+shown(move)+'; Perception (baza) '+shown(perception)),
      role('melee','Wojownik wręcz',rating([val(evasion,18),val(close?.base??null,18)]),'DEX '+shown(dex)+'; Evasion (baza) '+shown(evasion)+(close?'; '+close.name+' (baza) '+close.base:'; brak potwierdzonej umiejętności wręcz')),
      role('ranged','Strzelec',rating([val(ranged?.base??null,18)]),'REF '+shown(ref)+(ranged?'; '+ranged.name+' (baza) '+ranged.base:'; brak potwierdzonej umiejętności wyposażonej broni dystansowej')),
      role('guard','Obrońca',rating([val(hp,50),val(sp,18),val(body,10)]),'HP '+shown(hp)+'/'+shown(maxHp)+'; SP ciała '+shown(sp)+'; BODY '+shown(body))
    ]
  };
}
