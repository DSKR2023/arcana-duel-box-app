// ===== メルティング・スライド (slide) : UI (real-time view for js/rt.js) =====
// draw() renders from the engine state only. Clicks are queued (kit.inputQueue) and handed to the engine by sample(seat) once per tick.
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const NC=16;
const SKIN='slide';
const goalLabel=R=>R.goal==='all'?'全15枚を並べる':'金色の枠の3×3エリアを完成';
const summary=r=>`${r.goal==='all'?'全15枚':'3×3エリア'}・氷${r.ice}/歯車${r.gear}・ボム${r.bomb?'あり':'なし'}・スキル${r.skills?'ON':'OFF'}`;
const hud=(s,seat)=>{const b=s.b[seat];return{mana:null,lines:[`一致 ${ADB.mods.slide.placed(s,b)}/${s.gids.length}`,`${b.mv}手${s.rules.skills?(b.sk?' / スキル○':' / スキル済'):''}`]};};

// ---- one board (DOM is created once, update(s) only touches classes / transforms) ----
function makeBoard(s,seat,o){
  const R=s.rules,zone=new Set(R.goal==='all'?[]:[0,1,2,4,5,6,8,9,10]);
  const root=h('div',{class:'sboard'+(o.me?' me':' opp')+(o.big?' big':'')});
  const nameEl=h('span',{class:'sname'},o.name||('P'+(seat+1)));
  const badge=o.badge?h('span',{class:'sbadge'},o.badge):null;
  const pgFill=h('i'),pgTxt=h('span',{class:'spg-t'});
  const head=h('div',{class:'shead s'+seat},nameEl,badge,h('span',{class:'sgrow'}),pgTxt,h('div',{class:'spg'},pgFill));
  const sub=h('div',{class:'ssub'});
  const inner=h('div',{class:'sinner'});const grid=h('div',{class:'sgrid'},inner);
  const cells=[];
  for(let i=0;i<NC;i++){const f=h('div',{class:'cf'});const c=h('div',{class:'scell'+(zone.has(i)?' zone':'')+(i===s.bomb?' bomb':''),style:{left:(i&3)*25+'%',top:(i>>2)*25+'%'}},f);
    if(i===s.bomb)f.append(h('span',{class:'bi'},'💣'));if(o.me)c.addEventListener('pointerdown',e=>{if(e.button>0)return;e.preventDefault();o.tap(seat,i);});cells.push(c);inner.append(c);}
  const tiles=[null];
  for(let id=1;id<=15;id++){
    const isGoal=s.gids.includes(id);
    const t=h('div',{class:'tile'+(isGoal?'':' free')+(s.ice.includes(id)?' ice':'')+(s.gear.includes(id)?' gear':''),'data-id':id,style:{'--hue':String((id*47)%360)}});
    const f=h('div',{class:'tf'},h('b',{class:'tn'},String(id)));
    if(s.ice.includes(id))f.append(h('span',{class:'tm'},'❄'),h('span',{class:'tc'}));
    if(s.gear.includes(id))f.append(h('span',{class:'tg'},'⚙'));
    t.append(f);if(o.me){t.addEventListener('pointerdown',e=>{if(e.button>0)return;e.preventDefault();o.tap(seat,+t.dataset.cell);});}
    t.dataset.cell='-1';tiles.push(t);inner.append(t);}
  root.append(head,grid,sub);
  const cellOf=new Array(16).fill(-1);
  const api={el:root,grid,cells,tiles,
    update(s,ui){
      const b=s.b[seat];cellOf.fill(-1);
      cells.forEach((c,i)=>c.classList.toggle('dest',!!(ui.dest&&ui.dest.includes(i))));
      for(let i=0;i<NC;i++)if(b.c[i]>0)cellOf[b.c[i]]=i;
      const risky=new Set();
      if(o.me&&s.bomb>=0&&!s.res){for(const x of[s.bomb-4,s.bomb+4,s.bomb-1,s.bomb+1]){if(x<0||x>15||Math.abs((x&3)-(s.bomb&3))+Math.abs((x>>2)-(s.bomb>>2))!==1)continue;if(b.c[x]>0&&b.c[s.bomb]===0)risky.add(b.c[x]);}}
      for(let id=1;id<=15;id++){const t=tiles[id],c=cellOf[id],gone=b.gone.includes(id);
        const cl=['tile'];if(!s.gids.includes(id))cl.push('free');if(s.ice.includes(id))cl.push('ice');if(s.gear.includes(id))cl.push('gear');
        if(gone)cl.push('gone');
        else if(c===s.bomb)cl.push('onbomb');
        if(!gone){if(c===id-1&&s.gids.includes(id))cl.push('home');
          if(b.lk.includes(id))cl.push('locked');
          if(risky.has(id))cl.push('risky');
          if(ui.cand&&ui.cand(id,c))cl.push('cand');
          if(ui.sel&&ui.sel.includes(c))cl.push('sel');}
        const k=cl.join(' ');if(t.className!==k)t.className=k;
        if(c>=0){t.style.transform=`translate(${(c&3)*100}%,${(c>>2)*100}%)`;if(t.dataset.cell!==String(c))t.dataset.cell=String(c);}
        if(s.ice.includes(id)){const left=b.ice[id];const ce=t.querySelector('.tc');const txt=gone?'':left===0?'⌂':'●'.repeat(Math.max(0,left||0));if(ce&&ce.textContent!==txt)ce.textContent=txt;}}
      const pl=ADB.mods.slide.placed(s,b);pgFill.style.width=(100*pl/s.gids.length)+'%';pgTxt.textContent=`${pl}/${s.gids.length}`;
      const gl=s.gear.some(g=>!b.lk.includes(g)&&!b.gone.includes(g));
      sub.textContent=`${b.mv}手`+(gl?` ・ 歯車が動くまで あと${4-(b.gm%4)}手`:'')+(b.gone.length?` ・ ❄溶けたタイル ${b.gone.slice().sort((x,y)=>x-y).join('・')}(穴が増え、置いた扱いになります)`:'')+(b.done?' ・ 完成!':'');
      root.classList.toggle('done',!!b.done);
    },
    cellEl:i=>cells[i],tileEl:id=>tiles[id]};
  return api;
}

