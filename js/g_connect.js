// ===== エレメンタル・コネクト (connect) : ENGINE + CPU + registration =====
// Gravity four-in-a-row (7x6) or free placement (7x7) with 3 special stones and 4 character skills. Perfect information, flavour A.
// Contract: dev_docs/GAME_API.md. Rule decisions, deviations from the spec and balance numbers: dev_docs/QA_connect.md.
//
// RULES AS IMPLEMENTED (summary)
//  * 1 turn = 1 ply. Win = 4 in a line (row / column / diagonal) of unfrozen stones. Full board = draw.
//  * After every ply: freeze / lid timers tick, then BOTH players' lines are checked:
//      only the mover has a line -> mover wins; only the opponent has one -> opponent wins; both -> the MOVER wins.
//  * Handicap: the second player places one extra normal stone on their first turn (gravity: not the centre column, free: outside the central 3x3).
//  * Special stones (1 each per player): shock / freeze / pierce. Gravity mode re-settles every column afterwards.
//  * Skills (1 per player, by character) end the turn, except Gear's lid (the owner then still places a stone).
//      nox: only an enemy normal stone with no own stone orthogonally beside it, never completing a line on the spot.
//      sion: two normal stones at least two columns apart (free: not adjacent), never completing a line.
(function(G){
const ADB=G.ADB;
const W=7,K=4;
const KI={n:0,shock:1,freeze:2,pierce:3};
const SPN=['','shock','freeze','pierce'];
const BIG=1000000;
// cell value: 0 empty, else 1 + owner + 2*kind  (kind 0 normal, 1 shock, 2 freeze, 3 pierce)
const mkv=(o,k)=>1+o+2*k,own=v=>(v-1)&1,kd=v=>(v-1)>>1;

// ---------- geometry ----------
const GEO={};   // winning windows per (height, line length): {w: flat list of cell indices, of: cell -> window offsets}
function geo(H,K){const key=H*10+K;if(GEO[key])return GEO[key];const w=[];const dirs=[[1,0],[0,1],[1,1],[1,-1]];
  for(let r=0;r<H;r++)for(let c=0;c<W;c++)for(const[dx,dy]of dirs){const er=r+(K-1)*dy,ec=c+(K-1)*dx;if(ec<0||ec>=W||er<0||er>=H)continue;for(let k=0;k<K;k++)w.push((r+k*dy)*W+c+k*dx);}
  const of=[];for(let i=0;i<W*H;i++)of.push([]);for(let k=0;k<w.length;k+=K)for(let j=0;j<K;j++)of[w[k+j]].push(k);
  return GEO[key]={w,of};}
function lineOf(s,o){const b=s.b,z=s.z,w=geo(s.H,K).w;
  for(let k=0;k<w.length;k+=K){let ok=true;for(let j=0;j<K;j++){const i=w[k+j],v=b[i];if(!v||((v-1)&1)!==o||z[i]){ok=false;break;}}if(ok)return w.slice(k,k+K);}
  return null;}
// would a normal stone of `o` placed at (empty) cell i complete a line at the end of that ply?
// Frozen stones with timer 1 thaw before the check, so only timers above 1 exclude a stone.
function winsAt(s,i,o){const b=s.b,z=s.z,g=geo(s.H,K),w=g.w,L=g.of[i];
  for(let q=0;q<L.length;q++){const k=L[q];let ok=true;for(let j=0;j<K;j++){const x=w[k+j];if(x===i)continue;const v=b[x];if(!v||((v-1)&1)!==o||z[x]>1){ok=false;break;}}if(ok)return true;}
  return false;}
// Sion's double drop may not finish a line (frozen stones included, otherwise the line would just appear after the thaw).
function makesLine(s,cells,o){const b=s.b,g=geo(s.H,K),w=g.w;
  const mine=x=>cells.indexOf(x)>=0||(b[x]&&((b[x]-1)&1)===o);
  for(const i of cells){const L=g.of[i];for(let q=0;q<L.length;q++){const k=L[q];let j=0;while(j<K&&mine(w[k+j]))j++;if(j===K)return true;}}
  return false;}
function colH(s,c){let h=0;while(h<s.H&&s.b[h*W+c])h++;return h;}
function settle(s){if(!s.gr)return;const b=s.b,z=s.z,H=s.H;
  for(let c=0;c<W;c++){let w=0;for(let r=0;r<H;r++){const i=r*W+c;if(b[i]){if(r!==w){const j=w*W+c;b[j]=b[i];z[j]=z[i];b[i]=0;z[i]=0;}w++;}}}}
function full(s){const b=s.b;if(s.gr){const o=(s.H-1)*W;for(let c=0;c<W;c++)if(!b[o+c])return false;return true;}for(let i=0;i<b.length;i++)if(!b[i])return false;return true;}
function cp(s){return{g:s.g,rules:s.rules,W:s.W,H:s.H,gr:s.gr,bonus:s.bonus,bonusDue:s.bonusDue,rs:s.rs,rev:s.rev,turn:s.turn,over:s.over,winner:s.winner,chars:s.chars,first:s.first,ply:s.ply,b:s.b.slice(),z:s.z.slice(),lid:s.lid.slice(),sp:s.sp.slice(),sk:s.sk.slice(),last:null,win:s.win,reason:s.reason};}

// ---------- state ----------
const M={};
M.defaults=()=>({mode:'grav',special:true,skills:true});
M.norm=r=>{r=Object.assign(M.defaults(),r||{});return{mode:r.mode==='free'?'free':'grav',special:r.special!==false,skills:r.skills!==false};};
const isOuter=i=>Math.max(Math.abs(i%W-3),Math.abs(((i/W)|0)-3))>1;   // free placement: outside the central 3x3
M.isOuter=isOuter;
M.init=(rules,seed,first,chars)=>{
  rules=M.norm(rules);const H=rules.mode==='free'?7:6;
  return{g:'connect',rules,W,H,gr:rules.mode!=='free',
    // handicap for moving second: one extra normal stone on their first turn (gravity: not in the centre column / free: outside the central 3x3)
    bonus:0,bonusDue:1,rs:seed|0,rev:0,turn:first,over:false,winner:null,chars,first,ply:0,
    b:Array(W*H).fill(0),z:Array(W*H).fill(0),lid:Array(W).fill(0),
    sp:rules.special?[1,1,1,1,1,1]:[0,0,0,0,0,0],        // [seat0 shock,freeze,pierce, seat1 shock,freeze,pierce]
    sk:rules.skills?[1,1]:[0,0],last:null,win:null,reason:''};};
// ---------- move generation ----------
// lvl 0 = every legal action, 1 = tactically pruned (used by the search), 2 = normal stones only
function placeCells(s){const out=[];
  if(s.gr){for(let c=0;c<W;c++){if(s.lid[c])continue;const h=colH(s,c);if(h<s.H)out.push({c,i:h*W+c,h});}}
  else{for(let i=0;i<s.b.length;i++){if(!s.b[i]&&!s.lid[i%W])out.push({c:i%W,i,h:(i/W)|0});}}
  return out;}
function hasNb(s,i,o,four){const b=s.b,H=s.H,c=i%W,r=(i/W)|0;
  const t=j=>{const v=b[j];return v&&(o<0||own(v)===o);};
  if(four){return(c>0&&t(i-1))||(c<W-1&&t(i+1))||(r>0&&t(i-W))||(r<H-1&&t(i+W));}
  return(c>0&&t(i-1))||(c<W-1&&t(i+1));}
// Nox may only repaint an enemy stone that has none of his own stones directly beside it (up / down / left / right)
function besideOwn(s,i,o){const c=i%W,r=(i/W)|0,b=s.b;const t=j=>b[j]&&own(b[j])===o;return(c>0&&t(i-1))||(c<W-1&&t(i+1))||(r>0&&t(i-W))||(r<s.H-1&&t(i+W));}
function gen(s,seat,lvl){
  if(s.bonus&&seat===s.turn)return s.gr?placeCells(s).filter(t=>t.c!==3).map(t=>({t:'place',c:t.c})):placeCells(s).filter(t=>isOuter(t.i)).map(t=>({t:'place',i:t.i}));
  const out=[],cells=placeCells(s),sp=s.sp,o=seat*3;
  for(const t of cells)out.push(s.gr?{t:'place',c:t.c}:{t:'place',i:t.i});
  if(lvl<2){
    for(const t of cells){
      const A=s.gr?{c:t.c}:{i:t.i};
      if(sp[o]&&(lvl===0||hasNb(s,t.i,-1,false)))out.push(Object.assign({t:'place',sp:'shock'},A));
      if(sp[o+1]&&(lvl===0||hasNb(s,t.i,1-seat,true)))out.push(Object.assign({t:'place',sp:'freeze'},A));}
    if(sp[o+2]){
      if(s.gr){for(let c=0;c<W;c++){if(s.lid[c])continue;const h=colH(s,c);if(!h)continue;const v=s.b[(h-1)*W+c];if(lvl===0||own(v)!==seat)out.push({t:'place',sp:'pierce',c});}}
      else{for(let i=0;i<s.b.length;i++){const v=s.b[i];if(!v||s.lid[i%W])continue;if(lvl===0||own(v)!==seat)out.push({t:'place',sp:'pierce',i});}}}
    if(s.sk[seat]&&s.rules.skills){
      const k=s.chars[seat];
      if(k==='chrono'){let any=false;for(let c=0;c<W;c++)if(s.b[c])any=true;if(any)out.push({t:'skill',k});}
      else if(k==='nox'){for(let i=0;i<s.b.length;i++){const v=s.b[i];if(v&&own(v)!==seat&&kd(v)===0&&!besideOwn(s,i,seat)&&!makesLine(s,[i],seat))out.push({t:'skill',k,i});}}
      else if(k==='gear'){   // free action: the owner still places a stone afterwards, so another column must remain playable
        const open=[];for(let c=0;c<W;c++){if(s.lid[c])continue;let ok=false;for(let r=0;r<s.H;r++)if(!s.b[r*W+c])ok=true;if(ok)open.push(c);}
        if(open.length>1)for(const c of open)out.push({t:'skill',k,c});}
      else if(k==='sion'){
        if(s.gr){const room=c=>(s.lid[c]?0:s.H-colH(s,c)),at=c=>colH(s,c)*W+c;
          for(let c1=0;c1<W;c1++)for(let c2=c1+2;c2<W;c2++){if(!room(c1)||!room(c2))continue;   // the two drops are at least two columns apart
            if(!makesLine(s,[at(c1),at(c2)],seat))out.push({t:'skill',k,m:[c1,c2]});}}
        else{   // free placement: any two empty cells (the CPU search only looks at cells next to stones)
          const near=t=>{const c=t.i%W,r=(t.i/W)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const x=c+dx,y=r+dy;if(x>=0&&x<W&&y>=0&&y<s.H&&s.b[y*W+x])return true;}return false;};
          const ok=lvl===0?cells:cells.filter(near);
          const apart=(i,j)=>Math.max(Math.abs(i%W-j%W),Math.abs(((i/W)|0)-((j/W)|0)))>=2;
          for(let p=0;p<ok.length;p++)for(let q=p+1;q<ok.length;q++)if(apart(ok[p].i,ok[q].i)&&!makesLine(s,[ok[p].i,ok[q].i],seat))out.push({t:'skill',k,m:[ok[p].i,ok[q].i]});}}
    }}
  return out;}
const akey=a=>a.t+'|'+(a.sp||a.k||'')+'|'+(a.c!=null?'c'+a.c:'')+(a.i!=null?'i'+a.i:'')+(a.m?'m'+a.m.join(','):'');
function normAct(a){if(!a||typeof a!=='object')return null;const o={t:a.t};if(a.sp)o.sp=a.sp;if(a.k)o.k=a.k;if(a.c!=null)o.c=a.c|0;if(a.i!=null)o.i=a.i|0;
  if(a.m&&a.m.length===2)o.m=[a.m[0]|0,a.m[1]|0].sort((x,y)=>x-y);return o;}
M.legal=(s,seat)=>gen(s,seat==null?s.turn:seat,0);
M.check=(s,a)=>{if(s.over)return'over';a=normAct(a);if(!a)return'bad';const k=akey(a);return gen(s,s.turn,0).some(m=>akey(m)===k)?null:'illegal';};
// ---------- applying an action (mutates s) ----------
function doAct(s,seat,a,info){
  const b=s.b,z=s.z,H=s.H;
  if(a.t==='place'){
    const sp=a.sp||'n',k=KI[sp];let i;
    if(sp==='pierce'){i=s.gr?(colH(s,a.c)-1)*W+a.c:a.i;if(info)info.crushed=i;b[i]=mkv(seat,3);z[i]=0;}
    else{i=s.gr?colH(s,a.c)*W+a.c:a.i;b[i]=mkv(seat,k);z[i]=0;}
    if(info){info.cells=[i];info.sp=sp;}
    if(k)s.sp[seat*3+k-1]=0;
    const r0=(i/W)|0,c0=i%W;
    if(sp==='shock'){const mv=[];
      for(const d of[-1,1]){const nc=c0+d;if(nc<0||nc>=W)continue;const j=r0*W+nc;if(!b[j])continue;const dc=nc+d;
        if(dc>=0&&dc<W&&!b[r0*W+dc]){const q=r0*W+dc;b[q]=b[j];z[q]=z[j];mv.push([j,q]);}else mv.push([j,-1]);b[j]=0;z[j]=0;}
      if(info)info.moves=mv;}
    if(sp==='freeze'){const fr=[];for(const j of[c0>0?i-1:-1,c0<W-1?i+1:-1,r0>0?i-W:-1,r0<H-1?i+W:-1]){if(j<0)continue;if(b[j]&&own(b[j])!==seat){z[j]=3;fr.push(j);}}if(info)info.frozen=fr;}
    settle(s);
  }else if(a.t==='skill'){
    s.sk[seat]=0;const k=a.k;
    if(k==='chrono'){for(let r=0;r<H-1;r++)for(let c=0;c<W;c++){b[r*W+c]=b[(r+1)*W+c];z[r*W+c]=z[(r+1)*W+c];}for(let c=0;c<W;c++){b[(H-1)*W+c]=0;z[(H-1)*W+c]=0;}if(info)info.row=true;}
    else if(k==='nox'){b[a.i]=mkv(seat,0);z[a.i]=0;if(info)info.cells=[a.i];}
    else if(k==='gear'){s.lid[a.c]=3;if(info)info.lid=a.c;}
    else if(k==='sion'){const cs=[];for(const x of a.m){const i=s.gr?colH(s,x)*W+x:x;b[i]=mkv(seat,0);z[i]=0;cs.push(i);}if(info)info.cells=cs;}
  }}
// threat cells: playable empty cells where a normal stone of `o` completes a line
function threats(s,o){let n=0;for(const t of placeCells(s))if(winsAt(s,t.i,o))n++;return n;}
function anyMove(s,seat){if(s.gr){const o=(s.H-1)*W;for(let c=0;c<W;c++)if(!s.lid[c]&&!s.b[o+c])return true;}else if(placeCells(s).length)return true;return gen(s,seat,0).length>0;}
// end of ply: timers, win check, draw, next turn (auto pass when the next player cannot act)
function endPly(s,seat,evs,depth){
  if(s.bonus){s.bonus=0;s.turn=1-seat;return;}            // the extra stone: no timers, nobody can have a line yet
  const z=s.z,lid=s.lid;for(let i=0;i<z.length;i++)if(z[i]>0)z[i]--;for(let c=0;c<W;c++)if(lid[c]>0)lid[c]--;
  s.ply++;
  let win=lineOf(s,seat),w=win?seat:-1;
  if(!win){win=lineOf(s,1-seat);if(win)w=1-seat;}
  if(w>=0){s.over=true;s.winner=w;s.win=win;s.reason='line';return;}
  if(full(s)){s.over=true;s.winner=-1;s.reason='full';return;}
  if(s.bonusDue&&seat!==s.first){s.bonusDue=0;s.bonus=1;return;}   // same player once more (extra stone)
  const nx=1-seat;s.turn=nx;
  if(!anyMove(s,nx)){if(evs)evs.push({e:'pass',seat:nx});if((depth||0)>=8){s.over=true;s.winner=-1;s.reason='stall';return;}endPly(s,nx,evs,(depth||0)+1);}}
const isFree=a=>a.t==='skill'&&a.k==='gear';   // the lid does not end the turn
function step(s,a){const t=cp(s);const seat=s.turn;doAct(t,seat,a,null);if(!isFree(a))endPly(t,seat,null,0);return t;}   // search helper (no events, no validation)
M.apply=(s0,a0)=>{
  if(s0.over)return{err:'over'};const a=normAct(a0);if(!a)return{err:'bad'};
  const k=akey(a);if(!gen(s0,s0.turn,0).some(m=>akey(m)===k))return{err:'illegal'};
  const s=ADB.clone(s0);s.rev++;const seat=s.turn,ev=[];const info={seat,t:a.t,k:a.k||null,sp:a.sp||null,cells:[],moves:[],frozen:[],crushed:-1,row:false,lid:-1};
  const before=[threats(s,0),threats(s,1)];
  doAct(s,seat,a,info);
  if(a.t==='skill')ev.push({e:'skill',seat,k:a.k});
  if(isFree(a)){info.sp=null;s.last=info;return{s,ev,confirmed:false};}
  ev.push({e:'place',seat,sp:a.sp||null,cells:info.cells});
  if(a.sp==='shock')ev.push({e:'shock',seat,moves:info.moves});
  if(a.sp==='freeze')ev.push({e:'freeze',seat,n:info.frozen.length});
  if(a.sp==='pierce')ev.push({e:'pierce',seat});
  if(info.moves.some(m=>m[1]<0)||a.k==='chrono')ev.push({e:'vanish',seat});
  endPly(s,seat,ev,0);
  info.sp=a.sp||null;s.last=info;
  if(s.over){ev.push({e:'end',seat:s.winner});}
  else{for(const p of[seat,1-seat]){const n=threats(s,p);if(n>=2&&before[p]<2)ev.push({e:'dreach',seat:p});else if(n>=1&&before[p]<1)ev.push({e:'reach',seat:p});}}
  return{s,ev,confirmed:true};};
M.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;t.reason='forfeit';return t;};
M.byTime=s=>{const v=evalS(s,0);return v>150?0:v<-150?1:-1;};
M.threats=threats;M.lineOf=lineOf;M.colH=colH;M.step=step;M.gen=gen;M.winsAt=winsAt;M.placeCells=placeCells;
M.panic=(s,seat)=>!s.over&&threats(s,1-seat)>0&&s.turn!==1-seat;

