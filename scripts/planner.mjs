/* Logika planszy RPG; żadnych zależności od Foundry. */
const key = p => `${p.x},${p.y}`;
export const overlaps = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
export const center = r => ({x:r.x+r.w/2,y:r.y+r.h/2});
export const separation = (a,b) => Math.hypot(Math.max(0,a.x-b.x-b.w,b.x-a.x-a.w),Math.max(0,a.y-b.y-b.h,b.y-a.y-a.h));

// Czy odcinek na mapie przecina wnętrze prostokąta osłony?
export function intersectsCover(a,b,r) {
  const inset = Math.min(1,r.w/10,r.h/10);
  const minX=r.x+inset, maxX=r.x+r.w-inset, minY=r.y+inset, maxY=r.y+r.h-inset;
  const dx=b.x-a.x,dy=b.y-a.y;
  let t0=0,t1=1;
  for (const [p,q] of [[-dx,a.x-minX],[dx,maxX-a.x],[-dy,a.y-minY],[dy,maxY-a.y]]) {
    if(p===0){if(q<0)return false;continue;}
    const t=q/p;
    if(p<0)t0=Math.max(t0,t); else t1=Math.min(t1,t);
    if(t0>t1)return false;
  }
  return t1>0 && t0<1 && t1-t0>1e-8;
}
export function shortestPaths(start,step,budget,isPassable){
  const root={x:start.x,y:start.y,path:[]};
  const queue=[root], seen=new Set([key(root)]);
  for(let i=0;i<queue.length;i++){
    const cur=queue[i];
    if(cur.path.length>=budget)continue;
    for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1]]){
      const p={x:cur.x+dx*step,y:cur.y+dy*step};
      if(seen.has(key(p))||!isPassable(cur,p))continue;
      seen.add(key(p)); queue.push({...p,path:[...cur.path,p]});
    }
  }
  return queue;
}
const closestDistance = (rect,targets) => Math.min(...targets.map(t=>separation(rect,t)));
// Osiem sektorów na siatce. Rozstawienie dotyczy planowanych pól, nie faktycznych ataków.
export function sectorOf(rect,target) {
  const a=center(rect),b=center(target);
  return (Math.round(Math.atan2(a.y-b.y,a.x-b.x)/(Math.PI/4))+8)%8;
}
function formationPenalty(rect,target,previous,step){
  const sector=sectorOf(rect,target);
  let penalty=0;
  for(const p of previous){
    const a=center(rect),b=center(p.rect);
    // Lekka preferencja wolnych pól; mocniejsza dla kolejki w tym samym sektorze celu.
    if(Math.hypot(a.x-b.x,a.y-b.y)<=step*1.01)penalty+=0.18;
    if(p.targetId!==target.id)continue;
    const difference=Math.abs(sector-sectorOf(p.rect,target));
    const gap=Math.min(difference,8-difference);
    penalty+=gap===0?2.65:gap===1?0.65:0;
  }
  return penalty;
}
function bestForTarget(token,candidates,target,covers,step,mode,canReach,previous,accept=()=>true){
  let best=null;
  for(const choice of candidates){
    const rect={...token,x:choice.x,y:choice.y};
    const dist=separation(rect,target);
    const sharesEdge = Math.min(rect.x+rect.w,target.x+target.w)-Math.max(rect.x,target.x)>0 ||
      Math.min(rect.y+rect.h,target.y+target.h)-Math.max(rect.y,target.y)>0;
    const adjacent=dist<step*0.1 && sharesEdge && canReach(token,rect,target);
    if(!accept({rect,dist,adjacent,choice}))continue;
    // Osłona umieszczona pod tokenem nie chroni go. Można jednak po niej przejść.
    const cover=covers.find(c=>!overlaps(rect,c)&&separation(rect,c)<=step*0.75&&intersectsCover(center(target),center(rect),c));
    let score=dist/step + choice.path.length*0.035;
    if(adjacent)score-=6;
    else if(dist<step*0.1)score+=2;
    if(mode==='cover'&&cover)score-=1.4;
    if(covers.some(c=>overlaps(rect,c)))score+=0.25;
    score+=formationPenalty(rect,target,previous,step);
    if(best===null||score<best.score)best={score,choice,target,adjacent,cover,distance:dist};
  }
  if(!best)return null;
  return {...best,progress:separation(token,target)-best.distance};
}

