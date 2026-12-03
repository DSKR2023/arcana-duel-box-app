// ===== ミュータント・ワーム (worm) : ENGINE + CPU + registration =====
// Real-time lockstep engine (dev_docs/GAME_API.md flavour B). Integer grid logic only; randomness via ADB.rnd(state).
//
// RULES (spec gaps decided here; see dev_docs/QA_worm.md "仕様の抜けと私が決めた仮ルール"):
//  * 20x20 shared arena, 30 ticks/s. ONE global step clock (+4 per tick, wraps at 30 => 4 steps/s): every living worm steps on the wrap, a Chrono-boosted
//    worm also steps on the half way mark. So worms stay in lock step after respawns too. New heads are computed first, then every collision is
//    decided on the same snapshot, so there is no seat-order advantage.
//  * Crash = head enters a wall (unless ghost), a stone, any body cell (own / opponent / opponent's twin). A cell that a tail leaves on this
//    very step is free. Crash => the OTHER player +1 point, the worm vanishes (3 foods drop from its body) and respawns after 3 s at length 3 on the
//    safest of 8 spawn slots, protected for 1.5 s (not solid, cannot hit bodies/stones; walls still hurt).
//  * Head-on (same new cell, or heads swapping places): the LONGER worm survives; equal length => both crash (net 0).
//  * Only crashes score. Normal food = +2 length. Tie at 90 s: longer worm, then more food eaten, else draw.
//  * Input: {d:0..3 (up,right,down,left), s:1}. Up to 2 turns are queued (so two quick key presses become two consecutive turns);
//    a queued turn that is a 180-degree reversal (relative to the heading at the moment it is applied) is discarded.
//  * Special foods (one per ~8 s, vanish after 12 s): ghost (30 ticks*10: walls wrap), mirror (instant head/tail swap), twin (10 s point-symmetric
//    twin; solid for the OPPONENT only; if the opponent hits it the twin's owner scores; the twin dies silently when it hits anything).
//  * Skills (once per match): chrono 2x speed 3 s; nox pulls every food into the 9 cells in front of the head; gear 5 permanent stones behind the tail;
//    sion = the next step jumps 2 cells straight (skips the cell in front, ignores queued turns).
(function(G){
const ADB=G.ADB;
const M={};
M.tickHz=30;M.duration=90000;M.inputDelay=3;
const N=20,CELLS=400,DX=[0,1,0,-1],DY=[-1,0,1,0];
const HALF=15,TWIN_ARM=30,STONE_SAFE=2,SPAWN_WAIT=60,GHOST_T=300,TWIN_T=300,FAST_T=90,RESPAWN_T=90,PROT_T=45,SPECIAL_LIFE=360,SPECIAL_EVERY=240,DUR_TICKS=2700,MAX_STONES=24,FOOD_GROW=2;
M.C={N,DX,DY,TWIN_ARM,GHOST_T,TWIN_T,FAST_T,RESPAWN_T,PROT_T,SPECIAL_LIFE,DUR_TICKS};
const SLOTS=[[5,5,1],[14,5,2],[14,14,3],[5,14,0],[10,3,2],[3,10,1],[10,16,0],[16,10,3]];   // x,y,heading (body is behind the head)
const idx=(x,y)=>y*N+x;
M.defaults=()=>({skills:true,special:true});
function mkWorm(hx,hy,d){const b=[];for(let i=0;i<3;i++)b.push(idx(hx-DX[d]*i,hy-DY[d]*i));return{b,dir:d,q:[],alive:1,rt:0,pt:0,grow:0,sc:0,gh:0,tw:0,tb:[],fast:0,sk:0,jump:0,eat:0,crashes:0};}
M.init=(rules,seed,first,chars)=>{
  rules=Object.assign(M.defaults(),rules||{});
  const S={g:'worm',rules,rs:seed|0,tick:0,chars,first,over:false,w:[mkWorm(4,9,1),mkWorm(15,10,3)],food:[],stone:[],ft:0,sp:150,ph:0};
  for(let i=0;i<2;i++){const c=freeCell(S);if(c>=0){S.food.push({c,k:0,t:0});const c2=CELLS-1-c;if(!occupied(S,c2))S.food.push({c:c2,k:0,t:0});}}   // point-symmetric starting foods
  return S;};
function occupied(S,c){
  if(S.stone.includes(c))return true;
  for(const w of S.w){if(w.b.includes(c)||w.tb.includes(c))return true;}
  for(const f of S.food)if(f.c===c)return true;
  return false;}
function freeCell(S){for(let t=0;t<60;t++){const c=ADB.rint(S,CELLS);if(!occupied(S,c))return c;}return -1;}
M.freeCell=freeCell;

// ---------------------------------------------------------------- skills / helpers
// direction of cell b seen from neighbour a (also after a 2-cell warp and across the wrapped wall)
function dirTo(a,b){let dx=(b%N)-(a%N),dy=((b/N)|0)-((a/N)|0);if(dx>N/2)dx-=N;if(dx<-N/2)dx+=N;if(dy>N/2)dy-=N;if(dy<-N/2)dy+=N;
  if(dx!==0&&dy===0)return dx>0?1:3;if(dy!==0&&dx===0)return dy>0?2:0;return -1;}
function dirBehind(w){const n=w.b.length;if(n<2)return(w.dir+2)%4;const d=dirTo(w.b[n-2],w.b[n-1]);return d<0?(w.dir+2)%4:d;}
M.dirTo=dirTo;
const dist=(a,b)=>Math.abs((a%N)-(b%N))+Math.abs(((a/N)|0)-((b/N)|0));
function useSkill(S,p,ev){
  const w=S.w[p];if(!S.rules.skills||w.sk||!w.alive||S.tick<30)return;
  const c=S.chars[p];
  if(c==='chrono')w.fast=FAST_T;
  else if(c==='sion')w.jump=1;
  else if(c==='nox'){
    if(!S.food.length)return;
    const h=w.b[0],hx=h%N,hy=(h/N)|0;const cand=[];
    for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++){const ahead=dx*DX[w.dir]+dy*DY[w.dir];const dist=Math.abs(dx)+Math.abs(dy);if(ahead<1||dist>3)continue;const x=hx+dx,y=hy+dy;if(x<0||y<0||x>=N||y>=N)continue;cand.push([dist,Math.abs(dx*DY[w.dir]-dy*DX[w.dir]),idx(x,y)]);}
    cand.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
    const foods=S.food.slice().sort((a,b)=>a.c-b.c);let ci=0,moved=0;
    const taken=new Set();
    for(const f of foods){while(ci<cand.length){const c2=cand[ci][2];if(!taken.has(c2)&&!S.stone.includes(c2)&&!S.w.some(q=>q.b.includes(c2)||q.tb.includes(c2))&&!S.food.some(q=>q!==f&&q.c===c2))break;ci++;}
      if(ci>=cand.length)break;f.c=cand[ci][2];taken.add(f.c);ci++;moved++;}
    if(!moved)return;}
  else if(c==='gear'){
    const n=w.b.length,t=w.b[n-1];const bd=dirBehind(w);let x=t%N,y=(t/N)|0,placed=0;
    for(let k=0;k<5&&S.stone.length<MAX_STONES;k++){x+=DX[bd];y+=DY[bd];if(x<0||y<0||x>=N||y>=N)break;const c2=idx(x,y);
      if(S.stone.includes(c2)||S.w.some(q=>q.b.includes(c2)||q.tb.includes(c2)))break;
      const o=S.w[1-p];if(o.alive&&dist(o.b[0],c2)<=STONE_SAFE)continue;      // fairness: no wall may appear within 2 cells of the opponent's head
      S.food=S.food.filter(f=>f.c!==c2);S.stone.push(c2);placed++;}
    if(!placed)return;}
  else return;
  w.sk=1;ev.push({e:'skill',seat:p});}

function crashWorm(S,p,ev,why){
  const w=S.w[p],o=S.w[1-p];
  const h=w.b[0];
  // foods drop from the body
  let n=0;for(let i=1;i<w.b.length&&n<3;i+=3){const c=w.b[i];if(S.food.filter(f=>f.k===0).length>=9)break;if(S.stone.includes(c)||S.food.some(f=>f.c===c)||o.b.includes(c))continue;S.food.push({c,k:0,t:0});n++;}
  w.b=[];w.tb=[];w.q=[];w.alive=0;w.gh=0;w.tw=0;w.fast=0;w.jump=0;w.grow=0;w.rt=S.tick+RESPAWN_T;w.crashes++;
  o.sc++;ev.push({e:'crash',seat:p,x:h%N,y:(h/N)|0,why});}
function trySpawn(S,p,ev){
  const w=S.w[p],o=S.w[1-p];let best=-1,bd=-1;
  const foreign=[];for(const c of o.b)foreign.push(c);for(const c of o.tb)foreign.push(c);
  for(let i=0;i<SLOTS.length;i++){const[x,y,d]=SLOTS[i];const cells=[];let ok=true;
    for(let k=-2;k<=3;k++){const cx=x+DX[d]*k,cy=y+DY[d]*k;if(cx<0||cy<0||cx>=N||cy>=N){ok=false;break;}const c=idx(cx,cy);if(S.stone.includes(c)||o.b.includes(c)||o.tb.includes(c)){ok=false;break;}}
    if(!ok)continue;
    let md=99;for(const c of foreign){const dd=Math.abs((c%N)-x)+Math.abs(((c/N)|0)-y);if(dd<md)md=dd;}
    if(md>bd){bd=md;best=i;}}
  let slot=best>=0?SLOTS[best]:null;
  if(!slot&&S.tick>=w.rt+SPAWN_WAIT){        // every spawn slot stays blocked: take the free straight segment farthest from the opponent
    let bv=-1;for(let c=0;c<CELLS;c++)for(let d=0;d<4;d++){const x=c%N,y=(c/N)|0;let ok=true;for(let k=-2;k<=2;k++){const cx=x+DX[d]*k,cy=y+DY[d]*k;if(cx<0||cy<0||cx>=N||cy>=N){ok=false;break;}const q=idx(cx,cy);if(S.stone.includes(q)||o.b.includes(q)||o.tb.includes(q)){ok=false;break;}}
      if(!ok)continue;let md=99;for(const f of foreign){const dd=dist(f,c);if(dd<md)md=dd;}if(md>bv){bv=md;slot=[x,y,d];}}}
  if(!slot)return;
  const[x,y,d]=slot;w.b=[idx(x,y),idx(x-DX[d],y-DY[d]),idx(x-2*DX[d],y-2*DY[d])];w.dir=d;w.q=[];w.alive=1;w.pt=S.tick+PROT_T;w.grow=0;
  S.food=S.food.filter(f=>!w.b.includes(f.c));
  ev.push({e:'spawn',seat:p,x,y});}

// one simultaneous step for the worms listed in `movers`
function moveWorms(S,movers,ev){
  const mv={};
  for(const p of movers){const w=S.w[p];
    let d,len=1;
    if(w.jump){len=2;w.q.length=0;w.jump=0;d=w.dir;ev.push({e:'jump',seat:p});}
    else{d=w.dir;while(w.q.length){const q=w.q.shift();if(q===w.dir||(q+2)%4===w.dir)continue;d=q;break;}}
    w.dir=d;
    const h=w.b[0];let nx=(h%N)+DX[d]*len,ny=((h/N)|0)+DY[d]*len,wall=false;
    if(nx<0||ny<0||nx>=N||ny>=N){if(w.gh>0){nx=(nx+N)%N;ny=(ny+N)%N;ev.push({e:'wrap',seat:p});}else wall=true;}
    const m={p,nh:wall?-1:idx(nx,ny),wall,oh:h,len:w.b.length,grow:w.grow>0};
    m.nb=wall?w.b:[m.nh].concat(m.grow?w.b:w.b.slice(0,-1));
    // twin: point-symmetric move (opposite heading), same step length
    m.tw=null;m.twDead=false;
    if(w.tb.length){const td=(d+2)%4,th=w.tb[0];let tx=(th%N)+DX[td]*len,ty=((th/N)|0)+DY[td]*len;
      if(tx<0||ty<0||tx>=N||ty>=N){if(w.gh>0){tx=(tx+N)%N;ty=(ty+N)%N;}else m.twDead=true;}
      if(!m.twDead)m.tw=[idx(tx,ty)].concat(w.tb.slice(0,-1));}
    mv[p]=m;}
  // snapshot of solid cells after the move: bit0/1 = worm p body (heads of movers excluded), bit2/3 = twin of p, bit4 = stone
  const solid=new Uint8Array(CELLS);
  for(const c of S.stone)solid[c]|=16;
  for(let p=0;p<2;p++){const w=S.w[p];if(!w.alive)continue;const prot=w.pt>S.tick;const m=mv[p];
    if(!prot){const cells=m?m.nb.slice(1):w.b;for(const c of cells)solid[c]|=1<<p;}
    if(w.tw<=TWIN_T){const tw=m?(m.tw||[]):w.tb;for(const c of tw)solid[c]|=4<<p;}}
  const crashed={};
  for(const p of movers){const w=S.w[p],m=mv[p];
    if(m.wall){crashed[p]='wall';continue;}
    if(w.pt>S.tick)continue;                       // protected: only walls hurt
    const s=solid[m.nh];const own=1<<p,opp=1<<(1-p),otw=4<<(1-p);
    if(s&16)crashed[p]='stone';else if(s&own)crashed[p]='self';else if(s&opp)crashed[p]='body';else if(s&otw)crashed[p]='twin';}
  // head-on / swap between two movers
  if(movers.length===2){const a=mv[0],b=mv[1];
    if(!a.wall&&!b.wall&&S.w[0].pt<=S.tick&&S.w[1].pt<=S.tick&&(a.nh===b.nh||(a.nh===b.oh&&b.nh===a.oh))){
      if(a.len>b.len){crashed[1]=crashed[1]||'head';}else if(b.len>a.len){crashed[0]=crashed[0]||'head';}else{crashed[0]=crashed[0]||'head';crashed[1]=crashed[1]||'head';}}}
  // apply
  const eaten=[];
  for(const p of movers){const w=S.w[p],m=mv[p];
    if(crashed[p]){crashWorm(S,p,ev,crashed[p]);continue;}
    w.b=m.nb;if(m.grow)w.grow--;
    // twin
    if(w.tb.length){
      if(m.twDead||!m.tw){w.tb=[];w.tw=0;ev.push({e:'twinend',seat:p});}
      else{const th=m.tw[0],s=solid[th];if((s&16)||(s&(1<<(1-p)))){w.tb=[];w.tw=0;ev.push({e:'twinend',seat:p});}else w.tb=m.tw;}}
    eaten.push(p);}
  for(const p of eaten){const w=S.w[p];if(!w.alive)continue;
    const c=w.b[0];const fi=S.food.findIndex(f=>f.c===c);
    if(fi>=0)eat(S,p,fi,ev);}}
function freeAhead(S,p,d){const w=S.w[p],h=w.b[0];let x=(h%N)+DX[d],y=((h/N)|0)+DY[d];
  if(x<0||y<0||x>=N||y>=N){if(!(w.gh>0))return false;x=(x+N)%N;y=(y+N)%N;}
  const c=idx(x,y);if(S.stone.includes(c)||w.b.slice(0,-1).includes(c))return false;const o=S.w[1-p];return!(o.b.includes(c)||o.tb.includes(c));}
function eat(S,p,fi,ev){
  const w=S.w[p],f=S.food[fi];S.food.splice(fi,1);w.eat++;
  if(f.k===0){w.grow+=FOOD_GROW;ev.push({e:'eat',seat:p,k:0,c:f.c});}
  else if(f.k===1){w.gh=GHOST_T;ev.push({e:'eat',seat:p,k:1,c:f.c});}
  else if(f.k===2){
    if(w.b.length>=2){w.b.reverse();   // new heading = away from the new neck
      const h=w.b[0],n2=w.b[1];
      const nd=dirTo(n2,h);if(nd>=0)w.dir=nd;w.q.length=0;
      if(!freeAhead(S,p,w.dir)){const l=(w.dir+3)%4,r=(w.dir+1)%4;if(freeAhead(S,p,l))w.dir=l;else if(freeAhead(S,p,r))w.dir=r;}}
    ev.push({e:'eat',seat:p,k:2,c:f.c});}
  else if(f.k===3){
    w.tw=TWIN_T+TWIN_ARM;const tb=[];let blocked=false;
    for(const c of w.b){const m=N*N-1-c;if(S.stone.includes(m)||S.w[1-p].b.includes(m)||S.w[1-p].tb.includes(m)){blocked=true;}if(blocked)break;tb.push(m);}
    if(tb.length>=2){w.tb=tb;ev.push({e:'eat',seat:p,k:3,c:f.c});}else{w.tw=0;ev.push({e:'eat',seat:p,k:3,c:f.c,fail:1});}}}

M.step=(S,inp)=>{
  const ev=[];S.tick++;
  for(let p=0;p<2;p++){const w=S.w[p],i=inp&&inp[p];
    if(i&&typeof i==='object'){const d=i.d;
      if(w.alive&&Number.isInteger(d)&&d>=0&&d<4){const last=w.q.length?w.q[w.q.length-1]:w.dir;if(d!==last&&d!==(last+2)%4&&w.q.length<2)w.q.push(d);}
      if(i.s)useSkill(S,p,ev);}}
  for(let p=0;p<2;p++){const w=S.w[p];
    if(w.gh>0)w.gh--;if(w.fast>0)w.fast--;
    if(w.tw>0&&--w.tw===0){w.tb=[];ev.push({e:'twinend',seat:p});}
    if(!w.alive&&S.tick>=w.rt)trySpawn(S,p,ev);}
  const prev=S.ph;S.ph+=4;const main=S.ph>=30;if(main)S.ph-=30;const half=!main&&prev<HALF&&S.ph>=HALF;
  const movers=[];
  for(let p=0;p<2;p++){const w=S.w[p];if(!w.alive)continue;if(main||(half&&w.fast>0))movers.push(p);}
  if(movers.length)moveWorms(S,movers,ev);
  // foods
  S.food=S.food.filter(f=>f.k===0||f.t>S.tick);
  const nn=S.food.filter(f=>f.k===0).length;
  if(nn<3&&S.tick>=S.ft){const c=freeCell(S);if(c>=0)S.food.push({c,k:0,t:0});S.ft=S.tick+20;}
  if(S.rules.special&&S.tick>=S.sp){S.sp=S.tick+SPECIAL_EVERY;const sn=S.food.filter(f=>f.k>0).length;
    if(sn<2){const c=freeCell(S);if(c>=0){const k=1+ADB.rint(S,3);S.food.push({c,k,t:S.tick+SPECIAL_LIFE});ev.push({e:'special',k,c});}}}
  return ev;};

M.result=S=>{
  const a=S.w[0],b=S.w[1];
  if(S.tick<DUR_TICKS)return null;
  const sc=[a.sc,b.sc],det=[`長さ${a.b.length} / 食${a.eat}`,`長さ${b.b.length} / 食${b.eat}`];
  let w=-1;
  if(a.sc!==b.sc)w=a.sc>b.sc?0:1;
  else if(a.b.length!==b.b.length)w=a.b.length>b.b.length?0:1;
  else if(a.eat!==b.eat)w=a.eat>b.eat?0:1;
  return{winner:w,scores:sc,detail:det,reason:'time'};};

// will `seat` move in the next step() call?
M.willStep=(S,seat)=>{const w=S.w[seat],n=S.ph+4;return w.alive&&(n>=30||(w.fast>1&&S.ph<HALF&&n>=HALF));};

// ---------------------------------------------------------------- CPU
function wrapC(x,y,gh){if(x<0||y<0||x>=N||y>=N){if(!gh)return -1;x=(x+N)%N;y=(y+N)%N;}return idx(x,y);}
function blockedMap(S,seat){
  const bl=new Uint8Array(CELLS);for(const c of S.stone)bl[c]=1;
  for(let p=0;p<2;p++){const w=S.w[p];if(!w.alive)continue;
    const n=w.b.length;for(let i=0;i<n-1;i++)bl[w.b[i]]=1;   // the tail cell is assumed to move away
    if(w.grow>0&&n)bl[w.b[n-1]]=1;
    if(p!==seat)for(const c of w.tb)bl[c]=1;}
  return bl;}
function flood(bl,start,cap){const seen=new Uint8Array(CELLS);const q=[start];seen[start]=1;let n=0;
  for(let h=0;h<q.length&&n<cap;h++){const c=q[h];n++;const x=c%N,y=(c/N)|0;
    for(let d=0;d<4;d++){const nx=x+DX[d],ny=y+DY[d];if(nx<0||ny<0||nx>=N||ny>=N)continue;const k=idx(nx,ny);if(seen[k]||bl[k])continue;seen[k]=1;q.push(k);}}
  return n;}
function bfsFood(bl,start,foodAt,maxD){ // distance to nearest food (and its kind)
  const dist=new Int16Array(CELLS).fill(-1);const q=[start];dist[start]=0;
  for(let h=0;h<q.length;h++){const c=q[h];if(foodAt[c]>=0&&dist[c]<=maxD)return[dist[c],foodAt[c],c];if(dist[c]>=maxD)continue;const x=c%N,y=(c/N)|0;
    for(let d=0;d<4;d++){const nx=x+DX[d],ny=y+DY[d];if(nx<0||ny<0||nx>=N||ny>=N)continue;const k=idx(nx,ny);if(dist[k]>=0||bl[k])continue;dist[k]=dist[c]+1;q.push(k);}}
  return[99,-1,-1];}
function params(level,tier){const P=ADB.cpuParam;return{
  mistake:P(level,{easy:[0.16,0.1],normal:[0.05,0.02],hard:0.0}),
  deep:tier!=='easy',
  head:tier==='hard',
  spec:P(level,{easy:0.2,normal:[0.5,0.8],hard:1}),
  skillP:P(level,{easy:0.01,normal:[0.03,0.08],hard:0.2}),
  lazy:P(level,{easy:[0.09,0.05],normal:[0.025,0.012],hard:0})};}
M.ai=(S,seat,level,ctx)=>{
  const w=S.w[seat],o=S.w[1-seat],m=ctx.mem,tier=ctx.tier||ADB.cpuTier(level);
  if(!w.alive){m.q=null;return null;}
  const P=m.P||(m.P=params(level,tier));
  if(!M.willStep(S,seat))return null;                          // decide only on the tick the worm will step
  const out={};let any=false;
  const gh=w.gh>0;
  const bl=blockedMap(S,seat);
  const hx=w.b[0]%N,hy=(w.b[0]/N)|0;
  const foodAt=new Int8Array(CELLS).fill(-1);for(const f of S.food){if(tier==='easy'&&f.k>0&&Math.random()>P.spec)continue;foodAt[f.c]=f.k;}
  const oh=o.alive?o.b[0]:-1;
  const oppNext=new Set();if(oh>=0&&P.head){const ox=oh%N,oy=(oh/N)|0;for(let d=0;d<4;d++){if((d+2)%4===o.dir)continue;const c=wrapC(ox+DX[d],oy+DY[d],o.gh>0);if(c>=0)oppNext.add(c);}}
  const cands=[];
  for(const dd of[0,1,3]){const d=(w.dir+dd)%4;const c=wrapC(hx+DX[d],hy+DY[d],gh);
    let sc=-1e6,area=0;
    if(c>=0&&!bl[c]){
      // flood-fill from the new head
      bl[c]=1;area=P.deep?flood(bl,c,160):60;bl[c]=0;
      const fd=bfsFood(bl,c,foodAt,60);
      const fk=fd[1];let fv=fd[0];if(fk>0&&tier!=='easy')fv=fd[0]*0.55;   // specials are worth a detour
      sc=Math.min(area,80)*1.2-fv*3;
      if(P.deep&&area<w.b.length+3)sc-=400+(w.b.length+3-area)*10;
      if(tier==='easy'){// straight-line greedy
        let best=1e9;for(const f of S.food){const dd2=Math.abs((f.c%N)-(c%N))+Math.abs(((f.c/N)|0)-((c/N)|0));if(dd2<best)best=dd2;}sc=-best*3+area*0.1;}
      if(oppNext.has(c)){if(o.b.length>=w.b.length)sc-=250;else sc+=30;}
      // twin makes a point-symmetric obstacle for the opponent: nothing to do. avoid being next to a long opponent head
      if(dd===0)sc+=2;}
    cands.push({d,sc,ok:c>=0&&!bl[c],area});}
  let best=cands.reduce((a,b)=>b.sc>a.sc?b:a);
  const alive=cands.filter(c=>c.ok);
  if(alive.length&&Math.random()<P.mistake)best=alive[Math.floor(Math.random()*alive.length)];
  if(Math.random()<P.lazy)best=cands.find(c=>c.d===w.dir)||best;   // "didn't notice in time"
  // skills
  let wantS=false;
  if(!w.sk&&S.rules.skills&&S.tick>60&&Math.random()<Math.min(1,P.skillP*5)){
    const ch=S.chars[seat];const fwd=wrapC(hx+DX[w.dir],hy+DY[w.dir],gh);const fwd2=wrapC(hx+2*DX[w.dir],hy+2*DY[w.dir],gh);
    const fd=bfsFood(bl,w.b[0],foodAt,60);
    if(ch==='sion'){const stuck=!alive.length||best.area<w.b.length;if(fwd>=0&&bl[fwd]&&fwd2>=0&&!bl[fwd2]&&(stuck||tier==='hard'||Math.random()<.3))wantS=true;if(tier==='hard'&&S.tick>2300)wantS=true;}
    else if(ch==='chrono')wantS=(fd[0]>=5&&fd[0]<30)||S.tick>2400;
    else if(ch==='nox')wantS=(fd[0]>=7)&&S.food.length>=2||S.tick>2300;
    else if(ch==='gear')wantS=gearKeepsRoom(S,w,bl)&&(oh>=0&&Math.abs((oh%N)-(w.b[w.b.length-1]%N))+Math.abs(((oh/N)|0)-((w.b[w.b.length-1]/N)|0))<=7)||S.tick>2300;
  }
  if(wantS){out.s=1;any=true;if(S.chars[seat]==='sion'){out.d=w.dir;m.last=w.dir;return out;}}
  if(best.d!==w.dir){out.d=best.d;any=true;}
  return any?out:null;};

// would the stones behind my tail leave me enough room? (the CPU does not wall itself in)
function gearKeepsRoom(S,w,bl){const t=w.b[w.b.length-1],bd=dirBehind(w);let x=t%N,y=(t/N)|0;const add=[];for(let k=0;k<5;k++){x+=DX[bd];y+=DY[bd];if(x<0||y<0||x>=N||y>=N)break;const c=idx(x,y);if(bl[c])break;add.push(c);bl[c]=1;}
  const room=flood(bl,w.b[0],200);for(const c of add)bl[c]=0;return add.length>=3&&room>Math.min(180,w.b.length*3+20);}

// ---------------------------------------------------------------- registration
ADB.registerGame({
  id:'worm',name:'ミュータント・ワーム',en:'MUTANT WORM',desc:'特殊餌でルールが変わるスネークバトル',
  genre:'action',control:'keyboard',flavour:'rt',runner:'lockstep',duration:90000,
  enabled:true,implemented:true,isNew:true,glyph:'🐍',color:'#8cdc6a',
  mod:M,
  rules:[{k:'special',label:'特殊餌(ゴースト・ミラー・ツイン)',type:'tog',def:true},{k:'skills',label:'固有スキル(1試合1回)',type:'tog',def:true}],
  normalizeRules:r=>{r.special=r.special!==false;r.skills=r.skills!==false;return r;},
  levelHint:'Lv1-3=初級(EASY): 近い餌へ素直に進み、ときどき袋小路に入ります。Lv4-7=中級: 餌までの最短ルートと空きスペースの広さを見て動きます。Lv8-10=上級: さらに相手の頭の動きも読み、特殊餌やスキルを使いこなします。',
  howto:[
    '20×20の共有アリーナで、0.25秒ごとに全員が同時に1マス進むスネークバトルです。相手の体・外壁・石壁に頭からぶつかると「クラッシュ」。ぶつかった側の相手に+1点が入り、3秒後に最初の長さでリスポーンします(復活直後の1.5秒は無敵)。90秒で得点が高い方の勝ち(同点なら長い方、それも同じなら食べた餌が多い方。すべて同じなら引き分け)。',
    '・操作: 矢印キーまたはWASDで向きを変え、Spaceでスキル(設定でキー変更可)。2人対戦(同じキーボード)は P1=WASD+C、P2=矢印+/ 。スマホは画面のボタンを使います。逆走(180度ターン)はできません。素早く2回押すと、2回分のターンが順番に実行されます。',
    '・通常の餌(赤)は食べると体が2マス伸びます(長いほど有利ですが、動ける場所が減ります)。点数は「相手を事故らせたとき」だけに入ります。',
    '・頭同士が同じマスに入ったときは、長い方が生き残り、同じ長さなら両方クラッシュです。',
    '・特殊餌(約8秒ごとに出現・12秒で消えます): 紫のゴーストベリー=10秒間、外壁をすり抜けて反対側から出現/水色のミラーアップル=頭と尻尾が入れ替わり逆向きに走る/金のツインシード=10秒間、点対称に動く分身が出現。分身は相手だけが通れない壁になり、相手が当たるとあなたの得点。分身は何かにぶつかると消えます。',
    '・スキルは1試合に1回。クロノ=3秒間2倍速/ノクス=すべての餌を目の前に引き寄せ/ギア=尻尾の後ろに消えない石壁を5マス/シオン=次の1歩で2マス先へワープ(直前のマスを飛び越える)。'],
  slides:[
    {glyph:'🐍',head:'相手を事故らせろ',cap:'全員が同時に動くグリッド制。壁や相手の体にぶつかるとクラッシュで、相手に1点。'},
    {glyph:'🍎',head:'3種類の特殊餌',cap:'紫=壁すり抜け、水色=頭と尻尾の入れ替え、金=点対称の分身。10秒だけルールが変わります。'},
    {glyph:'🧱',head:'スキルで逆転',cap:'2倍速、餌の引き寄せ、石壁、2マスワープ。1試合に1回だけ使えます。'},
    {glyph:'⌨️',head:'キーボードだけで完結',cap:'矢印キー/WASDで方向、Spaceでスキル。スマホは画面の十字ボタンで遊べます。'}],
  skills:{
    chrono:['クイック・ダッシュ','3秒間だけ自分の移動速度が2倍になる'],
    nox:['餌引き寄せ','フィールド上のすべての餌を、自分の目の前(3マス圏内)へ引き寄せる'],
    gear:['石壁生成','自分の尻尾の後ろに、消えない石壁ブロックを5マス分生成する'],
    sion:['ステップ・ワープ','次の1歩で2マス先へワープ。直角ターンは無視して、目の前の体を飛び越える']},
  panic:(S,seat)=>{const w=S.w[seat],o=S.w[1-seat];return !w.alive||(o.sc>w.sc&&S.tick>1500);},
  describeRt:(evs)=>{for(const e of evs){if(e.e==='skill')return 'スキル発動';if(e.e==='crash')return 'クラッシュ!';if(e.e==='eat'&&e.k>0)return ['','ゴーストベリー','ミラーアップル','ツインシード'][e.k];}return '';},
  sfx:(e,o)=>{const S=ADB.snd;if(!S)return;const now=performance.now();M._sf=M._sf||{};const lim=(k,ms)=>{if(now-(M._sf[k]||0)<ms)return false;M._sf[k]=now;return true;};
    const mine=o.mode==='local'||e.seat===(o.mode==='online'?o.me:0);
    if(e.e==='eat'){if(e.k===0){if(mine&&lim('e',60))S.play('place');}else S.play('extra');}
    else if(e.e==='crash')S.play('boom');
    else if(e.e==='spawn'&&mine)S.play('pass');
    else if(e.e==='jump'||e.e==='wrap')S.play('slide');
    else if(e.e==='special'&&lim('s',500))S.play('special');}
});
})(window);