// ---------- evaluation / search ----------
const CW=[0,1,2,3,2,1,0];
const SCW=[0,1,5,42,0];
function evalS(s,me){   // static value for `me` (no threat lookahead)
  const b=s.b,z=s.z,w=geo(s.H,K).w,T=SCW;let sc=0;
  for(let k=0;k<w.length;k+=K){let m=0,t=0,dead=0;
    for(let j=0;j<K;j++){const i=w[k+j],v=b[i];if(!v)continue;if(z[i]>1){dead++;continue;}if(((v-1)&1)===me)m++;else t++;}
    if(dead||(m&&t))continue;if(m)sc+=T[m];else if(t)sc-=T[t];}
  for(let i=0;i<b.length;i++){const v=b[i];if(!v||z[i]>1)continue;const cw=CW[i%W]*2+(s.gr?0:CW[(i/W)|0]);sc+=own(v)===me?cw:-cw;}
  return sc;}
function resv(s,p){return s.sp[p*3]*45+s.sp[p*3+1]*55+s.sp[p*3+2]*70+(s.sk[p]?(s.chars[p]==='gear'?400:80):0);}   // unused specials / skill are decisive resources: do not burn them early
function evalLeaf(s){   // value for the side to move (s.turn)
  const me=s.turn;
  const tm=threats(s,me);if(tm>=1)return BIG/2;
  const tt=threats(s,1-me);
  let sc=evalS(s,me)+resv(s,me)-resv(s,1-me);
  if(tt>=2)sc-=3000;else if(tt===1)sc-=220;
  return sc;}
