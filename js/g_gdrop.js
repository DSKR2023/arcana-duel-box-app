// ===== グラビティ・ドロップ (gdrop) : ENGINE + CPU + registration =====
// REAL-TIME lockstep game (js/rt.js). Everything in M.step is integer arithmetic on the state + the two inputs: no Math.random / Date / floats that decide logic.
// Rule decisions for the gaps of the spec are documented in dev_docs/QA_gdrop.md (仕様の抜けと私が決めた仮ルール).
//
//   board  : 6 columns x 12 rows, flat array g[r*6+c], r=0 is the TOP of the screen. 0 empty, 1..4 coloured orbs, 5 garbage, 6 rainbow joker.
//   gravity: b.grav = 1 (normal: orbs fall down, new pairs appear at the top of column 3) / -1 (flipped: orbs fall UP to the ceiling, new pairs rise from the bottom of column 3).
//   a pair : pivot (x,y) + satellite at offset o (0 above, 1 right, 2 below, 3 left). It falls as a rigid unit, locks, then each orb settles on its own.
//   phases : fall -> settle -> clear -> settle ... (chain) -> bound (gravity flip / reset) -> flip -> settle (flip-fall chain) ... -> garb (incoming garbage lands) -> spawn -> fall
(function(G){
const ADB=G.ADB;
const M={};
const W=6,H=12,N=72,SPAWN_X=2;
const DX=[0,1,0,-1],DY=[-1,0,1,0];
M.W=W;M.H=H;
M.tickHz=30;M.duration=150000;M.inputDelay=3;
// ---- tuning constants (see QA_gdrop.md for the reasons)
const CLEAR_T=14,SETTLE_T=8,FLIP_T=24,LOCK_T=12,LOCK_RESETS=6,DAS=9,ARR=3,SOFT_T=2;
const FALL0=24,FALL_STEP=2,FALL_EVERY=450,FALL_MIN=8;        // rows interval in ticks: 24 -> 8, one step every 15 s
const CB=[0,0,4,8,12,18,24];                                   // garbage bonus for chain n
const GARB_CAP=36,GARB_LAND=18;                                // max pending garbage / max garbage orbs landing at once
const OVER_AT=2700,OVER_EVERY=240;                             // overdrive: from 90 s on, BOTH sides receive 3,5,7.. (max 12) garbage every 8 s so that matches end by topping out
const FLIP_CD=150,GEAR_IMM=450;                                // a field cannot be flipped again for 5 s; Gear = reset + 15 s immunity
const MAX_REST=45,MAX_AGE=360;                                 // anti-stall: a pair rests at most 1.5 s in total and lives at most 12 s
const SION_GARB=4;                                             // Sion's purge also breaks up to this many neighbouring garbage orbs
M.consts={CLEAR_T,SETTLE_T,FLIP_T,LOCK_T,FALL0,FALL_MIN,GEAR_IMM,FLIP_CD,MAX_REST,MAX_AGE};
M.defaults=()=>({skills:true,flip:true});

// ---------------------------------------------------------------- deterministic piece sequence (pure function of seed and index: both boards get the same pairs)
function mix(seed,n,k){let x=(seed^Math.imul(n+1,0x9E3779B1)^Math.imul(k+7,0x85EBCA6B))|0;x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);x^=x>>>16;return x>>>0;}
const pairAt=(seed,n)=>[1+mix(seed,n,0)%4,1+mix(seed,n,1)%4];
M.pairAt=pairAt;

function newBoard(){return{g:Array(N).fill(0),grav:1,ph:'spawn',t:0,pr:null,qi:0,pid:0,ft:FALL0,lk:0,lr:0,ld:0,das:0,
  ch:0,atk:0,mk:[],fromFlip:false,pg:0,gd:false,nos:false,sh:false,fq:false,fcd:0,imm:0,rst:false,skq:false,skUsed:false,keep:null,rest:0,age:0,sion:false,sz:null,
  sc:0,cl:0,sent:0,mc:0,dead:false,fl:0};}
M.init=(rules,seed,first,chars)=>{
  const r=Object.assign(M.defaults(),rules||{});
  return{g:'gdrop',rules:r,rs:(seed^0x2f6b9d)|0,qs:seed|0,tick:0,chars:(chars||['chrono','nox']).slice(),b:[newBoard(),newBoard()],ev:0};};

// ---------------------------------------------------------------- grid helpers
const free=(g,x,y)=>x>=0&&x<W&&y>=0&&y<H&&g[y*W+x]===0;
function gravityFill(g,grav){let moved=false;
  for(let c=0;c<W;c++){
    if(grav===1){let w=H-1;for(let r=H-1;r>=0;r--){const v=g[r*W+c];if(v){if(r!==w){g[w*W+c]=v;g[r*W+c]=0;moved=true;}w--;}}}
    else{let w=0;for(let r=0;r<H;r++){const v=g[r*W+c];if(v){if(r!==w){g[w*W+c]=v;g[r*W+c]=0;moved=true;}w++;}}}}
  return moved;}
// groups of >=4 orbs of one colour (a joker counts for every colour it touches; a group needs at least one real orb). Returns {cells, groups:[sizes]}
function findGroups(g){
  const out=new Uint8Array(N),groups=[];
  for(let k=1;k<=4;k++){
    const seen=new Uint8Array(N);
    for(let i=0;i<N;i++){if(g[i]!==k||seen[i])continue;
      const comp=[i],st=[i];seen[i]=1;let i2=0;
      while(i2<comp.length){const c=comp[i2++],x=c%W,y=(c/W)|0;
        for(let d=0;d<4;d++){const nx=x+DX[d],ny=y+DY[d];if(nx<0||nx>=W||ny<0||ny>=H)continue;const j=ny*W+nx;if(seen[j])continue;const v=g[j];if(v===k||v===6){seen[j]=1;comp.push(j);}}}
      if(comp.length>=4){groups.push(comp.length);for(const c of comp)out[c]=1;}}}
  const cells=[];for(let i=0;i<N;i++)if(out[i])cells.push(i);
  return{cells,groups};}
M.findGroups=findGroups;
function chainBonus(n){return CB[Math.min(n,CB.length-1)];}
function atkOf(groups,chain){let a=chainBonus(chain);for(const s of groups)a+=Math.max(1,s-2);return a;}
// remove cells + garbage next to them
function removeCells(g,cells){const set=new Set(cells);for(const c of cells){const x=c%W,y=(c/W)|0;for(let d=0;d<4;d++){const nx=x+DX[d],ny=y+DY[d];if(nx<0||nx>=W||ny<0||ny>=H)continue;const j=ny*W+nx;if(g[j]===5)set.add(j);}}
  for(const c of set)g[c]=0;return set.size;}

// ---------------------------------------------------------------- pair geometry
const cellsOf=pr=>[[pr.x,pr.y],[pr.x+DX[pr.o],pr.y+DY[pr.o]]];
const pairFree=(g,pr)=>{const c=cellsOf(pr);return free(g,c[0][0],c[0][1])&&free(g,c[1][0],c[1][1]);};
const canFall=(g,pr,grav)=>pairFree(g,{x:pr.x,y:pr.y+grav,o:pr.o});
M.pairFree=pairFree;M.canFall=canFall;
function spawnBlocked(b){const ys=b.grav===1?[0,1]:[H-1,H-2];return ys.some(y=>b.g[y*W+SPAWN_X]!==0);}
function rotate(g,pr,dir){const no=(pr.o+dir+4)%4;let p={x:pr.x,y:pr.y,o:no};
  if(pairFree(g,p))return p;
  p={x:pr.x-DX[no],y:pr.y-DY[no],o:no};if(pairFree(g,p))return p;      // wall / stack kick: shift the pivot away from the blocked cell
  return null;}
M.rotate=rotate;

// ---------------------------------------------------------------- one board, one tick
const fallInterval=(s)=>Math.max(FALL_MIN,FALL0-FALL_STEP*Math.floor(s.tick/FALL_EVERY));
M.fallInterval=fallInterval;
function spawn(s,b,ev,seat){
  if(spawnBlocked(b)){b.dead=true;b.ph='dead';b.pr=null;ev.push({e:'dead',seat});return;}
  let cp,cs;
  if(b.keep){cp=b.keep[0];cs=b.keep[1];b.keep=null;}              // the pair that was in the air when Sion's purge started comes back
  else{const p=pairAt(s.qs,b.qi);b.qi++;cp=p[0];cs=p[1];}
  b.pid++;
  b.pr=b.grav===1?{x:SPAWN_X,y:1,o:0,cp,cs}:{x:SPAWN_X,y:H-2,o:2,cp,cs};
  b.ph='fall';b.ft=fallInterval(s);b.lk=0;b.lr=0;b.ld=0;b.das=0;b.rest=0;b.age=0;b.gd=false;b.nos=b.sh;}
function lockPair(s,b,ev,seat){
  const pr=b.pr,c=cellsOf(pr);b.g[c[0][1]*W+c[0][0]]=pr.cp;b.g[c[1][1]*W+c[1][0]]=pr.cs;b.pr=null;
  gravityFill(b.g,b.grav);b.ph='settle';b.t=SETTLE_T;b.ch=0;b.atk=0;b.fromFlip=false;ev.push({e:'lock',seat});}
function endChain(s,b,i,ev){
  const o=s.b[1-i];
  if(b.ch>0){
    if(b.ch>b.mc)b.mc=b.ch;
    // offset own incoming garbage first, send the rest
    let a=b.atk;const off=Math.min(b.pg,a);b.pg-=off;a-=off;
    if(a>0){o.pg=Math.min(GARB_CAP,o.pg+a);b.sent+=a;ev.push({e:'attack',seat:i,n:a});}
    if(off>0)ev.push({e:'offset',seat:i,n:off});
    // gravity flip: a chain of 2+ flips the OPPONENT's field (not caused by a flip-fall chain; not while it is immune / on cooldown / already queued)
    if(s.rules.flip&&b.ch>=2&&!b.fromFlip&&o.imm<=0&&o.fcd<=0&&!o.fq&&!o.dead){o.fq=true;ev.push({e:'flipq',seat:1-i});}
  }
  b.atk=0;b.ch=0;b.ph='bound';}
function applyFlip(s,b,seat,ev,to){b.grav=to;gravityFill(b.g,b.grav);b.ph='flip';b.t=FLIP_T;b.fcd=FLIP_CD;b.fl++;b.fromFlip=true;ev.push({e:'flip',seat,grav:to});}
function dropGarbage(s,b,seat,ev){
  let n=Math.min(b.pg,GARB_LAND);if(n<=0)return false;b.pg-=n;let placed=0;
  // columns: a shuffled bag so that the garbage is spread evenly (seeded -> identical on both peers)
  const cols=[0,1,2,3,4,5];
  for(let k=0;k<n;k++){
    if(k%W===0){for(let i=W-1;i>0;i--){const j=ADB.rint(s,i+1);const t=cols[i];cols[i]=cols[j];cols[j]=t;}}
    const c=cols[k%W];
    // land on the spawn side of the column (it will fall in the field's gravity direction)
    const r0=b.grav===1?0:H-1;if(b.g[r0*W+c]===0){b.g[r0*W+c]=5;placed++;}
    else{ // column already full to the spawn line: keep the rest for later
      b.pg++;}
    gravityFill(b.g,b.grav);}
  if(placed)ev.push({e:'garbage',seat,n:placed});
  return placed>0;}
// skills (a queued request is executed when the board is in the 'fall' phase)
function useSkill(s,b,i,ev){
  const ch=s.chars[i],o=s.b[1-i];b.skq=false;if(!s.rules.skills||b.skUsed)return;
  // a skill that would do nothing is not consumed
  if(ch==='nox'&&!b.pg&&!b.g.includes(5)){ev.push({e:'noskill',seat:i});return;}
  if(ch==='sion'&&!b.g.some(v=>v>=1&&v<=4)){ev.push({e:'noskill',seat:i});return;}
  if(ch==='chrono'){b.pr.cp=6;b.pr.cs=6;}
  else if(ch==='nox'){let n=6;const fromPend=Math.min(b.pg,n);b.pg-=fromPend;n-=fromPend;let sent=fromPend;
    if(n>0){ // then garbage orbs already on the field, nearest to the spawn side first
      const order=[];for(let r=0;r<H;r++)for(let c=0;c<W;c++)order.push(r*W+c);if(b.grav===-1)order.reverse();
      for(const k of order){if(n<=0)break;if(b.g[k]===5){b.g[k]=0;n--;sent++;}}
      gravityFill(b.g,b.grav);}
    if(sent>0)o.pg=Math.min(GARB_CAP,o.pg+sent);b.sent+=sent;ev.push({e:'attack',seat:i,n:sent,nox:true});}
  else if(ch==='gear'){b.rst=true;b.fq=false;b.imm=GEAR_IMM;
    let n=12;const fromPend=Math.min(b.pg,n);b.pg-=fromPend;n-=fromPend;                   // also crushes up to 12 own garbage orbs (see QA: the reset alone is too weak)
    if(n>0&&b.g.includes(5)){const order=[];for(let k=0;k<N;k++)order.push(k);if(b.grav===-1)order.reverse();
      for(const k of order){if(n<=0)break;if(b.g[k]===5){b.g[k]=0;n--;}}gravityFill(b.g,b.grav);
      // the pair in the air keeps its place; anything left floating has just been pulled down
    }}
  else if(ch==='sion'){const cnt=[0,0,0,0,0];for(let k=0;k<N;k++){const v=b.g[k];if(v>=1&&v<=4)cnt[v]++;}
    let bc=1;for(let c=2;c<=4;c++)if(cnt[c]>cnt[bc])bc=c;
    const cells=[];for(let k=0;k<N;k++)if(b.g[k]===bc)cells.push(k);
    b.keep=[b.pr.cp,b.pr.cs];b.pr=null;b.mk=cells;b.ph='clear';b.t=CLEAR_T;b.ch=0;b.atk=0;b.sion=true;b.fromFlip=false;ev.push({e:'sionclear',seat:i,n:cells.length});}
  b.skUsed=true;ev.push({e:'skill',seat:i,k:ch});}

function stepBoard(s,i,inp,ev){
  const b=s.b[i];if(b.dead)return;
  if(b.fcd>0)b.fcd--;if(b.imm>0)b.imm--;
  if(inp&&inp.k&&!b.skUsed&&s.rules.skills)b.skq=true;
  switch(b.ph){
  case 'spawn':spawn(s,b,ev,i);break;
  case 'fall':{
    if(b.skq&&!b.skUsed){useSkill(s,b,i,ev);if(b.ph!=='fall')break;}
    const pr=b.pr;let moved=false;
    // rotation (edge input)
    const r=inp&&inp.r?(inp.r>0?1:-1):0;
    if(r){const np=rotate(b.g,pr,r);if(np){pr.x=np.x;pr.y=np.y;pr.o=np.o;moved=true;ev.push({e:'rot',seat:i});}}
    // horizontal movement: instant on a new press, then delayed auto-repeat. tx = "mouse follow" target column
    let d=inp&&inp.d?(inp.d>0?1:-1):0;if(inp&&inp.n)b.ld=0;          // n = a fresh key press (two quick taps = two moves)
    if(!d&&inp&&Number.isInteger(inp.tx)&&inp.tx>=0&&inp.tx<W&&(s.tick&1)===0){d=inp.tx>pr.x?1:inp.tx<pr.x?-1:0;if(d)b.das=0;b.ld=0;}
    if(d){if(b.ld!==d){b.ld=d;b.das=DAS;if(pairFree(b.g,{x:pr.x+d,y:pr.y,o:pr.o})){pr.x+=d;moved=true;}}
          else if(b.das>0)b.das--;else{b.das=ARR;if(pairFree(b.g,{x:pr.x+d,y:pr.y,o:pr.o})){pr.x+=d;moved=true;}}}
    else{b.ld=0;b.das=0;}
    if(!(inp&&inp.s))b.nos=false;                  // a ↓ still held from the previous pair does not slam the new one: press again
    const soft=!!(inp&&inp.s)&&!b.nos;
    if(++b.age>=MAX_AGE){while(canFall(b.g,pr,b.grav))pr.y+=b.grav;lockPair(s,b,ev,i);break;}
    const can=canFall(b.g,pr,b.grav);
    if(can){b.lk=0;b.ft--;const iv=soft?SOFT_T:fallInterval(s);if(b.ft>iv)b.ft=iv;
      if(b.ft<=0){pr.y+=b.grav;b.ft=iv;}}
    else{b.ft=fallInterval(s);if(moved&&b.lr<LOCK_RESETS){b.lk=0;b.lr++;}else b.lk++;
      if(b.lk>=LOCK_T||++b.rest>=MAX_REST||(soft&&b.lk>=2))lockPair(s,b,ev,i);}
    break;}
  case 'settle':if(--b.t>0)break;
    {const fg=findGroups(b.g);
     if(fg.cells.length){b.ch++;b.mk=fg.cells;b.sz=fg.groups;b.ph='clear';b.t=CLEAR_T;ev.push({e:'mark',seat:i,chain:b.ch,n:fg.cells.length});}
     else endChain(s,b,i,ev);}
    break;
  case 'clear':if(--b.t>0)break;
    {const gr=b.sion?null:findGroups(b.g);
     let n;if(b.sion){n=b.mk.length;let extra=SION_GARB;      // the purge removes that colour and at most 4 neighbouring garbage orbs
       for(const k of b.mk){const x=k%W,y=(k/W)|0;for(let d=0;d<4&&extra>0;d++){const nx=x+DX[d],ny=y+DY[d];if(nx<0||ny<0||nx>=W||ny>=H)continue;if(b.g[ny*W+nx]===5){b.g[ny*W+nx]=0;extra--;}}}
       for(const k of b.mk)b.g[k]=0;}else n=removeCells(b.g,b.mk);
     if(b.sion){b.sion=false;b.sc+=n*5;b.cl+=n;ev.push({e:'clear',seat:i,chain:0,n,sion:true});}
     else{b.cl+=b.mk.length;b.sc+=b.mk.length*10+(b.ch-1)*50;b.atk+=atkOf(b.sz||(gr?gr.groups:[]),b.ch);ev.push({e:'clear',seat:i,chain:b.ch,n:b.mk.length});}
     b.mk=[];gravityFill(b.g,b.grav);b.ph='settle';b.t=SETTLE_T;}
    break;
  case 'bound':
    if(b.rst){b.rst=false;if(b.grav===-1){applyFlip(s,b,i,ev,1);break;}}
    if(b.fq){b.fq=false;applyFlip(s,b,i,ev,-b.grav);break;}
    b.ph='garb';break;
  case 'flip':if(--b.t>0)break;b.ph='settle';b.t=2;b.ch=0;b.atk=0;break;       // a chain caused by the flip-fall may follow (it never flips back)
  case 'garb':
    if(!b.gd&&b.pg>0&&dropGarbage(s,b,i,ev)){b.gd=true;b.ph='settle';b.t=SETTLE_T;b.ch=0;b.atk=0;b.fromFlip=true;break;}   // one batch per pair
    b.ph='spawn';break;
  }
  b.sh=!!(inp&&inp.s);          // was ↓ held on this tick (used when the next pair appears)
}
M.step=(s,inp)=>{
  const ev=[];s.tick++;
  const ins=[inp&&inp[0],inp&&inp[1]];
  for(let i=0;i<2;i++){const x=ins[i];if(x&&typeof x!=='object')ins[i]=null;}
  stepBoard(s,0,ins[0],ev);stepBoard(s,1,ins[1],ev);
  if(s.tick>=OVER_AT&&(s.tick-OVER_AT)%OVER_EVERY===0){const n=Math.min(12,3+2*((s.tick-OVER_AT)/OVER_EVERY));
    for(const b of s.b)if(!b.dead)b.pg=Math.min(GARB_CAP,b.pg+n);ev.push({e:'overdrive',n,first:s.tick===OVER_AT});}
  return ev;};

// ---------------------------------------------------------------- result
const cellsUsed=b=>{let n=0;for(let k=0;k<N;k++)if(b.g[k])n++;return n;};
M.result=s=>{
  const a=s.b[0],b=s.b[1];
  const info=x=>`点${x.sc}/送信${x.sent}/消去${x.cl}/最大${x.mc}連鎖`;
  const det=[info(a),info(b)];const sc=[a.sc,b.sc];
  if(a.dead||b.dead){const w=a.dead&&b.dead?-1:a.dead?1:0;return{winner:w,scores:sc,detail:det,reason:'normal'};}
  if(s.tick>=M.duration*M.tickHz/1000){
    let w=-1;
    if(a.sc!==b.sc)w=a.sc>b.sc?0:1;else if(a.sent!==b.sent)w=a.sent>b.sent?0:1;else{const ca=cellsUsed(a),cb=cellsUsed(b);if(ca!==cb)w=ca<cb?0:1;}
    return{winner:w,scores:sc,detail:det,reason:'time'};}
  return null;};
M.forfeit=(s,seat)=>s;

// ---------------------------------------------------------------- CPU
// simulate locking a pair at (x,o) on grid g under gravity grav; returns null when the placement is impossible
function simPlace(g0,grav,x,o,cp,cs){
  const sy=grav===1?1:H-2;let pr={x,y:sy,o:grav===1?o:o};
  if(!pairFree(g0,pr))return null;
  while(canFall(g0,pr,grav))pr.y+=grav;
  const g=g0.slice();const c=cellsOf(pr);g[c[0][1]*W+c[0][0]]=cp;g[c[1][1]*W+c[1][0]]=cs;gravityFill(g,grav);
  let chain=0,cleared=0,atk=0;
  for(let k=0;k<20;k++){const fg=findGroups(g);if(!fg.cells.length)break;chain++;cleared+=fg.cells.length;atk+=atkOf(fg.groups,chain);removeCells(g,fg.cells);gravityFill(g,grav);}
  return{g,chain,cleared,atk,pr};}
M.simPlace=simPlace;
function heightsOf(g,grav){const hs=[];for(let c=0;c<W;c++){let n=0;for(let r=0;r<H;r++)if(g[r*W+c])n++;hs.push(n);}return hs;}
function evalGrid(g,grav,pend){
  const hs=heightsOf(g,grav);let v=0;
  let adj=0,tri=0;const seen=new Uint8Array(N);
  for(let i=0;i<N;i++){const k=g[i];if(k<1||k>4)continue;const x=i%W,y=(i/W)|0;
    if(x+1<W&&(g[i+1]===k||g[i+1]===6))adj++;if(y+1<H&&(g[i+W]===k||g[i+W]===6))adj++;}
  for(let k=1;k<=4;k++){seen.fill(0);for(let i=0;i<N;i++){if(g[i]!==k||seen[i])continue;let n=0;const st=[i];seen[i]=1;while(st.length){const c=st.pop();n++;const x=c%W,y=(c/W)|0;
    for(let d=0;d<4;d++){const nx=x+DX[d],ny=y+DY[d];if(nx<0||nx>=W||ny<0||ny>=H)continue;const j=ny*W+nx;if(!seen[j]&&g[j]===k){seen[j]=1;st.push(j);}}}
    if(n===3)tri++;}}
  v+=adj*3+tri*9;
  let mx=0,bump=0;for(let c=0;c<W;c++){mx=Math.max(mx,hs[c]);if(c)bump+=Math.abs(hs[c]-hs[c-1]);}
  v-=bump*1.2;v-=Math.max(0,mx-7)*12;v-=Math.max(0,hs[SPAWN_X]-6)*10+Math.max(0,hs[1]-8)*5+Math.max(0,hs[3]-8)*5;
  v-=pend*0.8;
  return v;}
const AIP=lv=>({
  wait:Math.round(ADB.cpuParam(lv,{easy:[30,24],normal:[22,15],hard:[11,8]})),      // ticks of "reaction" before it starts moving a new pair (30 = 1 s)
  gap:Math.round(ADB.cpuParam(lv,{easy:[9,8],normal:[7,5],hard:[4,3]})),             // ticks between two key presses (never faster than a quick human)
  mis:ADB.cpuParam(lv,{easy:[.45,.34],normal:[.30,.14],hard:[.04,0]}),                // chance to take a poor placement
  look:ADB.cpuTier(lv)==='hard'?3:0,                                                  // how many top candidates are re-ranked by looking one pair ahead
  soft:ADB.cpuParam(lv,{easy:.15,normal:[.3,.6],hard:.9})});
function candidates(s,seat,pr,grav,g){
  const out=[];const o0s=[0,1,2,3];
  for(const o of o0s)for(let x=0;x<W;x++){const r=simPlace(g,grav,x,o,pr.cp,pr.cs);if(!r)continue;out.push({x,o,r});}
  return out;}
function scoreCand(s,seat,cd,b,o,withNext){
  const r=cd.r;let v=r.atk*18+r.cleared*3+evalGrid(r.g,b.grav,b.pg);
  if(r.chain>=2&&s.rules.flip&&!o.fq&&o.imm<=0&&o.fcd<=0)v+=(o.grav===1?35:15);   // a 2+ chain flips the opponent
  if(r.chain>=3)v+=r.chain*10;
  // dead end: no room to spawn afterwards
  const sy=b.grav===1?[0,1]:[H-1,H-2];if(sy.some(y=>r.g[y*W+SPAWN_X]))v-=1e5;
  if(withNext){const p=pairAt(s.qs,b.qi);let best=-1e9;
    for(let ox=0;ox<4;ox++)for(let x=0;x<W;x++){const q=simPlace(r.g,b.grav,x,ox,p[0],p[1]);if(!q)continue;const t=q.atk*18+q.cleared*3+evalGrid(q.g,b.grav,0)+(q.chain>=2?15:0);if(t>best)best=t;}
    v+=0.6*(best<-1e8?-200:best);}
  return v;}
M.ai=(s,seat,level,ctx)=>{
  const b=s.b[seat],o=s.b[1-seat],mem=ctx.mem,P=AIP(level);
  if(b.ph!=='fall'||!b.pr){mem.plan=null;mem.cd=0;return null;}
  const rnd=ctx.rnd||Math.random;
  if(!mem.plan||mem.plan.id!==b.pid){
    const cs=candidates(s,seat,b.pr,b.grav,b.g);
    if(!cs.length){mem.plan={id:b.pid,x:b.pr.x,o:b.pr.o};}
    else{
      cs.forEach(c=>c.v=scoreCand(s,seat,c,b,o,false));cs.sort((p,q)=>q.v-p.v);
      if(P.look>0){const top=cs.slice(0,P.look+1);top.forEach(c=>c.v=scoreCand(s,seat,c,b,o,true));top.sort((p,q)=>q.v-p.v);for(let k=0;k<top.length;k++)cs[k]=top[k];}
      let pick=cs[0];if(rnd()<P.mis)pick=cs[Math.min(cs.length-1,1+((rnd()*Math.min(3,cs.length-1))|0))];
      mem.plan={id:b.pid,x:pick.x,o:pick.o};}
    mem.wait=P.wait+((rnd()*P.wait*.4)|0);mem.cd=0;}
  if(mem.wait>0){mem.wait--;return null;}
  // skills
  let k=0;
  if(s.rules.skills&&!b.skUsed&&!mem.skDone){
    const ch=s.chars[seat];let want=false;const hs=heightsOf(b.g,b.grav);const mx=Math.max(...hs);
    const garb=b.pg+b.g.filter(v=>v===5).length;
    // decided once per pair (not every tick), so that the tier's "skill sense" is a real probability
    if(mem.skPid!==b.pid){mem.skPid=b.pid;mem.skRoll=rnd();}
    if(ch==='gear')want=garb>=9||(garb>=4&&(mx>=8||b.grav===-1||b.fq));
    else if(ch==='nox')want=garb>=5||(garb>=2&&mx>=8);
    else if(ch==='sion')want=mx>=8;
    else if(ch==='chrono'){if(mem.joker===undefined||mem.jokerPid!==b.pid){mem.jokerPid=b.pid;let best=null;
        for(let o=0;o<4;o++)for(let x=0;x<W;x++){const q=simPlace(b.g,b.grav,x,o,6,6);if(q&&(!best||q.atk*10+q.cleared>best.v))best={v:q.atk*10+q.cleared,x,o,chain:q.chain,cleared:q.cleared};}
        mem.joker=best&&(best.chain>=2||best.cleared>=7||(mx>=8&&best.cleared>=4))?best:null;}
      want=!!mem.joker;}
    if(want&&mem.skRoll<ADB.cpuParam(level,{easy:[.1,.2],normal:[.35,.6],hard:.9})){k=1;if(ch==='chrono'&&mem.joker){mem.plan={id:b.pid,x:mem.joker.x,o:mem.joker.o};mem.skDone=true;}}}
  if(mem.cd>0){mem.cd--;return k?{k:1}:null;}
  const pl=mem.plan,pr=b.pr;let inp={};
  if(pr.o!==pl.o){const cw=(pl.o-pr.o+4)%4;inp.r=cw===3?-1:1;mem.cd=P.gap;}
  else if(pr.x!==pl.x){inp.d=pl.x>pr.x?1:-1;mem.cd=P.gap;}
  else if(rnd()<P.soft)inp.s=1;
  if(k)inp.k=1;
  return Object.keys(inp).length?inp:null;};

// ---------------------------------------------------------------- replay entries / misc hooks
const describeRt=(evs,names)=>{const out=[];for(const e of evs||[]){
  if(e.e==='flip')out.push(`${names[e.seat]}の重力が${e.grav<0?'反転':'元に戻った'}`);
  else if(e.e==='clear'&&e.chain>=4)out.push(`${names[e.seat]}が${e.chain}連鎖`);
  else if(e.e==='attack'&&e.n>=8)out.push(`${names[e.seat]}がお邪魔珠${e.n}個を送信`);
  else if(e.e==='dead')out.push(`${names[e.seat]}の出現口が塞がった`);}
  return out.join(' / ');};
const panic=(s,seat)=>{const b=s&&s.b&&s.b[seat];if(!b||b.dead)return false;const gp=b.grav===1?[0,1,2,3]:[H-1,H-2,H-3,H-4];return [1,2,3].some(c=>gp.slice(0,3).some(r=>b.g[r*W+c]));};
function explain(room,res,hist){
  const last=hist.length&&hist[hist.length-1].s;if(!last||!last.b)return null;
  const names=room.players.map(p=>p.name),w=res.winner,L=[];
  const cut={retire:'がリタイアした',disconnect:'との接続が切れた'}[res.reason];
  if(cut)return w<0?null:{head:`${names[1-w]}${cut}ため、${names[w]}の勝ちです。`,lines:[]};
  for(const i of[0,1]){const b=last.b[i];L.push(`${names[i]}:点${b.sc}・送信${b.sent}・消去${b.cl}・最大${b.mc}連鎖・重力反転を受けた回数${b.fl}`+(b.skUsed?'・スキル使用':''));}
  let head;
  if(w<0)head='同時に決着(または同点)のため引き分けです。';
  else if(last.b[1-w].dead)head=`${names[1-w]}の出現口が塞がり、${names[w]}の勝ちです。`;
  else head=`時間切れ時の点数などで ${names[w]} が上回りました。`;
  return{head,lines:L};}

ADB.registerGame({
  id:'gdrop',name:'グラビティ・ドロップ',en:'GRAVITY DROP',desc:'重力が反転する落ち物パズル',
  genre:'action',control:'keyboard',flavour:'rt',runner:'lockstep',
  enabled:true,implemented:true,isNew:true,glyph:'🔻',color:'#b77bff',duration:150000,
  mod:M,
  rules:[{k:'skills',label:'固有スキル',type:'tog',def:true},{k:'flip',label:'重力反転(2連鎖以上で相手の重力が反転)',type:'tog',def:true}],
  levelHint:'Lv1-3=初級:反応が遅くミスも多い/Lv4-7=中級:連鎖も狙う/Lv8-10=上級:先読みして連鎖と重力反転を狙います。',
  describeRt,panic,explain,
  howto:[
    '6列×12段のフィールドを自分(左)と相手(右)で並べて遊ぶ、150秒のリアルタイム落ち物パズルです。2個1組の珠(赤●・青◆・緑▲・黄★)が落ちてきます。',
    '・操作(キーボードだけ):←→で移動、↓で高速落下、Z/Xで左右に回転、Space(またはC)でスキル。キーはキーコンフィグで変更できます。ローカル2人対戦は P1=WASD+Z/X/C、P2=矢印+,/./(スラッシュ)。スマホは画面のボタン。',
    '・同じ色の珠が縦・横につながって4つ以上になると消えます。消えた珠に隣り合うお邪魔珠も一緒に消えます。消えたあとに落ちてきた珠でまた消えると連鎖です。',
    '・消すとお邪魔珠が相手に送られます(連鎖するほど多く)。まず自分への予告が相殺され、余りが相手へ。お邪魔珠は予告のあと、相手のフィールドの出現口側から降ってきます。',
    '・グラビティ・フリップ:2連鎖以上すると、相手のフィールドの重力が上下反転!積まれた珠が天井側へ落ち、新しい珠は下から上へ浮かびます(出現口も下側へ)。もう一度フリップされると元に戻ります。反転は相手が珠を置き終えた区切りで起き、反転した直後の5秒間は再びは反転しません。',
    '・出現口(3列目の端)が珠でふさがると負け。同時にふさがったら引き分け。時間が経つほど落下が速くなり、90秒からは両者に同じ数のお邪魔珠が8秒ごとに予告されます(オーバードライブ)。150秒で決着しなければ点数(消した数×10+連鎖ボーナス)の多い方の勝ちです。同点なら、送ったお邪魔珠が多い方、それも同じなら盤面に残った珠が少ない方が勝ちです。',
    '・お邪魔珠は1組置くごとに最大18個まで降ります。珠は空中に長く留められません(接地は合計1.5秒、1組は最長12秒で自動的に固定)。',
    '・スキル(1試合1回):クロノ=落下中の組珠が、どの色ともつながる虹色ジョーカー珠に/ノクス=お邪魔珠を最大6個、相手に送り返す(予告→フィールド上の順)/ギア=自分の重力を通常に戻して15秒間は反転されず、お邪魔珠を最大12個砕く/シオン=フィールドで最も多い色を全部消す(隣のお邪魔珠も4個まで砕ける。落ちた珠で連鎖を狙えます)。'],
  slides:[
    {glyph:'🔻',head:'同じ色を4つつなげる',cap:'2個1組の珠を落として、縦・横に同色4つで消します。続けて消せば連鎖、お邪魔珠が相手に飛びます。'},
    {glyph:'🔄',head:'2連鎖で重力が反転する',cap:'2連鎖以上で相手の重力が上下反転。珠が天井へ落ち、新しい珠は下から浮かびます。逆さまでも組める空間把握が試されます。'},
    {glyph:'✨',head:'1試合1回のスキル',cap:'虹ジョーカー、お邪魔返し、重力リセット、カラーパージ。連鎖の切り札や、ピンチの脱出に。'},
    {glyph:'⌨️',head:'キーボードだけで完結',cap:'←→で移動、Z/Xで回転、↓で高速落下、Spaceでスキル。スマホは画面のボタンで操作できます。'}],
  skills:{
    chrono:['レインボー・ジョーカー','現在落下中の組珠を、どの色ともつながる虹色ジョーカー珠へ変化させる'],
    nox:['お邪魔返し','予告中・フィールド上のお邪魔珠を最大6個、相手フィールドへ送り返す'],
    gear:['重力リセット','重力を通常に戻して15秒間は反転されず、自陣のお邪魔珠を最大12個砕く'],
    sion:['カラー・パージ','フィールド内で最も多い1色の珠をすべて消去し、連鎖の起爆剤にする']}
});
})(typeof globalThis!=='undefined'?globalThis:window);
