// ===== ブラフ・ジョーカー (bluff) : UI =====
// Layout: opponent hand (backs + hesitation aura) / table (offered card, result) / my hand (faces) ; controls: 信じる・ダウト! + skill dock.
// Animations are CSS keyframes started with a negative delay, so re-rendering in the middle keeps them running (same technique as ui_pairs.js).
// The hesitation aura (spec 5.3) travels as a volatile aux message {h:slot,a:seconds}: it carries a position and a time, never a card identity.
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const U={};
const S={rev:-1,match:null,t0:0,dur:0,ts:null,ctx:null,hover:null,hoverIv:0,raf:0,sentRev:-1,sentAt:0,tok:0,timers:[]};
const H=K.hesitation({count:4,secToFull:3,decay:.4});
const DUR={round:1800,believe:1200,offer:600,chrono:700,sion:1200,nox:900,gear:900};
const Mb=()=>ADB.mods.bluff;
// online guest: while the host's answer is still on its way, ignore further actions for the same state (double click / lag)
function submit(c,a){
  if(c.mode==='online'){const now=performance.now();if(S.sentRev===c.s.rev&&now-S.sentAt<2500)return;S.sentRev=c.s.rev;S.sentAt=now;}
  c.submit(a);}
function ensureTs(){if(!S.ts)S.ts=K.twoStep({same:(a,b)=>a===b,onPreview:t=>{markPreview();hoverTouch(t);},onCancel:()=>{markPreview();hoverTouch(null);},
  onConfirm:t=>{const c=S.ctx;markPreview();hoverTouch(null);if(!c||c.act<0)return;
    if(typeof t==='number')submit(c,{t:'offer',i:t});else if(t==='believe')submit(c,{t:'believe'});else if(t==='doubt')submit(c,{t:'doubt'});}});
  S.ts.attach();return S.ts;}
function markPreview(){const ts=S.ts;document.querySelectorAll('.g-bluff [data-bf],.g-bluff-ctl [data-bf]').forEach(e=>{const v=e.dataset.bf;const t=/^\d+$/.test(v)?+v:v;K.previewMark(e,!!ts&&ts.isPreview(t));});}
// --- hesitation: local side. Mouse hover and (on touch devices) the previewed card feed the same gauge ---
function hoverTouch(t){if(!K.coarse())return;setHover(typeof t==='number'?t:null);}
function setHover(i){if(S.hover===i)return;S.hover=i;H.hover(i);sendAura();
  if(i!=null&&!S.hoverIv)S.hoverIv=setInterval(()=>{if(!document.querySelector('.g-bluff .bf-hc.can'))setHover(null);   // the board went away under the cursor
    if(S.hover==null){clearInterval(S.hoverIv);S.hoverIv=0;return;}sendAura();},150);
  if(i==null&&S.hoverIv){clearInterval(S.hoverIv);S.hoverIv=0;}}
function sendAura(){const c=S.ctx;if(c&&c.aux&&c.mode==='online')c.aux(H.payload());}
U.onAux=p=>{H.receive(p);};
function paintLoop(){cancelAnimationFrame(S.raf);const f=()=>{const els=[...document.querySelectorAll('.g-bluff .bf-oc')];if(!els.length){S.raf=0;return;}H.paint(els);S.raf=requestAnimationFrame(f);};S.raf=requestAnimationFrame(f);}

const cardFace=c=>c==='J'?h('div',{class:'bf-face bf-j'},h('span',{class:'bf-fg'},'🃏'),h('span',{class:'bf-ft'},'JOKER')):h('div',{class:'bf-face bf-s'},h('span',{class:'bf-fg'},'🛡️'),h('span',{class:'bf-ft'},'SAFE'));
const cardBack=()=>h('div',{class:'bf-back'},h('span',{class:'bf-rune'},'?'));
const hearts=n=>'♥'.repeat(Math.max(0,n))+'♡'.repeat(Math.max(0,2-Math.max(0,n)));

U.summary=r=>`CPU表情${r.tells?'ON':'OFF'} / スキル${r.skills?'ON':'OFF'}`;
U.hud=(s,seat)=>{const l=[`ライフ ${hearts(2-s.loss[seat])}`,`セーフ残り ${s.pub[seat]}枚`];if(s.rules.skills)l.push(s.used[seat]?'固有スキル:使用済み':'固有スキル:未使用');return{mana:null,lines:l};};

