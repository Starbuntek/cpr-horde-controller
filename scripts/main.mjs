import { signalJournal, gameSignal, queueGameSignal, resolveGameSignal, gameSignalBehavior } from './rpg-signals.mjs';
import { buildNpcTask, holdingNpcTask, npcTaskRoster } from './npc-tasks.mjs';
import { cprNpcProfile } from './npc-profile.mjs';
import { emptyPatrolJournal, roomGridCells, notePatrolPoint, recordPatrolTraversals, patrolTrialStamp } from './patrol-journal.mjs';
import { defaultPlaybackPace, normalizePlaybackPace, playbackPaceLabel, movementPresentation, awaitVisualStep, rotationFrames, rotationPresentation, normalizeRotation, movementFacing } from './playback.mjs';
import { nativeQueueItems, executeNativeQueue, isSupportedCpr } from './rpg-roll-queue.mjs';
import { buildSceneObjective, objectiveView, buildProtectedRooms, protectedRoomView } from './scene-objective.mjs';
import { openRegionEditor, previewMapRegions, createMapRegions } from './region-editor.mjs';
import { planHorde, planSearch, overlaps, selectStepBatch, planNoise } from './planner.mjs';
import { createObserver, sharedSight, tokenSamples, fullyOutsideSight, adjustedOrigin, nearWall, distanceToSegment } from './vision.mjs';
import { planRoomSearch, planContactInvestigation, ordinaryDoor } from './room-search.mjs';
import { closedDoorBlocks, crossesSegment, passableClosedDoor, ordinaryDoorGeometry, sameDoor, doorSurfaceSamples, doorOccupied, advanceDoorQueue, noteDoorStates, oppositeDoorRegion, updateDoorClue } from './doors.mjs';
import { collectZones } from './zones.mjs';
import { assessRisk, threatValue } from './risk.mjs';
import { decisionReport as buildDecisionReport } from './diagnostics.mjs';
import {buildSceneLinks} from './scene-links.mjs';
import {buildSceneReadiness} from './scene-readiness.mjs';
import {buildMemoryBackup} from './memory-backup.mjs';
import {MODULE_VERSION} from './version.mjs';
import { knowledgeSnapshot, contactInterruptionMessage, normalizeInitialKnowledge } from './knowledge.mjs';
import { appendOutcome, emptyOutcomes, planOutcomeContext, activeOutcomeTask, addTaskStep, undoTaskStep, finishOutcomeTask, pendingOutcomes, pendingOutcomeLimit, removePendingOutcome, resolvePendingOutcome, newRegionProposals, reviewOutcomeLesson } from './outcomes.mjs';
import { appendRelation, assessRelations, emptyRelations } from './relations.mjs';
import {appendCharacterRelation,emptyCharacterRelations,summarizeCharacterRelations} from './character-relations.mjs';
import { appendPattern, emptyPatterns, emptyInterpretations, reviewHypothesis, visibilityProposals, enqueueProposals, resolveProposal } from './patterns.mjs';
import { limitBehavior, defaultDomains, normalizeDomains, domainCapabilities, appendExperience } from './development.mjs';
import { emptyMemory, observeMemory, memoryView, forgetLastPositions, setHostility, checkMemory, updateRoomMemory, updateInspectionMemory, cameraSweep, nextCamera, aresBehavior, alertLevel, setNoise, mergedAlertLevel, localBroadcastLevel, nextSharedAlert, networkBehavior } from './memory.mjs';
import { collectRoutes, collectRegionPatrolRoutes, regionPatrolRoute, routeName, patrolWeight, regularRoutes, planPatrol, planRegionPatrolWithPause, regionLookDistance, regionLookAfterMove, planAdaptivePatrol, advancePatrolHistory, autoAssignRoutes, planGuards, protectedPatrolIds } from './patrol.mjs';
import { escape, syncNetworkName, panelMarkup, experienceMarkup, relationMarkup, characterRelationsMarkup, sceneReadinessMarkup, sceneLinksMarkup, outcomesMarkup, pendingOutcomeOptionsMarkup, regionReviewOptions, activeTaskMarkup, patternJournalMarkup, proposalMarkup, knowledgeMarkup, domainProgressMarkup, patrolEditorMarkup, objectiveMarkup, objectiveEditorMarkup, protectedRoomsMarkup, protectedRoomsEditorMarkup, rollQueueMarkup, npcTaskEditorMarkup, npcTaskRosterMarkup, patrolJournalMarkup, signalLearningMarkup, alertMeterMarkup, metricsMarkup, detectedMarkup, tokenLabels, stateMarkup, visibilityMarkup, membersMarkup, planMarkup, riskMarkup, memoryMarkup, patrolMarkup } from './panel.mjs';

// Identyfikator modułu jest również przestrzenią nazw dla flag i ustawień Foundry.
const ID = 'cpr-horde-controller';
const FLAG = 'role';
let panel = null;
let patrolEditor=null;
let objectiveEditor=null,protectedRoomsEditor=null,rollQueueEditor=null,npcTaskEditor=null;
let draft = null; // plan czekający na akceptację MG
let last = null; // pozycje pozwalające cofnąć ostatni ruch
let lastPlan = null;
let patternWrites=Promise.resolve(),visibilityBaseline=null;
let outcomeWrites=Promise.resolve(); // serializuje zapisy kolejki i ocen w tym kliencie
let busy = false;
let priorityId = null; // priorytet MG dla danej sceny
let targetMode = 'auto';
let distribution = 'balanced';
let visionCache = null;
let observationTimer=null, memoryQueue=Promise.resolve();
let patrolPlacement=null;

const cfg = () => game.settings.get(ID, 'mode');
const developmentStats=()=>normalizeDomains(game.settings.get(ID,'developmentStats')??defaultDomains());
const development=()=>domainCapabilities(developmentStats());
const alertOverride=()=>{const v=canvas.scene.getFlag(ID,'alertOverride');return Number.isInteger(v)&&v>=1&&v<=4?v:null;};
// Członkostwo wykrywamy po oznaczeniach TokenDocument na scenach świata gry.
// Domyślna sieć jest wspólna; nazwane grupy i wyłączenie są opcjonalne.
function sceneGroup(scene=canvas.scene){
  const value=scene?.getFlag?.(ID,'alertNetwork');
  if(value===false)return null;
  if(typeof value==='string'&&value.trim())return {name:value.trim(),key:'group:'+value.normalize('NFKC').trim().toLowerCase(),automatic:false};
  const docs=scene?.id===canvas.scene?.id?canvas.tokens?.placeables?.map(t=>t.document):scene?.tokens?.contents??Array.from(scene?.tokens??[]);
  if((docs??[]).some(t=>['horde','sensor'].includes(t.getFlag?.(ID,FLAG))))return {name:'Sieć wspólna Aresa',key:'auto',automatic:true};
  return null;
}
function networkGroup(scene=canvas.scene){
  const group=sceneGroup(scene);if(!group)return null;
  const scenes=[...(game.scenes?.contents??Array.from(game.scenes??[]))];
  if(!scenes.some(s=>s.id===scene.id))scenes.push(scene);
  return {...group,scenes:scenes.filter(s=>sceneGroup(s)?.key===group.key)};
}
function sharedLevel(scene=canvas.scene){
  if(!development().network)return 1;
  const group=networkGroup(scene);
  if(!group||group.scenes.length<2)return 1;
  return Math.max(1,Math.min(4,Number((game.settings.get(ID,'alertNetworks')??{})[group.key])||1));
}
async function setNetworkLevel(group,level,raiseOnly=false){
  if(!group)return;
  const settings={...(game.settings.get(ID,'alertNetworks')??{})};
  const previous=Math.max(1,Math.min(4,Number(settings[group.key])||1));
  if((raiseOnly&&level<=previous)||(!raiseOnly&&level===previous))return;
  settings[group.key]=level;await game.settings.set(ID,'alertNetworks',settings);
}
async function shareLocalAlert(scene,view){
  if(!development().network)return;
  const group=networkGroup(scene);
  if(group?.scenes.length>=2){
    const previous=sharedLevel(scene),others=group.scenes.filter(s=>s.id!==scene.id).map(s=>s.getFlag?.(ID,'memory'));
    const next=nextSharedAlert(previous,localBroadcastLevel(view),others,memoryTTL());
    await setNetworkLevel(group,next);
  }
}
const playbackPace=()=>normalizePlaybackPace(game.settings.get(ID,'playbackPace'));
async function setPlaybackPace(value){gm();if(!Number.isInteger(value)||value<1||value>11)throw new Error('Tempo animacji musi mieć wartość 1–11.');await game.settings.set(ID,'playbackPace',value);refresh();}
const panelView=()=>{const v=game.settings.get(ID,'panelView');return ['debug','development','analysis'].includes(v)?v:'session';};
const alarmTrigger=()=>game.settings.get(ID,'alarmTrigger')==='contact'?'contact':'aggression';
const alarmResponse=()=>game.settings.get(ID,'alarmResponse')??'hold';
const doorPolicy=()=>game.settings.get(ID,'doorPolicy')==='open'?'open':'pass';
const pointTolerance=()=>Math.max(0,Math.min(2,Number(game.settings.get(ID,'pointTolerance')??1)));
const patrolAutoEnabled=()=>game.settings.get(ID,'patrolAutoAssign')!==false;
const adaptivePatrol=()=>game.settings.get(ID,'patrolStrategy')==='adaptive';
const patrolHistory=()=>canvas.scene.getFlag?.(ID,'patrolHistory')??{clock:0,visits:{}};
const profileName=mode=>({auto:'Ares — automatyczny',rush:'Wręcz',cover:'Wręcz + osłony',retreat:'Wycofanie',charge:'Szarża',search:'Poszukiwanie',patrol:'Patrol',investigate:'Sprawdzenie kontaktu',noise:'Sprawdzenie dywersji',guardpatrol:'Ochrona punktów i patrol'})[mode]??mode;
const visionEnabled = () => game.settings.get(ID, 'sharedVision') !== false;
const info = message => ui.notifications.info(message);
const warn = message => ui.notifications.warn(message);
function gm() {
  if (!game.user.isGM) throw new Error('Tylko MG.');
  if (!canvas?.ready || !canvas.scene) throw new Error('Otwórz scenę.');
}

