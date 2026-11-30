// ===== FALLEN CORE engine (grid authority; falling physics live in the UI) =====
(function(G){
const ADB=G.ADB;const F=ADB.fallen={};
const COLS=10,ROWS=16,SPAWN_X=4;F.COLS=COLS;F.ROWS=ROWS;F.SPAWN_X=SPAWN_X;
const N=1,E=2,S=4,W=8;F.BIT={N,E,S,W};
const BASE={I:E|W,L:N|E,T:E|S|W,X:15,H:15,O:0,B:0};
F.rotm=m=>((m<<1)|(m>>3))&15;
F.rots=k=>{const out=[];let m=BASE[k];for(let i=0;i<4;i++){if(!out.includes(m))out.push(m);m=F.rotm(m);}return out;};
F.defaults=()=>({skills:true,big:true,win:'score'});
F.tile=k=>({k,m:BASE[k]});
// ---- multi-tile pieces: sh = 'd' (domino 1x2) / 'q' (square 2x2). c = base cells [dx,dy,mask]. Inner links are reciprocal (E<->W, S<->N) and every tile keeps an outward arm.
const DOM=[[E|W,E|W],[E|N,W|S],[E|S,W|N],[E|W|S,E|W],[E|W,E|W|N]];
const SQR=[ // [TL,TR,BL,BR]
  [S|E|W,S|W|E,N|E|W,N|W|E],   // ring, arms to the sides
  [E|W,W|S|E,E|W,N|W|E],       // TL-TR-BR-BL chain
  [E|N,W|S|E,E|S,N|W|E],       // zig-zag chain
  [S|E|N,S|W|N,N|E|S,N|W|S]];  // ring, arms up/down
F.shapes={DOM,SQR};
function mkPiece(sh,t){
  if(sh==='d')return{k:'D',m:0,sh:'d',c:[[0,0,t[0]],[1,0,t[1]]]};
  return{k:'Q',m:0,sh:'q',c:[[0,0,t[0]],[1,0,t[1]],[0,1,t[2]],[1,1,t[3]]]};}
// cells of a piece in orientation o (single: o = mask; big: o = number of clockwise quarter turns)
function cellsOf(pc,o){
  if(!pc.sh)return{w:1,h:1,cells:[{dx:0,dy:0,k:pc.k,m:o}]};
  let cells=pc.c.map(([dx,dy,m])=>({dx,dy,k:'B',m}));let w=pc.sh==='d'?2:2,h=pc.sh==='d'?1:2;
  for(let i=0;i<((o%4)+4)%4;i++){cells=cells.map(c=>({dx:h-1-c.dy,dy:c.dx,k:'B',m:F.rotm(c.m)}));const t=w;w=h;h=t;}
  return{w,h,cells};}
F.cells=cellsOf;
// distinct orientations (for the planner / validation)
F.orients=pc=>{if(!pc.sh)return F.rots(pc.k);const out=[],seen=new Set();
  for(let o=0;o<4;o++){const sig=cellsOf(pc,o).cells.map(c=>c.dx+','+c.dy+','+c.m).sort().join(';');if(!seen.has(sig)){seen.add(sig);out.push(o);}}return out;};
F.rotO=(pc,o,dir)=>{if(!pc.sh){let m=o;for(let i=0;i<(dir<0?3:1);i++)m=F.rotm(m);return m;}return(o+(dir<0?3:1))%4;};
F.baseO=pc=>pc.sh?0:pc.m;
function fits(grid,cells,x,y){for(const c of cells){const gx=x+c.dx,gy=y+c.dy;if(gx<0||gx>=COLS||gy<0||gy>=ROWS||grid[gy][gx])return false;}return true;}
F.fits=fits;
function landY(grid,cells,x){if(!fits(grid,cells,x,0))return -1;let y=0;while(fits(grid,cells,x,y+1))y++;return y;}
F.landY=landY;
function genPiece(b,big){const R=()=>ADB.rnd({get rs(){return b.qs;},set rs(v){b.qs=v;}});
  if(big){const r0=R();
    if(r0>=0.9)return mkPiece('q',SQR[Math.floor(R()*SQR.length)]);
    if(r0>=0.7)return mkPiece('d',DOM[Math.floor(R()*DOM.length)]);}
  const r=R();return F.tile(r<0.40?'I':r<0.70?'L':r<0.88?'T':'X');}
function newBoard(seed,big){
  const b={grid:Array.from({length:ROWS},()=>Array(COLS).fill(null)),qs:seed|0,queue:[],mana:0,mp:0,pend:0,pq:[],pbag:[],sent:0,cleared:0,score:0,alive:true,pieceNo:0,piece:null,chain:0,hold:null,held:false};
  while(b.queue.length<5)b.queue.push(genPiece(b,big));return b;
}
F.init=function(rules,seed,first,chars,mode){
  const big=!!rules.big;
  const s={g:'fallen',rules,rs:(seed^0x5bd1e995)|0,rev:0,over:false,winner:null,chars,mode:mode||'rt',turn:first,
    b:[newBoard(seed,big),newBoard(seed,big)],log:[]};
  takePiece(s,0);takePiece(s,1);return s;
};
function spawnBlocked(grid,pc){const cs=cellsOf(pc,F.baseO(pc));
  for(const c of cs.cells){const x=SPAWN_X+c.dx;if(x>=COLS||grid[0][x]||grid[1][x])return true;}return false;}
function takePiece(s,seat){
  const b=s.b[seat];b.piece=b.queue.shift();while(b.queue.length<5)b.queue.push(genPiece(b,!!s.rules.big));b.pieceNo++;
  if(spawnBlocked(b.grid,b.piece)){b.alive=false;b.piece=null;}
}
F.takePiece=takePiece;
function drop(grid,x){ // landing row for a single tile in column x or -1
  if(grid[0][x])return -1;let r=0;while(r+1<ROWS&&!grid[r+1][x])r++;return r;
}
F.landing=drop;
function gravity(grid){let moved=false;
  for(let x=0;x<COLS;x++){let w=ROWS-1;for(let y=ROWS-1;y>=0;y--){if(grid[y][x]){if(y!==w){grid[w][x]=grid[y][x];grid[y][x]=null;moved=true;}w--;}}}
  return moved;}
// find connected components cleared (left wall -> right wall)
F.findClear=function(grid){
  const seen=Array.from({length:ROWS},()=>Array(COLS).fill(false));const clear=[];
  for(let y=0;y<ROWS;y++){const t=grid[y][0];if(!t||!(t.m&W)||seen[y][0])continue;
    const comp=[];const st=[[0,y]];seen[y][0]=true;let right=false,left=false;
    while(st.length){const[x,yy]=st.pop();const c=grid[yy][x];comp.push([x,yy]);
      if(x===0&&(c.m&W))left=true;if(x===COLS-1&&(c.m&E))right=true;
      const nb=[[x+1,yy,E,W],[x-1,yy,W,E],[x,yy+1,S,N],[x,yy-1,N,S]];
      for(const[nx,ny,a,bb]of nb){if(nx<0||ny<0||nx>=COLS||ny>=ROWS||seen[ny][nx])continue;const d=grid[ny][nx];if(d&&(c.m&a)&&(d.m&bb)){seen[ny][nx]=true;st.push([nx,ny]);}}}
    if(left&&right)clear.push(...comp);
  }
  return clear;
};
// ---- incoming garbage: columns are decided when the attack is sent (fair seeded bag), blocks arrive in two halves ----
function syncPend(t){ // keep pend == pq.length (old states / hand-edited states may differ)
  if(!t.pq)t.pq=[];if(!t.pbag)t.pbag=[];
  if(t.pq.length>t.pend)t.pq.length=Math.max(0,t.pend|0);
  while(t.pq.length<t.pend)t.pq.push([-1,1]);}
function nextCol(s,t){
  if(!t.pbag.length){const a=[];for(let x=0;x<COLS;x++)a.push(x);
    for(let i=a.length-1;i>0;i--){const j=ADB.rint(s,i+1);const tmp=a[i];a[i]=a[j];a[j]=tmp;}t.pbag=a;}
  return t.pbag.pop();}
function addPend(s,target,n){const t=s.b[target];syncPend(t);const half=Math.ceil(n/2);
  for(let i=0;i<n;i++)t.pq.push([nextCol(s,t),i<half?1:2]);
  t.pend=t.pq.length;}
function colHeight(grid,x){let y=0;while(y<ROWS&&!grid[y][x])y++;return ROWS-y;}
function resolve(s,seat,res){
  const b=s.b[seat];let chain=0,total=0,atk=0;
  for(let guard=0;guard<30;guard++){
    const cl=F.findClear(b.grid);if(!cl.length)break;chain++;
    const set=new Set(cl.map(([x,y])=>y*COLS+x));
    // adjacent obstacles
    const obs=new Set();for(const[x,y]of cl)for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=COLS||ny>=ROWS)continue;const t=b.grid[ny][nx];if(t&&t.k==='O')obs.add(ny*COLS+nx);}
    res.events.push({e:'clear',seat,cells:cl,obs:[...obs],chain});
    for(const i of set)b.grid[(i/COLS)|0][i%COLS]=null;for(const i of obs)b.grid[(i/COLS)|0][i%COLS]=null;
    gravity(b.grid);
    const sz=cl.length;total+=sz;
    b.score=(b.score|0)+sz*10+(chain-1)*100;
    const a=Math.max(0,Math.floor(sz/4)-1)+(chain>=2?1:0);atk+=a;
    if(s.rules.skills){b.mp+=sz;while(b.mp>=5){b.mp-=5;b.mana=Math.min(5,b.mana+1);}}
  }
  if(chain){b.cleared+=total;res.chain=Math.max(res.chain,chain);
    // all clear: the board is completely empty after the clear
    if(b.grid.every(r=>r.every(t=>!t))){atk+=5;b.score+=1000;if(s.rules.skills)b.mana=Math.min(5,b.mana+1);res.allclear=true;res.events.push({e:'allclear',seat});}
    // offset pending garbage then send remainder
    syncPend(b);let off=Math.min(b.pend,atk);if(off>0){b.pq.splice(0,off);b.pend=b.pq.length;atk-=off;}
    if(atk>0){addPend(s,1-seat,atk);b.sent+=atk;res.events.push({e:'attack',seat,n:atk});}
  }
}
function dropGarbage(s,seat,res){
  const b=s.b[seat];syncPend(b);if(!b.pend)return;
  for(const e of b.pq)e[1]--;
  const cells=[];let n=0;const keep=[];
  for(const e of b.pq){
    if(e[1]>0||n>=8){keep.push(e);continue;}
    let x=e[0];const full=cx=>cx<0||cx>=COLS||!!b.grid[0][cx]||drop(b.grid,cx)<0;
    if(full(x)){ // chosen column is full: use one of the lowest free columns
      let best=null,hs=99;for(let c=0;c<COLS;c++){if(full(c))continue;const hh=colHeight(b.grid,c);if(hh<hs){hs=hh;best=[c];}else if(hh===hs)best.push(c);}
      if(!best){keep.push(e);continue;}x=best[ADB.rint(s,best.length)];}
    const r=drop(b.grid,x);if(r<0){keep.push(e);continue;}
    b.grid[r][x]={k:'O',m:0};cells.push([x,r]);n++;}
  b.pq=keep;b.pend=keep.length;
  if(cells.length)res.events.push({e:'garbage',seat,cells});
}
function lossCheck(s){
  for(const b of s.b){if(b.grid[0].some(Boolean)||b.grid[1].some(Boolean))b.alive=false;}
  if(!s.b[0].alive||!s.b[1].alive){s.over=true;s.winner=(!s.b[0].alive&&!s.b[1].alive)?-1:s.b[0].alive?0:1;}
}
// A: lock current piece of seat at column x (leftmost column of the piece) with orientation o (mask for single tiles, quarter-turn count for big pieces)
F.lock=function(s0,seat,x,m){
  if(s0.over)return{err:'over'};const b0=s0.b[seat];if(!b0.piece)return{err:'nopiece'};const pc=b0.piece;
  if(pc.sh?!(Number.isInteger(m)&&m>=0&&m<4):!F.rots(pc.k).includes(m))return{err:'mask'};
  const cs=cellsOf(pc,m);
  if(!(Number.isInteger(x)&&x>=0&&x+cs.w<=COLS))return{err:'column'};
  const r=landY(b0.grid,cs.cells,x);if(r<0)return{err:'column'};
  const s=ADB.clone(s0);s.rev++;const b=s.b[seat];const res={s,events:[],chain:0};
  const placed=[];for(const c of cs.cells){b.grid[r+c.dy][x+c.dx]={k:c.k,m:c.m};placed.push([x+c.dx,r+c.dy]);}
  b.piece=null;b.held=false;
  res.events.push({e:'lock',seat,x,y:r,sh:pc.sh||'s',cells:placed});
  resolve(s,seat,res);
  dropGarbage(s,seat,res);
  lossCheck(s);
  if(!s.over)takePiece(s,seat);
  lossCheck(s);
  return res;
};
// HOLD: swap the falling piece with the held piece (none held: the next piece comes). Once per piece.
F.hold=function(s0,seat){
  if(s0.over)return{err:'over'};const b0=s0.b[seat];if(!b0.piece)return{err:'nopiece'};if(b0.held)return{err:'held'};
  const s=ADB.clone(s0);s.rev++;const b=s.b[seat];const res={s,events:[{e:'hold',seat}],chain:0};
  const cur=b.piece;
  if(b.hold){b.piece=b.hold;b.hold=cur;b.pieceNo++;if(spawnBlocked(b.grid,b.piece)){b.alive=false;b.piece=null;}}
  else{b.hold=cur;takePiece(s,seat);}
  b.held=true;lossCheck(s);return res;
};
F.kill=function(s0,seat){const s=ADB.clone(s0);s.rev++;s.b[seat].alive=false;s.b[seat].piece=null;lossCheck(s);return s;};
F.skillCheck=function(s,seat,a){
  const b=s.b[seat];if(s.over)return'over';if(!s.rules.skills||b.mana<5)return'mana';
  const ch=s.chars[seat];if(a.k!==ch)return'char';
  if(ch==='chrono'){const t=b.grid[a.y]&&b.grid[a.y][a.x];if(!t||t.k==='O'||t.k==='H')return'target';return null;}
  if(ch==='nox'){return(s.b[0].queue.length&&s.b[1].queue.length)?null:'q';}
  if(ch==='gear')return b.queue.length?null:'q';
  if(ch==='sion'){const t=b.grid[a.y]&&b.grid[a.y][a.x];if(!t||t.k==='O')return'target';const nx=a.x+a.dx,ny=a.y+a.dy;
    if(Math.abs(a.dx)+Math.abs(a.dy)!==1||nx<0||ny<0||nx>=COLS||ny>=ROWS||b.grid[ny][nx])return'dest';return null;}
  return'bad';
};
F.skill=function(s0,seat,a){
  const err=F.skillCheck(s0,seat,a);if(err)return{err};
  const s=ADB.clone(s0);s.rev++;const b=s.b[seat];const res={s,events:[{e:'skill',seat,k:a.k}],chain:0};b.mana=0;
  if(a.k==='chrono'){const t=b.grid[a.y][a.x];const rr=a.ccw?3:1;let m=t.m;for(let i=0;i<rr;i++)m=F.rotm(m);t.m=m;}
  if(a.k==='nox'){const t=s.b[0].queue[0];s.b[0].queue[0]=s.b[1].queue[0];s.b[1].queue[0]=t;}
  if(a.k==='gear'){b.queue[0]={k:'H',m:15};}
  if(a.k==='sion'){b.grid[a.y+a.dy][a.x+a.dx]=b.grid[a.y][a.x];b.grid[a.y][a.x]=null;gravity(b.grid);}
  resolve(s,seat,res);lossCheck(s);return res;
};
// time-up decision: the chosen criterion first, ties fall through to the next one, then draw
const WIN_ORDER={score:['score','cleared','sent'],cleared:['cleared','sent','score'],sent:['sent','cleared','score']};
F.winOrder=w=>WIN_ORDER[w]||WIN_ORDER.score;
F.byTime=function(s){const a=s.b[0],b=s.b[1];
  for(const k of F.winOrder(s.rules&&s.rules.win)){const x=a[k]|0,y=b[k]|0;if(x!==y)return x>y?0:1;}return -1;};
