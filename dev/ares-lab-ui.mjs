// Adapter UI: żadnych połączeń z Foundry, siecią, bazą danych czy plikami.
let labState=createLab(),editMode='contact',showRegions=true;
const regionColors=['#87d9ff','#dda0f4','#c5dc86','#ffc47f','#78e2bd','#f39b98','#a9b5fa','#eacb73'];
const regionColor=id=>regionColors[(id-1)%regionColors.length];
const by=(id)=>document.getElementById(id);
const boardRoot=by('board');
const hintText={observer:'Kliknij pustą kratkę, aby przesunąć Aresa.',contact:'Kliknij pustą kratkę, aby przesunąć pionek B.',wall:'Kliknij kratkę, aby dodać lub usunąć ścianę.',door:'Klikaj drzwi: zamknięte → otwarte → brak. Możesz zamienić ścianę na drzwi.'};
const statusText=['Brak danych','Spokój','Podejrzenie','Poszukiwanie','Alarm'];
function renderLab(){
  const info=labView(labState),seenSquares=new Set(info.visibleCells),saved=info.view.lost[0];
  const partition=boardRegions(labState.walls,labState.doors),anchors=new Set(partition.regions.map(r=>cellKey(r.anchor)));
  const cells=document.createDocumentFragment();
  for(let y=0;y<BOARD_H;y++)for(let x=0;x<BOARD_W;x++){
    const c={x,y},b=document.createElement('button');
    b.type='button';b.className='cell';b.dataset.x=x;b.dataset.y=y;
    const here=cellKey(c);
    if(seenSquares.has(here))b.classList.add('lit');
    let desc='Pole';
    if(labState.walls.some(t=>eqCell(t,c))){b.classList.add('wall');desc='Ściana';}
    const door=labState.doors.find(d=>eqCell(d,c));
    if(door){b.classList.add('door');if(door.open)b.classList.add('open');b.textContent=door.open?'O':'D';desc=door.open?'Drzwi otwarte':'Drzwi zamknięte';}
    const region=partition.assigned.get(here);
    if(region&&showRegions){
      b.classList.add('region');b.style.setProperty('--region',regionColor(region));
      if(anchors.has(here)){const label=document.createElement('span');label.className='region-label';label.textContent='R'+region;b.append(label);}
    }
    if(eqCell(labState.observer,c)){b.classList.add('obs');b.textContent='A';desc='Ares';}
    if(eqCell(labState.contact,c)){b.classList.add('contact');b.textContent='B';desc='Pionek B';}
    if(saved&&saved.x===x&&saved.y===y)b.classList.add('memory');
    b.setAttribute('aria-label',desc+' '+(x+1)+','+(y+1)+(seenSquares.has(here)?', widoczne':', niewidoczne')+(region?', region '+region:''));
    cells.appendChild(b);
  }
  const active=document.activeElement,focusCell=active?.dataset?.x!==undefined?[active.dataset.x,active.dataset.y]:null;
  boardRoot.replaceChildren(cells);
  by('region-summary').replaceChildren();
  if(showRegions){
    const total=document.createElement('span');total.className='quiet';total.textContent='Wykryte regiony: '+partition.regions.length;by('region-summary').append(total);
    for(const r of partition.regions){
      const chip=document.createElement('span');chip.className='region-chip';chip.style.setProperty('--region',regionColor(r.id));chip.textContent='R'+r.id+' · '+r.tiles.length+' pól';by('region-summary').append(chip);
    }
  }
  if(focusCell)boardRoot.querySelector('[data-x="'+focusCell[0]+'"][data-y="'+focusCell[1]+'"]')?.focus();
  by('seen').textContent=info.seen?'Widoczny':'Niewidoczny';
  by('seen').className=info.seen?'good':'warn';
  by('tick').textContent=info.view.tick;by('alert').textContent=statusText[info.level];
  by('memory').textContent=saved?'Ostatni kontakt: kratka '+(saved.x+1)+', '+(saved.y+1)+' · wiek '+saved.age+'/3.':info.seen?'Pionek B jest aktualnie widoczny.':'Brak zapamiętanego kontaktu.';
  const q=pendingProposals(labState.journal);by('count').textContent='('+q.length+'/50)';
  by('queue').replaceChildren();by('history').replaceChildren();
  if(!q.length){const p=document.createElement('p');p.className='quiet';p.textContent='Brak propozycji. Przesuń B za ścianę lub na widoczne pole.';by('queue').append(p);}
  for(const item of q){
    const row=document.createElement('div');row.className='entry';
    const p=document.createElement('p');p.textContent='#'+item.id+' · '+patternKinds[item.kind]+' · '+item.subject;row.append(p);
    for(const [decision,label] of [['accepted','Potwierdź'],['rejected','Odrzuć']]){
      const btn=document.createElement('button');btn.type='button';btn.textContent=label;
      btn.addEventListener('click',()=>{labState=reviewLab(labState,item.id,decision);renderLab();});row.append(btn,document.createTextNode(' '));
    }
    by('queue').append(row);
  }
  const history=labState.journal.entries;
  if(!history.length){const p=document.createElement('p');p.className='quiet';p.textContent='Brak potwierdzonych obserwacji.';by('history').append(p);}
  for(const item of history.slice(-6).reverse()){
    const row=document.createElement('div');row.className='entry';row.textContent=patternKinds[item.kind]+' · '+item.subject;by('history').append(row);
  }
  if(labState.journal.proposalOverflow){const p=document.createElement('p');p.className='quiet';p.textContent='Kolejka była pełna. Pominięto '+labState.journal.proposalOverflow+' propozycji.';by('queue').append(p);}
}
by('modes').addEventListener('click',event=>{
  const b=event.target.closest('button[data-mode]');if(!b)return;
  editMode=b.dataset.mode;by('hint').textContent=hintText[editMode];
  for(const item of by('modes').querySelectorAll('button'))item.setAttribute('aria-pressed',String(item===b));
});
boardRoot.addEventListener('click',event=>{const b=event.target.closest('button[data-x]');if(!b)return;labState=editLab(labState,editMode,{x:Number(b.dataset.x),y:Number(b.dataset.y)});renderLab();});
by('regions-toggle').addEventListener('click',()=>{showRegions=!showRegions;by('regions-toggle').setAttribute('aria-pressed',String(showRegions));by('regions-toggle').textContent=showRegions?'Regiony: WŁ.':'Regiony: WYŁ.';renderLab();});
by('step').addEventListener('click',()=>{labState=labSample(labState,true);renderLab();});
by('forget').addEventListener('click',()=>{labState=labForget(labState);renderLab();});
by('reset').addEventListener('click',()=>{labState=createLab();renderLab();});
renderLab();
