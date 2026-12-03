// ===== タクティカル・ジャンケン (janken) : ENGINE + CPU + registration =====
// Turn-based flavour with HIDDEN information (dev_docs/GAME_API.md, flavour A + 2.3).
// A "round" is a simultaneous choice that is modelled as two consecutive actions: the first picker locks a card (hidden by M.view),
// then the second picker locks; when both are in, the round resolves and both cards are revealed at once.
// Skills are used BEFORE one's own lock-in (so that nobody can use information after having seen the result).
// Rule decisions for the gaps of the spec are documented in dev_docs/QA_janken.md (section 仕様の抜けと私が決めた仮ルール).
(function(G){
const ADB=G.ADB;
const M={};
const NM=['グー','チョキ','パー'],ROUNDS=9,HP0=10,SLOTS=3;
const beats=(a,b)=>(a-b+3)%3===2;            // 0=グー(R) 1=チョキ(S) 2=パー(P): R>S, S>P, P>R
const sum=a=>a?a[0]+a[1]+a[2]:0;
const clone=o=>JSON.parse(JSON.stringify(o));
M.NAMES=NM;M.ROUNDS=ROUNDS;M.HP0=HP0;M.SLOTS=SLOTS;M.beats=beats;

M.defaults=()=>({skills:true,barrier:'once'});   // barrier: 'once' = a Paper shield breaks after it saved 1 damage / 'keep' = spec draft (permanent, stacking)
M.init=(rules,seed,first,chars)=>{
  const r=Object.assign(M.defaults(),rules||{});first=first?1:0;
  return{g:'janken',rules:r,rs:seed|0,rev:0,turn:first,over:false,winner:null,chars:(chars||['chrono','nox']).slice(),
    round:1,first,hp:[HP0,HP0],
    hand:[[3,3,3],[3,3,3]],            // cards in hand per type (R,S,P)       -- SECRET for the opponent (see view)
    disc:[[0,0,0],[0,0,0]],            // own discard pile (Chrono can take one back)
    ever:[[0,0,0],[0,0,0]],            // PUBLIC record of every card that went to the discard pile (never decremented -> a Chrono recovery stays hidden)
    dest:[[0,0,0],[0,0,0]],            // field cards destroyed by Gear (out of the game)
    field:[[],[]],                     // [type,roundPlaced] winning cards kept on the field (max 3)
    picks:[null,null],                 // this round's locked picks (SECRET until both are in)
    sk:[null,null],sion:[false,false],nox:[false,false],guard:[false,false],rec:[0,0],
    pend:null,                         // {seat,t}: the winner's field is full -> must choose which card to drop
    log:[],last:null,fresh:false,wins:[0,0],reason:''};};

// ---------------------------------------------------------------- legality
// A Scissors that was won in the previous round (and is still on the opponent's field) seals my Paper for this round.
// Exception: if the hand holds nothing but Paper the seal is ignored (otherwise the player would have no legal move). No seal in sudden death.
M.sealed=(s,seat)=>s.round<=ROUNDS&&s.field[1-seat].some(c=>c[0]===1&&c[1]===s.round-1);
M.legal=(s,seat)=>{const h=s.hand[seat];if(!h)return[];const sl=M.sealed(s,seat)&&(h[0]+h[1])>0;const o=[];for(let t=0;t<3;t++)if(h[t]>0&&!(t===2&&sl))o.push(t);return o;};
M.canSkill=(s,seat,k)=>{if(s.over||!s.rules.skills||s.sk[seat]!=null||s.picks[seat]!=null||s.pend||s.turn!==seat)return false;
  if(k==null)k=s.chars[seat];if(k==='chrono')return s.disc[seat]&&sum(s.disc[seat])>0;if(k==='gear')return s.field[1-seat].length>0;return true;};

// ---------------------------------------------------------------- damage
M.damage=(s,w,wt)=>{const rocks=s.field[w].filter(c=>c[0]===0).length;let barr=s.field[1-w].filter(c=>c[0]===2).length;
  if(s.rules.barrier!=='keep')barr=Math.min(1,barr);      // one shield per hit (it breaks afterwards)
  return Math.max(1,2+(wt===0?rocks:0)-barr);};          // +1 per Rock on the winner's field (only for a Rock win), -1 per shield on the loser's field, never below 1

function endRound(s,ev){
  const wasSd=s.round>ROUNDS;s.round++;
  if(s.round>ROUNDS){
    // 9 rounds are over and nobody is dead: HP, then rounds won; if still level -> up to 3 SUDDEN-DEATH rounds with a fresh Rock/Scissors/Paper each (field effects still apply)
    if(tiebreak(s)>=0||s.round>ROUNDS+3){finish(s,wasSd?'sudden':'normal');ev.push({e:'end',w:s.winner});return;}
    s.hand=[[1,1,1],[1,1,1]];if(!wasSd)ev.push({e:'sudden'});}
  s.first=1-s.first;s.turn=s.first;s.picks=[null,null];s.sion=[false,false];s.guard=[false,false];s.fresh=true;
  if(s.round===ROUNDS)ev.push({e:'final'});}
function tiebreak(s){if(s.hp[0]!==s.hp[1])return s.hp[0]>s.hp[1]?0:1;if(s.wins[0]!==s.wins[1])return s.wins[0]>s.wins[1]?0:1;return -1;}
function finish(s,reason){s.over=true;s.winner=tiebreak(s);s.reason=reason;s.picks=[null,null];s.pend=null;}
M.byTime=s=>tiebreak(s);
M.forfeit=(s,seat)=>{const t=clone(s);t.over=true;t.winner=1-seat;t.reason='forfeit';return t;};
M.scores=s=>s.hp.slice();

function resolve(s,ev){
  const [a,b]=s.picks;let w=a===b?-1:(beats(a,b)?0:1),viaSion=false;
  if(w===-1){if(s.sion[0]&&!s.sion[1]){w=0;viaSion=true;}else if(s.sion[1]&&!s.sion[0]){w=1;viaSion=true;}}   // Sion: a draw counts as my win (both -> plain draw)
  s.hand[0][a]--;s.hand[1][b]--;
  const rec={r:s.round,p:[a,b],w,dmg:0,sion:viaSion,hp:null,stay:'none'};
  if(w===-1){for(const[sd,t]of[[0,a],[1,b]]){s.disc[sd][t]++;s.ever[sd][t]++;}ev.push({e:'draw',p:[a,b]});}
  else{
    const l=1-w,wt=w===0?a:b,lt=w===0?b:a;const dmg=s.guard[l]?0:M.damage(s,w,wt);rec.dmg=dmg;if(s.guard[l])rec.guard=true;else{const rk=wt===0?s.field[w].filter(c=>c[0]===0).length:0;let br=s.field[l].filter(c=>c[0]===2).length;if(s.rules.barrier!=='keep')br=Math.min(1,br);rec.bd=[2,rk,br];}   // bd: base 2 / +Rocks on the winner's field / -shields on the loser's field (shown in the result)
    s.hp[l]=Math.max(0,s.hp[l]-dmg);s.wins[w]++;s.disc[l][lt]++;s.ever[l][lt]++;
    if(s.rules.barrier!=='keep'&&!s.guard[l]){const i=s.field[l].findIndex(c=>c[0]===2);if(i>=0){s.field[l].splice(i,1);s.disc[l][2]++;s.ever[l][2]++;rec.broke=l;ev.push({e:'break',seat:l});}}   // the shield is used up (-> discard pile)
    if(s.hp[l]>0){
      if(s.field[w].length<SLOTS){s.field[w].push([wt,s.round]);rec.stay='kept';ev.push({e:'stay',seat:w,t:wt});}
      else{rec.stay='full';s.pend={seat:w,t:wt};}
    }
  }
  rec.hp=s.hp.slice();s.last=rec;s.log.push(rec);
  ev.push({e:'reveal',r:s.round,p:[a,b],w,dmg:rec.dmg,sion:viaSion,hp:s.hp.slice(),pend:!!s.pend});
  if(s.hp[0]<=0||s.hp[1]<=0){finish(s,'ko');ev.push({e:'end',w:s.winner});return;}
  if(s.pend){s.turn=s.pend.seat;s.picks=[a,b];return;}   // the winner chooses which field card to drop (picks stay visible)
  endRound(s,ev);}

M.apply=(s0,a)=>{
  if(!a||typeof a!=='object')return{err:'bad'};if(s0.over)return{err:'over'};
  const s=clone(s0),seat=s.turn,opp=1-seat,ev=[];s.rev++;s.fresh=false;
  if(s.pend){   // winner's field is full: {t:'keep',i}  i=-1 -> throw the new card away, i=0..2 -> replace that field card with the new one
    if(a.t!=='keep')return{err:'pend'};if(!Number.isInteger(a.i)||a.i<-1||a.i>=s.field[seat].length)return{err:'bad'};
    const t=s.pend.t;
    if(a.i>=0){const old=s.field[seat][a.i];s.disc[seat][old[0]]++;s.ever[seat][old[0]]++;s.field[seat][a.i]=[t,s.round];ev.push({e:'stay',seat,t,swap:old[0]});if(s.last)s.last.stay='swap';}
    else{s.disc[seat][t]++;s.ever[seat][t]++;ev.push({e:'drop',seat,t});if(s.last)s.last.stay='drop';}
    s.pend=null;endRound(s,ev);return{s,ev,confirmed:true};}
  if(a.t==='skill'){
    if(!s.rules.skills)return{err:'off'};if(s.sk[seat]!=null)return{err:'used'};if(s.picks[seat]!=null)return{err:'locked'};
    const k=s.chars[seat];if(a.k!==k)return{err:'char'};const e={e:'skill',seat,k};
    if(k==='chrono'){if(!Number.isInteger(a.c)||a.c<0||a.c>2||!(s.disc[seat][a.c]>0))return{err:'target'};s.disc[seat][a.c]--;s.hand[seat][a.c]++;s.rec[seat]++;}   // which card came back stays secret (not in ev)
    else if(k==='nox'){s.nox[seat]=true;s.guard[seat]=true;}
    else if(k==='gear'){if(!Number.isInteger(a.i)||a.i<0||a.i>=s.field[opp].length)return{err:'target'};const c=s.field[opp].splice(a.i,1)[0];s.dest[opp][c[0]]++;e.i=a.i;e.t=c[0];}
    else if(k==='sion'){s.sion[seat]=true;}
    else return{err:'char'};
    s.sk[seat]=k;ev.push(e);return{s,ev,confirmed:true};}
  if(a.t==='pick'){
    if(s.picks[seat]!=null)return{err:'locked'};if(!Number.isInteger(a.c)||!M.legal(s,seat).includes(a.c))return{err:'illegal'};
    s.picks[seat]=a.c;ev.push({e:'lock',seat,ch:s.chars[seat]});
    if(s.picks[opp]==null){s.turn=opp;return{s,ev,confirmed:true};}
    resolve(s,ev);return{s,ev,confirmed:true};}
  return{err:'bad'};};

// ---------------------------------------------------------------- hidden information
// view(s,seat): what `seat` may know. The opponent's hand composition (unless Nox), the opponent's discard composition (a Chrono recovery must stay hidden,
// so only the public record `ever` is shown), the opponent's locked pick (-> true) and the RNG state are removed. After the game everything is shown.
M.view=(s,seat)=>{
  const t=clone(s);t.hn=[s.hand[0]?sum(s.hand[0]):(s.hn?s.hn[0]:0),s.hand[1]?sum(s.hand[1]):(s.hn?s.hn[1]:0)];   // idempotent: app.js also applies view() to a state the guest already received as a view
  if(s.over)return t;const o=1-seat;
  if(!s.nox[seat])t.hand[o]=null;
  t.disc[o]=s.ever[o].slice();
  if(s.picks[o]!=null&&!s.pend)t.picks[o]=true;
  t.rs=0;return t;};
// hot-seat: the screen is shared, so the UI itself hides the hand behind a "pass the device" gate (ui_janken.js); no app-level cover (it would hide the reveal)
M.cover=()=>false;

// ---------------------------------------------------------------- AI
// The CPU only ever sees view(s,cpuSeat). Everything it knows about the opponent's hand is derived from public information.
function combos(n,k){const out=[];const rec=(i,cur)=>{if(cur.length===k){out.push(cur.slice());return;}for(let j=i;j<n;j++){cur.push(j);rec(j+1,cur);cur.pop();}};rec(0,[]);return out;}
const CMB={};const cmb=(n,k)=>CMB[n+','+k]||(CMB[n+','+k]=combos(n,k));
function gauss(A,b){const n=b.length;for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;if(Math.abs(A[p][i])<1e-9)return null;
  [A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];for(let r=0;r<n;r++){if(r===i)continue;const f=A[r][i]/A[i][i];if(f===0)continue;for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i];}}
  return b.map((v,i)=>v/A[i][i]);}