// Wycofanie w grze: preferuj pole ukryte przed wszystkimi znanymi celami.
// Jeśli nie ma takiego pola, maksymalizuj dystans do najbliższego celu.
function bestRetreat(token,candidates,targets,step,canHide){
  const nearest=[...targets].sort((a,b)=>separation(token,a)-separation(token,b)||String(a.id).localeCompare(String(b.id)))[0];
  let best=null;
  for(const choice of candidates){
    const rect={...token,x:choice.x,y:choice.y};
    const hidden=targets.filter(t=>canHide(token,rect,t)).length;
    const distances=targets.map(t=>separation(rect,t)/step);
    const distance=Math.min(...distances);
    const fullHide=hidden===targets.length;
    const score=[Number(fullHide),distance,hidden,distances.reduce((a,b)=>a+b,0),-choice.path.length];
    if(!best||score.some((v,i)=>v>best.score[i]+1e-8&&score.slice(0,i).every((n,j)=>Math.abs(n-best.score[j])<=1e-8))){
      best={score,choice,target:nearest,adjacent:false,cover:null,hidden,fullHide};
    }
  }
  return best;
}

// Szukaj oznaczonego celu także za limitem bieżącej tury, ale wykonaj tylko jej MOVE.
function plannedZoneRetreat(token,candidates,targets,zones,budget,canHide){
  let best=null;
  for(const choice of candidates){
    const rect={...token,x:choice.x,y:choice.y};
    for(const z of zones){
      if(!z.contains(center(rect),token.elevation))continue;
      const hidden=targets.length>0&&targets.every(t=>canHide(token,rect,t));
      const score=[-(z.risk??0),z.kind==='exit'?1:0,Number(hidden),-choice.path.length,targets.length?closestDistance(rect,targets):0];
      if(!best||score.some((v,i)=>v>best.score[i]+1e-8&&score.slice(0,i).every((n,j)=>Math.abs(n-best.score[j])<=1e-8)))best={score,choice,zone:z};
    }
  }
  if(!best)return null;
  const path=best.choice.path.slice(0,budget),end=path.at(-1)??{x:token.x,y:token.y};
  const rect={...token,...end};
  return {choice:{...end,path},zone:best.zone,arrived:best.zone.contains(center(rect),token.elevation),fullHide:targets.length>0&&targets.every(t=>canHide(token,rect,t))};
}

