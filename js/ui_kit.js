// ===== ADB.ui.kit : shared UI kit for the newer games (see dev_docs/GAME_API.md) =====
//   skillDock      the skill button(s) placed directly under the player's own board, centred            (spec 1.1)
//   twoStep        "preview -> click the same place again to confirm -> right-click / blank to cancel"    (spec 1.1)
//   cpuThink       the CPU's ghost cursor wanders over 1-2 candidate cells before it decides             (spec 2.2)
//   panic          switch a seat's portrait to the "panic" pose while it is losing                      (spec 2.2)
//   keys / defineKeys / keyConfigModal / mouseFollow   keyboard controls with a key-config table saved in the store (spec 1.1)
//   touchPad       on-screen buttons that feed the same key helper (phones)
//   hesitation     opponent "hesitation aura" (hover-time gauge) for the bluff game                      (spec 5.3)
//   inputQueue     tiny FIFO for click / tap input of real-time games
// Nothing here knows about any particular game. Every helper is optional.
(function(G){
const ADB=G.ADB,h=ADB.h,store=ADB.store;const K=ADB.ui.kit={};
const reduced=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return false;}};
const coarse=()=>{try{return matchMedia('(hover: none)').matches||matchMedia('(pointer: coarse)').matches;}catch(e){return false;}};
K.reduced=reduced;K.coarse=coarse;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// ---------- settings that the kit owns ----------
K.twoStepOn=()=>store.get('twoStep',true)!==false;
K.setTwoStep=v=>store.set('twoStep',!!v);
K.mouseFollow={get:()=>!!store.get('mouseFollow',false),set:v=>store.set('mouseFollow',!!v)};

// ---------- (a) skill dock ----------
// o: {char, game, state:'ready'|'used'|'cooling'|'disabled', cd:0..1 (remaining fraction while cooling), key:'Space' (hint), label, onClick}
// returns {el, btn, set(patch)}.  Put `el` right under the board of the player who owns the skill (centred); the dock is a normal block, not fixed.
// the skill explanation: its own labelled box so it cannot be mistaken for ordinary text. skillNote(name, text, [steps...])
K.skillNote=function(name,text,steps,cls){return h('div',{class:'skillnote '+(cls||'')},h('div',{class:'sn-h'},h('span',{class:'sn-ic','aria-hidden':'true'},'💡'),h('b',null,'スキルの説明'),name?h('span',{class:'sn-nm'},'「'+name+'」'):null),
  text?h('div',{class:'sn-t'},text):null,steps&&steps.length?h('ol',{class:'sn-s'},steps.map(x=>h('li',null,x))):null);};
K.skillDock=function(o){
  const sk=ADB.skillOf(o.char,o.game);
  const name=h('span',{class:'ks-name'},o.label||sk[0]),st=h('span',{class:'ks-state'}),key=h('span',{class:'ks-key'},o.key?keyName(o.key):'');
  const btn=h('button',{type:'button',class:'kit-skill','aria-label':'スキル:'+sk[0],onclick:()=>{if(btn.disabled)return;o.onClick&&o.onClick();}},name,st,key);
  const desc=K.skillNote(sk[0],sk[1],null,'kit-skill-desc');
  const el=h('div',{class:'kit-dock'},btn,desc);
  const TXT={ready:'使える',used:'使用済み',cooling:'冷却中',disabled:'今は使えません'};
  const set=p=>{Object.assign(o,p);const s=o.state||'ready';el.dataset.state=s;btn.disabled=s!=='ready';st.textContent=TXT[s]||'';
    btn.style.setProperty('--cd',String(clamp(o.cd==null?0:o.cd,0,1)));if(p&&p.key!==undefined)key.textContent=p.key?keyName(p.key):'';};
  set({});return{el,btn,set,name:sk[0]};
};

