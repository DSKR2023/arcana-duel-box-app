// ===== アルカナ・ペアーズ (pairs) : UI =====
// render(ctx) is rebuilt after every state change, so every animation is a CSS keyframe animation that is started with a NEGATIVE delay
// (= time already elapsed since this rev arrived). A re-render in the middle of an animation therefore continues it seamlessly.
// Previews (2-step confirm) never re-render, they only toggle classes in place.
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const KINDS=()=>ADB.mods.pairs.KINDS;
const U={};
const S={rev:-1,mode:null,sel:[],ctx:null,match:null,t0:0,dur:0,pkRev:-1,pkUntil:0,pkTimer:0,ts:null,sentRev:-1,sentAt:0,tok:0,thinkT:0,wdT:0};
const DUR={miss:1600,match:1000,trap:1700,flip:420,chrono:420};
// online guest: while the host's answer is still on its way, ignore further actions for the same state (double click / lag)
function submit(ctx,a){
  if(ctx.mode==='online'){const now=performance.now();if(S.sentRev===ctx.s.rev&&now-S.sentAt<2500)return;S.sentRev=ctx.s.rev;S.sentAt=now;}
  ctx.submit(a);}
const reduced=()=>K.reduced&&K.reduced();
const rcName=(s,i)=>`${((i/s.cols)|0)+1}行${i%s.cols+1}列`;
function ensureTs(){
  if(!S.ts)S.ts=K.twoStep({same:(a,b)=>a===b,onPreview:()=>markPreview(),onCancel:()=>markPreview(),
    onConfirm:i=>{const c=S.ctx;markPreview();if(c&&c.act>=0)submit(c,{t:'flip',i});}});
  S.ts.attach();return S.ts;}
function markPreview(){const ts=S.ts;document.querySelectorAll('.g-pairs .pc[data-pos]').forEach(e=>{const on=!!ts&&ts.isPreview(+e.dataset.pos)&&!S.mode;K.previewMark(e,on);});}
const faceEl=k=>{const d=KINDS()[k];return h('div',{class:'pc-face t-'+d.t},h('span',{class:'pf-num'},d.num),h('span',{class:'pf-g'},d.glyph),h('span',{class:'pf-nm'},d.name));};
const backEl=()=>h('div',{class:'pc-back'},h('span',{class:'pb-rune'},'✦'));
function needFor(s,mode){if(mode==='peek')return 2;const free=s.b.filter((c,i)=>c.st===0&&!s.up.includes(i)&&!s.pins.includes(i)).length;return Math.min(4,free);}
function phase(s){return s.up.length?'one':'start';}
function skillState(ctx,s,me){const M=ADB.mods.pairs;
  if(ctx.act<0||!s.rules.skills||s.over)return s.used[me]?'used':'disabled';
  if(s.used[me])return'used';const ch=s.chars[me];
  return M.check(s,ch==='gear'?{t:'skill',k:ch,cells:s.b.map((c,i)=>i).filter(i=>c_ok(s,i)&&!s.pins.includes(i)).slice(0,needFor(s,'gear'))}:{t:'skill',k:ch})?'disabled':'ready';}
const c_ok=(s,i)=>s.b[i].st===0&&!s.up.includes(i);

U.summary=r=>`${r.size===24?'4×6(24枚)':'4×5(20枚)'} / スキル${r.skills?'ON':'OFF'}`;
U.hud=(s,seat)=>{const l=[`${s.sc[seat]}点 / ${s.won[seat].length}組`];
  const hd=s.hand[seat].map(c=>c==='skip'?'⏳':'👁').join('');if(hd)l.push('スキルカード '+hd);
  if(s.rules.skills)l.push(s.used[seat]?'固有スキル:使用済み':'固有スキル:未使用');return{mana:null,lines:l};};