// Plan tylko proponuje ruch. Osłony są nakładkami na planszę, nie ścianami.
// Kwoty przydziału zapobiegają gromadzeniu wszystkich NPC przy jednej postaci.
export function planHorde({members,targets,obstacles,covers,step,budget,mode,bounds,canStep,canReach,priorityId=null,distribution='balanced',canHide=()=>false,zones=[]}) {
  if(!Number.isFinite(step)||step<=0||!Number.isInteger(budget)||budget<0||budget>24)throw new Error('Nieprawidłowa siatka lub budżet.');
  if (!members.length || (!targets.length && !(mode==='retreat'&&zones.length))) return [];
  const coverIds = new Set(covers.map(c=>c.id));
  const occupied=new Map(obstacles.filter(o=>!coverIds.has(o.id)).map(o=>[o.id,o]));
  const assigned=new Map(targets.map(t=>[t.id,0]));
  const baseCap = Math.max(1,Math.ceil(members.length/targets.length));
  const cap = t => baseCap + (t.id===priorityId ? 1 : 0);
  const plans=[], previous=[];
  const retreat=mode==='retreat', multiplier=retreat||mode==='charge'?2:1;
  // Najbliższe NPC najpierw, rozpatrywanie pozycji innych NPC jest deterministyczne.
  const sorted=[...members].sort((a,b)=>(retreat?-1:1)*(closestDistance(a,targets)-closestDistance(b,targets))||String(a.id).localeCompare(String(b.id)));
  for(const token of sorted){
    const tokenBudget = multiplier*(Number.isInteger(token.budget) ? Math.min(24, Math.max(0, token.budget)) : budget);
    const horizon=retreat&&zones.length&&tokenBudget>0?Math.min(64,tokenBudget*2):tokenBudget;
    const explore=(limit,includeTokens=true)=>shortestPaths(token,step,limit,(from,to)=>{
      const next={...token,...to};
      if(next.x<bounds.x||next.y<bounds.y||next.x+next.w>bounds.x+bounds.w||next.y+next.h>bounds.y+bounds.h)return false;
      if(includeTokens&&[...occupied.values()].some(o=>o.id!==token.id&&overlaps(next,o)))return false;
      return canStep(token,from,to);
    });
    const candidates=explore(horizon);
    if(retreat){
      const destination=plannedZoneRetreat(token,candidates,targets,zones,tokenBudget,canHide);
      const nearest=targets.length?[...targets].sort((a,b)=>separation(token,a)-separation(token,b))[0]:null;
      const best=destination??(nearest?bestRetreat(token,candidates.filter(c=>c.path.length<=tokenBudget),targets,step,canHide):{choice:{x:token.x,y:token.y,path:[]},fullHide:false});
      const end={...token,x:best.choice.x,y:best.choice.y};
      occupied.set(token.id,end);
      plans.push({id:token.id,name:token.name,start:{x:token.x,y:token.y},end:{x:end.x,y:end.y},path:best.choice.path,targetId:best.zone?.id??best.target?.id??null,targetName:best.zone?.name??best.target?.name??'Brak znanego celu',budget:tokenBudget,mode:'retreat',adjacent:false,coverName:null,hidden:best.fullHide,zone:best.zone?.kind??null,zoneRisk:best.zone?.risk??null,zoneRiskStatus:best.zone?.status??null,arrived:best.arrived??false});
      continue;
    }
    let choices=targets.map(target=>bestForTarget(token,candidates,target,covers,step,mode,canReach,previous));
    // Jeżeli lokalny plan prowadzi pod szybę / ścianę, spróbuj dojścia
    // do faktycznie sąsiedniego pola w kolejnych turach. Nie wydłużaj MOVE.
    const detours=choices.filter(p=>!p.adjacent&&(!p.choice.path.length||!canReach(token,{...token,...p.choice},p.target)));
    if(tokenBudget>0&&detours.length){
      const limit=64;
      const lookahead=explore(limit);
      let staticPaths=null;
      const reachable=new Map(lookahead.map(q=>[key(q),q]));
      choices=choices.map(p=>{
        if(!detours.includes(p))return p;
        // Dłuższą drogę oceniaj po liczbie faktycznych pól, zamiast
        // po odległości w linii prostej przez ściany.
        const contact=(paths)=>{
          let result=null;
          for(const q of paths){
            if(result&&q.path.length>result.choice.path.length)break;
            const candidate=bestForTarget(token,[q],p.target,covers,step,mode,canReach,previous,
              v=>v.adjacent&&!overlaps(v.rect,p.target));
            if(candidate&&(!result||candidate.score<result.score))result=candidate;
          }
          return result;
        };
        const direct=contact(lookahead);
        const alreadyNear=separation(token,p.target)<=step*1.1&&canReach(token,token,p.target);
        // Geometria ścian wyznacza dalszą trasę nawet wtedy, gdy chwilowo
        // zajęto pola kontaktu. Nigdy nie wykonuj ruchu przez inne tokeny.
        staticPaths??=explore(limit,false);
        const route=contact(staticPaths);
        const prefix=route?[...route.choice.path].reverse().map(q=>reachable.get(key(q))).find(q=>q?.path.length):null;
        const viaQueue=prefix&&!alreadyNear?{...bestForTarget(token,[prefix],p.target,covers,step,mode,canReach,previous),
          score:route.choice.path.length+2,detour:true,queued:true}:null;
        if(direct&&(!viaQueue||direct.choice.path.length<=route.choice.path.length+2))
          return {...direct,score:direct.choice.path.length-6,detour:true};
        if(viaQueue)return viaQueue;
        if(direct)return {...direct,score:direct.choice.path.length-6,detour:true};
        // Brak sąsiedniego pola: osiągalne wolne pole w pobliżu.
        const near=alreadyNear?null:bestForTarget(token,lookahead,p.target,covers,step,mode,canReach,previous,
          q=>q.choice.path.length>0&&q.dist<=step*1.1&&canReach(token,q.rect,p.target));
        return near?{...near,score:near.choice.path.length+3,detour:true}:p;
      });
    }
    // Unikaj przydziału do celu, do którego NPC w ogóle nie może się zbliżyć.
    const improving=choices.filter(p=>p.adjacent||p.detour||p.progress>1e-6);
    if(improving.length)choices=improving;
    if(distribution==='balanced'){
      const hasCapacity=choices.filter(p=>assigned.get(p.target.id)<cap(p.target));
      if(hasCapacity.length)choices=hasCapacity;
    }
    const rank = p => p.score + (distribution==='balanced'?assigned.get(p.target.id)*2:0) - (p.target.id===priorityId?4:0) - (priorityId?0:((p.target.threat??10)-10)*0.12);
    choices.sort((a,b)=>rank(a)-rank(b)||String(a.target.id).localeCompare(String(b.target.id)));
    const best=choices[0];
    const path=best.choice.path.slice(0,tokenBudget),position=path.at(-1)??{x:token.x,y:token.y};
    const end={...token,...position};
    const actual=bestForTarget(token,[{...position,path}],best.target,covers,step,mode,canReach,previous);
    occupied.set(token.id,end);
    previous.push({rect:end,targetId:best.target.id});
    assigned.set(best.target.id,assigned.get(best.target.id)+1);
    plans.push({id:token.id,name:token.name,start:{x:token.x,y:token.y},end:{x:end.x,y:end.y},path,targetId:best.target.id,targetName:best.target.name,budget:tokenBudget,mode,adjacent:actual.adjacent,coverName:actual.cover?.name??null,queued:best.queued??false,blocked:!path.length&&!actual.adjacent&&tokenBudget>0?(candidates.length===1?'Brak wolnego pola':'Brak dojścia') : null});
  }
  return plans;
}