const TIMEUP={timeup:true};
// ---- search (negamax + alpha-beta + transposition table + tactical shortcuts) ----
// Zobrist hash of everything that can change the outcome (stones, freeze timers, lids, unused specials / skills, whose turn, the handicap stone)
const ZB=(()=>{let t=0x2545F491;const r=()=>{t=(t+0x6D2B79F5)|0;let x=Math.imul(t^(t>>>15),t|1);x^=x+Math.imul(x^(x>>>7),x|61);return(x^(x>>>14))|0;};
  const mk=n=>{const a=new Int32Array(n);for(let i=0;i<n;i++)a[i]=r();return a;};
  return{b1:mk(9*64),b2:mk(9*64),z1:mk(4*64),z2:mk(4*64),l1:mk(4*8),l2:mk(4*8),m1:mk(24),m2:mk(24)};})();
function hashOf(s){const b=s.b,z=s.z,lid=s.lid;let h1=s.turn?0x1234567:0,h2=s.turn?0x7654321:0;
  for(let i=0;i<b.length;i++){const v=b[i];if(v){h1^=ZB.b1[v*64+i];h2^=ZB.b2[v*64+i];const q=z[i];if(q){h1^=ZB.z1[q*64+i];h2^=ZB.z2[q*64+i];}}}
  for(let c=0;c<W;c++){const q=lid[c];if(q){h1^=ZB.l1[q*8+c];h2^=ZB.l2[q*8+c];}}
  let m=0;for(let k=0;k<6;k++)if(s.sp[k])m|=1<<k;if(s.sk[0])m|=64;if(s.sk[1])m|=128;if(s.bonus)m|=256;if(s.bonusDue)m|=512;
  for(let k=0;k<10;k++)if(m&(1<<k)){h1^=ZB.m1[k];h2^=ZB.m2[k];}
  return(h2>>>11)*4294967296+(h1>>>0);}