// exact optimal mixed strategy of a zero-sum matrix game (row player maximises), by support enumeration (matrices are at most 3x3)
function solveMat(A){
  const n=A.length,m=A[0].length;
  for(let k=1;k<=Math.min(n,m);k++)for(const R of cmb(n,k))for(const C of cmb(m,k)){
    // p over R: for each column c in C: sum_i p_i A[i][c] - v = 0 ; sum p = 1
    const M1=[],b1=[];for(const c of C){M1.push([...R.map(i=>A[i][c]),-1]);b1.push(0);}M1.push([...R.map(()=>1),0]);b1.push(1);
    const sp=gauss(M1,b1);if(!sp)continue;
    const M2=[],b2=[];for(const r of R){M2.push([...C.map(j=>A[r][j]),-1]);b2.push(0);}M2.push([...C.map(()=>1),0]);b2.push(1);
    const sq=gauss(M2,b2);if(!sq)continue;
    const v=sp[k];let ok=true;for(let i=0;i<k;i++)if(sp[i]<-1e-9||sq[i]<-1e-9){ok=false;break;}if(!ok)continue;
    const p=Array(n).fill(0),q=Array(m).fill(0);R.forEach((i,x)=>p[i]=Math.max(0,sp[x]));C.forEach((j,x)=>q[j]=Math.max(0,sq[x]));
    for(let i=0;i<n&&ok;i++){let u=0;for(let j=0;j<m;j++)u+=A[i][j]*q[j];if(u>v+1e-7)ok=false;}
    for(let j=0;j<m&&ok;j++){let u=0;for(let i=0;i<n;i++)u+=A[i][j]*p[i];if(u<v-1e-7)ok=false;}
    if(ok)return{v,p,q};}
  // fallback (should not happen): pure maximin
  let bi=0,bv=-1e9;for(let i=0;i<n;i++){const mn=Math.min(...A[i]);if(mn>bv){bv=mn;bi=i;}}
  const p=Array(n).fill(0);p[bi]=1;const q=Array(m).fill(1/m);return{v:bv,p,q};}
