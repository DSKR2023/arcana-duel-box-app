// ===== Two tiny COMPLETE example games that follow dev_docs/GAME_API.md =====
//   xhi : flavour A (turn-based, hidden information, CPU with ghost cursor, skill dock, two-step confirm)
//   xrt : flavour B (real-time lockstep, keyboard, CPU, deterministic seeded RNG)
// They are NOT part of the game. To try them: copy index.html next to a <base href=".../ArcanaDuelBox/"> and add
//   <script src="dev_docs/examples/example_games.js"></script> before js/app.js  (see tools/ or the test notes in GAME_API.md).
// Use them as a template: the engine part (`M`) goes into js/g_<id>.js, the UI part into js/ui_<id>.js.
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;

/* ---------------------------------------------------------------- xhi : "pick 1-3, higher wins", best of 3 rounds, picks are secret */
const X={};
X.defaults=()=>({rounds:3});
X.init=(rules,seed,first,chars)=>({g:'xhi',rules,rs:seed|0,rev:0,turn:first,over:false,winner:null,chars,picks:[null,null],score:[0,0],round:1,last:null,first});
X.apply=(s0,a)=>{
  if(s0.over)return{err:'over'};
  if(a.t!=='pick'||!(a.n>=1&&a.n<=3))return{err:'bad'};
  const s=ADB.clone(s0);s.rev++;const seat=s.turn,ev=[];
  s.picks[seat]=a.n;
  if(s.picks[0]==null||s.picks[1]==null){s.turn=1-seat;return{s,ev,confirmed:true};}       // the second player still has to pick
  const [p,q]=s.picks;const w=p===q?-1:(p>q?0:1);if(w>=0)s.score[w]++;
  s.last={picks:s.picks.slice(),w};ev.push({e:'round',picks:s.picks.slice(),w});
  s.picks=[null,null];s.round++;s.turn=s.first;
  if(s.score[0]>=2||s.score[1]>=2||s.round>s.rules.rounds){s.over=true;s.winner=s.score[0]===s.score[1]?-1:s.score[0]>s.score[1]?0:1;}
  return{s,ev,confirmed:true};};
// level-dependent CPU: easy = random, hard = prefers 3. IMPORTANT: it only sees view(s,seat), so it cannot peek at the human's pick.
X.ai=(s,level,ctx)=>{const tier=ctx.tier;const r=ctx.rnd();
  if(tier==='easy')return{t:'pick',n:1+Math.floor(r*3)};
  return{t:'pick',n:r<ADB.cpuParam(level,{easy:.3,normal:[.5,.7],hard:.8})?3:1+Math.floor(ctx.rnd()*3)};};
X.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;return t;};
X.byTime=s=>s.score[0]===s.score[1]?-1:s.score[0]>s.score[1]?0:1;
// what `seat` may see: the opponent's pick is replaced by a placeholder (true = "has picked")
X.view=(s,seat)=>{const t=ADB.clone(s);t.picks=t.picks.map((p,i)=>i===seat||p==null?p:true);return t;};
X.cover=s=>s.picks[0]!=null||s.picks[1]!=null;     // hot-seat: show the "pass the device" cover while a secret is on the board
X.scores=s=>s.score.slice();
ADB.registerGame({id:'xhi',name:'(例)ひみつ数字',en:'EXAMPLE HIDDEN',desc:'テンプレート用の例',genre:'board',control:'mouse',flavour:'turn',enabled:true,implemented:true,hidden:true,thinkMs:true,glyph:'🎲',color:'#ffb04a',
  mod:X,rules:[{k:'rounds',label:'ラウンド数',type:'seg',options:[[3,'3'],[5,'5']],def:3}],
  howto:['1〜3の数字をひそかに選び、大きい方がラウンドに勝ちます。','・先に2勝(またはラウンド終了時に多い方)で勝利。'],
  slides:[{glyph:'🎲',head:'ひみつの数字',cap:'数字は同時に公開されます。'}],
  describe:(prev,a,r,seat)=>`数字を選択${r.ev.length?`(結果 ${r.ev[0].picks[0]} vs ${r.ev[0].picks[1]})`:''}`,
  skills:{chrono:['やり直し','例'],nox:['透視','例'],gear:['ロック','例'],sion:['千里眼','例']}});