// playable cells where a normal stone of `o` completes a line (the cell indices)
function winCells(s,o){const out=[];for(const t of placeCells(s))if(winsAt(s,t.i,o))out.push(t);return out;}
// free placement: only cells within 2 squares of a stone are searched (the whole board when it is empty)
function nearCells(s){const H=s.H,b=s.b,m=new Uint8Array(b.length);let any=false;
  for(let i=0;i<b.length;i++)if(b[i]){any=true;const x=i%W,y=(i/W)|0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const nx=x+dx,ny=y+dy;if(nx>=0&&nx<W&&ny>=0&&ny<H)m[ny*W+nx]=1;}}
  return any?m:null;}
const mcode=a=>a.t!=='place'?-1:(KI[a.sp||'n']+1)*100+(a.c!=null?a.c:a.i);
// moves of the side to move at `ply` (0 = root). Plies below B.sp also try the special stones / skills (pruned: only ones that touch something).
function genTree(s,B,ply,wc,oc,tt){
  const seat=s.turn;let mv=gen(s,seat,s.bonus?2:(ply<B.sp?1:2));
  if(!s.gr&&!s.bonus){const nm=nearCells(s);if(nm)mv=mv.filter(a=>a.t!=='place'||a.sp==='pierce'||nm[a.i]);}
  // forced reply: the opponent threatens a line and I cannot win at once -> (outside the special-stone plies) only the blocking stones are worth a look
  if(!s.bonus&&ply>=B.sp&&oc.length&&!wc.length){const cells=new Set(oc.map(t=>t.i));const bl=mv.filter(a=>a.t==='place'&&!a.sp&&cells.has(s.gr?colH(s,a.c)*W+a.c:a.i));if(bl.length)mv=bl;}
  const wi=new Set(wc.map(t=>t.i)),bi=new Set(oc.map(t=>t.i));
  for(const a of mv){let o=0;
    if(a.t==='place'){const i=a.sp==='pierce'?-1:(s.gr?colH(s,a.c)*W+a.c:a.i);
      if(!a.sp){o=20-(s.gr?Math.abs(a.c-3)*2:Math.abs(a.i%W-3)+Math.abs(((a.i/W)|0)-3));if(wi.has(i))o+=5000;else if(bi.has(i))o+=3000;}
      else o=2;
      if(tt!=null&&mcode(a)===tt)o+=10000;}
    a._o=o;}
  mv.sort((x,y)=>y._o-x._o);return mv;}
