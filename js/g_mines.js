// ===== シフト・マインズ (mines) : ENGINE + CPU + registration =====
// Turn-based, host-authoritative, hidden information (the mine layout never leaves the host: see M.view).
// Rules summary (see dev_docs/QA_mines.md for every decision and every deviation from the spec):
//  * 8x8 shared board, N mines. One cell per turn: safe = +1, mine = -3 (the mine vanishes). No cascade during play. The turn passes.
//  * Brave bonus (rule option, default ON): a safe cell next to a number that was NOT provably safe from public information is worth +2.
//  * At the start the engine pre-opens one region (no points) with an even number of cells and at least one provably safe cell.
//  * Every `shift` completed turns every mine walks one step to a neighbouring UNOPENED safe cell; number hints are recomputed.
//  * Sensors (free action, stock per player): private 3x3 mine count, active until the end of the owner's next turn, public marker, public alarm.
//  * Skills (free action, once per match): chrono skip next shift + act twice / nox steal a sensor (precise) / gear scan a line (private) / sion shield (passive).
(function(G){
const ADB=G.ADB;
const N=8,NC=64;
const NB=[];for(let i=0;i<NC;i++){const r=i>>3,c=i&7,a=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const rr=r+dr,cc=c+dc;if(rr>=0&&rr<N&&cc>=0&&cc<N)a.push(rr*N+cc);}NB.push(a);}
const AREA=NB.map((a,i)=>[i].concat(a));
const M={};
const isI=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<b;
M.defaults=()=>({mines:10,shift:3,sensors:3,bold:true,skills:true});
const norm=r=>{r=r||{};const d=M.defaults(),o={};for(const k in d)o[k]=r[k]===undefined?d[k]:r[k];
  o.mines=[8,10,12].includes(o.mines)?o.mines:10;o.shift=[0,2,3,4].includes(o.shift)?o.shift:3;o.sensors=[0,2,3].includes(o.sensors)?o.sensors:3;o.skills=!!o.skills;o.bold=!!o.bold;return o;};
const cnt=(mine,i)=>{let n=0;const a=NB[i];for(let k=0;k<a.length;k++)n+=mine[a[k]];return n;};
function refresh(s){for(let i=0;i<NC;i++)s.num[i]=s.st[i]!==0?cnt(s.mine,i):-1;}
function removeSensorAt(s,i){for(const o of[0,1])s.sens[o]=s.sens[o].filter(x=>x.p!==i);}
function flood(s,i,seat){const out=[];const stack=[i];
  while(stack.length){const c=stack.pop();if(s.st[c]!==0||s.mine[c])continue;s.st[c]=1;s.own[c]=seat;out.push(c);removeSensorAt(s,c);if(cnt(s.mine,c)===0)for(const j of NB[c])if(s.st[j]===0)stack.push(j);}
  return out;}
function lineCells(l,x){const o=[];for(let k=0;k<N;k++)o.push(l==='r'?x*N+k:k*N+x);return o;}
const unopenedSafe=s=>{for(let i=0;i<NC;i++)if(s.st[i]===0&&!s.mine[i])return true;return false;};

// ---------------- probability analysis (exact enumeration on the frontier) ----------------
const binom=(()=>{const T=[];for(let n=0;n<=NC;n++){T[n]=[1];for(let k=1;k<=n;k++)T[n][k]=(T[n-1][k-1]||0)+((k<=n-1?T[n-1][k]:0)||0);}return(n,k)=>(k<0||k>n||n<0)?0:T[n][k];})();
// S: {st,num,left,sens:[{p,n}] (own readings),scan:{l,x,n,sh},shifts}  ->  {p:[NC] (-1 for opened), safe:[cells], mine:[cells], approx:bool}
function analyse(S,opt){
  const st=S.st,cons=[],seen=new Set();opt=opt||{};
  const add=(vs,sum)=>{if(!vs.length)return;const key=vs.join(',')+'|'+sum;if(seen.has(key))return;seen.add(key);cons.push({v:vs,s:sum});};
  for(let i=0;i<NC;i++)if(st[i]!==0&&S.num[i]>=0){const vs=NB[i].filter(j=>st[j]===0);add(vs,S.num[i]);}
  for(const x of S.sens||[])if(x.n!=null&&x.n>=0){add(AREA[x.p].filter(j=>st[j]===0),x.n);if(x.m!=null&&st[x.p]===0)add([x.p],x.m);}
  const sc=S.scan;if(sc&&sc.sh===S.shifts){const vs=[];for(let k=0;k<N;k++){const j=sc.l==='r'?sc.x*N+k:k*N+sc.x;if(st[j]===0)vs.push(j);}add(vs,sc.n);for(const j of sc.at||[])if(st[j]===0)add([j],1);}
  const closed=[];for(let i=0;i<NC;i++)if(st[i]===0)closed.push(i);
  const inF=new Array(NC).fill(-1);const front=[];for(const c of cons)for(const v of c.v)if(inF[v]<0){inF[v]=front.length;front.push(v);}
  // union-find
  const par=front.map((_,i)=>i);const fd=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;};
  for(const c of cons){const r0=fd(inF[c.v[0]]);for(let k=1;k<c.v.length;k++){const r1=fd(inF[c.v[k]]);if(r1!==r0)par[r1]=r0;}}
  const comps=new Map();for(let i=0;i<front.length;i++){const r=fd(i);if(!comps.has(r))comps.set(r,{vars:[],cons:[]});comps.get(r).vars.push(front[i]);}
  for(const c of cons){comps.get(fd(inF[c.v[0]])).cons.push(c);}
  let approx=false;const lim=opt.limit||60000;
  const res=[];
  for(const comp of comps.values()){
    comp.vars.sort((a,b)=>a-b);const nv=comp.vars.length,loc=new Map();comp.vars.forEach((v,i)=>loc.set(v,i));
    const cs=comp.cons.map(c=>({v:c.v.map(x=>loc.get(x)),s:c.s}));
    const cOf=Array.from({length:nv},()=>[]);cs.forEach((c,ci)=>c.v.forEach(x=>cOf[x].push(ci)));
    const rem=cs.map(c=>c.s),un=cs.map(c=>c.v.length);const ct=new Array(nv+1).fill(0),vc=Array.from({length:nv+1},()=>new Array(nv).fill(0)),asg=new Array(nv).fill(0);let nodes=0,ab=false;
    const rec=(k,m)=>{if(ab)return;if(++nodes>lim){ab=true;return;}
      if(k===nv){ct[m]++;for(let x=0;x<nv;x++)if(asg[x])vc[m][x]++;return;}
      const cl=cOf[k];
      for(let val=0;val<2;val++){let ok=true;for(const ci of cl){un[ci]--;if(val)rem[ci]--;}
        for(const ci of cl)if(rem[ci]<0||rem[ci]>un[ci]){ok=false;break;}
        if(ok){asg[k]=val;rec(k+1,m+val);}
        for(const ci of cl){un[ci]++;if(val)rem[ci]++;}}};
    rec(0,0);
    if(ab){approx=true;const p=comp.vars.map((v,i)=>{let a=0,n=0;for(const ci of cOf[i]){a+=cs[ci].s/cs[ci].v.length;n++;}return n?Math.min(1,a/n):.2;});
      const tot=Math.round(p.reduce((a,b)=>a+b,0));const c2=new Array(nv+1).fill(0);c2[Math.min(nv,tot)]=1;res.push({vars:comp.vars,ct:c2,pv:p,fixed:true});}
    else res.push({vars:comp.vars,ct,vc,nv});
  }
  const L=S.left,r=closed.length-front.length;
  const conv=(a,b)=>{const o=new Array(a.length+b.length-1).fill(0);for(let i=0;i<a.length;i++)if(a[i])for(let j=0;j<b.length;j++)o[i+j]+=a[i]*b[j];return o;};
  const p=new Array(NC).fill(-1);for(const i of closed)p[i]=0;
  const others=res.map((_,ci)=>{let g=[1];res.forEach((c,cj)=>{if(cj!==ci)g=conv(g,c.ct);});return g;});
  let all=[1];for(const c of res)all=conv(all,c.ct);
  let total=0,restExp=0;for(let k=0;k<all.length;k++){const w=all[k]*binom(r,L-k);total+=w;restExp+=w*(L-k);}
  if(!(total>0)){ // inconsistent (should not happen): uniform fallback
    for(const i of closed)p[i]=Math.min(1,Math.max(0,L/Math.max(1,closed.length)));return{p,safe:[],mine:[],approx:true};}
  const restSet=new Set(closed.filter(i=>inF[i]<0));
  for(const i of restSet)p[i]=r>0?restExp/total/r:0;
  res.forEach((c,ci)=>{const o=others[ci];
    if(c.fixed){c.vars.forEach((v,i)=>p[v]=c.pv[i]);return;}
    const acc=new Array(c.nv).fill(0);
    for(let k=0;k<c.ct.length;k++){if(!c.ct[k])continue;for(let k2=0;k2<o.length;k2++){if(!o[k2])continue;const w=o[k2]*binom(r,L-k-k2);if(!w)continue;for(let x=0;x<c.nv;x++)acc[x]+=c.vc[k][x]*w;}}
    c.vars.forEach((v,i)=>p[v]=acc[i]/total);});
  const safe=[],mine=[];for(const i of closed){if(p[i]<1e-9)safe.push(i);else if(p[i]>1-1e-9)mine.push(i);}
  return{p,safe,mine,approx};
}
M.analyse=analyse;

