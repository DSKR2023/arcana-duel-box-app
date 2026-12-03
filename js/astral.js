// ===== ASTRAL CROSS engine =====
(function(G){
const ADB=G.ADB;const A=ADB.astral={};
A.defaults=()=>({n:4,L:3,life:true,skills:true,anchor:true,push:true,phantom:true,trap:true});
A.init=function(rules,seed,first,chars){
  const n=rules.n;rules.L=Math.min(rules.L,n);
  const sp=()=>({anchor:rules.anchor?1:0,push:rules.push?1:0,phantom:rules.phantom?1:0,trap:rules.trap?1:0});
  const s={g:'astral',rules,n,L:rules.L,rs:seed|0,turn:first,rev:0,over:false,winner:null,chars,
    c:Array(n*n).fill(null),traps:[],seals:[],moveNo:0,own:[0,0],bo:0,sp:[sp(),sp()],sk:[rules.skills?1:0,rules.skills?1:0],passes:0};
  startTurn(s,[]);return s;
};
// fast copy of a state (same result as the JSON copy, several times quicker: the CPU search copies a state for every move it tries)
function cloneS(s){const t=Object.assign({},s);t.c=s.c.map(c=>c?{...c}:null);t.traps=s.traps.map(x=>({...x}));t.seals=s.seals.map(x=>({...x}));
  t.own=s.own.slice();t.sp=[{...s.sp[0]},{...s.sp[1]}];t.sk=s.sk.slice();return t;}
const DIR4=[[1,0],[0,1],[-1,0],[0,-1]];
const DIR8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const sealed=(s,pos,idx)=>s.seals.some(z=>z.pos===pos&&z.from<=idx&&idx<=z.to);
A.sealedNow=(s,pos)=>sealed(s,pos,s.moveNo+1);
const trapOf=(s,pos,o)=>s.traps.findIndex(t=>t.pos===pos&&t.o===o);
function lines(s,p){
  const n=s.n,L=s.L;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    if(!s.c[y*n+x]||s.c[y*n+x].o!==p)continue;
    for(const[dx,dy]of[[1,0],[0,1],[1,1],[1,-1]]){let k=1;
      while(k<L){const nx=x+dx*k,ny=y+dy*k;if(nx<0||ny<0||nx>=n||ny>=n)break;const c=s.c[ny*n+nx];if(!c||c.o!==p)break;k++;}
      if(k>=L)return true;}
  }return false;
}
A.hasLine=lines;
function winCheck(s,ev){
  const a=lines(s,0),b=lines(s,1);
  if(a||b){s.over=true;s.winner=a&&b?-1:a?0:1;ev.push({e:'win',w:s.winner});return true;}return false;
}
function startTurn(s,ev){
  s.own[s.turn]++;
  if(s.rules.life)for(let i=0;i<s.c.length;i++){const c=s.c[i];if(c&&c.o===s.turn&&c.k==='n'&&c.exp>0&&c.exp<=s.own[s.turn]){s.c[i]=null;ev.push({e:'vanish',pos:i});}}
}
function hasAction(s,seat){
  const m=s.moveNo+1;
  for(let i=0;i<s.c.length;i++){
    if(!s.c[i]&&!sealed(s,i,m)&&trapOf(s,i,seat)<0)return true;
    if(s.c[i]&&s.c[i].o===1-seat&&s.c[i].k==='n'&&s.sp[seat].phantom)return true;
  }
  if(s.sk[seat]&&s.chars[seat]==='sion')return A.slides(s,seat).length>0;
  return false;
}
function timers(s){return s.seals.length>0||s.c.some(c=>c&&(c.k==='f'||(c.exp>0)));}
function confirm(s,ev){
  s.moveNo++;
  for(let i=0;i<s.c.length;i++){const c=s.c[i];if(c&&c.k==='f'&&c.pm<=s.moveNo){s.c[i]=null;ev.push({e:'vanish',pos:i});}}
  s.seals=s.seals.filter(z=>z.to>s.moveNo);
}
function nextTurn(s,ev){
  for(let guard=0;guard<12;guard++){
    s.turn=1-s.turn;startTurn(s,ev);
    if(hasAction(s,s.turn)){s.passes=0;return;}
    // pass
    ev.push({e:'pass',seat:s.turn});s.passes++;confirm(s,ev);
    if(s.passes>=2&&!timers(s)){s.over=true;s.winner=-1;ev.push({e:'draw'});return;}
  }
  s.over=true;s.winner=-1;
}
A.slides=function(s,seat){
  const out=[],n=s.n,m=s.moveNo+1;
  for(let i=0;i<n*n;i++){const c=s.c[i];if(!c||c.o!==seat||c.k==='a')continue;const x=i%n,y=(i/n)|0;
    for(const[dx,dy]of DIR8){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=n||ny>=n)continue;const j=ny*n+nx;
      if(!s.c[j]&&!sealed(s,j,m)&&trapOf(s,j,seat)<0)out.push({from:i,to:j});}}
  return out;
};
A.check=function(s,a){
  if(s.over)return'over';const seat=s.turn,o=1-seat,n=s.n,m=s.moveNo+1;
  if(a.t==='place'){
    const p=a.pos;if(!(p>=0&&p<n*n))return'range';
    const sp=a.sp||null;if(sp&&!s.sp[seat][sp])return'sp';
    if(sp==='phantom'){const c=s.c[p];return c&&c.o===o&&c.k==='n'?null:'target';}
    if(s.c[p])return'occupied';if(sealed(s,p,m))return'sealed';if(trapOf(s,p,seat)>=0)return'owntrap';
    if(sp==='push'){const d=a.dir;if(!d||!DIR4.some(q=>q[0]===d[0]&&q[1]===d[1]))return'dir';
      const x=p%n+d[0],y=((p/n)|0)+d[1];if(x<0||y<0||x>=n||y>=n)return'pushrange';
      const t=s.c[y*n+x];if(!t||t.k==='a')return'pushtarget';
      const x2=x+d[0],y2=y+d[1];if(x2<0||y2<0||x2>=n||y2>=n)return'pushdest';
      if(s.c[y2*n+x2]||sealed(s,y2*n+x2,m))return'pushdest';}
    return null;}
  if(a.t==='skill'){
    if(!s.sk[seat])return'used';if(a.k!==s.chars[seat])return'char';
    if(a.k==='chrono')return s.c.some(c=>c&&c.o===o&&c.k==='n')?null:'notarget';
    if(a.k==='nox'){const x=s.c[a.a],y=s.c[a.b];return x&&x.o===seat&&x.k!=='a'&&y&&y.o===o&&y.k==='n'?null:'target';}
    if(a.k==='gear'){const[p,q]=a.cells||[];if(p==null||q==null||p===q)return'cells';
      for(const z of[p,q]){if(!(z>=0&&z<n*n)||s.c[z]||sealed(s,z,m))return'cells';}return null;}
    return'noskill';}
  if(a.t==='slide'){if(!s.sk[seat]||s.chars[seat]!=='sion')return'noskill';return A.slides(s,seat).some(q=>q.from===a.from&&q.to===a.to)?null:'illegal';}
  if(a.t==='pass')return hasAction(s,seat)?'canact':null;
  return'bad';
};
A.apply=function(s0,a){
  const err=A.check(s0,a);if(err)return{err};
  const s=cloneS(s0);s.rev++;const seat=s.turn,o=1-seat,n=s.n,ev=[];const m=s.moveNo+1;
  if(a.t==='pass'){ev.push({e:'pass',seat});confirm(s,ev);nextTurn(s,ev);return{s,ev,confirmed:false};}
  if(a.t==='skill'){
    s.sk[seat]=0;ev.push({e:'skill',seat,k:a.k});
    if(a.k==='chrono'){
      if(s.rules.life)for(const c of s.c){if(c&&c.o===seat&&c.k==='n'){if(c.exp>0)c.exp+=2;else c.bonus=(c.bonus||0)+2;}}
      let best=-1;for(let i=0;i<s.c.length;i++){const c=s.c[i];if(c&&c.o===o&&c.k==='n'&&(best<0||c.bo<s.c[best].bo))best=i;}
      if(best>=0){s.c[best]=null;ev.push({e:'vanish',pos:best});}
    }else if(a.k==='nox'){const t=s.c[a.a];s.c[a.a]=s.c[a.b];s.c[a.b]=t;ev.push({e:'swap',a:a.a,b:a.b});}
    else if(a.k==='gear'){for(const p of a.cells)s.seals.push({pos:p,from:m+1,to:m+3,src:'field'});ev.push({e:'lock',cells:a.cells});}
    winCheck(s,ev);
    if(!s.over&&!hasAction(s,seat)){confirm(s,ev);nextTurn(s,ev);}
    return{s,ev,confirmed:false};
  }
  let confirmed=true;
  if(a.t==='slide'){
    const tr=trapOf(s,a.to,o);
    if(tr>=0){s.traps.splice(tr,1);s.seals.push({pos:a.to,from:m+1,to:m+2,src:'trap'});ev.push({e:'trap',pos:a.to,seat:o});confirmed=false;confirm(s,ev);nextTurn(s,ev);return{s,ev,confirmed};}
    s.c[a.to]=s.c[a.from];s.c[a.from]=null;ev.push({e:'slide',from:a.from,to:a.to});
    if(s.sk[seat]!==undefined&&a.k!=='x'){s.sk[seat]=0;ev.push({e:'skill',seat,k:'sion'});}
    if(winCheck(s,ev))return{s,ev,confirmed};
    confirm(s,ev);nextTurn(s,ev);return{s,ev,confirmed};
  }
  const p=a.pos,sp=a.sp||null;
  if(sp)s.sp[seat][sp]--;
  if(sp==='phantom'){}
  else{
    const tr=trapOf(s,p,o);
    if(tr>=0){s.traps.splice(tr,1);s.seals.push({pos:p,from:m+1,to:m+2,src:'trap'});ev.push({e:'trap',pos:p,seat:o});confirmed=false;confirm(s,ev);nextTurn(s,ev);return{s,ev,confirmed};}
  }
  if(sp==='trap'){s.traps.push({o:seat,pos:p});ev.push({e:'settrap',seat});}
  else if(sp==='phantom'){s.c[p]={o:seat,k:'f',bo:++s.bo,exp:0,bonus:0,pm:m+2};ev.push({e:'phantom',pos:p});}
  else if(sp==='anchor'){s.c[p]={o:seat,k:'a',bo:++s.bo,exp:0,bonus:0};ev.push({e:'place',pos:p,seat,sp});}
  else{
    s.c[p]={o:seat,k:'n',bo:++s.bo,exp:0,bonus:0};ev.push({e:'place',pos:p,seat,sp});
    if(sp==='push'){const d=a.dir;const x=p%n+d[0],y=((p/n)|0)+d[1];const from=y*n+x,to=(y+d[1])*n+x+d[0];
      s.c[to]=s.c[from];s.c[from]=null;ev.push({e:'push',from,to});}
  }
  if(winCheck(s,ev))return{s,ev,confirmed};
  if(s.rules.life&&(sp==null||sp==='push')){
    const live=[];for(let i=0;i<s.c.length;i++){const c=s.c[i];if(c&&c.o===seat&&c.k==='n'&&!(c.exp>0))live.push(i);}
    if(live.length>s.n){live.sort((x,y)=>s.c[x].bo-s.c[y].bo);const c=s.c[live[0]];c.exp=s.own[seat]+1+(c.bonus||0);ev.push({e:'schedule',pos:live[0]});}
  }
  confirm(s,ev);nextTurn(s,ev);
  return{s,ev,confirmed};
};
A.view=function(s,seat){const t=ADB.clone(s);t.traps=t.traps.filter(x=>x.o===seat);return t;};
// 5-minute cap: the side that is closer to a winning line is ahead (more own symbols on the board, then the best open line); level -> draw
A.byTime=s=>{const sc=sd=>{let n=0;for(const c of s.c)if(c&&c.o===sd&&c.k==='n')n++;return n*10+potential(s,sd);};const a=sc(0),b=sc(1);return a===b?-1:a>b?0:1;};
A.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;return t;};
// ---- AI ----
function potential(s,me){
  const n=s.n,L=s.L;let v=0;
  const wins=[[1,0],[0,1],[1,1],[1,-1]];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(const[dx,dy]of wins){
    const ex=x+dx*(L-1),ey=y+dy*(L-1);if(ex<0||ey<0||ex>=n||ey>=n)continue;
    let a=0,b=0;for(let k=0;k<L;k++){const c=s.c[(y+dy*k)*n+x+dx*k];if(!c)continue;const w=(c.exp>0||c.k==='f')?0.5:1;if(c.o===me)a+=w;else b+=w;}
    if(a>0&&b===0)v+=Math.pow(6,a);if(b>0&&a===0)v-=Math.pow(6,b)*1.1;}
  return v;
}
// number of empty cells where p would complete a line right now (used to see double threats)
function winCells(st,p){const n=st.n,L=st.L,m=st.moveNo+1;let cnt=0;
  for(let i=0;i<n*n;i++){if(st.c[i]||sealed(st,i,m))continue;const x=i%n,y=(i/n)|0;let win=false;
    for(const[dx,dy]of[[1,0],[0,1],[1,1],[1,-1]]){let k=1;
      for(let q=1;q<L;q++){const nx=x+dx*q,ny=y+dy*q;if(nx<0||ny<0||nx>=n||ny>=n)break;const c=st.c[ny*n+nx];if(!c||c.o!==p)break;k++;}
      for(let q=1;q<L;q++){const nx=x-dx*q,ny=y-dy*q;if(nx<0||ny<0||nx>=n||ny>=n)break;const c=st.c[ny*n+nx];if(!c||c.o!==p)break;k++;}
      if(k>=L){win=true;break;}}
    if(win)cnt++;}
  return cnt;}