// value, for player `p` (who just made the move leading to `c`), of the position `c`
function childValue(c,p,d,alpha,beta,ply,B){
  if(c.over)return c.winner<0?0:(c.winner===p?BIG-ply:-(BIG-ply));
  if(c.turn===p)return nega(c,d,alpha,beta,ply,B);        // the opponent had to pass
  return -nega(c,d,-beta,-alpha,ply,B);}
function nega(s,d,alpha,beta,ply,B){   // value for s.turn of a position that is not over
  if(d<=0)return evalLeaf(s);
  B.n++;if(B.n>B.max||((B.n&127)===0&&Date.now()>B.t1))throw TIMEUP;
  const seat=s.turn;let wc=[],oc=[];
  if(!s.bonus){wc=winCells(s,seat);if(wc.length)return BIG-ply-1;                // a stone that finishes a line: the game ends next ply
    oc=winCells(s,1-seat);
    if(ply>=B.sp&&oc.length>=2)return-(BIG-ply-2);}   // two separate threats and no special in the tree: one block cannot stop both
  const tt=ply<B.sp?B.tt1:B.tt0,key=hashOf(s);const e=tt.get(key);let ttm=null;
  if(e){ttm=e.m;if(e.d>=d){if(e.f===0)return e.v;if(e.f===1&&e.v>=beta)return e.v;if(e.f===2&&e.v<=alpha)return e.v;}}
  const mv=genTree(s,B,ply,wc,oc,ttm);
  if(!mv.length)return evalLeaf(s);
  const a0=alpha;let best=-Infinity,bm=null;
  for(const a of mv){const v=childValue(step(s,a),seat,d-1,alpha,beta,ply+1,B);if(v>best){best=v;bm=a;}if(best>alpha)alpha=best;if(alpha>=beta)break;}
  if(tt.size>300000)tt.clear();
  tt.set(key,{d,v:best,f:best<=a0?2:best>=beta?1:0,m:bm?mcode(bm):null});
  return best;}