// ---------------- init ----------------
M.init=(rules,seed,first,chars)=>{
  const R=norm(rules);
  const s={g:'mines',rules:R,rs:seed|0,rev:0,turn:first|0,over:false,winner:null,chars:(chars||['chrono','nox']).slice(),first:first|0,
    n:N,mine:new Array(NC).fill(0),st:new Array(NC).fill(0),own:new Array(NC).fill(-1),num:new Array(NC).fill(-1),
    sc:[0,0],bm:[0,0],op:[0,0],br:[0,0],left:R.mines,tc:0,shifts:0,sens:[[],[]],stock:[R.sensors,R.sensors],scan:[null,null],
    sk:[R.skills?1:0,R.skills?1:0],skip:0,again:[0,0],quiet:false,last:null,start:-1};
  for(let tries=0;tries<200;tries++){
    s.mine.fill(0);s.st.fill(0);s.own.fill(-1);
    const s0=ADB.rint(s,NC);const ban=new Set(AREA[s0]);
    const pool=[];for(let i=0;i<NC;i++)if(!ban.has(i))pool.push(i);
    for(let k=0;k<R.mines;k++){const j=k+ADB.rint(s,pool.length-k);const t=pool[k];pool[k]=pool[j];pool[j]=t;s.mine[pool[k]]=1;}
    const opened=flood(s,s0,-1);refresh(s);s.start=s0;
    if(opened.length<14||opened.length>30||opened.length%2!==0)continue;   // even number of pre-opened cells => an even number of safe cells remain (no free parity advantage for the first player)
    if(analyse(s).safe.length>=1)break;
  }
  return s;
};

