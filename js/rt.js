// ===== ADB.rt : shared REAL-TIME runner (fixed-delay lockstep) for games registered with flavour:'rt' =====
// A real-time game only writes a deterministic engine (mod.init / mod.step / mod.result / mod.ai) and a view (ui.mount -> {draw, sample, destroy});
// this runner does the clock, the input exchange over the P2P channel, desync detection (state hash) and the automatic re-sync.
//
//   every peer runs the SAME engine on the SAME seed. Each tick T needs one input per seat. A peer samples its own seat's input for tick T+delay
//   (delay = 3 ticks online, 0 offline), sends it, and steps tick T only when both inputs are present (otherwise it waits: "相手の入力を待っています").
//   Every HASH_EVERY ticks both peers exchange a hash of the state; on a mismatch the HOST sends a snapshot and the guest replays from it.
//   The HOST alone reports the end of the game (cx.onEnd); the guest follows the room message that app.js sends.
//
// The contract (what mod / ui must provide) is written down in dev_docs/GAME_API.md (flavour B). The wiring to app.js is in app.js mountFC().
(function(G){
const ADB=G.ADB,h=ADB.h;const RT=ADB.rt={};
RT.HASH_EVERY=60;
RT.KEEP=360;               // ticks of input history kept (for the re-sync replay)
const fnv=str=>{let x=0x811c9dc5;for(let i=0;i<str.length;i++){x^=str.charCodeAt(i);x=Math.imul(x,0x01000193);}return x>>>0;};
RT.hash=(mod,s)=>mod.hash?(mod.hash(s)>>>0):fnv(JSON.stringify(s));
const reduced=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return false;}};