/* Ruch do wirtualnego punktu pamięci, nigdy do aktualnej pozycji ukrytego tokenu. */
export function planSearch({members,goals,obstacles,step,budget,bounds,canStep,canContact=canStep,investigate=false}){
  if(!goals.length||!members.length)return [];
  const occupied=new Map(obstacles.map(o=>[o.id,o])),assigned=new Map(goals.map(g=>[g.id,0])),plans=[];
  const sorted=[...members].sort((a,b)=>closestDistance(a,goals)-closestDistance(b,goals)||String(a.id).localeCompare(String(b.id)));
  for(const token of sorted){
    const cap=Number.isInteger(token.budget)?Math.min(24,Math.max(0,token.budget)):budget;
    const explore=limit=>shortestPaths(token,step,limit,(from,to)=>{
      const p={...token,...to};
      if(p.x<bounds.x||p.y<bounds.y||p.x+p.w>bounds.x+bounds.w||p.y+p.h>bounds.y+bounds.h)return false;
      if([...occupied.values()].some(o=>o.id!==token.id&&overlaps(p,o)))return false;
      return canStep(token,from,to);
    });
    const goalPosition=g=>({x:g.x+(g.w-token.w)/2,y:g.y+(g.h-token.h)/2});
    const evaluate=(choice,goal)=>{
      const a=center({...token,...choice}),b=center(goal),dist=Math.hypot(a.x-b.x,a.y-b.y)/step;
      const reached=investigate?dist<=1.05&&canContact(token,choice,goalPosition(goal)):dist<0.25;
      const score=(reached?-3:dist)+assigned.get(goal.id)*1.5+choice.path.length*0.035;
      return {choice,goal,score,dist,reached};
    };
    const choose=(candidates,onlyReached=false)=>{
      let best=null;
      for(const choice of candidates)for(const goal of goals){
        const p=evaluate(choice,goal);
        if(onlyReached&&!p.reached)continue;
        if(!best||p.score<best.score)best=p;
      }
      return best;
    };
    let best=choose(explore(cap));
    if(cap&&!best.reached&&(!best.choice.path.length||!canContact(token,best.choice,goalPosition(best.goal)))){
      const late=choose(explore(Math.min(48,Math.max(cap,12,cap*4))),true);
      if(late)best=late;
    }
    const path=best.choice.path.slice(0,cap),end=path.at(-1)??{x:token.x,y:token.y};
    const actual=evaluate({...end,path},best.goal);
    occupied.set(token.id,{...token,...end});assigned.set(best.goal.id,assigned.get(best.goal.id)+1);
    plans.push({id:token.id,name:token.name,start:{x:token.x,y:token.y},end,path,budget:cap,targetId:`memory:${best.goal.id}`,targetName:`${investigate?'Sprawdź':'Ostatnio'}: ${best.goal.name}`,goalId:best.goal.id,mode:'search',investigate,adjacent:false,arrived:actual.reached,coverName:null});
  }
  return plans;
}