// iterative deepening at the root. cand = root moves; returns [[action,value],...] best first (exact values for every root move when `full_`)
function rootSearch(s,depth,B,cand,full_){
  let res=null;const seat=s.turn;cand=cand.slice();
  const wc=s.bonus?[]:winCells(s,seat),oc=s.bonus?[]:winCells(s,1-seat);
  if(!full_&&wc.length){for(const t of wc)return[[s.gr?{t:'place',c:t.c}:{t:'place',i:t.i},BIG]];}
  for(let d=1;d<=depth;d++){
    const vals=[];let alpha=-Infinity;let aborted=false;
    // order: the previous iteration's ranking, otherwise blocks / centre first
    try{for(const a of cand){
        const v=childValue(step(s,a),seat,d-1,full_?-Infinity:alpha-0.5,Infinity,1,B);
        vals.push([a,v]);if(v>alpha&&!full_)alpha=v-1e-6;}}
    catch(e){if(e!==TIMEUP)throw e;aborted=true;}
    if(aborted){if(!res&&vals.length)res=vals.sort((x,y)=>y[1]-x[1]);else if(res&&vals.length>1){   // keep the finished iteration, but trust a better move found in the cut-off one
        const top=vals.reduce((m,x)=>x[1]>m[1]?x:m);if(top[1]>res[0][1]+1&&top[1]>=BIG/2){res=[top].concat(res.filter(x=>x[0]!==top[0]));}}
      break;}
    vals.sort((x,y)=>y[1]-x[1]);res=vals;cand=vals.map(x=>x[0]);
    M.dbg={d,n:B.n};
    if(res[0][1]>=BIG-50||res[0][1]<=-BIG+50&&d>=3)break;}
  return res;}
// per-level strength: [max depth, root plies that try special stones / skills, time budget ms, chance to look 1-2 plies shallower (human oversight)]
const NSTR={4:[4,1,260,.30],5:[5,1,380,.20],6:[7,2,450,.10],7:[9,2,520,.04]};
const HSTR={8:[11,2,650],9:[13,2,1000],10:[16,2,1400]};
M.ai=(s,level,ctx)=>{
  ctx=ctx||{};const tier=ctx.tier||ADB.cpuTier(level),rnd=ctx.rnd||Math.random,seat=s.turn;
  let all=gen(s,seat,0);if(!all.length)return null;
  const strip=a=>{const o=Object.assign({},a);delete o._o;return o;};
  // immediate win with a normal stone is taken (a beginner-level CPU sometimes overlooks it)
  const pl=placeCells(s);
  const overlook=tier==='easy'&&rnd()<ADB.cpuParam(level,{easy:[.25,.1]});
  if(!s.bonus&&!overlook)for(const t of pl)if(winsAt(s,t.i,seat))return s.gr?{t:'place',c:t.c}:{t:'place',i:t.i};
  if(tier==='easy'){
    const allowX=s.ply>=6&&rnd()<ADB.cpuParam(level,{easy:.35});
    let cand=(s.gr?all:gen(s,seat,1)).filter(a=>a.t==='place'&&!a.sp||allowX);
    if(!cand.length)cand=all;
    // 1-ply evaluation: static value after the move (plus a human-like chance to notice an obvious block)
    const oppWin=new Set();for(const t of pl)if(winsAt(s,t.i,1-seat))oppWin.add(t.i);
    const noticeBlock=rnd()<ADB.cpuParam(level,{easy:[.3,.6]});
    const sc=cand.map(a=>{const c=step(s,a);let v=c.over?(c.winner===seat?(overlook?0:BIG):c.winner<0?0:-BIG):evalS(c,seat)+(rnd()-.5)*ADB.cpuParam(level,{easy:[80,50]});
      if(noticeBlock&&oppWin.size&&a.t==='place'&&!a.sp){const t=pl.find(q=>(s.gr?q.c===a.c:q.i===a.i));if(t&&oppWin.has(t.i))v+=5000;}
      return[a,v];}).sort((x,y)=>y[1]-x[1]);
    let pick=0;if(sc.length>1&&rnd()<ADB.cpuParam(level,{easy:[.5,.5]}))pick=1+(rnd()<.5||sc.length<3?0:1);
    if(rnd()<ADB.cpuParam(level,{easy:[.65,.3]}))pick=Math.floor(rnd()*Math.min(sc.length,s.gr?7:sc.length));   // sloppy play: any candidate
    return strip(sc[Math.min(pick,sc.length-1)][0]);}
  const sc=Math.max(.01,ADB.AI_SCALE==null?1:ADB.AI_SCALE);
  const lv=ADB.lv(level);
  let depth,sp,ms,slip=0;
  if(tier==='normal'){const q=NSTR[lv]||NSTR[5];depth=q[0];sp=q[1];ms=q[2];slip=q[3];}
  else{const q=HSTR[lv]||HSTR[10];depth=q[0];sp=q[1];ms=q[2];}
  if(ctx.ms)ms=ctx.ms;if(ctx.budget)ms*=ctx.budget;
  // human-like oversight (normal levels): now and then the CPU only looks 1-2 plies shallower than its level allows (never below 2: it still takes / blocks an immediate line)
  if(slip&&rnd()<slip)depth=Math.max(2,depth-(rnd()<.5?1:2)-(lv<=5&&rnd()<.4?1:0));
  if(!s.gr)depth=Math.max(2,depth-(tier==='normal'?1:2));       // free placement has a much wider tree
  // root moves: every normal stone + the special stones / skills that touch something. Normal levels only use the extras when the search says they pay off.
  let ml=gen(s,seat,s.bonus?2:1);if(!ml.length)ml=all;
  const wc=s.bonus?[]:winCells(s,seat),oc=s.bonus?[]:winCells(s,1-seat);
  const B={n:0,max:Math.round(4e5*(tier==='hard'?1.5:1)),t1:Date.now()+ms*sc,sp,tt0:new Map(),tt1:new Map()};
  // root ordering (same recipe as inside the tree)
  const wi=new Set(wc.map(t=>t.i)),bi=new Set(oc.map(t=>t.i));
  for(const a of ml){let o=0;if(a.t==='place'){const i=a.sp==='pierce'?-1:(s.gr?colH(s,a.c)*W+a.c:a.i);if(!a.sp){o=20-(s.gr?Math.abs(a.c-3)*2:Math.abs(a.i%W-3)+Math.abs(((a.i/W)|0)-3));if(wi.has(i))o+=5000;else if(bi.has(i))o+=3000;}else o=2;}a._o=o;}
  ml.sort((x,y)=>y._o-x._o);
  const res=rootSearch(s,depth,B,ml,false);
  return strip((res&&res[0][0])||ml[0]);};