function goalView(s){
  const R=s.rules,all=R.goal==='all';const g=h('div',{class:'sgoal',role:'button',tabindex:'0','aria-label':'目標パターンを拡大',title:'タップで拡大'});
  const miniOf=()=>{const mini=h('div',{class:'sgm'+(all?' all':'')});
    const cells=all?[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]:[0,1,2,4,5,6,8,9,10];
    for(const c of cells){const id=c+1;mini.append(h('div',{class:'gt'+(id>15?' gb':''),style:{'--hue':String((id*47)%360)}},id<=15?String(id):''));}
    return mini;};
  const note=R.goal==='all'?'(14と15は左右が逆でも完成)':'(他の6枚は自由に動かせます)';
  const big=()=>{let m;const box=h('div',{class:'col sg-bigbox g-slide',style:{alignItems:'center'}},h('h3',null,'目標パターン'),h('div',null,goalLabel(R)),h('div',{class:'sgbig'},miniOf()),h('div',{class:'sg-exc'},note),h('button',{class:'btn pri',onclick:()=>m.remove()},'閉じる'));m=ADB.modal(box);};
  g.addEventListener('click',big);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();big();}});
  g.append(h('div',{class:'sglab'},h('b',null,'目標パターン'),h('span',null,goalLabel(R)),
    h('span',{class:'sg-exc'},note),h('span',{class:'sg-zoom'},'🔍 タップで拡大')),miniOf());
  return g;
}