U.render=function(ctx){
  const s=ctx.s,rep=!!ctx.replay,M=ADB.mods.pairs,now=performance.now();
  const act=ctx.act,me=act>=0?act:(ctx.vs||0);
  const el=h('div',{class:'g-pairs'});
  el.style.setProperty('--rows',s.rows);
  if(!rep){
    S.ctx=ctx;ensureTs();
    // a new match (rematch, next game of a series): forget every piece of UI-only state. (window.__adb.match is a new object per game; read only)
    const mk=G.__adb&&G.__adb.match;
    if(mk!==S.match){S.match=mk;S.rev=-1;S.sentRev=-1;S.pkRev=-1;S.pkUntil=0;clearTimeout(S.pkTimer);}
    if(S.rev!==s.rev){S.rev=s.rev;S.mode=null;S.sel=[];S.ts.reset();S.t0=now;const L=s.last;
      S.dur=L?(L.t==='miss'?DUR.miss:L.t==='match'?DUR.match:L.t==='trap'?DUR.trap:L.t==='chrono'?DUR.chrono:L.t==='flip'?DUR.flip:600):0;
      if(s.pk&&s.pk.rev===s.rev)startPeek(ctx,s);}
  }
  const elapsed=rep?1e9:now-S.t0,L=s.last||{};
  const fresh=!rep&&elapsed<S.dur;
  const pkShow=!rep&&s.pk&&s.pk.rev===S.pkRev&&now<S.pkUntil;
  const grid=h('div',{class:'pc-board'});
  const moved={};if(fresh&&L.t==='trap')(L.moves||[]).forEach(m=>{moved[m.u]=m;});
  const missPos={};if(fresh&&L.t==='miss')L.cells.forEach((c,x)=>{missPos[c.pos]={k:c.k,first:x===0};});
  const takePos={};if(fresh&&L.t==='match')L.cells.forEach(c=>{takePos[c.pos]=c.k;});
  const sel=S.mode?S.sel:[];
  const targetable=i=>act>=0&&!rep&&c_ok(s,i)&&(S.mode!=='gear'||!s.pins.includes(i));
  for(let i=0;i<s.b.length;i++){
    const c=s.b[i];const b=h('button',{type:'button',class:'pc','data-pos':i,'aria-label':rcName(s,i)});
    const inner=h('div',{class:'pc-in'});
    const delay=ms=>`${-Math.round(elapsed)+(ms||0)}ms`;
    let kind=null,cls='';
    if(c.st===2){
      if(takePos[i]!=null){kind=takePos[i];cls=' take up';inner.style.animationDelay=delay();b.style.animationDelay=delay();}
      else if(fresh&&L.t==='trap'&&L.pos===i){kind=0;cls=' trapgone up';inner.style.animationDelay=delay();b.style.animationDelay=delay();}
      else{cls=' gone';b.disabled=true;}
    }else if(c.st===1){kind=c.k;cls=' up'+(fresh&&L.t==='flip'&&L.pos===i?' flipin':'');if(cls.includes('flipin'))inner.style.animationDelay=delay();}
    else if(missPos[i]){kind=missPos[i].k;cls=' rev';inner.style.setProperty('--r0',missPos[i].first?'180deg':'0deg');inner.style.animationDelay=delay();}
    else if(rep&&c.k!=null&&s.rev>0){kind=c.k;cls=' dim';}   // not on the first frame: a guest's frame 0 is a placeholder deal
    if(fresh&&L.t==='chrono'&&L.pos===i){cls+=' unflip';inner.style.animationDelay=delay();}
    // peek / sion flash (only the owner's view has pk at all)
    if(pkShow&&s.pk.faces&&s.pk.cells.includes(i)){kind=s.pk.faces[s.pk.cells.indexOf(i)];cls+=' peek up';}
    if(moved[c.u]){const m=moved[c.u],fx=m.from%s.cols,fy=(m.from/s.cols)|0,tx=m.to%s.cols,ty=(m.to/s.cols)|0;
      cls+=' mv';b.style.setProperty('--dx',`calc(${fx-tx} * (var(--cw) + var(--g)))`);b.style.setProperty('--dy',`calc(${fy-ty} * (var(--ch) + var(--g)))`);b.style.animationDelay=delay(700);}
    if(fresh&&L.t==='trap'&&L.zone&&L.zone.includes(i)){cls+=' zone';b.style.setProperty('--zd',delay());}
    if(c.st===0&&s.pins.includes(i))cls+=' pin';
    if(sel.includes(i))cls+=' selected';
    if(!rep&&S.mode&&targetable(i))cls+=' tgt';
    b.className='pc'+cls;
    inner.append(backEl());if(kind!=null)inner.append(faceEl(kind));else inner.append(h('div',{class:'pc-face'}));
    b.append(inner);
    if(cls.includes(' pin'))b.append(h('span',{class:'pc-pin'},'📌'));
    if(c.st===2&&!takePos[i]&&!(fresh&&L.t==='trap'&&L.pos===i))b.setAttribute('aria-hidden','true');
    if(!rep&&c.st!==2){K.targetMark(b);
      if(ctx.act>=0&&!S.mode&&S.ts.isPreview(i))K.previewMark(b,true);
      if(sel.includes(i)&&sel.length===needFor(s,S.mode))K.previewMark(b,true);   // "click again to confirm" only once the selection is complete
      if(c_ok(s,i))b.addEventListener('click',()=>onCell(ctx,s,i));}
    grid.append(b);}
  // right click / long press cancels a skill-card or lock-pin selection too
  if(!rep)grid.addEventListener('contextmenu',e=>{e.preventDefault();if(S.mode){S.mode=null;S.sel=[];ctx.refresh();}});
  el.append(grid);
  // ---------- controls ----------
  const ctl=h('div',{class:'g-pairs-ctl col',style:{alignItems:'center'}});
  if(!rep){
    const ph=phase(s);let msg='';
    if(s.over)msg='ゲーム終了';
    else if(act<0)msg=ctx.mode==='online'?'相手の番です…':'CPUの番です…';
    else if(S.mode==='gear')msg=`ロックピンを打つマスを選んでください(${S.sel.length}/${needFor(s,'gear')})`;
    else if(S.mode==='peek')msg=`透視する2枚を選んでください(${S.sel.length}/2)`;
    else msg=ph==='one'?'2枚目をめくってください(同じカードをもう一度クリックで確定)':'1枚目をめくってください(同じカードをもう一度クリックで確定)';
    if(ctx.mode==='local'&&!s.over&&act>=0)msg=ctx.players[act].name+':'+msg;
    ctl.append(h('div',{class:'pc-msg kit-keep'},msg));
    if(s.skipBy>=0&&!s.over)ctl.append(h('div',{class:'pc-note kit-keep'},`⏳ ${ctx.players[s.skipBy].name}の「時の砂」:ミスで手番が終わるとき、相手の番を1回飛ばします`));
    if(L.t==='nox'&&fresh)ctl.append(h('div',{class:'pc-note kit-keep'},'ペア強奪:1点を奪いました'));
    if((L.t==='sion'||L.t==='peekcard')&&!L.cells&&!s.over)ctl.append(h('div',{class:'pc-note kit-keep'},'👁 相手が透視を使いました(どこを見たかは分かりません)'));
    if(S.mode){
      const need=S.mode==='peek'?2:needFor(s,'gear');
      ctl.append(h('div',{class:'row kit-keep',style:{justifyContent:'center'}},
        h('button',{class:'btn pri',disabled:S.sel.length!==need,onclick:()=>confirmMode(ctx,s)},'決定'),
        h('button',{class:'btn',onclick:()=>{S.mode=null;S.sel=[];ctx.refresh();}},'選び直す/やめる')));
    }
    // skill cards of the player who acts here
    const hand=s.hand[me]||[];
    if(hand.length){const row=h('div',{class:'pc-hand row kit-keep',style:{justifyContent:'center'}});
      hand.forEach(c=>{const fresh1=s.got&&s.got[c]>=s.turnNo;const ok=act>=0&&ph==='start'&&!s.over&&!S.mode&&!fresh1&&!(c==='skip'&&s.skipBy===me);
        row.append(h('button',{class:'btn sm pc-card',disabled:!ok,title:c==='skip'?'相手の次の番を1回スキップ':'好きな2枚を1秒だけ透視(自分だけ)',
          onclick:()=>{ADB.snd.play('click');if(c==='skip')submit(ctx,{t:'card',c:'skip'});else{S.mode='peek';S.sel=[];S.ts.reset();ctx.refresh();}}},(c==='skip'?'⏳ 時の砂(相手の番スキップ)':'👁 千里眼カード(2枚を1秒透視)')+(fresh1?'・次の番から':'')));});
      ctl.append(row);}
    if(s.rules.skills){
      const st=skillState(ctx,s,me),ch=s.chars[me];
      const dock=K.skillDock({char:ch,game:'pairs',state:st,onClick(){ADB.snd.play('click');
        if(ch==='gear'){S.mode='gear';S.sel=[];S.ts.reset();ctx.refresh();}else submit(ctx,{t:'skill',k:ch});}});
      dock.el.classList.add('kit-keep');ctl.append(dock.el);
      if(st==='disabled'&&act>=0&&!s.used[me]){const why=ch==='chrono'?'1枚目をめくった後に使えます':ch==='nox'?'相手が直前の番にペアを揃えたときに使えます':ch==='gear'?(s.tl?'':'罠はもう残っていません'):'';if(why)ctl.append(h('div',{class:'mut kit-keep'},why));}
    }
  }
  return{el,ctl};};