// 1. Adapter do systemu CPR/Foundry. Nie zmieniamy klas Actor ani Item.
const role = token => token.document.getFlag(ID, FLAG);
function hp(token) {
  const value = token.actor?.system?.derivedStats?.hp?.value;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
const active = token => hp(token) === null || hp(token) > 0;
const isCover = token => role(token) === 'cover' || (!role(token) && token.actor?.name === 'Cover Helper');
const all = () => canvas.tokens.placeables;
const horde = () => all().filter(t => role(t) === 'horde' && t.actor && active(t) && !t.document.hidden);
const covers = () => all().filter(t => isCover(t) && active(t));
const sensors = () => all().filter(t => role(t) === 'sensor' && active(t));
const patrolRoutes=()=>collectRoutes(canvas.tiles?.placeables??[],ID);
const regionPatrolEnabled=()=>canvas.scene.getFlag?.(ID,'regionPatrolEnabled')===true;
const npcTask=t=>t.document.getFlag(ID,'npcRoleplayTask')??null;
const roleplayPaused=t=>t.document.getFlag(ID,'roleplayPaused')===true||holdingNpcTask(npcTask(t),canvas.scene.id);
async function setRoleplayPause(paused){
  gm();if(typeof paused!=='boolean')throw new Error('Wybierz pauzę lub wznowienie NPC.');
  const allowed=new Set(rollQueueMembers().map(t=>t.id));
  const selected=canvas.tokens.controlled.filter(t=>allowed.has(t.id));
  if(!selected.length)return warn('Zaznacz NPC hordy bez przypisania do gracza.');
  draft=null;lastPlan=null;
  for(const t of selected){
    if(!paused&&npcTask(t))await t.document.unsetFlag(ID,'npcRoleplayTask');
    if(t.document.getFlag(ID,'roleplayPaused')===true!==paused)await t.document.setFlag(ID,'roleplayPaused',paused);
  }
  refresh();info(paused?'NPC wstrzymani przez MG. Trasa i pamięć pozostają bez zmian.':'NPC mogą wznowić poprzednie zadanie.');
}
const regionLookEnabled=()=>canvas.scene.getFlag?.(ID,'regionLookEnabled')===true;
async function setRegionLookEnabled(enabled){
  gm();if(typeof enabled!=='boolean')throw new Error('Wybierz tryb rozglądania.');
  await canvas.scene.setFlag(ID,'regionLookEnabled',enabled);draft=null;lastPlan=null;refresh();
}
const activePatrolRoutes=()=>regionPatrolEnabled()?collectRegionPatrolRoutes(canvas.regions?.placeables??[],ID,canvas.scene.walls):patrolRoutes();
const activePatrolRoute=t=>regionPatrolEnabled()?(t.document.getFlag(ID,'patrolExcluded')!==true&&(t.document.elevation??0)===0&&moveStat(t)!==0?regionPatrolRoute:null):t.document.getFlag(ID,'patrolRoute');
const activePatrolCursor=t=>t.document.getFlag(ID,regionPatrolEnabled()?'regionPatrolCursor':'patrolCursor');
async function setRegionPatrolEnabled(enabled){
  gm();if(typeof enabled!=='boolean')throw new Error('Wybierz tryb patrolu.');
  if(enabled&&!collectRegionPatrolRoutes(canvas.regions?.placeables??[],ID,canvas.scene.walls).size)throw new Error('Najpierw utwórz regiony RPG na tej scenie.');
  await canvas.scene.setFlag(ID,'regionPatrolEnabled',enabled);
  draft=null;lastPlan=null;refresh();
}
const retreatZones=()=>collectZones({tiles:canvas.tiles?.placeables??[],regions:canvas.regions?.placeables??[],namespace:ID});
const threatKey=t=>t.document.actorId??t.id;
const getThreat=t=>threatValue((game.settings.get(ID,'threatRatings')??{})[threatKey(t)]);
const expectedCount=state=>Math.max(state.visible.length,Number(game.settings.get(ID,'expectedTargets'))||state.candidates.length);
function riskState(state){
  return assessRisk(retreatZones(),state.visible.map(t=>({point:t.getCenterPoint(),elevation:t.document.elevation??0,threat:getThreat(t)})),{
    expected:expectedCount(state),radius:Number(game.settings.get(ID,'riskRadius'))||12,step:canvas.grid.size
  });
}
const availableZones=state=>riskState(state).zones.filter(z=>!z.blocked&&z.kind!=='area');
async function setThreat(id,value){
  gm();const t=byId(id);
  if(!t||!usableTarget(t))throw new Error('NPC lub gracz jest niedostępny.');
  const ratings={...(game.settings.get(ID,'threatRatings')??{})};
  ratings[threatKey(t)]=threatValue(value);
  await game.settings.set(ID,'threatRatings',ratings);draft=null;lastPlan=null;refresh();
}

const impassableToken = t => !isCover(t) && role(t) !== 'sensor';
const byId = id => canvas.tokens.get(id);
const usableTarget = t => !t.document.hidden && !isCover(t) && role(t) !== 'horde' && role(t) !== 'sensor' && active(t);
function playerTokens() {
  // Przypisanie postaci do konta gracza, niezależnie od tego, czy jest online.
  const ids = new Set((game.users ?? []).filter(u => !u.isGM && u.character).map(u => u.character.id));
  return all().filter(t => ids.has(t.document.actorId) && usableTarget(t));
}
function targetCandidates() {
  const explicit = [...game.user.targets].filter(usableTarget);
  if (targetMode === 'manual') return explicit;
  const marked = all().filter(t => role(t) === 'target' && usableTarget(t));
  // Gracze automatyczni plus ręcznie oznaczeni NPC sprzymierzeni z graczami.
  const pool = [...new Map([...playerTokens(),...marked].map(t=>[t.id,t])).values()];
  return pool.length ? pool : explicit;
}
// GM wybiera pulę kandydatów; ich dostępność wynika z widzenia hordy.
function visionState() {
  const candidates = targetCandidates();
  const observers = [...horde(),...(cfg()!=='auto'||development().cameras?sensors():[])];
  if (!visionEnabled()) return { candidates, visible:candidates, witnesses:new Map(), eyes:[], enabled:observers.length, errors:[] };
  // Natywny test światła Foundry jest niezależny od aktualnie zaznaczonego tokenu MG.
  const lights = new Map(candidates.map(t=>[t.id,tokenSamples(t).map(p=>Boolean(canvas.effects.testInsideLight(p,t.document.elevation??0)))]));
  const origins=new Map(observers.map(t=>[t.id,adjustedOrigin(t)]));
  const sightStamp = JSON.stringify({
    scene:canvas.scene.id, grid:canvas.scene.grid.distance, lights:[...lights],
    targets:candidates.map(t=>[t.id,t.document.x,t.document.y,t.document.width,t.document.height]),
    eyes:observers.map(t=>[t.id,t.document.x,t.document.y,t.document.width,t.document.height,t.document.sight?.enabled,t.document.sight?.range,t.document.sight?.angle,t.document.rotation,t.document.detectionModes,origins.get(t.id)]),
    walls:canvas.scene.walls.map(w=>[w.id,w.c,w.sight,w.door,w.ds,w.dir,w.threshold])
  });
  if (visionCache?.stamp === sightStamp) return visionCache.state;
  const backend = globalThis.CONFIG?.Canvas?.polygonBackends?.sight ?? globalThis.ClockwiseSweepPolygon;
  const sceneRect = canvas.dimensions.sceneRect;
  const sceneDiameter = Math.hypot(sceneRect.width,sceneRect.height)+canvas.grid.size;
  const eyes = [], errors = [], boundary=[];
  for (const token of observers) {
    try {
      const eye = createObserver({token,gridSize:canvas.grid.size,gridDistance:canvas.scene.grid.distance,sceneDiameter,backend,origin:origins.get(token.id),walls:canvas.scene.walls,normal:CONST.WALL_SENSE_TYPES?.NORMAL??20,open:CONST.WALL_DOOR_STATES?.OPEN??1,onBoundary:t=>boundary.push(t.id),isLit:(t,p,index)=>lights.get(t.id)?.[index]===true});
      if (eye) eyes.push(eye);
    } catch (error) { errors.push(`${token.name}: ${error.message}`); }
  }
  const witnesses = sharedSight(candidates, eyes);
  const state = { candidates, visible:candidates.filter(t=>witnesses.get(t.id)?.length), witnesses, eyes, enabled:eyes.length, lightOnly:eyes.filter(e=>e.lightOnly).length, errors, boundary };
  visionCache = {stamp:sightStamp,state};
  return state;
}
const targets = () => visionState().visible;
const memoryEnabled=()=>game.settings.get(ID,'memoryEnabled')===true;
const memoryTTL=()=>Math.max(1,Math.min(20,Number(game.settings.get(ID,'memoryTTL'))||3));
const currentMemory=()=>canvas.scene.getFlag?.(ID,'memory')??emptyMemory();
const memoryViewFor=state=>memoryView(currentMemory(),memoryEnabled()&&visionEnabled()?state.visible.map(t=>t.id):[],memoryTTL());
const behaviorFor=(state=visionState(),routes=activePatrolRoutes())=>{
  const regular=regularRoutes(routes),view=memoryViewFor(state);
  const assigned=horde().filter(t=>regular.has(activePatrolRoute(t))).length;
  const ordinary=limitBehavior(networkBehavior({
    view,shared:visionEnabled(),memory:memoryEnabled(),eyes:state.enabled,errors:state.errors.length,alarmResponse:alarmResponse(),alarmTrigger:alarmTrigger(),override:alertOverride(),assigned
  },sharedLevel()),development(),view,{assigned});
  return gameSignalBehavior(ordinary,view,{assigned,override:alertOverride(),testMode:outcomeTestMode()});
};
// Raport lokalny, bez kroku obserwacji, ruchu i ujawniania ukrytych współrzędnych.
function decisionReport(){
  gm();
  const state=visionState(),routes=activePatrolRoutes(),view=memoryViewFor(state),behavior=behaviorFor(state,routes),group=networkGroup(),network=sharedLevel();
  const selected=draft??lastPlan;
  return buildDecisionReport({
    version:MODULE_VERSION,profile:cfg(),behavior:cfg()==='auto'?behavior:{mode:cfg(),message:'Ręcznie wybrany profil MG.'},
    stats:developmentStats(),alert:{local:alertLevel(view),network,override:alertOverride(),effective:mergedAlertLevel(view,alertOverride(),network),groupSize:group?.scenes.length??0},
    vision:{shared:visionEnabled(),observers:state.enabled,errors:state.errors.length,visible:state.visible.length,candidates:state.candidates.length,cameras:sensors().length},
    memory:{enabled:memoryEnabled(),tick:view.tick,status:view.status,hostile:view.hostile,remembered:view.records.length,lost:view.lost.length,noise:view.noise?{remaining:Math.max(0,view.noise.until-view.tick),responder:view.noise.responder}:null},
    routes:[...routes].map(([name,points])=>({name,points:points.filter(p=>p.weight>0).length,searchOnly:points.filter(p=>p.weight===0).length})),
    members:horde().map(t=>{
      const route=activePatrolRoute(t),cursor=activePatrolCursor(t);
      return {id:t.id,move:moveStat(t),route,routeOrder:routes.get(route)?.find(p=>p.id===cursor)?.order};
    }),
    plan:selected?.output??[],planState:draft?'draft':lastPlan?'last-approved':'none',doorPolicy:doorPolicy(),patrolStrategy:adaptivePatrol()?'adaptive':'ordered',pointTolerance:pointTolerance()
  });
}
// Widok MG bez kroków obserwacji, zapisu pamięci i wglądu w ukryte tokeny.
function reviewRegions(){
  return Array.from(canvas.scene?.regions?.contents??canvas.scene?.regions??[]).filter(r=>r.getFlag?.(ID,'generatedRegion')===true||['area','room'].includes(r.getFlag?.(ID,'retreatZone')))
    .map(r=>({id:r.id,name:r.name,generated:r.getFlag(ID,'generatedRegion')===true}));
}
// Przegląd konfiguracji MG: bez ruchu, widzenia celów i zmiany flag.
// Only inspect the viewed scene or its explicitly named RPG group.
function sceneLinks(){
  gm();
  const scene=canvas.scene,group=sceneGroup(scene);
  if(!group||group.automatic)return buildSceneLinks([scene],scene.id);
  const scenes=Array.from(game.scenes?.contents??game.scenes??[]).filter(s=>{
    const name=s.getFlag?.(ID,'alertNetwork');
    return typeof name==='string'&&'group:'+name.normalize('NFKC').trim().toLowerCase()===group.key;
  });
  if(!scenes.some(s=>s.id===scene.id))scenes.push(scene);
  return buildSceneLinks(scenes,scene.id,group.name);
}
function sceneReadiness(){
  gm();
  const scene=canvas.scene,rawRegions=Array.from(scene.regions?.contents??scene.regions??[]);
  const recognizedRegions=reviewRegions(),regionIds=new Set(rawRegions.map(r=>r.id));
  const marked=all().filter(t=>role(t)==='horde');
  const available=marked.filter(t=>!t.document.hidden&&Boolean(t.actor));
  const objective=currentSceneObjective();
  const gridType=scene.grid?.type,squareType=globalThis.CONST?.GRID_TYPES?.SQUARE;
  return buildSceneReadiness({
    sceneName:scene.name,active:scene.active,generation:game.release?.generation,systemId:game.system?.id,
    squareGrid:gridType===undefined||squareType===undefined?null:gridType===squareType,testMode:outcomeTestMode(),
    regions:rawRegions.length,recognizedRegions:recognizedRegions.length,regionMode:regionPatrolEnabled(),
    marked:marked.length,available:available.length,paused:available.filter(roleplayPaused).length,
    sharedVision:visionEnabled(),sightEnabled:available.filter(t=>t.document.sight?.enabled===true).length,
    hasObjective:Boolean(objective?.title),objectiveMissingRefs:Boolean(objective?.regions?.some(r=>!regionIds.has(r.id)))
  });
}
// Scene objectives are authored RPG metadata stored separately from gameplay flags.
function currentSceneObjective(){
  const all=game.settings.get(ID,'sceneObjectives')??{};
  return Object.hasOwn(all,canvas.scene?.id)?all[canvas.scene.id]:null;
}
async function setSceneObjective(input,sceneId=canvas.scene?.id,expected){
  gm();
  if(canvas.scene.id!==sceneId)throw new Error('Scena została zmieniona. Otwórz ponownie edytor celu.');
  const previous=currentSceneObjective();
  if(expected!==undefined&&JSON.stringify(previous)!==JSON.stringify(expected))throw new Error('Cel sceny został zmieniony. Otwórz ponownie edytor.');
  const next=buildSceneObjective(input,reviewRegions());
  const all=game.settings.get(ID,'sceneObjectives')??{};
  await game.settings.set(ID,'sceneObjectives',{...all,[sceneId]:next});
  refresh();return next;
}
function openSceneObjectiveEditor(){
  gm();
  if(objectiveEditor?.rendered){objectiveEditor.bringToTop();return;}
  const sceneId=canvas.scene.id,previous=currentSceneObjective();
  let saving=false;
  objectiveEditor=new Dialog({
    title:'Cele sceny RPG',content:objectiveEditorMarkup(canvas.scene.name??'Scena',previous,reviewRegions()),buttons:{close:{label:'Zamknij'}},
    render:html=>{
      html.closest('.window-app').addClass('cpr-horde-dialog');
      html.on('click','[data-objective-save]',()=>{
        if(saving)return;
        saving=true;html.find('[data-objective-save]').prop('disabled',true);
        setSceneObjective({purpose:html.find('[data-objective-purpose]').val(),title:html.find('[data-objective-title]').val(),completion:html.find('[data-objective-completion]').val(),status:html.find('[data-objective-status]').val(),priority:html.find('[data-objective-priority]').val(),regionIds:html.find('[data-objective-regions]').val()??[]},sceneId,previous)
          .then(()=>{info('Zapisano cel sceny RPG.');objectiveEditor?.close();})
          .catch(error=>warn(error.message??String(error))).finally(()=>{saving=false;html.find('[data-objective-save]').prop('disabled',false);});
      });
    },close:()=>{objectiveEditor=null;}
  },{width:540,resizable:true});
  objectiveEditor.render(true);
}
function currentProtectedRooms(){
  const all=game.settings.get(ID,'protectedRooms')??{};
  return Object.hasOwn(all,canvas.scene?.id)?all[canvas.scene.id]:[];
}
async function setProtectedRooms(ids,sceneId=canvas.scene?.id,expected){
  gm();
  if(canvas.scene.id!==sceneId)throw new Error('Scena została zmieniona. Otwórz ponownie edytor.');
  const previous=currentProtectedRooms();
  if(expected!==undefined&&JSON.stringify(previous)!==JSON.stringify(expected))throw new Error('Lista została zmieniona. Otwórz ponownie edytor.');
  const next=buildProtectedRooms(ids,reviewRegions());
  const all=game.settings.get(ID,'protectedRooms')??{};
  await game.settings.set(ID,'protectedRooms',{...all,[sceneId]:next});
  refresh();return next;
}
function observedRegionInputs(state){
  const valid=Boolean(visionEnabled()&&state.enabled&&!state.errors.length);
  const placeables=canvas.regions?.placeables??[];
  const regions=reviewRegions().map(r=>{
    const p=placeables.find(z=>(z.document?.id??z.id)===r.id);
    return {...r,contains:typeof p?.testPoint==='function'?(point,e)=>p.testPoint(point,e??0):null};
  });
  const visible=valid?state.visible.map(t=>({name:t.name,point:t.center,elevation:t.document.elevation??0})).filter(t=>t.point):[];
  return {regions,visible,valid};
}
function protectedRoomsSnapshot(state){const {regions,visible,valid}=observedRegionInputs(state);return protectedRoomView(currentProtectedRooms(),regions,visible,valid);}
function sceneObjectiveSnapshot(state){const objective=currentSceneObjective();if(!objective)return null;const {regions,visible,valid}=observedRegionInputs(state);return objectiveView(objective,regions,visible,valid);}
function openProtectedRoomsEditor(){
  gm();
  if(protectedRoomsEditor?.rendered){protectedRoomsEditor.bringToTop();return;}
  const sceneId=canvas.scene.id,previous=currentProtectedRooms();
  let saving=false;
  protectedRoomsEditor=new Dialog({
    title:'Chronione pomieszczenia RPG',content:protectedRoomsEditorMarkup(canvas.scene.name??'Scena',previous,reviewRegions()),buttons:{close:{label:'Zamknij'}},
    render:html=>{
      html.closest('.window-app').addClass('cpr-horde-dialog');
      html.on('click','[data-protected-save]',()=>{
        if(saving)return;
        saving=true;html.find('[data-protected-save]').prop('disabled',true);
        setProtectedRooms(html.find('[data-protected-regions]').val()??[],sceneId,previous)
          .then(()=>{info('Zapisano chronione pomieszczenia RPG.');protectedRoomsEditor?.close();})
          .catch(error=>warn(error.message??String(error))).finally(()=>{saving=false;html.find('[data-protected-save]').prop('disabled',false);});
      });
    },close:()=>{protectedRoomsEditor=null;}
  },{width:540,resizable:true});
  protectedRoomsEditor.render(true);
}
// Only NPCs explicitly marked by the GM; never the player characters.
function rollQueueMembers(){
  gm();
  const pcIds=new Set((game.users??[]).filter(u=>!u.isGM&&u.character).map(u=>u.character.id));
  return horde().filter(t=>!pcIds.has(t.document.actorId)&&!t.actor.hasPlayerOwner);
}
function npcTasksSnapshot(){
  gm();
  const sceneId=canvas.scene.id,planned=draft?.sceneId===sceneId?draft:lastPlan?.sceneId===sceneId?lastPlan:null;
  const members=rollQueueMembers().map(t=>({id:t.id,name:t.name,task:npcTask(t),paused:roleplayPaused(t),route:activePatrolRoute(t),move:moveStat(t),hp:hp(t),maxHp:t.actor?.system?.derivedStats?.hp?.max??null,profile:isSupportedCpr(game.system)?cprNpcProfile(t.actor,{localize:k=>game.i18n.localize(k)}):null}));
  return npcTaskRoster(members,planned?.output??[],reviewRegions(),currentSceneObjective(),sceneId,planned===draft?'draft':planned?'last':'none');
}
async function setNpcTask(input,sceneId=canvas.scene?.id){
  gm();if(canvas.scene.id!==sceneId)throw new Error('Zmieniono scenę. Otwórz ponownie zadania NPC.');
  const ids=input?.npcIds;
  if(!Array.isArray(ids)||!ids.length||ids.length>50||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)throw new Error('Wybierz od 1 do 50 różnych NPC.');
  const available=new Map(rollQueueMembers().map(t=>[t.id,t]));
  if(ids.some(id=>!available.has(id)))throw new Error('Co najmniej jeden NPC nie jest dostępny albo należy do gracza.');
  const task=buildNpcTask(input.kind,input.regionId??null,reviewRegions(),sceneId);
  draft=null;lastPlan=null;
  for(const id of ids){
    const t=available.get(id);
    if(canvas.scene.id!==sceneId||byId(id)!==t)throw new Error('Zmieniono scenę lub token.');
    if(task){await t.document.setFlag(ID,'roleplayPaused',true);await t.document.setFlag(ID,'npcRoleplayTask',task);}
    else{await t.document.unsetFlag(ID,'npcRoleplayTask');await t.document.setFlag(ID,'roleplayPaused',false);}
  }
  refresh();return task;
}
function openNpcTaskEditor(){
  gm();if(npcTaskEditor?.rendered){npcTaskEditor.bringToTop();return;}
  const sceneId=canvas.scene.id,selected=canvas.tokens.controlled.map(t=>t.id);
  let saving=false;
  npcTaskEditor=new Dialog({
    title:'Zadania NPC RPG',content:npcTaskEditorMarkup(canvas.scene.name??'Scena',npcTasksSnapshot(),reviewRegions(),selected),buttons:{close:{label:'Zamknij'}},
    render:html=>{
      html.closest('.window-app').addClass('cpr-horde-dialog');
      const toggleRegion=()=>html.find('[data-npc-task-region]').prop('disabled',html.find('[data-npc-task-kind]').val()!=='observe');
      html.on('change','[data-npc-task-kind]',toggleRegion);toggleRegion();
      html.on('click','[data-npc-suggestion]',ev=>{
        const {npcSuggestion,npcSuggestionKind}=ev.currentTarget.dataset;
        html.find('[data-npc-task-members]').val([npcSuggestion]);
        html.find('[data-npc-task-kind]').val(npcSuggestionKind);
        html.find('[data-npc-task-region]').val('');toggleRegion();
      });
      html.on('click','[data-npc-task-save]',()=>{
        if(saving||busy)return;
        saving=true;html.find('[data-npc-task-save]').prop('disabled',true);
        const kind=html.find('[data-npc-task-kind]').val();
        run(async()=>{try{await setNpcTask({npcIds:html.find('[data-npc-task-members]').val()??[],kind,regionId:kind==='observe'?(html.find('[data-npc-task-region]').val()||null):null},sceneId);info('Zapisano zadania NPC RPG.');npcTaskEditor?.close();}finally{saving=false;html.find('[data-npc-task-save]').prop('disabled',false);}}, {observeAfter:false});
      });
    },close:()=>{npcTaskEditor=null;}
  },{width:540,resizable:true});
  npcTaskEditor.render(true);
}
function nativeQueueRoster(){
  return rollQueueMembers().map(t=>({id:t.id,name:t.name,items:nativeQueueItems(t.actor)}));
}
function currentNativeItem(entry,sceneId){
  gm();if(canvas.scene.id!==sceneId)throw new Error('Zmieniono scenę.');
  const token=rollQueueMembers().find(t=>t.id===entry.tokenId);
  const item=token?.actor?.items?.get?.(entry.itemId)??Array.from(token?.actor?.items?.contents??token?.actor?.items??[]).find(i=>i.id===entry.itemId);
  if(!token||!item||!nativeQueueItems(token.actor).some(i=>i.id===item.id))throw new Error('Nieaktualny wybór NPC lub przedmiotu RPG.');
  return {token,actor:token.actor,item};
}
async function runNativeRollQueue(rows,sceneId,stillOpen=()=>true){
  gm();
  if(!isSupportedCpr(game.system))throw new Error('Ten adapter sprawdzono dla CPR Core 0.92.4.');
  const route=foundry.utils.getRoute('systems/cyberpunk-red-core/modules/chat/cpr-chat.js');
  const {default:chat}=await import(new URL(route,window.location.href).href);
  if(typeof chat?.RenderRollCard!=='function')throw new Error('Nie znaleziono systemowej karty rzutu CPR.');
  return executeNativeQueue(rows,{resolve:entry=>{if(!stillOpen())throw new Error('Zamknięto panel kolejki.');return currentNativeItem(entry,sceneId);},speaker:(token,actor)=>ChatMessage.getSpeaker({actor,token:token.document,scene:canvas.scene}),render:roll=>chat.RenderRollCard(roll)});
}
function openNativeRollQueue(){
  gm();if(rollQueueEditor?.rendered){rollQueueEditor.bringToTop();return;}
  const sceneId=canvas.scene.id,roster=nativeQueueRoster(),supported=isSupportedCpr(game.system);
  let running=false,closed=false;
  rollQueueEditor=new Dialog({
    title:'Zbiorcze rzuty NPC RPG',content:rollQueueMarkup(canvas.scene.name??'Scena',roster,supported),buttons:{close:{label:'Zamknij'}},
    render:html=>{
      html.closest('.window-app').addClass('cpr-horde-dialog');
      html.on('click','[data-roll-queue-execute]',async()=>{
        if(running||busy||!supported)return;
        const rows=html.find('[data-roll-queue-choice]').toArray().filter(el=>el.value).map(el=>({tokenId:el.dataset.rollQueueChoice,itemId:el.value}));
        if(!rows.length)return warn('Najpierw wybierz co najmniej jedną akcję NPC.');
        running=true;busy=true;refresh();html.find('[data-roll-queue-execute], [data-roll-queue-choice]').prop('disabled',true);
        html.find('[data-roll-queue-result]').text('Przetwarzanie dialogów CPR…');
        try{
          const result=await runNativeRollQueue(rows,sceneId,()=>!closed);
          const suffix=result.status==='cancelled'?' Kolejka przerwana przez MG.':result.status==='failed'?' Przerwano: '+result.message+' Sprawdź ostatnią kartę; nie ponawiaj automatycznie.':' Zakończono kolejkę.';
          html.find('[data-roll-queue-result]').text('Wysłane rzuty: '+result.completed+'/'+result.total+'.'+suffix);
          // No accidental repeated rolls: each new queue requires explicit choices.
          html.find('[data-roll-queue-choice]').val('');
        }catch(error){html.find('[data-roll-queue-result]').text(error.message??String(error));}
        finally{running=false;busy=false;refresh();html.find('[data-roll-queue-execute], [data-roll-queue-choice]').prop('disabled',false);}
      });
    },close:()=>{closed=true;rollQueueEditor=null;}
  },{width:620,resizable:true});
  rollQueueEditor.render(true);
}
function aresKnowledge(state=visionState(),view=memoryViewFor(state),behavior=behaviorFor(state)){
  gm();
  const shared=visionEnabled(),enabled=memoryEnabled(),profile=cfg(),network=sharedLevel(),override=profile==='auto'?alertOverride():null;
  const valid=Boolean(shared&&state.enabled&&!state.errors.length);
  const local=alertLevel(view);
  return knowledgeSnapshot({
    shared,observers:state.enabled,errors:state.errors.length,memoryEnabled:enabled,
    visible:valid?state.visible.map(t=>({id:t.id,name:t.name})):[],
    memory:view,expected:game.settings.get(ID,'expectedTargets'),
    // Rejestr wyłącznie geometrii zaakceptowanej przez MG, nie pozycji postaci.
    mapRegions:reviewRegions(),sceneId:canvas.scene.id,sceneObjective:sceneObjectiveSnapshot(state),protectedRooms:protectedRoomsSnapshot(state),
    profile,behavior,local,network,override,effective:valid&&enabled?mergedAlertLevel(view,override,network):0,
    initialKnowledge:game.settings.get(ID,'initialKnowledge'),relation:relationAssessment(),outcomes:activeOutcomes(),outcomeTest:outcomeTestMode(),patterns:game.settings.get(ID,'patternJournal'),interpretations:game.settings.get(ID,'patternInterpretations')
  });
}
function exportDecisionReport(){
  const data=decisionReport();
  if(typeof saveDataToFile!=='function')throw new Error('Zapis pliku nie jest dostępny w tej wersji Foundry.');
  saveDataToFile(JSON.stringify(data,null,2),'application/json','ares-decision-report.json');
  info('Raport zapisany lokalnie. Możesz go przejrzeć przed udostępnieniem.');
}
// Local backup, independent of current journal mode and only explicit journal keys.
function exportMemoryBackup(mode){
  gm();
  if(typeof saveDataToFile!=='function')throw new Error('Zapis pliku nie jest dostępny w tej wersji Foundry.');
  const known=Array.from(game.scenes?.contents??game.scenes??[]);
  const scenes=[...known,canvas.scene].map(s=>({id:s.id,name:s.name,readFlag:key=>s.getFlag(ID,key)}));
  const result=buildMemoryBackup({mode,version:MODULE_VERSION,worldRead:key=>game.settings.get(ID,key),scenes});
  saveDataToFile(JSON.stringify(result.data,null,2),'application/json',result.filename);
  info('Rozpoczęto lokalne pobieranie kopii '+(mode==='campaign'?'kampanii':'testów')+'. Sprawdź zapis pliku w przeglądarce.');
  return result.filename;
}
// Only actual sight and own interactions inform the RPG journal.
const doorJournalKey=()=>outcomeTestMode()?'testRpgDoorJournal':'rpgDoorJournal';
function readDoorFlag(scene,key,fallback){try{const raw=scene?.getFlag(ID,key);return typeof raw==='string'?JSON.parse(raw):raw??fallback;}catch{return fallback;}}
const doorQueue=scene=>readDoorFlag(scene,'rpgDoorQueue',[]);
const doorJournalSnapshot=()=>readDoorFlag(canvas.scene,doorJournalKey(),{records:[],events:[]});
async function saveDoorFlag(scene,key,value,before){if(JSON.stringify(before)!==JSON.stringify(value))await scene.setFlag(ID,key,JSON.stringify(value));}
async function noteRpgDoors(scene,state,ownDoor=null){
  if(!regionPatrolEnabled()||!memoryEnabled()||(!ownDoor&&!visionEnabled())||canvas.scene.id!==scene.id)return;
  const key=doorJournalKey(),before=readDoorFlag(scene,key,{records:[],events:[]});
  const visible=ownDoor?[ownDoor]:Array.from(scene.walls).filter(ordinaryDoorGeometry).flatMap(w=>{
    const witness=(state.eyes??[]).find(e=>doorSurfaceSamples(w).some(p=>e.seesPoint(p,!e.lightOnly||Boolean(canvas.effects.testInsideLight(p,byId(e.id)?.document.elevation??0)))));
    const t=witness&&byId(witness.id);
    const p=t?.getCenterPoint();return t&&[p?.x,p?.y].every(Number.isFinite)?[{id:w.id,door:w.door,ds:w.ds,c:w.c,witness:{id:t.id,x:p.x,y:p.y}}]:[];
  });
  const next=noteDoorStates(before,visible,{own:Boolean(ownDoor)});
  await saveDoorFlag(scene,key,next,before);
}
// One virtual NPC gets a temporary region-inspection task. The regular
// patrol cursor belongs to the original route, not to this clue.
function planRpgDoorClue({members,routes,obstacles,step,budget,bounds,canStep,patrolPlanner}){
  const events=doorJournalSnapshot().events??[],points=routes.get(regionPatrolRoute)??[];
  const eligible=members.filter(t=>t.route===regionPatrolRoute&&(t.budget??budget)>0);
  for(const e of [...events].reverse()){
    if(e.status!=='pending'||e.to!==1||!e.witness||!Number.isInteger(e.key))continue;
    const wall=Array.from(canvas.scene.walls).find(w=>sameDoor(e,w));
    // The witnessed opening remains a clue even if the ordinary door later closes.
    if(!wall||![CONST.WALL_DOOR_STATES?.OPEN??1,CONST.WALL_DOOR_STATES?.CLOSED??0].includes(wall.ds))continue;
    const point=oppositeDoorRegion(e.c,e.witness,points,step);
    if(!point)continue;
    const ordered=[...eligible].sort((a,b)=>Number(b.id===e.assignee)-Number(a.id===e.assignee)||Number(b.id===e.witness.id)-Number(a.id===e.witness.id)||String(a.id).localeCompare(String(b.id)));
    for(const t of ordered){
      const temporary={...t,cursor:point.id,regionWaypoint:e.assignee===t.id?e.waypoint:null};
      const p=patrolPlanner({members:[temporary],routes:new Map([[regionPatrolRoute,[point]]]),obstacles,step,budget,bounds,canStep})[0];
      if(!p||(!p.arrived&&!p.path.length&&!p.doorId))continue;
      return {...p,targetName:'Sprawdź otwarte drzwi: '+point.name,doorClueKey:e.key,clueWaypoint:p.regionWaypointAfter??null,patrolCursor:t.cursor??null,regionWaypointAfter:t.regionWaypoint??null};
    }
  }
  return null;
}
async function retainRpgDoorClue(scene,current,run){
  const p=current.output.find(p=>p.doorClueKey!==undefined);
  if(!p||canvas.scene.id!==scene.id)return;
  const t=byId(p.id),key=doorJournalKey(),before=readDoorFlag(scene,key,{records:[],events:[]});
  const old=before.events.find(e=>e.key===p.doorClueKey);
  if(!old||old.status!=='pending'||!t||t.document.x!==p.end.x||t.document.y!==p.end.y)return;
  const next=updateDoorClue(before,old.key,{status:p.arrived?'checked':'pending',assignee:p.id,waypoint:p.clueWaypoint,region:p.targetName});
  await saveDoorFlag(scene,key,next,before);
  run.clueJournal={key,before:old,after:next.events.find(e=>e.key===old.key)};
}
async function openRpgDoor(scene,door,owner,run){
  const closed=CONST.WALL_DOOR_STATES?.CLOSED??0,open=CONST.WALL_DOOR_STATES?.OPEN??1;
  if(!ordinaryDoorGeometry(door)||door.ds!==closed)throw new Error('Zmieniono stan drzwi RPG.');
  const before=doorQueue(scene);
  await door.update({ds:open});
  const live=Array.from(scene.walls).find(w=>sameDoor(door,w));
  if(!live||live.ds!==open)throw new Error('Nie otwarto drzwi RPG.');
  run.doorChanges.push({id:live.id,c:[...live.c],from:closed,to:open});
  if(regionPatrolEnabled()){
    const next=[...before.filter(r=>r.id!==live.id),{id:live.id,c:[...live.c],owner,crossed:false}];
    await saveDoorFlag(scene,'rpgDoorQueue',next,before);
    await noteRpgDoors(scene,null,live);
  }
}
async function finishRpgDoors(scene,run){
  if(!regionPatrolEnabled()||canvas.scene.id!==scene.id)return;
  const before=doorQueue(scene);
  if(!before.length)return;
  const open=CONST.WALL_DOOR_STATES?.OPEN??1,closed=CONST.WALL_DOOR_STATES?.CLOSED??0;
  const {next,close}=advanceDoorQueue(before,Array.from(scene.walls),run.doorCrossings,all().filter(impassableToken).map(rect),{open});
  for(const record of close){
    const door=Array.from(scene.walls).find(w=>sameDoor(record,w));
    if(!door||door.ds!==open)continue;
    if(doorOccupied(door,all().filter(impassableToken).map(rect))){next.push(record);continue;}
    await door.update({ds:closed});
    const live=Array.from(scene.walls).find(w=>sameDoor(record,w));
    if(!live||live.ds!==closed)throw new Error('Nie zamknięto drzwi RPG.');
    run.doorChanges.push({id:record.id,c:record.c,from:open,to:closed});
    await noteRpgDoors(scene,null,live);visionCache=null;
  }
  await saveDoorFlag(scene,'rpgDoorQueue',next,before);
}
// Zapisujemy tylko zmianę obserwacji na aktualnej scenie. Nigdy przy wyłączonej wspólnej wizji.
function observe({advance=false,checked=[],roomStart=[],roomVisited=[],roomDone=[],inspectionVisited=[],hostility=null,noiseEvent=undefined,noiseChecked=false,noiseResponder=null,forceGameSignal=false}={}){
  const scene=canvas.scene;
  const job=memoryQueue.catch(()=>{}).then(async()=>{
    if(!game.user.isGM||!canvas.ready||canvas.scene.id!==scene.id||!memoryEnabled()||!visionEnabled()){visibilityBaseline=null;return;}
    const state=visionState(),old=currentMemory();
    await noteRpgDoors(scene,state);
    const visible=state.visible.map(t=>({...rect(t),elevation:t.document.elevation??0}));
    let next=observeMemory(hostility===null?old:setHostility(old,hostility),visible,{ttl:memoryTTL(),advance,alarmTrigger:alarmTrigger()});
    const lost=new Set(memoryView(next,state.visible.map(t=>t.id),memoryTTL()).lost.map(r=>r.id));
    next=checkMemory(next,checked.filter(id=>lost.has(id)));
    next=updateRoomMemory(next,{start:roomStart.filter(id=>lost.has(id)),visited:roomVisited.filter(p=>lost.has(p.goalId)),done:roomDone.filter(id=>lost.has(id))});
    next=updateInspectionMemory(next,inspectionVisited);
    if(noiseEvent!==undefined)next=setNoise(next,noiseEvent,noiseEvent?.ttl);
    if(forceGameSignal&&next.noise?.gameSignal)next={...next,noise:{...next.noise,gameSignal:{...next.noise.gameSignal,forced:true}}};
    if(noiseResponder&&next.noise)next={...next,noise:{...next.noise,responder:noiseResponder}};
    if(noiseChecked)next=setNoise(next,null);
    if(JSON.stringify(old)!==JSON.stringify(next))await scene.setFlag(ID,'memory',next);
    if(state.enabled&&!state.errors.length)await shareLocalAlert(scene,memoryView(next,state.visible.map(t=>t.id),memoryTTL()));
    // Kolejka propozycji nie jest wejściem sterownika NPC. Błąd zapisu nie zatrzymuje rozgrywki.
    try{await proposeVisibleEvents(scene,state);}catch(error){console.error(ID,error);warn('Nie udało się zapisać propozycji obserwacji RPG.');}
    refresh();
    // Only the two explicit game event lists supplied by apply may yield suggestions.
    return roomVisited.length||inspectionVisited.length?newRegionProposals(scene.id,canvas.scene.id===scene.id?reviewRegions():[],old,next,[...roomVisited,...inspectionVisited]):[];
  });
  memoryQueue=job;return job;
}
function queueObservation(){
  if(!game.user.isGM||!canvas?.ready||!memoryEnabled()||!visionEnabled()){visibilityBaseline=null;return;}
  clearTimeout(observationTimer);
  observationTimer=setTimeout(()=>{if(!busy)observe().catch(error=>console.error(ID,error));},75);
}
async function stepObservation(){
  gm();if(!memoryEnabled()||!visionEnabled())throw new Error('Najpierw włącz zbieranie obserwacji i wspólny wzrok.');
  await observe();
  for(const camera of (cfg()!=='auto'||development().cameras?sensors():[])){
    const sweep=camera.document.getFlag(ID,'cameraSweep');
    if(!sweep||!camera.document.sight?.enabled)continue;
    const next=nextCamera(sweep);await camera.document.update({rotation:next.rotation},{animate:false});await camera.document.setFlag(ID,'cameraSweep',next.sweep);
  }
  draft=null;visionCache=null;await observe({advance:true});
}
async function configureCamera(span,step,enabled=true){
  gm();const selected=canvas.tokens.controlled.filter(t=>role(t)==='sensor');
  if(!selected.length)return warn('Zaznacz oznaczone tokeny kamer.');
  for(const t of selected){
    if(enabled)await t.document.setFlag(ID,'cameraSweep',cameraSweep(t.document.rotation,span,step));
    else await t.document.unsetFlag(ID,'cameraSweep');
  }
  draft=null;refresh();info(`Zmieniono obrót ${selected.length} kamer.`);
}
async function resetMemory(){
  gm();await memoryQueue.catch(()=>{});visibilityBaseline=null;await canvas.scene.unsetFlag(ID,'memory');draft=null;lastPlan=null;refresh();
}
async function clearLastPositions(){
  gm();
  const scene=canvas.scene;
  const job=memoryQueue.catch(()=>{}).then(async()=>{
    if(!canvas.ready||canvas.scene.id!==scene.id)throw new Error('Zmieniono scenę. Wyczyść pozycje na właściwej mapie.');
    const state=visionState(),old=currentMemory();
    const visible=visionEnabled()&&state.enabled&&!state.errors.length?state.visible.map(t=>t.id):[];
    visibilityBaseline=null;
    const next=forgetLastPositions(old,visible);
    if(JSON.stringify(old)!==JSON.stringify(next))await scene.setFlag(ID,'memory',next);
    draft=null;lastPlan=null;refresh();
    info('Usunięto zapamiętane pozycje utraconych kontaktów. Wrogość, dywersja i alarm sieci pozostają.');
  });
  memoryQueue=job;return job;
}
function autoTargets() {
  gm();
  const players = [...new Map([...playerTokens(),...all().filter(t=>role(t)==='target'&&usableTarget(t))].map(t=>[t.id,t])).values()];
  if (!players.length) return warn('Brak widocznych postaci przypisanych graczom na tej scenie. Wskaż cele ręcznie.');
  targetMode = 'auto';
  game.user.updateTokenTargets(players.map(t => t.id));
  draft = null;
  info(`Wykryto postacie graczy: ${players.length}`);
  refresh();
}
function moveStat(token) {
  const stat = token.actor?.system?.stats?.move;
  const raw = stat?.value ?? stat?.total ?? stat;
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function movementBudget(token, fallback, auto) {
  const move = auto ? moveStat(token) : null;
  if (move === null) return fallback;
  // W CPR na siatce kwadratowej MOVE oznacza bezpośrednio liczbę pól.
  // Skala sceny może mieć np. wartość 5 z innego systemu map; nie przeliczamy jej.
  return Math.min(24, Math.max(0, Math.floor(move)));
}
function rect(token) {
  const { width: w, height: h } = token.getSize();
  return { id:token.id, name:token.name, x:token.document.x, y:token.document.y, w, h };
}
function physical() {
  if (canvas.scene.grid.type !== CONST.GRID_TYPES.SQUARE) {
    throw new Error('Wersja 0.1 obsługuje wyłącznie siatkę kwadratową.');
  }
  const d = canvas.dimensions.sceneRect;
  return { step:canvas.grid.size, bounds:{ x:d.x, y:d.y, w:d.width, h:d.height } };
}
// Migawka pozwala odrzucić stary plan, jeśli ktoś ruszył token, drzwi lub osłonę.
function snap() {
  const compare = (a,b) => a[0].localeCompare(b[0]);
  return JSON.stringify({
    scene:canvas.scene.id, distance:canvas.scene.grid.distance, mode:cfg(),development:development(),alertOverride:alertOverride(),network:sceneGroup()?.key??null,networkLevel:sharedLevel(), pointTolerance:pointTolerance(), alarmResponse:alarmResponse(),alarmTrigger:alarmTrigger(), doorPolicy:doorPolicy(), vision:visionEnabled(), targetMode, priorityId, distribution, target:targets().map(t => t.id).sort(), candidates:targetCandidates().map(t=>t.id).sort(),
    tokens:all().map(t => [t.id,t.document.x,t.document.y,t.document.width,t.document.height,t.document.hidden,role(t),hp(t),moveStat(t),t.document.sight?.enabled,t.document.sight?.range,t.document.sight?.angle,t.document.rotation,roleplayPaused(t)]).sort(compare),
    walls:canvas.scene.walls.map(w => [w.id,w.c,w.move,w.sight,w.door,w.ds,w.dir,w.threshold]).sort(compare),
    memory:['search','patrol','auto'].includes(cfg())?[memoryEnabled(),memoryTTL(),currentMemory(),doorJournalSnapshot()]:null,
    patrol:['patrol','auto'].includes(cfg())?{regions:regionPatrolEnabled(),look:regionLookEnabled(),strategy:adaptivePatrol(),history:patrolHistory(),routes:[...activePatrolRoutes(),...patrolRoutes()].map(([key,v])=>[key,v.map(p=>[p.id,p.order,p.weight,p.stamp])]),members:horde().map(t=>[t.id,activePatrolRoute(t),activePatrolCursor(t),t.document.elevation??0,t.document.getFlag(ID,'regionLookPending')===true,t.document.getFlag(ID,'regionLookTravel')??null,t.document.getFlag(ID,'regionPatrolWaypoint')??null])}:null,
    zones:retreatZones().map(z=>[z.id,z.kind,z.stamp]).sort(compare),riskSettings:[game.settings.get(ID,'expectedTargets'),game.settings.get(ID,'riskRadius'),game.settings.get(ID,'threatRatings')]
  });
}

// 2. Operacje na oznaczeniach i osłonach. Wyłącznie na żądanie MG.
async function mark(value) {
  gm();
  const selected = [...canvas.tokens.controlled];
  if (!selected.length) return warn('Zaznacz tokeny na mapie.');
  for (const token of selected) {
    if (value) await token.document.setFlag(ID, FLAG, value);
    else await token.document.unsetFlag(ID, FLAG);
  }
  draft = null;
  lastPlan = null;
  info(`Zmieniono oznaczenie ${selected.length} tokenów.`);
  refresh();
}
async function markPatrolPoints(raw,order=0,weight=3){
  gm();const route=routeName(raw),tiles=canvas.tiles?.controlled??[];
  if(!tiles.length)return warn('Zaznacz Tile na warstwie Tiles.');
  if(!Number.isInteger(order)||order<0||order>9999)throw new Error('Numer punktu musi mieć zakres 0–9999.');
  let n=order||Math.max(0,...(patrolRoutes().get(route)??[]).map(p=>p.order))+1;
  if(n+tiles.length>10000)throw new Error('Zbyt wiele punktów trasy.');
  for(const t of tiles)await t.document.setFlag(ID,'patrolPoint',{route,order:n++,weight:patrolWeight(weight)});
  draft=null;lastPlan=null;refresh();info(`Dodano ${tiles.length} punktów trasy ${route}.`);
}
// Utwórz ukryty dla graczy Tile w klikniętym polu sceny. Flagi i obraz
// są zapisane atomowo w jednym dokumencie, bez ręcznego oznaczania Tile.
async function createPatrolPointAt(point,raw,weight=3){
  gm();const route=routeName(raw),{step,bounds}=physical(),scene=canvas.scene;
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y))throw new Error('Kliknij pole mapy.');
  const pos=canvas.grid.getTopLeftPoint?.(point)??{x:bounds.x+Math.floor((point.x-bounds.x)/step)*step,y:bounds.y+Math.floor((point.y-bounds.y)/step)*step};
  const {x,y}=pos;
  if(x<bounds.x||y<bounds.y||x+step>bounds.x+bounds.w||y+step>bounds.y+bounds.h)throw new Error('Punkt musi znajdować się wewnątrz sceny.');
  const tileSources=scene.tiles?Array.from(scene.tiles).map(d=>({document:d,id:d.id})):(canvas.tiles?.placeables??[]);
  const points=collectRoutes(tileSources,ID).get(route)??[];
  if(points.some(p=>p.contains({x:x+step/2,y:y+step/2})))throw new Error('Ta trasa ma już punkt w tym polu.');
  const order=Math.max(0,...points.map(p=>p.order))+1;
  if(order>9999)throw new Error('Zbyt wiele punktów trasy.');
  const [tile]=await scene.createEmbeddedDocuments('Tile',[{
    x,y,width:step,height:step,rotation:0,hidden:true,locked:false,
    texture:{src:`modules/${ID}/styles/${patrolWeight(weight)===0?'search-point':'patrol-point'}.svg`},
    flags:{[ID]:{patrolPoint:{route,order,weight:patrolWeight(weight)}}}
  }]);
  draft=null;lastPlan=null;refresh();info(`Dodano punkt ${order} trasy ${route}.`);return tile;
}
function cancelPatrolPlacement(){
  if(!patrolPlacement)return;
  const placement=patrolPlacement;patrolPlacement=null;
  placement.element.removeEventListener('pointerdown',placement.click,true);
  globalThis.document?.removeEventListener('keydown',placement.key,true);
  refresh();
}
function togglePatrolPlacement(raw,weight){
  gm();
  const route=routeName(raw),chosen=patrolWeight(weight);
  if(patrolPlacement){const same=patrolPlacement.route===route&&patrolPlacement.weight===chosen;cancelPatrolPlacement();if(same)return;}
  physical();
  const element=canvas.app?.view;
  if(!element?.addEventListener||typeof canvas.canvasCoordinatesFromClient!=='function')throw new Error('Klikanie mapy jest niedostępne. Użyj ręcznego oznaczenia Tile.');
  const placement={element,route,weight:patrolWeight(weight),sceneId:canvas.scene.id,pending:false};
  placement.click=event=>{
    if(event.button!==0)return;
    if(!canvas.ready||canvas.scene.id!==placement.sceneId){cancelPatrolPlacement();return;}
    event.preventDefault();event.stopImmediatePropagation();
    if(placement.pending)return;
    const point=canvas.canvasCoordinatesFromClient({x:event.clientX,y:event.clientY});
    placement.pending=true;
    createPatrolPointAt(point,placement.route,placement.weight).catch(error=>warn(error.message??String(error))).finally(()=>{placement.pending=false;});
  };
  placement.key=event=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();cancelPatrolPlacement();}};
  patrolPlacement=placement;
  element.addEventListener('pointerdown',placement.click,true);
  globalThis.document?.addEventListener('keydown',placement.key,true);
  refresh();info('Klikaj pola mapy, aby dodawać punkty. Esc kończy umieszczanie.');
}
// Tymczasowy punkt gry zapisany w pamięci, bez tworzenia Tokenów lub Tile.
const signalJournalKey=(testMode=outcomeTestMode())=>testMode?'testRpgSignalJournal':'rpgSignalJournal';
const sceneSignalJournal=(scene=canvas.scene,key=signalJournalKey())=>signalJournal(scene?.getFlag(ID,key));
async function reviewGameSignal(id,result){
  gm();const scene=canvas.scene,key=signalJournalKey(),before=sceneSignalJournal(scene,key);
  const next=resolveGameSignal(before,id,result);await scene.setFlag(ID,key,JSON.stringify(next));draft=null;lastPlan=null;refresh();return next;
}
async function forceActiveGameSignal(){
  gm();if(!currentMemory().noise?.gameSignal)throw new Error('Brak aktywnego sygnału RPG.');
  draft=null;lastPlan=null;await observe({forceGameSignal:true});info('MG wymusił sprawdzenie sygnału RPG.');
}
async function retainGameSignal(run,current){
  if(current.mode!=='noise'||!current.output.some(p=>p.noise&&p.arrived))return;
  const scene=canvas.scene,signal=currentMemory().noise?.gameSignal;
  if(!signal||signal.id!==current.noiseSignalId||signal.testMode!==run.signalTestMode)return;
  const key=signalJournalKey(run.signalTestMode),before=sceneSignalJournal(scene,key);
  const next=queueGameSignal(before,signal,new Date().toISOString());
  if(JSON.stringify(before)===JSON.stringify(next))return;
  await scene.setFlag(ID,key,JSON.stringify(next));run.gameSignalJournal={key,before,after:next};
}
async function reportNoise(point,ttl=8,kind='generic'){
  gm();if(!memoryEnabled()||!visionEnabled())throw new Error('Najpierw włącz zbieranie obserwacji i wspólny wzrok.');
  const {step,bounds}=physical();
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y))throw new Error('Wskaż pole planszy.');
  const pos=canvas.grid.getTopLeftPoint?.(point)??{x:bounds.x+Math.floor((point.x-bounds.x)/step)*step,y:bounds.y+Math.floor((point.y-bounds.y)/step)*step};
  if(pos.x<bounds.x||pos.y<bounds.y||pos.x+step>bounds.x+bounds.w||pos.y+step>bounds.y+bounds.h)throw new Error('Wskaż pole wewnątrz sceny.');
  const signal=gameSignal(sceneSignalJournal(),kind,globalThis.crypto?.randomUUID?.()??String(Date.now())+'-'+String(Math.random()),1+Math.floor(Math.random()*6),outcomeTestMode());
  draft=null;lastPlan=null;await observe({noiseEvent:{...pos,w:step,h:step,ttl,gameSignal:signal}});
  info('Zgłoszono punkt dywersji. Ares nie otrzymuje pozycji postaci.');
}
async function clearNoise(){
  gm();if(!memoryEnabled()||!visionEnabled())throw new Error('Włącz pamięć i wspólny wzrok.');
  draft=null;lastPlan=null;await observe({noiseEvent:null});
}
function toggleNoisePlacement(ttl,kind='generic'){
  gm();if(patrolPlacement){const same=patrolPlacement.kind==='noise';cancelPatrolPlacement();if(same)return;}
  if(!memoryEnabled()||!visionEnabled())throw new Error('Najpierw włącz pamięć i wspólny wzrok.');
  physical();const element=canvas.app?.view;
  if(!element?.addEventListener||typeof canvas.canvasCoordinatesFromClient!=='function')throw new Error('Klikanie mapy jest niedostępne.');
  const placement={element,kind:'noise',sceneId:canvas.scene.id};
  placement.click=event=>{
    if(event.button!==0)return;
    if(!canvas.ready||canvas.scene.id!==placement.sceneId){cancelPatrolPlacement();return;}
    event.preventDefault();event.stopImmediatePropagation();
    const point=canvas.canvasCoordinatesFromClient({x:event.clientX,y:event.clientY});
    cancelPatrolPlacement();run(()=>reportNoise(point,ttl,kind));
  };
  placement.key=event=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();cancelPatrolPlacement();}};
  patrolPlacement=placement;
  element.addEventListener('pointerdown',placement.click,true);
  globalThis.document?.addEventListener('keydown',placement.key,true);
  refresh();info('Kliknij pole zdarzenia na mapie. Esc anuluje.');
}
async function setPatrolWeight(weight){
  gm();const tiles=(canvas.tiles?.controlled??[]).filter(t=>t.document.getFlag(ID,'patrolPoint'));
  if(!tiles.length)return warn('Zaznacz już oznaczone Tile patrolu.');
  for(const t of tiles){const flag=t.document.getFlag(ID,'patrolPoint');await t.document.setFlag(ID,'patrolPoint',{...flag,weight:patrolWeight(weight)});}
  draft=null;lastPlan=null;refresh();
}
async function setProfile(mode){
  gm();await game.settings.set(ID,'mode',mode);draft=null;lastPlan=null;refresh();
}
async function setDevelopmentStat(key,value){
  gm();if(!Object.hasOwn(defaultDomains(),key)||!Number.isInteger(value)||value<0||value>10)throw new Error('Dziedzina rozwoju: od 0 do 10.');
  await game.settings.set(ID,'developmentStats',{...developmentStats(),[key]:value});
  draft=null;lastPlan=null;visionCache=null;refresh();
}
async function setInitialKnowledge(text,expected){
  gm();
  const next=normalizeInitialKnowledge(text);
  const current=game.settings.get(ID,'initialKnowledge');
  if(expected!==undefined&&expected!==current)throw new Error('Wiedza początkowa została zmieniona. Otwórz ponownie panel przed zapisem.');
  if(next!==current)await game.settings.set(ID,'initialKnowledge',next);
  refresh();return next;
}
async function addExperience(session,domain,note){
  gm();
  const next=appendExperience(game.settings.get(ID,'developmentJournal'),{session,domain,note},developmentStats());
  await game.settings.set(ID,'developmentJournal',next);
  refresh();
  return next.entries.at(-1);
}
// Osobna pamięć kampanii; nie dotyka pozycji, profilu ani alarmu.
function relationAssessment(){
  gm();
  return assessRelations(game.settings.get(ID,'relationJournal'),developmentStats(),{
    hostile:Boolean(canvas.scene.getFlag(ID,'memory')?.hostile),
    rejected:canvas.scene.getFlag(ID,'relationDismissed')
  });
}
async function recordRelation(kind,note=''){
  gm();
  const next=appendRelation(game.settings.get(ID,'relationJournal'),{kind,note});
  await game.settings.set(ID,'relationJournal',next);
  refresh();
  return relationAssessment();
}
async function resolveRelation(approve,key){
  gm();
  const opinion=relationAssessment();
  if(!opinion.action||opinion.dismissed||key!==opinion.key)throw new Error('Ocena zmieniła się. Sprawdź bieżącą rekomendację.');
  if(approve===true)await reportAggression(opinion.action==='hostile');
  else if(approve===false)await canvas.scene.setFlag(ID,'relationDismissed',opinion.key);
  else throw new Error('Wybierz zatwierdzenie lub odrzucenie.');
  refresh();
  return relationAssessment();
}
// Oceny i kolejka zapisują się razem, bez automatycznego rozstrzygania wyniku.
const outcomeTestMode=()=>game.settings.get(ID,'outcomeTestMode')===true;
const characterRelationKey=()=>outcomeTestMode()?'testCharacterRelationJournal':'characterRelationJournal';
function characterRelationAssessment(){
  gm();return summarizeCharacterRelations(game.settings.get(ID,characterRelationKey()),developmentStats());
}
let characterRelationSaving=false;
async function recordCharacterRelation(character,kind,note=''){
  gm();
  if(characterRelationSaving)throw new Error('Trwa zapis zdarzenia. Poczekaj.');
  characterRelationSaving=true;
  const key=characterRelationKey();
  try{
    const next=appendCharacterRelation(game.settings.get(ID,key),{character,kind,note});
    await game.settings.set(ID,key,next);
    refresh();
    return summarizeCharacterRelations(next,developmentStats());
  }finally{characterRelationSaving=false;}
}
const outcomeJournalKey=()=>outcomeTestMode()?'testOutcomeJournal':'outcomeJournal';
const activeOutcomes=()=>game.settings.get(ID,outcomeJournalKey());
async function setOutcomeTestMode(enabled){
  gm();
  if(typeof enabled!=='boolean')throw new Error('Nieznany tryb dziennika.');
  await outcomeWrites;
  await game.settings.set(ID,'outcomeTestMode',enabled);
  visibilityBaseline=null;
  if(panel?.rendered){
    panel.element.find('[data-outcome-kind]').val('other');
    panel.element.find('[data-outcome-region]').val([]);
    panel.element.find('[data-outcome-note]').val('');
    panel.element.find('[data-outcome-result]').val('unknown');
    panel.element.find('[data-outcome-reason]').val('');
    panel.element.find('[data-outcome-signal]').val('');
  }
  refresh();
}
async function resolveOutcomeLesson(id,status){
  gm();
  const next=await updateOutcomes(j=>reviewOutcomeLesson(j,id,status));
  refresh();return next.lessons.at(-1);
}
function updateOutcomes(change,key=outcomeJournalKey()){
  const job=outcomeWrites.then(async()=>{
    const old=game.settings.get(ID,key);
    const next=change(old);
    if(next!==old)await game.settings.set(ID,key,next);
    return next;
  });
  outcomeWrites=job.catch(()=>{});
  return job;
}
async function retainOutcome(current,stats,execution,run,regionProposals=[]){
  const context=planOutcomeContext({mode:current.mode,auto:current.auto,output:current.output,stats,scene:current.sceneId?{id:current.sceneId,name:canvas.scene?.id===current.sceneId?canvas.scene.name:game.scenes?.get?.(current.sceneId)?.name}:null});
  if(!context)return;
  if(regionProposals.length)context.regionProposals=regionProposals;
  try{
    let step=null;
    const journalKey=run.outcomeJournalKey??outcomeJournalKey();
    await updateOutcomes(old=>{step=addTaskStep(old,context,execution);return step.journal;},journalKey);
    if(step&&step.revision!==null)run.taskStep={revision:step.revision,before:step.before,journalKey};
  }catch(error){warn('Nie udało się zachować kontekstu decyzji do oceny.');console.error(ID,error);}
}
async function finishTask(){
  gm();
  const next=await updateOutcomes(finishOutcomeTask);
  refresh();
  return pendingOutcomes(next).at(-1);
}
function outcomeKey(kind,journal){
  if(kind==='last'){
    const context=pendingOutcomes(journal).at(-1);
    if(!context)throw new Error('Brak ostatniego wykonanego planu do oceny.');
    return context.key;
  }
  return typeof kind==='string'&&/^pending:[0-9]+$/.test(kind)?Number(kind.slice(8)):null;
}
// Osobna pamięć fabularna, nie jest automatycznym źródłem oceny relacji.
// Ocena hipotezy nie wydaje polecenia NPC i nie zmienia oceny relacji.
async function resolveHypothesis(id,decision){
  gm();
  const next=reviewHypothesis(game.settings.get(ID,'patternJournal'),game.settings.get(ID,'patternInterpretations'),id,decision);
  await game.settings.set(ID,'patternInterpretations',next);
  refresh();
  return next.entries.at(-1);
}
// Wszystkie zapisy dziennika i kolejki serializujemy w kliencie MG.
function writePatterns(transform){
  const job=patternWrites.catch(()=>{}).then(async()=>{
    gm();const old=game.settings.get(ID,'patternJournal'),next=transform(old);
    if(next!==old)await game.settings.set(ID,'patternJournal',next);
    refresh();return next;
  });
  patternWrites=job;return job;
}
const autoProposalsEnabled=()=>!outcomeTestMode()&&game.settings.get(ID,'autoProposals')===true;
async function setAutoProposals(enabled){
  gm();visibilityBaseline=null;
  await game.settings.set(ID,'autoProposals',Boolean(enabled));
  if(enabled&&memoryEnabled()&&visionEnabled())await observe();
  refresh();
}
async function proposeVisibleEvents(scene,state){
  if(!autoProposalsEnabled()||!game.user.isGM||!canvas.ready||canvas.scene.id!==scene.id||
      !memoryEnabled()||!visionEnabled()||!state.enabled||state.errors.length||state.boundary?.length){
    visibilityBaseline=null;return;
  }
  const sample={scene:scene.id,mode:targetMode,visible:state.visible.map(t=>({id:t.id,name:t.name})),candidateIds:state.candidates.map(t=>t.id)};
  const changes=visibilityProposals(visibilityBaseline,sample);
  // Tylko nazwy ostatnio jawnych tokenów są potrzebne do następnego porównania.
  visibilityBaseline={scene:sample.scene,mode:sample.mode,visible:sample.visible};
  if(changes.length)await writePatterns(old=>enqueueProposals(old,changes));
}
async function resolveObservationProposal(id,decision){
  gm();return writePatterns(old=>resolveProposal(old,Number(id),decision));
}
async function recordPattern(kind,scope,subject,incident,note=''){
  gm();
  const next=await writePatterns(old=>appendPattern(old,{kind,scope,subject,incident,note}));
  return next.entries.at(-1);
}
async function recordOutcome(kind,result,note='',regionKey='',reason='',signal=''){
  gm();
  const regionCheck=[];
  const selected=Array.isArray(regionKey)?regionKey:regionKey?[regionKey]:[];
  const sceneId=canvas.scene?.id,regions=reviewRegions();
  for(const value of new Set(selected.filter(Boolean))){
    const region=regions.find(r=>sceneId+':'+r.id===value);
    if(!region)throw new Error('Region nie jest na bieżącej scenie. Wybierz ponownie.');
    regionCheck.push({sceneId,regionId:region.id,name:region.name});
  }
  const next=await updateOutcomes(old=>{
    const key=outcomeKey(kind,old);
    return key===null?appendOutcome(old,{kind,result,note,regionCheck,reason,signal},developmentStats()):resolvePendingOutcome(old,key,result,note,developmentStats(),new Date(),regionCheck,reason,signal);
  });
  refresh();return next.entries.at(-1);
}
async function skipOutcome(kind){
  gm();
  await updateOutcomes(old=>{
    const key=outcomeKey(kind,old);
    if(key===null||!pendingOutcomes(old).some(p=>p.key===key))throw new Error('Wybierz oczekujący plan do pominięcia.');
    return removePendingOutcome(old,key);
  });
  refresh();
}
function contactStop(message){const error=new Error(message);error.outcomeContact=true;return error;}
async function setAlertGroup(name=''){
  gm();const raw=name===false?false:String(name??'').trim();
  if(raw!==false&&raw.length>40)throw new Error('Nazwa grupy: maksymalnie 40 znaków.');
  if(raw==='')await canvas.scene.unsetFlag(ID,'alertNetwork');
  else await canvas.scene.setFlag(ID,'alertNetwork',raw);
  draft=null;lastPlan=null;
  if(memoryEnabled()&&visionEnabled())await observe();
  refresh();
}
// Explicit GM reset: current RPG scene's short-term contact memory and shared alarm only.
async function resetSceneAlert(){
  gm();
  const scene=canvas.scene;
  clearTimeout(observationTimer);
  const job=memoryQueue.catch(()=>{}).then(async()=>{
    if(!canvas.ready||canvas.scene.id!==scene.id)throw new Error('Zmieniono scenę. Otwórz właściwą mapę.');
    const group=networkGroup(scene);
    visibilityBaseline=null;
    await scene.unsetFlag(ID,'memory');
    await scene.unsetFlag(ID,doorJournalKey());
    if(alertOverride()!==null)await scene.unsetFlag(ID,'alertOverride');
    if(group)await setNetworkLevel(group,1);
    if(cfg()!=='auto')await setProfile('auto');
    draft=null;lastPlan=null;refresh();
    info('Reset alarmu MG: wyczyszczono bieżącą pamięć kontaktów tej sceny. Widoczne postacie mogą zostać ponownie wykryte.');
  });
  memoryQueue=job;return job;
}
async function resetAlertNetwork(){
  gm();const group=networkGroup();if(!group)throw new Error('Scena nie jest połączona z siecią Aresa.');
  draft=null;lastPlan=null;await setNetworkLevel(group,1);refresh();
  info('Wspólny stan wyzerowany. Pamięć każdej sceny pozostaje bez zmian.');
}
async function broadcastAlertNetwork(){
  gm();if(!development().network)throw new Error('Wspólny alarm wymaga Wiedzy technologicznej 5.');const group=networkGroup();if(!group)throw new Error('Scena nie jest połączona z siecią Aresa.');
  draft=null;lastPlan=null;const view=memoryViewFor(visionState());
  await setNetworkLevel(group,alertLevel(view,alertOverride()));refresh();
  info('Rozgłoszono bieżący stan sceny do grupy.');
}
async function setAlertOverride(level=null){
  gm();
  if(level!==null&&(!Number.isInteger(level)||level<1||level>4))throw new Error('Poziom alarmu: 1–4 lub AUTO.');
  if(level===null){if(alertOverride()!==null)await canvas.scene.unsetFlag(ID,'alertOverride');}
  else await canvas.scene.setFlag(ID,'alertOverride',level);
  if(cfg()!=='auto')await setProfile('auto');
  draft=null;lastPlan=null;refresh();
}
async function assignPatrol(raw){
  gm();const route=routeName(raw);
  if(!regularRoutes(patrolRoutes()).has(route))return warn('Najpierw dodaj punkty patrolowe o wadze od 1 do 5.');
  const selected=canvas.tokens.controlled.filter(t=>role(t)==='horde');
  if(!selected.length)return warn('Zaznacz NPC oznaczone jako horda.');
  for(const t of selected){await t.document.setFlag(ID,'patrolRoute',route);await t.document.unsetFlag(ID,'patrolCursor');await t.document.unsetFlag(ID,'patrolExcluded');}
  draft=null;lastPlan=null;refresh();info(`Przypisano ${selected.length} NPC do trasy ${route}.`);
}
async function clearPatrol(kind){
  gm();const selected=kind==='point'?(canvas.tiles?.controlled??[]):canvas.tokens.controlled.filter(t=>role(t)==='horde');
  if(!selected.length)return warn(kind==='point'?'Zaznacz Tile.':'Zaznacz NPC hordy.');
  for(const t of selected){await t.document.unsetFlag(ID,kind==='point'?'patrolPoint':'patrolRoute');if(kind!=='point'){await t.document.unsetFlag(ID,'patrolCursor');await t.document.setFlag(ID,'patrolExcluded',true);}}
  draft=null;lastPlan=null;refresh();
}
const patrolMembers=()=>horde().map(t=>({id:t.id,name:t.name,route:t.document.getFlag(ID,'patrolRoute'),excluded:t.document.getFlag(ID,'patrolExcluded')===true||roleplayPaused(t),available:moveStat(t)!==0}));
async function autoAssignPatrols({quiet=false}={}){
  gm();const assigned=autoAssignRoutes(patrolMembers(),patrolRoutes());
  for(const {id,route} of assigned){
    const t=byId(id);if(!t||!horde().some(n=>n.id===id))continue;
    await t.document.setFlag(ID,'patrolRoute',route);await t.document.unsetFlag(ID,'patrolCursor');
  }
  if(assigned.length){draft=null;lastPlan=null;refresh();}
  if(assigned.length||!quiet)info(`Przypisano ${assigned.length} dostępnych NPC.`);
  return assigned;
}
async function includePatrol(){
  gm();const selected=canvas.tokens.controlled.filter(t=>role(t)==='horde');
  if(!selected.length)return warn('Zaznacz NPC hordy.');
  for(const t of selected)await t.document.unsetFlag(ID,'patrolExcluded');
  refresh();
}
async function markZone(kind){
  gm();
  const tiles=canvas.tiles?.controlled??[],regions=canvas.regions?.controlled??[];
  const selected=kind==='exit'?tiles:(kind==='room'||kind==='area')?regions:[...tiles,...regions];
  if(!selected.length)return warn(kind==='exit'?'Zaznacz Tile na warstwie Tiles.':(kind==='room'||kind==='area')?'Zaznacz Region na warstwie Regions.':'Zaznacz Tile lub Region.');
  for(const t of selected){
    if(kind)await t.document.setFlag(ID,'retreatZone',kind);
    else await t.document.unsetFlag(ID,'retreatZone');
  }
  draft=null;lastPlan=null;refresh();info(`Zmieniono strefy odwrotu: ${selected.length}.`);
}
async function reveal() {
  gm();
  const selected = canvas.tokens.controlled.filter(isCover);
  if (!selected.length) return warn('Zaznacz tokeny osłon.');
  await canvas.scene.updateEmbeddedDocuments('Token', selected.map(t => ({
    _id:t.id, hidden:false, displayBars:CONST.TOKEN_DISPLAY_MODES.ALWAYS,
    bar1:{ attribute:'derivedStats.hp' }
  })));
  draft = null;
  info('Odkryto osłony.');
  refresh();
}
function chooseAll() {
  gm();
  canvas.tokens.releaseAll();
  for (const token of horde()) token.control({ releaseOthers:false });
  refresh();
}
async function initiative() {
  gm();
  const combat = game.combat;
  if (!combat || combat.scene?.id !== canvas.scene.id || combat.started) {
    throw new Error('Otwórz niezaczęte spotkanie bojowe na tej scenie.');
  }
  const members = horde();
  if (!members.length) throw new Error('Najpierw oznacz hordę.');
  const entries = members.map(token => combat.getCombatantsByToken(token.id)[0]);
  if (entries.some(c => !c)) throw new Error('Najpierw dodaj wszystkie tokeny hordy do Combat Trackera.');
  if (entries.some(c => c.initiative !== null && c.initiative !== undefined)) {
    throw new Error('Horda ma już inicjatywę. Nie nadpisano istniejących wyników.');
  }
  const leader = entries[0];
  await combat.rollInitiative([leader.id], { updateTurn:false });
  const result = combat.combatants.get(leader.id)?.initiative;
  if (!Number.isFinite(result)) throw new Error('System CPR nie zwrócił inicjatywy.');
  await combat.updateEmbeddedDocuments('Combatant', entries.slice(1).map(c => ({ _id:c.id, initiative:result })));
  info(`Horda: wspólna inicjatywa ${result}. Każdy nadal ma własną pozycję w trackerze.`);
}