M.solveMat=solveMat;

// compact simulation state: hp, hands (counts), fields [[t,round]], round, sion flags
const fcount=(f,t)=>{let n=0;for(const c of f)if(c[0]===t)n++;return n;};
function sLegal(S,seat){const h=S.h[seat];const sl=!S.sd&&S.f[1-seat].some(c=>c[0]===1&&c[1]===S.rd-1)&&(h[0]+h[1])>0;const o=[];for(let t=0;t<3;t++)if(h[t]>0&&!(t===2&&sl))o.push(t);return o;}
// how much a whole field is worth to its owner, in evaluation units (1 HP = 3). Used for the leaf evaluation and for "which card to drop".
//   Paper: the first barrier halves every later hit, so it is worth far more than it looks; a second one only matters against boosted Rocks.
//   Rock : +1 HP on every later Rock win (needs Rocks left in hand).  Scissors: only the round right after it was won.
const FK={P:0.9,P2:0.25,R:0.8,S:2,P1:3.2,H:3,G:2.5};
function fieldVal(S,seat,f){const left=Math.max(0,ROUNDS-S.rd+1);const me=S.h[seat],op=S.h[1-seat];let r=0,p=0,seal=0;
  for(const c of f){if(c[0]===0)r++;else if(c[0]===2)p++;else if(c[1]>=S.rd-1)seal=1;}
  let v=0;
  if(p&&!S.keep)v+=FK.P1*Math.min(p,Math.ceil(left/3));                      // one-time shields
  else if(p)v+=FK.P*left+(p-1)*FK.P2*left*(1+fcount(S.f[1-seat],0));
  if(r)v+=FK.R*r*Math.min(me[0],left);
  if(seal&&op[2]>0&&left>0)v+=FK.S;
  return v+f.length*0.05;}