function onCell(ctx,s,i){
  if(ctx.act<0||s.over)return;
  if(S.mode){const need=S.mode==='peek'?2:needFor(s,'gear');
    if(S.mode==='gear'&&s.pins.includes(i)){ADB.toast('そのマスはすでにロック済みです');return;}
    const at=S.sel.indexOf(i);
    if(at>=0){if(S.sel.length===need){confirmMode(ctx,s);return;}S.sel.splice(at,1);}
    else if(S.sel.length<need)S.sel.push(i);else{ADB.toast('選べるのは'+need+'枚までです。「選び直す」で変更できます');return;}
    ADB.snd.play('click');ctx.refresh();return;}
  ADB.snd.play('click');S.ts.click(i);}
function confirmMode(ctx,s){const need=S.mode==='peek'?2:needFor(s,'gear');if(S.sel.length!==need)return;
  const cells=S.sel.slice(),mode=S.mode;S.mode=null;S.sel=[];
  submit(ctx,mode==='peek'?{t:'card',c:'peek',cells}:{t:'skill',k:'gear',cells});}
// show the secret flash after the hot-seat cover has been dismissed
function startPeek(ctx,s){S.pkRev=s.pk.rev;S.pkUntil=0;clearTimeout(S.pkTimer);
  const go=()=>{if(S.rev!==s.rev)return;if(document.querySelector('.cover')){S.pkTimer=setTimeout(go,250);return;}
    S.pkUntil=performance.now()+s.pk.ms;ctx.refresh();S.pkTimer=setTimeout(()=>{if(S.pkRev===s.pk.rev)ctx.refresh();},s.pk.ms+30);};
  S.pkTimer=setTimeout(go,40);}