// Natywne kolizje ścian + niezależny test zamkniętych i zablokowanych drzwi.
function movementBlocked(token, from, to, planUnlockedDoor=false) {
  const origin=token.getCenterPoint(from), destination=token.getCenterPoint(to);
  const walls=Array.from(canvas.scene.walls),open=CONST.WALL_DOOR_STATES?.OPEN??1;
  const doorStates={normal:CONST.WALL_DOOR_TYPES?.DOOR??1,closed:CONST.WALL_DOOR_STATES?.CLOSED??0};
  const pass=doorPolicy()==='pass'||planUnlockedDoor;
  const through=pass?walls.filter(w=>passableClosedDoor(w,doorStates)):[];
  const rest=pass?walls.filter(w=>!passableClosedDoor(w,doorStates)):walls;
  if(nearWall(destination,rest,canvas.grid.size,{type:'move',open})||closedDoorBlocks(origin,destination,rest,open))return true;
  // Okna i inne zwykłe ściany mogą przepuszczać wzrok, lecz jeśli blokują
  // ruch, nie pozwalamy na kontakt przez ich odcinek.
  if(rest.some(w=>Number(w.move)>0&&!Number(w.dir)&&!(Number(w.door)>0&&w.ds===open)&&crossesSegment(origin,destination,w.c)))return true;
  if(!token.checkCollision(destination,{origin,type:'move',mode:'any'}))return false;
  // Natywny test ruchu może blokować zwykłe zamknięte drzwi. W regule
  // przejścia bez otwierania ignorujemy wyłącznie ich konkretny odcinek,
  // nigdy dodatkową ścianę na drodze. Stan wizji i dokument drzwi bez zmian.
  const touch=w=>crossesSegment(origin,destination,w.c)||distanceToSegment(origin,w.c)<=1;
  if(!through.some(w=>Number(w.move)>0&&touch(w)))return true;
  if(rest.some(w=>Number(w.move)>0&&!(Number(w.door)>0&&w.ds===open)&&touch(w)))return true;
  return false;
}