F.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;return t;};
F.interval=elapsedMs=>Math.max(0.25,1.0-0.15*Math.floor(elapsedMs/30000));
// ---- AI ----
// per level: search depth / beam width / "second best" chance / plain misplay chance / thinking delay before the first move (s) / seconds per move step
F.aiTable=[   // re-tuned: Lv3-9 are about two levels easier than before (Lv1-2 easier still, Lv10 unchanged)
 {depth:1,width:3,worse:.60,mis:.28,d0:2.2,d1:.24},
 {depth:1,width:3,worse:.58,mis:.24,d0:2.0,d1:.22},
 {depth:1,width:3,worse:.55,mis:.20,d0:1.8,d1:.20},
 {depth:1,width:3,worse:.45,mis:.14,d0:1.5,d1:.17},
 {depth:1,width:3,worse:.35,mis:.10,d0:1.25,d1:.15},
 {depth:2,width:4,worse:.22,mis:.06,d0:1.0,d1:.13},
 {depth:2,width:5,worse:.12,mis:.03,d0:.8,d1:.11},
 {depth:2,width:5,worse:.06,mis:0,d0:.65,d1:.095},
 {depth:3,width:6,worse:.02,mis:0,d0:.5,d1:.08},
 {depth:4,width:8,worse:0,mis:0,d0:.25,d1:.05}];