// static evaluation that knows whose move it is: a position where the side to move wins at once, or where the other side
// holds two separate winning cells (a double threat), is decided
function winCellList(st,p){const n=st.n,L=st.L,m=st.moveNo+1,out=[];
  for(let i=0;i<n*n;i++){if(st.c[i]||sealed(st,i,m))continue;const x=i%n,y=(i/n)|0;let win=false;
    for(const[dx,dy]of[[1,0],[0,1],[1,1],[1,-1]]){let k=1;
      for(let q=1;q<L;q++){const nx=x+dx*q,ny=y+dy*q;if(nx<0||ny<0||nx>=n||ny>=n)break;const c=st.c[ny*n+nx];if(!c||c.o!==p)break;k++;}
      for(let q=1;q<L;q++){const nx=x-dx*q,ny=y-dy*q;if(nx<0||ny<0||nx>=n||ny>=n)break;const c=st.c[ny*n+nx];if(!c||c.o!==p)break;k++;}
      if(k>=L){win=true;break;}}
    if(win)out.push(i);}
  return out;}
// the skill moves of the side to move, as search candidates (chrono / nox / gear; sion's slide is already in the move list)
function skillActions(s){const seat=s.turn,k=s.chars[seat],out=[];if(!s.sk[seat]||k==='sion')return out;
  if(k==='chrono')out.push({t:'skill',k});
  else if(k==='nox'){const own=[],opp=[];s.c.forEach((c,i)=>{if(c&&c.o===seat&&c.k!=='a')own.push(i);if(c&&c.o===1-seat&&c.k==='n')opp.push(i);});for(const a of own)for(const b of opp)out.push({t:'skill',k,a,b});}
  else if(k==='gear'){const m=s.moveNo+1;const empt=[];for(let i=0;i<s.c.length;i++)if(!s.c[i]&&!sealed(s,i,m))empt.push(i);
    const pri=[];for(const i of[...winCellList(s,1-seat),...winCellList(s,seat)])if(!pri.includes(i))pri.push(i);
    const cand=pri.slice(0,3);for(const i of empt){if(cand.length>=4)break;if(!cand.includes(i))cand.push(i);}
    for(let x=0;x<cand.length;x++)for(let y=x+1;y<cand.length;y++)out.push({t:'skill',k,cells:[cand[x],cand[y]]});}
  return out.filter(a=>A.check(s,a)===null);}