// ---------- (b) two-step confirm ----------
// const ts=kit.twoStep({onPreview(t){...},onConfirm(t){...},onCancel(){...},same:(a,b)=>a===b})
//   ts.click(target)  -> 'preview' (first click, or a different target) | 'confirm' (same target again; calls onConfirm)
//   ts.cancel()       -> true if something was pending.   ts.current / ts.isPreview(t) for drawing the translucent preview.
//   ts.attach()       -> make a right-click, a long-press, or a click on blank space (anything not inside [data-kit-target] / .kit-keep) cancel. Call ts.detach() on unmount.
// When the player turned the 2-step preview OFF in the settings, click() confirms at once.
K.twoStep=function(o){
  let cur=null,lp=null,skipClick=false,att=false;
  const same=o.same||((a,b)=>JSON.stringify(a)===JSON.stringify(b));
  const T={
    get current(){return cur;},
    isPreview(t){return cur!=null&&same(cur,t);},
    click(t){
      if(!K.twoStepOn()){cur=null;bar(false);o.onConfirm&&o.onConfirm(t);return'confirm';}
      if(cur!=null&&same(cur,t)){const c=cur;cur=null;bar(false);o.onConfirm&&o.onConfirm(c);return'confirm';}
      cur=t;bar(true);o.onPreview&&o.onPreview(t);return'preview';},
    cancel(){if(cur==null)return false;cur=null;bar(false);o.onCancel&&o.onCancel();return true;},
    reset(){cur=null;bar(false);},
    attach(){if(att)return;att=true;
      document.addEventListener('contextmenu',onCtx,true);document.addEventListener('click',onClick,true);
      document.addEventListener('pointerdown',onDown,true);document.addEventListener('pointerup',onUp,true);document.addEventListener('pointercancel',onUp,true);},
    detach(){bar(false);if(!att)return;att=false;clearTimeout(lp);
      document.removeEventListener('contextmenu',onCtx,true);document.removeEventListener('click',onClick,true);
      document.removeEventListener('pointerdown',onDown,true);document.removeEventListener('pointerup',onUp,true);document.removeEventListener('pointercancel',onUp,true);}};
  // Muse review: a big "確定 / やめる" bar while a preview is pending (the small "もう一度で確定" caption alone looked like lag)
  let barEl=null,barTimer=0;
  function bar(on){
    if(!on){if(barEl){barEl.remove();barEl=null;}clearInterval(barTimer);barTimer=0;return;}
    if(barEl)return;
    barEl=h('div',{class:'kit-confirmbar kit-keep',role:'group','aria-label':'確定の確認'},
      h('span',{class:'kcb-msg'},'この場所でよいですか?'),
      h('button',{type:'button',class:'btn pri kcb-ok kit-keep',onclick:e=>{e.stopPropagation();if(cur!=null)T.click(cur);}},'✔ 確定'),
      h('button',{type:'button',class:'btn kcb-no kit-keep',onclick:e=>{e.stopPropagation();T.cancel();}},'✖ やめる'));
    document.body.append(barEl);
    // first time only: a one-line how-to
    try{if(!store.get('twoStepHint',false)){store.set('twoStepHint',true);ADB.toast('もう一度タップ、または下の「確定」ボタンで決定');}}catch(e){}
    // the game may be left without anyone calling reset(): drop the bar when the board is gone or a modal / another screen is up
    barTimer=setInterval(()=>{if(!barEl)return;if(cur==null||!document.querySelector('[data-kit-target],.kit-preview')){bar(false);}},600);}
  function onCtx(e){if(cur==null)return;if(e.target.closest&&e.target.closest('[data-kit-target],.kit-keep')){e.preventDefault();T.cancel();}else{T.cancel();}}
  function onClick(e){if(skipClick){skipClick=false;e.stopPropagation();e.preventDefault();return;}
    if(cur==null)return;const t=e.target;if(t.closest&&t.closest('[data-kit-target],.kit-keep,.modal'))return;T.cancel();}
  function onDown(e){skipClick=false;                  // a long-press may end without a click: never swallow the NEXT tap
    if(e.pointerType!=='touch'||cur==null)return;const t=e.target;if(!(t.closest&&t.closest('[data-kit-target]')))return;
    clearTimeout(lp);lp=setTimeout(()=>{if(T.cancel())skipClick=true;},600);}
  function onUp(){clearTimeout(lp);}
  return T;
};
// A cell that can be previewed: wrap your own cell in this to get the dashed translucent look + the "もう一度で確定" caption.
K.previewMark=(el,on)=>{el.classList.toggle('kit-preview',!!on);if(on)el.dataset.kitLabel='もう一度で確定';else delete el.dataset.kitLabel;return el;};
K.targetMark=el=>{el.setAttribute('data-kit-target','');return el;};