// field full: index of the card to replace with the new one, or -1 to throw the new one away
function bestKeep(S,seat,t){const f=S.f[seat];let bi=-1,bv=fieldVal(S,seat,f);
  for(let i=0;i<f.length;i++){const g=f.slice();g[i]=[t,S.rd];const v=fieldVal(S,seat,g);if(v>bv+1e-9){bv=v;bi=i;}}return bi;}
// Terminal values are win / loss / draw (+-100), NOT the size of the win: HP first, then rounds won (same order as the rules).
function evalS(S,me){const o=1-me;
  if(S.hp[o]<=0)return 100;if(S.hp[me]<=0)return -100;
  if(S.rd>ROUNDS){const d=S.hp[me]-S.hp[o]||S.w[me]-S.w[o];if(d)return d>0?100:-100;
    const edge=f=>fcount(f,0)+fcount(f,2);return Math.max(-60,Math.min(60,25*(edge(S.f[me])-edge(S.f[o]))));}      // all level -> sudden death: Rocks / shields on the field decide who is ahead
  let v=(S.hp[me]-S.hp[o])*FK.H;
  v+=fieldVal(S,me,S.f[me])-fieldVal(S,o,S.f[o]);
  // hand flexibility: having every type available matters (a missing type is a hole the opponent can aim at)
  for(let t=0;t<3;t++){if(S.h[me][t]>0)v+=0.6;if(S.h[o][t]>0)v-=0.6;}
  return Math.max(-90,Math.min(90,v*FK.G));}
function stepS(S,a,b,sd0,sd1){            // a = card of seat 0 side of this sim ("me"), b = card of the opponent; returns the new sim state (me = index 0 of S)
  const N={hp:S.hp.slice(),h:[S.h[0].slice(),S.h[1].slice()],f:[S.f[0].slice(),S.f[1].slice()],rd:S.rd,sd:S.sd,keep:S.keep,w:S.w.slice()};   // the one-round flags (guard) are not carried over
  let w=a===b?-1:(beats(a,b)?0:1);if(w===-1){if(sd0&&!sd1)w=0;else if(sd1&&!sd0)w=1;}
  N.h[0][a]--;N.h[1][b]--;
  if(w>=0){const l=1-w,wt=w===0?a:b;const rocks=fcount(N.f[w],0);let barr=fcount(N.f[l],2);if(!N.keep)barr=Math.min(1,barr);N.w[w]++;
    const guarded=!!(S.g&&S.g[l]);const dmg=guarded?0:Math.max(1,2+(wt===0?rocks:0)-barr);N.hp[l]=Math.max(0,N.hp[l]-dmg);
    if(!N.keep&&!guarded&&barr){const i=N.f[l].findIndex(c=>c[0]===2);N.f[l].splice(i,1);}
    if(N.hp[l]>0){const f=N.f[w];if(f.length<SLOTS)f.push([wt,N.rd]);else{const bi=bestKeep(N,w,wt);if(bi>=0)f[bi]=[wt,N.rd];}}}   // full: keep the best 3 of 4
  N.rd++;return N;}
