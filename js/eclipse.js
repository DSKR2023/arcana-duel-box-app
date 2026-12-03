// ===== ECLIPSE GRID engine =====
(function(G){
const ADB=G.ADB;const E=ADB.eclipse={};
// cell: o: -1 empty,0,1 owner,2 wall ; k: n normal,a anchor,b bomb,g ghost
E.defaults=()=>({n:8,bomb:true,anchor:true,ghost:true,skills:true});
E.init=function(rules,seed,first,chars){
  const n=rules.n;const s={g:'eclipse',rules,n,rs:seed|0,turn:first,rev:0,over:false,winner:null,chars,
    o:Array(n*n).fill(-1),k:Array(n*n).fill('n'),bt:Array(n*n).fill(0),gh:Array(n*n).fill(-1),
    sp:[{b:rules.bomb?1:0,a:rules.anchor?1:0,g:rules.ghost?1:0},{b:rules.bomb?1:0,a:rules.anchor?1:0,g:rules.ghost?1:0}],
    sk:[rules.skills?1:0,rules.skills?1:0],last:[-1,-1],passes:0};
  const m=Math.floor((n-2)/2),I=(x,y)=>y*n+x;
  s.o[I(m,m)]=0;s.o[I(m+1,m+1)]=0;s.o[I(m+1,m)]=1;s.o[I(m,m+1)]=1;
  if(rules.skills&&chars.includes('gear')){
    const cand=[];for(let y=0;y<n;y++)for(let x=0;x<n;x++){if(x>=m&&x<=m+1&&y>=m&&y<=m+1)continue;cand.push(I(x,y));}
    // avoid initial legal cells
    const safe=cand.filter(i=>{const t=ADB.clone({o:s.o});return true;});
    const legalNow=new Set();for(const sd of[0,1])E.moves(s,sd).forEach(a=>legalNow.add(a.pos));
    const c2=safe.filter(i=>!legalNow.has(i));
    for(let w=0;w<2;w++){const i=c2.splice(ADB.rint(s,c2.length),1)[0];s.o[i]=2;}
  }
  if(E.legalPlain(s,first).length===0)s.turn=1-first;
  return s;
};
const DIRS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
// flips if seat places at (x,y)
E.flipsAt=function(s,seat,x,y){
  const n=s.n,out=[];
  for(const[dx,dy]of DIRS){let cx=x+dx,cy=y+dy;const line=[];
    while(cx>=0&&cy>=0&&cx<n&&cy<n){const i=cy*n+cx;const o=s.o[i];
      if(o===1-seat&&s.k[i]!=='a'){line.push(i);cx+=dx;cy+=dy;continue;}
      if(o===seat&&line.length)out.push(...line);break;}
  }return out;
};
E.legalPlain=function(s,seat){const out=[];const n=s.n;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;if(s.o[i]!==-1)continue;const f=E.flipsAt(s,seat,x,y);if(f.length)out.push({pos:i,f});}return out;};
E.moves=function(s,seat){return E.legalPlain(s,seat);};
E.ghostCells=function(s,seat){const out=[];const n=s.n;
  for(let i=0;i<n*n;i++){if(s.o[i]!==1-seat||s.k[i]==='a')continue;const x=i%n,y=(i/n)|0;
    const t={...s,o:s.o.slice(),k:s.k};t.o[i]=seat;const f=E.flipsAt(t,seat,x,y);if(f.length)out.push({pos:i,f});}return out;};
E.counts=function(s){const c=[0,0];for(let i=0;i<s.n*s.n;i++)if(s.o[i]===0||s.o[i]===1)c[s.o[i]]++;return c;};
E.hasAnyMove=(s,seat)=>E.legalPlain(s,seat).length>0||(s.sk[seat]&&s.chars[seat]==='sion'&&E.slides(s,seat).length>0);
E.slides=function(s,seat){const out=[],n=s.n;
  for(let i=0;i<n*n;i++){if(s.o[i]!==seat||s.k[i]!=='n')continue;const x=i%n,y=(i/n)|0;
    for(const[dx,dy]of DIRS){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=n||ny>=n)continue;const j=ny*n+nx;if(s.o[j]===-1)out.push({from:i,to:j});}}return out;};
