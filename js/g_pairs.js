// ===== アルカナ・ペアーズ (pairs) : ENGINE + CPU + registration =====
// Turn based memory game with effects (spec 3.3). Hidden information: the identity of every face-down card.
//   * host-authoritative, pure apply(); the guest only ever receives view(s,1): face-down cards carry NO kind (k:null) and no RNG state.
//   * dev_docs/QA_pairs.md documents every rule that the spec leaves open.
(function(G){
const ADB=G.ADB;
const M={};
// ---------- cards ----------
// kind ids: 0 trap, 1 crown, 2 skip-card pair, 3 peek-card pair, 4 crown #2 (24 cards only), 5.. normal arcana
const KINDS=[
 {t:'trap',name:'混沌の罠',glyph:'🌀',num:'∞'},
 {t:'crown',name:'王冠',glyph:'👑',num:'Ⅰ'},
 {t:'skip',name:'時の砂',glyph:'⏳',num:'Ⅱ'},
 {t:'peek',name:'千里眼',glyph:'👁',num:'Ⅲ'},
 {t:'crown',name:'王笏',glyph:'🔱',num:'Ⅳ'},
 {t:'n',name:'魔術師',glyph:'🪄',num:'Ⅰ'},{t:'n',name:'女教皇',glyph:'📖',num:'Ⅱ'},{t:'n',name:'女帝',glyph:'🌹',num:'Ⅲ'},{t:'n',name:'皇帝',glyph:'🛡️',num:'Ⅳ'},
 {t:'n',name:'戦車',glyph:'🐎',num:'Ⅶ'},{t:'n',name:'力',glyph:'🦁',num:'Ⅷ'},{t:'n',name:'隠者',glyph:'🏮',num:'Ⅸ'},{t:'n',name:'運命の輪',glyph:'☸️',num:'Ⅹ'},
 {t:'n',name:'正義',glyph:'⚖️',num:'Ⅺ'},{t:'n',name:'吊られた男',glyph:'🪢',num:'Ⅻ'},{t:'n',name:'節制',glyph:'🍷',num:'ⅩⅣ'},{t:'n',name:'星',glyph:'⭐',num:'ⅩⅦ'},
 {t:'n',name:'月',glyph:'🌙',num:'ⅩⅧ'},{t:'n',name:'太陽',glyph:'☀️',num:'ⅩⅨ'},{t:'n',name:'審判',glyph:'📯',num:'ⅩⅩ'},{t:'n',name:'世界',glyph:'🌍',num:'ⅩⅩⅠ'}];
M.KINDS=KINDS;
const COLS=4,STALE_MAX=20;
const pts=k=>KINDS[k].t==='crown'?2:1;
const nbr=(i,cols,rows,diag)=>{const x=i%cols,y=(i/cols)|0,o=[];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;if(!diag&&dx&&dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=cols||ny>=rows)continue;o.push(ny*cols+nx);}return o;};
M.neighbors=nbr;
M.defaults=()=>({size:20,skills:true});
M.init=(rules,seed,first,chars)=>{
  rules=Object.assign(M.defaults(),rules||{});const size=rules.size===24?24:20;rules.size=size;
  const s={g:'pairs',rules,rs:seed|0,rev:0,turn:first,over:false,winner:null,chars,cols:COLS,rows:size/COLS,first,
    b:[],up:[],sc:[0,0],won:[[],[]],hand:[[],[]],used:[false,false],skipBy:-1,pins:[],pk:null,last:null,log:[],stale:0,newThisTurn:false,turnNo:0,lastEnd:[0,0],got:{}};   // got = turn index in which a skill card was acquired (usable from a LATER turn only)
  const pool=[];for(let k=5;k<KINDS.length;k++)pool.push(k);
  for(let i=pool.length-1;i>0;i--){const j=ADB.rint(s,i+1);[pool[i],pool[j]]=[pool[j],pool[i]];}
  const kinds=[0,1,2,3];if(size===24)kinds.push(4);
  while(kinds.length<size/2)kinds.push(pool.pop());
  const deck=[];kinds.forEach(k=>{deck.push(k,k);});
  for(let i=deck.length-1;i>0;i--){const j=ADB.rint(s,i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  s.b=deck.map((k,i)=>({u:i,k,st:0,sn:0}));   // u = deal position (carries no information: the deal is random)
  s.nPairs=kinds.length-1;s.nl=s.nPairs;s.tl=2;   // nl = pairs left, tl = unfired traps left (both public counters: views must not need card kinds)
  return s;};
const pushLog=(s,e)=>{e.r=s.rev;s.log.push(e);if(s.log.length>60)s.log.shift();};
const isFaceDown=(s,i)=>i>=0&&i<s.b.length&&s.b[i].st===0&&!s.up.includes(i);
const pairsLeft=s=>s.nl,trapsLeft=s=>s.tl;
M.pairsLeft=pairsLeft;M.trapsLeft=trapsLeft;
function finish(s){s.over=true;s.up=[];s.winner=s.sc[0]===s.sc[1]?-1:s.sc[0]>s.sc[1]?0:1;}
function endTurn(s,ev,seat){
  s.up=[];s.stale=s.newThisTurn?0:s.stale+1;s.newThisTurn=false;s.turnNo++;s.lastEnd[seat]=s.turnNo;
  if(s.skipBy===seat){s.skipBy=-1;ev.push({e:'skipped',seat:1-seat});}   // the opponent's turn is skipped: `seat` plays again
  else s.turn=1-seat;
  if(s.stale>=STALE_MAX)finish(s);}
// Nox's target = index of the opponent's latest MATCHED pair (not a stolen one) that was made since `seat`'s own last turn ended ("直前に"). -1 = none.
M.NOX_RECENT=true;
M.noxTarget=(s,seat)=>{const w=s.won[1-seat];for(let i=w.length-1;i>=0;i--){if(w[i].st)continue;return!M.NOX_RECENT||w[i].tn>=s.lastEnd[seat]?i:-1;}return-1;};
// who may do what: phase 'start' = no card face up, 'one' = one card face up
M.check=(s,a)=>{
  if(s.over)return'over';if(!a||typeof a.t!=='string')return'bad';const seat=s.turn;
  if(a.t==='flip'){if(!Number.isInteger(a.i)||!isFaceDown(s,a.i))return'cell';return null;}
  if(a.t==='skill'){const k=s.chars[seat];if(!s.rules.skills||s.used[seat]||a.k!==k)return'skill';
    if(k==='chrono')return s.up.length===1?null:'phase';
    if(s.up.length)return'phase';
    if(k==='nox')return M.noxTarget(s,seat)>=0?null:'target';
    if(k==='gear'){if(!trapsLeft(s))return'target';const free=s.b.filter((c,i)=>isFaceDown(s,i)&&!s.pins.includes(i)).length;const need=Math.min(4,free);
      const cs=a.cells;if(!Array.isArray(cs)||cs.length!==need||need<1||new Set(cs).size!==cs.length)return'cells';
      return cs.every(i=>Number.isInteger(i)&&isFaceDown(s,i)&&!s.pins.includes(i))?null:'cells';}
    if(k==='sion')return s.nl>0?null:'target';
    return'skill';}
  if(a.t==='card'){if(s.up.length)return'phase';if(!s.hand[seat].includes(a.c))return'card';
    if(s.got[a.c]>=s.turnNo)return'wait';   // spec 3.3: usable from the next turn on (a match keeps the same turn)
    if(a.c==='peek'){const cs=a.cells;if(!Array.isArray(cs)||cs.length!==2||cs[0]===cs[1])return'cells';return cs.every(i=>Number.isInteger(i)&&isFaceDown(s,i))?null:'cells';}
    return a.c==='skip'?null:'card';}
  return'bad';};
// full state only. Never-flipped pairs first (spec); when there is none any remaining pair qualifies, so the skill always works and its availability reveals nothing
M.sionPairs=s=>{const by={},by2={};s.b.forEach((c,i)=>{if(c.st===0&&c.k!==0){(by2[c.k]=by2[c.k]||[]).push(i);if(c.sn===0)(by[c.k]=by[c.k]||[]).push(i);}});
  const f=o=>Object.keys(o).filter(k=>o[k].length===2).map(k=>o[k]);const a=f(by);return a.length?a:f(by2);};
M.apply=(s0,a)=>{
  const err=M.check(s0,a);if(err)return{err};
  const s=ADB.clone(s0);s.rev++;s.pk=null;const seat=s.turn,ev=[];
  if(a.t==='flip'){
    const i=a.i,c=s.b[i],was=c.sn;c.sn=1;if(!was)s.newThisTurn=true;
    pushLog(s,{t:'f',u:c.u,k:c.k,p:i,s:seat});
    if(!s.up.length){
      if(c.k===0){   // shuffle trap as the FIRST card: fires at once, is used up, ends the turn
        let el=nbr(i,s.cols,s.rows,false).filter(j=>isFaceDown(s,j)&&!s.pins.includes(j));
        if(el.length<3)el=nbr(i,s.cols,s.rows,true).filter(j=>isFaceDown(s,j)&&!s.pins.includes(j));
        const before=el.map(j=>s.b[j]),perm=el.slice();
        if(el.length>=2){for(let t=0;t<6;t++){for(let x=perm.length-1;x>0;x--){const y=ADB.rint(s,x+1);[perm[x],perm[y]]=[perm[y],perm[x]];}if(perm.some((p,x)=>p!==el[x]))break;}
          if(perm.every((p,x)=>p===el[x])){[perm[0],perm[1]]=[perm[1],perm[0]];}}
        const moves=[];el.forEach((from,x)=>{const to=perm[x];if(to!==from)moves.push({u:s.b[from].u,from,to});});
        const nb=s.b.slice();el.forEach((from,x)=>{nb[perm[x]]=before[x];});s.b=nb;
        s.b[i].st=2;s.tl--;s.newThisTurn=true;
        if(moves.length)pushLog(s,{t:'m',mv:moves.map(m=>[m.u,m.from,m.to]),s:seat});
        s.last={t:'trap',seat,pos:i,u:c.u,k:0,moves,zone:el};
        ev.push({e:'flip',seat,pos:i},{e:'trap',seat,pos:i,n:moves.length});
        endTurn(s,ev,seat);
      }else{c.st=1;s.up=[i];s.last={t:'flip',seat,pos:i,u:c.u,k:c.k};ev.push({e:'flip',seat,pos:i});}
    }else{
      const j=s.up[0],c1=s.b[j];ev.push({e:'flip',seat,pos:i});
      const cells=[{pos:j,u:c1.u,k:c1.k},{pos:i,u:c.u,k:c.k}];
      if(c1.k===c.k&&c.k!==0){
        c1.st=2;c.st=2;const p=pts(c.k);s.sc[seat]+=p;s.won[seat].push({k:c.k,p,tn:s.turnNo});s.stale=0;s.newThisTurn=false;s.up=[];
        const t=KINDS[c.k].t;if(t==='skip'||t==='peek'){s.hand[seat].push(t);s.got[t]=s.turnNo;}
        s.last={t:'match',seat,cells,pts:p,kt:t};ev.push({e:'match',seat,k:c.k,pts:p,kt:t});
        s.nl--;if(!s.nl)finish(s);
      }else{c1.st=0;c.st=0;s.last={t:'miss',seat,cells};ev.push({e:'miss',seat});endTurn(s,ev,seat);}
    }
  }else if(a.t==='skill'){
    const k=s.chars[seat];s.used[seat]=true;ev.push({e:'skill',seat,k});
    if(k==='chrono'){const j=s.up[0];s.b[j].st=0;s.up=[];s.last={t:'chrono',seat,pos:j,u:s.b[j].u,k:s.b[j].k};}
    else if(k==='nox'){const w=s.won[1-seat],ix=M.noxTarget(s0,seat),top=w[ix];s.sc[1-seat]--;s.sc[seat]++;
      if(top.p>1)top.p--;else w.splice(ix,1);s.won[seat].push({k:top.k,p:1,st:1,tn:s.turnNo});s.last={t:'nox',seat,k:top.k};ev.push({e:'steal',seat});}
    else if(k==='gear'){a.cells.forEach(i=>s.pins.push(i));s.last={t:'gear',seat,cells:a.cells.slice()};}
    else if(k==='sion'){const ps=M.sionPairs(s),p=ps[ADB.rint(s,ps.length)];s.pk={seat,cells:p.slice(),faces:p.map(i=>s.b[i].k),ms:3000,src:'sion',rev:s.rev};s.last={t:'sion',seat,cells:p.slice()};}
  }else if(a.t==='card'){
    s.hand[seat].splice(s.hand[seat].indexOf(a.c),1);ev.push({e:'card',seat,c:a.c});
    if(a.c==='skip'){s.skipBy=seat;s.last={t:'skipcard',seat};}
    else{s.pk={seat,cells:a.cells.slice(),faces:a.cells.map(i=>s.b[i].k),ms:1000,src:'peek',rev:s.rev};s.last={t:'peekcard',seat,cells:a.cells.slice()};}
  }
  return{s,ev,confirmed:true};};
M.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;return t;};
M.byTime=s=>s.sc[0]===s.sc[1]?-1:s.sc[0]>s.sc[1]?0:1;
M.scores=s=>s.sc.slice();
// what `seat` may see: kinds of face-up cards only; peeks only for their owner; no RNG state
M.view=(s,seat)=>{const t=ADB.clone(s);t.rs=0;
  t.b.forEach(c=>{if(c.st!==1)c.k=null;});
  // a peek is private as a whole: not only the faces but also WHERE it looked (Sion's two cells are a pair!)
  if(t.pk&&t.pk.seat!==seat)t.pk=null;
  if(t.last&&t.last.seat!==seat&&(t.last.t==='sion'||t.last.t==='peekcard'))delete t.last.cells;
  return t;};
M.cover=s=>!!(s.pk&&s.pk.rev===s.rev&&s.pk.seat===s.turn);   // hot-seat: hide the screen while the mover's secret peek appears
M.panic=(s,seat)=>!s.over&&s.sc[1-seat]-s.sc[seat]>=3&&pairsLeft(s)<=Math.ceil(s.nPairs/2);

// ---------- CPU ----------
// Memory model (spec 3.3): every card the CPU sees being flipped is remembered with probability ret (EASY .35 / NORMAL .7 / HARD .95);
// EASY additionally forgets everything older than the last 2 turns; shuffle-trap moves are tracked with probability trk (EASY .05 / NORMAL .25-.45 / HARD .97),
// otherwise the CPU keeps believing the OLD position (it flips a wrong card, like a person who lost track).
const P_RET={easy:[.3,.4],normal:[.55,.85],hard:[.94,.97]},P_TRK={easy:.05,normal:[.25,.45],hard:.97};
function ingest(s,mem,level,rnd){
  const T=M.TUNE||{},ret=T.ret!=null?T.ret:ADB.cpuParam(level,P_RET),trk=T.trk!=null?T.trk:ADB.cpuParam(level,P_TRK),tier=ADB.cpuTier(level);
  mem.m=mem.m||{};mem.lastR=mem.lastR==null?-1:mem.lastR;mem.ready=mem.ready||{};
  const where={};s.b.forEach((c,i)=>{where[c.u]=i;});
  for(const e of s.log){if(e.r<=mem.lastR)continue;
    if(e.t==='f'){if(e.k!==0&&s.b[e.p]&&rnd()<ret)mem.m[e.u]={k:e.k,pos:e.p,t:s.turnNo};}
    else if(e.t==='m'){for(const[u,from,to]of e.mv){const m=mem.m[u];if(m&&rnd()<trk)m.pos=to;}}}
  if(s.pk&&s.pk.faces&&s.pk.rev!==mem.pkRev){mem.pkRev=s.pk.rev;s.pk.cells.forEach((p,i)=>{if(rnd()<(tier==='easy'?.5:ret))mem.m[s.b[p].u]={k:s.pk.faces[i],pos:p,t:s.turnNo};});}
  mem.lastR=s.rev;
  for(const u in mem.m){const m=mem.m[u];const c=s.b[where[u]];
    if(!c||c.st===2||(tier==='easy'&&s.turnNo-m.t>=3))delete mem.m[u];}
  return where;}
M.ai=(s,level,ctx)=>{
  const me=s.turn,rnd=ctx.rnd||Math.random,mem=ctx.mem,tier=ctx.tier||ADB.cpuTier(level);
  ingest(s,mem,level,rnd);
  const eps=(M.TUNE&&M.TUNE.eps!=null)?M.TUNE.eps:ADB.cpuParam(level,{easy:.3,normal:[.1,.04],hard:.0});
  const memArr=Object.keys(mem.m).map(u=>({u:+u,...mem.m[u]})).filter(m=>s.b[m.pos]&&s.b[m.pos].st===0&&!s.up.includes(m.pos));
  const posKnown=new Set(memArr.map(m=>m.pos));
  const byK={};memArr.forEach(m=>{(byK[m.k]=byK[m.k]||[]).push(m);});
  const pairsK=Object.keys(byK).filter(k=>+k!==0&&byK[k].length>=2);
  const singles=Object.keys(byK).filter(k=>+k!==0&&byK[k].length===1);
  const downs=[];s.b.forEach((c,i)=>{if(isFaceDown(s,i))downs.push(i);});
  const unknown=downs.filter(i=>!posKnown.has(i));
  const pickUnknown=()=>{let pool=unknown;const pref=ADB.cpuParam(level,{easy:0,normal:.7,hard:.95});
    const fresh=unknown.filter(i=>s.b[i].sn===0);if(fresh.length&&rnd()<pref)pool=fresh;if(!pool.length)pool=downs;return pool[Math.floor(rnd()*pool.length)];};
  const rndDown=()=>downs[Math.floor(rnd()*downs.length)];
  const rem=pairsLeft(s),sk=s.rules.skills&&!s.used[me];
  mem.ready=mem.ready||{};
  const ready=(key,delay)=>{if(mem.ready[key]==null)mem.ready[key]=s.turnNo;return tier!=='easy'||s.turnNo-mem.ready[key]>=delay;};
  const ch=s.chars[me];
  // ---- phase 'one': a card is face up ----
  if(s.up.length===1){
    const j=s.up[0],k1=s.b[j].k;
    const mate=memArr.find(m=>m.k===k1&&m.pos!==j);
    if(mate&&rnd()>eps)return{t:'flip',i:mate.pos};
    if(sk&&ch==='chrono'&&!mate&&unknown.length>=5&&singles.length>=1&&rnd()<ADB.cpuParam(level,{easy:.15,normal:.4,hard:.8})&&ready('chrono',2))return{t:'skill',k:'chrono'};
    // second card: explore (unknown) or play safe with a known card when the risk of feeding the opponent is high
    const risk=singles.length/Math.max(1,unknown.length);
    const thr=ADB.cpuParam(level,{easy:9,normal:9,hard:.3});   // the "flip a known card" safety play is an expert technique: HARD only
    if(memArr.length&&risk>=thr&&rem>2){const safe=memArr.filter(m=>m.k!==k1);if(safe.length)return{t:'flip',i:safe[Math.floor(rnd()*safe.length)].pos};}
    const cand=unknown.filter(i=>i!==j);return{t:'flip',i:cand.length?(()=>{const f=cand.filter(i=>s.b[i].sn===0);const pool=f.length&&rnd()<ADB.cpuParam(level,{easy:0,normal:.7,hard:.95})?f:cand;return pool[Math.floor(rnd()*pool.length)];})():downs.filter(i=>i!==j)[0]};
  }
  // ---- phase 'start' ----
  const kn=pairsK.length>0;
  // skill cards / character skills (tier decides when)
  if(!kn){
    if(s.hand[me].includes('peek')&&s.got.peek<s.turnNo&&unknown.length>=4&&ready('peek',2)){const f=unknown.filter(i=>s.b[i].sn===0),pool=f.length>=2?f:unknown;const a=pool.splice(Math.floor(rnd()*pool.length),1)[0],b=pool[Math.floor(rnd()*pool.length)];return{t:'card',c:'peek',cells:[a,b]};}
    if(s.hand[me].includes('skip')&&s.got.skip<s.turnNo&&s.skipBy!==me&&ready('skip',2)&&(tier==='easy'?rnd()<.4:singles.length>=(tier==='hard'?2:1)||rem<=4))return{t:'card',c:'skip'};
    if(sk&&ch==='sion'&&s.nl>0&&ready('sion',2))return{t:'skill',k:'sion'};
  }
  if(sk&&ch==='nox'&&M.noxTarget(s,me)>=0){const top=s.won[1-me][M.noxTarget(s,me)];   // the chance only lasts for this turn
    if(tier==='easy'?rnd()<.25:(rem<=6||top.p>=2||s.sc[1-me]>=s.sc[me]||rnd()<.2))return{t:'skill',k:'nox'};}
  if(sk&&ch==='gear'&&trapsLeft(s)&&ready('gear',2)&&(memArr.length>=3||(tier==='easy'&&rnd()<.2))){
    const free=downs.filter(i=>!s.pins.includes(i));const need=Math.min(4,free.length);
    const kn2=free.filter(i=>posKnown.has(i)),rest=free.filter(i=>!posKnown.has(i));
    const cells=kn2.concat(rest).slice(0,need);return{t:'skill',k:'gear',cells};}
  if(kn&&rnd()>eps){const g=byK[pairsK[0]];return{t:'flip',i:g[0].pos};}
  // HARD: a known trap is a free "pass" that reveals nothing when exploring would feed the opponent
  if(tier==='hard'&&singles.length>=3&&unknown.length&&mem.m){const tr=memArr.find(m=>m.k===0);if(tr&&s.b[tr.pos].st===0)return{t:'flip',i:tr.pos};}
  if(!unknown.length||(kn&&rnd()<eps))return{t:'flip',i:rndDown()};
  // known single partner is unknown: explore a fresh card
  return{t:'flip',i:pickUnknown()};};

// ---------- replay text / explanation / sounds ----------
const kn=k=>KINDS[k]?KINDS[k].name:'?';
const rc=(s,i)=>`${((i/s.cols)|0)+1}行${i%s.cols+1}列`;
const NM=(room,sd)=>room&&room.players&&room.players[sd]?room.players[sd].name:'P'+(sd+1);
function describe(prev,a,r,seat){const s=r.s,L=s.last||{};
  if(a.t==='flip'){
    if(L.t==='flip')return`${rc(prev,a.i)}をめくる(${kn(L.k)})`;
    if(L.t==='trap')return`${rc(prev,a.i)}をめくる:混沌の罠が発動(${L.moves.length}枚が入れ替わる)`;
    if(L.t==='match')return`${rc(prev,a.i)}をめくる:ペア成立 ${kn(L.cells[0].k)} +${L.pts}点`;
    if(L.t==='miss')return`${rc(prev,a.i)}をめくる:不一致(${kn(L.cells[0].k)} / ${kn(L.cells[1].k)})`;}
  if(a.t==='skill'){const k=a.k;return k==='chrono'?'リトライ・フリップ:1枚目を伏せ直した':k==='nox'?'ペア強奪:相手のペアを1点分奪った':k==='gear'?'ロックピン:4マスを固定':'千里眼:1ペアを透視(自分のみ)';}
  if(a.t==='card')return a.c==='skip'?'時の砂:相手の次の手番をスキップ':'千里眼カード:2枚を透視(自分のみ)';
  return'';}
function explain(room,res,hist){
  const s=hist[hist.length-1].s;if(!s||!s.sc)return null;const w=res.winner;
  if(w<0)return{head:`同点(${s.sc[0]}-${s.sc[1]})で引き分けでした`,lines:['記憶力の差が出ませんでした。再戦で決着をつけましょう。']};
  const won=s.won[w],crowns=won.filter(x=>KINDS[x.k]&&KINDS[x.k].t==='crown').length,stolen=won.some(x=>x.st);
  const lines=[`${NM(room,w)}は ${won.length}組(${s.sc[w]}点)を獲得。相手は ${s.sc[1-w]}点`];
  if(crowns)lines.push(`王冠ペアを${crowns}組取りました(2点ずつ)`);
  if(stolen)lines.push('ペア強奪で1点を奪っています');
  if(res.reason==='retire'||res.reason==='time')lines.push('相手のリタイア/時間切れによる決着です');
  return{head:`${NM(room,w)}の勝利:${s.sc[w]}-${s.sc[1-w]}`,lines};}
function sfx(e,o){const S=ADB.snd,V=ADB.voice;const ve=k=>{try{V&&V.event('gev',{g:'pairs',e:k});}catch(x){}};
  if(e.e==='flip')S.play('flip');
  else if(e.e==='match'){S.play(e.kt==='crown'?'special':'connect',0,.25);if(e.kt==='crown')ve('crown');else if(e.kt==='skip'||e.kt==='peek'){S.play('mana',0,.5);ve('skillcard');}else ve('pair');}
  else if(e.e==='miss')S.play('drop',0,.35);
  else if(e.e==='trap'){S.play('trap',0,.2);S.play('swap',0,.9);ve('trap');}
  else if(e.e==='card')S.play('mana');
  else if(e.e==='steal')S.play('capture');
  else if(e.e==='skipped')S.play('pass',0,.4);}

ADB.registerGame({
  id:'pairs',name:'アルカナ・ペアーズ',en:'ARCANA PAIRS',desc:'効果付きの神経衰弱',
  genre:'puzzle',control:'mouse',flavour:'turn',
  enabled:true,implemented:true,isNew:true,glyph:'🃏',color:'#e8c978',
  hidden:true,thinkMs:true,
  mod:M,
  rules:[{k:'size',label:'カード枚数',type:'seg',options:[[20,'4×5(20枚・9組+罠1組)'],[24,'4×6(24枚・11組+罠1組)']],def:20},{k:'skills',label:'固有スキル',type:'tog',def:true}],
  normalizeRules:r=>{r.size=r.size===24?24:20;return r;},
  levelHint:'CPUの記憶力が変わります(初級=35%・中級=70%・上級=95%を覚え、上級はシャッフルでの移動も追跡)。',
  howto:[
    '4×5(20枚)または4×6(24枚)のカードを、1ターンに2枚ずつめくる神経衰弱です。同じ絵柄が揃えば「ペア成立」で1点を獲得し、続けてもう一度めくれます。そろわなければカードは伏せ直され、相手の番になります。',
    '・金枠の王冠ペアは2点。全てのペアがなくなったとき、得点が高い方の勝ちです(同点は引き分け)。',
    '・混沌の罠(2枚):1枚目にめくった瞬間に発動し、隣り合う裏向きカードの位置がアニメーションで入れ替わります。罠は使い切りで消え、そのターンは終了します(2枚目にめくった場合は何も起きません)。',
    '・時の砂/千里眼のペア:揃えると得点と同時にスキルカードを獲得。時の砂=次の相手の番をスキップ、千里眼=好きな2枚を1秒だけ自分だけ透視。手に入れた番では使えず、次の自分の番から、番の最初(まだ1枚もめくっていない時)に使えます。',
    '・キャラ固有スキル(1試合1回・ONのとき):クロノ=1枚目を伏せてやり直す/ノクス=相手が直前の番に揃えたペアから1点を奪う/ギア=4マスにロックピン(罠の入れ替え対象外に)/シオン=まだ誰もめくっていない1ペアの場所を3秒だけ自分に透視。',
    '・新しいカードが1枚もめくられず、ペアも成立しないまま20ターン続いた場合は、その時点の得点で決着します(引き延ばし防止)。',
    '・カードは「1回目のクリックでプレビュー、同じカードをもう一度クリックで確定」。右クリック/空白クリックで取り消し。'],
  slides:[
    {glyph:'🃏',head:'2枚めくってペアを作る',cap:'揃えれば1点で、続けてもう一度めくれます。金枠の王冠ペアは2点です。'},
    {glyph:'🌀',head:'混沌の罠',cap:'罠を1枚目にめくると、隣の裏向きカードの位置が入れ替わります。記憶力が試されます。'},
    {glyph:'⏳',head:'スキルカード',cap:'時の砂は相手の番をスキップ、千里眼は2枚を1秒だけ自分だけ透視できます。'},
    {glyph:'✨',head:'キャラ固有スキル',cap:'やり直し・ペア強奪・ロックピン・千里眼。1試合1回の切り札で流れを変えましょう。'}],
  skills:{
    chrono:['リトライ・フリップ','1枚目をめくった後、2枚目をめくる前に1枚目を伏せてやり直す(1回)'],
    nox:['ペア強奪','相手が直前の番に揃えたペアから、1点分を盗み取る(1回)'],
    gear:['ロックピン','盤面の4マスにロックピンを打ち、シャッフル罠で動かないようにする(1回)'],
    sion:['千里眼','まだ誰もめくっていないカードから1ペアの場所を、3秒だけ自分にだけ見せる(1回)']},
  describe,explain,sfx,panic:M.panic,scores:M.scores,cover:M.cover
});
})(window);