const fk=f=>f.map(c=>c[0]===1?'1:'+c[1]:c[0]).join('');
const mkKey=(S,d)=>S.hp[0]+','+S.hp[1]+'|'+S.h[0]+'|'+S.h[1]+'|'+fk(S.f[0])+'|'+fk(S.f[1])+'|'+S.rd+'|'+d+'|'+(S.w[0]-S.w[1]);
// value (me's point of view) of the simultaneous game in state S searched `d` rounds deep; returns {v,p,rows,cols,A}
function search(S,d,memo,sd0,sd1,wantA){
  const rows=sLegal(S,0),cols=sLegal(S,1);
  if(S.hp[0]<=0||S.hp[1]<=0||S.rd>ROUNDS||!rows.length||!cols.length)return{v:evalS(S,0),rows:[],cols:[],p:[],A:null};
  const key=(sd0||sd1||S.g)||wantA?null:mkKey(S,d);if(key&&memo.has(key))return memo.get(key);
  const A=rows.map(a=>cols.map(b=>{const N=stepS(S,a,b,sd0,sd1);return d<=1?evalS(N,0):search(N,d-1,memo,false,false,false).v;}));
  const sol=solveMat(A);const out={v:sol.v,rows,cols,p:sol.p,q:sol.q,A};if(key)memo.set(key,{v:out.v,rows,cols,p:out.p,q:out.q,A:null});return out;}
M._search=search;

// opponent's hand as far as the CPU can know it (exact when Nox revealed it, else from public records + the hidden Chrono recovery as a guess)
function inferOpp(sv,seat){const o=1-seat;if(sv.hand&&sv.hand[o])return sv.hand[o].slice();if(sv.round>ROUNDS)return[1,1,1];
  const h=[0,0,0];for(let t=0;t<3;t++)h[t]=3-sv.ever[o][t]-fcount(sv.field[o],t)-sv.dest[o][t];
  const tot=()=>h[0]+h[1]+h[2];
  for(let k=0;k<(sv.rec[o]||0);k++){let bt=0;for(let t=1;t<3;t++)if(sv.ever[o][t]>sv.ever[o][bt])bt=t;h[bt]++;}
  const want=sv.hn?sv.hn[o]:tot();let g=0;
  while(tot()<want&&g++<9){let bt=0;for(let t=1;t<3;t++)if(sv.ever[o][t]>sv.ever[o][bt])bt=t;h[bt]++;}
  while(tot()>want&&g++<18){let bt=-1;for(let t=0;t<3;t++)if(h[t]>0&&(bt<0||h[t]<h[bt]))bt=t;if(bt<0)break;h[bt]--;}
  return h.map(x=>Math.max(0,x));}
function simOf(sv,seat){const o=1-seat;const mine=sv.hand[seat].slice(),theirs=inferOpp(sv,seat);
  const g=sv.guard&&(sv.guard[0]||sv.guard[1])?[!!sv.guard[seat],!!sv.guard[o]]:null;
  return{hp:[sv.hp[seat],sv.hp[o]],h:[mine,theirs],f:[sv.field[seat].map(c=>c.slice()),sv.field[o].map(c=>c.slice())],rd:Math.min(sv.round,ROUNDS),sd:sv.round>ROUNDS,keep:sv.rules.barrier==='keep',w:[sv.wins[seat],sv.wins[o]],g};}
const pickFrom=(p,rnd)=>{let x=rnd()*p.reduce((a,b)=>a+b,0);for(let i=0;i<p.length;i++){x-=p[i];if(x<=0)return i;}return p.length-1;};

// ---- habit predictors, back-tested on the public history of this match. A habit is only exploited while it has actually predicted well,
// so a player without habits (or one who changes them) just faces the balanced mixed strategy.
const BEATS_IT=c=>(c+2)%3;                       // the card that beats c
const HABITS=[
  (log,k,o,me)=>log[k-1].p[o],                                                            // keeps playing the same card
  (log,k,o,me)=>(log[k-1].p[o]+1)%3,                                                      // rotates one way ...
  (log,k,o,me)=>(log[k-1].p[o]+2)%3,                                                      // ... or the other
  (log,k,o,me)=>k>=3?log[k-3].p[o]:-1,                                                    // repeats a 3-round pattern
  (log,k,o,me)=>log[k-1].w===o?log[k-1].p[o]:BEATS_IT(log[k-1].p[me]),                    // win-stay / otherwise answer my last card
  (log,k,o,me)=>BEATS_IT(log[k-1].p[me]),                                                 // answers my last card
  (log,k,o,me)=>{const f=[0,0,0];for(let i=0;i<k;i++)f[log[i].p[me]]++;let m=0;for(let t=1;t<3;t++)if(f[t]>f[m])m=t;return BEATS_IT(m);}];   // answers my favourite card
// -> {card, conf 0..1}: the habit with the best record so far (hit +1, miss -0.5, so guessing scores 0)
function habit(sv,seat){const o=1-seat,log=sv.log,n=log.length;let best=null,bs=0.9;if(n<2)return{card:-1,conf:0};
  for(const f of HABITS){let sc=0;for(let k=1;k<n;k++){const g=f(log,k,o,seat);if(g<0)continue;sc+=g===log[k].p[o]?1:-0.5;}
    if(sc>bs){const c=f(log,n,o,seat);if(c>=0){bs=sc;best=c;}}}
  return best==null?{card:-1,conf:0}:{card:best,conf:Math.min(1,bs/2.5)};}
