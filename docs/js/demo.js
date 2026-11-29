// ===== skill demos for the character introduction: real engine states, shown as a looping "video" with speech-bubble captions =====
(function(G){
const ADB=G.ADB,h=ADB.h;const D=ADB.demo={cache:{}};
D.TIPS={
 rune:{chrono:'配布の向きが逆回りになります。いつもは届かない相手側の穴や、ちょうどゴールに入る位置を狙うときに使います。',
       nox:'自陣の1つの穴と、向かい側の穴の石を丸ごと入れ替えます。石がたくさんある対面の穴を奪う、大逆転の一手に。',
       gear:'指定した自陣の穴に、次の相手ターンだけ石が入れなくなります。相手の配布を邪魔したいときに。',
       sion:'配布のあと、別の穴から石を1つ取って好きな自陣の穴へ移せます。空の穴を作って捕獲を狙えます。'},
 eclipse:{chrono:'相手が直前に置いた通常石を1つ消します(反転済みの石は戻りません)。角を取られた直後に使うと効果的です。',
       nox:'相手の通常石を1つ自分の色にします(連鎖はしません)。アンカー以外ならどの石でも奪えます。',
       gear:'開始時、中央と最初の合法手を避けて、ランダムな壁が2マスできます。盤面の形が変わり、読み合いが変わります。',
       sion:'手番を使って、自分の石を隣の空きマスへ移動します。置ける場所が少ないときの打開策です。'},
 fallen:{chrono:'固定済みの自分の導線を1つ90°回転します。あと1つで左右がつながる、という盤面を一気に完成させられます。',
       nox:'自分と相手の「NEXT」先頭を交換します。相手が欲しがる直線や十字を取り上げ、不要なタイルを押し付けます。',
       gear:'次に落ちてくるタイルを、四方向につながる万能ハブに変えます。足りない1マスを補う切り札です。',
       sion:'固定済みの導線を隣の空きマスへ移動します。重力で落ちたあとに接続判定。段差を直して導線をつなげます。'},
 astral:{chrono:'自分の消滅予定を2手延長し、相手の最古の記号を1つ消します。守りと攻めを同時にこなせます。',
       nox:'自分の記号と、相手の通常記号の位置を入れ替えます。相手のリーチを崩したり、自分のラインに変えたりできます。',
       gear:'空きマス2つを3手の間ロックします。相手の勝ちマスや、自分のライン上の邪魔なマスを封じます。',
       sion:'手番の代わりに、自分の記号を隣接する空きマスへ移動します。置ける場所がないときや、形を作り直したいときに。'}};
const other=c=>c==='gear'?'sion':'gear';
function plies(mod,s,n,lv){for(let i=0;i<n+8&&!s.over;i++){if(i>=n&&s.turn===0)break;const a=mod.ai(s,lv);const r=mod.apply(s,a);if(r.err)break;s=r.s;}return s;}
const nameOf=(ch,g)=>ADB.CHARS[ch].skills[g][0];
const rest=(s,ch,g)=>[{s,cap:'マナがたまる(または条件を満たす)と、固有スキルが使えるようになります。'},{s,cap:`【${nameOf(ch,g)}】発動!`,flash:true}];
function rune(ch){const R=ADB.rune;let s=R.init({...R.defaults(),N:5,K:3,skills:true},4242,0,[ch,other(ch)]);s=plies(R,s,4,5);s.mana[0]=5;
  let best=null,bv=-1e9;for(const a of R.legal(s,true)){if(!a.sk||a.sk.k!==ch)continue;const r=R.apply(s,a);if(r.err)continue;const v=R.eval(r.s,0);if(v>bv){bv=v;best={a,r};}}
  if(!best)return null;const f=rest(s,ch,'rune');f[0].cap='ゴールに石が入るたびマナがたまり、5になるとスキルが使えます。';
  return[...f,{s:best.r.s,cap:ADB.replay.describe('rune',s,best.a,best.r,0)}];}
function eclipse(ch){const E=ADB.eclipse;let s=E.init({...E.defaults(),n:6,skills:true},99,0,[ch,other(ch)]);
  if(ch==='gear'){const s2=plies(E,s,6,5);return[{s,cap:'ゲーム開始時、灰色の「壁」が2マスできます。中央と最初に置けるマスは避けるので、必ず遊べます。',flash:true},{s:s2,cap:'壁には石を置けず、挟む線も途切れます。壁の位置に合わせた作戦を考えましょう。'}];}
  for(let t=0;t<30;t++){s=plies(E,E.init({...E.defaults(),n:6,skills:true},99+t*7,0,[ch,other(ch)]),6,5);if(s.over)continue;
    let act=null;if(ch==='chrono')act={t:'skill',k:'chrono'};
    else if(ch==='nox'){let bv=-1e9;for(let i=0;i<36;i++){if(E.check(s,{t:'skill',k:'nox',pos:i}))continue;const r=E.apply(s,{t:'skill',k:'nox',pos:i});const v=r.err?-1e9:E.eval(r.s,0);if(v>bv){bv=v;act={t:'skill',k:'nox',pos:i};}}}
    else{let bv=-1e9;for(const q of E.slides(s,0)){const a={t:'skill',k:'sion',from:q.from,to:q.to};const r=E.apply(s,a);const v=r.err?-1e9:E.eval(r.s,0);if(v>bv){bv=v;act=a;}}}
    if(!act||E.check(s,act))continue;const r=E.apply(s,act);if(r.err)continue;
    return[...rest(s,ch,'eclipse'),{s:r.s,cap:ADB.replay.describe('eclipse',s,act,r,0)}];}
  return null;}
function astral(ch){const A=ADB.astral;
  for(let t=0;t<60;t++){let s=A.init({...A.defaults(),n:4,L:3,skills:true},31+t*11,0,[ch,other(ch)]);s=plies(A,s,5,3);if(s.over||s.turn!==0)continue;
    let act=null;const n=s.n;
    if(ch==='chrono')act={t:'skill',k:'chrono'};
    else if(ch==='nox'){const a=s.c.findIndex(c=>c&&c.o===0&&c.k!=='a'),b=s.c.findIndex(c=>c&&c.o===1&&c.k==='n');act={t:'skill',k:'nox',a,b};}
    else if(ch==='gear'){const e=[];s.c.forEach((c,i)=>{if(!c)e.push(i);});act={t:'skill',k:'gear',cells:[e[0],e[e.length-1]]};}
    else{const q=A.slides(s,0)[0];if(q)act={t:'slide',from:q.from,to:q.to};}
    if(!act||A.check(s,act))continue;const r=A.apply(s,act);if(r.err)continue;
    return[...rest(s,ch,'astral'),{s:r.s,cap:ADB.replay.describe('astral',s,act,r,0)}];}
  return null;}
function fallen(ch){const F=ADB.fallen;let s=F.init({skills:true},2025,0,[ch,other(ch)],'rt');
  for(let i=0;i<13;i++){const p=F.plan(s,0,6);if(!p)break;const r=F.lock(s,0,p.x,p.m);if(r.err)break;s=r.s;s.b[1].pend=0;}
  s.b[0].mana=5;let act=null,hl=[];
  if(ch==='chrono'||ch==='sion'){act=F.planSkill(s,0,10);
    if(!act){for(let y=15;y>=2&&!act;y--)for(let x=0;x<10&&!act;x++){const t=s.b[0].grid[y][x];if(!t||t.k==='O')continue;
      const o=ch==='chrono'?[{k:ch,x,y}]:[[1,0],[-1,0],[0,-1]].map(d=>({k:ch,x,y,dx:d[0],dy:d[1]}));for(const a of o)if(!F.skillCheck(s,0,a)){act=a;break;}}}
    if(act){hl=[[act.x,act.y]];if(act.dx!=null)hl.push([act.x+act.dx,act.y+act.dy]);}}
  else act={k:ch};
  if(!act)return null;const r=F.skill(s,0,act);if(r.err)return null;
  const clr=r.events.filter(e=>e.e==='clear').reduce((q,e)=>q+e.cells.length,0);
  const cap={chrono:clr?`導線を回転 → つながって${clr}セル消去!`:'導線を90°回転させました(ここでつながれば一気に消去!)',sion:clr?`導線を移動 → つながって${clr}セル消去!`:'導線を隣の空きマスへ移動しました',
    nox:'自分と相手の「NEXT」先頭が入れ替わりました',gear:'次に落ちるタイルが、四方向につながる万能ハブ(金の点)になりました'}[ch];
  const nx=(r.s.b[0].queue[0]);
  return[{s,hl,cap:'マナが5たまると、固有スキルが使えます(通電5セルごとにマナ+1)。'},{s,hl,cap:`【${nameOf(ch,'fallen')}】発動!`,flash:true},{s:r.s,hl:[],cap,fc:1}];}
D.build=function(game,ch){const k=game+':'+ch;if(k in D.cache)return D.cache[k];let f=null;
  try{f={rune,eclipse,astral,fallen}[game](ch);}catch(e){console.warn('demo failed',k,e);f=null;}if(f)D.cache[k]=f;return f;};   // a failed build is not cached (the AI used to set the scene is random)
// the looping player
D.player=function(frames,ch,players){
  let i=0,timer=null;const stage=h('div',{class:'demo-stage'}),say=h('div',{class:'say'}),dots=h('div',{class:'demo-dots'});
  const face=h('img',{class:'face',src:ADB.img(ch,'normal'),alt:''});
  const show=k=>{i=(k+frames.length)%frames.length;const f=frames[i];
    if(f.s.g==='fallen'){const wrap=h('div',{class:'row',style:{justifyContent:'center',alignItems:'flex-start'}});const cv=h('canvas');ADB.ui.fallen.drawStatic(cv,f.s.b[0],16,{next:true,hl:f.hl||[]});cv.style.maxWidth='100%';wrap.append(cv);stage.replaceChildren(wrap);}
    else{const out=ADB.ui[f.s.g].render({s:f.s,vs:0,act:-1,submit(){},refresh(){},players,replay:true});stage.replaceChildren(out.el);}
    stage.classList.toggle('flash',!!f.flash);void stage.offsetWidth;
    say.replaceChildren(face,h('div',{class:'bubble2'},f.cap));
    dots.replaceChildren(...frames.map((_,j)=>h('i',{class:j===i?'on':'',onclick:()=>{stop();show(j);}})));};
  const stop=()=>{if(timer){clearInterval(timer);timer=null;}btn.textContent='▶ 再生';};
  const btn=h('button',{class:'btn sm',onclick:()=>{if(timer){stop();return;}btn.textContent='⏸ 停止';timer=setInterval(()=>{if(!el.isConnected){stop();return;}show(i+1);},2600);}},'▶ 再生');
  const el=h('div',{class:'col demo'},stage,say,h('div',{class:'row',style:{justifyContent:'center'}},btn,dots));
  show(0);btn.click();return el;};
})(window);