// CPU ghost cursor. The next CPU move waits until the reveal animation of the previous move is over (so a human sees every shuffle).
// Guards: a think that was superseded (pause + resume, new state) must never commit its old action (the shell would forfeit the CPU),
// and a watchdog commits even when requestAnimationFrame is frozen (hidden tab), so the CPU cannot be made to lose on time.
U.think=function(info,a,done){
  const root=document.querySelector('.g-pairs');if(!root){done();return;}
  const tok=++S.tok,rev=info.s.rev;clearTimeout(S.thinkT);clearTimeout(S.wdT);
  const stale=()=>tok!==S.tok||S.rev!==rev||!!(G.__adb&&G.__adb.paused);
  let fired=false;const finish=()=>{if(fired||stale())return;fired=true;clearTimeout(S.wdT);done();};
  const cells=[...root.querySelectorAll('.pc[data-pos]')].filter(e=>!e.classList.contains('gone')&&!e.classList.contains('take')&&!e.classList.contains('trapgone'));
  const byPos=i=>cells.find(e=>+e.dataset.pos===i);
  const second=info.s&&info.s.up&&info.s.up.length===1;
  let target=null,o={};
  // a peek card must not show where the CPU looks, so its cursor only goes to the board
  if(a.t==='flip')target=byPos(a.i);else if(a.t==='skill'&&a.cells)target=byPos(a.cells[0]);
  if(!target)target=root.querySelector('.pc-board')||root;
  if(second&&a.t==='flip'){o.minMs=650;o.maxMs=1250;}
  const wait=Math.max(0,S.t0+S.dur-performance.now());
  const go=()=>{if(stale())return;K.cpuThink(Object.assign({cells:cells.filter(e=>e!==target),target,level:info.level,onDone:finish},o));};
  S.thinkT=setTimeout(go,wait);
  S.wdT=setTimeout(()=>{if(!stale()){K.cancelThink();finish();}},wait+4500);};
ADB.registerGame({id:'pairs',ui:U});
})(window);
