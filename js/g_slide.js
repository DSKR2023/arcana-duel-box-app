// ===== メルティング・スライド (slide) : ENGINE + CPU + registration =====
// REAL-TIME lockstep race (js/rt.js): both players solve their OWN 4x4 board at the same time, from the SAME seeded, guaranteed-solvable start layout.
// Why lockstep (not a turn-less custom runner): nothing is hidden or shared between the boards, so the deterministic lockstep runner gives desync checks + re-sync for free.
//  * Tile id k (1..15) has its home at cell k-1 (row-major). The blank (one cell, two after an ice tile melts) starts wherever the scramble leaves it.
//  * Goal 'all' (default) = all 15 tiles at home. Goal 'center' = the 3x3 block in the top-left (tiles 1,2,3,5,6,7,9,10,11); a 4x4 board has no true centre 3x3.
//  * Ice: the third slide melts the tile; a GOAL tile only melts on its home cell.
//  * Parity/fairness: the start layout is a random walk FROM the goal (so it is solvable) that never pushes a tile into the bomb corner.
//    Nox (swap) and Sion (warp) flip the 15-puzzle parity, so in 'all' mode "14 and 15 swapped" is also accepted. Bomb shuffles apply EVEN permutations only.
//  * See dev_docs/QA_slide.md.
(function(G){
const ADB=G.ADB;
const W=4,NC=16;
const ZONE=[0,1,2,4,5,6,8,9,10];
const NB=[];for(let i=0;i<NC;i++){const r=i>>2,c=i&3,a=[];if(r>0)a.push(i-4);if(c>0)a.push(i-1);if(c<3)a.push(i+1);if(r<3)a.push(i+4);NB.push(a);}
const M={};
M.tickHz=30;M.inputDelay=3;M.duration=180000;
M.MOVE_CD=3;           // min ticks between two slides of one player (anti-macro: <=10 slides/s)
M.MIN_MOVES=10;        // anti-AFK threshold for the time-up judgement
M.SCRAMBLE={center:70,all:46};
M.defaults=()=>({goal:'all',ice:2,gear:1,bomb:true,skills:true});
const norm=r=>{r=r||{};const d=M.defaults(),o={};for(const k in d)o[k]=r[k]===undefined?d[k]:r[k];
  o.goal=o.goal==='center'?'center':'all';o.ice=[0,1,2,3].includes(o.ice)?o.ice:2;o.gear=[0,1,2].includes(o.gear)?o.gear:1;o.bomb=!!o.bomb;o.skills=!!o.skills;return o;};
const goalIds=R=>R.goal==='all'?[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]:ZONE.map(c=>c+1);
const man=(id,cell)=>{const h=id-1;return Math.abs((h>>2)-(cell>>2))+Math.abs((h&3)-(cell&3));};
M.goalIds=goalIds;
// number of goal tiles at home (melted ones count as done), Manhattan sum, completion test
function placed(s,b){let n=0;for(const id of s.gids){if(b.gone.includes(id)||b.c[id-1]===id)n++;}return n;}
function dist(s,b){let d=0;for(let i=0;i<NC;i++){const id=b.c[i];if(id>0&&s.gids.includes(id))d+=man(id,i);}return d;}
function complete(s,b){
  let ok=true;for(const id of s.gids){if(b.gone.includes(id))continue;if(b.c[id-1]!==id){ok=false;break;}}
  if(ok)return true;
  if(s.rules.goal==='all'&&!b.gone.includes(14)&&!b.gone.includes(15)){
    let alt=b.c[13]===15&&b.c[14]===14;if(alt)for(const id of s.gids){if(id===14||id===15||b.gone.includes(id))continue;if(b.c[id-1]!==id){alt=false;break;}}
    if(alt)return true;}
  return false;}
M.placed=placed;M.dist=dist;M.complete=complete;
function snap(b){return{c:b.c.slice(),ice:Object.assign({},b.ice),gone:b.gone.slice(),gm:b.gm};}
function mkBoard(c,ice,rs){return{c:c.slice(),ice:Object.assign({},ice),gone:[],gm:0,mv:0,lk:[],sk:0,hist:[],cd:0,rs,done:0,close:0,dn:-1};}
function bombRegion(bomb){const r0=bomb>>2,c0=bomb&3,dr=r0===0?1:-1,dc=c0===0?1:-1,o=[];for(let a=0;a<3;a++)for(let b=0;b<3;b++)o.push((r0+dr*a)*4+(c0+dc*b));return o;}
M.bombRegion=bombRegion;

M.init=(rules,seed,first,chars)=>{
  const R=norm(rules);const o={rs:seed|0};
  const s={g:'slide',rules:R,rs:seed|0,tick:0,chars:(chars||['chrono','nox']).slice(),first:first|0,gids:goalIds(R),bomb:-1,ice:[],gear:[],b:null,res:null};
  if(R.bomb){const opts=R.goal==='all'?[15]:[3,12,15];s.bomb=opts[ADB.rint(o,opts.length)];}
  const D=M.SCRAMBLE[R.goal];let c;
  for(let tries=0;tries<30;tries++){
    c=[];for(let i=0;i<15;i++)c.push(i+1);c.push(0);let blank=15,prev=-1;
    const steps=D+ADB.rint(o,12);
    for(let k=0;k<steps;k++){
      const cand=NB[blank].filter(x=>x!==prev&&x!==s.bomb);
      const x=cand[ADB.rint(o,cand.length)];c[blank]=c[x];c[x]=0;prev=blank;blank=x;}
    const tmp={gids:s.gids,gone:[],c};
    const pl=placed(s,tmp);if(!complete(s,tmp)&&pl<=(R.goal==='all'?9:5)&&dist(s,tmp)>=(R.goal==='all'?20:12))break;
  }
  // gimmick tiles: only from tiles that are free / safe to be disturbed
  let pool=[];for(let id=1;id<=15;id++){if(R.goal==='center'?!s.gids.includes(id):id<=13)pool.push(id);}
  if(s.bomb>=0)pool=pool.filter(id=>c[s.bomb]!==id);
  const take=n=>{const out=[];for(let k=0;k<n&&pool.length;k++){const j=ADB.rint(o,pool.length);out.push(pool.splice(j,1)[0]);}return out.sort((a,b)=>a-b);};
  s.ice=take(R.ice);s.gear=take(R.gear);
  const ice={};for(const id of s.ice)ice[id]=3;
  const brs=Math.imul(seed|0,0x9e3779b1)^0x85ebca6b;
  s.b=[mkBoard(c,ice,brs|0),mkBoard(c,ice,brs|0)];
  if(R.skills){s.b[0].sk=1;s.b[1].sk=1;}
  return s;
};

// ---- one board's move machinery ----
function melt(s,b,seat,id,cell,ev){b.c[cell]=0;delete b.ice[id];b.gone.push(id);ev.push({e:'melt',seat,id,cell});}
function pushHist(b){b.hist.push(snap(b));if(b.hist.length>3)b.hist.shift();}
function explode(s,b,seat,ev){
  const reg=bombRegion(s.bomb).filter(i=>b.c[i]>0);const n=reg.length;if(n<2)return;
  const idx=[];for(let i=0;i<n;i++)idx.push(i);
  for(let i=n-1;i>0;i--){const j=ADB.rint(b,i+1);const t=idx[i];idx[i]=idx[j];idx[j]=t;}
  let inv=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(idx[i]>idx[j])inv++;
  if(inv&1){const t=idx[0];idx[0]=idx[1];idx[1]=t;}           // keep the permutation even (parity stays fair)
  const old=reg.map(i=>b.c[i]);reg.forEach((cell,k)=>{b.c[cell]=old[idx[k]];});
  ev.push({e:'bomb',seat,cells:reg});
}
function slide(s,b,seat,from,to,ev){
  const id=b.c[from];pushHist(b);b.c[to]=id;b.c[from]=0;b.mv++;
  ev.push({e:'move',seat,from,to,id});
  // ice: the third slide melts it. A GOAL tile only melts on its home cell (otherwise melting anywhere would be a free "placed" tile / a dead board).
  if(id in b.ice){b.ice[id]=Math.max(0,b.ice[id]-1);if(b.ice[id]===0&&(!s.gids.includes(id)||to===id-1))melt(s,b,seat,id,to,ev);}
  if(s.bomb===to)explode(s,b,seat,ev);
  b.gm++;
  if(complete(s,b))return;          // the winning slide counts before any auto tile can spoil it
  if(b.gm%4===0&&s.gear.length){
    for(const gid of s.gear){if(b.lk.includes(gid)||b.gone.includes(gid))continue;const at=b.c.indexOf(gid);if(at<0)continue;
      const cand=NB[at].filter(x=>b.c[x]===0&&x!==s.bomb);if(!cand.length)continue;const x=cand[ADB.rint(b,cand.length)];b.c[x]=gid;b.c[at]=0;ev.push({e:'gear',seat,id:gid,from:at,to:x});}}
}
function doSkill(s,seat,b,i,ev){
  const ch=s.chars[seat];
  if(!s.rules.skills||!b.sk)return false;
  if(ch==='chrono'){if(!b.hist.length)return false;const h0=b.hist[0];b.c=h0.c.slice();b.ice=Object.assign({},h0.ice);b.gone=h0.gone.slice();b.gm=h0.gm;b.hist=[];ev.push({e:'skill',seat,k:ch},{e:'rewind',seat});}
  else if(ch==='nox'){const a=i.a,c=i.b;if(!Number.isInteger(a)||!Number.isInteger(c)||a===c||a<0||c<0||a>=NC||c>=NC||b.c[a]<=0||b.c[c]<=0)return false;
    pushHist(b);const t=b.c[a];b.c[a]=b.c[c];b.c[c]=t;ev.push({e:'skill',seat,k:ch},{e:'swap',seat,a,b:c});}
  else if(ch==='gear'){let id=-1;if(Number.isInteger(i.a)&&i.a>=0&&i.a<NC)id=b.c[i.a];
    if(!(s.gear.includes(id)&&!b.lk.includes(id)&&!b.gone.includes(id))){const el=s.gear.filter(g=>!b.lk.includes(g)&&!b.gone.includes(g));if(el.length===1&&!(id>0))id=el[0];else return false;}
    b.lk.push(id);ev.push({e:'skill',seat,k:ch},{e:'lock',seat,id});}
  else if(ch==='sion'){if(!Number.isInteger(i.a)||i.a<0||i.a>=NC)return false;const id=b.c[i.a];if(!(id>0)||!s.gids.includes(id)||b.gone.includes(id)||id-1===i.a)return false;
    pushHist(b);const hcell=id-1;const o=b.c[hcell];b.c[hcell]=id;b.c[i.a]=o;ev.push({e:'skill',seat,k:ch},{e:'warp',seat,id,from:i.a,to:hcell});}
  else return false;
  b.sk=0;return true;
}
M.step=(s,inp)=>{
  s.tick++;const ev=[];
  if(s.res)return ev;
  for(const seat of[0,1]){
    const b=s.b[seat];if(b.done)continue;if(b.cd>0)b.cd--;
    const i=inp&&inp[seat];if(!i||typeof i!=='object')continue;
    let acted=false;
    if(i.k===1){acted=doSkill(s,seat,b,i,ev);}
    else if(Number.isInteger(i.c)&&i.c>=0&&i.c<NC&&b.cd===0&&b.c[i.c]>0&&(i.id===undefined||b.c[i.c]===i.id)){      // id: the tile the player aimed at (a gear / bomb may have changed the cell meanwhile)
      let to=-1;if(i.t!==undefined){if(NB[i.c].includes(i.t)&&b.c[i.t]===0)to=i.t;}else for(const x of NB[i.c])if(b.c[x]===0){to=x;break;}
      if(to>=0){slide(s,b,seat,i.c,to,ev);b.cd=M.MOVE_CD;acted=true;}}
    if(acted&&complete(s,b)){b.done=1;b.dn=s.tick;ev.push({e:'done',seat});}
    if(acted&&!b.done&&!b.close&&dist(s,b)<=(s.rules.goal==='all'?4:3)){b.close=1;ev.push({e:'close',seat});}
  }
  const d0=s.b[0].done,d1=s.b[1].done;
  if(d0||d1){
    let w;if(d0&&d1){const m0=s.b[0].mv,m1=s.b[1].mv;w=m0<m1?0:m0>m1?1:-1;}else w=d0?0:1;
    s.res=mkRes(s,w,'normal');}
  else if(s.tick>=M.duration*M.tickHz/1000){
    // time up: more goal tiles at home, then closer (Manhattan), else a draw. A player who hardly touched the board cannot win this way.
    const k=q=>{const b=s.b[q];return[b.mv>=M.MIN_MOVES?1:0,placed(s,b),-dist(s,b)];};const a=k(0),c=k(1);let w=-1;
    if(a[0]===0&&c[0]===0)w=-1;   // nobody really played (both under MIN_MOVES): a draw, not a win for the better starting layout
    else for(let j=0;j<3;j++){if(a[j]!==c[j]){w=a[j]>c[j]?0:1;break;}}
    s.res=mkRes(s,w,'time');}
  return ev;
};
function mkRes(s,w,reason){const sc=[0,1].map(q=>placed(s,s.b[q]));
  return{winner:w,scores:sc,reason,detail:[0,1].map(q=>`一致 ${sc[q]}/${s.gids.length}・${s.b[q].mv}手`)};}
M.result=s=>s.res||null;
M.panic=(s,seat)=>{if(s.res)return false;const a=placed(s,s.b[seat]),b=placed(s,s.b[1-seat]);return b-a>=3&&b>=Math.ceil(s.gids.length*.6);};

// ---------------- CPU : A*-style planner on the own board ----------------
// state key: 16 chars (0 blank, goal id 1..15, 'x'=20 for a free tile, in 'center' mode)
function mkKey(arr){return String.fromCharCode.apply(null,arr);}
const homeOf=(v,alt)=>alt?(v===14?15:v===15?14:v):v;
function hOf(arr,alt){let d=0;for(let i=0;i<NC;i++){const v=arr[i];if(v>0&&v<20){const hm=homeOf(v,alt)-1;d+=Math.abs((hm>>2)-(i>>2))+Math.abs((hm&3)-(i&3));}}return d;}
// parity class of a one-blank board (0 = reachable from the standard goal, 1 = only from "14 and 15 swapped")
function cls(c){let blank=c.indexOf(0),inv=0;for(let i=0;i<NC;i++){const a=c[i]>0?c[i]-1:15;for(let j=i+1;j<NC;j++){const b=c[j]>0?c[j]-1:15;if(a>b)inv++;}}return(inv+(blank>>2)+(blank&3)+6)&1;}
M.cls=cls;
function plan(c,gids,bomb,opt){
  const gset=new Set(gids);const start=c.map(v=>v>0?(gset.has(v)?v:20):0);const alt=!!opt.alt;
  const isGoal=a=>{for(let i=0;i<NC;i++){const v=a[i];if(v>0&&v<20&&homeOf(v,alt)!==i+1)return false;}return true;};
  const w=opt.w,lim=opt.nodes;
  const heap=[];const push=n=>{heap.push(n);let i=heap.length-1;while(i>0){const p=(i-1)>>1;if(heap[p].f<=heap[i].f)break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p;}};
  const pop=()=>{const t=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){let a=i*2+1,b=a+1,m=i;if(a<heap.length&&heap[a].f<heap[m].f)m=a;if(b<heap.length&&heap[b].f<heap[m].f)m=b;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m;}}return t;};
  const seen=new Map();const h0=hOf(start,alt);const root={a:start,g:0,h:h0,f:w*h0,par:null,mv:-1};push(root);seen.set(mkKey(start),0);
  let best=root,n=0;
  while(heap.length&&n<lim){const cur=pop();n++;
    if(cur.h<best.h||(cur.h===best.h&&cur.g<best.g))best=cur;
    if(cur.h===0&&isGoal(cur.a)){best=cur;break;}
    const a=cur.a;
    for(let bi=0;bi<NC;bi++){if(a[bi]!==0||bi===bomb)continue;
      for(const x of NB[bi]){if(a[x]===0)continue;
        const b=a.slice();b[bi]=b[x];b[x]=0;const h=hOf(b,alt);if(x===bomb&&!(opt.full&&h===0&&isGoal(b)))continue;const k=mkKey(b);const g=cur.g+1;const pg=seen.get(k);if(pg!==undefined&&pg<=g)continue;seen.set(k,g);
        push({a:b,g,h,f:g+w*h,par:cur,mv:x,to:bi});}}}
  const path=[];for(let q=best;q&&q.par;q=q.par)path.push({from:q.mv,to:q.to});path.reverse();
  return{path,h:best.h,nodes:n};
}
// row-by-row stages keep each A* small (the full 15-puzzle is too big for a node-capped weighted A*)
function stagesOf(gids){return[gids.filter(id=>((id-1)>>2)<=0),gids.filter(id=>((id-1)>>2)<=1),gids];}
function planStaged(c,gids,bomb,opt){
  const alt=gids.length===15&&c.filter(v=>v===0).length===1&&cls(c)===1;
  for(const sset of stagesOf(gids)){const ok=sset.every(id=>c[id-1]===homeOf(id,alt)||false)||sset.every(id=>c[homeOf(id,alt)-1]===id);if(ok)continue;return plan(c,sset,bomb,Object.assign({},opt,{alt,full:sset.length===gids.length}));}
  return{path:[],h:0,nodes:0};}