// model of what the opponent is likely to play (HARD: "predict which field effect the human wants and counter it" + their habit)
function oppModel(sv,seat,cols,S,strength,hb){const q=[0,0,0];
  for(const c of cols){
    let w=Math.max(0.2,S.h[1][c]);
    // the effect they want to get on their field
    if(c===0)w*=1+strength*0.25*fcount(S.f[1],0);
    if(c===1)w*=1+strength*(S.h[0][2]>1?0.2:0.05);
    if(c===2)w*=1+strength*0.3*(fcount(S.f[1],2)?0:1);
    q[c]=Math.max(w,0.01);}
  const t=cols.reduce((a,c)=>a+q[c],0);for(const c of cols)q[c]/=t;
  if(hb&&cols.includes(hb.card))for(const c of cols)q[c]=q[c]*(1-hb.conf)+(c===hb.card?hb.conf:0);
  return cols.map(c=>q[c]);}

// HARD solves the rest of the match exactly from round 3 on (round 3: ~40 ms avg / 73 ms max on a PC, later rounds a few ms)
const depthOf=(P,tier,S)=>tier==='hard'&&!S.sd&&S.rd>=3?ROUNDS+1-S.rd:P.depth;
function pickProfile(level,tier){
  return{depth:tier==='hard'?4:tier==='normal'?2:1,
    rand:ADB.cpuParam(level,{easy:[.9,.8],normal:[.10,.04],hard:0}),         // chance of a plain random legal card
    lambda:ADB.cpuParam(level,{easy:0,normal:[.25,.45],hard:[.7,.9]}),         // weight of the best response to the opponent model once a habit is confirmed
    model:ADB.cpuParam(level,{easy:0,normal:[.3,.6],hard:[.8,1]})};}
// exact solutions computed offline (no skills used): probabilities for Rock / Scissors / Paper (see QA_janken.md)
const OPENING={once:[.22,.46,.32],keep:[.21,.52,.27]};
// round 2 under the default shield rule, indexed [my round-1 card][opponent's round-1 card]
const BOOK2=[[[.16,.53,.31],[.10,.47,.43],[.23,.44,.33]],[[.29,.45,.27],[.23,.37,.39],[.65,0,.35]],[[.26,.49,.26],[.51,.49,0],[.28,.46,.26]]];
// HARD's round 2: usable only if the position is exactly the one the table was solved for
function book2(sv,seat){if(sv.round!==2||sv.rules.barrier==='keep'||sv.log.length!==1||sv.sk[0]!=null||sv.sk[1]!=null)return null;
  const l=sv.log[0];return BOOK2[l.p[seat]][l.p[1-seat]];}
function choosePick(sv,seat,level,tier,rnd){
  const P=pickProfile(level,tier),S=simOf(sv,seat);const rows=sLegal(S,0);
  if(!rows.length){const l=M.legal(sv,seat);return l.length?l[0]:0;}
  if(rnd()<P.rand)return rows[(rnd()*rows.length)|0];
  const sd=[false,!!sv.sion[1-seat]];if(sv.sion[seat]&&!sd[1])sd[0]=true;
  const r=search(S,depthOf(P,tier,S),new Map(),sd[0],sd[1],true);if(!r.A)return rows[0];
  let p=r.p.slice();
  if(tier!=='easy'&&sv.round===1&&!sd[0]&&!sd[1]&&!S.g&&rows.length===3)p=OPENING[sv.rules.barrier==='keep'?'keep':'once'].slice();
  if(tier==='hard'){const bk=book2(sv,seat);if(bk){const q=r.rows.map(c=>bk[c]);if(q.reduce((a,x)=>a+x,0)>.9)p=q;}}
  if(P.lambda>0){const hb=habit(sv,seat),lam=P.lambda*(tier==='hard'?Math.max(hb.conf,0.15):hb.conf);
    if(lam>0){const q=oppModel(sv,seat,r.cols,S,P.model,hb);
      let bi=0,bv=-1e9;r.rows.forEach((_,i)=>{let u=0;r.cols.forEach((_,j)=>u+=r.A[i][j]*q[j]);if(u>bv){bv=u;bi=i;}});
      p=p.map((x,i)=>x*(1-lam)+(i===bi?lam:0));}}
  return r.rows[pickFrom(p,rnd)];}