E.check=function(s,a){
  if(s.over)return'over';const seat=s.turn;
  if(a.t==='pass'){return E.legalPlain(s,seat).length===0?null:'canmove';}   // skipping is allowed when no stone can be placed
  if(a.t==='move'){
    if(a.sp){if(!s.sp[seat][a.sp])return'sp';}
    if(a.sp==='g'){return E.ghostCells(s,seat).some(m=>m.pos===a.pos)?null:'ghost';}
    return E.legalPlain(s,seat).some(m=>m.pos===a.pos)?null:'illegal';}
  if(a.t==='skill'){
    if(!s.sk[seat])return'used';const k=s.chars[seat];
    if(a.k!==k)return'char';
    if(k==='chrono'){const l=s.last[1-seat];if(l<0||s.o[l]!==1-seat||s.k[l]!=='n')return'notarget';return null;}
    if(k==='nox'){if(s.o[a.pos]!==1-seat||s.k[a.pos]!=='n')return'notarget';return null;}
    if(k==='sion'){return E.slides(s,seat).some(m=>m.from===a.from&&m.to===a.to)?null:'illegal';}
    return'noskill';}
  return'bad';
};
function finish(s,ev){
  const c=E.counts(s);s.over=true;s.winner=c[0]===c[1]?-1:c[0]>c[1]?0:1;ev.push({e:'end'});
}
function advance(s,ev){
  // next turn: opp if has move else same if has move else end
  const seat=s.turn,o=1-seat;
  const full=s.o.every(v=>v!==-1);
  if(full){finish(s,ev);return;}
  if(E.hasAnyMove(s,o)){s.turn=o;s.passes=0;}
  else if(E.hasAnyMove(s,seat)){ev.push({e:'pass',seat:o});s.passes=0;}
  else finish(s,ev);
  if(!s.over)startTurn(s,ev);
}
function startTurn(s,ev){
  // ghost vanish for current seat
  for(let i=0;i<s.n*s.n;i++)if(s.k[i]==='g'&&s.gh[i]===s.turn){s.o[i]=-1;s.k[i]='n';s.gh[i]=-1;ev.push({e:'ghostgone',pos:i});}
  if(!E.hasAnyMove(s,s.turn)&&!s.over){ /* handled by advance */ }
}
E.apply=function(s0,a){
  const err=E.check(s0,a);if(err)return{err};
  const s=ADB.clone(s0);s.rev++;const seat=s.turn,o=1-seat,ev=[];const n=s.n;
  if(a.t==='pass'){ev.push({e:'pass',seat});advance(s,ev);return{s,ev,confirmed:false};}
  if(a.t==='skill'){
    s.sk[seat]=0;ev.push({e:'skill',seat,k:a.k});
    if(a.k==='chrono'){const l=s.last[o];s.o[l]=-1;s.k[l]='n';ev.push({e:'remove',pos:l});}
    else if(a.k==='nox'){s.o[a.pos]=seat;ev.push({e:'flip',pos:a.pos});}
    else if(a.k==='sion'){s.o[a.to]=seat;s.o[a.from]=-1;ev.push({e:'move',from:a.from,to:a.to});
      // bomb timer bookkeeping
      s.last[seat]=a.to;
      // sion consumes the turn
      bombTick(s,seat,ev);end(s,ev);return{s,ev,confirmed:true};}
    if(!E.hasAnyMove(s,seat)){advance(s,ev);} // chrono/nox may leave no move
    return{s,ev,confirmed:false};
  }
  // move
  const x=a.pos%n,y=(a.pos/n)|0;
  if(a.sp==='g'){s.o[a.pos]=seat;}
  const fl=E.flipsAt(s,seat,x,y);
  s.o[a.pos]=seat;s.k[a.pos]=a.sp==='b'?'b':a.sp==='a'?'a':a.sp==='g'?'g':'n';
  if(a.sp==='b')s.bt[a.pos]=3;if(a.sp==='g')s.gh[a.pos]=seat;
  if(a.sp)s.sp[seat][a.sp]=0;
  for(const i of fl){s.o[i]=seat;if(s.k[i]==='b'){s.k[i]='n';s.bt[i]=0;}}
  ev.push({e:'place',pos:a.pos,seat,sp:a.sp||null,flips:fl});
  s.last[seat]=a.pos;
  bombTick(s,seat,ev);
  end(s,ev);return{s,ev,confirmed:true};
};
function bombTick(s,seat,ev){
  const n=s.n;
  for(let i=0;i<n*n;i++){if(s.k[i]!=='b'||s.o[i]!==seat)continue;
    if(--s.bt[i]>0)continue;
    const x=i%n,y=(i/n)|0;const hit=[],unlock=[];
    for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=n||ny>=n)continue;const j=ny*n+nx;
      if(s.o[j]!==1-seat)continue;
      if(s.k[j]==='a'){s.k[j]='n';unlock.push(j);}      // the blast breaks an anchor's lock: it becomes an ordinary stone (it is not flipped by this blast)
      else{s.o[j]=seat;hit.push(j);}}
    s.k[i]='n';ev.push({e:'boom',pos:i,hit,unlock});}
}
function end(s,ev){advance(s,ev);}
E.byTime=s=>{const c=E.counts(s);return c[0]===c[1]?-1:c[0]>c[1]?0:1;};
E.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;return t;};
const W=(n,x,y)=>{const e=(v)=>Math.min(v,n-1-v);const d=Math.min(e(x),e(y)),d2=Math.max(e(x),e(y));
  if(d===0&&d2===0)return 40;if(d===0&&d2===1)return-12;if(d===1&&d2===1)return-18;if(d===0)return 6;return d===1?-3:1;};