F.aiParams=(lv,raw)=>F.aiTable[Math.max(1,Math.min(10,lv|0))-1];   // raw = the difficulty as passed in (test hook)
const cloneG=g=>g.map(r=>r.slice());
// lightweight drop + chain resolution on a bare grid (no attack bookkeeping beyond an estimate). cs = cellsOf(...) result (legacy form simDrop(grid,x,k,m) still works)
function simDrop(grid,x,cs,m0){
  if(typeof cs==='string')cs={w:1,h:1,cells:[{dx:0,dy:0,k:cs,m:m0}]};
  const r=landY(grid,cs.cells,x);if(r<0)return null;const g=cloneG(grid);for(const c of cs.cells)g[r+c.dy][x+c.dx]={k:c.k,m:c.m};
  let cleared=0,chain=0,atk=0;
  for(let guard=0;guard<20;guard++){const cl=F.findClear(g);if(!cl.length)break;chain++;
    const obs=[];for(const[cx,cy]of cl)for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=COLS||ny>=ROWS)continue;const t=g[ny][nx];if(t&&t.k==='O')obs.push([nx,ny]);}
    for(const[cx,cy]of cl)g[cy][cx]=null;for(const[ox,oy]of obs)g[oy][ox]=null;
    gravity(g);cleared+=cl.length;atk+=Math.max(0,Math.floor(cl.length/4)-1)+(chain>=2?1:0);}
  return{g,cleared,chain,atk,dead:g[0].some(Boolean)||g[1].some(Boolean)};
}
const DIRS=[[N,1,0,E,W],[E,0,1,S,N],[S,-1,0,W,E],[W,0,-1,N,S]];
// reach / frontier of the component hanging from one wall. side 0=left wall (W terminals in col 0), 1=right wall
function wallComp(g,side){
  const seen=new Set(),st=[];
  for(let y=0;y<ROWS;y++){const x=side?COLS-1:0,t=g[y][x];if(t&&(t.m&(side?E:W))){seen.add(y*COLS+x);st.push([x,y]);}}
  let reach=0,live=0,fill=0,dead=0;const ends=[];
  while(st.length){const[x,y]=st.pop();const t=g[y][x];
    reach=Math.max(reach,side?(COLS-x)-((t.m&W)?-0.5:0):(x+1)+((t.m&E)?0.5:0));
    for(const[bit,dy,dx]of[[E,0,1],[W,0,-1],[S,1,0],[N,-1,0]]){
      if(!(t.m&bit))continue;const nx=x+dx,ny=y+dy;
      if(nx<0||nx>=COLS)continue;                    // wall side: connected or the very wall terminal
      if(ny<0||ny>=ROWS)continue;
      const opp={[E]:W,[W]:E,[S]:N,[N]:S}[bit];const d=g[ny][nx];
      if(!d){live++;const lr=drop(g,nx);if(lr===ny)fill++;if(lr>=ny)ends.push({x:nx,y:ny,extra:lr-ny});}
      else if(d.m&opp){const k=ny*COLS+nx;if(!seen.has(k)){seen.add(k);st.push([nx,ny]);}}
      else dead++;}}
  if(!seen.size){const x=side?COLS-1:0,lr=drop(g,x);if(lr>=0)ends.push({x,y:lr,extra:0});}
  return{reach,live,fill,dead,size:seen.size,ends};
}
function evalGrid(g,pend){
  const L=wallComp(g,0),Rr=wallComp(g,1);let sum=0,mx=0,bump=0,obs=0,prev=0;
  for(let x=0;x<COLS;x++){let top=ROWS;for(let y=0;y<ROWS;y++)if(g[y][x]){top=y;break;}const hh=ROWS-top;sum+=hh;mx=Math.max(mx,hh);if(x)bump+=Math.abs(hh-prev);prev=hh;}
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)if(g[y][x]&&g[y][x].k==='O')obs++;
  // effective distance between the two growing paths (open end to open end, plus cells still missing underneath)
  let gap=24;for(const a of L.ends)for(const b of Rr.ends){const d=Math.abs(a.x-b.x)+Math.abs(a.y-b.y)+a.extra*0.8+b.extra*0.8;if(d<gap)gap=d;}
  let v=(24-gap)*9+(L.size+Rr.size)*0.5-L.dead*1.2-Rr.dead*1.2+Math.min(L.fill,2)*3+Math.min(Rr.fill,2)*3;
  if(L.size&&!L.live)v-=30;if(Rr.size&&!Rr.live)v-=30;
  v-=sum*0.5+bump*0.5+Math.max(0,mx-8)*14+obs*1.2+pend*1.5;
  return v;
}
F.evalGrid=evalGrid;F.simDrop=simDrop;F.wallComp=wallComp;
function planPieces(s,seat){const b=s.b[seat];return[b.piece,...b.queue.slice(0,3)].filter(Boolean);}
F.plan=function(s,seat,d){
  const lv=ADB.lv(d),b=s.b[seat];if(!b.piece)return null;
  const P=F.aiParams(lv,d);
  const pieces=planPieces(s,seat);const depth=Math.min(P.depth,pieces.length);
  let layer=[{g:b.grid,gain:0,first:null,ev:0}];
  for(let dd=0;dd<depth;dd++){const pc=pieces[dd],next=[];
    const ors=F.orients(pc).map(o=>({o,cs:cellsOf(pc,o)}));
    for(const node of layer){
      for(const{o,cs}of ors)for(let x=0;x+cs.w<=COLS;x++){
        const r=simDrop(node.g,x,cs);if(!r||r.dead)continue;
        const gain=node.gain+(r.cleared*9+r.atk*22)*Math.pow(0.9,dd);
        next.push({g:r.g,gain,first:node.first||{x,m:o},ev:evalGrid(r.g,dd===0?b.pend:0)});}}
    if(!next.length)break;
    next.forEach(n=>n.tot=n.gain+n.ev);next.sort((a,c)=>c.tot-a.tot);layer=next.slice(0,P.width);}
  const legal=(x,m)=>{const cs=cellsOf(b.piece,m);return x>=0&&x+cs.w<=COLS&&landY(b.grid,cs.cells,x)>=0;};
  if(!layer.length||!layer[0].first){
    for(const m of F.orients(b.piece))for(let x=0;x<COLS;x++)if(legal(x,m))return{x,m};return null;}
  if(Math.random()<P.mis){const m=F.orients(b.piece)[0],cs=cellsOf(b.piece,m);return{x:(Math.random()*(COLS-cs.w+1))|0,m};}   // plain misplay
  const pick=Math.random()<P.worse?Math.min(layer.length-1,1+(Math.random()*2|0)):0;
  const f=layer[pick].first;return legal(f.x,f.m)?f:{x:layer[0].first.x,m:layer[0].first.m};
};
F.planSkill=function(s,seat,d){const lv=ADB.lv(d);
  const b=s.b[seat];if(!s.rules.skills||b.mana<5)return null;const ch=s.chars[seat];
  if(ch==='chrono'||ch==='sion'){
    let best=null,bv=0;const base=evalGrid(b.grid,0);
    for(let y=ROWS-1;y>=2;y--)for(let x=0;x<COLS;x++){const t=b.grid[y][x];if(!t||t.k==='O')continue;
      const opts=ch==='chrono'?[{k:ch,x,y},{k:ch,x,y,ccw:true}]:[[1,0],[-1,0],[0,-1]].map(d=>({k:ch,x,y,dx:d[0],dy:d[1]}));
      for(const a of opts){if(F.skillCheck(s,seat,a))continue;const r=F.skill(s,seat,a);if(r.err)continue;
        const nb=r.s.b[seat];const clr=r.events.filter(e=>e.e==='clear').reduce((q,e)=>q+e.cells.length,0);
        const v=clr*12+(evalGrid(nb.grid,nb.pend)-base);if(v>bv){bv=v;best=a;}}}
    return bv>=(lv>=7?8:16)?best:null;}
  if(ch==='nox'){const o=s.b[1-seat].queue[0],me=b.queue[0];if(!o||!me)return null;if((o.k==='X'||o.k==='I')&&me.k==='L')return{k:ch};return Math.random()<0.004?{k:ch}:null;}
  if(ch==='gear'){const L=wallComp(b.grid,0);return(L.fill>0&&Math.random()<0.5)?{k:ch}:null;}
  return null;};
})(typeof globalThis!=='undefined'?globalThis:window);