// ---- when to use the one-shot skill (before the own pick). EASY: late and rarely; NORMAL/HARD: when the gain is bigger than what the unused skill is worth
function planSkill(sv,seat,level,tier,rnd){
  if(!sv.rules.skills||sv.sk[seat]!=null||sv.picks[seat]!=null)return null;
  const k=sv.chars[seat],o=1-seat,S=simOf(sv,seat),rd=sv.round,left=ROUNDS-rd;
  const P=pickProfile(level,tier);
  const sd1=!!sv.sion[o];
  const dep=tier==='hard'&&S.rd<4?3:depthOf(P,tier,S);      // several searches per decision: one ply less in the opening
  const base=search(S,dep,new Map(),!!sv.sion[seat],sd1,false).v;
  const thr=ADB.cpuParam(level,{easy:12,normal:[16,11],hard:[14,10]})*(0.35+0.65*left/8);   // evaluation units (win = 100). A skill is worth keeping while the round is not decisive
  if(tier==='easy'&&(rd<3||rnd()>.18))return null;
  const val=(S2,sd0)=>search(S2,dep,new Map(),sd0,sd1,false).v;
  const dup=S0=>({hp:S0.hp.slice(),h:[S0.h[0].slice(),S0.h[1].slice()],f:[S0.f[0].map(c=>c.slice()),S0.f[1].map(c=>c.slice())],rd:S0.rd,sd:S0.sd,keep:S0.keep,w:S0.w.slice(),g:S0.g});
  let best=null,bg=-1e9;
  if(k==='sion'){if(rd>=2&&!sv.sion[seat]){const g=val(S,true)-base;if(g>bg){bg=g;best={t:'skill',k};}}}
  else if(k==='chrono'){for(let c=0;c<3;c++){if(!(sv.disc[seat][c]>0))continue;const S2=dup(S);S2.h[0][c]++;
      let g=val(S2,!!sv.sion[seat])-base;if(S.h[0][c]===0)g+=4*(left>=2?1:0);if(g>bg){bg=g;best={t:'skill',k,c};}}}
  else if(k==='gear'){for(let i=0;i<sv.field[o].length;i++){const S2=dup(S);S2.f[1].splice(i,1);const g=val(S2,!!sv.sion[seat])-base;if(g>bg){bg=g;best={t:'skill',k,i};}}}
  else if(k==='nox'){   // guard (no damage this round) is valued by the search; the reveal adds a bit when the opponent used Chrono (their recovered card is secret)
    if(rd>=2){const S2=dup(S);S2.g=[true,!!(S.g&&S.g[1])];const g=val(S2,!!sv.sion[seat])-base+(sv.rec[o]>0&&!(sv.hand&&sv.hand[o])?4:0);if(g>bg){bg=g;best={t:'skill',k};}}}
  if(best&&bg>=thr)return best;return null;}
// which field card to drop when the field is full: option -1 = throw the new card away
function keepChoice(sv,seat){return bestKeep(simOf(sv,seat),0,sv.pend.t);}

M.ai=(sv,level,ctx)=>{
  const seat=ctx.seat,tier=ctx.tier||ADB.cpuTier(level),rnd=ctx.rnd||Math.random;
  if(sv.pend&&sv.pend.seat===seat){if(tier==='easy'&&rnd()<.5)return{t:'keep',i:((rnd()*(sv.field[seat].length+1))|0)-1};return{t:'keep',i:keepChoice(sv,seat)};}
  const sk=planSkill(sv,seat,level,tier,rnd);if(sk)return sk;
  return{t:'pick',c:choosePick(sv,seat,level,tier,rnd)};};

// ---------------------------------------------------------------- replay / explain
const who=s=>'P'+(s+1);
function describe(prev,a,r,seat){
  const ev=r.ev||[];
  if(a.t==='skill'){const e=ev.find(x=>x.e==='skill');let t=`${who(seat)}【${ADB.skillOf(prev.chars[seat],'janken')[0]}】`;if(a.k==='gear'&&e)t+=`で相手の場の${NM[e.t]}を破壊`;return t;}
  if(a.t==='keep')return a.i<0?`${who(seat)}は新しいカードを捨てた`:`${who(seat)}は場のカードを入れ替えた`;
  const rv=ev.find(x=>x.e==='reveal');
  if(!rv)return`${who(seat)}がカードを決定(内容は非公開)`;
  const w=rv.w;let t=`第${rv.r}回戦 ${NM[rv.p[0]]} vs ${NM[rv.p[1]]}`;
  t+=w<0?' → あいこ':` → ${who(w)}の勝ち(${rv.dmg}ダメージ${rv.sion?'・あいこ勝ち':''})`;t+=`  HP ${rv.hp[0]}-${rv.hp[1]}`;
  return t;}
function explain(room,res,hist){
  const last=hist.length&&hist[hist.length-1].s;if(!last||!last.log)return null;
  const names=room.players.map(p=>p.name),w=res.winner;const L=[];
  const rounds=last.log.length;const wins=last.wins||[0,0];
  const cut={retire:'がリタイアした',disconnect:'との接続が切れた',time:'の持ち時間が切れた',error:'の操作でエラーが起きた'}[res.reason];
  if(cut)return w<0?null:{head:`${names[1-w]}${cut}ため、${names[w]}の勝ちです。`,lines:[]};
  const when=res.reason==='timeup'?'制限時間(5分)に到達した時点':last.reason==='sudden'?'サドンデス終了時':'9ラウンド終了時';
  let head;
  if(w<0)head=`HP ${last.hp[0]}-${last.hp[1]}・勝ち数 ${wins[0]}-${wins[1]}が同じで引き分けです。`;
  else if(last.hp[1-w]<=0)head=`${names[w]}が${names[1-w]}のHPを0にしました(第${rounds}回戦)。`;
  else head=`${when}のHPで ${names[w]} が ${last.hp[w]} 対 ${last.hp[1-w]} と上回りました${last.hp[w]===last.hp[1-w]?'(HP同点のため勝ち数で判定)':''}。`;
  for(const s of[0,1]){const f=last.field[s];const dmg=last.log.filter(r=>r.w===s).reduce((a,r)=>a+r.dmg,0);
    L.push(`${names[s]}:${wins[s]}勝・与ダメージ${dmg}・場に残ったカード ${f.length?f.map(c=>NM[c[0]]).join('/'):'なし'}`+(last.sk&&last.sk[s]?`・スキル使用`:'・スキル未使用'));}
  const big=last.log.reduce((m,r)=>r.dmg>(m?m.dmg:0)?r:m,null);if(big)L.push(`最大ダメージは第${big.r}回戦の${big.dmg}(${names[big.w]})`);
  const sion=last.log.filter(r=>r.sion).length;if(sion)L.push(`あいこ勝ちが${sion}回ありました`);
  return{head,lines:L};}