E.eval=function(s,me){
  const n=s.n;let v=0;const c=E.counts(s);const filled=c[0]+c[1];
  for(let i=0;i<n*n;i++){if(s.o[i]!==0&&s.o[i]!==1)continue;const w=W(n,i%n,(i/n)|0)*(s.k[i]==='a'?1.5:1);v+=(s.o[i]===me?1:-1)*w;}
  const mm=E.legalPlain(s,me).length-E.legalPlain(s,1-me).length;v+=mm*3;
  v+=(c[me]-c[1-me])*(filled>n*n*0.7?3:0.3);return v;
};
E.allActions=function(s,withExtra){
  const seat=s.turn;const out=E.legalPlain(s,seat).map(m=>({t:'move',pos:m.pos}));
  if(withExtra){
    for(const sp of['b','a'])if(s.sp[seat][sp])E.legalPlain(s,seat).forEach(m=>out.push({t:'move',pos:m.pos,sp}));
    if(s.sp[seat].g)E.ghostCells(s,seat).forEach(m=>out.push({t:'move',pos:m.pos,sp:'g'}));
  }
  if(!out.length)out.push({t:'pass'});
  return out;};
// ---- strong CPU (levels 7-10): fast board search, plain moves + anchors ----
// The ordinary search copies the whole state for every move (slow, so it only looked ~4-5 moves ahead). This one plays on a flat
// array with make / unmake, looks much deeper, evaluates corners, mobility, frontier and edge stability, and at the end of the game
// (few empty cells) it reads the game out to the last move and plays the exact best move. Bombs / ghosts are not part of this
// search (a live bomb or ghost on the board sends us back to the ordinary search).
const FD=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
function mkBoard(s){const n=s.n,N=n*n,o=new Int8Array(N),a=new Uint8Array(N);for(let i=0;i<N;i++){o[i]=s.o[i];a[i]=s.k[i]==='a'?1:0;}
  const ord=[];for(let i=0;i<N;i++)ord.push(i);ord.sort((p,q)=>W(n,q%n,(q/n)|0)-W(n,p%n,(p/n)|0));
  return{n,N,o,a,ord};}
function hasFlip(B,seat,pos){const n=B.n,o=B.o,a=B.a,x=pos%n,y=(pos/n)|0;
  for(let d=0;d<8;d++){let cx=x+FD[d][0],cy=y+FD[d][1],k=0;
    while(cx>=0&&cy>=0&&cx<n&&cy<n){const i=cy*n+cx,v=o[i];if(v===1-seat&&!a[i]){k++;cx+=FD[d][0];cy+=FD[d][1];continue;}
      if(v===seat&&k>0)return true;break;}}
  return false;}
