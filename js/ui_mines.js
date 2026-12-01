// ===== シフト・マインズ (mines) : UI (turn-based board) =====
// render(ctx) is pure from ctx.s (the per-seat view, see mod.view); UI-only selection state lives at module level and is reset on rev/turn change.
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const N=8,NC=64;
const COL='ABCDEFGH';
const area=i=>{const r=i>>3,c=i&7,o=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){const rr=r+dr,cc=c+dc;if(rr>=0&&rr<N&&cc>=0&&cc<N)o.push(rr*N+cc);}return o;};
const nm=i=>COL[i&7]+((i>>3)+1);
const U={rev:-1,turn:-1,mode:'open',sk:null,from:null,fxRev:-1,prevNum:null,chg:new Set(),ts:null,cx:null,rc:false};

function ensureTs(){
  if(U.ts)return U.ts;
  U.ts=K.twoStep({
    onPreview:()=>U.cx&&U.cx.refresh(),onCancel:()=>U.cx&&U.cx.refresh(),
    onConfirm:t=>{const cx=U.cx;if(!cx)return;
      if(t.k==='open'){U.mode='open';cx.submit({t:'open',i:t.i});}
      else if(t.k==='sensor'){U.mode='open';cx.submit({t:'sensor',i:t.i});}
      else if(t.k==='nsrc'){U.from=t.i;cx.refresh();}
      else if(t.k==='ndst'){const f=U.from;U.sk=null;U.from=null;cx.submit({t:'skill',k:'nox',from:f,to:t.i});}
      else if(t.k==='line'){U.sk=null;cx.submit({t:'skill',k:'gear',l:t.l,x:t.x});}}});
  return U.ts;}

const hud=(s,seat)=>({mana:null,lines:[`得点 ${s.sc[seat]}`,`センサー残 ${s.stock[seat]}`,`地雷を踏んだ ${s.bm[seat]}回`]});
const summary=r=>`地雷${r.mines}個・シフト${r.shift?r.shift+'ターンごと':'なし'}・センサー${r.sensors?r.sensors+'個':'なし'}・勇気${r.bold?'ON':'OFF'}・スキル${r.skills?'ON':'OFF'}`;