function resultText(s,ctx){const L=s.last;if(!L)return null;const nm=sd=>(ctx.players&&ctx.players[sd]?ctx.players[sd].name:'P'+(sd+1));
  if(L.t==='round'){const w=1-L.loser;
    const k=L.kind==='jaccept'?`${nm(L.loser)}は ジョーカーを信じて受け取ってしまった!`:L.kind==='jdoubt'?`ダウト成功! ジョーカーでした。${nm(L.from)}の嘘が見破られた!`:`ダウト失敗…セーフカードでした。${nm(L.loser)}が誤ってダウト!`;
    return{cls:L.kind==='jdoubt'?'ok':'ng',head:k,sub:`${nm(L.loser)}が1敗(ライフ ${hearts(2-L.loss[L.loser])})`+(s.over?'  ― 決着!':'  次のラウンドは'+nm(L.loser)+'から提示')};}
  if(L.t==='chrono')return{cls:'idle',head:`巻き戻し! ${nm(L.from)}は別のカードで言い直してください`,sub:'戻されたカードは今回は出せません'};
  if(L.t==='believe')return{cls:'ok',head:`セーフカードでした。${nm(L.seat)}は受け取り、今度は${nm(L.seat)}が提示します`,sub:ctx.act===L.seat?'手札から1枚を選んで差し出してください':''};
  return null;}