// ---------------- apply ----------------
function shiftMines(s,ev){
  const list=[];for(let i=0;i<NC;i++)if(s.mine[i])list.push(i);
  for(let i=list.length-1;i>0;i--){const j=ADB.rint(s,i+1);const t=list[i];list[i]=list[j];list[j]=t;}
  const moves=[];
  for(const m of list){const cand=NB[m].filter(j=>s.st[j]===0&&!s.mine[j]);if(!cand.length)continue;const j=cand[ADB.rint(s,cand.length)];s.mine[m]=0;s.mine[j]=1;moves.push([m,j]);}
  s.shifts++;refresh(s);
  ev.push({e:'shift',k:s.shifts});
  s.scan=[null,null];      // a line scan is a snapshot: it expires when the mines move
  for(const o of[0,1])for(const x of s.sens[o]){const ar=new Set(AREA[x.p]);let hit=false;for(const[f,t]of moves)if(ar.has(t)&&!ar.has(f))hit=true;
    if(hit){x.al=s.shifts;ev.push({e:'alarm',seat:o,i:x.p});}}
}
// score, then fewer mines hit, then more brave successes, then a draw
function winnerOf(s){for(const[k,dir]of[['sc',1],['bm',-1],['br',1]]){const d=(s[k][0]-s[k][1])*dir;if(d)return d>0?0:1;}return -1;}
function endTurn(s,ev,seat){
  refresh(s);
  if(s.again[seat]){      // chrono: one extra action; the shift clock does not advance for the first of the two
    s.again[seat]=0;
    if(!ev.some(e=>e.e==='boom')){if(!unopenedSafe(s)){s.over=true;s.winner=winnerOf(s);}else ev.push({e:'again',seat});return;}}
  s.tc++;
  for(const o of[0,1])s.sens[o]=s.sens[o].filter(x=>s.tc<x.from+3);
  if(!unopenedSafe(s)){s.over=true;s.winner=winnerOf(s);return;}
  const R=s.rules;
  if(R.shift>0&&s.tc%R.shift===0){if(s.skip){s.skip=0;ev.push({e:'shiftskip'});}else shiftMines(s,ev);}
  s.turn=1-seat;
}
const hasSecret=(s,o)=>s.sens[o].length>0||!!s.scan[o];
// is cell i provably safe from what everybody can see? (numbers and the mine counter; not sensors / scans / the layout)
const publicInfo=s=>{const num=s.st.map((v,j)=>v!==0&&s.mine?cnt(s.mine,j):s.num[j]);return{st:s.st,num,left:s.left,sens:[],scan:null,shifts:s.shifts};};
function publicSafe(s,i){const A=analyse(publicInfo(s),{limit:400000});return A.p[i]<1e-9;}
const touchesOpen=(s,i)=>NB[i].some(j=>s.st[j]!==0);      // only cells next to a number can earn the bonus (blind shots into the open sea do not)
M.apply=(s0,a)=>{
  if(!s0||s0.over)return{err:'over'};if(!a||typeof a!=='object')return{err:'bad'};
  const s=ADB.clone(s0);s.rev++;const seat=s.turn,ev=[],R=s.rules;s.last=null;
  s.quiet=a.t!=='open'&&hasSecret(s0,seat);      // hot-seat: no second cover if this player was already looking at secrets
  if(a.t==='open'){
    if(!isI(a.i,0,NC))return{err:'bad'};const i=a.i;if(s.st[i]!==0)return{err:'opened'};
    removeSensorAt(s,i);
    if(s.mine[i]){s.mine[i]=0;s.left--;s.own[i]=seat;
      if(s.chars[seat]==='sion'&&s.sk[seat]){s.st[i]=3;s.sk[seat]=0;ev.push({e:'skill',seat,k:'sion'},{e:'guard',seat,i});s.last={t:'guard',seat,cells:[i]};}
      else{s.st[i]=2;s.sc[seat]-=3;s.bm[seat]++;ev.push({e:'boom',seat,i});s.last={t:'boom',seat,cells:[i]};}}
    else{
      // brave bonus: judged from PUBLIC information only (numbers + mine counter), never from the layout or private readings
      const brave=!!R.bold&&touchesOpen(s0,i)&&!publicSafe(s0,i),pts=brave?2:1;
      s.st[i]=1;s.own[i]=seat;s.sc[seat]+=pts;s.op[seat]++;if(brave)s.br[seat]++;
      ev.push({e:'open',seat,n:pts,i,brave});s.last={t:'open',seat,cells:[i],pts,i};}
    endTurn(s,ev,seat);return{s,ev,confirmed:true};}
  if(a.t==='sensor'){
    if(!isI(a.i,0,NC))return{err:'bad'};if(!R.sensors||s.stock[seat]<=0)return{err:'nostock'};if(s.st[a.i]!==0)return{err:'opened'};
    if(s.sens[0].concat(s.sens[1]).some(x=>x.p===a.i))return{err:'dup'};
    s.stock[seat]--;s.sens[seat].push({p:a.i,from:s.tc,al:0});ev.push({e:'sensor',seat,i:a.i});return{s,ev,confirmed:false};}
  if(a.t==='skill'){
    if(!R.skills||!s.sk[seat])return{err:'nosk'};const c=s.chars[seat];if(a.k!==c)return{err:'char'};
    if(c==='chrono'){if(R.shift)s.skip=1;s.again[seat]=1;}
    else if(c==='nox'){
      // steal a placed enemy sensor (from = its cell); if the opponent has none on the board, from = -1 takes one out of their stock
      if(!R.sensors)return{err:'nosensor'};if(!isI(a.to,0,NC)||!(a.from===-1||isI(a.from,0,NC)))return{err:'bad'};
      const k=a.from===-1?-1:s.sens[1-seat].findIndex(x=>x.p===a.from);
      if(a.from===-1){if(s.sens[1-seat].length||s.stock[1-seat]<=0)return{err:'nosensor'};}else if(k<0)return{err:'nosensor'};
      if(s.st[a.to]!==0)return{err:'opened'};if(a.to!==a.from&&s.sens[0].concat(s.sens[1]).some(x=>x.p===a.to))return{err:'dup'};
      if(k<0)s.stock[1-seat]--;else s.sens[1-seat].splice(k,1);
      s.sens[seat].push({p:a.to,from:s.tc,al:0,pr:1});}      // a stolen sensor is a precise one (also reads its own cell)
    else if(c==='gear'){if((a.l!=='r'&&a.l!=='c')||!isI(a.x,0,N))return{err:'bad'};const hit=lineCells(a.l,a.x).filter(j=>s.mine[j]);const at=[],pool=hit.slice();while(at.length<2&&pool.length)at.push(pool.splice(ADB.rint(s,pool.length),1)[0]);
      s.scan[seat]={l:a.l,x:a.x,n:hit.length,at,sh:s.shifts};}      // count of the line + the exact spot of up to two of its mines (private)
    else return{err:'passive'};
    s.sk[seat]=0;ev.push({e:'skill',seat,k:c});return{s,ev,confirmed:false};}
  return{err:'bad'};
};
M.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;return t;};
M.byTime=s=>winnerOf(s);
M.scores=s=>s.sc.slice();
// what `seat` may see. The mine layout and the RNG state (which would let a guest replay the shifts) are removed; sensor readings / scans are private.
M.view=(s,seat)=>{
  const t=ADB.clone(s);const m=s.mine;
  t.rs=0;t.start=-1;
  if(m&&!s.over){delete t.mine;
    t.num=s.st.map((v,i)=>v!==0&&m?cnt(m,i):-1);
    t.sens=[0,1].map(o=>s.sens[o].map(x=>{const y={p:x.p,from:x.from,al:x.al,pr:x.pr};if(o===seat){y.n=AREA[x.p].reduce((a,j)=>a+m[j],0);if(x.pr)y.m=m[x.p];}return y;}));
    t.scan=[0,1].map(o=>o===seat?s.scan[o]:null);}
  else if(m&&s.over){t.sens=[0,1].map(o=>s.sens[o].map(x=>({p:x.p,from:x.from,al:x.al,pr:x.pr,n:AREA[x.p].reduce((a,j)=>a+m[j],0),m:x.pr?m[x.p]:undefined})));}
  else{t.sens=s.sens.map(l=>l.map(x=>Object.assign({},x)));}
  return t;};