// ---------- (c) CPU ghost cursor ----------
let thinkJob=null,lastGhost=null;
K.cancelThink=function(){if(thinkJob){thinkJob.cancel();thinkJob=null;}};
const ptOf=x=>{if(typeof x==='function')x=x();if(!x)return null;if(x.getBoundingClientRect){const r=x.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};}return{x:x.x,y:x.y};};
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
// kit.cpuThink({cells:[el|fn|{x,y}...] (candidate cells to wander over), target: el|fn|{x,y} (where the CPU finally clicks), level, tier?, color, host (element near which to start), minMs, maxMs, onDone})
//   total time 1.2-2.5 s (ADB.cpuThink(level)); EASY wanders over 2 cells and takes longest, HARD 1 cell and is quicker. Returns {cancel()}.
K.cpuThink=function(o){
  K.cancelThink();
  const tier=o.tier||ADB.cpuTier(o.level||5);const scale=ADB.AI_SCALE==null?1:ADB.AI_SCALE;
  let T=(o.minMs!=null&&o.maxMs!=null?o.minMs+Math.random()*(o.maxMs-o.minMs):ADB.cpuThink(o.level||5));
  if(reduced())T*=.5;T*=scale;
  const n=tier==='easy'?2:tier==='hard'?1:(Math.random()<.5?1:2);
  const pool=(o.cells||[]).filter(c=>c!==o.target);const wander=[];
  for(let i=0;i<n&&pool.length;i++){wander.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);}
  const startEl=o.host||o.target;let start=lastGhost&&Date.now()-lastGhost.t<8000?lastGhost.p:null;
  const el=h('div',{class:'kit-ghost-cursor','aria-hidden':'true',style:{'--c':o.color||'#ff7f9a'},html:'<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l17 9-7.5 2L9 21z" fill="var(--c)" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'});
  document.body.append(el);
  const pts=[];const first=start||(ptOf(startEl)||{x:innerWidth/2,y:innerHeight/2});pts.push(first);
  for(const w of wander){const p=ptOf(w);if(p)pts.push(p);}
  const tgt=o.target?ptOf(o.target):null;
  const dwell=Math.min(260,T*.18);const moveT=Math.max(1,T-dwell);const segs=Math.max(1,pts.length-1+(tgt?1:0));
  let raf=0,done=false,t0=performance.now(),to=0,guard=0;
  const job={cancel(){done=true;cancelAnimationFrame(raf);clearTimeout(to);clearTimeout(guard);el.remove();}};thinkJob=job;
  const finish=()=>{if(done)return;done=true;cancelAnimationFrame(raf);clearTimeout(guard);
    const p=tgt&&ptOf(o.target)||pts[pts.length-1];lastGhost={p,t:Date.now()};
    if(p){const rp=h('div',{class:'kit-ripple',style:{left:p.x+'px',top:p.y+'px','--c':o.color||'#ff7f9a'}});document.body.append(rp);setTimeout(()=>rp.remove(),500);}
    to=setTimeout(()=>{el.remove();if(thinkJob===job)thinkJob=null;o.onDone&&o.onDone();},Math.min(180,T*.1)||1);};
  const frame=now=>{if(done)return;const el_=Math.max(0,now-t0);
    // recompute positions every frame (the page may scroll / re-layout while the CPU "thinks")
    const route=[pts[0]];for(let i=1;i<pts.length;i++){route.push(ptOf(wander[i-1])||pts[i]);}const tp=o.target?ptOf(o.target):null;if(tp)route.push(tp);
    if(route.length<2||el_>=moveT){const p=route[route.length-1];el.style.transform=`translate(${p.x}px,${p.y}px)`;if(el_>=T-0.5||route.length<2){finish();return;}raf=requestAnimationFrame(frame);return;}
    const u=el_/moveT*segs;const i=Math.min(segs-1,Math.floor(u)),f=ease(u-i);const a=route[Math.min(i,route.length-1)],b=route[Math.min(i+1,route.length-1)];
    const j=tier==='hard'?0:(tier==='easy'?4:2);const jx=Math.sin(el_/90)*j,jy=Math.cos(el_/110)*j;
    el.style.transform=`translate(${a.x+(b.x-a.x)*f+jx}px,${a.y+(b.y-a.y)*f+jy}px)`;raf=requestAnimationFrame(frame);};
  el.style.transform=`translate(${first.x}px,${first.y}px)`;raf=requestAnimationFrame(frame);
  guard=setTimeout(finish,T+400);   // requestAnimationFrame stops in a hidden tab: the CPU must still decide (timers keep running)
  return job;
};