ADB.registerGame({
  id:'janken',name:'タクティカル・ジャンケン',en:'TACTICAL JANKEN',desc:'勝った札が場に残る、手札制じゃんけん',
  genre:'board',control:'mouse',flavour:'turn',
  enabled:true,implemented:true,isNew:true,glyph:'✊',color:'#ff7a4d',
  hidden:true,thinkMs:true,
  mod:M,
  rules:[{k:'skills',label:'固有スキル',type:'tog',def:true},
         {k:'barrier',label:'場のパー(盾)',type:'seg',options:[['once','1回軽減すると壊れる'],['keep','ずっと残る(盾が非常に強い)']],def:'once'}],
  levelHint:'Lv1-3=初級:ほぼ勘で出す/Lv4-7=中級:残り枚数から読み合う/Lv8-10=上級:場残り効果とあなたの癖まで読みます。',
  describe,explain,
  panic:(s,seat)=>!!(s&&s.hp&&s.hp[seat]<=4&&s.hp[seat]<s.hp[1-seat]),
  howto:[
    'グー・チョキ・パーが3枚ずつ、合計9枚の有限の手札で戦う全9ラウンドのじゃんけんです。毎ラウンド、手札から1枚を選んで「決定」を押すと、両者のカードが同時にオープンされます(相手が決定するまで、相手のカードは見えません)。',
    '・HPは互いに10。勝つと2ダメージ。途中でHPが0になればその場で決着。9ラウンド終了時はHPが多い方の勝ち(同じなら勝ち数)。それも同じならサドンデス(毎ラウンド、グー・チョキ・パー各1枚を配り直して最大3回戦)、なお同じなら引き分けです。',
    '・使ったカードは捨て札になりますが、勝ったカードは自分の「場」(最大3枠)に表向きで残り、効果を発揮し続けます。',
    '・グー(場):以降、グーで勝つときのダメージ+1(重ねるほど増える)/チョキ(場):次のラウンドだけ、相手のパーを封印して選べなくする(手札がパーだけの相手には効きません)/パー(場):盾。次に負けたときの被ダメージを1軽減して壊れます(何枚持っていても1回の負けにつき1枚。ダメージは最低1)。部屋の設定で「ずっと残る」(軽減は枚数ぶん重なる)にもできます。',
    '・場がいっぱいのときに勝つと、場のカードか新しいカードのどれを捨てるか選びます。',
    '・スキルは1ゲーム1回、自分がカードを決定する前に使います:クロノ=捨て札から1枚を手札に戻す(どれを戻したかは相手に見えません)/ノクス=相手の残り手札の内訳を以後ずっと表示し、このラウンドは負けてもダメージを受けない(相手の札は場に残ります)/ギア=相手の場のカード1枚を破壊(捨て札にもならず、回収できません)/シオン=このラウンドだけ、あいこなら自分の勝ち(ダメージも場残りも勝ちと同じ)。',
    '・先に決定した側のスキル使用は、後から決定する側に見えます。先攻(先に決める側)は毎ラウンド交代します。'],
  slides:[
    {glyph:'✊',head:'9枚の手札で9ラウンド',cap:'グー・チョキ・パーが3枚ずつ。選んで「決定」すると、両者のカードが同時にオープンされます。'},
    {glyph:'🛡️',head:'勝った札は場に残る',cap:'グー=グー勝利の攻撃+1、チョキ=次のラウンド相手のパーを封印、パー=次の被ダメージ-1の盾。場は最大3枠です。'},
    {glyph:'🧠',head:'残り手札を数えて読む',cap:'手札は有限。相手が何を使い、何が残っているかを数えて、裏をかきましょう。'},
    {glyph:'⚡',head:'スキルは決定の前に1回',cap:'カード回収・手札看破・場札破壊・あいこ勝ち。使いどころで流れが変わります。'}],
  skills:{
    chrono:['カード回収','捨て札から好きな1枚を手札に戻す(何を戻したかは相手に見えない)'],
    nox:['手札看破','相手の残り手札の内訳を以後ずっと表示し、このラウンドは負けてもダメージを受けない'],
    gear:['場札破壊','相手の場にあるカード1枚を破壊して効果を消す(破壊した札は回収不可)'],
    sion:['あいこ勝ち','このラウンドだけ、あいこになっても自分の勝ちとして扱う']}
});
})(typeof globalThis!=='undefined'?globalThis:window);
