/* Oddzielny edytor MG do tworzenia RegionDocument, bez oznaczania ich jako zadań NPC. */
import {mapBoundaries,partitionMap,proposedRegionDocuments,regionRecommended} from './map-regions.mjs';
import {escape} from './panel.mjs';
const NS='cpr-horde-controller';
let editor=null;
function requireGM(){
  if(!game.user.isGM)throw Error('Tylko MG.');
  if(!canvas?.ready||!canvas.scene)throw Error('Otwórz scenę.');
  if(canvas.scene.grid.type!==CONST.GRID_TYPES.SQUARE)throw Error('Automatyczne regiony obsługują sceny z kwadratową siatką.');
}
function options(detail=2){
  requireGM();
  if(![1,2].includes(detail))throw Error('Nieznana dokładność.');
  const scene=canvas.scene,rect=canvas.dimensions.sceneRect;
  const bounds={x:rect.x,y:rect.y,width:rect.width,height:rect.height};
  const step=Math.max(1,Math.round(canvas.grid.size/detail));
  const segments=mapBoundaries(scene.walls),doorSegments=mapBoundaries(Array.from(scene.walls).filter(w=>Number(w.door)>0));
  const docs=Array.from(scene.regions?.contents??scene.regions??[]);
  const placeables=canvas.regions?.placeables??[];
  // Jeśli warstwa / istniejący Region nie jest gotowy, nie ryzykujemy duplikacji.
  if(docs.some(d=>!placeables.some(r=>r.document.id===d.id&&typeof r.testPoint==='function')))throw Error('Nie załadowano wszystkich istniejących Regionów.');
  const existing=placeables.map(r=>p=>r.testPoint(p,0));
  const stamp=JSON.stringify({scene:scene.id,bounds,step,segments,doorSegments,regions:docs.map(d=>[d.id,d.name,d.shapes,d.elevation])});
  return {scene,bounds,step,segments,doorSegments,existing,stamp,names:docs.map(d=>d.name)};
}
export function previewMapRegions(detail=2){
  const o=options(detail);
  return {...partitionMap(o),sceneId:o.scene.id,stamp:o.stamp,detail};
}
export async function createMapRegions(preview,ids){
  const o=options(preview?.detail);
  if(o.scene.id!==preview.sceneId||o.stamp!==preview.stamp)throw Error('Geometria lub istniejące Regiony zmieniły się. Przelicz podgląd.');
  // Nigdy nie zapisujemy kształtów przesłanych przez UI: zawsze liczymy świeże dane.
  const current=partitionMap(o),docs=proposedRegionDocuments(current,ids,o.names,NS);
  if(!docs.length)throw Error('Wybierz co najmniej jeden Region.');
  const created=await o.scene.createEmbeddedDocuments('Region',docs);
  return created;
}
function previewMarkup(p,settings){
  const recommended=r=>regionRecommended(r,canvas.grid.size,settings);
  const {bounds:b,regions,segments}=p;
  const view=[b.x,b.y,b.width,b.height].join(' ');
  const shapes=regions.flatMap(r=>r.shapes.map(s=>`<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" fill="${r.color}" opacity="${(r.overlap||r.edge)?0.16:0.36}" />`)).join('');
  const lines=segments.map(c=>`<line x1="${c[0]}" y1="${c[1]}" x2="${c[2]}" y2="${c[3]}" stroke="#e2ecf0" stroke-width="2" vector-effect="non-scaling-stroke" />`).join('');
  const labels=regions.map(r=>`<text x="${r.anchor.x}" y="${r.anchor.y}" fill="#f3f9ff" stroke="#11212b" paint-order="stroke" stroke-width="${p.step*.08}" font-size="${Math.max(p.step*.7,b.width/90)}">R${r.id}</text>`).join('');
  const list=regions.map(r=>`<label class="hc-region-row"><input type="checkbox" data-region-id="${r.id}" ${r.overlap?'disabled':recommended(r)?'checked':''}><span style="color:${r.color}">R${r.id}</span> · ${(r.area/(canvas.grid.size**2)).toFixed(1)} pól ${[r.overlap?'istniejący Region (pominięty)':'',r.edge?'styk z brzegiem mapy':'',!r.hasDoor?'brak drzwi':'',r.area/(canvas.grid.size**2)<settings.minimum?'poniżej minimum pól':''].filter(Boolean).map(reason=>'· '+reason).join(' ')}</label>`).join('');
  return `<p class="hc-help">Wykryto ${regions.length} obszarów; proponowane pomieszczenia: ${regions.filter(recommended).length}. Dokładność: ${p.detail===2?'½ kratki':'1 kratka'}. Jasne ściany, kolorowa siatka to przybliżony podział.</p>
    <svg viewBox="${view}" style="width:100%;height:220px;background:#0a1a24;border:1px solid #41616c" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Podgląd proponowanych regionów RPG">${shapes}${lines}${labels}</svg>
    <div style="max-height:180px;overflow:auto;display:grid;gap:4px">${list}</div>
    <p class="hc-help">Domyślny wybór stosuje próg powierzchni i drzwi, odrzucając obrysy wyposażenia bez wejścia. Regiony są zwykłymi dokumentami Foundry; nie zmieniają poleceń Aresa.</p>`;
}
export function openRegionEditor(){
  requireGM();if(editor?.rendered){editor.bringToTop();return;}
  let preview=null,busy=false;
  editor=new Dialog({
    title:'Automatyczne Regiony RPG',
    content:`<div class="hc-region-editor"><p>Oblicz podział mapy z istniejących ścian i drzwi. Otwarte drzwi pozostają granicą.</p>
      <label>Dokładność <select data-region-detail><option value="2">½ kratki</option><option value="1">1 kratka (szybciej)</option></select></label>
      <label>Minimum pól <input type="number" min="1" max="100" step="1" value="4" data-region-minimum></label>
      <label><input type="checkbox" checked data-region-require-door> Domyślnie tylko obszary z drzwiami</label>
      <button type="button" data-region-preview>Przelicz podgląd</button><div data-region-results aria-live="polite"></div>
      <button type="button" data-region-create disabled>Utwórz zaznaczone Regiony</button>
      <p class="hc-help">Nic nie powstanie przed zatwierdzeniem. Istniejące Regiony pozostają bez zmian. Kształty są przybliżeniem na siatce.</p></div>`,
    buttons:{close:{label:'Zamknij'}},
    render:html=>{
      html.closest('.window-app').addClass('cpr-horde-dialog');
      const display=()=>{
        if(busy)return;
        try{preview=previewMapRegions(Number(html.find('[data-region-detail]').val()));html.find('[data-region-results]').html(previewMarkup(preview,{minimum:Math.max(1,Math.min(100,Number(html.find('[data-region-minimum]').val())||4)),requireDoor:html.find('[data-region-require-door]').is(':checked')}));html.find('[data-region-create]').prop('disabled',!preview.regions.some(r=>!r.overlap));}
        catch(error){preview=null;html.find('[data-region-results]').text(error.message??String(error));html.find('[data-region-create]').prop('disabled',true);}
      };
      html.on('click','[data-region-preview]',display);
      html.on('change','[data-region-detail], [data-region-minimum], [data-region-require-door]',display);
      html.on('click','[data-region-create]',async()=>{
        if(busy||!preview)return;
        const ids=html.find('[data-region-id]:checked:not(:disabled)').toArray().map(e=>Number(e.dataset.regionId));
        if(!ids.length)return ui.notifications.warn('Nie zaznaczono obszarów.');
        busy=true;html.find('[data-region-create]').prop('disabled',true);
        try{const created=await createMapRegions(preview,ids);ui.notifications.info('Utworzono Regiony RPG: '+created.length+'.');}
        catch(error){ui.notifications.warn(error.message??String(error));}
        finally{busy=false;display();}
      });
      display();
    }
  },{width:580,resizable:true});
  editor.render(true);
}