// hot-seat: the board shows the mover's private information (own sensor readings / scan)
M.cover=s=>!s.over&&!s.quiet&&hasSecret(s,s.turn);
M.panic=(s,seat)=>!s.over&&s.sc[seat]-s.sc[1-seat]<=-6;

// ---------------- CPU ----------------
function zeroProb(p,i,S){let z=1;for(const j of NB[i])if(S.st[j]===0)z*=1-Math.max(0,p[j]);return z;}
function bestSensorCell(S,A){let best=-1,bv=-1;for(let i=0;i<NC;i++){if(S.st[i]!==0||S.sens.concat(S.sensOpp||[]).some(x=>x.p===i))continue;let v=0;for(const j of AREA[i])if(S.st[j]===0){const q=A.p[j];v+=q*(1-q);}v+=Math.random()*.01;if(v>bv){bv=v;best=i;}}return best;}
M.ai=(s,level,ctx)=>{
  const seat=ctx.seat,tier=ctx.tier,rnd=ctx.rnd||Math.random,mem=ctx.mem||{},R=s.rules,c=s.chars[seat];
  const S={st:s.st,num:s.num,left:s.left,sens:s.sens[seat],scan:s.scan[seat],shifts:s.shifts};
  S.sensOpp=s.sens[1-seat];
  const A=analyse(S,{limit:tier==='normal'?20000:60000});let p=A.p;
  const closed=[];for(let i=0;i<NC;i++)if(s.st[i]===0)closed.push(i);
  if(!closed.length)return null;
  // EASY misreads the board a little (noisy probabilities)
  if(tier==='easy'){const nz=ADB.cpuParam(level,{easy:[.16,.10]});p=p.map(v=>v<0?v:Math.min(1,Math.max(0,v+(rnd()-.5)*2*nz)));}
  if(mem.did==null||mem.didKey!==s.tc){mem.did={};mem.didKey=s.tc;}
  const pmin=Math.min(...closed.map(i=>p[i]));
  // ---- free actions: skill, then sensor (at most one each per turn) ----
  if(R.skills&&s.sk[seat]&&!mem.did.sk){
    let use=null;
    const scoutable=pmin>.04&&(A.safe.length===0||tier==='hard');
    if(c==='nox'&&R.sensors&&s.tc>=2){
      // precise sensor: look at an uncertain cell next to a number (safe -> risk-free +2, mine -> avoided)
      let to=-1,bv=-1;for(const i of closed){if(p[i]<.05||p[i]>.7||!NB[i].some(j=>s.st[j]!==0))continue;if(s.sens[0].concat(s.sens[1]).some(x=>x.p===i))continue;const v=(1-p[i])+Math.random()*.02;if(v>bv){bv=v;to=i;}}
      if(to>=0){if(s.sens[1-seat].length)use={t:'skill',k:'nox',from:s.sens[1-seat][0].p,to};else if(s.stock[1-seat]>0)use={t:'skill',k:'nox',from:-1,to};}}
    else if(c==='gear'&&s.tc>=4){let bl=null,bv=-1;for(const l of['r','c'])for(let x=0;x<N;x++){let v=0;for(const j of lineCells(l,x))if(s.st[j]===0)v+=p[j]*(1-p[j])*(NB[j].some(k=>s.st[k]!==0)?1:.4);if(v>bv){bv=v;bl={l,x};}}if(bl&&bv>.3)use={t:'skill',k:'gear',l:bl.l,x:bl.x};}
    else if(c==='chrono'){const good=closed.filter(i=>p[i]<.12).length;if(good>=2&&(A.safe.length>=2||s.tc>=8)||s.tc>=24)use={t:'skill',k:'chrono'};}
    if(use){
      if(tier==='easy'){if(mem.skAt==null)mem.skAt=s.tc;if(s.tc-mem.skAt>=4){mem.did.sk=1;return use;}}      // beginners use skills 2-3 turns late
      else{mem.did.sk=1;return use;}}
  }
  if(R.sensors&&s.stock[seat]>0&&!mem.did.sen&&s.tc>=2){
    // a private reading can turn a publicly-uncertain cell into a certain one (= risk-free brave bonus): scout when no such cell is known yet
    const pb=analyse(publicInfo(s),{limit:60000}).p;
    const known=closed.some(i=>p[i]<1e-9&&pb[i]>=1e-9&&NB[i].some(j=>s.st[j]!==0));
    const open=closed.some(i=>pb[i]>.05&&pb[i]<.6&&NB[i].some(j=>s.st[j]!==0));
    mem.did.sen=1;
    if(!known&&open&&rnd()<ADB.cpuParam(level,{easy:.08,normal:[.2,.45],hard:.6})){const i=bestSensorCell(S,A);if(i>=0)return{t:'sensor',i};}}
  // ---- the open ----
  let cand;
  const fallback=()=>{const m=Math.min(...closed.map(i=>p[i]));return closed.filter(i=>p[i]<=m+.05);};
  if(tier==='easy'){      // spec: a random cell among those at 30% risk or less
    cand=closed.filter(i=>p[i]<=ADB.cpuParam(level,{easy:[.34,.30]}));if(!cand.length)cand=fallback();
    if(rnd()<ADB.cpuParam(level,{easy:[.12,.05]}))cand=closed;      // beginner slip: not looking at the numbers
    return{t:'open',i:cand[Math.floor(rnd()*cand.length)]};}
  // normal / hard: expected points. A publicly-certain cell is worth +1, any other safe cell +2 (brave bonus), a mine -3 (0 while the Sion shield is up).
  const pub=R.bold?analyse(publicInfo(s),{limit:60000}).p:null;
  const shield=c==='sion'&&s.sk[seat];
  const ev=i=>{const q=p[i],gain=pub&&pub[i]>=1e-9&&touchesOpen(s,i)?2:1;return(1-q)*gain-q*(shield?.6:3);};
  const noise=ADB.cpuParam(level,{normal:[.9,.15],hard:.01});
  if(tier==='normal'&&rnd()<ADB.cpuParam(level,{normal:[.28,.03]})){cand=closed.filter(i=>p[i]<=.28);if(!cand.length)cand=fallback();return{t:'open',i:cand[Math.floor(rnd()*cand.length)]};}
  let bi=closed[0],bv=-1e9;
  for(const i of closed){
    const sure=p[i]<1e-9;
    const v=ev(i)+(sure?.12:0)+rnd()*noise-(tier==='hard'?.1*zeroProb(p,i,S):0);   // the .12 keeps the CPU on certain cells unless a gamble is clearly better; hard avoids opening up easy cells for the opponent
    if(v>bv){bv=v;bi=i;}}
  return{t:'open',i:bi};
};