// ---------- (c') panic portrait ----------
// kit.panic(seat,true) -> the seat's portrait switches to the "panic" pose until you call it with false (or the match ends).
// (turn games can instead set ADB.GAMES[id].panic = (state, seat) => boolean and let app.js poll it)
K.panic=function(seat,on){const a=G.__adb;if(!a)return;a.panic=a.panic||[false,false];a.panic[seat]=!!on;};

// ---------- (d) keyboard controls ----------
const KNAME={ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Space:'Space',Enter:'Enter',ShiftLeft:'Shift',ShiftRight:'Shift',Tab:'Tab',Backspace:'BS',Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",BracketLeft:'[',BracketRight:']',Minus:'-',Equal:'='};
function keyName(c){if(!c)return'';if(KNAME[c])return KNAME[c];if(/^Key[A-Z]$/.test(c))return c.slice(3);if(/^Digit\d$/.test(c))return c.slice(5);if(/^Numpad/.test(c))return'Num'+c.slice(6);return c;}
K.keyName=keyName;
// standard table (spec 1.1: move = arrows / WASD, rotate / confirm = Z / Enter, skill = Space / X / C). A game picks the actions it uses.
K.STD={left:['ArrowLeft','KeyA'],right:['ArrowRight','KeyD'],up:['ArrowUp','KeyW'],down:['ArrowDown','KeyS'],rotL:['KeyZ'],rotR:['KeyX'],ok:['Enter','KeyZ'],skill:['Space','KeyC'],hold:['KeyH']};
K.LABELS={left:'左',right:'右',up:'上',down:'下',rotL:'左回転',rotR:'右回転',ok:'決定',skill:'スキル',hold:'ホールド',fast:'高速落下',cancel:'取消'};
// two humans on one keyboard ("local" mode): seat 0 = WASD side, seat 1 = arrow side. Fixed (not configurable).
K.LOCAL=[{left:['KeyA'],right:['KeyD'],up:['KeyW'],down:['KeyS'],rotL:['KeyZ'],rotR:['KeyX'],ok:['KeyZ'],skill:['KeyC'],hold:['KeyV']},
         {left:['ArrowLeft'],right:['ArrowRight'],up:['ArrowUp'],down:['ArrowDown'],rotL:['Comma'],rotR:['Period'],ok:['Enter'],skill:['Slash'],hold:['KeyM']}];
const DEFS={};            // gameId -> {actions:{name:[codes]}, labels:{name:text}}
const RESERVED=['Escape','KeyQ'];   // pause keys of the shell: never bindable
// Declare the keys a game uses (and their defaults). Call once at load time from your ui_<id>.js:
//   ADB.ui.kit.defineKeys('worm',{left:K.STD.left,right:K.STD.right,up:K.STD.up,down:K.STD.down,skill:['Space']},{skill:'スキル発動'})
K.defineKeys=function(game,actions,labels){DEFS[game]={actions:ADB.clone(actions),labels:Object.assign({},K.LABELS,labels||{})};};
K.keyGames=()=>Object.keys(DEFS);
K.keyTable=function(game){const d=DEFS[game];if(!d)return{};const saved=store.get('keys',{})[game]||{};const out={};for(const a in d.actions)out[a]=Array.isArray(saved[a])&&saved[a].length?saved[a].slice():d.actions[a].slice();return out;};
K.setKey=function(game,action,codes){const all=store.get('keys',{});all[game]=all[game]||{};if(codes==null)delete all[game][action];else all[game][action]=codes;store.set('keys',all);};
K.resetKeys=function(game){const all=store.get('keys',{});delete all[game];store.set('keys',all);};
// kit.keys({game, local:false, target:window}) -> {held(a,seat=0), pressed(a,seat=0) (true once per key press), dir(seat) -> {x,y} from left/right/up/down, virtual(a,seat,on), clear(), destroy()}
// With local:true the two fixed K.LOCAL tables are used for seat 0 / 1 instead of the saved key config.
K.keys=function(o){
  const maps=o.local?[K.LOCAL[0],K.LOCAL[1]]:[K.keyTable(o.game)];const target=o.target||G;
  const held=[{},{}],press=[{},{}];const find=code=>{const out=[];maps.forEach((m,s)=>{for(const a in m)if(m[a].includes(code))out.push([s,a]);});return out;};
  const inField=e=>{const t=e.target;return t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);};
  const down=e=>{if(e.ctrlKey||e.metaKey||e.altKey||inField(e))return;const hits=find(e.code);if(!hits.length)return;
    if(document.querySelector('.modal'))return;
    for(const[s,a]of hits){if(!e.repeat)press[s][a]=true;held[s][a]=true;}e.preventDefault();};
  const up=e=>{for(const[s,a]of find(e.code))held[s][a]=false;};
  const blur=()=>{held[0]={};held[1]={};};
  target.addEventListener('keydown',down);target.addEventListener('keyup',up);G.addEventListener('blur',blur);
  const sx=s=>maps.length===1?0:(s||0);   // one keyboard table (online / CPU): every seat argument means "my keys"
  const k={
    held:(a,s)=>!!held[sx(s)][a],
    pressed:(a,s)=>{s=sx(s);if(press[s][a]){press[s][a]=false;return true;}return false;},
    dir:s=>{s=sx(s);return{x:(held[s].right?1:0)-(held[s].left?1:0),y:(held[s].down?1:0)-(held[s].up?1:0)};},
    virtual:(a,s,on)=>{s=sx(s);if(on&&!held[s][a])press[s][a]=true;held[s][a]=!!on;},
    clear:()=>{held[0]={};held[1]={};press[0]={};press[1]={};},
    destroy:()=>{target.removeEventListener('keydown',down);target.removeEventListener('keyup',up);G.removeEventListener('blur',blur);}};
  return k;
};
// Key config screen: one section per game that called defineKeys. Click "変更", press the new key. Escape / Q are reserved for pause.
K.keyConfigModal=function(game){
  const box=h('div',{class:'col kit-keycfg'});let m,capture=null;
  const draw=()=>{const ids=game?[game]:K.keyGames();
    box.replaceChildren(h('div',{class:'row'},h('h3',{class:'grow'},'キーコンフィグ'),h('button',{class:'btn sm',onclick:()=>m.remove()},'閉じる')),
      h('div',{class:'mut'},'「変更」を押してから、割り当てたいキーを押してください。Esc / Q はポーズ用のため使えません。(ローカル2人対戦は固定キー: P1=WASD・Z/X/C、P2=矢印・,/./)'),
      ids.map(id=>{const d=DEFS[id],tb=K.keyTable(id),gd=ADB.GAMES[id];
        return h('div',{class:'card col'},h('b',null,gd?gd.name:id),
          Object.keys(d.actions).map(a=>h('div',{class:'row kit-keyrow'},h('span',{class:'grow'},d.labels[a]||a),
            h('span',{class:'kit-keycap'},capture&&capture.id===id&&capture.a===a?'キーを押す…':(tb[a]||[]).map(keyName).join(' / ')||'(なし)'),
            h('button',{class:'btn sm',onclick:()=>{capture={id,a};draw();}},'変更'))),
          h('button',{class:'btn sm',style:{alignSelf:'flex-start'},onclick:()=>{K.resetKeys(id);draw();}},'初期設定に戻す'));}));};
  const onKey=e=>{if(!capture)return;e.preventDefault();e.stopPropagation();if(RESERVED.includes(e.code)){ADB.toast('Esc / Q はポーズ用です');return;}
    if(/^(Shift|Control|Alt|Meta)/.test(e.code))return;
    const{id,a}=capture;const d=DEFS[id];const tb=K.keyTable(id);
    for(const o2 in tb)if(o2!==a&&tb[o2].includes(e.code)){const left=tb[o2].filter(c=>c!==e.code);K.setKey(id,o2,left);}   // a key belongs to one action only
    K.setKey(id,a,[e.code]);capture=null;draw();};
  document.addEventListener('keydown',onKey,true);
  m=ADB.modal(box);const rm=m.remove.bind(m);m.remove=()=>{document.removeEventListener('keydown',onKey,true);rm();};draw();return m;};