M.evalS=evalS;M.akey=akey;M.normAct=normAct;M.makesLine=makesLine;

// ---------- text helpers ----------
const SPJ={shock:'衝撃石',freeze:'氷結石',pierce:'貫通石'};
const place=(gr,x)=>gr?`${x+1}列`:`${x%W+1}列${((x/W)|0)+1}段`;
function describe(prev,a,r,seat){
  const loc=a.c!=null?`${a.c+1}列`:a.i!=null?`${a.i%W+1}列${((a.i/W)|0)+1}段`:'';
  const li=r.s.last||{};
  if(a.t==='place'){
    if(prev.bonus)return`後攻ボーナス: ${loc}に通常石`;
    if(a.sp==='shock')return`衝撃石を${loc}へ`+(li.moves&&li.moves.length?`(弾いた${li.moves.filter(m=>m[1]>=0).length}個/消滅${li.moves.filter(m=>m[1]<0).length}個)`:'');
    if(a.sp==='freeze')return`氷結石を${loc}へ(凍結${li.frozen?li.frozen.length:0}個)`;
    if(a.sp==='pierce')return`貫通石を${loc}へ(下の石を粉砕)`;
    return`${loc}に通常石`;}
  if(a.k==='chrono')return'【スキル】ボトム・リフト(最下段を抜き取り)';
  if(a.k==='nox')return`【スキル】色替え(${a.i%W+1}列${((a.i/W)|0)+1}段の石を自色へ)`;
  if(a.k==='gear')return`【スキル】列の蓋(${a.c+1}列) 続けて石を置く`;
  if(a.k==='sion')return`【スキル】ダブル・ドロップ(${a.m.map(x=>place(prev.gr,x)).join('・')})`;
  return'';}