function genMoves(B,seat){const out=[];const o=B.o,ord=B.ord;for(let q=0;q<ord.length;q++){const i=ord[q];if(o[i]===-1&&hasFlip(B,seat,i))out.push(i);}return out;}
function countMoves(B,seat){let c=0;const o=B.o;for(let i=0;i<B.N;i++)if(o[i]===-1&&hasFlip(B,seat,i))c++;return c;}
const FS=new Int16Array(1<<15);let FSP=0;
function play(B,seat,pos){const n=B.n,o=B.o,a=B.a,x=pos%n,y=(pos/n)|0,base=FSP;
  for(let d=0;d<8;d++){let cx=x+FD[d][0],cy=y+FD[d][1],k=0,closed=false;const st=FSP;
    while(cx>=0&&cy>=0&&cx<n&&cy<n){const i=cy*n+cx,v=o[i];
      if(v===1-seat&&!a[i]){FS[FSP++]=i;k++;cx+=FD[d][0];cy+=FD[d][1];continue;}
      if(v===seat&&k>0)closed=true;break;}
    if(!closed)FSP=st;}
  for(let k=base;k<FSP;k++)o[FS[k]]=seat;o[pos]=seat;return base;}
function undo(B,seat,pos,base){for(let k=base;k<FSP;k++)B.o[FS[k]]=1-seat;B.o[pos]=-1;FSP=base;}
function discs(B){let a=0,b=0;const o=B.o;for(let i=0;i<B.N;i++){if(o[i]===0)a++;else if(o[i]===1)b++;}return[a,b];}
// value for `me` (bigger = better)
function evalFast(B,me){
  const n=B.n,N=B.N,o=B.o,a=B.a;let pos=0,fr=0,empt=0,dm=0,dop=0;
  for(let i=0;i<N;i++){const v=o[i];if(v===-1){empt++;continue;}if(v!==0&&v!==1)continue;
    const x=i%n,y=(i/n)|0,sg=v===me?1:-1;if(sg>0)dm++;else dop++;
    const ex=x<n-1-x?x:n-1-x,ey=y<n-1-y?y:n-1-y;let w;
    if(ex===0&&ey===0)w=100;
    else{const cv=o[(y<n/2?0:n-1)*n+(x<n/2?0:n-1)];
      if(ex+ey===1)w=cv===-1?-28:(cv===v?10:-5);
      else if(ex===1&&ey===1)w=cv===-1?-50:(cv===v?6:-4);
      else if(ex===0||ey===0)w=8;else if(ex===1||ey===1)w=-4;else w=1;}
    if(a[i])w=w*1.4+8;pos+=sg*w;
    for(let d=0;d<8;d++){const nx=x+FD[d][0],ny=y+FD[d][1];if(nx>=0&&ny>=0&&nx<n&&ny<n&&o[ny*n+nx]===-1){fr+=sg;break;}}}
  // edge stability: discs in an unbroken run along an edge starting at an owned corner
  let stab=0;const C=[[0,1,0,n],[n-1,-1,0,n],[N-n,1,0,n],[N-1,-1,0,n],[0,n,0,n],[N-n,-n,0,n],[n-1,n,0,n],[N-1,-n,0,n]];
  for(const[st,step]of C){const v=o[st];if(v!==0&&v!==1)continue;const own=v;let i=st,k=0;while(k<n&&o[i]===own){k++;i+=step;}stab+=(own===me?1:-1)*k;}
  const t=empt/(N-4);const m1=countMoves(B,me),m2=countMoves(B,1-me);
  const mob=m1+m2===0?0:100*(m1-m2)/(m1+m2+2);
  return pos*(0.55+0.45*t)+stab*7+mob*(0.5+0.9*t)-fr*(1.5+2.5*t)+(dm-dop)*(0.1+3*(1-t)*(1-t));}
let NODES=0,DL=0;
function nega(B,seat,depth,alpha,beta,passed){
  if((++NODES&2047)===0&&Date.now()>DL)throw ADB.TIMEUP;
  if(depth<=0)return evalFast(B,seat);
  const mv=genMoves(B,seat);
  if(!mv.length){if(passed){const[a,b]=discs(B);const d=seat===0?a-b:b-a;return d>0?9000+d:d<0?-9000+d:0;}return-nega(B,1-seat,depth-1,-beta,-alpha,true);}
  let best=-1e9;
  for(const pos of mv){const bs=play(B,seat,pos);const v=-nega(B,1-seat,depth-1,-beta,-alpha,false);undo(B,seat,pos,bs);
    if(v>best)best=v;if(v>alpha)alpha=v;if(alpha>=beta)break;}
  return best;}
