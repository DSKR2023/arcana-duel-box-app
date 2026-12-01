// ===== エレメンタル・コネクト (connect) : UI (turn-based board) =====
// Board = CSS grid of buttons (every cell is a >=44px target on a phone). All stones are drawn with CSS/SVG (shape markers: P0 = round dot, P1 = diamond; special stones carry an icon).
// Interaction: [stone-type buttons] -> tap a column / cell (preview with affected cells) -> tap the same place again to confirm (kit.twoStep). Skills via the dock under the board.
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const M=()=>ADB.mods.connect;
const W=7;
const own=v=>(v-1)&1,kd=v=>(v-1)>>1;
const SPJ={shock:'衝撃石',freeze:'氷結石',pierce:'貫通石'};
const SPK=['shock','freeze','pierce'];
const ICON={
  shock:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 5 13.5h5.5L9.5 22 19 9.5h-5.8z"/></svg>',
  freeze:'<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke-width="2.2" stroke-linecap="round" fill="none"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="m9 3.5 3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" stroke-width="1.6"/></g></svg>',
  pierce:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22 3.5 5h17z"/><path d="M12 2v7" stroke-width="2.4" stroke-linecap="round"/></svg>'};
let S={rev:-1,turn:-1,mode:null,picks:[]};
let ts=null,animRev=-1,ctxRef=null;
const SPKEY={shock:0,freeze:1,pierce:2};

function modeAct(s,mode,key){
  if(mode==='chrono')return{t:'skill',k:'chrono'};
  if(mode==='nox')return{t:'skill',k:'nox',i:key.i};
  if(mode==='gear')return{t:'skill',k:'gear',c:key.c};
  if(mode==='sion')return{t:'skill',k:'sion',m:key.m};
  const a={t:'place'};if(mode)a.sp=mode;if(s.gr)a.c=key.c;else a.i=key.i;return a;}

function stoneEl(v,z,cls){
  const o=own(v),k=kd(v);
  const el=h('span',{class:`gc-stone o${o} k${k}`+(z?' frz':'')+(cls?' '+cls:'')});
  if(k===0)el.append(h('i',{class:'gc-mk'}));else el.append(h('i',{class:'gc-ic',html:ICON[SPK[k-1]]}));
  if(z)el.append(h('b',{class:'gc-z'},String(z)));
  return el;}

function render(ctx){
  ctxRef=ctx;const s=ctx.s,H=s.H,M_=M();
  const me=ctx.act>=0?ctx.act:ctx.vs,act=ctx.act,rp=!!ctx.replay,live=act>=0&&!rp&&!s.over;
  const skey=s.rs+':'+s.first+':'+s.rev+':'+s.turn;   // seed included: a new match never inherits a half-made selection
  if(S.key!==skey){S={key:skey,mode:null,picks:[]};if(ts)ts.reset();}
  if(!ts)ts=K.twoStep({onPreview:()=>ctxRef.refresh(),onCancel:()=>ctxRef.refresh(),onConfirm:key=>{
    const c=ctxRef,st=c.s;const a=modeAct(st,S.mode,key);S.picks=[];
    ADB.snd&&ADB.snd.play(a.t==='skill'?'skill':'click');c.submit(a);}});
  ts.attach();
  const first=animRev!==s.rev;animRev=s.rev;
  // ----- legal action set (only for the seat that acts here)
  const legal=live?M_.legal(s,act):[];const LK=new Set(legal.map(M_.akey));
  const sionL=legal.filter(a=>a.t==='skill'&&a.k==='sion');
  const spLeft=SPK.map((_,j)=>s.sp[me*3+j]);
  const ok=(c,i)=>{ // can the player click this cell in the current mode?
    if(!live)return false;
    const m=S.mode;
    if(m==='chrono')return false;
    if(m==='sion'){const x=s.gr?c:i;if(S.picks.length===0)return sionL.some(a=>a.m.includes(x));
      if(S.picks.length===1){const p=S.picks[0];return sionL.some(a=>(a.m[0]===p&&a.m[1]===x)||(a.m[1]===p&&a.m[0]===x));}
      return true;}
    return LK.has(M_.akey(modeAct(s,m,{c,i})));};
  // ----- preview
  let pv=null,pvAct=null;
  if(live&&ts.current!=null){pvAct=modeAct(s,S.mode,ts.current);const r=M_.apply(s,pvAct);if(!r.err)pv=r.s.last;}
  const L=s.last;
  const pvCells=new Set(pv?pv.cells:[]),pvCrush=pv?pv.crushed:-1,pvFrz=new Set(pv?pv.frozen:[]),pvFrom=new Set(pv?pv.moves.map(m=>m[0]):[]),pvGone=new Set(pv?pv.moves.filter(m=>m[1]<0).map(m=>m[0]):[]),pvTo=new Set(pv?pv.moves.filter(m=>m[1]>=0).map(m=>m[1]):[]);
  const pvRow=!!(pv&&pv.row),pvLid=pv?pv.lid:-1;
  const lastCells=new Set(L&&!pv?L.cells:[]),lastTo=new Set(L&&!pv?(L.moves||[]).filter(m=>m[1]>=0).map(m=>m[1]):[]);
  const winCells=new Set(s.over&&s.winner>=0&&s.win?s.win:[]);
  const pvKind=pvAct?(pvAct.t==='place'?(pvAct.sp?SPK.indexOf(pvAct.sp)+1:0):0):0;
  // ----- board
  const board=h('div',{class:'gc-board'+(s.gr?' grav':' free'),style:{'--cols':W,'--rows':H}});
  // header: column buttons (drop arrows + lid markers)
  for(let c=0;c<W;c++){
    const lid=s.lid[c];
    const colOk=live&&(S.mode!=='chrono')&&(()=>{for(let r=0;r<H;r++){if(ok(c,r*W+c))return true;}return false;})();
    const isPv=ts.current!=null&&((ts.current.c===c)||(S.mode==='sion'&&ts.current.m&&ts.current.m.includes(s.gr?c:-1)));
    const b=h('button',{type:'button',class:'gc-col'+(lid?' lid':'')+(pvLid===c?' pvlid':'')+(isPv&&s.gr?' pv':''),'data-gccol':c,'aria-label':`${c+1}列`+(lid?`(蓋 あと${lid}ターン)`:''),disabled:!(colOk&&(s.gr||S.mode==='gear')),
      onclick:()=>onCell(c,-1)},
      lid?h('span',{class:'gc-lid'},h('i'),h('b',null,String(lid))):h('span',{class:'gc-arrow'},'▼'));
    K.targetMark(b);board.append(b);}
  for(let r=H-1;r>=0;r--)for(let c=0;c<W;c++){
    const i=r*W+c,v=s.b[i];
    const cok=ok(c,i);const disabled=!cok;
    const cell=h('button',{type:'button',class:'gc-cell'+(cok?' ok':'')+(cok&&s.bonus?' bonus':'')+(lastCells.has(i)?' last':'')+(lastTo.has(i)?' last':'')+(winCells.has(i)?' win':'')
        +(pvCrush===i?' crush':'')+(pvFrz.has(i)?' pfrz':'')+(pvGone.has(i)?' pgone':'')+(pvFrom.has(i)?' pfrom':'')+(pvTo.has(i)?' pto':'')+(pvRow&&r===0?' prow':'')+(s.lid[c]?' lidcol':''),
      'data-i':i,'data-c':c,'data-r':r,disabled,'aria-label':`${c+1}列${r+1}段`+(v?(own(v)===0?' 橙の石':' 紫の石'):' 空き'),onclick:()=>onCell(c,i)});
    if(v){const fall=first&&lastCells.has(i)&&!pv?(H-r):0;
      const st=stoneEl(v,s.z[i],(fall?'drop':'')+(lastTo.has(i)&&first?' slid':''));if(fall)st.style.setProperty('--fall',String(fall));cell.append(st);}
    if(pvCells.has(i)&&pvKind>=0&&pvAct&&(pvAct.t==='place'||(pvAct.t==='skill'&&(pvAct.k==='sion'||pvAct.k==='nox')))){
      const gv=1+act+2*(pvAct.t==='place'&&pvAct.sp?SPK.indexOf(pvAct.sp)+1:0);cell.append(stoneEl(gv,0,'ghost'));}
    // Double drop: mark the first chosen spot until the second one is picked
    if(live&&!v&&S.mode==='sion'&&S.picks.length===1&&(s.gr?(S.picks[0]===c&&r===M_.colH(s,c)):S.picks[0]===i))cell.append(stoneEl(1+act,0,'ghost'));
    K.targetMark(cell);if(ts.current!=null&&pvCells.has(i))K.previewMark(cell,true);
    board.append(cell);}
  // ----- chips (information that is already public: reach counts)
  const tm=M_.threats(s,me),tt=M_.threats(s,1-me);
  const chips=h('div',{class:'gc-chips'},
    h('span',{class:'gc-chip'+(tm?' good':'')},`あなたの勝ち筋(すぐ置ける): ${tm}`),h('span',{class:'gc-chip'+(tt?' bad':'')},`相手: ${tt}`));
  // ----- note about the last move
  const note=h('div',{class:'gc-note','aria-live':'polite'});
  const lastDesc=()=>{if(!L)return'';const who=ctx.players&&ctx.players[L.seat]?ctx.players[L.seat].name:'';let t=who+': ';
    if(L.t==='place'){t+=L.sp?SPJ[L.sp]+'を置いた':'通常石を置いた';
      if(L.sp==='shock'){const k=(L.moves||[]).filter(m=>m[1]>=0).length,g=(L.moves||[]).filter(m=>m[1]<0).length;t+=`(弾いた${k}個・消滅${g}個)`;}
      if(L.sp==='freeze')t+=`(${L.frozen.length}個を凍結)`;if(L.sp==='pierce')t+='(下の石を粉砕)';}
    else if(L.k==='chrono')t+='ボトム・リフトで最下段を抜き取った';else if(L.k==='nox')t+='色替えで相手の石を塗り替えた';
    else if(L.k==='gear')t+=`${L.lid+1}列に蓋をした(続けて石を置きます)`;else if(L.k==='sion')t+='ダブル・ドロップ(判定なし)';
    return t;};
  if(pv&&pvAct){note.textContent='プレビュー: '+(pvAct.t==='skill'?'同じ場所をもう一度タップで実行':'同じ場所をもう一度タップで確定')+(pvAct.sp==='shock'?(pv.moves.length?` / 弾く${pv.moves.filter(m=>m[1]>=0).length}・消滅${pv.moves.filter(m=>m[1]<0).length}`:' / 隣に石なし'):'')+(pvAct.sp==='freeze'?` / 凍結${pv.frozen.length}個`:'');note.classList.add('pv');}
  else if(s.over){note.textContent=s.winner<0?'引き分け(盤が埋まりました)':`${ctx.players&&ctx.players[s.winner]?ctx.players[s.winner].name:''}の勝ち`;}
  else note.textContent=lastDesc();
  const cpu=h('div',{class:'gc-cpu'});
  const el=h('div',{class:'g-connect'},board,note,cpu,rp?null:chips);
  // ----- controls
  const ctl=h('div',{class:'g-connect gc-ctl'});
  if(live&&s.bonus)ctl.append(h('div',{class:'gc-hint gc-bonus'},'後攻ボーナス: 通常石をもう1個置いてください('+(s.gr?'中央の列以外':'中央の3×3以外')+'・光っている場所)'));
  if(live&&!s.bonus){
    if(s.rules.special){
      const row=h('div',{class:'gc-sel kit-keep',role:'group','aria-label':'石の種類'});
      const mk=(m,label,icon,left)=>{const on=(S.mode||null)===m;const b=h('button',{type:'button',class:'gc-sbtn'+(on?' on':'')+(m?' sp-'+m:''),disabled:!left,'aria-pressed':on?'true':'false',
        onclick:()=>{if(S.mode===m)return;S.mode=m;S.picks=[];ts.reset();ctxRef.refresh();}},icon?h('span',{class:'gc-sic',html:icon}):h('span',{class:'gc-sic n'},h('i',{class:'gc-mk'})),h('span',null,label),m&&!left?h('em',null,'使用済み'):null);K.targetMark(b);return b;};
      row.append(mk(null,'通常石','',true));
      if(s.rules.special)SPK.forEach((k,j)=>row.append(mk(k,SPJ[k],ICON[k],spLeft[j])));
      ctl.append(row);}
    if(s.rules.special&&S.mode&&SPK.includes(S.mode))ctl.append(h('div',{class:'gc-hint'},{shock:'衝撃石: 着地した段の左右の石を外側へ1マス弾く(ふさがっていれば消滅)',freeze:'氷結石: 上下左右の相手の石を凍結(数字=残りターン)',pierce:'貫通石: 列の一番上の石を押しつぶして入れ替わる'+(s.gr?'':'(好きな石を選択)')}[S.mode]));
    if(S.mode==='nox')ctl.append(h('div',{class:'gc-hint'},'塗り替える相手の通常石を選んでください(上下左右に自分の石がない石だけ)'));
    if(S.mode==='gear')ctl.append(h('div',{class:'gc-hint'},'蓋をする列を選んでください(2ターン)。蓋のあと、続けて石を置きます'));
    if(S.mode==='sion')ctl.append(h('div',{class:'gc-hint'},(S.picks.length===0?'1個目を置く列/マスを選んでください':S.picks.length===1?'2個目を置く列/マスを選んでください':'2個目と同じ場所をもう一度タップで実行')+(s.gr?'(同じ列・隣の列は不可。2個で並びが完成する置き方も不可)':'(隣り合うマスは不可。2個で並びが完成する置き方も不可)')));
    if(S.mode==='chrono')ctl.append(h('div',{class:'gc-hint'},'最下段の石がすべて抜かれ、上の石が1段落ちます。スキルボタンをもう一度押すと実行'));
  }
  if(!rp){
    const dockSeat=me;const has=s.rules.skills;
    if(has){
      const st=!s.sk[dockSeat]?'used':live&&act===dockSeat&&!s.bonus?'ready':'disabled';
      const dock=K.skillDock({char:s.chars[dockSeat],game:'connect',state:st,onClick:()=>onDock(dockSeat)});K.targetMark(dock.btn);
      if(S.mode===s.chars[dockSeat]&&st==='ready')dock.btn.classList.add('armed');ctl.append(dock.el);}
    if(live&&(S.mode||S.picks.length||ts.current!=null))ctl.append(h('button',{type:'button',class:'btn sm gc-cancel kit-keep',onclick:()=>{S.mode=null;S.picks=[];ts.reset();ctxRef.refresh();}},'選択をやめる'));}
  return{el,ctl};

  function onDock(seat){
    const st=ctxRef.s;const ch=st.chars[seat];
    if(!st.sk[seat]||ctxRef.act!==seat)return;
    const legalS=M_.legal(st,seat).filter(a=>a.t==='skill');
    if(!legalS.length){ADB.toast('今は使える対象がありません');return;}
    if(S.mode===ch){ // second press
      if(ch==='chrono'){ts.click({k:'chrono'});return;}
      S.mode=null;S.picks=[];ts.reset();ctxRef.refresh();return;}
    S.mode=ch;S.picks=[];ts.reset();
    if(ch==='chrono'){ts.click({k:'chrono'});return;}   // preview straight away; press the dock again to run
    ctxRef.refresh();}
  function onCell(c,i){
    const c0=ctxRef,st=c0.s;if(c0.act<0)return;
    ADB.snd&&ADB.snd.play('click');
    if(S.mode==='sion'){
      const x=st.gr?c:i;
      if(S.picks.length===2){
        if(S.picks[1]===x){ts.click({m:S.picks.slice()});return;}
        S.picks=[x];ts.reset();c0.refresh();return;}
      S.picks.push(x);
      if(S.picks.length===2){ts.click({m:S.picks.slice()});return;}
      c0.refresh();return;}   // (cells that cannot form a legal pair with the first pick are disabled by ok())
    let key;
    if(S.mode==='nox')key={i};else if(S.mode==='gear')key={c};else key=st.gr?{c}:{i};
    ts.click(key);}
}
function summary(r){r=ADB.mods.connect.norm(r);return`${r.mode==='free'?'自由配置7×7':'重力あり7×6'} / 特殊石${r.special?'ON':'OFF'} / スキル${r.skills?'ON':'OFF'}`;}
function hud(s,seat){
  const left=[0,1,2].map(j=>s.sp[seat*3+j]?['⚡','❄','▼'][j]:'·').join('');
  return{mana:null,lines:[seat===0?'● 橙の石(丸)':'◆ 紫の石(菱)',s.rules.special?`特殊石 ${left}`:'特殊石なし',s.rules.skills?`スキル ${s.sk[seat]?'あり':'使用済み'}`:'スキルなし']};}
function think(info,a,done){
  const root=document.querySelector('.g-connect');if(!root){done();return;}
  const cols=[...root.querySelectorAll('[data-gccol]')];const s=info.s;
  const cellAt=i=>root.querySelector(`[data-i="${i}"]`);
  let target=null;
  if(a.t==='place'){target=s.gr?cols[a.c]:cellAt(a.i);}
  else if(a.k==='nox')target=cellAt(a.i);
  else if(a.k==='gear')target=cols[a.c];
  else if(a.k==='sion')target=s.gr?cols[a.m[1]]:cellAt(a.m[1]);
  else target=cellAt(Math.floor(W/2));
  const lbl=a.t==='place'?(a.sp?SPJ[a.sp]+'を選択中…':''):ADB.skillOf(s.chars[info.seat],'connect')[0]+'を準備中…';
  const cp=root.querySelector('.gc-cpu');if(cp)cp.textContent=lbl;
  const cells=s.gr?cols:[...root.querySelectorAll('.gc-cell')].filter((_,q)=>q%5===0);
  K.cpuThink({cells,target:target||cols[3],level:info.level,tier:info.tier,onDone:done});}
ADB.registerGame({id:'connect',ui:{summary,hud,render,think}});
})(window);