function render(ctx){
  const s=ctx.s,R=s.rules,act=ctx.act,replay=!!ctx.replay;
  const me=act>=0?act:(ctx.vs||0);
  const ts=ensureTs();U.cx=ctx;
  if(U.rev!==s.rev||U.turn!==s.turn){
    if(U.rev!==s.rev){ // detect number changes (after a shift) for a flash
      U.chg=new Set();if(U.prevNum&&U.prevNum.length===NC&&s.rev===U.rev+1)for(let i=0;i<NC;i++)if(s.st[i]!==0&&U.prevNum[i]>=0&&U.prevNum[i]!==s.num[i])U.chg.add(i);
      U.prevNum=s.num.slice();U.fxRev=s.rev;U.fresh=true;}
    if(U.turn!==s.turn||s.rev<U.rev){U.mode='open';U.sk=null;U.from=null;ts.reset();}
    U.rev=s.rev;U.turn=s.turn;}
  else U.fresh=false;
  ts.attach();
  const can=act>=0&&!s.over&&!replay;
  const fx=U.fresh&&!replay;
  const opp=1-me;
  const mySens=s.sens[me]||[],oppSens=s.sens[opp]||[];
  const sensAt=new Map();for(const o of[0,1])for(const x of s.sens[o]||[])sensAt.set(x.p,{o,x});
  const mineNow=!!s.mine;                      // replay / game over: true layout may be shown
  const last=s.last&&fx?new Set(s.last.cells):new Set();
  const sc=s.scan&&s.scan[me];
  const known=new Set(sc?sc.at||[]:[]);
  const scanCells=new Set();if(sc)for(let k=0;k<N;k++)scanCells.add(sc.l==='r'?sc.x*N+k:k*N+sc.x);
  const target=(i)=>U.sk==='nox'?(U.from==null?{k:'nsrc',i}:{k:'ndst',i}):U.mode==='sensor'?{k:'sensor',i}:{k:'open',i};
  const okCell=i=>{if(!can)return false;if(s.st[i]!==0)return false;
    if(U.sk==='gear')return false;
    if(U.sk==='nox')return U.from==null?!!(s.sens[opp]||[]).some(x=>x.p===i):!(sensAt.has(i)&&i!==U.from);
    if(U.mode==='sensor')return s.stock[me]>0&&!sensAt.has(i);
    return true;};
  const pv=ts.current;const pvArea=pv&&(pv.k==='sensor'||pv.k==='ndst')?new Set(area(pv.i)):new Set();
  const grid=h('div',{class:'mgrid'+(can&&U.sk==='gear'?' gearing':'')});
  grid.append(h('div',{class:'lab corner'}));
  for(let c=0;c<N;c++){const t={k:'line',l:'c',x:c};const on=can&&U.sk==='gear';
    const b=h('button',{type:'button',class:'lab col'+(on?' pick':'')+(ts.isPreview(t)?' kit-preview':'')+(sc&&sc.l==='c'&&sc.x===c?' scan':''),'data-line':'c'+c,disabled:!on,'aria-label':`縦${COL[c]}列をスキャン`,onclick:()=>{if(on)ts.click(t);}},COL[c],sc&&sc.l==='c'&&sc.x===c?h('i',{class:sc.sh<s.shifts?'stale':''},sc.n):null);
    if(on)K.targetMark(b);if(ts.isPreview(t))K.previewMark(b,true);grid.append(b);}
  for(let r=0;r<N;r++){
    {const t={k:'line',l:'r',x:r};const on=can&&U.sk==='gear';
      const b=h('button',{type:'button',class:'lab row'+(on?' pick':'')+(ts.isPreview(t)?' kit-preview':'')+(sc&&sc.l==='r'&&sc.x===r?' scan':''),'data-line':'r'+r,disabled:!on,'aria-label':`横${r+1}行をスキャン`,onclick:()=>{if(on)ts.click(t);}},String(r+1),sc&&sc.l==='r'&&sc.x===r?h('i',{class:sc.sh<s.shifts?'stale':''},sc.n):null);
      if(on)K.targetMark(b);if(ts.isPreview(t))K.previewMark(b,true);grid.append(b);}
    for(let c=0;c<N;c++){const i=r*N+c,st=s.st[i];
      const cls=['cell'];const kids=[];
      if(st===0){cls.push('closed');
        if(mineNow&&s.mine[i])cls.push('truemine');
        const se=sensAt.get(i);
        if(se){cls.push('sensor','so'+se.o);const own=se.o===me;kids.push(h('span',{class:'sn'},'📡'));
          if(own&&se.x.n!=null)kids.push(h('b',{class:'sr'},String(se.x.n)));
          if(own&&se.x.m!=null)kids.push(h('span',{class:'pm '+(se.x.m?'bad':'good')},se.x.m?'💣':'安'));
          if(se.x.al&&se.x.al===s.shifts&&s.shifts>0){cls.push('alarm');kids.push(h('span',{class:'al'},'!'));}}
        if(known.has(i)){cls.push('known');kids.push(h('span',{class:'km'},'💣'));}
        if(U.sk==='nox'&&U.from===i)cls.push('from');
        if(sc&&scanCells.has(i))cls.push('scanline');
      }else{cls.push('open','p'+(s.own[i]<0?'n':s.own[i]));
        if(st===2){cls.push('crater');kids.push(h('span',{class:'ic'},'💥'));}
        if(st===3){cls.push('guard');kids.push(h('span',{class:'ic'},'🛡'));}
        if(s.num[i]>0)kids.push(h('b',{class:'n n'+s.num[i]},String(s.num[i])));
        if(U.chg.has(i)&&fx)cls.push('chg');
        if(sc&&scanCells.has(i))cls.push('scanline');}
      if(last.has(i)){cls.push(s.last.t==='boom'?'fx-boom':s.last.t==='guard'?'fx-guard':'fx-open');
        if(s.last.t==='open'&&s.last.pts)kids.push(h('span',{class:'pop'+(s.last.pts>1?' brave':'')},s.last.pts>1?'勇気 +'+s.last.pts:'+1'));
        if(s.last.t==='boom')kids.push(h('span',{class:'pop bad'},'-3'));}
      const ok=okCell(i),t=target(i);
      if(ok){cls.push('ok');}
      if(ok&&ts.isPreview(t))cls.push('pvcell');
      if(pvArea.has(i))cls.push('pvarea');
      const b=h('button',{type:'button',class:cls.join(' '),'data-cell':i,disabled:!ok&&!(can&&st===0),'aria-label':`${nm(i)} ${st===0?'未開封':st===1?'数字'+s.num[i]:st===2?'爆発跡':'防護'}`,
        onclick:()=>{if(!ok)return;ADB.snd.play('click');ts.click(target(i));},
        onpointerdown:e=>{U.rc=(e.button===2||e.pointerType==='touch')&&ts.current!=null;},
        oncontextmenu:e=>{e.preventDefault();if(U.rc){U.rc=false;return;}
          if(!can||s.st[i]!==0||U.sk||s.stock[me]<=0||sensAt.has(i))return;U.mode='sensor';ts.click({k:'sensor',i});}},kids);
      if(st===0&&ok||(ok))K.targetMark(b);
      if(ok&&ts.isPreview(t))K.previewMark(b,true);
      grid.append(b);}}
  // ----- header -----
  const sh=R.shift>0?(R.shift-(s.tc%R.shift)):0;
  const head=h('div',{class:'mhead'},
    h('span',{class:'chip sc0'},`${ctx.players?ctx.players[0].name:'P1'} ${s.sc[0]}`),
    h('span',{class:'chip'},`💣 残り${s.left}`),
    h('span',{class:'chip shiftchip'+(sh===1?' soon':'')},R.shift>0?(s.skip?'🔀 次のシフトはスキップ':`🔀 シフトまで ${sh}ターン`):'🔀 シフトなし'),
    h('span',{class:'chip sc1'},`${s.sc[1]} ${ctx.players?ctx.players[1].name:'P2'}`));
  const modeBanner=!can?null:U.sk==='nox'?['skill','🌀 スキル発動中:'+(U.from==null?'奪うセンサーを選ぶ':'置き直す場所を選ぶ')]:U.sk==='gear'?['skill','🔧 スキル発動中:スキャンする行・列の見出しを選ぶ']:U.mode==='sensor'?['sensor','📡 センサー設置モード(手番は消費しません)']:null;
  const board=h('div',{class:'g-mines'+(fx&&s.last&&s.last.t==='boom'?' shake':'')+(can&&U.mode==='sensor'&&!U.sk?' msensor':'')+(can&&U.sk?' mskill':'')},head,modeBanner?h('div',{class:'mbanner '+modeBanner[0],role:'status'},modeBanner[1]):null,grid);
  // ----- controls -----
  const ctl=h('div',{class:'g-mines mctl'});
  if(replay)return{el:board,ctl:h('div')};
  if(can&&R.sensors>0){
    ctl.append(h('div',{class:'mmode kit-keep'},
      h('button',{type:'button',class:'btn mm'+(U.mode==='open'&&!U.sk?' on':''),onclick:()=>{U.mode='open';U.sk=null;U.from=null;ts.reset();ctx.refresh();}},'🔍 開ける'),
      h('button',{type:'button',class:'btn mm'+(U.mode==='sensor'?' on':''),disabled:s.stock[me]<=0,onclick:()=>{U.mode='sensor';U.sk=null;U.from=null;ts.reset();ctx.refresh();}},`📡 センサー設置(残${s.stock[me]})`)));}
  // hints
  let hint='';
  if(s.over)hint='ゲーム終了';else if(!can)hint=act<0?'相手の手番です':'';
  else if(s.again&&s.again[act]&&!U.sk&&U.mode==='open')hint='シフト・スキップ発動中:このターンはあと2回開けられます';
  else if(U.sk==='nox')hint=U.from==null?'奪う相手のセンサーを選んでください(もう一度クリックで確定)':'置き直すマスを選んでください(もう一度クリックで確定)';
  else if(U.sk==='gear')hint='スキャンする行・列の見出し(A-H / 1-8)を選んでください(もう一度クリックで確定)';
  else if(U.mode==='sensor')hint='センサーを置くマスを選ぶ。3×3の地雷数が自分にだけ見えます(手番は消費しません)';
  else hint='開けるマスをクリック→同じマスをもう一度クリックで確定(右クリック・空白でキャンセル)';
  if(hint)ctl.append(h('div',{class:'mhint'},hint));
  // skill dock
  if(R.skills&&!replay){
    const c=s.chars[me],sk=ADB.skillOf(c,'mines');
    let state='ready';
    if(!s.sk[me])state='used';else if(!can)state='disabled';
    else if(c==='nox'&&!(R.sensors&&((s.sens[opp]||[]).length||s.stock[opp]>0)))state='disabled';
    const dock=K.skillDock({char:c,game:'mines',state,key:'',label:c==='sion'?(s.sk[me]?'自動防護(待機中)':sk[0]):undefined,onClick:()=>{
      if(!can)return;ts.reset();
      if(c==='chrono'){ADB.snd.play('click');ctx.submit({t:'skill',k:'chrono'});}
      else if(c==='nox'){U.sk=U.sk==='nox'?null:'nox';U.from=(s.sens[opp]||[]).length?null:-1;U.mode='open';ctx.refresh();}
      else if(c==='gear'){U.sk=U.sk==='gear'?null:'gear';U.mode='open';ctx.refresh();}
      else ADB.toast('地雷を踏んだ瞬間に自動で発動します');}});
    if(c==='sion'&&s.sk[me]&&can)dock.set({state:'ready'});
    if(c==='sion'&&s.sk[me]){dock.btn.disabled=false;}
    ctl.append(dock.el);}
  return{el:board,ctl};
}

function think(info,a,done){
  const cells=[...document.querySelectorAll('.g-mines [data-cell]')].filter(e=>e.classList.contains('closed'));
  let target=null;
  if(a.t==='open'||a.t==='sensor')target=document.querySelector(`.g-mines [data-cell="${a.i}"]`);
  else if(a.k==='nox')target=document.querySelector(`.g-mines [data-cell="${a.to}"]`);
  else if(a.k==='gear')target=document.querySelector(`.g-mines [data-line="${a.l}${a.x}"]`);
  if(!target)target=document.querySelector(`[data-plate="${info.seat}"]`)||cells[0];
  K.cpuThink({cells,target,level:info.level,onDone:()=>{done();}});
}

ADB.registerGame({id:'mines',ui:{summary,hud,render,think}});
})(window);