// exact result (disc difference) to the end of the game
function solve(B,seat,alpha,beta,passed){
  if((++NODES&2047)===0&&Date.now()>DL)throw ADB.TIMEUP;
  const mv=genMoves(B,seat);
  if(!mv.length){if(passed){const[a,b]=discs(B);return seat===0?a-b:b-a;}return-solve(B,1-seat,-beta,-alpha,true);}
  let best=-1e9;
  for(const pos of mv){const bs=play(B,seat,pos);const v=-solve(B,1-seat,-beta,-alpha,false);undo(B,seat,pos,bs);
    if(v>best)best=v;if(v>alpha)alpha=v;if(alpha>=beta)break;}
  return best;}
function strongAI(s,lv){
  const me=s.turn,n=s.n,N=n*n;
  for(let i=0;i<N;i++)if(s.k[i]==='b'||s.k[i]==='g')return null;
  const B=mkBoard(s);const root=genMoves(B,me);if(!root.length)return null;
  let empt=0;for(let i=0;i<N;i++)if(B.o[i]===-1)empt++;
  const lim=(lv>=10?2600:lv>=9?1600:lv>=8?1000:650)*ADB.AI_SCALE   /* measured (24 games each): cutting Lv.10 to 1500 ms made it LOSE to Lv.9 (9-15); 2600 ms keeps Lv10 > Lv9 (14-9). The CPU caption says "考えています…" meanwhile. */,maxD=lv>=10?14:lv>=9?11:lv>=8?9:7,endAt=lv>=10?14:lv>=9?12:lv>=8?10:8;
  const t0=Date.now();let best=root[0],scores=new Map(root.map(p=>[p,0]));let order=root.slice();
  // 1. iterative deepening (about 45% of the time when an exact finish is still to come)
  DL=t0+lim*(empt<=endAt+2?0.45:1);NODES=0;FSP=0;
  try{for(let d=1;d<=maxD;d++){let bv=-1e9,bm=null;const sc=new Map();
      for(const pos of order){const bs=play(B,me,pos);const v=-nega(B,1-me,d-1,-1e9,-bv,false);undo(B,me,pos,bs);sc.set(pos,v);if(v>bv){bv=v;bm=pos;}}
      best=bm;scores=sc;order=[...sc.keys()].sort((p,q)=>sc.get(q)-sc.get(p));}}
  catch(e){FSP=0;if(e!==ADB.TIMEUP)throw e;}
  // 2. exact reading of the endgame
  if(empt<=endAt){DL=t0+lim;
    try{let bv=-1e9,bm=null;for(const pos of order){const bs=play(B,me,pos);const v=-solve(B,1-me,-1e9,-bv,false);undo(B,me,pos,bs);if(v>bv){bv=v;bm=pos;}}if(bm!=null)best=bm;}
    catch(e){FSP=0;if(e!==ADB.TIMEUP)throw e;}}
  FSP=0;
  // 3. an anchor (a stone that cannot be flipped) in a corner is worth its cost; judged by the same search
  let act={t:'move',pos:best};
  if(lv>=8&&s.sp[me].a){
    DL=Infinity;NODES=-1e9;let bestV=scores.get(best)||0;
    try{for(const m of root){const x=m%n,y=(m/n)|0;if(W(n,x,y)<40)continue;const r=E.apply(s,{t:'move',pos:m,sp:'a'});if(r.err)continue;
      const B2=mkBoard(r.s);const v=-nega(B2,1-me,4,-1e9,1e9,false)+25;if(v>bestV+10){bestV=v;act={t:'move',pos:m,sp:'a'};}}}catch(e){if(e!==ADB.TIMEUP)throw e;}
  }
  return act;}
