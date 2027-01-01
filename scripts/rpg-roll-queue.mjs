// Sequential, GM-selected dice checks for the tabletop Cyberpunk RED system.
// No target choice, injury application, game-turn advancement, or custom formulas.
export const supportedCprVersion='0.92.4';
export const isSupportedCpr=system=>system?.id==='cyberpunk-red-core'&&[supportedCprVersion,'v'+supportedCprVersion].includes(system.version);
export function nativeQueueItems(actor){
  return Array.from(actor?.items?.contents??actor?.items??[]).filter(i=>
    i?.type==='weapon'&&typeof i.id==='string'&&typeof i.createRoll==='function'&&typeof i.confirmRoll==='function'
  ).map(i=>({id:i.id,name:String(i.name??'Przedmiot RPG')}));
}
export function normalizeQueue(rows){
  if(!Array.isArray(rows)||rows.length>40)throw new Error('Zaznacz maksymalnie 40 akcji RPG.');
  const used=new Set();
  return rows.map(r=>{
    if(typeof r?.tokenId!=='string'||!r.tokenId||typeof r?.itemId!=='string'||!r.itemId||used.has(r.tokenId))throw new Error('Wybierz po jednej akcji na NPC.');
    used.add(r.tokenId);return {tokenId:r.tokenId,itemId:r.itemId};
  });
}
export async function executeNativeQueue(rows,{resolve,speaker,render}){
  const list=normalizeQueue(rows);
  if(!list.length)throw new Error('Najpierw wybierz akcje.');
  // Check all inputs before the first potentially stateful native roll.
  for(const entry of list)resolve(entry);
  let completed=0;
  for(const entry of list){
    try{
      const {item,actor,token}=resolve(entry);
      let roll=item.createRoll('attack',actor,{skipPrompt:false,rollType:'attack'});
      if(!roll||typeof roll.handleRollDialog!=='function'||typeof roll.roll!=='function')throw new Error('Brak zgodnego dialogu CPR.');
      const confirmed=await roll.handleRollDialog({ctrlKey:false,type:'macro'},actor,item);
      if(!confirmed)return {completed,total:list.length,status:'cancelled'};
      // Revalidate after the user closes the native dialog; never execute a stale selection.
      const current=resolve(entry);
      if(current.item!==item||current.actor!==actor||current.token!==token)throw new Error('Zmienił się przedmiot lub token.');
      roll=await item.confirmRoll(roll);
      if(!roll||typeof roll.roll!=='function')throw new Error('System CPR nie potwierdził rzutu.');
      await roll.roll();
      roll.entityData={...speaker(token,actor),item:item.id};
      await render(roll);
      completed++;
    }catch(error){return {completed,total:list.length,status:'failed',message:String(error.message??error)};}
  }
  return {completed,total:list.length,status:'complete'};
}