const U=ADB.ui.xhi||{};
let ts=null;
ADB.registerGame({id:'xhi',ui:{
  summary:r=>`${r.rounds}ラウンド`,
  hud:(s,seat)=>({mana:null,lines:[`${s.score[seat]}勝`]}),
  render(ctx){
    const s=ctx.s,me=ctx.act>=0?ctx.act:ctx.vs;
    if(!ts)ts=K.twoStep({onConfirm:n=>ctx.submit({t:'pick',n}),onPreview:()=>ctx.refresh(),onCancel:()=>ctx.refresh()});
    ts.reset&&ts.current!=null&&s.rev!==U._rev&&ts.reset();U._rev=s.rev;
    ts.attach();
    const row=h('div',{class:'row',style:{justifyContent:'center'}},[1,2,3].map(n=>{const b=h('button',{class:'btn'+(ts.isPreview(n)?' kit-preview':''),'data-n':n,disabled:ctx.act<0,onclick:()=>{ts.click(n);}},String(n));K.targetMark(b);if(ts.isPreview(n))K.previewMark(b,true);return b;}));
    const info=h('div',{class:'mut'},`ラウンド${s.round}  相手の選択: ${s.picks[1-me]===true?'選択済み':'まだ'}  ${s.last?`前回 ${s.last.picks.join(' vs ')}`:''}`);
    const ctl=h('div',{class:'col',style:{alignItems:'center'}});
    const dock=K.skillDock({char:s.chars[me],game:'xhi',state:'disabled',key:'',onClick(){}});ctl.append(dock.el);
    return{el:h('div',{class:'g-xhi col',style:{alignItems:'center'}},info,row),ctl};},
  // CPU ghost cursor: wander over the buttons, end on the chosen one, then call done()
  think(info,a,done){const btns=[...document.querySelectorAll('.g-xhi [data-n]')];K.cpuThink({cells:btns,target:btns.find(b=>+b.dataset.n===a.n),level:info.level,onDone:done});}
}});

/* ---------------------------------------------------------------- xrt : two runners on a track, collect coins for 20 s (lockstep) */
const R={};R.tickHz=30;R.duration=20000;R.noCountdown=false;
R.defaults=()=>({});
R.init=(rules,seed,first,chars)=>({g:'xrt',rules,rs:seed|0,tick:0,x:[2,17],coin:10,score:[0,0],chars});
R.step=(s,inp)=>{s.tick++;const ev=[];
  for(const i of[0,1]){const d=inp[i]&&inp[i].d?(inp[i].d>0?1:-1):0;if(s.tick%3===0)s.x[i]=Math.max(0,Math.min(19,s.x[i]+d));
    if(inp[i]&&inp[i].skill&&!s['sk'+i]){s['sk'+i]=1;ev.push({e:'skill',seat:i});s.x[i]=s.coin;}}
  for(const i of[0,1])if(s.x[i]===s.coin){s.score[i]++;s.coin=ADB.rint(s,20);ev.push({e:'coin',seat:i});break;}   // ADB.rint(state,n) uses state.rs: deterministic
  return ev;};
R.result=s=>s.tick>=R.duration/1000*R.tickHz?{winner:s.score[0]===s.score[1]?-1:s.score[0]>s.score[1]?0:1,scores:s.score.slice(),detail:['コイン'+s.score[0],'コイン'+s.score[1]],reason:'time'}:null;
R.ai=(s,seat,level,ctx)=>{if(ctx.tick%ADB.cpuParam(level,{easy:[12,8],normal:[6,4],hard:2})>0)return ctx.mem.last||null;const d=Math.sign(s.coin-s.x[seat]);ctx.mem.last={d,skill:false};return ctx.mem.last;};
ADB.registerGame({id:'xrt',name:'(例)コイン走',en:'EXAMPLE RT',desc:'テンプレート用の例',genre:'action',control:'keyboard',flavour:'rt',enabled:true,implemented:true,glyph:'🪙',color:'#4fd1a5',duration:20000,
  mod:R,rules:[],howto:['←→でコインへ。Spaceでコインへワープ(1回)。'],slides:[{glyph:'🪙',head:'コインを集める',cap:'20秒で多く集めた方の勝ち。'}],
  describeRt:(evs)=>evs.some(e=>e.e==='skill')?'スキル発動':'',
  skills:{chrono:['ワープ','例'],nox:['ワープ','例'],gear:['ワープ','例'],sion:['ワープ','例']}});
K.defineKeys('xrt',{left:K.STD.left,right:K.STD.right,skill:['Space']},{skill:'ワープ'});
ADB.registerGame({id:'xrt',ui:{
  summary:()=>'20秒',
  hud:(s,seat)=>({mana:null,lines:[`コイン${s.score[seat]}`]}),
  mount(rc){
    const keys=K.keys({game:'xrt',local:rc.mode==='local'});
    const el=h('div',{class:'g-xrt col',style:{alignItems:'center'}});const tr=[0,1].map(()=>h('div',{style:{position:'relative',width:'min(92vw,520px)',height:'34px',background:'#0b1426',border:'1px solid #3b4d78'}},h('div',{class:'me',style:{position:'absolute',top:'4px',width:'5%',height:'24px',background:'#6cc4ff'}}),h('div',{class:'coin',style:{position:'absolute',top:'8px',width:'5%',height:'16px',background:'#e8c978'}})));
    el.append(...tr,K.touchPad(keys,[{a:'left'},{a:'right'},{a:'skill',label:'✨'}]));
    return{el,
      draw(s){tr.forEach((t,i)=>{t.querySelector('.me').style.left=s.x[i]*5+'%';t.querySelector('.coin').style.left=s.coin*5+'%';});},
      sample(seat){const d=keys.dir(seat).x;const sk=keys.pressed('skill',seat);return(d||sk)?{d,skill:sk}:null;},
      destroy(){keys.destroy();}};}
}});
})(window);