M.planStaged=planStaged;
M.plan=plan;
// skill targeting: only a tile that continues the solving order stays put, so skills aim at the first unplaced goal tile(s)
const nextIds=(b,gids,n)=>gids.filter(id=>!b.gone.includes(id)&&b.c[id-1]!==id).slice(0,n);
function bestSwap(b,gids){const nx=nextIds(b,gids,2);if(!nx.length)return null;const id=nx[0],i=b.c.indexOf(id),j=id-1;if(i<0||b.c[j]<=0||i===j)return null;
  const other=b.c[j],net=1+(nx[1]===other&&other-1===i?1:0);return{a:i,b:j,net,far:man(id,i)};}
function bestWarp(b,gids){const nx=nextIds(b,gids,1);if(!nx.length)return null;const id=nx[0],i=b.c.indexOf(id);return i<0?null:{a:i,far:man(id,i),id};}
// human-like rhythm (30 ticks = 1 s): spec pace between two slides (EASY about 1 s, HARD 0.4 s) plus "looking at the board" pauses
const PACE={easy:[43,36],normal:[23,17],hard:[14,12]};
const PAUSE={easy:[.16,.12],normal:[.32,.20],hard:[.30,.22]},PLEN={easy:[30,60],normal:[45,105],hard:[30,75]};
const FIRST={easy:120,normal:90,hard:60};
M.PACE=PACE;
M.ai=(s,seat,level,ctx)=>{
  const mem=ctx.mem,b=s.b[seat];if(b.done||s.res)return null;
  const tier=ctx.tier||ADB.cpuTier(level),R=s.rules;
  if(mem.next==null){mem.next=ctx.tick+FIRST[tier];mem.plan=null;mem.hd=[];mem.lastMv=b.mv;mem.skDue=null;}
  // bookkeeping: dist history for skill triggers
  if(mem.lastMv!==b.mv){mem.hd.push(dist(s,b));if(mem.hd.length>5)mem.hd.shift();mem.lastMv=b.mv;}
  if(ctx.tick<mem.next)return null;
  const d=dist(s,b);
  // ---- skills ----
  if(R.skills&&b.sk){const ch=s.chars[seat];let use=null;
    if(ch==='chrono'&&b.hist.length>=2){const old=b.hist[0].c;let d0=0;for(let k=0;k<NC;k++){const id=old[k];if(id>0&&s.gids.includes(id))d0+=man(id,k);}if(d-d0>=5)use={k:1};}      // only after an accident (bomb / unlucky gear)
    else if(ch==='nox'){const r=bestSwap(b,s.gids);if(r&&placed(s,b)>=ADB.cpuParam(level,{easy:9,normal:7,hard:6})&&(r.net>=2||r.far>=ADB.cpuParam(level,{easy:2,normal:3,hard:3})))use={k:1,a:r.a,b:r.b};}
    else if(ch==='sion'){const r=bestWarp(b,s.gids);if(r&&placed(s,b)>=ADB.cpuParam(level,{easy:9,normal:7,hard:6})&&r.far>=ADB.cpuParam(level,{easy:2,normal:3,hard:3}))use={k:1,a:r.a};}
    else if(ch==='gear'){const g=s.gear.filter(x=>!b.lk.includes(x)&&!b.gone.includes(x));const bad=g.find(x=>{const at=b.c.indexOf(x);return s.gids.includes(x)&&at===x-1;});if(bad)use={k:1,a:b.c.indexOf(bad)};}
    if(use){if(tier==='easy'&&mem.skDue==null)mem.skDue=ctx.tick+Math.round(60+Math.random()*30);
      if(tier!=='easy'||ctx.tick>=mem.skDue){mem.plan=null;mem.next=ctx.tick+12;mem.skDue=null;return use;}}
    else mem.skDue=null;}
  // ---- choose the move ----
  const opts={w:ADB.cpuParam(level,{easy:2.6,normal:[1.9,1.5],hard:[1.3,1.1]}),nodes:ADB.cpuParam(level,{easy:600,normal:[1200,2000],hard:[1600,2000]})};
  const key=mkKey(b.c);
  if(!mem.plan||!mem.plan.length||mem.expect!==key){mem.plan=planStaged(b.c,s.gids.filter(id=>!b.gone.includes(id)),s.bomb,opts).path;}
  let mv=mem.plan[0];
  const detour=ADB.cpuParam(level,{easy:.34,normal:[.14,.07],hard:.02});
  if(!mv||Math.random()<detour){ // wander: a legal move that is not the planned one (and not into the bomb except as an EASY slip)
    const cands=[];for(let bi=0;bi<NC;bi++)if(b.c[bi]===0)for(const x of NB[bi])if(b.c[x]>0&&x!==s.bomb&&(bi!==s.bomb||(tier==='easy'&&Math.random()<.12)))cands.push({from:x,to:bi});
    const alt=cands.filter(m=>!mv||m.from!==mv.from);const pick=(alt.length?alt:cands)[Math.floor(Math.random()*(alt.length?alt.length:cands.length))];
    if(pick){mv=pick;mem.plan=null;}}
  if(!mv)return null;
  mem.plan&&mem.plan.shift();
  const t=b.c.slice();t[mv.to]=t[mv.from];t[mv.from]=0;mem.expect=mkKey(t);   // gear / ice / bomb side effects break the expectation -> re-plan
  mem.next=ctx.tick+Math.round(ADB.cpuParam(level,PACE)*(.8+Math.random()*.4));
  if(Math.random()<ADB.cpuParam(level,PAUSE)){const L=PLEN[tier];mem.next+=Math.round(L[0]+Math.random()*(L[1]-L[0]));}
  return{c:mv.from,t:mv.to,id:b.c[mv.from]};
};

