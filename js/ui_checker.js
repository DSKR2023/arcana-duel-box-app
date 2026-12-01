// ===== スキル・チェッカー (checker) : UI (turn-based board) =====
// Flow: tap your piece -> destination dots + the piece skill button (ring menu on the light squares next to the piece) -> tap a destination (preview) -> tap again (confirm).
// Character skill = dock under the board. Pieces: seat 0 = round (blue), seat 1 = hexagon (pink); each piece shows its personal skill icon (public information).
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const N=6;
const own=i=>i<6?0:1;
const SKN=['','boost','shield','push'];
const SKJ={boost:'ブースト',shield:'シールド',push:'プッシュ'};
const ICON={
  boost:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 3C12 3 6 8 5 17l-2 4 4-2c9-1 14-7 13-16zM7 17c3-4 6-6 10-8" fill="none" stroke-width="1.8" stroke-linecap="round"/></svg>',
  shield:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.5 9.3 8 11 4.5-1.7 8-6 8-11V5z"/></svg>',
  push:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11V7a1.7 1.7 0 0 1 3.4 0v-1a1.7 1.7 0 0 1 3.4 0v.5a1.7 1.7 0 0 1 3.4 0v1a1.7 1.7 0 0 1 3.4 0V15c0 4-3 7-7 7h-1c-3 0-5-2-6-5l-1-3a1.5 1.5 0 0 1 2.4-1.6z"/></svg>'};
let S={key:'',sel:null,mode:null,picks:[]};
let ts=null,ctxRef=null,animRev=-1;
const M=()=>ADB.mods.checker;
const sq=(x,y)=>String.fromCharCode(97+x)+(y+1);

function render(ctx){
  ctxRef=ctx;const s=ctx.s,M_=M(),rp=!!ctx.replay,act=ctx.act,live=act>=0&&!rp&&!s.over,me=act>=0?act:ctx.vs;
  const flip=ctx.mode==='online'&&ctx.vs===1;
  const skey=s.rs+':'+s.first+':'+s.sk.join('')+':'+s.rev+':'+s.turn;   // a new match never inherits a half-made selection
  if(S.key!==skey){const keepSel=s.chain>=0?s.chain:null;S={key:skey,sel:keepSel,mode:null,picks:[]};if(ts)ts.reset();}
  if(!ts)ts=K.twoStep({onPreview:()=>ctxRef.refresh(),onCancel:()=>ctxRef.refresh(),same:(a,b)=>M().akey(a)===M().akey(b),onConfirm:a=>{
    const c=ctxRef;ADB.snd&&ADB.snd.play(a.t==='cs'||a.t==='ps'?'skill':'click');
    const o={t:a.t};for(const f of['k','p','q','x','y'])if(a[f]!=null)o[f]=a[f];c.submit(o);}});
  ts.attach();
  const first=animRev!==s.rev;animRev=s.rev;
  const draft=s.phase==='draft';
  const legal=live?M_.legal(s):[];
  const L=s.last;
  // forced piece during a multi-jump
  if(live&&s.chain>=0)S.sel=s.chain;
  const selP=S.sel;
  // ----- target sets
  const dest=new Map();   // cell key -> action
  const cellKey=(x,y)=>y*N+x;
  const addDest=a=>{dest.set(cellKey(a.x,a.y),a);};
  const clickable=new Set();   // pieces that can be selected
  let ringBtns=[];
  if(live&&draft){legal.forEach(a=>clickable.add(a.p));}
  else if(live&&S.mode==='cs'){
    const ch=s.chars[act];
    if(ch==='chrono')legal.filter(a=>a.t==='cs').forEach(a=>clickable.add(a.p));
    else if(ch==='nox')legal.filter(a=>a.t==='cs').forEach(a=>{clickable.add(a.p);clickable.add(a.q);});
    else if(ch==='sion')legal.filter(a=>a.t==='cs').forEach(a=>{clickable.add(a.p);});
    else if(ch==='gear')legal.filter(a=>a.t==='cs').forEach(a=>addDest(a));
    if(ch==='sion'&&selP!=null)legal.filter(a=>a.t==='cs'&&a.p===selP).forEach(addDest);
    if(ch==='nox'&&S.picks.length===1)legal.filter(a=>a.t==='cs'&&(a.p===S.picks[0]||a.q===S.picks[0])).forEach(a=>{});
  }else if(live){
    legal.forEach(a=>{if(a.t==='mv'||a.t==='ps')clickable.add(a.p);});
    if(selP!=null){
      if(S.mode==='ps')legal.filter(a=>a.t==='ps'&&a.p===selP&&a.x!=null).forEach(a=>{addDest(a);if(a.e!=null)dest.set(cellKey(s.px[a.e],s.py[a.e]),a);});   // push: tapping the victim or the destination both work
      else legal.filter(a=>a.t==='mv'&&a.p===selP).forEach(addDest);}}
  // ----- preview
  let pvAct=null,pv=null;
  if(live&&ts.current!=null){pvAct=ts.current;const r=M_.apply(s,pvAct);if(!r.err)pv=r.s;}
  // ----- board
  const board=h('div',{class:'gk-board'+(flip?' flip':''),style:{'--n':N}});
  const pos=(x,y)=>flip?{c:N-1-x,r:y}:{c:x,r:N-1-y};
  const pcAt=(x,y)=>{const i=s.bd[y*N+x];return i?i-1:-1;};
  const goalRow=live||rp?(me===0?N-1:0):-1;
  // squares
  for(let r=0;r<N;r++)for(let c=0;c<N;c++){
    const x=flip?N-1-c:c,y=flip?r:N-1-r;const dark=(x+y)%2===0;
    const coords=el=>{if(r===N-1)el.append(h('span',{class:'gk-co f','aria-hidden':'true'},String.fromCharCode(97+x)));if(c===0)el.append(h('span',{class:'gk-co r','aria-hidden':'true'},String(y+1)));return el;};
    if(!dark){board.append(coords(h('div',{class:'gk-sq light'+(y===goalRow?' goal':'')})));continue;}
    const i=pcAt(x,y),k=cellKey(x,y);const isDest=dest.has(k);
    const lastTo=!pv&&L&&L.to&&L.to[0]===x&&L.to[1]===y,lastFrom=!pv&&L&&L.from&&L.from[0]===x&&L.from[1]===y&&L.t!=='cs';
    const isPvDest=pvAct&&pvAct.x!=null&&pvAct.x===x&&pvAct.y===y&&pvAct.t!=='cs'||(pvAct&&pvAct.t==='cs'&&pvAct.k==='gear'&&pvAct.x===x&&pvAct.y===y)||(pvAct&&pvAct.t==='cs'&&pvAct.k==='sion'&&pvAct.x===x&&pvAct.y===y);
    const cls='gk-sq dark'+(y===goalRow?' goal':'')+(isDest?' dest':'')+(i>=0&&(selP===i||S.picks.includes(i))?' sel':'')+(lastTo?' lastto':'')+(lastFrom?' lastfrom':'')+(s.bar[k]?' barr':'');
    const clk=live&&(isDest||(i>=0&&clickable.has(i)));
    const b=h('button',{type:'button',class:cls,'data-x':x,'data-y':y,disabled:!clk,'aria-label':`${sq(x,y)}`+(i>=0?(own(i)===0?' 青の駒':' 桃の駒'):''),onclick:()=>onCell(x,y,i)});
    K.targetMark(b);
    if(s.bar[k])b.append(h('span',{class:'gk-bar'},h('b',null,String(Math.max(0,s.bar[k]-1)))));
    if(i>=0)b.append(pieceEl(s,i,{pvCap:pv&&pvAct&&pvAct.c===i,pvPush:pv&&pvAct&&pvAct.e===i,shieldPv:pvAct&&pvAct.t==='ps'&&pvAct.p===i&&s.sk[i]===2,swapPv:pvAct&&pvAct.t==='cs'&&pvAct.k==='nox'&&(pvAct.p===i||pvAct.q===i),revPv:pvAct&&pvAct.t==='cs'&&pvAct.k==='chrono'&&pvAct.p===i,anim:first&&lastTo&&!pv,chain:s.chain===i}));
    if(isDest&&!isPvDest)b.append(h('i',{class:'gk-dot'+(dest.get(k).c!=null||dest.get(k).e!=null?' cap':'')}));
    if(isPvDest){b.classList.add('kit-preview');if(pvAct.t==='mv'||(pvAct.t==='ps'&&s.sk[pvAct.p]===1)||(pvAct.t==='cs'&&pvAct.k==='sion')){const gp=pvAct.p;b.append(pieceEl(s,gp,{ghost:true}));}
      else if(pvAct.t==='cs'&&pvAct.k==='gear')b.append(h('span',{class:'gk-bar ghost'},h('b',null,'3')));
      else if(pvAct.t==='ps'&&s.sk[pvAct.p]===3)b.append(pieceEl(s,pvAct.e,{ghost:true}));}
    board.append(coords(b));}
  // ring menu (skill buttons next to the selected piece)
  const ring=h('div',{class:'gk-ring'});
  if(live&&selP!=null&&s.al[selP]&&!(S.mode==='cs')){
    const x=s.px[selP],y=s.py[selP],d=own(selP)?-1:1;
    // light squares around the piece (never destinations); the extra ring-2 squares cover corner pieces that need 3 buttons
    const cands=[[x,y-d],[x-1,y],[x+1,y],[x,y+d],[x+2,y-d],[x-2,y-d],[x+1,y-2*d],[x-1,y-2*d],[x+2,y+d],[x-2,y+d]].filter(([a,b])=>a>=0&&a<N&&b>=0&&b<N&&(a+b)%2===1);
    const addRing=(slot,label,icon,cls,onClick,active,extra)=>{const[ax,ay]=cands[slot]||cands[0];const p=pos(ax,ay);
      const b=h('button',{type:'button',class:'gk-rb kit-keep'+(cls?' '+cls:'')+(active?' on':''),style:{left:`calc(${p.c} * var(--cs) + var(--pad))`,top:`calc(${p.r} * var(--cs) + var(--pad))`},'aria-label':label,onclick:e=>{e.stopPropagation();onClick();}},h('span',{class:'gk-ric',html:icon}),h('small',null,label),extra?h('em',null,extra):null);K.targetMark(b);ring.append(b);return b;};
    if(draft){const pl=[0,2,2,2];for(let k=0;k<6;k++){const i=own(selP)*6+k;if(s.sk[i])pl[s.sk[i]]--;}
      for(let q=1;q<=3;q++){const a=legal.find(z=>z.t==='as'&&z.p===selP&&z.k===q);const b=addRing(q-1,SKJ[SKN[q]],ICON[SKN[q]],'sk'+q+(ts.current&&ts.current.t==='as'&&ts.current.p===selP&&ts.current.k===q?' kit-preview':''),()=>{if(a)ts.click(a);},false,`×${pl[q]}`);if(!a)b.disabled=true;}}
    else if(s.chain<0&&!s.swapped&&s.sk[selP]&&!s.us[selP]&&s.rules.pskills){
      const acts=legal.filter(a=>a.t==='ps'&&a.p===selP);
      if(acts.length){const k=s.sk[selP];
        addRing(0,SKJ[SKN[k]],ICON[SKN[k]],'sk'+k+(pvAct&&pvAct.t==='ps'&&k===2?' kit-preview':''),()=>{
          if(k===2){ts.click(acts[0]);return;}
          S.mode=S.mode==='ps'?null:'ps';ts.reset();ctxRef.refresh();},S.mode==='ps');}
      else{const k=s.sk[selP];const b=addRing(0,SKJ[SKN[k]],ICON[SKN[k]],'sk'+k,()=>{ADB.toast('今は使える対象・行き先がありません');},false,'対象なし');b.classList.add('dim');}}}
  // ----- note
  const note=h('div',{class:'gk-note','aria-live':'polite'});
  const pl=i=>ctx.players&&ctx.players[i]?ctx.players[i].name:'';
  if(pv&&pvAct)note.textContent='プレビュー: 同じ場所をもう一度タップで'+(pvAct.t==='as'?'決定':'実行')+(pvAct.c!=null?'(駒を捕獲)':'');
  else if(s.over)note.textContent=s.winner<0?'引き分け':`${pl(s.winner)}の勝ち`+({far:'(最奥列に到達)',all:'(全駒捕獲)',stuck:'(相手が動けない)',forfeit:''}[s.reason]||'');
  else if(draft)note.textContent=live?`ドラフト: 自分の駒をタップ → スキルを選んで割り当て(${s.dr[act]>=5?5:s.dr[act]}/5)`:'ドラフト中(相手が駒にスキルを割り当てています)';
  else if(live&&s.chain>=0)note.textContent='連続ジャンプ! 続けて飛び越えてください';
  else if(live&&s.swapped&&selP==null)note.textContent='入れ替えました。続けて駒を1手動かしてください(このターンは駒スキル不可)';
  else if(live&&S.mode==='cs')note.textContent={chrono:'復活させる駒(使用済みスキルを持つ駒)を選んでください',nox:S.picks.length?'入れ替える相手(もう1つの自分の駒)を選んでください':'入れ替える自分の駒を2つ選んでください',gear:'バリケードを置く空きマスを選んでください',sion:selP!=null?'後退する先を選んでください':'後退させる自分の駒を選んでください'}[s.chars[act]];
  else if(live&&selP!=null)note.textContent=S.mode==='ps'?`${SKJ[SKN[s.sk[selP]]]}の行き先/対象を選んでください`:'行き先の●をタップ(駒スキルは駒の隣のボタン)';
  else if(L&&L.t){note.textContent=lastDesc(s,L,pl);}
  const cpu=h('div',{class:'gk-cpu'});
  const wrap=h('div',{class:'gk-wrap'},board,ring);
  const el=h('div',{class:'g-checker'},wrap,note,cpu,legendEl(s));
  // ----- ctl: dock + cancel
  const ctl=h('div',{class:'g-checker gk-ctl'});
  if(!rp){
    if(s.rules.skills){const seat=me;const st=!s.csk[seat]?'used':(live&&act===seat&&!draft&&s.chain<0)?'ready':'disabled';
      const dock=K.skillDock({char:s.chars[seat],game:'checker',state:st,onClick:()=>onDock(seat)});K.targetMark(dock.btn);if(S.mode==='cs'&&st==='ready')dock.btn.classList.add('armed');ctl.append(h('div',{class:'gk-dkh'},'固有スキル(キャラのスキル・1試合1回)'),dock.el);}
    if(live&&(S.sel!=null&&s.chain<0||S.mode||ts.current!=null||S.picks.length))ctl.append(h('button',{type:'button',class:'btn sm kit-keep',onclick:()=>{S.sel=null;S.mode=null;S.picks=[];ts.reset();ctxRef.refresh();}},'選択をやめる'));}
  return{el,ctl};

  function onDock(seat){
    const c=ctxRef,st=c.s;if(c.act!==seat||!st.csk[seat])return;
    if(!M().legal(st).some(a=>a.t==='cs')){ADB.toast('今は使える対象がありません');return;}
    if(S.mode==='cs'){S.mode=null;S.sel=null;S.picks=[];ts.reset();c.refresh();return;}
    S.mode='cs';S.sel=null;S.picks=[];ts.reset();c.refresh();}
  function onCell(x,y,i){
    const c=ctxRef,st=c.s;if(c.act<0)return;ADB.snd&&ADB.snd.play('click');
    const k=cellKey(x,y);
    if(st.phase==='draft'){if(i>=0&&own(i)===c.act){S.sel=i;ts.reset();c.refresh();}return;}
    if(S.mode==='cs'){
      const ch=st.chars[c.act];
      if(ch==='chrono'){const a=M().legal(st).find(z=>z.t==='cs'&&z.p===i);if(a)ts.click(a);return;}
      if(ch==='nox'){if(i<0)return;
        if(S.picks.length===0){S.picks=[i];c.refresh();return;}
        if(S.picks[0]===i){S.picks=[];ts.reset();c.refresh();return;}
        const a=M().legal(st).find(z=>z.t==='cs'&&((z.p===S.picks[0]&&z.q===i)||(z.p===i&&z.q===S.picks[0])));if(a)ts.click(a);return;}
      if(ch==='gear'){const a=M().legal(st).find(z=>z.t==='cs'&&z.x===x&&z.y===y);if(a)ts.click(a);return;}
      if(ch==='sion'){
        if(i>=0&&own(i)===c.act&&M().legal(st).some(z=>z.t==='cs'&&z.p===i)){S.sel=i;ts.reset();c.refresh();return;}
        const a=M().legal(st).find(z=>z.t==='cs'&&z.p===S.sel&&z.x===x&&z.y===y);if(a)ts.click(a);return;}
      return;}
    // normal mode
    const a=S.sel!=null?dest.get(k):null;   // destination dot (for Push: the victim square works too)
    if(a){ts.click(a);return;}
    if(i>=0&&own(i)===c.act){if(st.chain>=0)return;S.sel=i;S.mode=null;ts.reset();c.refresh();return;}
  }
}
function lastDesc(s,L,pl){
  const who=pl(L.seat)+': ';
  if(L.t==='mv')return who+`${sq(L.from[0],L.from[1])}→${sq(L.to[0],L.to[1])}`+(L.caps&&L.caps.length?`(${L.caps.length}個捕獲)`:'');
  if(L.t==='ps'){if(L.k==='boost')return who+'ブースト!';if(L.k==='shield')return who+'シールド展開';if(L.k==='push')return who+'プッシュ!';}
  if(L.t==='cs')return who+{chrono:'スキル復活',nox:'駒を入れ替え',gear:'バリケード設置',sion:'後退'}[L.k];
  if(L.t==='as')return'';
  return'';}
function pieceEl(s,i,o){
  o=o||{};const ow=own(i);const sk=s.sk[i],used=s.us[i];
  const el=h('span',{class:'gk-pc o'+ow+(o.ghost?' ghost':'')+(o.pvCap?' pvcap':'')+(o.pvPush?' pvpush':'')+(o.shieldPv?' shieldpv':'')+(o.swapPv?' swappv':'')+(o.revPv?' revpv':'')+(s.sh[i]?' shielded':'')+(o.anim?' land':'')+(o.chain?' chain':'')});
  if(sk)el.append(h('i',{class:'gk-sk sk'+sk+(used?' used':''),html:ICON[SKN[sk]]}));
  else el.append(h('i',{class:'gk-mk'}));
  if(s.sh[i])el.append(h('b',{class:'gk-sh',html:ICON.shield}));
  return el;}
function legendEl(s){
  if(!s.rules.pskills)return h('div',{class:'gk-legend'});
  return h('div',{class:'gk-legend'},h('b',{class:'gk-lgh'},'駒スキル(駒の隣のボタン):'),['boost','shield','push'].map(k=>h('span',{class:'gk-lg'},h('i',{class:'gk-lgic sk'+(SKN.indexOf(k)),html:ICON[k]}),`${SKJ[k]}`)),h('span',{class:'gk-lg mut'},'赤い斜線=使用済み'));}
function summary(r){r=ADB.mods.checker.norm(r);return`${r.assign==='draft'?'ドラフト':'ランダム配分'} / 捕獲${r.must?'強制':'任意'} / 駒スキル${r.pskills?'ON':'OFF'} / キャラスキル${r.skills?'ON':'OFF'}`;}
function hud(s,seat){
  let al=0,rdy=0;for(let k=0;k<6;k++){const i=seat*6+k;if(s.al[i]){al++;if(s.sk[i]&&!s.us[i])rdy++;}}
  return{mana:null,lines:[seat===0?'● 青(丸い駒)':'⬢ 桃(六角の駒)',`駒 ${al}/6`,(s.rules.pskills?`駒スキル残 ${rdy}`:'')+(s.rules.skills?` / 固有${s.csk[seat]?'あり':'済'}`:'')]};}
function think(info,a,done){
  const root=document.querySelector('.g-checker');if(!root){done();return;}
  const s=info.s;const q=(x,y)=>root.querySelector(`.gk-sq[data-x="${x}"][data-y="${y}"]`);
  let src=null,tgt=null;
  if(a.t==='as'){const i=a.p;src=q(s.px[i],s.py[i]);tgt=src;}
  else if(a.t==='mv'||a.t==='ps'){src=q(s.px[a.p],s.py[a.p]);tgt=a.x!=null?q(a.x,a.y):src;}
  else if(a.k==='gear'){tgt=q(a.x,a.y);}
  else if(a.k==='sion'){src=q(s.px[a.p],s.py[a.p]);tgt=q(a.x,a.y);}
  else{tgt=q(s.px[a.p],s.py[a.p]);}
  const lbl=a.t==='ps'?SKJ[SKN[s.sk[a.p]]]+'を使おうとしています…':a.t==='cs'?ADB.skillOf(s.chars[info.seat],'checker')[0]+'を準備中…':'';
  const cp=root.querySelector('.gk-cpu');if(cp)cp.textContent=lbl;
  const all=[...root.querySelectorAll('.gk-sq.dark')];
  const cells=[];if(src&&src!==tgt)cells.push(src);for(let n=0;n<2&&all.length;n++){const c=all[Math.floor(Math.random()*all.length)];if(c!==tgt&&c!==src)cells.push(c);}
  K.cpuThink({cells,target:tgt||all[0],level:info.level,tier:info.tier,onDone:done});}
ADB.registerGame({id:'checker',ui:{summary,hud,render,think}});
})(window);
