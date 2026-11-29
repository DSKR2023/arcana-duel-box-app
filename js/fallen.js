// ===== FALLEN CORE engine (grid authority; falling physics live in the UI) =====
(function(G){
const ADB=G.ADB;const F=ADB.fallen={};
const COLS=10,ROWS=16,SPAWN_X=4;F.COLS=COLS;F.ROWS=ROWS;F.SPAWN_X=SPAWN_X;
const N=1,E=2,S=4,W=8;F.BIT={N,E,S,W};
const BASE={I:E|W,L:N|E,T:E|S|W,X:15,H:15,O:0};
F.rotm=m=>((m<<1)|(m>>3))&15;
F.rots=k=>{const out=[];let m=BASE[k];for(let i=0;i<4;i++){if(!out.includes(m))out.push(m);m=F.rotm(m);}return out;};
F.defaults=()=>({skills:true});
F.tile=k=>({k,m:BASE[k]});
function genTile(b){const r=ADB.rnd({get rs(){return b.qs;},set rs(v){b.qs=v;}});
  return F.tile(r<0.40?'I':r<0.70?'L':r<0.88?'T':'X');}
function newBoard(seed){
  const b={grid:Array.from({length:ROWS},()=>Array(COLS).fill(null)),qs:seed|0,queue:[],mana:0,mp:0,pend:0,sent:0,cleared:0,alive:true,pieceNo:0,piece:null,chain:0};
  while(b.queue.length<5)b.queue.push(genTile(b));return b;
}
F.init=function(rules,seed,first,chars,mode){
  const s={g:'fallen',rules,rs:(seed^0x5bd1e995)|0,rev:0,over:false,winner:null,chars,mode:mode||'rt',turn:first,
    b:[newBoard(seed),newBoard(seed)],log:[]};
  takePiece(s,0);takePiece(s,1);return s;
};
function takePiece(s,seat){
  const b=s.b[seat];b.piece=b.queue.shift();while(b.queue.length<5)b.queue.push(genTile(b));b.pieceNo++;
  if(b.grid[0][SPAWN_X]||b.grid[1][SPAWN_X]){b.alive=false;b.piece=null;}
}
F.takePiece=takePiece;
function drop(grid,x){ // landing row for column x or -1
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
  // components not starting at a left-wall tile cannot be left-connected; ok
  return clear;
};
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
    const a=Math.max(0,Math.floor(sz/4)-1)+(chain>=2?1:0);atk+=a;
    if(s.rules.skills){b.mp+=sz;while(b.mp>=5){b.mp-=5;b.mana=Math.min(5,b.mana+1);}}
  }
  if(chain){b.cleared+=total;res.chain=Math.max(res.chain,chain);
    // offset pending garbage then send remainder
    let off=Math.min(b.pend,atk);b.pend-=off;atk-=off;
    if(atk>0){s.b[1-seat].pend+=atk;b.sent+=atk;res.events.push({e:'attack',seat,n:atk});}
  }
}
function dropGarbage(s,seat,res){
  const b=s.b[seat];let n=Math.min(b.pend,8);b.pend-=n;if(!n)return;
  const cells=[];
  for(let i=0;i<n;i++){const free=[];for(let x=0;x<COLS;x++)if(!b.grid[0][x])free.push(x);
    if(!free.length)break;const x=free[ADB.rint(s,free.length)];const r=drop(b.grid,x);if(r<0)break;b.grid[r][x]={k:'O',m:0};cells.push([x,r]);}
  res.events.push({e:'garbage',seat,cells});
}
function lossCheck(s){
  for(const b of s.b){if(b.grid[0].some(Boolean)||b.grid[1].some(Boolean))b.alive=false;}
  if(!s.b[0].alive||!s.b[1].alive){s.over=true;s.winner=(!s.b[0].alive&&!s.b[1].alive)?-1:s.b[0].alive?0:1;}
}
// A: lock current piece of seat at column x with mask m
F.lock=function(s0,seat,x,m){
  if(s0.over)return{err:'over'};const b0=s0.b[seat];if(!b0.piece)return{err:'nopiece'};
  if(!F.rots(b0.piece.k).includes(m))return{err:'mask'};
  if(!(x>=0&&x<COLS)||drop(b0.grid,x)<0)return{err:'column'};
  const s=ADB.clone(s0);s.rev++;const b=s.b[seat];const res={s,events:[],chain:0};
  const r=drop(b.grid,x);b.grid[r][x]={k:b.piece.k,m};b.piece=null;
  res.events.push({e:'lock',seat,x,y:r});
  resolve(s,seat,res);
  dropGarbage(s,seat,res);
  lossCheck(s);
  if(!s.over)takePiece(s,seat);
  lossCheck(s);
  return res;
};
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
F.byTime=function(s){const a=s.b[0],b=s.b[1];
  if(a.sent!==b.sent)return a.sent>b.sent?0:1;if(a.cleared!==b.cleared)return a.cleared>b.cleared?0:1;return -1;};
F.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;return t;};
F.interval=elapsedMs=>Math.max(0.25,1.0-0.15*Math.floor(elapsedMs/30000));
// ---- AI: path-building planner (beam search over the known NEXT pieces) ----
const cloneG=g=>g.map(r=>r.slice());
// lightweight drop + chain resolution on a bare grid (no attack bookkeeping beyond an estimate)
function simDrop(grid,x,k,m){
  const r=drop(grid,x);if(r<0)return null;const g=cloneG(grid);g[r][x]={k,m};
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
F.evalGrid=evalGrid;F.simDrop=simDrop;
function planPieces(s,seat){const b=s.b[seat];return[b.piece,...b.queue.slice(0,3)].filter(Boolean);}
F.plan=function(s,seat,d){
  const lv=ADB.lv(d),b=s.b[seat];if(!b.piece)return null;
  const P={depth:[1,1,1,2,2,2,3,3,4,4][lv-1],width:[3,3,3,4,5,5,6,6,8,8][lv-1],worse:[.55,.45,.35,.22,.12,.06,.02,0,0,0][lv-1],mis:[.2,.14,.1,.06,.03,0,0,0,0,0][lv-1]};
  const pieces=planPieces(s,seat);const depth=Math.min(P.depth,pieces.length);
  let layer=[{g:b.grid,gain:0,first:null,ev:0}];
  for(let dd=0;dd<depth;dd++){const pc=pieces[dd],next=[];
    for(const node of layer){
      for(const m of F.rots(pc.k))for(let x=0;x<COLS;x++){
        const r=simDrop(node.g,x,pc.k,m);if(!r||r.dead)continue;
        const gain=node.gain+(r.cleared*9+r.atk*22)*Math.pow(0.9,dd);
        next.push({g:r.g,gain,first:node.first||{x,m},ev:evalGrid(r.g,dd===0?b.pend:0)});}}
    if(!next.length)break;
    next.forEach(n=>n.tot=n.gain+n.ev);next.sort((a,c)=>c.tot-a.tot);layer=next.slice(0,P.width);}
  if(!layer.length||!layer[0].first){
    for(const m of F.rots(b.piece.k))for(let x=0;x<COLS;x++)if(drop(b.grid,x)>=0)return{x,m};return null;}
  if(Math.random()<P.mis)return{x:(Math.random()*COLS)|0,m:F.rots(b.piece.k)[0]};   // plain misplay
  const pick=Math.random()<P.worse?Math.min(layer.length-1,1+(Math.random()*2|0)):0;
  const f=layer[pick].first;return drop(b.grid,f.x)<0?{x:layer[0].first.x,m:layer[0].first.m}:f;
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