function contactBlocked(token,from,to){
  // Nawet jeśli MG zezwala na ruch przez zamknięte drzwi, są one
  // przeszkodą dla bezpośredniego kontaktu przez zamknięte skrzydło.
  return closedDoorBlocks(token.getCenterPoint(from),token.getCenterPoint(to),canvas.scene.walls,CONST.WALL_DOOR_STATES?.OPEN??1)||movementBlocked(token,from,to);
}

// 3. Plan ruchu to czysta propozycja: bez zmiany położenia do czasu akceptacji.
function plan(budget, autoMove = false) {
  gm();
  if (!Number.isInteger(budget) || budget < 0 || budget > 24) throw new Error('Budżet ręczny musi mieścić się w zakresie 0–24 pól.');
  const mobs = horde().filter(t=>!roleplayPaused(t));
  if(!mobs.length&&horde().length){draft=null;lastPlan=null;refresh();info('Wszyscy NPC są wstrzymani przez MG. Wznów wybranych, aby obliczyć plan.');return [];}
  const state = visionState();
  const marked = state.visible;
  const auto=cfg()==='auto',caps=development();
  const behavior=auto?behaviorFor(state):null;
  const mode=auto?behavior.mode:cfg();
  if(auto&&!mode){draft=null;lastPlan=null;refresh();info(behavior.message);return [];}
  const noiseMode=mode==='noise',investigating=mode==='investigate',searching=mode==='search'||investigating||noiseMode,guarding=mode==='guardpatrol',patrolling=mode==='patrol'||guarding,forcedCalm=auto&&alertOverride()===1;
  const regionRoutine=regionPatrolEnabled();
  const routes=patrolling||noiseMode?regularRoutes(activePatrolRoutes()):new Map();
  if(patrolling){
    if(!visionEnabled())throw new Error('Patrol wymaga wspólnego wzroku.');
    if(marked.length&&!forcedCalm)throw new Error('Wykryto cel — patrol zatrzymany.');
    if(!forcedCalm&&!behavior?.resumePatrol&&memoryEnabled()&&memoryViewFor(state).lost.length)throw new Error('Trwa poszukiwanie — wybierz profil Poszukiwanie.');
    if(!guarding&&(!routes.size||!mobs.some(t=>routes.has(activePatrolRoute(t)))))throw new Error('Oznacz punkty trasy i przypisz do niej NPC.');
  }
  const lost=searching&&memoryEnabled()&&visionEnabled()?memoryViewFor(state).lost:[];
  if(searching&&!investigating&&!noiseMode&&!lost.length)throw new Error('Brak niezweryfikowanej ostatniej pozycji. Włącz pamięć i zbierz obserwacje.');
  const zones=mode==='retreat'&&(!auto||caps.analysis)?availableZones(state):[];
  const explicitRetreat=mode==='retreat'&&zones.length>0;
  if (!mobs.length || (!state.candidates.length&&!explicitRetreat&&!searching&&!patrolling)) throw new Error('Oznacz widoczną hordę i wskaż cel (T lub oznaczenie celu).');
  if (visionEnabled() && state.errors.length && !state.enabled && !explicitRetreat&&!searching&&!patrolling) throw new Error('Nie udało się obliczyć pola widzenia: '+state.errors[0]);
  if (!marked.length && !explicitRetreat&&!searching&&!patrolling) {
    draft=null; refresh();
    throw new Error(!state.enabled && visionEnabled() ? 'Żaden obserwator nie ma włączonego Vision lub aktywnej percepcji światła.' : 'Horda nie widzi żadnego celu. Ruch ofensywny wstrzymany.');
  }
  const { step, bounds } = physical();
  const unsupported = mobs.filter(t => {
    const r = rect(t);
    return Math.abs(r.w-step)>1 || Math.abs(r.h-step)>1;
  });
  if (unsupported.length) throw new Error('Prototyp planuje tylko dla tokenów hordy 1×1.');
  const collision = (token, from, to) => !movementBlocked(byId(token.id),from,to);
  const canContact=(token,from,to)=>!contactBlocked(byId(token.id),from,to);
  // Przy odwrocie sprawdzamy ściany typu sight od strony każdego znanego celu.
  // Osłona, która jest wyłącznie tokenem graficznym, nie daje rzeczywistej niewidoczności.
  const hidePolygons = new Map();
  if(mode==='retreat'){
    const backend=globalThis.CONFIG?.Canvas?.polygonBackends?.sight ?? globalThis.ClockwiseSweepPolygon;
    if(!backend?.create)throw new Error('Brak mechanizmu widoczności Foundry.');
    const radius=Math.hypot(bounds.w,bounds.h)+step;
    for(const t of marked){
      const polygon=backend.create(t.getCenterPoint(),{type:'sight',radius,angle:360,rotation:0,useThreshold:true,includeDarkness:false});
      if(!polygon || typeof polygon.contains!=='function')throw new Error('Nie udało się obliczyć widzenia podczas wycofania.');
      hidePolygons.set(t.id,polygon);
    }
  }
  let members=mobs.map(t => ({...rect(t),elevation:t.document.elevation??0,budget:movementBudget(t,budget,autoMove),route:activePatrolRoute(t),cursor:activePatrolCursor(t),regionWaypoint:t.document.getFlag(ID,'regionPatrolWaypoint')??null,lookTravel:regionLookDistance(t.document.getFlag(ID,'regionLookTravel')),lookPending:t.document.getFlag(ID,'regionLookPending')===true&&regionLookDistance(t.document.getFlag(ID,'regionLookTravel'))>0,rotation:t.document.rotation??0}));
  // Poszukiwanie nie bierze pozycji niewykrytych graczy do obliczeń ścieżki.
  const seenIds=new Set(marked.map(t=>t.id));
  let searchObstacles=all().filter(t=>impassableToken(t)&&(role(t)==='horde'||seenIds.has(t.id))).map(rect);
  const guards=auto&&caps.guards&&(searching||guarding)&&!noiseMode&&(guarding||mergedAlertLevel(memoryViewFor(state),alertOverride(),sharedLevel())===3)?planGuards({
    members,points:regionRoutine?[]:[...patrolRoutes().values()].flat(),obstacles:searchObstacles,step,budget,bounds,canStep:collision
  }):[];
  if(guards.length){
    const reserved=new Map(guards.map(p=>[p.id,p]));
    members=members.filter(t=>!reserved.has(t.id));
    searchObstacles=searchObstacles.map(t=>reserved.has(t.id)?{...t,...reserved.get(t.id).end}:t);
  }
  const searchZones=auto&&!caps.analysis?[]:retreatZones().filter(z=>z.kind!=='exit');
  const searchPoints=[...patrolRoutes().values()].flat().filter(p=>p.weight===0);
  const roomGoal=searching&&!noiseMode&&!investigating&&!marked.length&&!lost.some(r=>!r.checked)?lost.find(r=>r.roomSearch):null;
  const roomPlan=roomGoal?planRoomSearch({members,goal:roomGoal,zones:searchZones,searchPoints,walls:canvas.scene.walls,obstacles:searchObstacles,step,bounds,budget,canStep:collision,doorStates:{normal:CONST.WALL_DOOR_TYPES?.DOOR??1,closed:CONST.WALL_DOOR_STATES?.CLOSED??0,open:CONST.WALL_DOOR_STATES?.OPEN??1},allowDoorOpen:doorPolicy()==='open',tolerance:pointTolerance()}):null;
  const contactPlan=investigating?planContactInvestigation({members,goals:marked.map(t=>({...rect(t),elevation:t.document.elevation??0,inspected:currentMemory().records.find(r=>r.id===t.id)?.inspected??[]})),zones:searchZones,searchPoints,walls:canvas.scene.walls,obstacles:searchObstacles,step,bounds,budget,canStep:collision,canContact,missing:auto&&!caps.analysis?0:Math.max(0,expectedCount(state)-marked.length),radius:Number(game.settings.get(ID,'riskRadius'))||12,doorStates:{normal:CONST.WALL_DOOR_TYPES?.DOOR??1,closed:CONST.WALL_DOOR_STATES?.CLOSED??0,open:CONST.WALL_DOOR_STATES?.OPEN??1},allowDoorOpen:doorPolicy()==='open',tolerance:pointTolerance()}):null;
  const adapting=!regionRoutine&&(patrolling||noiseMode)&&adaptivePatrol()&&(!auto||caps.adaptivePatrol);
  const basePatrolPlanner=regionRoutine&&regionLookEnabled()?planRegionPatrolWithPause:adapting?planAdaptivePatrol:planPatrol;
  const rpgDoor=(token,from,to)=>{
    const t=byId(token.id);
    return ordinaryDoor(t.getCenterPoint(from),t.getCenterPoint(to),canvas.scene.walls,{normal:CONST.WALL_DOOR_TYPES?.DOOR??1,closed:CONST.WALL_DOOR_STATES?.CLOSED??0,open:CONST.WALL_DOOR_STATES?.OPEN??1});
  };
  // Only ordinary unlocked doors are valid as an RPG board interaction.
  // Never authorize crossing a locked, secret, or ambiguous overlapping door.
  const patrolPlanner=options=>basePatrolPlanner(regionRoutine&&doorPolicy()==='open'?{
    ...options,
    canStep:(token,from,to)=>{
      const t=byId(token.id),a=t.getCenterPoint(from),b=t.getCenterPoint(to);
      const closed=closedDoorBlocks(a,b,canvas.scene.walls,CONST.WALL_DOOR_STATES?.OPEN??1);
      return (!closed||Boolean(rpgDoor(token,from,to)))&&!movementBlocked(t,from,to,true);
    },
    doorAtStep:rpgDoor
  }:options);
  const clue=auto&&regionRoutine&&patrolling&&!forcedCalm&&!marked.length?planRpgDoorClue({members,routes,obstacles:searchObstacles,step,budget,bounds,canStep:collision,patrolPlanner}):null;
  if(clue){
    members=members.filter(t=>t.id!==clue.id);
    searchObstacles=searchObstacles.map(t=>t.id===clue.id?{...t,...clue.end}:t);
  }
  if(auto&&regionRoutine&&mode==='patrol'&&!forcedCalm&&!marked.length){
    const journal=patrolJournalSnapshot();
    const geometry=patrolTrialStamp([canvas.grid.size,canvas.dimensions.sceneRect,canvas.scene.walls.map(w=>[w.id,w.c,w.move,w.sight,w.door,w.dir]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]);
    members=members.map(t=>{
      const d=byId(t.id)?.document;if(!d||t.route!==regionPatrolRoute)return t;
      const context=patrolTrialStamp([geometry,d.width,d.height,d.elevation,d.sight?.toObject?.()??d.sight,d.detectionModes]);
      const own=journal.members?.[t.id];
      return {...t,patrolTrialContext:context,patrolBoardContext:geometry,patrolTrials:own?.trials??{},patrolActiveTrial:own?.active??null,patrolSharedMembers:journal.members??{}};
    });
  }
  const noise=noiseMode?memoryViewFor(state).noise:null;
  const keepers=noiseMode&&caps.guards?protectedPatrolIds(members,routes,step,pointTolerance()):new Set();
  // Jeśli nikt nie zastępuje patrolu ważnego punktu, nie odrywamy go.
  // Nie zmieniamy przydziału przy kolejnych krokach już rozpoczętej dywersji.
  const noiseCandidates=members.filter(t=>!keepers.has(t.id)||t.id===noise?.responder);
  const noiseTasks=noiseMode?planNoise({members:noiseCandidates,noise,obstacles:searchObstacles,step,budget,bounds,canStep:collision,canContact,prioritizeMove:caps.fastResponse}):[];
  // Sygnał w grze zajmuje tylko jednostkę wyznaczoną do sprawdzenia.
  // Pozostali NPC zachowują własne trasy i kursory.
  const noiseIds=new Set(noiseTasks.map(p=>p.id));
  const noiseObstacles=searchObstacles.map(t=>noiseIds.has(t.id)?{...t,...noiseTasks.find(p=>p.id===t.id).end}:t);
  const noisePatrols=noiseMode?patrolPlanner({
    members:members.filter(t=>!noiseIds.has(t.id)),routes,step,budget,bounds,obstacles:noiseObstacles,canStep:collision,
    history:patrolHistory(),recent:currentMemory().recent??[],tick:currentMemory().tick,tolerance:regionRoutine?0:pointTolerance()
  }):[];
  const tasks = noiseMode?[...noiseTasks,...noisePatrols]:contactPlan??(roomPlan?roomPlan.output:patrolling?patrolPlanner({members,routes,step,budget,bounds,obstacles:searchObstacles,canStep:collision,history:patrolHistory(),recent:memoryEnabled()?currentMemory().recent??[]:[],tick:currentMemory().tick,tolerance:regionRoutine?0:pointTolerance()}):searching?planSearch({members,goals:investigating?marked.map(rect):lost.filter(r=>!r.checked),step,budget,bounds,investigate:investigating,
    obstacles:searchObstacles,canStep:collision,canContact}):planHorde({
    members, targets:marked.map(t=>({...rect(t),threat:auto&&!caps.analysis?10:getThreat(t)})), obstacles:all().filter(impassableToken).map(rect),
    covers:covers().map(rect), step, budget, mode, bounds, priorityId:auto&&!caps.analysis?null:priorityId, distribution:auto&&!caps.formation?'nearest':distribution,zones,
    canStep:collision,
    canHide:(token,from,to)=>{
      const polygon=hidePolygons.get(to.id);
      return fullyOutsideSight(byId(token.id),from,polygon);
    },
    canReach:(token,from,to) => canContact(token,from,{
      x:to.x+(to.w-token.w)/2, y:to.y+(to.h-token.h)/2
    })
  }));
  const output=[...guards,...(clue?[clue]:[]),...tasks].map(p=>regionRoutine&&p.mode==='patrol'?{...p,patrolCursorFlag:'regionPatrolCursor'}:p);
  draft = { sceneId:canvas.scene.id, stamp:snap(), output, mode, auto, adapting,forcedCalm,noiseSignalId:noise?.gameSignal?.id??null,visibleAtPlan:marked.map(t=>t.id), roomDone:roomPlan?.done?[roomGoal.id]:[], searchRooms:searching&&!noiseMode&&!investigating&&!marked.length&&searchZones.length>0 };
  refresh();
  if(noiseMode&&!noiseTasks.length)info(noiseCandidates.some(t=>t.budget>0)?'Brak dostępnej drogi do punktu dywersji.':'Dostępni NPC są zajęci ważnymi punktami. Patrole kontynuowane.');
  if(roomPlan?.done)info('Brak dalszych osiągalnych Regionów. Zatwierdź zakończenie poszukiwania.');
  return output;
}
// Jeden klik przesuwa zegar obserwacji, obraca kamery i przygotowuje plan.
// Sam ruch pozostaje oddzielną decyzją MG.
async function stepAres(budget,autoMove=false){
  gm();
  if(!Number.isInteger(budget)||budget<0||budget>24)throw new Error('Budżet ręczny musi mieścić się w zakresie 0–24 pól.');
  if(cfg()==='auto'&&(!memoryEnabled()||!visionEnabled()))throw new Error('Najpierw włącz zbieranie obserwacji i wspólny wzrok.');
  if(!horde().length)throw new Error('Najpierw oznacz NPC hordy.');
  draft=null;lastPlan=null;
  if(memoryEnabled()&&visionEnabled())await stepObservation();
  if(!regionPatrolEnabled()&&cfg()==='auto'&&development().patrol&&patrolAutoEnabled()&&memoryEnabled()&&visionEnabled()){
    const state=visionState();
    if(state.enabled&&!state.errors.length&&(memoryViewFor(state).status==='calm'||alertOverride()===1||['noise','guardpatrol'].includes(behaviorFor(state).mode)))await autoAssignPatrols({quiet:true});
  }
  return plan(budget,autoMove);
}
// Deklaracja MG dotyczy całej grupy, bez odgadywania narracyjnej intencji.
async function reportAggression(hostile=true){
  gm();if(!memoryEnabled()||!visionEnabled())throw new Error('Najpierw włącz zbieranie obserwacji i wspólny wzrok.');
  draft=null;lastPlan=null;if(alertOverride()!==null)await canvas.scene.unsetFlag(ID,'alertOverride');await observe({hostility:Boolean(hostile)});
}
// Aktualizacja grupowa jednego pola na token. Po każdej paczce sprawdzamy
// widoczność i stan planszy, a następnie dopiero następny krok.
// Store only the GM-executed virtual NPC's route and actual witnessed game contacts.
const patrolJournalKey=()=>outcomeTestMode()?'testPatrolTraversalJournal':'patrolTraversalJournal';
function decodePatrolJournal(raw){try{return typeof raw==='string'?JSON.parse(raw):raw??emptyPatrolJournal();}catch{return emptyPatrolJournal();}}
function patrolJournalSnapshot(){return decodePatrolJournal(canvas.scene?.getFlag(ID,patrolJournalKey()));}
function capturePatrolPoint(entry,t,state=undefined){
  if(!entry?.patrol||!t||t.document.parent?.id!==entry.sceneId)return;
  const d=t.document,point={x:d.x,y:d.y,rotation:d.rotation??0,elevation:d.elevation??0,region:null};
  let cells=null,contacts=null,trialCells=null;
  try{
    state??=visionState();
    const eye=state.eyes?.find(e=>e.id===t.id);
    const center=t.getCenterPoint();
    const regions=(canvas.regions?.placeables??[]).filter(r=>(r.document?.getFlag(ID,'generatedRegion')===true||['room','area'].includes(r.document?.getFlag(ID,'retreatZone')))&&typeof r.testPoint==='function'&&r.testPoint(center,point.elevation));
    point.region=regions[0]?.document?.name??null;
    const trialRegion=entry.trial?regions.find(r=>'patrol:region-board:'+r.document.id===entry.targetId):null;
    if(entry.trial){point.trialRegion=Boolean(trialRegion);if(!trialRegion)trialCells=[];}
    if(eye){
      contacts=[...state.witnesses].filter(([,w])=>w.some(witness=>witness.id===t.id)).map(([id])=>id);
      if(regions.length){
        const origin=canvas.dimensions.sceneRect,step=canvas.grid.size,seen=new Set();let measured=true;
        for(const region of regions){
          const grid=roomGridCells(region.bounds,origin,step,p=>region.testPoint(p,point.elevation));
          if(!grid){measured=false;continue;}
          const observed=[];
          for(const cell of grid)if(eye.seesPoint(cell,!eye.lightOnly||Boolean(canvas.effects.testInsideLight(cell,point.elevation)))){const key=point.elevation+':'+cell.key;seen.add(key);observed.push(key);}
          if(region===trialRegion)trialCells=observed;
        }
        if(measured)cells=[...seen];
      }
    }
  }catch(error){console.warn(ID,'Patrol RPG observation unavailable',error);}
  notePatrolPoint(entry,point,cells,contacts,trialCells);
}
function startPatrolTrace(entry,p,t,sceneId){
  if(p.mode!=='patrol')return;
  Object.assign(entry,{patrol:true,sceneId,targetId:p.targetId,targetName:p.targetName,name:t.name,...(p.gameTrial&&!p.doorClueKey?{trial:p.gameTrial}:{})});
  capturePatrolPoint(entry,t);
}
async function retainPatrolJournal(run){
  const scene=game.scenes?.get(run.sceneId);
  if(!scene)return;
  const key=run.patrolJournalKey,before=decodePatrolJournal(scene.getFlag(ID,key));
  const next=recordPatrolTraversals(before,run.entries,new Date().toISOString());
  if(next===before)return;
  await scene.setFlag(ID,key,JSON.stringify(next));
  run.traversalBefore=before;run.traversalAfter=next;
}
async function applyParallel(current,entries,run){
  const plans=current.output.filter(p=>p.path.length);
  const indices=new Map(plans.map(p=>[p.id,0])),tracked=new Map();
  while(plans.some(p=>indices.get(p.id)<p.path.length)){
    if(canvas.scene.id!==current.sceneId)throw new Error('Zmieniła się scena. Wstrzymano ruch.');
    for(const p of plans){
      const token=byId(p.id),i=indices.get(p.id),expected=i?p.path[i-1]:p.start;
      if(!token||token.document.x!==expected.x||token.document.y!==expected.y)
        throw new Error('Pozycja tokenu zmieniła się w trakcie planu.');
    }
    const positions=all().filter(impassableToken).map(rect);
    const batch=selectStepBatch({plans,indices,positions,canStep:(t,from,to)=>!movementBlocked(byId(t.id),from,to)});
    if(!batch.length)throw new Error('Brak wolnego kroku: tokeny lub ściany blokują plan. Przelicz ruch.');
    for(const step of batch){
      if(tracked.has(step.id))continue;
      const p=plans.find(q=>q.id===step.id),token=byId(step.id);
      const start={x:token.document.x,y:token.document.y,...(p.mode==='patrol'?{rotation:token.document.rotation??0}:{})};
      const entry={id:step.id,start,end:{...start},...(p.lookAfterMove?{lookRotationBefore:token.document.rotation??0}:{}),...(p.mode==='patrol'?{patrolBefore:token.document.getFlag(ID,p.patrolCursorFlag??'patrolCursor')??null,patrolFlag:p.patrolCursorFlag??'patrolCursor',...(p.patrolCursorFlag==='regionPatrolCursor'?{waypointBefore:token.document.getFlag(ID,'regionPatrolWaypoint')??null}:{})}:{})};
      startPatrolTrace(entry,p,token,current.sceneId);tracked.set(step.id,entry);entries.push(entry);
    }
    const updates=batch.map(({id,to})=>{
      const t=byId(id),p=plans.find(q=>q.id===id);
      const rotation=p.mode==='patrol'?movementFacing({x:t.document.x,y:t.document.y},to):null;
      return {_id:id,x:to.x,y:to.y,...(rotation===null?{}:{rotation})};
    });
    try{
      await canvas.scene.updateEmbeddedDocuments('Token',updates,current.playback.options);
    }finally{
      for(const {id} of batch){
        const token=byId(id);
        if(token)tracked.get(id).end={x:token.document.x,y:token.document.y,...(tracked.get(id).patrol?{rotation:token.document.rotation??0}:{})};
      }
    }
    await awaitVisualStep(current.playback,batch.map(({id})=>byId(id)));
    if(canvas.scene.id!==current.sceneId)throw new Error('Zmieniono scenę w czasie animacji.');
    for(const {id,to,index} of batch){
      const token=byId(id),p=plans.find(q=>q.id===id);
      if(!token||token.document.x!==to.x||token.document.y!==to.y)throw new Error('Nie wykonano całego kroku grupowego.');
      // The confirmed post-animation document position is authoritative for undo and look.
      tracked.get(id).end={x:token.document.x,y:token.document.y,...(tracked.get(id).patrol?{rotation:token.document.rotation??0}:{})};
      const from=index?p.path[index-1]:p.start;run.doorCrossings.push({id,from:token.getCenterPoint(from),to:token.getCenterPoint(to)});
      indices.set(id,index+1);
      if(p.mode==='patrol'&&p.arrived&&index+1===p.path.length)tracked.get(id).patrolArrived=true;
    }
    const observed=visionState();
    await noteRpgDoors(canvas.scene,observed);
    for(const {id} of batch)capturePatrolPoint(tracked.get(id),byId(id),observed);
    const visible=observed.visible;
    const interrupted=!current.forcedCalm&&batch.map(({id})=>plans.find(p=>p.id===id)).find(p=>
      ((p.mode==='patrol'||(p.mode==='search'&&!p.investigate&&(current.auto||p.room)))&&visible.length)||
      ((p.investigate||p.mode==='guard')&&visible.some(t=>!current.visibleAtPlan.includes(t.id))));
    if(interrupted){
      if(memoryEnabled())await observe();
      throw contactStop(escape(contactInterruptionMessage(interrupted.mode,visible,current.visibleAtPlan)));
    }
    for(const {id} of batch){
      const p=plans.find(q=>q.id===id);
      if(p.mode==='patrol'&&indices.get(id)===p.path.length){const doc=byId(id).document;await doc.setFlag(ID,p.patrolCursorFlag??'patrolCursor',p.patrolCursor);if(p.patrolCursorFlag==='regionPatrolCursor'){if(p.regionWaypointAfter)await doc.setFlag(ID,'regionPatrolWaypoint',p.regionWaypointAfter);else await doc.unsetFlag(ID,'regionPatrolWaypoint');}tracked.get(id).patrolArrived=p.arrived===true;}
    }
  }
}

async function apply() {
  gm();
  if (!draft) throw new Error('Najpierw oblicz plan.');
  if (draft.stamp !== snap()) {
    draft = null; refresh();
    throw new Error('Scena lub cele uległy zmianie. Oblicz nowy plan.');
  }
  const current = {...draft,playback:movementPresentation(playbackPace())};
  draft = null;
  lastPlan = null;
  const outcomeStats=developmentStats();
  const entries = [];
  last = { sceneId:canvas.scene.id, entries,outcomeJournalKey:outcomeJournalKey(),patrolJournalKey:patrolJournalKey(),signalTestMode:outcomeTestMode(),doorChanges:[],doorCrossings:[],doorQueueBefore:doorQueue(canvas.scene), ...(current.adapting?{historyBefore:patrolHistory()}:{} ) };
  const outcomeRun=last;
  try {
    // Otwarcie drzwi pozostaje działaniem osobnym; pozostałe kroki są grupowane.
    if(!current.output.some(p=>p.doorId))await applyParallel(current,entries,outcomeRun);
    else for (const p of current.output) {
      const token = byId(p.id);
      if (!token || (!p.path.length&&!p.doorId)) continue;
      const start = { x:token.document.x, y:token.document.y,...(p.mode==='patrol'?{rotation:token.document.rotation??0}:{}) };
      const entry = { id:p.id, start, end:{...start}, ...(p.lookAfterMove?{lookRotationBefore:token.document.rotation??0}:{}), ...(p.mode==='patrol'?{patrolBefore:token.document.getFlag(ID,p.patrolCursorFlag??'patrolCursor')??null,patrolFlag:p.patrolCursorFlag??'patrolCursor',...(p.patrolCursorFlag==='regionPatrolCursor'?{waypointBefore:token.document.getFlag(ID,'regionPatrolWaypoint')??null}:{})}:{}) };
      startPatrolTrace(entry,p,token,current.sceneId);entries.push(entry);
      for (const to of p.path) {
        if (canvas.scene.id !== current.sceneId) throw new Error('Zmieniła się scena. Wstrzymano ruch.');
        const pos = { x:token.document.x, y:token.document.y };
        const occupied = all().filter(t => t.id !== token.id && impassableToken(t)).some(t => overlaps({...rect(token),...to},rect(t)));
        const wall = movementBlocked(token,pos,to);
        if (occupied || wall) throw new Error(`Ruch ${token.name} zablokowany; zatrzymano wykonanie.`);
        const rotation=p.mode==='patrol'?movementFacing(pos,to):null;
        await token.document.update({ x:to.x, y:to.y,...(rotation===null?{}:{rotation}) }, current.playback.options);
        entry.end = { x:token.document.x, y:token.document.y,...(entry.patrol?{rotation:token.document.rotation??0}:{}) };
        await awaitVisualStep(current.playback,[token]);
        if(canvas.scene.id!==current.sceneId||byId(p.id)!==token||token.document.x!==to.x||token.document.y!==to.y)throw new Error('Zmieniono scenę lub token w czasie animacji.');
        entry.end={x:token.document.x,y:token.document.y,...(entry.patrol?{rotation:token.document.rotation??0}:{})};
        outcomeRun.doorCrossings.push({id:p.id,from:token.getCenterPoint(pos),to:token.getCenterPoint(to)});
        const observed=visionState();await noteRpgDoors(canvas.scene,observed);capturePatrolPoint(entry,token,observed);
        if(p.mode==='patrol'&&p.arrived&&to===p.path.at(-1))entry.patrolArrived=true;
        const visible=observed.visible;
        if((p.mode==='patrol'||(p.mode==='search'&&!p.investigate&&(current.auto||p.room)))&&visible.length||(p.investigate||p.mode==='guard')&&visible.some(t=>!current.visibleAtPlan.includes(t.id))){
          if(memoryEnabled())await observe();
          throw contactStop(escape(contactInterruptionMessage(p.mode,visible,current.visibleAtPlan)));
        }
      }
      if(p.doorId){
        const door=ordinaryDoor(token.getCenterPoint(),token.getCenterPoint(p.doorTo),canvas.scene.walls,{normal:CONST.WALL_DOOR_TYPES?.DOOR??1,closed:CONST.WALL_DOOR_STATES?.CLOSED??0,open:CONST.WALL_DOOR_STATES?.OPEN??1});
        if(door?.id!==p.doorId||typeof door.update!=='function')throw new Error('Drzwi nie są już dostępne. Oblicz nowy plan.');
        await openRpgDoor(canvas.scene,door,p.id,outcomeRun);
        visionCache=null;
        if(memoryEnabled())await observe();
        const visible=visionState().visible;
        if(visible.some(t=>!p.investigate||!current.visibleAtPlan.includes(t.id)))throw contactStop(escape(contactInterruptionMessage('door',visible,current.visibleAtPlan)));
      }
      if(p.mode==='patrol'){await token.document.setFlag(ID,p.patrolCursorFlag??'patrolCursor',p.patrolCursor);if(p.patrolCursorFlag==='regionPatrolCursor'){if(p.regionWaypointAfter)await token.document.setFlag(ID,'regionPatrolWaypoint',p.regionWaypointAfter);else await token.document.unsetFlag(ID,'regionPatrolWaypoint');}entry.patrolArrived=p.arrived===true;}
    }
    // Finish all approved RPG movement, then turn the fictional tokens together.
    if(regionPatrolEnabled()&&regionLookEnabled()){
      const turns=[];
      for(const p of current.output.filter(p=>p.mode==='patrol'&&(p.path.length||p.lookAfterMove))){
        const t=byId(p.id);
        let entry=entries.find(e=>e.id===p.id);
        if(!entry&&t&&p.lookAfterMove&&!p.path.length){
          const start={x:t.document.x,y:t.document.y,rotation:t.document.rotation??0};
          entry={id:p.id,start,end:{...start},lookRotationBefore:start.rotation};
          entries.push(entry);
        }
        if(!t||canvas.scene.id!==current.sceneId||!entry||t.document.x!==p.end.x||t.document.y!==p.end.y)throw new Error('Scena lub token zostały zmienione.');
        entry.lookBefore=t.document.getFlag(ID,'regionLookPending')??null;
        entry.lookTravelBefore=t.document.getFlag(ID,'regionLookTravel')??null;
        const progress=regionLookAfterMove(entry.lookTravelBefore,p);
        if(p.lookAfterMove){
          entry.start.rotation=entry.lookRotationBefore??t.document.rotation??0;
          const from=t.document.rotation??0;
          entry.end.rotation=from;
          turns.push({id:t.id,entry,frames:rotationFrames(from,normalizeRotation(from+90)),index:0,expected:normalizeRotation(from)});
        }else{
          await t.document.setFlag(ID,'regionLookTravel',progress.travel);
          await t.document.setFlag(ID,'regionLookPending',Boolean(p.lookDeferred||progress.pending||(entry.lookBefore===true&&regionLookDistance(entry.lookTravelBefore)>0)));
        }
      }
      const presentation=rotationPresentation(current.playback.pace),noticed=new Set(current.visibleAtPlan??[]);
      // Each accepted orientation is a genuine virtual board-game observation.
      // Intermediate detections update memory even if no longer visible at the end.
      while(turns.some(turn=>turn.index<turn.frames.length)){
        const batch=turns.filter(turn=>turn.index<turn.frames.length);
        for(const turn of batch){
          const {id,entry,expected}=turn,t=byId(id);
          if(canvas.scene.id!==current.sceneId||!t||t.document.x!==entry.end.x||t.document.y!==entry.end.y||Math.abs(normalizeRotation(t.document.rotation??0)-expected)>1e-6)throw new Error('Pozycja lub obrót tokenu zmieniły się podczas rozglądania: '+(t?.name??id)+'.');
        }
        try{
          await canvas.scene.updateEmbeddedDocuments('Token',batch.map(({id,frames,index})=>({_id:id,rotation:frames[index]})),presentation.options);
        }finally{
          for(const {id,entry} of batch){const t=byId(id);if(t&&canvas.scene.id===current.sceneId)entry.end.rotation=t.document.rotation??0;}
        }
        await awaitVisualStep(presentation,batch.map(turn=>byId(turn.id)));
        if(canvas.scene.id!==current.sceneId)throw new Error('Zmieniono scenę w czasie obrotu.');
        for(const turn of batch){
          const {id,entry,frames,index}=turn,t=byId(id),expected=frames[index];
          if(!t||t.document.x!==entry.end.x||t.document.y!==entry.end.y||Math.abs(normalizeRotation(t.document.rotation??0)-expected)>1e-6)throw new Error('Nie wykonano całego obrotu RPG: '+(t?.name??id)+'.');
          entry.end.rotation=t.document.rotation??0;
          turn.expected=expected;turn.index++;
        }
        visionCache=null;
        const observed=visionState();
        await noteRpgDoors(canvas.scene,observed);
        for(const {id,entry} of batch)capturePatrolPoint(entry,byId(id),observed);
        const fresh=observed.visible.filter(t=>!noticed.has(t.id));
        if(fresh.length&&memoryEnabled()&&visionEnabled()){
          for(const t of fresh)noticed.add(t.id);
          await observe();
        }
      }
      for(const {id,entry,expected} of turns){
        const t=byId(id);
        if(!t||canvas.scene.id!==current.sceneId)throw new Error('Zmieniła się scena po rozglądaniu.');
        await t.document.setFlag(ID,'regionLookPending',false);
        await t.document.setFlag(ID,'regionLookTravel',0);
        const live=byId(id);
        if(!live||canvas.scene.id!==current.sceneId||live.document.x!==entry.end.x||live.document.y!==entry.end.y||Math.abs(normalizeRotation(live.document.rotation??0)-expected)>1e-6)throw new Error('Token zmienił się po rozglądaniu.');
        entry.end.rotation=live.document.rotation??0;
      }
    }
    if(current.adapting){
      const ids=[...patrolRoutes().values()].flatMap(points=>points.map(p=>p.id));
      const history=advancePatrolHistory(patrolHistory(),current.output,ids);
      await canvas.scene.setFlag(ID,'patrolHistory',history);last.historyAfter=history;
    }
    await finishRpgDoors(canvas.scene,outcomeRun);outcomeRun.doorQueueAfter=doorQueue(canvas.scene);
    await retainRpgDoorClue(canvas.scene,current,outcomeRun);
    lastPlan = { sceneId:canvas.scene.id, output:current.output };
    let regionProposals=[];
    try{await retainGameSignal(outcomeRun,current);}catch(error){warn('Sygnał RPG sprawdzono, ale nie zapisano do oceny.');console.error(ID,error);}
    if(memoryEnabled()&&visionEnabled()&&canvas.scene.id===current.sceneId){
      const reached=current.output.filter(p=>p.mode==='search'&&p.arrived&&!p.room&&!p.investigate&&!p.noise).map(p=>p.goalId);
      regionProposals=await observe({checked:current.searchRooms?[]:reached,roomStart:current.searchRooms?reached:[],roomVisited:current.output.filter(p=>p.room&&p.arrived&&!p.investigate),inspectionVisited:current.output.filter(p=>p.room&&p.arrived&&p.investigate),roomDone:current.roomDone,noiseChecked:current.output.some(p=>p.noise&&p.arrived),noiseResponder:current.output.find(p=>p.noise)?.id??null});
    }
    // Ukończone wykonanie jest kontekstem, nie automatycznym wynikiem.
    await retainOutcome(current,outcomeStats,'completed',outcomeRun,regionProposals??[]);
    info(`Wykonano plan dla ${entries.length} tokenów. Rzuty i obrażenia rozlicz w CPR.`);
  } catch(error){
    if(error.outcomeContact||entries.some(e=>e.start.x!==e.end.x||e.start.y!==e.end.y||e.start.rotation!==e.end.rotation))
      await retainOutcome(current,outcomeStats,error.outcomeContact?'contact':'interrupted',outcomeRun);
    throw error;
  } finally { if(canvas.scene.id===outcomeRun.sceneId&&outcomeRun.doorQueueAfter===undefined){try{await finishRpgDoors(canvas.scene,outcomeRun);outcomeRun.doorQueueAfter=doorQueue(canvas.scene);}catch(error){console.warn(ID,'Door interaction not completed',error);}} try{await retainPatrolJournal(outcomeRun);}catch(error){warn('Ruch wykonano, ale nie zapisano dziennika patroli RPG.');console.error(ID,error);}refresh(); }
}
async function undo() {
  gm();
  if (!last || !last.entries.length || last.sceneId !== canvas.scene.id) throw new Error('Brak ruchu do cofnięcia na tej scenie.');
  for (const entry of last.entries) {
    const t = byId(entry.id);
    if (!t || t.document.x !== entry.end.x || t.document.y !== entry.end.y || (Object.hasOwn(entry.end,'rotation')&&t.document.rotation!==entry.end.rotation)) {
      throw new Error('Po wykonaniu planu zmieniono położenie tokenu. Nie cofnięto ruchu.');
    }
  }
  const finalDoors=new Map((last.doorChanges??[]).map(r=>[r.id,r]));
  for(const r of finalDoors.values()){const door=Array.from(canvas.scene.walls).find(w=>sameDoor(r,w));if(!door||door.ds!==r.to)throw new Error('Stan drzwi RPG zmienił się. Nie cofnięto ruchu.');}
  const moving = new Set(last.entries.map(e => e.id));
  for (const entry of last.entries) {
    const t = byId(entry.id);
    if (all().some(o => !moving.has(o.id) && impassableToken(o) && overlaps({...rect(t),...entry.start},rect(o)))) {
      throw new Error('Początkowa pozycja jest teraz zajęta.');
    }
  }
  await canvas.scene.updateEmbeddedDocuments('Token', last.entries.map(e => ({ _id:e.id,...e.start })), { animate:false });
  for(const r of [...(last.doorChanges??[])].reverse()){
    const door=Array.from(canvas.scene.walls).find(w=>sameDoor(r,w));
    if(door?.ds!==r.to)throw new Error('Stan drzwi RPG zmienił się podczas cofania.');
    await door.update({ds:r.from});await noteRpgDoors(canvas.scene,null,door);
  }
  if(last.doorQueueAfter&&JSON.stringify(doorQueue(canvas.scene))===JSON.stringify(last.doorQueueAfter))await saveDoorFlag(canvas.scene,'rpgDoorQueue',last.doorQueueBefore,last.doorQueueAfter);
  if(last.clueJournal){const {key,before,after}=last.clueJournal,journal=readDoorFlag(canvas.scene,key,{records:[],events:[]});
    if(JSON.stringify(journal.events.find(e=>e.key===after.key))===JSON.stringify(after)){const next={...journal,events:journal.events.map(e=>e.key===after.key?before:e)};await saveDoorFlag(canvas.scene,key,next,journal);}
  }
  for(const entry of last.entries)if(Object.hasOwn(entry,'patrolBefore')){const t=byId(entry.id);if(entry.patrolBefore===null)await t.document.unsetFlag(ID,entry.patrolFlag??'patrolCursor');else await t.document.setFlag(ID,entry.patrolFlag??'patrolCursor',entry.patrolBefore);}
  for(const entry of last.entries)if(Object.hasOwn(entry,'waypointBefore')){const t=byId(entry.id);if(entry.waypointBefore===null)await t.document.unsetFlag(ID,'regionPatrolWaypoint');else await t.document.setFlag(ID,'regionPatrolWaypoint',entry.waypointBefore);}
  for(const entry of last.entries)if(Object.hasOwn(entry,'lookBefore')){const t=byId(entry.id);if(entry.lookBefore===null)await t.document.unsetFlag(ID,'regionLookPending');else await t.document.setFlag(ID,'regionLookPending',entry.lookBefore);}
  for(const entry of last.entries)if(Object.hasOwn(entry,'lookTravelBefore')){const t=byId(entry.id);if(entry.lookTravelBefore===null)await t.document.unsetFlag(ID,'regionLookTravel');else await t.document.setFlag(ID,'regionLookTravel',entry.lookTravelBefore);}
  if(last.historyAfter&&JSON.stringify(patrolHistory())===JSON.stringify(last.historyAfter))await canvas.scene.setFlag(ID,'patrolHistory',last.historyBefore);
  if(last.gameSignalJournal){const {key,before,after}=last.gameSignalJournal;if(canvas.scene.getFlag(ID,key)===JSON.stringify(after))await canvas.scene.setFlag(ID,key,JSON.stringify(before));else warn('Oceny sygnału RPG już się zmieniły. Cofnięto tylko ruch.');}
  const undoneStep=last.taskStep;
  if(last.traversalAfter)try{
    if(canvas.scene.getFlag(ID,last.patrolJournalKey)===JSON.stringify(last.traversalAfter))await canvas.scene.setFlag(ID,last.patrolJournalKey,JSON.stringify(last.traversalBefore));
    else warn('Dziennik patroli zmienił się; cofnięto tylko ruch.');
  }catch(error){warn('Cofnięto ruch, ale nie dziennik patroli RPG.');console.error(ID,error);}
  last = null; draft = null; lastPlan = null;
  if(undoneStep)try{
    let changed=false;
    await updateOutcomes(old=>{const next=undoTaskStep(old,undoneStep.revision,undoneStep.before);changed=next!==old;return next;},undoneStep.journalKey??'outcomeJournal');
    if(!changed)warn('Cofnięto ruch. Zadanie było już zamknięte lub zmienione; jego ocenę pozostawiono do decyzji MG.');
  }catch(error){warn('Cofnięto ruch, ale nie udało się cofnąć kroku w aktywnym zadaniu.');console.error(ID,error);}
  refresh(); info('Cofnięto ostatni ruch.');
}

// 4. Panel MG oddziela interfejs od mechaniki i planera.
function refreshPatrolEditor(){
  if(!patrolEditor?.rendered||!canvas?.ready)return;
  const root=patrolEditor.element,routes=patrolRoutes(),members=patrolMembers(),labels=tokenLabels(all());
  root.find('[data-patrol-strategy]').val(adaptivePatrol()?'adaptive':'ordered');
  root.find('[data-patrol-auto]').prop('checked',patrolAutoEnabled());
  root.find('[data-point-tolerance]').val(pointTolerance());
  root.find('[data-patrol-options]').html([...routes.keys()].map(name=>`<option value="${escape(name)}"></option>`).join(''));
  root.find('[data-placement-status]').text(patrolPlacement&&patrolPlacement.kind!=='noise'?`Dodawanie: ${patrolPlacement.route} (waga ${patrolPlacement.weight}). Klikaj mapę; Esc kończy.`:'Wybierz trasę, wagę i kliknij Umieść punkty.');
  root.find('[data-action="patrol-create"]').html(patrolPlacement&&patrolPlacement.weight>0?'<i class="fas fa-stop"></i> Zakończ patrol':'<i class="fas fa-map-marker-alt"></i> Umieść punkty patrolu');
  root.find('[data-action="search-create"]').html(patrolPlacement?.weight===0?'<i class="fas fa-stop"></i> Zakończ dodawanie':'<i class="fas fa-search"></i> Umieść punkty poszukiwań');
  const routine=regularRoutes(routes);
  const assigned=members.filter(t=>routine.has(t.route)).length,reserve=members.filter(t=>t.excluded&&!routine.has(t.route)).length;
  const available=members.filter(t=>t.available&&!t.excluded&&!routine.has(t.route)).length;
  root.find('[data-patrol-availability]').text(`Przydzieleni: ${assigned} · Dostępni: ${available} · Rezerwa: ${reserve} · MOVE 0: ${members.filter(t=>!t.available).length}`);
  root.find('[data-patrol]').html(patrolMarkup(routes,members.map(t=>({...t,name:labels.get(t.id)??t.name}))));
  root.find('[data-action]').prop('disabled',busy);
}
function refreshRegionReview(root,journal,reset=false){
  if(reset)root.find('[data-outcome-reason]').val('');
  const selection=root.find('[data-outcome-kind]').val();
  const key=typeof selection==='string'&&/^pending:[0-9]+$/.test(selection)?Number(selection.slice(8)):null;
  const pending=pendingOutcomes(journal).find(p=>p.key===key);
  const signalAvailable=pending?.kind==='noise'&&pending.execution==='task';
  const signalField=root.find('[data-outcome-signal]');
  if(reset||!signalAvailable)signalField.val('');
  signalField.prop('disabled',!signalAvailable);
  root.find('[data-signal-review-field]').toggle(Boolean(signalAvailable));
  const proposals=pending?.regionProposals??[];
  const sceneId=canvas.scene.id,regions=reviewRegions();
  const field=root.find('[data-outcome-region]'),old=field.val();
  const markup=regionReviewOptions(sceneId,regions,proposals);
  if(field.data('renderedRegions')!==markup){
    field.html(markup);field.data('renderedRegions',markup);
    if(!reset)field.val((Array.isArray(old)?old:old?[old]:[]).filter(v=>field.find('option').toArray().some(o=>o.value===v)));
  }
  if(reset)field.val([]);
  const matching=proposals.filter(p=>p.sceneId===sceneId&&regions.some(r=>r.id===p.regionId));
  root.find('[data-region-suggestions]').text(matching.length?
    'Propozycje Aresa ('+matching.length+'): '+matching.map(p=>regions.find(r=>r.id===p.regionId).name).join(', ')+'. Wybierz regiony, aby potwierdzić.':
    proposals.length?'Propozycje dotyczą innych scen lub niedostępnych regionów.':'Brak nowych zapisanych sprawdzeń dla tej oceny.');
  root.find('[data-region-suggestions]').data('proposedRegions',matching.map(r=>sceneId+':'+r.regionId));
  root.find('[data-action="region-proposal-use"]').prop('disabled',busy||matching.length===0);
}
function refresh() {
  refreshPatrolEditor();
  if (!panel?.rendered) return;
  const root = panel.element;
  const state = visionState();
  const members=horde();
  const labels=tokenLabels(all());
  root.find('[data-summary]').html(metricsMarkup({members:members.length,visible:state.visible.length,candidates:state.candidates.length,covers:covers().length,sensors:sensors().length}));
  const readiness=sceneReadiness();
  root.find('[data-readiness-count]').text(readiness.warnings?'Uwagi: '+readiness.warnings:'Brak uwag');
  root.find('[data-scene-readiness]').html(sceneReadinessMarkup(readiness));
  const links=sceneLinks();
  root.find('[data-scene-links-count]').text(links.linked+' przejść');
  root.find('[data-scene-links]').html(sceneLinksMarkup(links));
  const view=memoryViewFor(state);
  root.find('[data-noise-status]').text(patrolPlacement?.kind==='noise'?'Kliknij pole dywersji na mapie (Esc anuluje).':view.noise?'Dywersja aktywna · '+Math.max(0,view.noise.until-view.tick)+' kroków do wygaśnięcia':'Brak aktywnej dywersji');
  root.find('[data-action="clear-noise"]').toggle(Boolean(view.noise));
  root.find('[data-rpg-signal-learning]').html(signalLearningMarkup(sceneSignalJournal(),view.noise?.gameSignal,outcomeTestMode()));
  root.find('[data-detected]').html(detectedMarkup(state.visible,labels,visionEnabled(),memoryEnabled()&&visionEnabled()?view.lost:[]));
  const relation=relationAssessment();
  root.find('[data-relation]').html(relationMarkup(relation,game.settings.get(ID,'relationJournal')));
  root.find('[data-character-relation-status]').text(outcomeTestMode()?'Dziennik postaci: TEST (odrębny od kampanii)':'Dziennik postaci: KAMPANIA (wspólny dla scen)');
  root.find('[data-character-relations]').html(characterRelationsMarkup(characterRelationAssessment()));
  root.find('[data-hostility]').text(view.hostile?'Drużyna uznana za wrogą':'Wrogość niezgłoszona');
  root.find('[data-action="report-aggression"]').toggle(!view.hostile);
  root.find('[data-action="clear-aggression"]').toggle(view.hostile);
  root.find('[data-alarm-trigger]').val(alarmTrigger());
  root.find('.cpr-horde').attr('data-view',panelView());
  root.find('[data-action="view-session"]').attr('aria-pressed',String(panelView()==='session'));
  root.find('[data-action="view-debug"]').attr('aria-pressed',String(panelView()==='debug'));
  root.find('[data-action="view-development"]').attr('aria-pressed',String(panelView()==='development'));
  root.find('[data-action="view-analysis"]').attr('aria-pressed',String(panelView()==='analysis'));
  const routes=activePatrolRoutes();
  const behavior=behaviorFor(state,routes);
  if(panelView()==='analysis')root.find('[data-knowledge]').html(knowledgeMarkup(aresKnowledge(state,view,behavior)));
  if(view.noise&&patrolPlacement?.kind!=='noise'){
    const remaining=Math.max(0,view.noise.until-view.tick);
    const responder=view.noise.responder?labels.get(view.noise.responder)??view.noise.responder:null;
    const note=cfg()!=='auto'?'Wstrzymana: wybierz automatyczny profil.':behavior.mode!=='noise'?'Wstrzymana: '+behavior.message:responder?'Sprawdza: '+responder:'Oczekuje na krok Aresa.';
    root.find('[data-noise-status]').text('Dywersja · '+remaining+' kroków · '+note);
  }
  const override=cfg()==='auto'?alertOverride():null;
  const group=networkGroup(),network=sharedLevel(),dev=development();

  const stats=developmentStats();
  for(const [key,value] of Object.entries(stats))root.find('[data-domain="'+key+'"]').val(value);
  const outcomeState=activeOutcomes();
  root.find('[data-outcome-mode-status]').text(outcomeTestMode()?'TRYB TESTOWY OCEN • osobny dziennik':'Dziennik kampanii');
  root.find('[data-action="outcome-mode-toggle"]').text(outcomeTestMode()?'Wróć do ocen kampanii':'Włącz testowe oceny').attr('aria-pressed',String(outcomeTestMode()));
  root.find('[data-outcome-mode-status]').toggleClass('hc-test-active',outcomeTestMode());
  root.find('[data-active-task]').html(activeTaskMarkup(outcomeState));
  root.find('[data-scene-objective]').html(objectiveMarkup(sceneObjectiveSnapshot(state)));
  root.find('[data-protected-rooms]').html(protectedRoomsMarkup(protectedRoomsSnapshot(state)));
  root.find('[data-region-patrol-status]').text(regionPatrolEnabled()?'Patrol po regionach RPG ('+(routes.get(regionPatrolRoute)?.length??0)+' regionów).':'Patrol po ręcznie ustawionych Tile.');
  root.find('[data-action="region-patrol-toggle"]').text(regionPatrolEnabled()?'Wróć do patroli Tile':'Włącz patrole po regionach RPG').attr('aria-pressed',String(regionPatrolEnabled()));
  root.find('[data-action="region-look-toggle"]').toggle(regionPatrolEnabled()).text(regionLookEnabled()?'Wyłącz obrót podczas patrolu':'Włącz obrót podczas patrolu').attr('aria-pressed',String(regionLookEnabled()));
  const pace=playbackPace();
  root.find('[data-playback-pace]').val(pace).prop('disabled',busy);
  root.find('[data-playback-label]').text(playbackPaceLabel(pace));
  root.find('[data-npc-task-roster]').html(npcTaskRosterMarkup(npcTasksSnapshot()));
  root.find('[data-patrol-journal]').html(patrolJournalMarkup(patrolJournalSnapshot(),outcomeTestMode()));
  const doors=doorJournalSnapshot(),changes=doors.events??[],doorName=ds=>ds===1?'otwarte':ds===2?'zablokowane':'zamknięte';
  root.find('[data-door-observations]').text(changes.length?'Wykryto niezależną zmianę stanu drzwi: '+changes.slice(-3).map(r=>r.id+' ('+doorName(r.from)+' → '+doorName(r.to)+')').join('; ')+'. Ktoś działa na mapie. Nieznana pozycja.':'Brak zauważonych zmian stanu drzwi.');
  const currentClue=changes.findLast(e=>e.to===1&&Number.isInteger(e.key));
  let clueText='Brak nowej wskazówki do sprawdzenia.';
  if(currentClue){
    const planned=(draft??lastPlan)?.output?.find(p=>p.doorClueKey===currentClue.key);
    const wall=Array.from(canvas.scene.walls).find(w=>sameDoor(currentClue,w));
    const point=oppositeDoorRegion(currentClue.c,currentClue.witness,routes.get(regionPatrolRoute)??[],canvas.grid.size);
    const actor=currentClue.assignee?labels.get(currentClue.assignee)??'NPC':null;
    const pos='Drzwi '+currentClue.id+' · ';
    if(currentClue.status==='checked')clueText=pos+'SPRAWDZONO: '+(currentClue.region??point?.name??'region')+(actor?' · '+actor:'')+'. Wznowiono patrol.';
    else if(planned)clueText=pos+(draft?'ZAPLANOWANO: ':'W TRAKCIE: ')+planned.targetName+' · '+(labels.get(planned.id)??planned.name)+'.';
    else if(!wall||wall.ds===2)clueText=pos+'OCZEKUJE: drzwi zablokowane lub niedostępne.';
    else if(!point)clueText=pos+'OCZEKUJE: brak rozpoznanego regionu po drugiej stronie.';
    else if(cfg()!=='auto'||alertOverride()===1)clueText=pos+'OCZEKUJE: włącz AUTO bez ręcznego wymuszania spokoju.';
    else clueText=pos+'OCZEKUJE: '+point.name+' · następny krok AUTO przydzieli dostępnego NPC.';
  }
  root.find('[data-door-clue-status]').text(clueText);
  const pausedMembers=members.filter(roleplayPaused);
  root.find('[data-roleplay-pause-status]').text(pausedMembers.length?'Pauza MG: '+pausedMembers.map(t=>t.name).join(', ')+'. Trasa zachowana.':'Nikt nie został wstrzymany przez MG.');
  if(panelView()==='development'){
    const initialField=root.find('[data-initial-knowledge]'),savedInitial=game.settings.get(ID,'initialKnowledge')??'';
    const loadedInitial=initialField.data('loadedInitial');
    if(loadedInitial===undefined||initialField.val()===loadedInitial){initialField.val(savedInitial);initialField.data('loadedInitial',savedInitial);}
    root.find('[data-initial-knowledge-status]').text(savedInitial?'Zapisano profil fabularny MG.':'Brak zapisanego profilu.');
    root.find('[data-development-journal]').html(experienceMarkup(game.settings.get(ID,'developmentJournal')));
    root.find('[data-pattern-journal]').html(patternJournalMarkup(game.settings.get(ID,'patternJournal')));
    root.find('[data-observation-proposals]').html(proposalMarkup(game.settings.get(ID,'patternJournal')));
    root.find('[data-auto-proposals]').prop('checked',autoProposalsEnabled());
    root.find('[data-outcome-history]').html(outcomesMarkup(activeOutcomes()));
    const journal=activeOutcomes(),pending=pendingOutcomes(journal);
    root.find('[data-outcome-context]').text('Do oceny: '+pending.length+' / '+pendingOutcomeLimit+'. Wybierz zakończone zadanie lub starszy plan. Bez automatycznych wyników.');
    const kindField=root.find('[data-outcome-kind]'),selected=kindField.val();
    const options=root.find('[data-pending-options]'),markup=pendingOutcomeOptionsMarkup(journal);
    if(options.data('renderedQueue')!==markup){options.html(markup);options.data('renderedQueue',markup);}
    if(selected&&kindField.find('option').toArray().some(o=>o.value===selected))kindField.val(selected);
    else kindField.val(pending.length?'pending:'+pending.at(-1).key:'other');
    refreshRegionReview(root,journal,kindField.val()!==selected);
    for(const key of Object.keys(stats))root.find('[data-domain-progress="'+key+'"]').html(domainProgressMarkup(key,stats));
  }
  root.find('[data-development-status]').text('Rozwój · S '+stats.strategy+' | T '+stats.technology+' | A '+stats.adaptation+' | B '+stats.behaviorism);
  const level=memoryEnabled()&&visionEnabled()&&state.enabled&&!state.errors.length?mergedAlertLevel(view,override,network):0;
  const memoryLabel=['Brak danych','Spokój','Podejrzenie','Poszukiwanie','Eliminacja'][level];
  root.find('[data-memory-summary]').text(memoryLabel).attr('class','hc-pill '+['muted','good','warn','warn','danger'][level]);
  root.find('[data-alert-meter]').html(alertMeterMarkup(level,cfg()==='auto',behavior.mode==='noise',override));
  root.find('[data-network-status]').text(!dev.network?'Sieć wymaga Technologii 5':group?group.name+' · poziom '+network+' · '+group.scenes.length+' scen':'Scena poza siecią Aresa');
  root.find('[data-network-scenes]').text(group?group.scenes.map(s=>(s.id===canvas.scene.id?'▸ ':'')+(s.name??s.id)+(s.active?' [aktywna]':'')).join(' · '):'');
  const networkInput=root.find('[data-network-name]'),setting=canvas.scene.getFlag(ID,'alertNetwork');
  syncNetworkName(networkInput,canvas.scene.id,setting);
  root.find('[data-action="network-reset"],[data-action="network-broadcast"]').toggle(Boolean(group));
  root.find('[data-ares-status]').text(cfg()==='auto'?behavior.message:'Stan pamięci niezależny od wybranego profilu ręcznego.');
  root.find('[data-active-profile]').text('Profil: '+profileName(cfg())+(cfg()==='auto'&&behavior.mode?' → '+profileName(behavior.mode):''));
  root.find('[data-alarm-response]').val(alarmResponse());
  root.find('[data-door-policy]').val(doorPolicy());
  root.find('[data-patrol-strategy]').val(adaptivePatrol()?'adaptive':'ordered');
  root.find('[data-mode]').val(cfg());
  root.find('[data-patrol-summary]').html(patrolMarkup(routes,members.map(t=>({name:labels.get(t.id)??t.name,route:activePatrolRoute(t)}))));
  root.find('[data-memory]').html(memoryMarkup(view,memoryEnabled(),visionEnabled(),sensors().filter(t=>t.document.getFlag(ID,'cameraSweep')).length));
  root.find('[data-memory-enabled]').prop('checked',memoryEnabled());
  root.find('[data-memory-ttl]').val(memoryTTL());
  const risk=riskState(state),zones=risk.zones,safe=zones.filter(z=>!z.blocked&&z.kind!=='area');
  root.find('[data-risk]').html(riskMarkup(risk));
  root.find('[data-zone-status]').text(`${zones.filter(z=>z.kind==='exit').length} pkt odwrotu · ${zones.filter(z=>z.kind==='room').length} pomieszczeń · ${safe.length} bez wykrytego celu`);
  root.find('[data-state]').html(stateMarkup({members:members.length,candidates:state.candidates.length,visible:state.visible.length,enabled:state.enabled,shared:visionEnabled(),draft:!!draft,busy,retreat:cfg()==='retreat',safeZones:safe.length,search:cfg()==='search',lost:view.lost.length,patrol:cfg()==='patrol',routes:routes.size,auto:cfg()==='auto',autoMessage:behavior.message}));
  root.find('[data-vision-count]').text(`${state.visible.length}/${state.candidates.length}`);
  root.find('[data-member-count]').text(`${members.length} NPC`);
  root.find('[data-vision-status]').text(visionEnabled()?`Aktywne oczy: ${state.enabled} (światło: ${state.lightOnly}) | Kamery: ${sensors().length}${state.errors.length?' | Błąd widzenia: '+state.errors[0]:''}${state.boundary?.length?' | Pominięci na ścianie: '+state.boundary.map(id=>labels.get(id)??id).join(', '):''}`:'Wspólna wizja wyłączona (tryb ręczny).');
  root.find('[data-seen]').html(visibilityMarkup(state.candidates,state.witnesses,labels,visionEnabled(),getThreat));
  root.find('[data-members]').html(membersMarkup(members.map(t=>({id:t.id,name:t.name,hp:hp(t),move:moveStat(t)})),labels));
  const shown = draft?.output ?? lastPlan?.output;
  root.find('[data-plan]').html(planMarkup(shown,!!draft,labels));
  const pool = state.candidates;
  if (priorityId && !pool.some(t=>t.id===priorityId)) priorityId=null;
  root.find('[data-priority]').html('<option value="">Brak priorytetu</option>'+pool.map(t=>`<option value="${escape(t.id)}">${escape(labels.get(t.id)??t.name)}</option>`).join('')).val(priorityId??'');
  root.find('[data-target-mode]').val(targetMode);
  root.find('[data-expected-targets]').val(game.settings.get(ID,'expectedTargets'));
  root.find('[data-risk-radius]').val(game.settings.get(ID,'riskRadius'));
  const effective=cfg()==='auto'?behavior.mode:cfg();
  const manualTargets=!['rush','cover','charge'].includes(effective);
  root.find('[data-distribution]').val(distribution).prop('disabled',manualTargets);
  root.find('[data-priority]').prop('disabled',manualTargets);
  root.find('[data-mode-help]').text(cfg()==='auto'?behavior.message:cfg()==='retreat'?'Bieg: 2× MOVE. Wybiera osiągalną strefę o najniższym ryzyku, następnie kryjówkę.':cfg()==='patrol'?'Patrol: ruch po przypisanej trasie, zatrzymanie przy wykryciu.':cfg()==='search'?'Poszukiwanie: ruch do ostatniego znanego punktu, bez ataku.':cfg()==='charge'?'Szarża: 2× MOVE i możliwość ataku (reguła kampanii, rozliczana ręcznie).':'Kontakt wręcz i koordynacja ruchu.');
  const counts = new Map();
  for (const p of (shown??[]).filter(p=>!['retreat','search','patrol'].includes(p.mode))) counts.set(p.targetId,(counts.get(p.targetId)??0)+1);
  root.find('[data-assignments]').html([...counts].map(([id,n])=>`<span class="hc-assignment">${escape(labels.get(id)??shown.find(p=>p.targetId===id)?.targetName)} <b>${n}</b></span>`).join(''));
  root.find('[data-action="apply"]').prop('disabled',busy||!draft);
  root.find('[data-action="undo"]').prop('disabled',busy||!last?.entries.length||last.sceneId!==canvas.scene.id);
  root.find('[data-action]').not('[data-action="apply"],[data-action="undo"],[data-action="region-proposal-use"]').prop('disabled',busy);
  root.find('[data-action="task-finish"]').prop('disabled',busy||!activeOutcomeTask(outcomeState));
}
async function run(fn,{observeAfter=true}={}) {
  if (busy) return;
  busy = true; refresh();
  try { await fn(); }
  catch (error) { console.error(ID,error); warn(error.message??String(error)); }
  finally { busy = false; refresh();if(observeAfter)queueObservation(); }
}
// To wyłącznie preferencja lokalnego interfejsu; bez kroku obserwacji ani zmian planu.
async function setPanelView(view){
  gm();if(!['session','debug','development','analysis'].includes(view))throw new Error('Nieznany widok panelu.');
  await game.settings.set(ID,'panelView',view);
  if(panel?.rendered){
    refresh();
    if(view==='debug')panel.element.find('details[data-debug-only], [data-debug-only] details').prop('open',true);
    panel.setPosition({height:'auto',width:view==='debug'?700:530});
    panel.element.find('.window-content').scrollTop(0);
  }
}
function openPatrolEditor(){
  gm();if(patrolEditor?.rendered){patrolEditor.bringToTop();refreshPatrolEditor();return;}
  patrolEditor=new Dialog({
    title:'Patrole Aresa — Tile Controls',content:patrolEditorMarkup(),buttons:{close:{label:'Zamknij'}},
    render:html=>{
      html.closest('.window-app').addClass('cpr-horde-dialog');
      html.on('change','[data-patrol-strategy], [data-patrol-auto], [data-point-tolerance]',ev=>{
        const el=ev.currentTarget,auto=el.hasAttribute('data-patrol-auto'),tol=el.hasAttribute('data-point-tolerance'),value=auto?el.checked:tol?Math.max(0,Math.min(2,Math.trunc(Number(el.value)||0))):el.value;
        run(async()=>{await game.settings.set(ID,auto?'patrolAutoAssign':tol?'pointTolerance':'patrolStrategy',value);draft=null;lastPlan=null;});
      });
      html.on('click','[data-action]',ev=>{
        const name=ev.currentTarget.dataset.action;
        const route=()=>html.find('[data-patrol-name]').val(),weight=()=>Number(html.find('[data-patrol-weight]').val());
        const actions={
          'patrol-create':()=>togglePatrolPlacement(route(),Math.max(1,patrolWeight(weight()))),
          'search-create':()=>togglePatrolPlacement('Poszukiwania',0),
          'patrol-point':()=>markPatrolPoints(route(),Number(html.find('[data-patrol-order]').val()),weight()),
          'patrol-weight':()=>setPatrolWeight(weight()),
          'patrol-unpoint':()=>clearPatrol('point'),
          'patrol-assign':()=>assignPatrol(route()),
          'patrol-unassign':()=>clearPatrol('npc'),
          'patrol-include':includePatrol,
          'patrol-auto-assign':()=>autoAssignPatrols()
        };
        if(actions[name])run(actions[name]);
      });
      setTimeout(()=>{patrolEditor?.element?.addClass('cpr-horde-dialog');refreshPatrolEditor();},0);
    },close:()=>{patrolEditor=null;cancelPatrolPlacement();}
  },{width:480,height:'auto',resizable:true});
  patrolEditor.render(true);
}
function open() {
  gm();
  if (panel?.rendered) { panel.bringToTop(); refresh(); return; }
  const content = panelMarkup({hasMembers:horde().length>0,debug:panelView()==='debug'});
  panel = new Dialog({
    title:'CPR Horde Controller', content, buttons:{close:{label:'Zamknij'}},
    render:html => {
      html.closest('.window-app').addClass('cpr-horde-dialog');
      html.find('[data-mode]').val(cfg());
      html.find('[data-shared-vision]').prop('checked',visionEnabled());
      html.on('change','[data-shared-vision]',ev=>run(async()=>{ await game.settings.set(ID,'sharedVision',ev.currentTarget.checked); draft=null; visionCache=null; }));
      html.on('change','[data-threat]',ev=>{const {dataset,value}=ev.currentTarget;run(()=>setThreat(dataset.threat,value));});
      html.on('change','[data-expected-targets], [data-risk-radius]',ev=>{
        const el=ev.currentTarget,expected=el.hasAttribute('data-expected-targets');
        const value=Math.trunc(Number(el.value));
        run(async()=>{
        if(!Number.isFinite(value)||value<(expected?0:1)||value>(expected?100:64))throw new Error('Wpisz poprawną liczbę.');
        await game.settings.set(ID,expected?'expectedTargets':'riskRadius',value);draft=null;lastPlan=null;
        });
      });
      html.on('change','[data-auto-proposals]',ev=>setAutoProposals(ev.currentTarget.checked).catch(error=>warn(error.message)));
      html.on('change','[data-memory-enabled]',ev=>{const enabled=ev.currentTarget.checked;visibilityBaseline=null;run(async()=>{await game.settings.set(ID,'memoryEnabled',enabled);draft=null;if(enabled)await observe();});});
      html.on('change','[data-memory-ttl]',ev=>{const n=Math.max(1,Math.min(20,Math.trunc(Number(ev.currentTarget.value)||3)));run(async()=>{await game.settings.set(ID,'memoryTTL',n);draft=null;await observe();});});
      html.on('change','[data-alarm-response], [data-door-policy], [data-alarm-trigger]',ev=>{
        const el=ev.currentTarget,value=el.value,key=el.hasAttribute('data-alarm-response')?'alarmResponse':el.hasAttribute('data-alarm-trigger')?'alarmTrigger':'doorPolicy';
        run(async()=>{await game.settings.set(ID,key,value);draft=null;lastPlan=null;if(key==='alarmTrigger'&&memoryEnabled()&&visionEnabled())await observe();});
      });
      html.on('change','[data-mode]', ev => {
        const mode=ev.currentTarget.value;
        run(async () => {
          await setProfile(mode);
        });
      });
      html.on('input','[data-playback-pace]',ev=>html.find('[data-playback-label]').text(playbackPaceLabel(Number(ev.currentTarget.value))));
      html.on('change','[data-playback-pace]',ev=>{const value=Number(ev.currentTarget.value);run(()=>setPlaybackPace(value),{observeAfter:false});});
      html.on('change','[data-budget], [data-auto-move]', () => { draft = null; refresh(); });
      html.on('change','[data-target-mode]', ev => { targetMode=ev.currentTarget.value;priorityId=null;draft=null;refresh(); });
      html.on('change','[data-distribution]', ev => { distribution=ev.currentTarget.value;draft=null;refresh(); });
      html.on('change','[data-priority]', ev => { priorityId=ev.currentTarget.value||null;draft=null;refresh(); });
      html.on('change','[data-outcome-kind]',()=>refreshRegionReview(html,activeOutcomes(),true));
      html.on('change','[data-domain]',ev=>run(()=>setDevelopmentStat(ev.currentTarget.dataset.domain,Number(ev.currentTarget.value))));
      html.on('click','[data-action]', ev => {
        const name=ev.currentTarget.dataset.action;
        if(name==='roll-queue-editor'){if(!busy)openNativeRollQueue();return;}
        if(name==='protected-rooms-editor'){if(!busy)openProtectedRoomsEditor();return;}
        if(name==='scene-objective-editor'){
          if(!busy)openSceneObjectiveEditor();return;
        }
        if(name==='initial-knowledge-save'){
          if(busy)return;
          const field=html.find('[data-initial-knowledge]');
          busy=true;
          setInitialKnowledge(field.val(),field.data('loadedInitial'))
            .then(saved=>{field.val(saved);field.data('loadedInitial',saved);info('Zapisano wiedzę początkową RPG.');})
            .catch(error=>warn(error.message??String(error))).finally(()=>{busy=false;refresh();});
          return;
        }
        if(name==='outcome-mode-toggle'||name==='lesson-accept'||name==='lesson-reject'){
          if(busy)return;
          busy=true;
          const job=name==='outcome-mode-toggle'?setOutcomeTestMode(!outcomeTestMode()):
            resolveOutcomeLesson(ev.currentTarget.dataset.lessonId,name==='lesson-accept'?'accepted':'rejected');
          job.catch(error=>warn(error.message??String(error))).finally(()=>{busy=false;refresh();});
          return;
        }
        if(name==='region-proposal-use'){
          if(busy)return;
          const field=html.find('[data-outcome-region]');
          const keys=html.find('[data-region-suggestions]').data('proposedRegions')??[];
          const valid=new Set(field.find('option').toArray().map(o=>o.value));
          field.val([...new Set([...(field.val()??[]),...keys].filter(k=>k&&valid.has(k)))]);
          return;
        }
        if(['proposal-accept','proposal-reject'].includes(name)){
          if(!busy){
            busy=true;
            resolveObservationProposal(ev.currentTarget.dataset.proposalId,name==='proposal-accept'?'accepted':'rejected')
              .then(()=>info('Rozpatrzono propozycję obserwacji RPG.'))
              .catch(error=>warn(error.message??String(error)))
              .finally(()=>{busy=false;refresh();});
          }
          return;
        }
        if(['hypothesis-accept','hypothesis-reject'].includes(name)){
          if(!busy){
            const id=ev.currentTarget.dataset.hypothesisId;
            busy=true;
            resolveHypothesis(id,name==='hypothesis-accept'?'accepted':'rejected')
              .then(()=>info('Zapisano ocenę hipotezy fabularnej.'))
              .catch(error=>warn(error.message??String(error)))
              .finally(()=>{busy=false;refresh();});
          }
          return;
        }
        if(['export-memory-campaign','export-memory-test'].includes(name)){
          if(!busy)try{exportMemoryBackup(name==='export-memory-campaign'?'campaign':'test');}catch(error){warn(error.message??String(error));}
          return;
        }
        if(name==='export-decision-report'){
          if(!busy)try{exportDecisionReport();}catch(error){warn(error.message??String(error));}
          return;
        }
        if(['view-session','view-debug','view-development','view-analysis'].includes(name)){
          if(!busy)setPanelView(name.replace('view-','')).catch(error=>warn(error.message));
          return;
        }
        // Capture the draft before run() refreshes the UI. Never carry it to another scene.
        if(name==='network-save'){
          const field=html.find('[data-network-name]'),sceneId=canvas.scene.id,value=String(field.val()??'').trim();
          return run(async()=>{
            if(canvas.scene.id!==sceneId)throw new Error('Zmieniono scenę.');
            await setAlertGroup(value);
            if(canvas.scene.id===sceneId)field.val(value);
          });
        }
        const actions = { horde:()=>mark('horde'), target:()=>mark('target'), 'auto-targets':autoTargets,
          cover:()=>mark('cover'), sensor:()=>mark('sensor'), clear:()=>mark(null), select:chooseAll,
          'retreat-tile':()=>markZone('exit'),'retreat-room':()=>markZone('room'),'risk-room':()=>markZone('area'),'clear-zone':()=>markZone(null),
          'task-finish':async()=>{await finishTask();info('Zadanie zamknięte. Oceń je w zakładce Rozwój, kiedy będziesz gotowy.');},
          'outcome-skip':async()=>{await skipOutcome(html.find('[data-outcome-kind]').val());info('Pominięto ocenę planu. Dziennik wyników pozostaje bez zmian.');},
          'pattern-record':async()=>{
            await recordPattern(html.find('[data-pattern-kind]').val(),html.find('[data-pattern-scope]').val(),
              html.find('[data-pattern-subject]').val(),html.find('[data-pattern-incident]').val(),html.find('[data-pattern-note]').val());
            html.find('[data-pattern-note]').val('');
            info('Zapisano obserwację RPG. Nie zmieniono alarmu ani oceny relacji.');
          },
          'outcome-save':async()=>{
            await recordOutcome(html.find('[data-outcome-kind]').val(),html.find('[data-outcome-result]').val(),html.find('[data-outcome-note]').val(),html.find('[data-outcome-region]').val()??'',html.find('[data-outcome-reason]').val()??'',html.find('[data-outcome-signal]').val()??'');
            html.find('[data-outcome-region]').val([]);
            html.find('[data-outcome-reason]').val('');
            html.find('[data-outcome-signal]').val('');
            html.find('[data-outcome-note]').val('');
            info('Zapisano wynik decyzji w pamięci długoterminowej.');
          },
          'relation-record':async()=>{
            await recordRelation(html.find('[data-relation-kind]').val(),html.find('[data-relation-note]').val());
            html.find('[data-relation-note]').val('');
            info('Zapisano obserwację. Alarm pozostaje decyzją MG.');
          },
          'character-relation-record':async()=>{
            await recordCharacterRelation(html.find('[data-character-relation-name]').val(),html.find('[data-character-relation-kind]').val(),html.find('[data-character-relation-note]').val());
            html.find('[data-character-relation-note]').val('');
            info('Zapisano zdarzenie fabularne postaci. Bez zmiany alarmu.');
          },
          'relation-approve':()=>resolveRelation(true,ev.currentTarget.dataset.relationKey),
          'relation-dismiss':()=>resolveRelation(false,ev.currentTarget.dataset.relationKey),
          'experience-save':async()=>{
            await addExperience(html.find('[data-experience-session]').val(),html.find('[data-experience-domain]').val(),html.find('[data-experience-note]').val());
            html.find('[data-experience-note]').val('');
            info('Zapisano doświadczenie. Poziomy pozostają decyzją MG.');
          },
          'network-off':async()=>{const sceneId=canvas.scene.id;await setAlertGroup(false);if(canvas.scene.id===sceneId)html.find('[data-network-name]').val('');},'network-reset':resetAlertNetwork,'network-broadcast':broadcastAlertNetwork,
          'npc-task-editor':openNpcTaskEditor,'roleplay-pause':()=>setRoleplayPause(true),'roleplay-resume':()=>setRoleplayPause(false),'region-look-toggle':()=>setRegionLookEnabled(!regionLookEnabled()),'region-patrol-toggle':()=>setRegionPatrolEnabled(!regionPatrolEnabled()),'alert-reset':resetSceneAlert,'alert-auto':()=>setAlertOverride(null),'alert-level-1':()=>setAlertOverride(1),'alert-level-2':()=>setAlertOverride(2),'alert-level-3':()=>setAlertOverride(3),'alert-level-4':()=>setAlertOverride(4),
          'open-patrol-editor':openPatrolEditor,'noise-placement':()=>toggleNoisePlacement(Number(html.find('[data-noise-ttl]').val()),html.find('[data-noise-kind]').val()??'generic'),'clear-noise':clearNoise,'rpg-signal-force':forceActiveGameSignal,'rpg-signal-real':()=>reviewGameSignal(ev.currentTarget.dataset.signalId,'real'),'rpg-signal-false':()=>reviewGameSignal(ev.currentTarget.dataset.signalId,'falseAlarm'),'rpg-signal-unknown':()=>reviewGameSignal(ev.currentTarget.dataset.signalId,'unknown'),'clear-last-positions':clearLastPositions,
          'report-aggression':async()=>{await reportAggression(true);if(cfg()==='auto')plan(Number(html.find('[data-budget]').val()),html.find('[data-auto-move]').prop('checked'));},'clear-aggression':()=>reportAggression(false),
          'select-auto':()=>setProfile('auto'),'step-observe':stepObservation,'step-ares':()=>stepAres(Number(html.find('[data-budget]').val()),html.find('[data-auto-move]').prop('checked')),'capture-observe':()=>observe(),'reset-memory':resetMemory,'camera-sweep':()=>configureCamera(Number(html.find('[data-camera-span]').val()),Number(html.find('[data-camera-step]').val())),'camera-static':()=>configureCamera(180,45,false),
          reveal, initiative, plan:()=>plan(Number(html.find('[data-budget]').val()),html.find('[data-auto-move]').prop('checked')), apply, undo };
        const action = actions[ev.currentTarget.dataset.action];
        if (action) run(action);
      });
      html.on('click','[data-action-card]', ev => run(() => {
        const t = byId(ev.currentTarget.dataset.actionCard);
        const target = byId(ev.currentTarget.dataset.targetId);
        if (!t?.actor || !target || !active(t) || !active(target) || target.document.hidden || !targets().some(v=>v.id===target.id)) {
          throw new Error('NPC lub cel jest niedostępny albo cel zniknął ze wspólnego pola widzenia.');
        }
        t.control(); target.setTarget(true,{releaseOthers:true}); t.actor.sheet.render(true);
      }));
      html.on('click','[data-token]', ev => {
        const t = byId(ev.currentTarget.dataset.token);
        if (t) { t.control(); canvas.animatePan({x:t.center.x,y:t.center.y}); }
      });
      setTimeout(()=>{panel?.element?.addClass('cpr-horde-dialog');refresh();queueObservation();},0);
    }, close:() => { panel = null; if(patrolPlacement?.kind==='noise')cancelPatrolPlacement(); }
  }, { width:panelView()==='debug'?700:530, height:'auto', resizable:true });
  panel.render(true);
}

// 5. Hooki Foundry. Publiczne API służy wyłącznie MG (brak przycisków dla graczy).
Hooks.once('init', () => {
  game.settings.register(ID,'outcomeTestMode',{name:'Testowy dziennik ocen',scope:'client',config:false,type:Boolean,default:false});
  game.settings.register(ID,'testOutcomeJournal',{name:'Testowe wyniki RPG',scope:'world',config:false,type:Object,default:emptyOutcomes(),onChange:()=>{if(canvas?.ready)refresh();}});
  game.settings.register(ID,'outcomeJournal',{name:'Wyniki decyzji Aresa',scope:'world',config:false,type:Object,default:emptyOutcomes(),onChange:()=>{if(canvas?.ready)refresh();}});
  game.settings.register(ID,'patternInterpretations',{name:'Oceny hipotez fabularnych Aresa',scope:'world',config:false,type:Object,default:emptyInterpretations(),onChange:()=>{if(canvas?.ready)refresh();}});
  game.settings.register(ID,'autoProposals',{name:'Propozycje obserwacji RPG',scope:'client',config:false,type:Boolean,default:false,onChange:()=>{visibilityBaseline=null;}});
  game.settings.register(ID,'patternJournal',{name:'Wzorce obserwacji Aresa',scope:'world',config:false,type:Object,default:emptyPatterns(),onChange:()=>{if(canvas?.ready)refresh();}});
  game.settings.register(ID,'relationJournal',{name:'Obserwacje relacji Aresa',scope:'world',config:false,type:Object,default:emptyRelations(),onChange:()=>{if(canvas?.ready)refresh();}});
  for(const key of ['characterRelationJournal','testCharacterRelationJournal']){
    game.settings.register(ID,key,{name:'Pamięć fabularna postaci RPG'+(key.startsWith('test')?' (test)':''),scope:'world',config:false,type:Object,default:emptyCharacterRelations(),onChange:()=>{if(canvas?.ready)refresh();}});
  }
  game.settings.register(ID,'protectedRooms',{name:'Chronione pomieszczenia RPG',scope:'world',config:false,type:Object,default:{},onChange:()=>{if(canvas?.ready)refresh();}});
  game.settings.register(ID,'sceneObjectives',{name:'Cele scen RPG',scope:'world',config:false,type:Object,default:{},onChange:()=>{if(canvas?.ready)refresh();}});
  game.settings.register(ID,'initialKnowledge',{name:'Wiedza początkowa RPG',scope:'world',config:false,type:String,default:'',onChange:()=>{if(canvas?.ready)refresh();}});
  game.settings.register(ID,'developmentJournal',{name:'Dziennik doświadczeń Aresa',scope:'world',config:false,type:Object,default:{entries:[]},onChange:()=>{if(canvas?.ready)refresh();}});
  game.settings.register(ID,'developmentStats',{name:'Dziedziny rozwoju Aresa',scope:'world',config:false,type:Object,default:defaultDomains(),onChange:()=>{draft=null;lastPlan=null;visionCache=null;if(canvas?.ready)refresh();}});
  game.settings.register(ID,'alertNetworks',{name:'Poziomy wspólnej sieci scen',scope:'world',config:false,type:Object,default:{},onChange:()=>{draft=null;lastPlan=null;if(canvas?.ready)refresh();}});
  game.settings.register(ID,'doorPolicy',{name:'Zasada ruchu przez drzwi',scope:'world',config:false,type:String,default:'pass',choices:{pass:'Przejście bez otwierania',open:'Otwieranie podczas poszukiwań'}});
  game.settings.register(ID,'playbackPace',{name:'Tempo animacji NPC',scope:'world',config:false,type:Number,default:defaultPlaybackPace});
  game.settings.register(ID,'panelView',{name:'Widok panelu MG',scope:'client',config:false,type:String,default:'session',choices:{session:'Sesja',debug:'Debug',development:'Rozwój',analysis:'Analiza'}});
  game.settings.register(ID,'alarmTrigger',{name:'Wyzwalacz alarmu Aresa',scope:'world',config:false,type:String,default:'aggression',choices:{aggression:'Zgłoszona agresja',contact:'Utrzymany kontakt'}});
  game.settings.register(ID,'alarmResponse',{name:'Reakcja Aresa na alarm',scope:'world',config:false,type:String,default:'hold',choices:{hold:'Czekaj na MG',rush:'Wręcz',cover:'Wręcz + osłony',retreat:'Wycofanie',charge:'Szarża'}});
  game.settings.register(ID,'pointTolerance',{name:'Tolerancja punktów (pola)',scope:'world',config:false,type:Number,default:1});
  game.settings.register(ID,'patrolAutoAssign',{name:'Automatyczny przydział patroli',scope:'world',config:false,type:Boolean,default:true});
  game.settings.register(ID,'patrolStrategy',{name:'Strategia patroli',scope:'world',config:false,type:String,default:'ordered',choices:{ordered:'Po kolei',adaptive:'Priorytety'}});
  game.settings.register(ID,'memoryEnabled',{onChange:()=>{visibilityBaseline=null;},name:'Zbieranie obserwacji Aresa',scope:'world',config:false,type:Boolean,default:false});
  game.settings.register(ID,'memoryTTL',{name:'Trwałość pamięci w krokach obserwacji',scope:'world',config:false,type:Number,default:3});
  game.settings.register(ID,'expectedTargets',{name:'Oczekiwana liczba celów',scope:'world',config:false,type:Number,default:0});
  game.settings.register(ID,'riskRadius',{name:'Promień przypuszczalnej obecności',scope:'world',config:false,type:Number,default:12});
  game.settings.register(ID,'threatRatings',{name:'Oceny zagrożenia postaci',scope:'world',config:false,type:Object,default:{}});
  game.settings.register(ID,'sharedVision',{onChange:()=>{visibilityBaseline=null;},name:'Wspólny wzrok hordy',scope:'world',config:false,type:Boolean,default:true});
  game.settings.register(ID,'mode',{
    name:'Profil działania grupy', scope:'world', config:false, type:String, default:'rush',
    choices:{ rush:'Wręcz', cover:'Wręcz + osłony', retreat:'Wycofanie (bieg)', charge:'Szarża (reguła kampanii)',search:'Poszukiwanie ostatniej pozycji',patrol:'Patrol po trasie',auto:'Ares — automatyczna reakcja' }
  });
});
Hooks.once('ready', () => {
  if (game.user.isGM) game.modules.get(ID).api = { open, openPatrolEditor, openSceneObjectiveEditor, setSceneObjective, openProtectedRoomsEditor, setProtectedRooms, openNativeRollQueue, nativeQueueRoster, setRegionPatrolEnabled, setRegionLookEnabled, setRoleplayPause, setNpcTask, npcTasksSnapshot, openNpcTaskEditor, setPlaybackPace, openRegionEditor, previewMapRegions, createMapRegions, autoAssignPatrols, includePatrol, reportAggression, reportNoise, clearNoise, reviewGameSignal, forceActiveGameSignal, setAlertOverride, setDevelopmentStat, setInitialKnowledge, addExperience, recordRelation, recordCharacterRelation, characterRelationAssessment, recordPattern, resolveHypothesis, setAutoProposals, resolveObservationProposal, relationAssessment, resolveRelation, recordOutcome, skipOutcome, finishTask, setOutcomeTestMode, resolveOutcomeLesson, decisionReport, exportMemoryBackup, sceneReadiness, sceneLinks, aresKnowledge, setAlertGroup, resetSceneAlert, resetAlertNetwork, broadcastAlertNetwork, mark, plan, apply, undo, initiative, autoTargets, visionState, doorJournalSnapshot, markZone, setThreat, observe, stepObservation, stepAres, configureCamera, resetMemory, clearLastPositions, markPatrolPoints, createPatrolPointAt, setPatrolWeight, setProfile, setPanelView, assignPatrol, clearPatrol };
});
Hooks.on('getSceneControlButtons', controls => {
  if (!game.user.isGM) return;
  const token = controls.find(c => c.name === 'token');
  if (token) token.tools.push({name:'cpr-horde-panel',title:'Horde Controller',icon:'fas fa-users',button:true,onClick:open});
  const tiles=controls.find(c=>c.name==='tiles'||c.name==='tile'||c.layer==='tiles');
  if(tiles)tiles.tools.push({name:'cpr-patrol-editor',title:'Patrole Aresa',icon:'fas fa-route',button:true,onClick:openPatrolEditor});
  const regions=controls.find(c=>['region','regions'].includes(c.name)||c.layer==='regions');
  if(regions)regions.tools.push({name:'cpr-region-editor',title:'Automatyczne Regiony RPG',icon:'fas fa-draw-polygon',button:true,onClick:openRegionEditor});
});
Hooks.on('canvasReady', () => { if(objectiveEditor?.rendered)objectiveEditor.close();if(protectedRoomsEditor?.rendered)protectedRoomsEditor.close();if(rollQueueEditor?.rendered)rollQueueEditor.close();if(npcTaskEditor?.rendered)npcTaskEditor.close();visibilityBaseline=null; cancelPatrolPlacement();draft=null; last=null; lastPlan=null; priorityId=null; targetMode='auto'; visionCache=null; refresh();queueObservation(); });
Hooks.on('updateToken', () => { if (!busy) { draft=null; refresh();queueObservation(); } });
Hooks.on('createToken', () => { draft=null; refresh();queueObservation(); });
Hooks.on('deleteToken', () => { draft=null; refresh();queueObservation(); });
Hooks.on('targetToken', () => { draft=null; refresh();queueObservation(); });

for (const event of ['createWall','updateWall','deleteWall','updateActor','createAmbientLight','updateAmbientLight','deleteAmbientLight','updateScene','createTile','updateTile','deleteTile','createRegion','updateRegion','deleteRegion']) Hooks.on(event, () => { if(!busy) {draft=null;visionCache=null;refresh();queueObservation();} });

// Gdy Foundry przeliczy oświetlenie, odśwież wynik bez ingerencji w źródła widzenia.
for(const event of ['createRegionBehavior','updateRegionBehavior','deleteRegionBehavior'])Hooks.on(event,()=>{if(!busy&&canvas?.ready)refresh();});
Hooks.on('lightingRefresh', () => { if (!busy) {visionCache=null;refresh();queueObservation();} });