ADB.registerGame({
  id:'mines',name:'シフト・マインズ',en:'SHIFT MINES',desc:'地雷が動く、陣取りマインスイーパー',
  genre:'puzzle',control:'mouse',flavour:'turn',
  enabled:true,implemented:true,isNew:true,glyph:'💣',color:'#ff6b6b',
  hidden:true,thinkMs:true,
  mod:M,panic:(s,seat)=>M.panic(s,seat),
  rules:[
    {k:'mines',label:'地雷の数',type:'seg',options:[[8,'8個'],[10,'10個'],[12,'12個']],def:10},
    {k:'shift',label:'地雷のシフト間隔',type:'seg',options:[[0,'なし'],[2,'2ターンごと'],[3,'3ターンごと'],[4,'4ターンごと']],def:3},
    {k:'sensors',label:'センサー(各自)',type:'seg',options:[[0,'なし'],[2,'2個'],[3,'3個']],def:3},
    {k:'bold',label:'勇気ボーナス(数字の隣の、確定できないマスは+2点)',type:'tog',def:true},
    {k:'skills',label:'固有スキル',type:'tog',def:true}],
  levelHint:'Lv1-3=初級:確率30%以下のマスを選ぶ・Lv4-7=中級:確率計算で安全マス優先・Lv8-10=上級:確定安全マスを最優先し、無ければセンサーで情報を取ります。',
  howto:[
    '8×8マスの共有盤面を、2人で交互に1マスずつ開けていく得点勝負です。盤面には地雷が隠れていて、数字は「周囲8マスの地雷の数」です。',
    '・安全マスを開けると+1点。地雷を踏むと爆発して-3点(その地雷は消えます)。どちらの場合も手番は相手に移ります。数字0を開けても、周りは自動では開きません。',
    '・勇気ボーナス:数字の隣にあり、盤面の数字だけでは「絶対安全」と言い切れないマスを開けて無事なら+2点。安全な+1点を取るか、危険を読んで+2点を狙うかの駆け引きです。',
    '・開始時に盤面の一部が開いていて(得点なし)、必ず1つ以上「確実に安全」なマスがあります。安全マスがすべて開いた時点で得点が高い方の勝ち。同点は、地雷を踏んだ回数が少ない方→勇気ボーナスが多い方の順で決めます。',
    '・地雷のシフト:2人合わせて3ターンごとに、未開封マスの地雷が隣の未開封マスへ1歩動き、数字ヒントも書き換わります。数字を信じすぎないで!',
    '・操作:マスをクリックすると予告(点線)が出て、同じマスをもう一度クリックで確定。右クリック・空白クリックでキャンセル。「センサー設置」ボタン(または右クリック)でセンサーを置けます。',
    '・探査センサー(各自3個・手番は消費しません):置いたマスを中心とする3×3の地雷数が、自分にだけ見えます。自分の次の手番が終わるまで有効で、範囲に地雷が入ると警報が鳴ります(警報は相手にも分かります)。',
    '・固有スキル(各1回・手番は消費しません):クロノ=次のシフトを1回止めて、このターンは2回開ける/ノクス=相手のセンサーを奪って置き直す(置いたマス自体の正体も分かる)/ギア=縦1列か横1列の地雷数と、そのうち最大2個の位置を自分だけにスキャン/シオン=地雷を踏んだとき自動で発動し、-3点を無効化。'],
  slides:[
    {glyph:'💣',head:'安全マスを開けて得点',cap:'数字は周囲8マスの地雷の数。安全マスは+1点、地雷を踏むと-3点。数字を読んで危ないマスを避けましょう。'},
    {glyph:'🔥',head:'勇気ボーナス',cap:'数字の隣の「絶対安全とは言えないマス」を開けて無事なら+2点。確率を読んで勝負に出るのが逆転の鍵です。'},
    {glyph:'📡',head:'センサーと動く地雷',cap:'センサーは3×3の地雷数を自分だけに教えます。地雷は3ターンごとに動くので、古い情報は信じすぎないように。'},
    {glyph:'✨',head:'固有スキル',cap:'2回行動、センサー強奪、列スキャン、爆発の無効化。手番を使わずに切り札を使えます。'}],
  skills:{
    chrono:['シフト・スキップ','次の地雷シフトを1回止め、このターンはマスを2回開ける(1回目が地雷なら終了)'],
    nox:['センサー強奪','相手のセンサー(無ければ手持ち)を1個奪って置き直す。置いたマス自体の正体も分かる'],
    gear:['ライン・スキャン','縦1列か横1列の地雷数と、そのうち最大2個の位置を自分だけに表示(シフトで消える)'],
    sion:['自動防護','地雷を踏んだ瞬間に自動発動し、-3点を無効化して安全マスへ変える(1回)']},
  tips:{},
  describe:(prev,a,r,seat)=>{const P=i=>'ABCDEFGH'[i&7]+((i>>3)+1);
    if(a.t==='open'){const e=r.ev.find(x=>x.e==='boom'||x.e==='guard'||x.e==='open');const sh=r.ev.some(x=>x.e==='shift')?' / 地雷が移動':'';
      if(e&&e.e==='open'&&e.brave)return`${P(a.i)}を開けた(勇気ボーナス+${e.n})${sh}`;
      if(e&&e.e==='boom')return`${P(a.i)}を開けて地雷を踏んだ(-3)${sh}`;if(e&&e.e==='guard')return`${P(a.i)}で地雷→自動防護が発動${sh}`;return`${P(a.i)}を開けた(+${e?e.n:1})${sh}`;}
    if(a.t==='sensor')return`${P(a.i)}にセンサーを設置`;
    if(a.t==='skill')return a.k==='nox'?`スキル:センサー強奪(${a.from<0?'手持ち':P(a.from)}→${P(a.to)})`:a.k==='gear'?`スキル:${a.l==='r'?'横'+(a.x+1)+'行':'縦'+'ABCDEFGH'[a.x]+'列'}をスキャン`:'スキル:次のシフトをスキップして2回行動';
    return'';},
  explain:(room,res,hist)=>{const s=hist[hist.length-1].s;if(!s||!s.sc)return null;const nm=room.players.map(p=>p.name);
    const w=res.winner;return{head:w<0?`${s.sc[0]}-${s.sc[1]}の引き分け`:`${nm[w]}が ${s.sc[w]} - ${s.sc[1-w]} で勝利`,lines:[`${nm[0]}:開けたマス ${s.op[0]}(勇気ボーナス ${s.br[0]}回) / 地雷を踏んだ回数 ${s.bm[0]}`,`${nm[1]}:開けたマス ${s.op[1]}(勇気ボーナス ${s.br[1]}回) / 地雷を踏んだ回数 ${s.bm[1]}`,`地雷のシフトは ${s.shifts} 回起きました`]};},
  sfx:(e,o)=>{o=o||{};const mine=o.mode==='local'||e.seat===o.me;const V=ADB.voice;const gv=k=>{try{V&&V.event('gev',{g:'mines',e:k});}catch(x){}};
    if(e.e==='open')ADB.snd.play('place');
    else if(e.e==='boom'){ADB.snd.play('boom');gv('mine');}
    else if(e.e==='guard'){ADB.snd.play('special');}
    else if(e.e==='shift'){ADB.snd.play('slide');if((e.k-1)%3===0)gv('shift');}
    else if(e.e==='alarm'){ADB.snd.play('alarm');if(mine)gv('alarm');}
    else if(e.e==='sensor')ADB.snd.play('trapset');}
});
})(window);