ADB.registerGame({
  id:'slide',name:'メルティング・スライド',en:'MELTING SLIDE',desc:'15パズルで先に目標パターンを完成',
  genre:'puzzle',control:'mouse',flavour:'rt',runner:'lockstep',
  enabled:true,implemented:true,isNew:true,glyph:'🧊',color:'#5fc8ff',duration:180000,
  mod:M,panic:(s,seat)=>M.panic(s,seat),
  rules:[
    {k:'goal',label:'目標パターン',type:'seg',options:[['all','全15枚(約2〜3分)'],['center','3×3エリア(約1〜2分)']],def:'all'},
    {k:'ice',label:'氷結タイル',type:'seg',options:[[0,'なし'],[1,'1枚'],[2,'2枚'],[3,'3枚']],def:2},
    {k:'gear',label:'自律タイル(歯車)',type:'seg',options:[[0,'なし'],[1,'1枚'],[2,'2枚']],def:1},
    {k:'bomb',label:'ボム壁',type:'tog',def:true},
    {k:'skills',label:'固有スキル',type:'tog',def:true}],
  levelHint:'Lv1-3=初級:1秒に1手・遠回りが多い/Lv4-7=中級:最短に近いルート/Lv8-10=上級:0.4秒に1手・ボムを避けて最短ルートを探索します。',
  howto:[
    '4×4の盤面(15枚のタイル+空きマス1つ)で、タイルをクリック(タップ)すると隣の空きマスへスライドします。左右に自分と相手の盤面が並び、同時に進むリアルタイム競走です。2人とも同じ初期配置からスタートします。',
    '・画面上部の「目標パターン」を先に完成させた方の勝ち。「3×3エリア」では、金色の枠の中の9枚(1,2,3 / 5,6,7 / 9,10,11)を正しい位置に並べれば完成(残りの6枚は自由)。「全15枚」では1〜15をすべて並べます。3分たっても決着がつかないときは、一致している枚数 → 目標までの近さ の順で判定します(10手未満しか動かしていない側は勝てません。2人とも10手未満なら引き分け)。2人が同時に完成したときは、手数が少ない方の勝ちです。',
    '・氷結タイル(水色):3回スライドさせると溶けて消え、空きマスが1つ増えます。目標に含まれるタイルは、定位置に入ったときにだけ溶けます(3回動かしたあとは「⌂」表示。溶けた分は達成扱い)。',
    '・自律タイル(歯車):自分が4手動かすたびに、空きマスが隣にあれば勝手に1マス動きます。',
    '・ボム壁(赤枠の隅):このマスにタイルを押し込むと爆発し、隅から3×3のタイルがシャッフルされます。赤く光るタイルは押し込むと爆発する合図です。',
    '・氷が溶けて空きマスが2つになり、動かしたいタイルの行き先が2通りあるときは、タイルを押してから行き先の空きマスを押します。',
    '・固有スキル(各1回・操作はそのままクリック):クロノ=直前3手ぶん巻き戻す/ノクス=任意の2枚を入れ替える(2枚をクリック)/ギア=自律タイル1枚をロック/シオン=目標のタイル1枚を正しい位置へワープ(タイルをクリック)。',
    '・1人が連打できる速さには上限(1秒に約10手)があります。'],
  slides:[
    {glyph:'🧊',head:'タイルをスライドして揃える',cap:'空きマスの隣のタイルをクリックするとスライド。金色の枠の目標パターンを、先に並べた方が勝ちです。'},
    {glyph:'⚙️',head:'ギミックに注意',cap:'氷結タイルは3回動かすと溶け(目標の分は定位置で)、自律タイルは4手ごとに勝手に動き、赤枠のボム壁に押し込むと周囲がシャッフルされます。'},
    {glyph:'🏁',head:'相手と同時進行の競走',cap:'左が自分、右が相手の盤面。スタート配置は2人とも同じ。先に完成させた方の勝ちです。'},
    {glyph:'✨',head:'固有スキル',cap:'巻き戻し・入れ替え・ロック・ワープ。1試合1回の切り札で差をつけましょう。'}],
  skills:{
    chrono:['タイム・リワインド','直前3手分の盤面状態へ巻き戻す(ボム誤爆の帳消しに)'],
    nox:['トリック・スワップ','任意の2枚のタイルを、空きマスを無視して直接入れ替える'],
    gear:['ギア・ロック','自律タイル1枚を固定し、勝手に動かないようにロックする'],
    sion:['ワープ・オーダー','目標パターンのうち1枚を、自動で正しい位置へワープさせる']},
  describeRt:(evs,names)=>{const o=[];for(const e of evs){const n=names[e.seat];
    if(e.e==='bomb')o.push(`${n}の盤面でボム爆発`);else if(e.e==='melt')o.push(`${n}の氷結タイルが溶けた`);else if(e.e==='done')o.push(`${n}が目標パターンを完成!`);
    else if(e.e==='skill')o.push(`${n}がスキルを発動`);else if(e.e==='close'&&false)o.push('');}
    return o.join(' / ');},
  explain:(room,res)=>{const nm=room.players.map(p=>p.name),w=res.winner;if(!res.detail)return null;
    return{head:w<0?'引き分け':res.reason==='time'?`${nm[w]}が時間切れ時点で一致数が上回り勝利`:`${nm[w]}が先に完成`,lines:[`${nm[0]}:${res.detail[0]}`,`${nm[1]}:${res.detail[1]}`]};},
  sfx:(e,o)=>{o=o||{};const mine=o.mode==='local'||e.seat===o.me;const V=ADB.voice;const gv=k=>{try{V&&V.event('gev',{g:'slide',e:k});}catch(x){}};
    if(e.e==='move'){if(mine)ADB.snd.play('slide');}
    else if(e.e==='melt'){if(mine){ADB.snd.play('vanish');gv('ice');}}
    else if(e.e==='bomb'){if(mine){ADB.snd.play('boom');gv('bomb');}}
    else if(e.e==='close'){if(o.mode!=='local'&&!mine)gv('close');}
    else if(e.e==='swap'||e.e==='warp')ADB.snd.play('swap');
    else if(e.e==='lock')ADB.snd.play('fieldlock');
    else if(e.e==='done')ADB.snd.play('goal');}
});
})(window);