function leaf(st,me,tactics){let v=potential(st,me);if(!tactics)return v;
  const wm=winCells(st,me),wo=winCells(st,1-me);
  if(st.turn===me){if(wm>0)v+=5000;else if(wo>=2)v-=4000;}else{if(wo>0)v-=5000;else if(wm>=2)v+=4000;}
  return v;}
A.actions=function(s,full,noTrap){
  const seat=s.turn,o=1-seat,n=s.n,m=s.moveNo+1,out=[];
  for(let i=0;i<n*n;i++){
    if(!s.c[i]&&!sealed(s,i,m)&&trapOf(s,i,seat)<0){out.push({t:'place',pos:i});
      if(full){if(s.sp[seat].anchor)out.push({t:'place',pos:i,sp:'anchor'});
        if(s.sp[seat].trap&&!noTrap&&Math.random()<0.4)out.push({t:'place',pos:i,sp:'trap'});
        if(s.sp[seat].push)for(const d of DIR4){const a={t:'place',pos:i,sp:'push',dir:d};if(!A.check(s,a))out.push(a);}}}
    else if(full&&s.c[i]&&s.c[i].o===o&&s.c[i].k==='n'&&s.sp[seat].phantom)out.push({t:'place',pos:i,sp:'phantom'});
  }
  if(full&&s.sk[seat]&&s.chars[seat]==='sion')A.slides(s,seat).forEach(q=>out.push({t:'slide',from:q.from,to:q.to}));
  if(full===2)out.push(...skillActions(s));          // 2 = also the skill moves (strong levels)
  if(!out.length)out.push({t:'pass'});return out;
};
A.ai=function(s0,d){
  const lv=ADB.lv(d),me=s0.turn,s=A.view(s0,me);const t0=Date.now();
  const pRand=[.85,.65,.45,.25,.08,0,0,0,0,0][lv-1],noise=[60,40,25,12,4,1,1,1,1,1][lv-1];
  const takeWin=[.4,.6,.8,.9,1,1,1,1,1,1][lv-1];
  if(s.sk[me]&&lv>=4&&lv<8&&s.chars[me]!=='sion'){
    const k=s.chars[me];let sa=null;
    if(k==='chrono'&&A.check(s,{t:'skill',k})===null&&s.rules.life){const mine=s.c.filter(c=>c&&c.o===me&&c.k==='n'&&c.exp>0).length;if(mine>0&&Math.random()<0.7)sa={t:'skill',k};}
    if(k==='nox'){let bestV=potential(s,me),pick=null;const own=[],opp=[];s.c.forEach((c,i)=>{if(c&&c.o===me&&c.k!=='a')own.push(i);if(c&&c.o===1-me&&c.k==='n')opp.push(i);});
      for(const a of own)for(const b of opp){const r=A.apply(s,{t:'skill',k,a,b});if(r.err)continue;const v=r.s.over&&r.s.winner===me?1e5:potential(r.s,me);if(v>bestV+30){bestV=v;pick={t:'skill',k,a,b};}}sa=pick;}
    if(k==='gear'&&Math.random()<0.3){const e=[];s.c.forEach((c,i)=>{if(!c&&!sealed(s,i,m0(s)))e.push(i);});if(e.length>=2)sa={t:'skill',k,cells:[e[0|Math.random()*e.length],e[0|Math.random()*e.length]]};if(sa&&sa.cells[0]===sa.cells[1])sa=null;}
    if(sa&&A.check(s,sa)===null)return sa;
  }
  const cand=A.actions(s,lv>=8?2:lv>=4);
  if(Math.random()<pRand){const pl=cand.filter(a=>a.t==='place'&&!a.sp);
    if(Math.random()<takeWin){for(const a of pl){const r=A.apply(s,a);if(r.s&&r.s.winner===me)return a;}}
    return pl.length?pl[0|Math.random()*pl.length]:cand[0];}
  // strong levels: read deeper, and also read the SPECIAL moves (anchor / push / phantom) of both sides for the first two plies,
  // so a trick that only works with a special move is seen coming (before, only plain placements were read)
  const depth=[1,1,1,1,1,2,3,4,6,8][lv-1],lim=lv>=10?1500:lv>=9?1300:800;
  let deadline=Infinity;
  const sc=(st,dd,al,be,ply)=>{
    if(st.over)return st.winner===me?1e5+dd:st.winner===-1?0:-1e5-dd;
    if(dd<=0)return leaf(st,me,lv>=5);
    if(Date.now()>deadline)throw ADB.TIMEUP;
    const mx=st.turn===me;let best=mx?-1e9:1e9;const acts=(lv>=8&&ply<2)?A.actions(st,2,true):A.actions(st,false);
    for(const a of acts){const r=A.apply(st,a);if(r.err)continue;const v=sc(r.s,dd-1,al,be,ply+1);
      if(mx){if(v>best)best=v;al=Math.max(al,v);}else{if(v<best)best=v;be=Math.min(be,v);}if(be<=al)break;}
    return best;};
  return ADB.deepen(cand,depth,lim,(a,dd,dl,alpha)=>{deadline=dl;const r=A.apply(s,a);if(r.err)return -1e9;
    let v=sc(r.s,dd-1,-1e9,1e9,1);
    if(a.sp==='trap')v+=8;else if(a.sp)v-=(lv>=9?4:25);if(a.t==='slide')v-=(lv>=9?6:40);if(a.t==='skill')v-=6;   // a skill is used once: only when the search sees a real gain
    return v+Math.random()*noise;})||cand[0];
};
function m0(s){return s.moveNo+1;}
})(typeof globalThis!=='undefined'?globalThis:window);