const aiCore=function(s,d){
  const lv=ADB.lv(d),me=s.turn;const plain=E.allActions(s,false);
  const pRand=[.85,.65,.45,.25,.08,0,0,0,0,0][lv-1],noise=[10,7,5,3,1,0,0,0,0,0][lv-1];
  if(Math.random()<pRand)return plain[Math.floor(Math.random()*plain.length)];
  const depth=[1,1,1,1,1,2,3,4,5,7][lv-1],lim=lv>=10?1600:lv>=9?1100:700;
  let deadline=Infinity;
  const sc=(st,dd,al,be)=>{
    if(st.over)return st.winner===me?1e4:st.winner===-1?0:-1e4;
    if(dd<=0)return E.eval(st,me);
    if(Date.now()>deadline)throw ADB.TIMEUP;
    const mx=st.turn===me;let best=mx?-1e9:1e9;
    for(const a of E.allActions(st,false)){const r=E.apply(st,a);if(r.err)continue;const v=sc(r.s,(r.s.turn===st.turn&&a.t!=='pass')?dd:dd-1,al,be);   // a pass always costs depth (Sion with an unused slide + a side with no stone to place: the pass left the position unchanged = endless recursion / stack overflow)
      if(mx){best=Math.max(best,v);al=Math.max(al,v);}else{best=Math.min(best,v);be=Math.min(be,v);}if(be<=al)break;}
    return best;};
  const cand=E.allActions(s,lv>=4);let bv=-1e9;
  const best=ADB.deepen(cand,depth,lim,(a,dd,dl,alpha)=>{deadline=dl;const r=E.apply(s,a);if(r.err)return -1e9;
    let v=sc(r.s,(r.s.turn===me&&a.t!=='pass')?dd:dd-1,noise?-1e9:alpha,1e9);
    if(a.sp)v-=6;if(a.sp==='a'){const x=a.pos%s.n,y=(a.pos/s.n)|0;if(W(s.n,x,y)>=40)v+=30;}
    v+=Math.random()*(noise+0.5);bv=Math.max(bv,v);return v;});
  if(lv>=4&&s.sk[me]){
    const k=s.chars[me];let sa=null;
    if(k==='chrono'&&E.check(s,{t:'skill',k})===null&&Math.random()<0.25)sa={t:'skill',k};
    if(k==='nox'){let bp=-1,bw=-99;for(let i=0;i<s.n*s.n;i++){if(E.check(s,{t:'skill',k,pos:i})===null){const w=W(s.n,i%s.n,(i/s.n)|0);if(w>bw){bw=w;bp=i;}}}if(bp>=0&&bw>=6)sa={t:'skill',k,pos:bp};}
    if(sa&&best&&bv<1e4)return sa;
  }
  return best||{t:'pass'};
};
// Sion can still "move" with the slide skill even when no stone can be placed, so a plain pass is illegal then.
// If the core search ended up with a pass that the rules refuse, play the best slide instead.
E.ai=function(s,d){
  const lv=ADB.lv(d);let a=null;
  if(lv>=7){a=strongAI(s,lv);
    if(a&&lv>=4&&s.sk[s.turn]){const me=s.turn,k=s.chars[me];let sa=null;                 // the same skill rules as the ordinary search
      if(k==='chrono'&&E.check(s,{t:'skill',k})===null&&Math.random()<0.25)sa={t:'skill',k};
      if(k==='nox'){let bp=-1,bw=-99;for(let i=0;i<s.n*s.n;i++){if(E.check(s,{t:'skill',k,pos:i})===null){const w=W(s.n,i%s.n,(i/s.n)|0);if(w>bw){bw=w;bp=i;}}}if(bp>=0&&bw>=6)sa={t:'skill',k,pos:bp};}
      if(sa)return sa;}}
  if(!a)a=aiCore(s,d);
  if(a&&a.t==='pass'&&E.check(s,a)){
    const me=s.turn;let bm=null,bv=-1e9;
    for(const m of E.slides(s,me)){const act={t:'skill',k:s.chars[me],from:m.from,to:m.to};
      if(E.check(s,act))continue;const r=E.apply(s,act);if(r.err)continue;const v=E.eval(r.s,me)+Math.random();if(v>bv){bv=v;bm=act;}}
    if(bm)return bm;
  }
  return a;
};
})(typeof globalThis!=='undefined'?globalThis:window);