U.render=function(ctx){
  const s=ctx.s,rep=!!ctx.replay,now=performance.now();
  const act=ctx.act,me=act>=0?act:(ctx.vs||0),op=1-me;
  const el=h('div',{class:'g-bluff'});
  if(!rep){S.ctx=ctx;ensureTs();
    // a new match: forget every piece of UI-only state (window.__adb.match is a new object per game; read only)
    const mk=G.__adb&&G.__adb.match;if(mk!==S.match){S.match=mk;S.rev=-1;S.sentRev=-1;H.reset();setHover(null);}
    if(S.rev!==s.rev){const L=s.last;S.rev=s.rev;S.t0=now;S.dur=L?(DUR[L.t]||600):0;S.ts.reset();
      if(L&&(L.t==='round'||L.t==='sion'||L.t==='believe'||L.t==='chrono'))H.reset();   // the hand layout changed: old auras would point at the wrong cards
      if(S.hover!=null&&(act<0||s.phase!=='offer'))setHover(null);}
    if(!S.raf)paintLoop();}
  const elapsed=rep?1e9:now-S.t0,L=s.last||{},fresh=!rep&&elapsed<S.dur;
  const dl=ms=>`${-Math.round(elapsed)+(ms||0)}ms`;
  const hidden0=rep&&s.rev===0;   // replay frame 0 on a guest is a placeholder deal: show only backs
  const canOffer=act>=0&&!rep&&s.phase==='offer'&&!s.over;
  // ----- opponent hand (backs, aura) -----
  const oh=h('div',{class:'bf-row bf-opp'+(fresh&&L.t==='sion'&&L.seat===op?' shuf':'')});
  // while a card is on the table, keep an empty slot where it came from (so the hesitation aura stays on the right positions)
  const withGap=sd=>{const a=s.hand[sd].slice();if(s.off&&s.off.from===sd&&Number.isInteger(s.off.slot))a.splice(s.off.slot,0,null);return a;};
  const banned=(sd,i)=>!!(s.ban&&s.ban.seat===sd&&s.ban.i===i);
  withGap(op).forEach((c,i)=>{if(c===null){oh.append(h('div',{class:'bf-oc bf-card bf-gap','data-i':i,'aria-label':'差し出したカードの位置'}));return;}
    const show=rep&&!hidden0&&c!=='?';const d=h('div',{class:'bf-oc bf-card','data-i':i},show?cardFace(c):cardBack());if(show)d.classList.add('dim');
    if(banned(op,i))d.append(h('span',{class:'bf-ret'},'⏪ 戻し'));
    if(fresh&&L.t==='sion'&&L.seat===op){d.style.animationDelay=dl(i*30);}oh.append(d);});
  const tell=s.tell&&s.tell.seat===op&&s.phase==='respond'?h('div',{class:'bf-tell'},s.tell.e):null;
  const opBox=h('div',{class:'bf-side'},h('div',{class:'bf-who'},h('span',null,ctx.players&&ctx.players[op]?ctx.players[op].name:'相手'),h('span',{class:'bf-hearts'},hearts(2-s.loss[op])),h('span',{class:'bf-taken'},`受け取り済み ${s.taken[op]}`)),oh,tell);
  // ----- table -----
  const tbl=h('div',{class:'bf-table'});
  tbl.append(h('div',{class:'bf-round'},`ラウンド ${s.round}`+(s.seal?'  🔒ダウト封印中':'')));
  tbl.append(h('div',{class:'bf-lifebar'},[[me,'あなた'],[op,'相手']].map(([sd,lb])=>h('span',{class:'lf'},lb,h('span',{class:'bf-hearts'},hearts(2-s.loss[sd])),h('small',null,`受取${s.taken[sd]}`)))));
  const slot=h('div',{class:'bf-slot'});
  const res=resultText(s,ctx);   // stays on screen until the next action (it must survive the hot-seat cover)
  if(s.off){
    const mine=s.off.from===me;const c=h('div',{class:'bf-card bf-offer'+(mine?' mine':'')+(fresh&&L.t==='offer'?' slide':'')+(s.off.from===op?' fromop':'')},mine||rep&&s.off.c!=='?'?cardFace(s.off.c):cardBack());
    if(fresh&&L.t==='offer')c.style.animationDelay=dl();
    slot.append(c,h('div',{class:'bf-decl'},'「これはセーフ」'));
    if(s.nx&&(s.nx.seat===me||rep)&&s.nx.r){const r=s.nx.r;slot.append(h('div',{class:'bf-nox '+(r==='J'?'j':r==='S'?'s':'u')},r==='J'?'👁 透視成功:ジョーカー!':r==='S'?'👁 透視成功:セーフ':'👁 透視失敗:霧で見えなかった…'));}
    else if(s.nx&&s.nx.hid)slot.append(h('div',{class:'bf-nox u'},'👁 相手が透視を使用'));
  }else if(res&&L.card){
    const c=h('div',{class:'bf-card bf-reveal'},cardFace(L.card));c.style.animationDelay=dl();slot.append(c);
  }
  tbl.append(slot);
  if(res)tbl.append(h('div',{class:'bf-res '+res.cls},h('b',null,res.head),res.sub?h('span',null,res.sub):null));
  else tbl.append(h('div',{class:'bf-res idle'},s.over?'ゲーム終了':s.phase==='offer'?(s.turn===me?'手札から1枚を選んで差し出します':(ctx.players?ctx.players[s.turn].name:'相手')+'が考えています…'):s.turn===me?'「信じる」か「ダウト!」を選んでください':(ctx.players?ctx.players[s.turn].name:'相手')+'の判断を待っています…'));
  // ----- my hand -----
  const mh=h('div',{class:'bf-row bf-mine'+(fresh&&L.t==='sion'&&L.seat===me?' shuf':'')});
  s.hand[me].forEach((c,i)=>{if(hidden0)c='?';const back=banned(me,i),can=canOffer&&!back;
    const d=h('button',{type:'button',class:'bf-card bf-hc'+(can?' can':'')+(back?' banned':''),'data-i':i,'aria-label':`手札${i+1}番目 `+(c==='J'?'ジョーカー':c==='S'?'セーフ':'不明')+(back?'(戻されたカード)':'')},c==='?'?cardBack():cardFace(c));
    if(back)d.append(h('span',{class:'bf-ret'},'⏪ 今回不可'));
    if(fresh&&L.t==='sion'&&L.seat===me)d.style.animationDelay=dl(i*30);
    if(can){d.dataset.bf=i;K.targetMark(d);if(S.ts.isPreview(i))K.previewMark(d,true);
      d.addEventListener('click',()=>{ADB.snd.play('click');S.ts.click(i);});
      d.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')setHover(i);});d.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')setHover(null);});}
    else d.disabled=true;
    mh.append(d);});
  const meBox=h('div',{class:'bf-side me'},mh,h('div',{class:'bf-who'},h('span',null,ctx.players&&ctx.players[me]?ctx.players[me].name:'あなた'),h('span',{class:'bf-hearts'},hearts(2-s.loss[me])),h('span',{class:'bf-taken'},`受け取り済み ${s.taken[me]}`)));
  el.append(opBox,tbl,meBox);
  // ----- controls -----
  const ctl=h('div',{class:'g-bluff-ctl col',style:{alignItems:'center'}});
  if(!rep){
    const respond=act>=0&&s.phase==='respond'&&!s.over;
    if(respond){const row=h('div',{class:'row bf-resp kit-keep',style:{justifyContent:'center'}});
      const mk=(t,label,cls,dis)=>{const b=h('button',{type:'button',class:'btn bf-btn '+cls,'data-bf':t,disabled:dis,onclick:()=>{ADB.snd.play('click');S.ts.click(t);}},label);if(!dis){K.targetMark(b);if(S.ts.isPreview(t))K.previewMark(b,true);}return b;};
      row.append(mk('believe','信じる(受け取る)','bf-believe',false),mk('doubt',s.seal?'🔒 ダウト不可':'ダウト!','bf-doubt',!!s.seal));
      ctl.append(row);
      ctl.append(h('div',{class:'mut kit-keep'},'1回目のクリックでプレビュー、同じボタンをもう一度で確定'));}
    if(s.rules.skills){const ch=s.chars[me];let st='disabled';
      if(s.used[me])st='used';else if(act>=0&&!s.over&&!Mb().check(s,{t:'skill',k:ch}))st='ready';
      const dock=K.skillDock({char:ch,game:'bluff',state:st,onClick(){ADB.snd.play('click');submit(ctx,{t:'skill',k:ch});}});dock.el.classList.add('kit-keep');ctl.append(dock.el);
      if(st==='disabled'&&act>=0&&!s.used[me]){const why=ch==='gear'?(s.phase==='offer'?(s.pub[me]>Mb().GEAR_MAXA?`手札のセーフが${Mb().GEAR_MAXA}枚以下のときに使えます`:''):'自分が提示するときに使えます'):ch==='sion'?(s.ban?'言い直しの間は使えません':'自分が提示する前に使えます'):ch==='chrono'&&s.phase==='respond'?'相手に言い直せるカードが残っていません':'相手の提示に応じる前に使えます';
        if(why)ctl.append(h('div',{class:'mut kit-keep'},why));}}
    if(ctx.mode==='online')ctl.append(h('div',{class:'mut kit-keep'},'相手の手札の淡いオーラ=カーソルで迷っているカード(中身は分かりません)'));
  }
  return{el,ctl};};

