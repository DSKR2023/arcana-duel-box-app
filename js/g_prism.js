// ===== プリズム・ブレイカー (prism) : ENGINE + CPU + registration =====
// Real-time lockstep engine (dev_docs/GAME_API.md flavour B). Fully deterministic: integer coordinates (1 px = 100 units),
// a fixed table of unit direction vectors (no sin/cos), all randomness through ADB.rnd(state).
//
// DESIGN (every decision the spec left open; see dev_docs/QA_prism.md "仕様の抜けと私が決めた仮ルール"):
//  * Two independent fields (240x400 px logical). Each player has their own paddle, ball(s), block wall, falling cores.
//  * Wall = 8 columns x ROWS rows of 30x16 px blocks, built from the seed (identical for both players). Normal blocks have 1 HP,
//    "crystal" blocks 2 HP, garbage blocks 2 HP (grey, never drop cores, do not charge the attack).
//  * Dead line = row DEAD. A block in row >= DEAD after a garbage row lands => that player loses.
//  * Attack: red core caught => A = min(10, 2 + floor(charge/3)) garbage blocks (charge = blocks broken since the last red core).
//    The attack first cancels the attacker's own pending garbage; the rest goes to the opponent's queue. Garbage lands as ONE ROW
//    (<=6 blocks at random columns) pushing the whole wall down one row, after a 2 s warning, then one row every 0.6 s.
//  * Ball lost (last ball falls): serve a new one after 1.5 s, penalty = 2 pending garbage blocks on yourself.
//  * Anti-stall: no block damaged for 10 s => every 6 s +2 pending garbage on yourself until a block is damaged.
//  * Win: dead line crossed (opponent loses) / wall cleared (and nothing pending) / at 90 s fewer remaining blocks (incl. pending garbage),
//    tiebreak: higher dead-line margin, then more blocks broken, else draw.
//  * Skills (once per match): chrono slow own balls 5 s (+long guide line), nox reverse opponent paddle 3 s,
//    gear one-shot barrier floor, sion warp all balls to the top of the wall; each pierces up to 3 blocks and exits below the wall.
(function(G){
const ADB=G.ADB;
const M={};
M.tickHz=30;M.duration=90000;M.inputDelay=3;
const U=100,W=240,H=400,WU=W*U,HU=H*U,CW=30,CH=16,COLS=8,ROWS=26,CWU=CW*U,CHU=CH*U,DEAD=12,PY=380,PTH=8,R=4,RU=R*U;
const TX=[-866,-743,-588,-407,-208,0,208,407,588,743,866],TY=[500,669,809,914,978,1000,978,914,809,669,500];   // unit vectors for 12-degree steps (fixed literals: no trig in step)
const SHAPES=[[[-24,24,0]],[[-30,30,0],[-8,8,12]],[[-30,30,0],[-30,-14,12]],[[-30,30,0],[14,30,12]]];     // [x0,x1,up] relative to the paddle centre (px)
const PCMIN=30*U,PCSPAN=18,PSPD=1400,CORE_VY=300,CORE_R=6*U;
const DUR_TICKS=2700,SERVE=45,SPLIT_T=300,SHAPE_T=360,SLOW_T=150,REV_T=90,PIERCE_T=90,PIERCE_N=3,STALL_T=300,STALL_EVERY=180,GQ_MAX=30;
M.C={U,W,H,CW,CH,COLS,ROWS,DEAD,PY,PTH,R,TX,TY,SHAPES,PCMIN,PCSPAN,DUR_TICKS,SPLIT_T,SHAPE_T,SLOW_T,REV_T,PIERCE_T,STALL_T,CORE_R};
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const sgn=v=>v>0?1:v<0?-1:0;

M.defaults=()=>({skills:true,rows:5});
function mkField(g){return{g:g.map(r=>r.slice()),px:500,pc:PCMIN+500*PCSPAN,shape:0,shT:0,balls:[],serve:SERVE,cores:[],splitT:0,slowT:0,revT:0,bar:0,sk:0,gq:0,gt:0,bk:0,brk:0,sent:0,pity:0,nh:0,dng:0,n:0,lo:-1,lost:0,hit:0,out:0};}
M.init=(rules,seed,first,chars)=>{
  rules=Object.assign(M.defaults(),rules||{});
  const S={g:'prism',rules,rs:seed|0,tick:0,chars,first,over:false,f:[]};
  const rows=clamp(+rules.rows||5,3,8)|0;const g=[];
  for(let r=0;r<ROWS;r++){const row=[];for(let c=0;c<COLS;c++){let v=0;if(r<rows){if(ADB.rnd(S)<0.9){v=1+((r+c)%5);if(ADB.rnd(S)<0.12)v=6;}}row.push(v);}g.push(row);}
  S.f.push(mkField(g),mkField(g));
  recount(S.f[0]);recount(S.f[1]);
  return S;};

function recount(f){let n=0,lo=-1;for(let r=0;r<ROWS;r++){const row=f.g[r];for(let c=0;c<COLS;c++)if(row[c]){n++;lo=r;}}f.n=n;f.lo=lo;}
M.recount=recount;
// absolute paddle boxes in units: [left,right,top,bottom]
function boxes(f){const out=[],sh=SHAPES[f.shape]||SHAPES[0];for(const b of sh)out.push([f.pc+b[0]*U,f.pc+b[1]*U,(PY-b[2])*U,(PY+PTH)*U,b[2]]);return out;}
M.boxes=boxes;
function baseSpeed(S){return 480+Math.floor(S.tick*280/DUR_TICKS)+(0);}
function ballSpeed(S,f){let sp=baseSpeed(S);if(f.splitT>0)sp=Math.floor(sp*6/5);if(f.slowT>0)sp=Math.floor(sp*11/20);return sp;}
M.ballSpeed=ballSpeed;
function nearIdx(dx){let bi=5,bd=1e9;for(let i=0;i<11;i++){const d=Math.abs(TX[i]-dx);if(d<bd){bd=d;bi=i;}}return bi;}
function dirOf(idx,up){return[TX[idx],up?-TY[idx]:TY[idx]];}

// ---- block damage / cores ----
function dropCore(S,s,f,c,r,ev){
  f.pity++;
  if(f.cores.length>=6)return;
  const u=ADB.rnd(S);
  if(u<0.17||f.pity>=6){f.pity=0;const w=ADB.rnd(S);const k=w<0.32?0:w<0.62?1:2;f.cores.push({x:c*CWU+CWU/2|0,y:r*CHU+CHU/2|0,k});ev.push({e:'drop',seat:s,k,c,r});}}
function damage(S,s,f,r,c,ev,pierce){
  const v=f.g[r][c];if(!v)return;
  f.nh=0;f.hit++;
  if(!pierce&&(v===6||v===8)){f.g[r][c]=v===6?7:9;ev.push({e:'hit',seat:s,c,r,v});return;}
  f.g[r][c]=0;f.brk++;
  if(v<=7){f.bk=Math.min(60,f.bk+1);}
  ev.push({e:'brk',seat:s,c,r,v});
  if(v<=7)dropCore(S,s,f,c,r,ev);}
// sion's warp: destroys at most pn blocks, then slips through the rest of the wall without touching it
function punch(S,s,f,b,sl,ev){for(let k=0;k<sl.length&&b.pn>0;k+=2){b.pn--;damage(S,s,f,sl[k],sl[k+1],ev,true);}}
// overlapped cells of a ball: returns list [r,c] of solid cells
function solids(f,b,out){out.length=0;const c0=Math.max(0,Math.floor((b.x-RU)/CWU)),c1=Math.min(COLS-1,Math.floor((b.x+RU-1)/CWU)),r0=Math.max(0,Math.floor((b.y-RU)/CHU)),r1=Math.min(ROWS-1,Math.floor((b.y+RU-1)/CHU));
  for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++)if(f.g[r][c])out.push(r,c);return out;}
const TMP=[];

// ---- paddle collision ----
function topAngle(S,f,b,box){
  let cx,hw,gain;if(box[4]>0){cx=(box[0]+box[1])/2;hw=(box[1]-box[0])/2;gain=1.5;}else{cx=f.pc;hw=(box[1]-box[0])/2;gain=1;}
  let idx=Math.round((b.x-cx)*5*gain/hw);idx=clamp(idx,-5,5);
  if(idx===0&&ADB.rnd(S)<0.5)idx=ADB.rnd(S)<0.5?-1:1;   // never a perfectly vertical loop
  const t=idx+5;b.dx=TX[t];b.dy=-TY[t];}
function hitPaddle(S,s,f,b,axis,ev){
  const bs=boxes(f);let hit=false;
  for(let i=bs.length-1;i>=0;i--){const bx=bs[i];
    if(b.x+RU>bx[0]&&b.x-RU<bx[1]&&b.y+RU>bx[2]&&b.y-RU<bx[3]){
      if(axis==='y'){if(b.dy>0&&b.y<bx[2]+RU*2){b.y=bx[2]-RU;topAngle(S,f,b,bx);hit=true;}}
      else if(axis==='x'){if(b.y<bx[3]-RU){
          const left=b.x<(bx[0]+bx[1])/2,nx=left?bx[0]-RU:bx[1]+RU;
          if(nx<RU||nx>WU-RU){b.y=bx[2]-RU;if(b.dy>0)topAngle(S,f,b,bx);}   // squeezed against the wall: pop up instead
          else{b.x=nx;b.dx=left?-(Math.abs(b.dx)||300):(Math.abs(b.dx)||300);}
          hit=true;}}
      else{ // push-out after the paddle moved / changed shape
        const pu=b.y+RU-bx[2],pl=b.x+RU-bx[0],pr=bx[1]-(b.x-RU);
        const nxl=bx[0]-RU,nxr=bx[1]+RU;
        if(pu<=Math.min(pl,pr)||pu<=RU*2||(pl<pr?nxl<RU:nxr>WU-RU)){b.y=bx[2]-RU;if(b.dy>0)topAngle(S,f,b,bx);hit=true;}
        else if(pl<pr){b.x=nxl;b.dx=-Math.abs(b.dx)||-300;hit=true;}else{b.x=nxr;b.dx=Math.abs(b.dx)||300;hit=true;}}}}
  if(hit)ev.push({e:'pad',seat:s,x:b.x,y:b.y});
  return hit;}

function moveBall(S,s,f,b,vx,vy,ev){
  const m=Math.max(Math.abs(vx),Math.abs(vy));const n=Math.max(1,Math.ceil(m/300));
  let px=0,py=0;
  for(let i=1;i<=n;i++){
    const tx=Math.trunc(vx*i/n),ty=Math.trunc(vy*i/n),sx=tx-px,sy=ty-py;px=tx;py=ty;
    // ---- x ----
    if(sx!==0){b.x+=sx;
      if(b.x<RU){b.x=RU;b.dx=Math.abs(b.dx)||300;}else if(b.x>WU-RU){b.x=WU-RU;b.dx=-(Math.abs(b.dx)||300);}
      const sl=solids(f,b,TMP);
      if(sl.length){const pr=b.pr>0;if(pr)punch(S,s,f,b,sl,ev);else for(let k=0;k<sl.length;k+=2)damage(S,s,f,sl[k],sl[k+1],ev,false);
        if(!pr){let cc=sl[1];for(let k=1;k<sl.length;k+=2){if(sx>0?sl[k]<cc:sl[k]>cc)cc=sl[k];}
          if(sx>0){b.x=cc*CWU-RU;b.dx=-(Math.abs(b.dx)||300);}else{b.x=(cc+1)*CWU+RU;b.dx=Math.abs(b.dx)||300;}}}
      hitPaddle(S,s,f,b,'x',ev);}
    // ---- y ----
    if(sy!==0){b.y+=sy;
      if(b.y<RU){b.y=RU;b.dy=Math.abs(b.dy);}
      const sl=solids(f,b,TMP);
      if(sl.length){const pr=b.pr>0;if(pr)punch(S,s,f,b,sl,ev);else for(let k=0;k<sl.length;k+=2)damage(S,s,f,sl[k],sl[k+1],ev,false);
        if(!pr){let rr=sl[0];for(let k=0;k<sl.length;k+=2){if(sy>0?sl[k]<rr:sl[k]>rr)rr=sl[k];}
          if(sy>0){b.y=rr*CHU-RU;b.dy=-Math.abs(b.dy);}else{b.y=(rr+1)*CHU+RU;b.dy=Math.abs(b.dy);}}}
      if(sy>0)hitPaddle(S,s,f,b,'y',ev);
      if(f.bar&&b.y+RU>=392*U&&b.dy>0){b.y=392*U-RU;b.dy=-Math.abs(b.dy);f.bar=0;ev.push({e:'bar',seat:s,x:b.x});}}
    if(b.y>396*U)return false;}
  return true;}

function newBall(x,y,dx,dy,tmp){return{x,y,dx,dy,tmp:tmp?1:0,pr:0,pn:0};}
function spawnServe(S,f){
  const pick=[-3,-2,-1,1,2,3][ADB.rint(S,6)];const t=pick+5;
  const x=f.pc,y=PY*U-RU-200;
  f.balls.push(newBall(x,y,TX[t],-TY[t],0));
  if(f.splitT>0)splitBall(f,f.balls[0]);
  f.nh=0;}
function splitBall(f,b){
  const i=nearIdx(b.dx);let a=clamp(i-3,0,10),c=clamp(i+3,0,10);if(a===i)a=i+1;if(c===i||c===a)c=clamp(i-1,0,10);
  const up=b.dy<0;
  for(const j of[a,c]){if(f.balls.length>=5)break;f.balls.push(newBall(b.x,b.y,TX[j],up?-TY[j]:TY[j],1));}}

function removeBall(S,s,f,idx,ev){
  const b=f.balls[idx];f.balls.splice(idx,1);
  if(f.balls.length){if(!b.tmp&&!f.balls.some(q=>!q.tmp))f.balls[0].tmp=0;return;}
  f.lost++;f.serve=SERVE;f.gq=Math.min(GQ_MAX,f.gq+2);if(f.gt<=0)f.gt=60;
  ev.push({e:'lost',seat:s,x:b.x});}

function landRow(S,s,f,ev){
  const n=Math.min(f.gq,6);f.gq-=n;
  const cols=[0,1,2,3,4,5,6,7];for(let i=0;i<n;i++){const j=i+ADB.rint(S,COLS-i);const t=cols[i];cols[i]=cols[j];cols[j]=t;}
  const row=[0,0,0,0,0,0,0,0];for(let i=0;i<n;i++)row[cols[i]]=8;
  f.g.unshift(row);f.g.pop();
  for(const b of f.balls){let guard=0;for(;;){const sl=solids(f,b,TMP);if(!sl.length||guard++>ROWS)break;let mr=0;for(let k=0;k<sl.length;k+=2)if(sl[k]>mr)mr=sl[k];b.y=(mr+1)*CHU+RU;b.dy=Math.abs(b.dy);}}
  f.gt=f.gq>0?18:0;recount(f);
  ev.push({e:'garb',seat:s,n});}

// ---- skills ----
function useSkill(S,s,ev){
  const f=S.f[s],o=S.f[1-s];if(!S.rules.skills||f.sk||S.tick<30)return;
  const c=S.chars[s];
  if(c==='chrono')f.slowT=SLOW_T;
  else if(c==='nox')o.revT=REV_T;
  else if(c==='gear')f.bar=1;
  else if(c==='sion'){
    if(!f.balls.length)return;
    // columns ranked by number of blocks: each ball warps into the top of its own column and pierces downwards
    const cnt=[];for(let cc=0;cc<COLS;cc++){let k=0;for(let r=0;r<ROWS;r++)if(f.g[r][cc])k++;cnt.push([cc,k]);}
    cnt.sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
    let top=f.lo<0?0:ROWS;for(let r=0;r<ROWS;r++){let any=false;for(let cc=0;cc<COLS;cc++)if(f.g[r][cc]){any=true;break;}if(any){top=r;break;}}
    f.balls.forEach((b,i)=>{const col=cnt[i%COLS][0];b.x=col*CWU+CWU/2|0;b.y=Math.min(top*CHU+CHU/2,PY*U/2)|0;b.dx=i%2?TX[6]:TX[4];b.dy=TY[6];b.pr=PIERCE_T;b.pn=PIERCE_N;});}
  else return;
  f.sk=1;ev.push({e:'skill',seat:s});}

M.step=(S,inp)=>{
  const ev=[];S.tick++;
  for(let s=0;s<2;s++){const i=inp&&inp[s],f=S.f[s];
    if(i&&typeof i==='object'){const x=+i.x;if(Number.isFinite(x))f.px=clamp(Math.round(x),0,1000);if(i.s)useSkill(S,s,ev);}}
  for(let s=0;s<2;s++)fieldStep(S,s,ev);
  for(let s=0;s<2;s++){const f=S.f[s],o=S.f[1-s];if(f.out>0){const was=o.gq;o.gq=Math.min(GQ_MAX,o.gq+f.out);if(was<=0&&o.gt<=0)o.gt=60;f.out=0;}}
  return ev;};

function fieldStep(S,s,ev){
  const f=S.f[s];
  if(f.shT>0&&--f.shT===0)f.shape=0;
  if(f.splitT>0&&--f.splitT===0){f.balls=f.balls.filter(b=>!b.tmp);if(!f.balls.length){f.serve=SERVE;}}
  if(f.slowT>0)f.slowT--;
  if(f.revT>0)f.revT--;
  // paddle (speed-limited: a mouse jump cannot teleport it)
  const tc=PCMIN+(f.revT>0?1000-f.px:f.px)*PCSPAN;
  f.pc+=clamp(tc-f.pc,-PSPD,PSPD);
  for(const b of f.balls)hitPaddle(S,s,f,b,'p',ev);
  // serve
  if(!f.balls.length){if(f.serve>0&&--f.serve===0)spawnServe(S,f);}
  // balls
  const sp=ballSpeed(S,f);let stallFast=0;if(f.nh>=STALL_T)stallFast=Math.min(150,(f.nh-STALL_T)>>1);
  for(let i=f.balls.length-1;i>=0;i--){const b=f.balls[i];
    if(b.pr>0){b.pr--;if(b.dy>0&&b.y-RU>(f.lo+1)*CHU)b.pr=0;}
    const v=sp+stallFast;const vx=Math.trunc(b.dx*v/1000),vy=Math.trunc(b.dy*v/1000);
    if(!moveBall(S,s,f,b,vx,vy,ev))removeBall(S,s,f,i,ev);}
  // cores
  for(let i=f.cores.length-1;i>=0;i--){const c=f.cores[i];c.y+=CORE_VY;
    if(c.y>HU+CORE_R){f.cores.splice(i,1);continue;}
    const bs=boxes(f);let caught=false;
    for(const bx of bs)if(c.x+CORE_R>bx[0]&&c.x-CORE_R<bx[1]&&c.y+CORE_R>bx[2]&&c.y-CORE_R<bx[3]){caught=true;break;}
    if(caught){f.cores.splice(i,1);catchCore(S,s,f,c,ev);}}
  // garbage queue
  if(f.gq>0){if(f.gt>0)f.gt--;if(f.gt<=0)landRow(S,s,f,ev);}
  // anti-stall pressure
  if(f.balls.length){f.nh++;if(f.nh>=STALL_T&&(f.nh-STALL_T)%STALL_EVERY===0){f.gq=Math.min(GQ_MAX,f.gq+2);if(f.gt<=0)f.gt=60;ev.push({e:'stall',seat:s});}}
  recount(f);
  if(f.lo>=DEAD-2){if(!f.dng){f.dng=1;ev.push({e:'danger',seat:s});}}else f.dng=0;}

function catchCore(S,s,f,c,ev){
  if(c.k===0){
    if(f.balls.length){const base=f.balls.filter(b=>!b.tmp);const src=(base.length?base:f.balls)[0];if(f.splitT<=0||f.balls.length<5){const cnt=f.balls.length;splitBall(f,src);if(cnt<3&&f.balls.length<3)splitBall(f,src);}}
    f.splitT=SPLIT_T;ev.push({e:'core',seat:s,k:'split'});}
  else if(c.k===1){f.shape=1+ADB.rint(S,3);f.shT=SHAPE_T;ev.push({e:'core',seat:s,k:'paddle',shape:f.shape});
    for(const b of f.balls)hitPaddle(S,s,f,b,'p',ev);}
  else{
    let A=Math.min(10,2+Math.floor(f.bk/3));f.bk=0;
    const cancel=Math.min(A,f.gq);f.gq-=cancel;A-=cancel;if(f.gq<=0)f.gt=0;
    if(A>0){f.out+=A;f.sent+=A;}   // delivered after BOTH fields have moved (no seat-order advantage)
    ev.push({e:'core',seat:s,k:'attack',n:A,cancel});}}

M.result=S=>{
  const a=S.f[0],b=S.f[1];
  const d0=a.lo>=DEAD,d1=b.lo>=DEAD;
  const sc=[a.n+a.gq,b.n+b.gq];
  const det=[`残り${a.n}${a.gq?`(+${a.gq})`:''} / 送信${a.sent} / 破壊${a.brk}`,`残り${b.n}${b.gq?`(+${b.gq})`:''} / 送信${b.sent} / 破壊${b.brk}`];
  if(d0||d1){if(d0&&d1)return{winner:-1,scores:sc,detail:det,reason:'normal'};return{winner:d0?1:0,scores:sc,detail:det,reason:'normal'};}
  const c0=a.n===0&&a.gq===0,c1=b.n===0&&b.gq===0;
  if(c0||c1){if(c0&&c1)return{winner:-1,scores:sc,detail:det,reason:'normal'};return{winner:c0?0:1,scores:sc,detail:det,reason:'normal'};}
  if(S.tick>=DUR_TICKS){
    let w=-1;
    if(sc[0]!==sc[1])w=sc[0]<sc[1]?0:1;
    else if(a.lo!==b.lo)w=a.lo<b.lo?0:1;
    else if(a.brk!==b.brk)w=a.brk>b.brk?0:1;
    return{winner:w,scores:sc,detail:det,reason:'time'};}
  return null;};

// ---------------------------------------------------------------- CPU
// Landing prediction ignores blocks (float math is fine: the CPU only runs on one machine and its output is just an input).
function landX(b,f){ // px, where a descending ball reaches the paddle line
  const x=b.x/U,y=b.y/U,tt=(PY-R-y);let nx=x+tt*b.dx/b.dy;const lo=R,hi=W-R,span=hi-lo;
  nx=(nx-lo)%(2*span);if(nx<0)nx+=2*span;if(nx>span)nx=2*span-nx;return nx+lo;}
M.landX=landX;
function params(level,tier){
  const P=ADB.cpuParam;
  return{
    react:Math.round(P(level,{easy:[9,8],normal:[5,4],hard:3})),
    noise:P(level,{easy:40,normal:[26,14],hard:5}),
    aim:P(level,{easy:0,normal:[0.15,0.5],hard:1}),
    core:P(level,{easy:0.2,normal:[0.35,0.65],hard:1}),
    redOnly:tier==='hard',
    skillP:P(level,{easy:0.012,normal:[0.04,0.1],hard:0.3}),
    skMin:P(level,{easy:900,normal:[600,420],hard:240}),
    rev:P(level,{easy:99,normal:[24,14],hard:8})};}
M.ai=(S,seat,level,ctx)=>{
  const m=ctx.mem,tier=ctx.tier||ADB.cpuTier(level),f=S.f[seat],o=S.f[1-seat];
  const P=m.P||(m.P=params(level,tier));
  if(m.t!=null&&ctx.tick-m.t<P.react)return null;m.t=ctx.tick;
  // reversed controls (nox): a human needs a moment to notice
  const revNow=f.revT>0;if(revNow&&!m.revSeen)m.revSeen=ctx.tick;if(!revNow)m.revSeen=0;
  const comp=revNow&&ctx.tick-m.revSeen>=P.rev;
  // 1. ball to defend
  let tx=null,tb=null;
  const ds=f.balls.filter(b=>b.dy>0);
  if(ds.length){tb=ds.reduce((a,b)=>b.y>a.y?b:a);
    const key=tb.dx+','+Math.round(tb.x/5000)+','+(tb.dy>0);
    if(m.ballKey!==key||m.nzT==null||ctx.tick-m.nzT>10){m.ballKey=key;m.nzT=ctx.tick;m.nz=(Math.random()*2-1)*P.noise*(f.slowT>0?0.5:1);}
    tx=landX(tb,f)+m.nz;
    // aim: choose where on the paddle to meet the ball so the rebound heads for the most promising column
    if(P.aim>0&&Math.random()<P.aim){
      const col=bestCol(f,tier);if(col!=null){const wx=col*CW+CW/2,wy=Math.max(CH,(f.lo+1)*CH),dist=(PY-R)-wy;const slope=(wx-tx)/Math.max(40,dist);
        let bi=5,bd=9;for(let i=0;i<11;i++){const d=Math.abs(TX[i]/TY[i]-slope);if(d<bd){bd=d;bi=i;}}
        const off=(bi-5)/5;tx=tx-off*(SHAPES[f.shape][0][1]);}}
  }else if(f.balls.length){const b=f.balls[0];tx=b.x/U;}
  else tx=m.last!=null?m.last:W/2;
  // 2. cores
  if(f.cores.length&&Math.random()<P.core){
    let best=null,bs=-1;const pc=f.pc/U;
    for(const c of f.cores){if(P.redOnly&&c.k!==2&&c.k!==0)continue;
      const ec=(PY-c.y/U)/(CORE_VY/U);if(ec<1)continue;const dist=Math.abs(c.x/U-pc);
      if(dist/(PSPD/U)>ec)continue;
      let eb=1e9;if(tb)eb=(PY-R-tb.y/U)/(Math.max(1,tb.dy*ballSpeed(S,f)/1000/U));
      if(tb){const d2=Math.abs(landX(tb,f)-c.x/U);if(ec<eb&&d2/(PSPD/U)>eb-ec)continue;if(ec>=eb)continue;}
      const sc=(c.k===2?3:c.k===0?2:1)*(P.redOnly&&c.k===2?2:1)-dist/200;
      if(sc>bs){bs=sc;best=c;}}
    if(best)tx=best.x/U;}
  m.last=tx;
  let px=clamp(Math.round((tx*U-PCMIN)/PCSPAN),0,1000);
  if(comp)px=1000-px;
  const out={};let any=false;
  if(px!==m.lx){out.x=px;m.lx=px;any=true;}
  if(wantSkill(S,seat,m,P,tier,f,o)){out.s=1;any=true;}
  return any?out:null;};
function bestCol(f,tier){
  // HARD/NORMAL: the column whose lowest block is nearest to the dead line (danger relief), else the thickest column
  let bc=null,bv=-1;for(let c=0;c<COLS;c++){let k=0,low=-1;for(let r=0;r<ROWS;r++)if(f.g[r][c]){k++;low=r;}if(!k)continue;const v=(tier==='hard'?low*2:low)+k;if(v>bv){bv=v;bc=c;}}
  return bc;}
function wantSkill(S,seat,m,P,tier,f,o){
  if(f.sk||!S.rules.skills||S.tick<P.skMin)return false;
  if(m.skT!=null&&S.tick-m.skT<15)return false;m.skT=S.tick;
  if(Math.random()>P.skillP*5&&S.tick<2300)return false;
  const c=S.chars[seat];const tl=tier==='easy'?1:0;
  if(c==='chrono')return f.lo>=DEAD-3||f.balls.some(b=>b.dy>0&&b.y>230*U&&Math.abs(landX(b,f)-f.pc/U)>(tier==='easy'?110:70));
  if(c==='nox'){if(tier==='easy')return Math.random()<0.5||S.tick>2200;return o.balls.some(b=>b.dy>0&&b.y>(PY-120)*U)||S.tick>2000;}
  if(c==='gear'){if(tier==='easy')return S.tick>1500+Math.random()*600|0;const b=f.balls.length===1?f.balls[0]:null;return(b&&b.dy>0&&b.y>330*U&&Math.abs(landX(b,f)-f.pc/U)>60)||f.lo>=DEAD-3||S.tick>2100;}
  if(c==='sion')return f.balls.length>0&&f.n>=(tier==='easy'?10:18)&&(tier==='hard'?S.tick>240:S.tick>700);
  return false;}

// ---------------------------------------------------------------- registration
ADB.registerGame({
  id:'prism',name:'プリズム・ブレイカー',en:'PRISM BREAKER',desc:'変形パドルで戦う対戦ブロック崩し',
  genre:'action',control:'mouse',flavour:'rt',runner:'lockstep',duration:90000,
  enabled:true,implemented:true,isNew:true,glyph:'🔷',color:'#6aa7ff',
  mod:M,
  rules:[{k:'rows',label:'最初のブロック量',type:'seg',options:[[4,'少なめ'],[5,'ふつう'],[6,'多め']],def:5},
         {k:'skills',label:'固有スキル(1試合1回)',type:'tog',def:true}],
  normalizeRules:r=>{r.rows=clamp(+r.rows||5,4,6);r.skills=r.skills!==false;return r;},
  levelHint:'Lv1-3=初級(EASY): 落下点の読みが±40pxぶれ、反応も遅め。Lv4-7=中級: ±10〜20px。Lv8-10=上級: ±5pxでアタックコアを優先して回収します。',
  howto:[
    '左が自分、右が相手の「デュアルフィールド」で戦う、対戦型ブロック崩しです。パドルでボールを打ち返して、自分のブロックの壁を先に崩しましょう。',
    '・操作(マウス): 動かすとパドルが追従、左クリックでスキル。スマホは自分の盤面をドラッグ。「キーボード」モードに切り替えると、←→(A/D)で移動・Spaceでスキルになります(盤面の下のボタン、または←→を押すと自動で切替)。',
    '・ブロックを壊すと、ときどきコアが落ちてきます。パドルで受け止めると発動します。黄=スプリット(ボール3分裂・10秒・高速)/緑=テトリスパドル(T字・L字の段差形状に12秒変形。角に当てると鋭角に返せます)/赤=アタック(相手の壁にお邪魔ブロックを送る。強さは「最後の赤コア以降に壊した数」で決まります)。',
    '・お邪魔ブロックは、予告のあと相手の壁の上に1行ずつ積まれ、壁全体を押し下げます。自分宛ての予告は、こちらのアタックで相殺できます。',
    '・壁がデッドライン(赤い破線)を越えたら負け。自分の壁をすべて壊せば勝ち。90秒たったら、残りブロック(来襲予定を含む)が少ない方の勝ちです。',
    '・ボールを落とすと1.5秒後に新しいボールが出ますが、お邪魔2個の予告が自分に付きます。10秒間ブロックを壊さないと、停滞ペナルティで自分にお邪魔が付きます。',
    '・スキルは1試合に1回。クロノ=自分のボールをスロー+長いガイド線/ノクス=相手パドルを3秒間左右逆に/ギア=ボールを1回だけ跳ね返すバリア床/シオン=全ボールを壁の最上段へワープし、ブロックを3個まで撃ち抜く。'],
  slides:[
    {glyph:'🔷',head:'ボールで壁を崩す',cap:'パドルでボールを打ち返して、自分のブロックの壁を壊しましょう。壁をぜんぶ壊すか、90秒で残りが少なければ勝ちです。'},
    {glyph:'🎁',head:'3色のコア',cap:'黄=ボール3分裂、緑=パドル変形、赤=相手へお邪魔ブロック。落ちてくるコアを、パドルでキャッチ!'},
    {glyph:'⚠️',head:'デッドラインを越えさせろ',cap:'お邪魔ブロックは相手の壁を押し下げます。赤い破線を越えた方が負けです。'},
    {glyph:'🖱️',head:'マウスだけで遊べる',cap:'マウスの動きでパドル、左クリックでスキル。キーボード(←→+Space)モードにも切替できます。'}],
  skills:{
    chrono:['スロー・ビュー','自分のボールを5秒間スローにして、反射の予測ガイド線を長く表示する'],
    nox:['ミラー・パドル','相手のパドルを3秒間、左右逆操作にする'],
    gear:['安全バリア','自陣の最下段にバリア床を展開。1回だけボールを跳ね返す'],
    sion:['貫通ワープ','自分の全ボールを壁の最奥(最上段)へワープさせ、ブロックを3個まで撃ち抜いて壁の下へ抜ける']},
  panic:(S,seat)=>{const f=S.f[seat],o=S.f[1-seat];return f.lo>=DEAD-3||(S.tick>1500&&f.n+f.gq>o.n+o.gq+10);},
  describeRt:(evs)=>{for(const e of evs){if(e.e==='skill')return 'スキル発動';if(e.e==='core'&&e.k==='attack'&&e.n>=5)return `アタック(お邪魔${e.n}個)`;if(e.e==='danger')return 'デッドラインが近い!';}return '';},
  sfx:(e,o)=>{const S=ADB.snd;if(!S)return;const mine=o.mode==='local'||e.seat===(o.mode==='online'?o.me:0);const now=performance.now();M._sf=M._sf||{};const lim=(k,ms)=>{if(now-(M._sf[k]||0)<ms)return false;M._sf[k]=now;return true;};
    if(e.e==='brk'&&mine&&lim('b',70))S.play('place');
    else if(e.e==='pad'&&mine&&lim('p',90))S.play('click');
    else if(e.e==='core'&&mine)S.play(e.k==='attack'?'attack':'extra');
    else if(e.e==='garb'&&lim('g'+e.seat,200))S.play('garbage');
    else if(e.e==='lost'&&mine)S.play('err');
    else if(e.e==='danger'&&mine&&lim('d',3000))S.play('warn');
    else if(e.e==='bar'&&mine)S.play('lock');}
});
})(window);