// Settings card (called by app.js SCREENS.settings; it is only shown when at least one newer game is selectable)
K.settingsCard=function(rerender){
  if(!ADB.GAME_IDS.some(g=>ADB.GAMES[g].isNew))return null;
  const keyGames=K.keyGames().filter(g=>ADB.GAMES[g]&&ADB.GAME_IDS.includes(g));
  return h('div',{class:'card col'},h('h3',null,'操作設定(新しいミニゲーム)'),
    ADB.seg('2段階プレビュー(1回目=効果範囲を表示、同じ場所をもう一度で確定)',[{v:true,t:'ON'},{v:false,t:'OFF(すぐ確定)'}],K.twoStepOn(),v=>{K.setTwoStep(v);rerender&&rerender();},true),
    ADB.seg('マウス追従操作モード(キーボード操作のゲームで、マウスの位置にも追従)',[{v:false,t:'OFF'},{v:true,t:'ON'}],K.mouseFollow.get(),v=>{K.mouseFollow.set(v);rerender&&rerender();},true),
    keyGames.length?h('button',{class:'btn',style:{alignSelf:'flex-start'},onclick:()=>K.keyConfigModal()},'⌨ キーコンフィグを開く'):null);};
// Pointer position inside an element, 0..1, for "mouse follow" / paddles: const p=kit.pointer(el); p.x01 ; p.destroy()
K.pointer=function(el){const p={x01:.5,y01:.5,inside:false,down:false,destroy(){el.removeEventListener('pointermove',mv);el.removeEventListener('pointerenter',en);el.removeEventListener('pointerleave',lv);el.removeEventListener('pointerdown',dn);G.removeEventListener('pointerup',upf);}};
  const mv=e=>{const r=el.getBoundingClientRect();p.x01=clamp((e.clientX-r.left)/Math.max(1,r.width),0,1);p.y01=clamp((e.clientY-r.top)/Math.max(1,r.height),0,1);p.inside=true;};
  const en=()=>{p.inside=true;},lv=()=>{p.inside=false;},dn=e=>{p.down=true;mv(e);},upf=()=>{p.down=false;};
  el.addEventListener('pointermove',mv);el.addEventListener('pointerenter',en);el.addEventListener('pointerleave',lv);el.addEventListener('pointerdown',dn);G.addEventListener('pointerup',upf);return p;};