// def = ADB.GAMES[id]; cx = the context built by app.js (mode, state, auth, seatMe, rules, seed, first, chars, diff, names, send, onEnd, onSkill, onStep, onHud)
RT.mount=function(def,cx){
  const mod=def.mod,ui=def.ui;const hz=mod.tickHz||30,tickMs=1000/hz;
  const mode=cx.mode,online=mode==='online'&&typeof cx.send==='function';
  const delay=online?(mod.inputDelay!=null?mod.inputDelay:3):0;
  const me=cx.seatMe|0;
  const local=mode==='local'?[0,1]:online?[me]:[0];          // seats this device controls with a human input
  const kind=[0,1].map(s=>local.includes(s)?'human':(online?'remote':'cpu'));
  let state=cx.state||mod.init(ADB.clone(cx.rules),cx.seed,cx.first,cx.chars);
  const level=cx.diff||5,tier=ADB.cpuTier(level);
  const buf=[new Map(),new Map()];
  if(delay>0)for(let t=0;t<delay;t++){buf[0].set(t,null);buf[1].set(t,null);}
  let tick=0,acc=0,last=performance.now(),raf=0,paused=false,over=false,destroyed=false,stallSince=0,lastHud=0,pend=[],changed=true;
  const startAt=last+(mod.noCountdown?0:(reduced()?900:2600));let counted=-1;
  const hs=new Map(),rh=new Map(),cp=new Map();let warned=false;
  const aiCtx=[{mem:{}},{mem:{}}];
  // ---- DOM ----
  const root=h('div',{class:'rt rt-'+def.id}),host=h('div',{class:'rt-host'}),ov=h('div',{class:'rt-over'});root.append(host,ov);
  const rc={host,state,mode,online,seatMe:me,localSeats:local,cpuSeats:[0,1].filter(s=>kind[s]==='cpu'),kind,rules:cx.rules,chars:cx.chars,names:cx.names,level,tier,kit:ADB.ui.kit,
    hz,tickMs,delay,isPaused:()=>paused,reduced:reduced(),def};
  let view;try{view=ui.mount(rc)||{};}catch(e){console.error('ui.mount failed',e);view={};}
  if(view.el&&!host.contains(view.el))host.append(view.el);
  const safe=(f,...a)=>{try{return f&&f(...a);}catch(e){console.error(e);}};
  // ---- input ----
  function inputFor(seat){
    if(kind[seat]==='human'&&online&&document.hidden)return null;          // nobody is playing a hidden tab (a key may also be "stuck" down)
    if(kind[seat]==='human'){const v=safe(view.sample&&view.sample.bind(view),seat);return v==null?null:v;}
    if(kind[seat]==='cpu'&&mod.ai){const c=aiCtx[seat];c.tick=tick;c.tier=tier;c.level=level;c.seat=seat;try{const v=mod.ai(state,seat,level,c);return v==null?null:v;}catch(e){console.error(e);return null;}}
    return null;}
  function stepOnce(){
    const T=tick;
    for(const s of[0,1]){if(kind[s]==='remote')continue;if(buf[s].has(T+delay))continue;
      const inp=inputFor(s);buf[s].set(T+delay,inp);if(online&&s===me)cx.send({t:'rt',k:'in',tk:T+delay,i:inp});}
    if(!buf[0].has(T)||!buf[1].has(T))return false;
    const ins=[buf[0].get(T),buf[1].get(T)];
    const evs=mod.step(state,ins)||[];tick++;
    if(evs.length){pend.push(...evs);changed=true;for(const e of evs){if(e.e==='skill')safe(cx.onSkill,e.seat);if(def.sfx)safe(def.sfx,e,{seat:e.seat,me,mode});}safe(cx.onStep,evs,state);}
    changed=true;
    if(T>=RT.KEEP){for(const s of[0,1])buf[s].delete(T-RT.KEEP);}
    if(tick%RT.HASH_EVERY===0)checkpoint();
    const res=over?null:mod.result(state);
    if(res){over=true;finish(res);}
    return true;}
  function checkpoint(){const hv=RT.hash(mod,state);hs.set(tick,hv);
    if(cx.auth){cp.set(tick,ADB.clone(state));if(cp.size>4)cp.delete(cp.keys().next().value);}
    if(online)cx.send({t:'rt',k:'h',tk:tick,h:hv});
    if(rh.has(tick)){const r=rh.get(tick);rh.delete(tick);if(r!==hv)desync(tick);}
    if(hs.size>16)hs.delete(hs.keys().next().value);}
  function desync(tk){console.warn('[rt] desync detected at tick',tk);
    if(cx.auth&&online&&cp.has(tk))cx.send({t:'rt',k:'snap',tk,s:cp.get(tk)});}
  function finish(res){const w=res.winner==null?-1:res.winner;
    const out={winner:w,reason:res.reason||'normal',scores:res.scores||null,detail:res.detail||null,ms:Math.round(tick*tickMs)};
    if(cx.auth)safe(cx.onEnd,out);}
  // ---- main loop ----
  function frame(now){
    if(destroyed)return;raf=requestAnimationFrame(frame);
    const dt=Math.min(100,now-last);last=now;
    // countdown overlay
    if(now<startAt){const n=Math.ceil((startAt-now)/(reduced()?300:800));if(n!==counted){counted=n;ov.replaceChildren(h('div',{class:'rt-count'},String(Math.max(1,Math.min(3,n)))));}}
    else if(counted!==0){counted=0;ov.replaceChildren(h('div',{class:'rt-count rt-go'},'GO!'));setTimeout(()=>{if(counted===0&&!stallSince)ov.replaceChildren();},450);}
    if(now>=startAt&&!paused&&!over){
      acc+=dt;let n=0;let stalled=false;
      while(acc>=tickMs&&n<6){if(!stepOnce()){stalled=true;break;}acc-=tickMs;n++;if(over)break;}
      if(stalled){acc=Math.min(acc,tickMs*3);if(!stallSince)stallSince=now;if(now-stallSince>600&&!ov.querySelector('.rt-wait'))ov.replaceChildren(h('div',{class:'rt-wait'},'相手の入力を待っています…'));}
      else if(stallSince){stallSince=0;if(ov.querySelector('.rt-wait'))ov.replaceChildren();}
      if(acc>tickMs*8)acc=tickMs*8;}
    else if(paused&&!ov.querySelector('.rt-paused')){ov.replaceChildren(h('div',{class:'rt-paused'},'⏸ ポーズ中'));}
    if(!paused&&ov.querySelector('.rt-paused'))ov.replaceChildren();
    const evs=pend;pend=[];
    safe(view.draw&&view.draw.bind(view),state,evs,{tick,alpha:Math.min(1,acc/tickMs),dt,changed:changed||evs.length>0,over,paused,t:tick*tickMs});changed=false;
    if(now-lastHud>200){lastHud=now;safe(cx.onHud,state,null,tick*tickMs,null);}
  }
  raf=requestAnimationFrame(frame);
  // A hidden tab gets no animation frames. Online that would freeze the OPPONENT too (switching tabs to stall a lost game), so a hidden
  // side keeps stepping whenever the other side's input arrives (network events are not throttled), plus a slow timer as the first kick.
  function pump(){
    if(destroyed||over||paused||!online||!document.hidden||performance.now()<startAt)return;
    for(let n=0;n<RT.KEEP/2&&!over;n++)if(!stepOnce())break;
    if(pend.length>200)pend=pend.slice(-200);}
  const pumpTimer=online?setInterval(pump,500):0;
  if(online)document.addEventListener('visibilitychange',pump);
  // ---- network ----
  function onMsg(m){if(!m||m.t!=='rt'||destroyed)return;
    if(m.k==='in'){const s=1-me;if(Number.isInteger(m.tk)&&m.tk>=tick-1&&m.tk<tick+delay+RT.KEEP){buf[s].set(m.tk,m.i==null?null:m.i);pump();}return;}
    if(m.k==='h'){const tk=m.tk;if(hs.has(tk)){if(hs.get(tk)!==m.h)desync(tk);}else rh.set(tk,m.h);if(rh.size>16)rh.delete(rh.keys().next().value);return;}
    if(m.k==='snap'&&!cx.auth){state=ADB.clone(m.s);tick=m.tk;over=false;hs.clear();rh.clear();acc=0;changed=true;pend=[];safe(view.reset&&view.reset.bind(view),state);
      if(!warned){warned=true;ADB.toast('同期のずれを検出したため、自動で修正しました');}}}
  const inst={el:root,kind:'rt',
    getState:()=>state,getTick:()=>tick,
    onMsg,
    pause(b){paused=!!b;if(view.pause)safe(view.pause.bind(view),!!b);},
    cancelModal(){return view.cancel?!!safe(view.cancel.bind(view)):false;},
    destroy(){destroyed=true;cancelAnimationFrame(raf);clearInterval(pumpTimer);document.removeEventListener('visibilitychange',pump);ADB.ui.kit.cancelThink&&ADB.ui.kit.cancelThink();safe(view.destroy&&view.destroy.bind(view));root.remove();},
    _dbg:{buf,hs,rh,get over(){return over;},setState(s){state=s;}}};
  return inst;
};
})(window);