// Wybór równoczesnych kroków na kwadratowej planszy RPG.
// Żadne dwa tokeny nie mogą wejść na to samo pole w jednej aktualizacji;
// przejście za innym tokenem czeka na zwolnienie pola w poprzednim kroku.
export function selectStepBatch({plans,indices,positions,canStep=()=>true}){
  const byId=new Map(positions.map(t=>[t.id,t])),batch=[],reserved=[];
  const overlapsOther=(r,list)=>list.some(o=>o.id!==r.id&&overlaps(r,o));
  for(let i=0;i<plans.length;i++){
    const p=plans[i],index=indices.get(p.id)??0,t=byId.get(p.id),to=p.path[index];
    if(!t||!to)continue;
    const dest={...t,...to};
    if(overlapsOther(dest,positions)||overlapsOther(dest,reserved))continue;
    // Wcześniejszy plan ma pierwszeństwo do swoich pozostałych pól.
    // Dzięki temu równoległy krok nie zakleszczy kolejki w przejściu.
    const conflict=plans.slice(0,i).some(other=>{
      const o=byId.get(other.id);
      return o&&other.path.slice(indices.get(other.id)??0).some(q=>overlaps(dest,{...o,...q}));
    });
    if(conflict||!canStep(t,t,to))continue;
    reserved.push(dest);batch.push({id:p.id,to,index});
  }
  return batch;
}

// Weryfikacja punktu fikcyjnego zdarzenia. Wybiera tylko jednego dostępnego
// NPC według dostępnego MOVE, a przy remisie według długości ścieżki.
export function planNoise({members,noise,obstacles,step,budget,bounds,canStep,canContact=canStep,prioritizeMove=true}){
  if(!noise)return [];
  let best=null;
  for(const token of members.filter(t=>(t.budget??budget)>0)){
    const cap=token.budget??budget;
    const paths=shortestPaths(token,step,64,(from,to)=>{
      const r={...token,...to};
      return r.x>=bounds.x&&r.y>=bounds.y&&r.x+r.w<=bounds.x+bounds.w&&r.y+r.h<=bounds.y+bounds.h
        &&!obstacles.some(o=>o.id!==token.id&&overlaps(r,o))&&canStep(token,from,to);
    });
    const radius=step*1.05,goalPos={x:noise.x+(noise.w-token.w)/2,y:noise.y+(noise.h-token.h)/2},g=center(noise);
    for(const choice of paths){
      const c=center({...token,...choice}),dist=Math.hypot(c.x-g.x,c.y-g.y);
      if(dist>radius||dist>step*.1&&!canContact(token,choice,goalPos))continue;
      const score=choice.path.length+(dist>step*.1?3:0),assigned=Number(token.id===noise.responder);
      if(!best||assigned>best.assigned||(assigned===best.assigned&&(prioritizeMove?(cap>best.cap||(cap===best.cap&&score<best.score)):(score<best.score||(score===best.score&&cap>best.cap)))))
        best={token,choice,cap,score,assigned,goalPos,g};
    }
  }
  if(!best)return [];
  const {token,choice,cap,goalPos,g}=best,path=choice.path.slice(0,cap),end=path.at(-1)??{x:token.x,y:token.y};
  const point=center({...token,...end}),dist=Math.hypot(point.x-g.x,point.y-g.y);
  const arrived=dist<=step*.1||(dist<=step*1.05&&canContact(token,end,goalPos));
  return [{id:token.id,name:token.name,start:{x:token.x,y:token.y},end,path,budget:cap,
    mode:'search',noise:true,targetId:'noise',targetName:'Punkt dywersji',arrived,adjacent:false,coverName:null}];
}