function mount(rc){
  const s0=rc.state,R=rc.rules;
  const online=rc.mode==='online';
  const L=online?rc.seatMe:0,Rt=1-L;
  const queues=[K.inputQueue(6),K.inputQueue(6)];
  const mode=[null,null],sel=[[],[]];const docks=[null,null];
  const pick=[null,null];            // a tile with two possible destinations is waiting for the player to choose one
  const NB=i=>{const o=[];if(i>3)o.push(i-4);if(i&3)o.push(i-1);if((i&3)<3)o.push(i+1);if(i<12)o.push(i+4);return o;};
  const blanksOf=(b,cell)=>NB(cell).filter(x=>b.c[x]===0);
  let last=s0,destroyed=false,ghost=null,ghostSeat=-1,started=false;
  const need={v:true};
  const humans=rc.localSeats;
  const tap=(seat,cell)=>{
    if(destroyed||last.res||rc.isPaused()||!started)return;      // !started: no queued moves during the countdown
    const b=last.b[seat];if(cell<0)return;
    const m=mode[seat];
    if(m==='nox'){if(b.c[cell]<=0)return;if(!sel[seat].length)sel[seat]=[cell];else if(sel[seat][0]===cell)sel[seat]=[];else{queues[seat].push({k:1,a:sel[seat][0],b:cell});mode[seat]=null;sel[seat]=[];}need.v=true;return;}
    if(m==='sion'||m==='gear'){if(b.c[cell]<=0)return;queues[seat].push({k:1,a:cell});mode[seat]=null;need.v=true;return;}
    const id=b.c[cell],p=pick[seat];
    if(p){pick[seat]=null;need.v=true;
      if(id===0&&blanksOf(b,p.c).includes(cell)&&b.c[p.c]===p.id){queues[seat].push({c:p.c,t:cell,id:p.id});return;}
      if(cell===p.c)return;}
    if(!(id>0))return;
    const to=blanksOf(b,cell);
    if(to.length>1&&!queues[seat].length){pick[seat]={c:cell,id};need.v=true;return;}
    queues[seat].push(to.length===1&&!queues[seat].length?{c:cell,t:to[0],id}:{c:cell,id});};
  const boards=[];
  const mk=seat=>makeBoard(s0,seat,{me:humans.includes(seat),big:rc.mode==='local',name:rc.names&&rc.names[seat],badge:(online||rc.mode==='npc')&&seat===L?'YOU':(rc.cpuSeats.includes(seat)?'CPU':null),tap});
  boards[L]=mk(L);boards[Rt]=mk(Rt);
  const wrapOf=seat=>{const col=h('div',{class:'scol'+(humans.includes(seat)?' mine':' theirs')},boards[seat].el);
    if(humans.includes(seat)){
      const info=h('div',{class:'smode'});col.append(info);
      if(R.skills){const ch=rc.chars[seat];
        const dock=K.skillDock({char:ch,game:SKIN,state:'ready',key:'',onClick:()=>{
          if(last.res||rc.isPaused())return;const b=last.b[seat];
          if(!b.sk)return;
          if(mode[seat]){mode[seat]=null;sel[seat]=[];need.v=true;return;}
          if(ch==='chrono'){if(b.hist.length)queues[seat].push({k:1});else ADB.toast('巻き戻せる手がありません');}
          else if(ch==='gear'){const el=last.gear.filter(g=>!b.lk.includes(g)&&!b.gone.includes(g));if(!el.length)ADB.toast('ロックできる自律タイルがありません');else if(el.length===1)queues[seat].push({k:1});else{mode[seat]='gear';need.v=true;}}
          else{mode[seat]=ch;sel[seat]=[];need.v=true;}}});
        docks[seat]={dock,info};col.append(dock.el);}
      else docks[seat]={info};}
    return col;};
  const goal=goalView(s0);
  const row=h('div',{class:'sboards'+(rc.mode==='local'?' loc':'')},wrapOf(L),wrapOf(Rt));
  const el=h('div',{class:'g-slide'},goal,row);
  // CPU ghost cursor (spec 2.2): it glides to the tile the CPU just clicked
  const cpuS=rc.cpuSeats[0];
  if(cpuS!=null&&cpuS>=0){ghost=h('div',{class:'kit-ghost-cursor sghost',style:{'--c':'#ff7f9a'},html:'<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l17 9-7.5 2L9 21z" fill="#ff7f9a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'});
    ghost.style.opacity='0';document.body.append(ghost);ghostSeat=cpuS;}
  const moveGhost=(cellEl,click)=>{if(!ghost||!cellEl)return;const r=cellEl.getBoundingClientRect();if(!r.width)return;
    ghost.style.opacity='.85';ghost.style.transform=`translate(${r.left+r.width/2}px,${r.top+r.height/2}px)`;
    if(click&&!rc.reduced){const rp=h('div',{class:'kit-ripple',style:{left:r.left+r.width/2+'px',top:r.top+r.height/2+'px','--c':'#ff7f9a'}});document.body.append(rp);setTimeout(()=>rp.remove(),500);}};
  const flash=(seat,cls)=>{const bd=boards[seat];if(!bd)return;bd.el.classList.add(cls);setTimeout(()=>bd.el.classList.remove(cls),700);};
  function paintDock(s){
    for(const seat of humans){const d=docks[seat];if(!d)continue;const b=s.b[seat],ch=rc.chars[seat];
      if(d.dock){let st='ready';if(!R.skills||!b.sk)st='used';
        else if(ch==='chrono'&&!b.hist.length)st='disabled';
        else if(ch==='gear'&&!s.gear.some(g=>!b.lk.includes(g)&&!b.gone.includes(g)))st='disabled';
        if(s.res)st=b.sk?'disabled':'used';d.dock.set({state:mode[seat]?'ready':st});}
      const m=mode[seat]||(pick[seat]?'pick':null);d.info.textContent=m==='pick'?'行き先の空きマスを選んでください':m==='nox'?(sel[seat].length?'もう1枚(入れ替え先)を選んでください':'入れ替える1枚目を選んでください(再度スキルボタンでキャンセル)'):m==='sion'?'目標のタイルを選ぶと、正しい位置へワープします':m==='gear'?'ロックする歯車タイルを選んでください':'';
      d.info.classList.toggle('on',!!m);}
  }
  const view={el,
    draw(s,evs,info){last=s;if(info.tick>0)started=true;
      if(info.changed||need.v){need.v=false;
        for(const seat of[0,1]){const m=mode[seat];const b=s.b[seat];
          if(pick[seat]&&(b.c[pick[seat].c]!==pick[seat].id||blanksOf(b,pick[seat].c).length<2))pick[seat]=null;      // the board changed under the choice
          boards[seat].update(s,{dest:pick[seat]?blanksOf(b,pick[seat].c):null,sel:pick[seat]?[pick[seat].c]:m==='nox'?sel[seat]:null,cand:m==='sion'?(id,c)=>s.gids.includes(id)&&!b.gone.includes(id)&&c!==id-1:m==='gear'?(id)=>s.gear.includes(id)&&!b.lk.includes(id)&&!b.gone.includes(id):m==='nox'?(id)=>true:null});}
        paintDock(s);}
      for(const e of evs||[]){
        if(e.e==='bomb')flash(e.seat,'boom');else if(e.e==='melt')flash(e.seat,'melt');else if(e.e==='rewind'||e.e==='warp'||e.e==='swap'||e.e==='lock')flash(e.seat,'fx');
        else if(e.e==='gear'){const t=boards[e.seat].tileEl(e.id);if(t){t.classList.add('gpulse');setTimeout(()=>t.classList.remove('gpulse'),500);}}
        else if(e.e==='done')flash(e.seat,'fx');
        if(e.e==='move'&&e.seat===ghostSeat){moveGhost(boards[e.seat].cellEl(e.from),true);}
      }
      if(s.res&&ghost)ghost.style.opacity='0';
    },
    sample(seat){return s_sample(seat);},
    reset(st){last=st;need.v=true;pick[0]=pick[1]=null;mode[0]=mode[1]=null;sel[0]=[];sel[1]=[];},
    pause(on){if(ghost&&on)ghost.style.opacity='0';},
    cancel(){let any=false;for(const sd of[0,1])if(mode[sd]||pick[sd]){mode[sd]=null;pick[sd]=null;sel[sd]=[];any=true;}if(any)need.v=true;return any;},
    destroy(){destroyed=true;if(ghost)ghost.remove();document.querySelectorAll('.kit-ripple').forEach(x=>x.remove());}};
  // the engine accepts one slide per MOVE_CD ticks: hold quick taps back instead of letting the engine drop them
  const wait=[0,0];
  function s_sample(seat){if(wait[seat]>0){wait[seat]--;return null;}const x=queues[seat].pop();if(x&&x.c!==undefined)wait[seat]=ADB.mods.slide.MOVE_CD;return x;}
  // right click / long press cancels a skill's target selection
  el.addEventListener('contextmenu',e=>{e.preventDefault();view.cancel();});
  // draw once so that the first frame is not empty
  for(const seat of[0,1])boards[seat].update(s0,{});paintDock(s0);
  return view;
}

// static picture for the replay screen
function replayStage(s){
  const bs=[0,1].map(seat=>makeBoard(s,seat,{me:false,name:'P'+(seat+1),tap(){}}));bs.forEach((b,i)=>b.update(s,{}));
  return h('div',{class:'g-slide'},goalView(s),h('div',{class:'sboards'},h('div',{class:'scol'},bs[0].el),h('div',{class:'scol'},bs[1].el)));
}

ADB.registerGame({id:'slide',ui:{summary,hud,mount,replayStage}});
})(window);