ADB.registerGame({
  id:'connect',name:'エレメンタル・コネクト',en:'ELEMENTAL CONNECT',desc:'属性石を使う、重力四目並べ',
  genre:'puzzle',control:'mouse',flavour:'turn',
  enabled:true,implemented:true,isNew:true,glyph:'🔴',color:'#ff9a4d',
  hidden:false,thinkMs:true,
  mod:M,
  rules:[
    {k:'mode',label:'盤面',type:'seg',options:[['grav','重力あり 7×6(4つ並び)'],['free','自由配置 7×7']],def:'grav'},
    {k:'special',label:'特殊石(衝撃・氷結・貫通)',type:'tog',def:true},
    {k:'skills',label:'固有スキル',type:'tog',def:true}],
  normalizeRules:r=>M.norm(r),
  levelHint:'初級は1手先だけを見て、ときどき見落とします。中級は3手先まで読み、上級は6〜7手先まで読んでダブルリーチと氷結で攻めます。',
  howto:[
    '縦・横・斜めのいずれかに自分の石を4つ並べた方の勝ちです。盤面は「重力あり7列×6段」か「自由配置7×7」を部屋の設定で選べます。',
    '・後攻ハンデ:先に打つ側が有利なので、後攻は最初の手番に限り、石を置いたあと通常石をもう1個置きます(重力あり=中央の列以外/自由配置=中央の3×3以外)。',
    '・重力あり:列をタップして石を落とします。1回目で着地位置のプレビュー、同じ列をもう一度タップで確定(右クリック/長押し/空白タップで取消)。自由配置は好きな空きマスを選びます。',
    '・特殊石は各自1個ずつ。画面下のボタンで石の種類を切り替えてから置きます。',
    '  衝撃石(赤・⚡):着地した段の左右にある石(敵味方とも)を外側へ1マス弾く。外側がふさがっている/盤の外なら、その石は消滅。弾かれた石や上の石は重力で落ち直す。',
    '  氷結石(青・❄):上下左右にある相手の石を凍結。凍結した石は、相手の次の手番が終わるまで並びに数えません(自分の次の手番の終わりに解けます。解けた時点で並んでいれば成立します)。',
    '  貫通石(金・▼):その列の一番上の石を1個押しつぶして、その位置に入る(石のない列には置けない。自由配置では好きな石と入れ替わる)。',
    '・固有スキルは1試合に1回。ギアの蓋を除き、使うとその手番が終わります。',
    '・並びの判定:手を打ったあと、両者の並びを調べます。自分だけ→自分の勝ち/相手だけ(自分の手が相手の並びを作った)→相手の勝ち/両方→手を打った側の勝ち。盤が埋まったら引き分け。',
    '・ギアの列の蓋は手番を消費せず、蓋をしたあと続けて石を置けます。蓋は、相手の次の手番と自分の次の手番のあいだ有効です。',
    '・ノクスの色替えは、上下左右に自分の石がない相手の通常石だけが対象です。',
    '・シオンのダブル・ドロップは、2個を同じ列・隣の列には置けません(自由配置では、互いに隣り合うマスに置けません)。',
    '・シオンのダブル・ドロップとノクスの色替えは、その場で自分の4つ並びが完成する使い方はできません(次の手番に向けた仕込み専用です)。'],
  slides:[
    {glyph:'🔴',head:'4つ並べたら勝ち',cap:'縦・横・斜めに4つ。列をタップして石を落とし、同じ列をもう一度タップで確定。後攻は最初だけ石を2個置けます。'},
    {glyph:'💥',head:'3種類の特殊石',cap:'衝撃石は隣の石を弾き、氷結石は相手の石を凍らせて並びを無効に、貫通石は一番上の石を潰して割り込みます。各1個ずつ。'},
    {glyph:'⚡',head:'4人のキャラの固有スキル',cap:'最下段を抜く、相手石を塗り替える、列に蓋をする、2回続けて落とす。使いどころで形勢が逆転します。'},
    {glyph:'🧠',head:'ダブルリーチを狙え',cap:'2か所同時に4つ目の石が置ける形を作れば逃げ場なし。CPU上級は氷結石で相手のリーチを止めてきます。'}],
  skills:{
    chrono:['ボトム・リフト','最下段の石を1列まるごと抜き取り、上の石をすべて1段落とす(ターン消費)'],
    nox:['色替え','上下左右に自分の石がない相手の通常石1個を、自分の色に塗り替える'],
    gear:['列の蓋','列に蓋をして2ターン石を置けなくする。手番は続き、そのまま石を置ける'],
    sion:['ダブル・ドロップ','通常石を2個置く(離れた場所に限る。その2個で自分の並びは完成できない)']},
  tips:{chrono:'ボトム・リフトは、足元の石を抜いて盤面の高さをずらす一手。相手の土台を崩すか、自分の並びを作り直すか。',nox:'色替えは、相手の通常石を1個奪う一手。自分の石と隣り合っていない石が対象です。相手のリーチを崩す切り札に。',gear:'列の蓋は、相手に打たせたくない列を2ターンふさぐ。蓋をしてすぐ石を置ける一方、自分もその列には置けないので読みが大事。',sion:'ダブル・ドロップは、離れた2か所に石を置く仕込みの一手。その場では勝てませんが、次の手番への布石になります。'},
  describe,
  panic:(s,seat)=>M.panic(s,seat),
  sfx:(e,o)=>{try{const S=ADB.snd;if(!S)return;const V=x=>{try{ADB.voice&&ADB.voice.event&&ADB.voice.event('gev',{g:'connect',e:x});}catch(_){}};
    if(e.e==='place'){S.play(e.sp?'special':'drop',{hi:e.seat===1});}
    else if(e.e==='shock'){S.play('boom');V('shock');}
    else if(e.e==='freeze'){S.play('lock');V('freeze');}
    else if(e.e==='pierce'){S.play('heavy');V('pierce');}
    else if(e.e==='vanish')S.play('vanish');
    else if(e.e==='reach'){S.play('warn');V('reach');}
    else if(e.e==='dreach'){S.play('alarm');V('dreach');}
    else if(e.e==='pass'){S.play('pass');ADB.toast&&ADB.toast('置ける場所がないため、手番がスキップされました');}
    else if(e.e==='end'){S.play('connect');}}catch(x){}},
  explain:(room,res,hist)=>{const last=hist&&hist[hist.length-1];if(!last||!last.s||!last.s.over||last.s.winner<0)return null;const s=last.s,w=s.winner,names=room.players.map(p=>p.name);
    const L=[];const n=[0,0],sk=[0,0],spc=[0,0];for(const h of hist){if(h.seat<0||!h.ev)continue;n[h.seat]++;if(h.ev.some(e=>e.e==='skill'))sk[h.seat]++;if(h.ev.some(e=>e.e==='shock'||e.e==='freeze'||e.e==='pierce'))spc[h.seat]++;}
    L.push(`${names[w]}が4つ並べました(全${s.ply}手)。`);
    const dre=hist.filter(h=>h.ev&&h.ev.some(e=>e.e==='dreach'&&e.seat===w)).length;if(dre)L.push(`ダブルリーチを${dre}回作って、相手を追い詰めました。`);
    L.push(`${names[0]}:特殊石${spc[0]}回・スキル${sk[0]}回 / ${names[1]}:特殊石${spc[1]}回・スキル${sk[1]}回`);
    if(s.last&&s.last.k)L.push('最後の決め手は固有スキルでした。');else if(s.last&&s.last.sp)L.push(`最後の決め手は${SPJ[s.last.sp]}でした。`);
    return{head:'勝因',lines:L};}
});
})(window);