// On-screen buttons for phones. actions: [{a:'left',label:'◀'},...]  keys: the object from kit.keys()  -> element (hidden on mouse devices unless o.always)
K.touchPad=function(keys,actions,o){o=o||{};const seat=o.seat||0;
  const el=h('div',{class:'kit-pad'+(o.always?' always':''),'aria-hidden':'true'},actions.map(x=>{const b=h('button',{type:'button',class:'kit-padbtn kp-'+x.a,tabindex:'-1'},x.label||K.LABELS[x.a]||x.a);
    const on=e=>{e.preventDefault();keys.virtual(x.a,seat,true);b.classList.add('on');},off=e=>{e.preventDefault();keys.virtual(x.a,seat,false);b.classList.remove('on');};
    b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('pointerleave',off);b.addEventListener('contextmenu',e=>e.preventDefault());return b;}));
  return el;};
K.inputQueue=function(max){max=max||8;const q=[];return{push(x){q.push(x);if(q.length>max)q.shift();},pop(){return q.length?q.shift():null;},peek:()=>q[0]||null,clear(){q.length=0;},get length(){return q.length;}};};

// ---------- (e) hesitation aura (bluff game) ----------
// The player who is choosing a card hovers over their hand; the opponent sees a faint aura on the back of that card, stronger the longer it was hovered.
//   const A=kit.hesitation({count:4, secToFull:3, decay:.4})
//   local side : onmouseenter(i)/onmouseleave -> A.hover(i|null)  ; send A.payload() to the peer (ctx.aux(payload)) every ~150 ms while hovering
//   remote side: ui.onAux(p) -> A.receive(p)  ; each frame A.paint([...cardBackEls])   (sets --aura 0..1 and class kit-aura-on)
//   CPU side   : A.simulate(i, sec) pretends the CPU has been hovering over card i for `sec` seconds (used by the CPU ghost cursor)
K.hesitation=function(o){o=o||{};const n=o.count||4,full=o.secToFull||3,decay=o.decay==null?.4:o.decay;
  const acc=Array(n).fill(0),rem=Array(n).fill(0);let cur=null,rcur=null,last=performance.now(),raf=0;
  const step=()=>{const now=performance.now(),dt=(now-last)/1000;last=now;
    for(let i=0;i<n;i++){acc[i]=i===cur?acc[i]+dt:Math.max(0,acc[i]-dt*decay);rem[i]=i===rcur?rem[i]:Math.max(0,rem[i]-dt*decay);}};
  const A={hover(i){step();cur=i==null?null:i;},payload(){step();return{h:cur,a:cur==null?0:+acc[cur].toFixed(2)};},
    receive(p){step();if(!p)return;rcur=p.h==null?null:p.h;if(rcur!=null&&rcur>=0&&rcur<n)rem[rcur]=Math.max(rem[rcur],+p.a||0);},
    simulate(i,sec){step();rcur=i==null?null:i;if(i!=null)rem[i]=Math.max(rem[i],sec||0);},
    level(i,remote){step();return clamp((remote===false?acc[i]:rem[i])/full,0,1);},
    reset(){acc.fill(0);rem.fill(0);cur=rcur=null;},
    paint(els){step();els.forEach((e,i)=>{if(!e)return;const l=clamp(rem[i]/full,0,1);e.style.setProperty('--aura',l.toFixed(2));e.classList.toggle('kit-aura-on',l>.12);});},
    // convenience loop: A.run(()=>els) paints every frame until A.stop()
    run(getEls){cancelAnimationFrame(raf);const f=()=>{A.paint(getEls()||[]);raf=requestAnimationFrame(f);};raf=requestAnimationFrame(f);},
    stop(){cancelAnimationFrame(raf);}};
  return A;};
})(window);
// ---------- setup screen from a `rules` schema ----------
// def.rules = [{k:'size', label:'盤面サイズ', type:'seg', options:[[4,'4×4'],[5,'5×5']], def:4}, {k:'skills', label:'固有スキル', type:'tog', def:true}]
// app.js calls this when the game's ui has no setup(). Returns an element; on(patch) is called with {k:value}.
(function(G){
const ADB=G.ADB,K=ADB.ui.kit,h=ADB.h;
K.rulesUI=function(def,rules,ed,on){
  const fields=(def&&def.rules)||[];
  if(!fields.length)return h('div',{class:'mut'},'このゲームに設定項目はありません。');
  return h('div',null,fields.map(f=>{
    const v=rules[f.k]!==undefined?rules[f.k]:f.def;
    if(f.type==='tog')return ADB.tog(f.label,v,x=>on({[f.k]:x}),ed);
    const opts=(f.options||[]).map(o=>Array.isArray(o)?{v:o[0],t:o[1]}:(o&&o.v!==undefined?o:{v:o,t:String(o)}));
    return ADB.seg(f.label,opts,v,x=>on({[f.k]:x}),ed);}));};
})(window);