// ---------- CPU ghost cursor + fake hesitation ----------
// Guards: a superseded think (pause + resume, new state) must never commit its old action (the shell would forfeit the CPU),
// and a watchdog commits even when requestAnimationFrame is frozen (hidden tab) so the CPU cannot be made to lose on time.
U.think=function(info,a,done){
  const root=document.querySelector('.g-bluff');if(!root){done();return;}
  const tok=++S.tok,rev=info.s.rev;S.timers.forEach(clearTimeout);S.timers=[];
  const later=(f,ms)=>S.timers.push(setTimeout(()=>{if(!stale())f();},ms));
  const stale=()=>tok!==S.tok||S.rev!==rev||!!(G.__adb&&G.__adb.paused);
  let fired=false;const finish=()=>{if(fired||stale())return;fired=true;done();};
  const oc=[...root.querySelectorAll('.bf-oc')];
  const s=info.s,tier=info.tier;
  const wait=Math.max(0,S.t0+S.dur-performance.now());
  const go=()=>{
    let target=null,cells=oc;
    if(a.t==='offer'&&oc.length){target=oc[a.i]||oc[0];
      // aura profile: EASY is honest (long on the joker), NORMAL half, HARD random decoys
      const mineHand=s.hand[info.seat],jSlot=mineHand.indexOf('J'),isJ=mineHand[a.i]==='J';
      const T=1.0;let hi=a.i;
      if(tier==='easy')hi=isJ?jSlot:Math.floor(Math.random()*oc.length);
      else if(tier==='normal')hi=Math.random()<.5?a.i:Math.floor(Math.random()*oc.length);
      else hi=Math.floor(Math.random()*oc.length);
      const lo=Math.floor(Math.random()*oc.length);
      later(()=>H.simulate(lo,1.2),150);later(()=>H.simulate(hi,tier==='hard'?2.2:2.6),500);later(()=>H.simulate(a.i,tier==='easy'?(isJ?2.8:.4):1.6),900);
    }else{target=root.querySelector('.bf-slot')||root;cells=[];}
    // think time never depends on which card is chosen
    K.cpuThink({cells:cells.filter(e=>e!==target),target,level:info.level,minMs:a.t==='offer'?null:700,maxMs:a.t==='offer'?null:1500,onDone:finish});};
  later(go,wait);
  later(()=>{K.cancelThink();finish();},wait+4500);};
ADB.registerGame({id:'bluff',ui:U});
})(window);
