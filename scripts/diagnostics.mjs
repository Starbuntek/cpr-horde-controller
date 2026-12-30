/* Raport przeznaczony dla MG fikcyjnego RPG. Nie zawiera danych kont,
 * nazw postaci, współrzędnych na mapie ani treści kart postaci. */
export function decisionReport({version,profile,behavior,stats,alert,vision,memory,routes,members,plan,planState,doorPolicy,patrolStrategy,pointTolerance}){
  const ordered=[...members].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const aliases=new Map(ordered.map((t,i)=>[t.id,'NPC '+String(i+1).padStart(2,'0')]));
  const tasks=new Map((plan??[]).map(p=>[p.id,p]));
  return {
    format:1,version:version??'unknown',profile,decision:{mode:behavior?.mode??null,message:behavior?.message??''},
    development:{...stats},alert:{...alert},vision:{...vision},
    memory:{enabled:memory.enabled,tick:memory.tick,status:memory.status,hostile:memory.hostile,remembered:memory.remembered,lost:memory.lost,
      noise:memory.noise?{remaining:memory.noise.remaining,responder:aliases.get(memory.noise.responder)??null}:null},
    configuration:{doorPolicy,patrolStrategy,pointTolerance},
    routes:routes.map(r=>({name:r.name,points:r.points,searchOnly:r.searchOnly})),
    planState,
    members:ordered.map(t=>{
      const p=tasks.get(t.id);
      const note=p?p.arrived?'W punkcie':p.path.length?'Zaplanowano ruch':p.blocked?'Brak ruchu: '+p.blocked:'Brak zaplanowanego ruchu':t.move===0?'MOVE 0':!t.route?'Brak przypisanej trasy, brak zadania w planie':'Brak zadania w planie';
      return {npc:aliases.get(t.id),move:t.move,route:t.route??null,routeOrder:t.routeOrder??null,
        task:p?{mode:p.mode,noise:!!p.noise,investigate:!!p.investigate,arrived:!!p.arrived,steps:p.path.length,budget:p.budget}:null,note};
    })
  };
}
