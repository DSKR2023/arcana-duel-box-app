// ===== スキル・チェッカー (checker) : ENGINE + CPU + registration =====
// 6x6 checkers variant. 6 pieces per side on the two near rows (dark squares). Forward-diagonal step, forward-diagonal jump capture,
// win = capture everything OR reach the far row. Every piece owns ONE one-shot personal skill (boost / shield / push), plus 1 character skill per player.
// Contract: dev_docs/GAME_API.md. Rule decisions, deviations from the spec and balance numbers: dev_docs/QA_checker.md.
//
// RULES AS IMPLEMENTED (summary)
//  * Board 6x6, playable squares (x+y) even. Seat 0 starts on rows y=0,1 and moves up (+y), seat 1 on y=4,5 and moves down. Far row: y=5 (seat 0) / y=0 (seat 1).
//  * Step: 1 square diagonally forward onto an empty square. Capture: jump over an enemy diagonally in front into the empty square behind it (forward only, no kings).
//  * Capture is NOT mandatory (room option 'must'). A jump that can continue with the same piece MUST continue. Jumping onto the far row wins at once.
//  * Piece skills (one use per piece, ends the turn):
//      boost : straight 2 squares forward or sideways onto an empty square (no capture).
//      shield: cannot be jump-captured until the end of the opponent's next turn.
//      push  : push a diagonally adjacent enemy one square toward its own side (destination empty and on the board).
//  * Character skills (1 per game): chrono = revive one used piece skill / nox = swap two own pieces (FREE action: then one normal move, no piece skill) /
//      gear = barricade on an empty square for 3 plies / sion = one backward diagonal step. All but nox end the turn.
//  * A side with no legal action passes while any barricade is on the board; without one it loses.
//  * Skill assignment: 'random' (seeded, 2 of each per side, public) or 'draft' (players alternately assign skills to their own pieces; the 6th is automatic).
(function(G){
const ADB=G.ADB;
const N=6,BIG=100000;
const SKN=['','boost','shield','push'];
const SKJ={boost:'ブースト',shield:'シールド',push:'プッシュ'};
const M={};
const cell=(x,y)=>y*N+x,inb=(x,y)=>x>=0&&x<N&&y>=0&&y<N;
const own=i=>i<6?0:1;
const far=m=>m===0?N-1:0;
const prog=(m,y)=>m===0?y:N-1-y;

M.defaults=()=>({assign:'random',must:false,pskills:true,skills:true});
M.norm=r=>{r=Object.assign(M.defaults(),r||{});r.assign=r.assign==='draft'?'draft':'random';r.must=!!r.must;r.pskills=r.pskills!==false;r.skills=r.skills!==false;if(!r.pskills)r.assign='random';return r;};
M.init=(rules,seed,first,chars)=>{
  rules=M.norm(rules);
  const s={g:'checker',rules,rs:seed|0,rev:0,turn:first,over:false,winner:null,chars,first,ply:0,phase:'play',
    px:Array(12).fill(0),py:Array(12).fill(0),al:Array(12).fill(1),sk:Array(12).fill(0),us:Array(12).fill(0),sh:Array(12).fill(0),
    bd:Array(N*N).fill(0),bar:Array(N*N).fill(0),chain:-1,swapped:0,csk:rules.skills?[1,1]:[0,0],dr:[0,0],last:null,reason:''};
  for(let m=0;m<2;m++){let k=0;for(let y0=0;y0<2;y0++){const y=m===0?y0:N-1-y0;for(let x=0;x<N;x++)if((x+y)%2===0){const i=m*6+k++;s.px[i]=x;s.py[i]=y;s.bd[cell(x,y)]=i+1;}}}
  if(rules.pskills){
    if(rules.assign==='draft'){s.phase='draft';}
    else for(let m=0;m<2;m++){const pool=[1,1,2,2,3,3];for(let q=pool.length-1;q>0;q--){const j=ADB.rint(s,q+1);[pool[q],pool[j]]=[pool[j],pool[q]];}for(let k=0;k<6;k++)s.sk[m*6+k]=pool[k];}}
  return s;};
function cp(s){return{g:s.g,rules:s.rules,rs:s.rs,rev:s.rev,turn:s.turn,over:s.over,winner:s.winner,chars:s.chars,first:s.first,ply:s.ply,phase:s.phase,
  px:s.px.slice(),py:s.py.slice(),al:s.al.slice(),sk:s.sk.slice(),us:s.us.slice(),sh:s.sh.slice(),bd:s.bd.slice(),bar:s.bar.slice(),chain:s.chain,swapped:s.swapped,csk:s.csk.slice(),dr:s.dr.slice(),last:null,reason:s.reason};}
const barAny=s=>{for(let i=0;i<s.bar.length;i++)if(s.bar[i])return true;return false;};
// ---------- move generation ----------
function jumpsOf(s,i,out){const m=own(i),d=m?-1:1,x=s.px[i],y=s.py[i];
  for(const dx of[-1,1]){const nx=x+dx,ny=y+d,jx=x+2*dx,jy=y+2*d;if(!inb(jx,jy))continue;const o=s.bd[cell(nx,ny)];
    if(o&&own(o-1)!==m&&!s.sh[o-1]&&!s.bd[cell(jx,jy)]&&!s.bar[cell(jx,jy)])out.push({t:'mv',p:i,x:jx,y:jy,c:o-1});}}
function poolLeft(s,m){const p=[0,2,2,2];for(let k=0;k<6;k++){const i=m*6+k;if(s.sk[i])p[s.sk[i]]--;}return p;}
// lvl: 0 = everything, 1 = moves + piece skills (no character skills), 2 = moves/captures only
function gen(s,lvl){
  const m=s.turn,d=m?-1:1,out=[];
  if(s.phase==='draft'){const pl=poolLeft(s,m);for(let k=0;k<6;k++){const i=m*6+k;if(s.sk[i])continue;for(let q=1;q<=3;q++)if(pl[q]>0)out.push({t:'as',p:i,k:q});}return out;}
  if(s.chain>=0){jumpsOf(s,s.chain,out);return out;}
  const steps=[],jumps=[];
  for(let k=0;k<6;k++){const i=m*6+k;if(!s.al[i])continue;const x=s.px[i],y=s.py[i];
    for(const dx of[-1,1]){const nx=x+dx,ny=y+d;if(inb(nx,ny)&&!s.bd[cell(nx,ny)]&&!s.bar[cell(nx,ny)])steps.push({t:'mv',p:i,x:nx,y:ny});}
    jumpsOf(s,i,jumps);}
  if(s.rules.must&&jumps.length)return jumps;
  out.push(...jumps);
  if(lvl>=2)return out;
  out.push(...steps);
  if(s.swapped)return out;        // after a position swap: a normal move / capture only
  if(s.rules.pskills){
    for(let k=0;k<6;k++){const i=m*6+k;if(!s.al[i]||!s.sk[i]||s.us[i])continue;const x=s.px[i],y=s.py[i],sk=s.sk[i];
      if(sk===1){for(const[bx,by]of[[x,y+2*d],[x-2,y],[x+2,y]])if(inb(bx,by)&&!s.bd[cell(bx,by)]&&!s.bar[cell(bx,by)])out.push({t:'ps',p:i,x:bx,y:by});}
      else if(sk===2){if(!s.sh[i])out.push({t:'ps',p:i});}
      else{   // push any diagonally adjacent enemy one square back toward its own side (away from the pusher)
        for(const dx of[-1,1])for(const dy of[-1,1]){const nx=x+dx,ny=y+dy;if(!inb(nx,ny))continue;const o=s.bd[cell(nx,ny)];if(!o||own(o-1)===m)continue;
          const tx=nx+dx,ty=ny+d;if(inb(tx,ty)&&!s.bd[cell(tx,ty)]&&!s.bar[cell(tx,ty)])out.push({t:'ps',p:i,x:tx,y:ty,e:o-1});}}}}
  if(lvl<1&&s.csk[m]){
    const k=s.chars[m];
    if(k==='chrono'){for(let q=0;q<6;q++){const i=m*6+q;if(s.al[i]&&s.sk[i]&&s.us[i])out.push({t:'cs',k,p:i});}}
    else if(k==='nox'){if(steps.length||jumps.length)for(let a=0;a<6;a++)for(let b=a+1;b<6;b++){const i=m*6+a,j=m*6+b;if(s.al[i]&&s.al[j])out.push({t:'cs',k,p:i,q:j});}}
    else if(k==='gear'){for(let y=0;y<N;y++)for(let x=0;x<N;x++)if((x+y)%2===0&&!s.bd[cell(x,y)]&&!s.bar[cell(x,y)])out.push({t:'cs',k,x,y});}
    else if(k==='sion'){for(let q=0;q<6;q++){const i=m*6+q;if(!s.al[i])continue;const x=s.px[i],y=s.py[i];for(const dx of[-1,1]){const bx=x+dx,by=y-d;if(inb(bx,by)&&!s.bd[cell(bx,by)]&&!s.bar[cell(bx,by)])out.push({t:'cs',k,p:i,x:bx,y:by});}}}}
  return out;}
const isFree=a=>a.t==='cs'&&a.k==='nox';   // the swap does not end the turn
const akey=a=>a.t+'|'+(a.k||'')+'|'+(a.p!=null?a.p:'')+'|'+(a.q!=null?a.q:'')+'|'+(a.x!=null?a.x+','+a.y:'');
function normAct(a){if(!a||typeof a!=='object')return null;const o={t:a.t};for(const f of['k','p','q','x','y','e','c']){if(a[f]!=null)o[f]=typeof a[f]==='string'?a[f]:a[f]|0;}
  if(o.t==='cs'&&o.k==='nox'&&o.p!=null&&o.q!=null&&o.p>o.q){const t=o.p;o.p=o.q;o.q=t;}return o;}
M.legal=s=>gen(s,0);
M.akey=akey;M.normAct=normAct;M.gen=gen;
// ---------- applying (mutates s; `info` optional for UI/events) ----------
function kill(s,j){s.al[j]=0;s.bd[cell(s.px[j],s.py[j])]=0;}
function doAct(s,a,info,ev){
  const m=s.turn;
  if(a.t==='as'){s.sk[a.p]=a.k;s.dr[m]++;
    if(s.dr[m]===5){const pl=poolLeft(s,m);for(let k=0;k<6;k++){const i=m*6+k;if(!s.sk[i]){for(let q=1;q<=3;q++)if(pl[q]>0){s.sk[i]=q;break;}}}s.dr[m]=6;}
    if(info){info.t='as';info.p=a.p;info.k=SKN[a.k];}
    if(s.dr[0]>=5&&s.dr[1]>=5&&s.dr[0]+s.dr[1]===12){s.phase='play';s.turn=s.first;return'drafted';}
    s.turn=1-m;return'drafted-next';}
  s.chain=-1;
  if(a.t==='mv'){
    const i=a.p;s.bd[cell(s.px[i],s.py[i])]=0;if(info){info.from=[s.px[i],s.py[i]];info.to=[a.x,a.y];info.caps=info.caps||[];}
    s.px[i]=a.x;s.py[i]=a.y;s.bd[cell(a.x,a.y)]=i+1;
    if(a.c!=null){if(info)info.caps.push([s.px[a.c],s.py[a.c]]);kill(s,a.c);if(ev)ev.push({e:'capture',seat:m});
      if(a.y!==far(m)){const t=[];jumpsOf(s,i,t);if(t.length&&s.al.slice(1-m?6:0,1-m?12:6).some(Boolean))s.chain=i;}}
  }else if(a.t==='ps'){
    const i=a.p;s.us[i]=1;const sk=s.sk[i];
    if(info){info.k=SKN[sk];info.p=i;info.from=[s.px[i],s.py[i]];}
    if(sk===1){s.bd[cell(s.px[i],s.py[i])]=0;s.px[i]=a.x;s.py[i]=a.y;s.bd[cell(a.x,a.y)]=i+1;if(info)info.to=[a.x,a.y];if(ev)ev.push({e:'boost',seat:m});}
    else if(sk===2){s.sh[i]=2;if(ev)ev.push({e:'shield',seat:m});}
    else{const e=a.e,dx=Math.sign(a.x-s.px[i]),dy=Math.sign(a.y-s.py[i]);void dx;void dy;
      if(info){info.to=[a.x,a.y];info.target=[s.px[e],s.py[e]];}
      s.bd[cell(s.px[e],s.py[e])]=0;s.px[e]=a.x;s.py[e]=a.y;s.bd[cell(a.x,a.y)]=e+1;if(ev)ev.push({e:'push',seat:m});}
  }else if(a.t==='cs'){
    s.csk[m]=0;const k=a.k;if(info){info.k=k;info.p=a.p!=null?a.p:null;}
    if(k==='chrono'){s.us[a.p]=0;if(info)info.from=[s.px[a.p],s.py[a.p]];}
    else if(k==='nox'){const p=a.p,q=a.q,px=s.px[p],py=s.py[p];s.px[p]=s.px[q];s.py[p]=s.py[q];s.px[q]=px;s.py[q]=py;s.bd[cell(s.px[p],s.py[p])]=p+1;s.bd[cell(s.px[q],s.py[q])]=q+1;if(info){info.from=[s.px[q],s.py[q]];info.to=[s.px[p],s.py[p]];}s.swapped=1;}
    else if(k==='gear'){s.bar[cell(a.x,a.y)]=4;if(info)info.to=[a.x,a.y];if(ev)ev.push({e:'barricade',seat:m});}
    else if(k==='sion'){const i=a.p;s.bd[cell(s.px[i],s.py[i])]=0;if(info)info.from=[s.px[i],s.py[i]];s.px[i]=a.x;s.py[i]=a.y;s.bd[cell(a.x,a.y)]=i+1;if(info)info.to=[a.x,a.y];}
  }
  return'';}
function alive(s,m){let n=0;for(let k=0;k<6;k++)n+=s.al[m*6+k];return n;}
function checkWin(s,m){ // after `m` acted
  for(let k=0;k<6;k++){const i=m*6+k;if(s.al[i]&&s.py[i]===far(m)){s.over=true;s.winner=m;s.reason='far';return true;}}
  if(!alive(s,1-m)){s.over=true;s.winner=m;s.reason='all';return true;}
  return false;}
function tick(s){for(let i=0;i<12;i++)if(s.sh[i]>0)s.sh[i]--;for(let c=0;c<s.bar.length;c++)if(s.bar[c]>0)s.bar[c]--;}
function endPly(s,m,ev,depth){
  s.ply++;s.swapped=0;
  if(checkWin(s,m))return;
  if(s.chain>=0){s.turn=m;return;}          // multi-jump continues: same player, no timers
  tick(s);s.turn=1-m;
  if(!gen(s,0).length){
    if(barAny(s)&&(depth||0)<8){if(ev)ev.push({e:'pass',seat:s.turn});endPly(s,s.turn,ev,(depth||0)+1);return;}
    s.over=true;s.winner=m;s.reason='stuck';}}
function step(s,a){const t=cp(s);const m=s.turn;const r=doAct(t,a,null,null);if(r||isFree(a)){return t;}endPly(t,m,null,0);return t;}
M.check=(s,a)=>{if(s.over)return'over';a=normAct(a);if(!a)return'bad';const k=akey(a);return gen(s,0).some(x=>akey(x)===k)?null:'illegal';};
M.apply=(s0,a0)=>{
  if(s0.over)return{err:'over'};const a=normAct(a0);if(!a)return{err:'bad'};
  const k=akey(a);const cand=gen(s0,0).find(x=>akey(x)===k);if(!cand)return{err:'illegal'};
  const aa=Object.assign({},cand);   // carries the derived fields (captured piece / pushed piece)
  const s=ADB.clone(s0);s.rev++;const seat=s.turn,ev=[];const info={seat,t:a.t,k:null,p:null,from:null,to:null,caps:[],target:null};
  if(a.t==='cs')ev.push({e:'skill',seat,k:a.k});
  const r=doAct(s,aa,info,ev);
  if(a.t==='mv'||a.t==='ps')ev.push({e:'move',seat,p:aa.p});
  if(r){s.last=info;return{s,ev,confirmed:true};}
  if(isFree(a)){s.last=info;return{s,ev,confirmed:false};}
  endPly(s,seat,ev,0);
  if(s.over&&s.reason==='far')ev.push({e:'promo',seat});
  if(s.over)ev.push({e:'end',seat:s.winner});
  s.last=info;
  return{s,ev,confirmed:true};};
M.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;t.reason='forfeit';return t;};
function evalS(s,me){ // static value for `me`
  let v=0;
  for(let i=0;i<12;i++){if(!s.al[i])continue;const o=own(i),sg=o===me?1:-1;
    let q=100+[0,3,9,20,44,0][prog(o,s.py[i])];
    const cx=s.px[i];if(cx===0||cx===N-1)q+=2;   // edge pieces are safer from jumps (but less mobile)
    if(!s.us[i]&&s.sk[i])q+=[0,12,6,8][s.sk[i]];
    v+=sg*q;}
  if(s.csk[me])v+=10;if(s.csk[1-me])v-=10;
  return v;}
M.evalS=evalS;
M.byTime=s=>{const v=evalS(s,0);return v>20?0:v<-20?1:-1;};
M.scores=s=>[alive(s,0),alive(s,1)];
M.panic=(s,seat)=>!s.over&&s.phase==='play'&&alive(s,seat)+1<alive(s,1-seat);
// ---------- search ----------
const TIMEUP={timeup:true};
function qs(s,alpha,beta,ply,B,qd){ // captures only
  const me=s.turn;let stand=evalS(s,me);
  if(qd<=0)return stand;
  if(stand>=beta)return stand;if(stand>alpha)alpha=stand;
  const mv=gen(s,2).filter(a=>a.c!=null||s.chain>=0);
  for(const a of mv){const c=step(s,a);let v;
    if(c.over)v=c.winner===me?BIG-ply:-(BIG-ply);
    else v=c.turn===me?qs(c,alpha,beta,ply+1,B,qd-1):-qs(c,-beta,-alpha,ply+1,B,qd-1);
    if(v>alpha){alpha=v;if(alpha>=beta)break;}}
  return alpha;}
function nega(s,d,alpha,beta,ply,B){ // value for s.turn (not over)
  if(d<=0)return qs(s,alpha,beta,ply,B,4);
  B.n++;if(B.n>B.max||((B.n&127)===0&&Date.now()>B.t1))throw TIMEUP;
  const me=s.turn;const mv=gen(s,ply>=B.deep?1:0);
  if(!mv.length)return evalS(s,me);
  order(mv);
  let best=-Infinity;
  for(const a of mv){const c=step(s,a);let v;
    if(c.over)v=c.winner===me?BIG-ply:-(BIG-ply);
    else v=c.turn===me?nega(c,d,alpha,beta,ply+1,B):-nega(c,d-1,-beta,-alpha,ply+1,B);
    if(v>best)best=v;if(best>alpha)alpha=best;if(alpha>=beta)break;}
  return best;}
function order(mv){for(const a of mv)a._o=a.c!=null?30:a.t==='mv'?10:0;mv.sort((x,y)=>y._o-x._o);}
function rootSearch(s,depth,B,ml,full_){
  let cand=ml.slice(),res=null;const me=s.turn;
  for(let d=1;d<=depth;d++){
    const vals=[];let alpha=-Infinity,aborted=false;
    try{for(const a of cand){const c=step(s,a);let v;
        if(c.over)v=c.winner===me?BIG:-BIG;
        else if(c.turn===me)v=nega(c,d,full_?-Infinity:alpha,Infinity,1,B);
        else v=-nega(c,d-1,-Infinity,full_?Infinity:-alpha+0.5,1,B);
        vals.push([a,v]);if(v>alpha&&!full_)alpha=v-1e-6;}}
    catch(e){if(e!==TIMEUP)throw e;aborted=true;}
    if(aborted){if(!res&&vals.length)res=vals;break;}
    vals.sort((x,y)=>y[1]-x[1]);res=vals;cand=vals.map(x=>x[0]);M.dbg={d,n:B.n,v:vals[0][1]};
    if(res[0][1]>=BIG-50)break;}
  return res;}
M.ai=(s,level,ctx)=>{
  ctx=ctx||{};const tier=ctx.tier||ADB.cpuTier(level),rnd=ctx.rnd||Math.random,seat=s.turn;
  const strip=a=>{const o=Object.assign({},a);delete o._o;return o;};
  let all=gen(s,0);if(!all.length)return null;
  if(s.phase==='draft'){ // easy: random. others: boost / shield on the front row, push on the home row (as a guard)
    if(tier==='easy')return strip(all[Math.floor(rnd()*all.length)]);
    const front=i=>prog(own(i),s.py[i])===1;
    const score=a=>(a.k===1?(front(a.p)?3:0):a.k===2?(front(a.p)?2:1):(front(a.p)?0:3))+rnd()*1.5;
    let best=all[0],bv=-1;for(const a of all){const v=score(a);if(v>bv){bv=v;best=a;}}return strip(best);}
  const sc=ADB.AI_SCALE==null?1:ADB.AI_SCALE;
  if(tier==='easy'){
    // 1-ply: value after the move; skills are used late and rarely ("delayed use")
    const allowX=s.ply>=8&&rnd()<ADB.cpuParam(level,{easy:.3});
    let cand=all.filter(a=>a.t==='mv'||allowX);if(!cand.length)cand=all;
    const scr=cand.map(a=>{const c=step(s,a);let v=c.over?(c.winner===seat?BIG:-BIG):(c.turn===seat?evalS(c,seat):-evalS(c,1-seat));v+=(rnd()-.5)*ADB.cpuParam(level,{easy:[40,28]});return[a,v];}).sort((x,y)=>y[1]-x[1]);
    // a human beginner always takes a win
    if(scr[0][1]>=BIG-1)return strip(scr[0][0]);
    let pick=0;if(scr.length>1&&rnd()<.5)pick=1+(rnd()<.5||scr.length<3?0:1);
    if(rnd()<ADB.cpuParam(level,{easy:[.22,.04]}))pick=Math.floor(rnd()*Math.min(scr.length,6));
    return strip(scr[Math.min(pick,scr.length-1)][0]);}
  if(tier==='normal'){
    // strength ladder: Lv4 reads 3 plies, Lv5 4, Lv6 5, Lv7 6 (measured: with a flat depth 3 the levels 4-7 were all about equal)
    const nd=Math.max(3,Math.min(6,ADB.lv(level)-1));
    const B={n:0,max:20000+nd*15000,t1:Date.now()+(250+nd*40)*sc+30,deep:1};
    const ml=all;order(ml);let res=null;try{res=rootSearch(s,nd,B,ml,true);}catch(e){if(e!==TIMEUP)throw e;}
    if(!res)res=ml.map(a=>[a,0]);
    const noise=ADB.cpuParam(level,{normal:[.12,.02]});let pick=0;
    if(res.length>1&&rnd()<noise){const top=res[0][1];const near=res.filter(x=>x[1]>top-40&&x[1]<BIG/4);if(near.length>1)pick=res.indexOf(near[1]);}
    return strip(res[pick][0]);}
  const B={n:0,max:Math.round(300000*(ctx.budget||1)),t1:Date.now()+(ctx.ms||(ADB.lv(level)>=10?600:ADB.lv(level)>=9?450:300))*Math.max(.01,sc),deep:3};
  const ml=all;order(ml);const res=rootSearch(s,9,B,ml,false);
  return strip((res&&res[0][0])||ml[0]);};
// ---------- text ----------
const sq=(x,y)=>String.fromCharCode(97+x)+(y+1);
function describe(prev,a,r,seat){
  const L=r.s.last||{};
  if(a.t==='as')return`駒${a.p%6+1}に${SKJ[SKN[a.k]]}を割り当て`;
  if(a.t==='mv'){const n=L.caps?L.caps.length:0;return`${sq(L.from[0],L.from[1])}→${sq(L.to[0],L.to[1])}`+(a.c!=null?'(駒を捕獲)':'');}
  if(a.t==='ps'){const k=SKN[prev.sk[a.p]];if(k==='boost')return`【駒スキル】ブースト ${sq(L.from[0],L.from[1])}→${sq(L.to[0],L.to[1])}`;if(k==='shield')return`【駒スキル】シールド(${sq(L.from[0],L.from[1])})`;return`【駒スキル】プッシュ(${sq(L.target[0],L.target[1])}の敵駒を突き飛ばす)`;}
  if(a.k==='chrono')return'【スキル】駒スキルを1つ復活';
  if(a.k==='nox')return'【スキル】駒2つの位置を入れ替え(続けて移動)';
  if(a.k==='gear')return`【スキル】${sq(a.x,a.y)}にバリケード`;
  if(a.k==='sion')return`【スキル】後退 ${sq(L.from[0],L.from[1])}→${sq(L.to[0],L.to[1])}`;
  return'';}
ADB.registerGame({
  id:'checker',name:'スキル・チェッカー',en:'SKILL CHECKERS',desc:'駒ごとにスキルを持つ、6×6の簡易チェッカー',
  genre:'board',control:'mouse',flavour:'turn',
  enabled:true,implemented:true,isNew:true,glyph:'♟️',color:'#6cc4ff',
  hidden:false,thinkMs:true,
  mod:M,
  rules:[
    {k:'assign',label:'駒スキルの配分',type:'seg',options:[['random','ランダム'],['draft','ドラフト(交互に自分の駒へ割り当て)']],def:'random'},
    {k:'must',label:'捕獲の強制',type:'tog',def:false},
    {k:'pskills',label:'駒スキル(ブースト・シールド・プッシュ)',type:'tog',def:true},
    {k:'skills',label:'キャラ固有スキル',type:'tog',def:true}],
  normalizeRules:r=>M.norm(r),
  levelHint:'初級は1手先だけを見てときどき見落とします。中級は3手先まで、上級は深く読み、駒スキルの温存や切りどころも考えます。',
  howto:[
    '6×6の盤で、自分の駒をななめ前へ進めて相手の最奥列へ送るか、相手の駒をすべて取れば勝ちです。駒は手前2列に3個ずつ、合計6個から始まります。',
    '・移動:ななめ前1マス。ななめ前に敵駒があり、そのすぐ奥が空いていれば飛び越えて捕獲できます(前方向のみ)。続けて飛び越せるときは、そのまま連続で捕獲します。捕獲は強制ではありません(部屋の設定で強制にもできます)。',
    '・操作:自分の駒をタップすると、動ける先の●と、駒スキルのボタンが駒のすぐ隣に出ます。行き先をタップで確認表示、同じ場所をもう一度タップで確定(右クリック/長押し/空白タップで取消)。',
    '・駒スキル(各駒1回だけ。どの駒がどのスキルを持つかは両者に見えています):',
    '  ブースト(羽根):正面または真横へ2マス、空いているマスへ移動(捕獲はできない)。',
    '  シールド(盾):次の相手ターンの終わりまで、この駒は飛び越え捕獲されません。',
    '  プッシュ(拳):ななめに隣接する敵駒を、その駒から見て後ろ(相手側)へ1マス突き飛ばす(行き先が空いている時だけ)。後ろへすり抜けた敵駒も押し戻せます。',
    '・キャラのスキル(1回):クロノ=使用済みの駒スキルを1つ復活/ノクス=自分の駒2つを入れ替え(手番は続き、そのまま1手動かせる。ただしそのターンは駒スキル不可)/ギア=空きマスに3ターンのバリケード/シオン=ななめ後ろへ1マス後退。',
    '・ノクスの入れ替えを除き、スキルを使うとそのターンの手番を消費します。動かせる駒が1つもないときは、バリケードが残っている間はパス、そうでなければ負けになります。',
    '・「ドラフト」設定では、対戦の最初に交互に自分の駒へスキルを割り当てます(5個選ぶと最後の1個は自動)。'],
  slides:[
    {glyph:'♟️',head:'ななめに進んで、最奥へ',cap:'6×6の盤で6個ずつの駒。ななめ前へ進み、相手の最奥列に着くか全部取れば勝ち。飛び越えて捕獲できます。'},
    {glyph:'🪽',head:'駒ごとのスキル',cap:'ブースト(2マス移動)・シールド(捕獲無効)・プッシュ(敵を突き飛ばす)。どの駒が持つかは相手にも丸見え。'},
    {glyph:'⚡',head:'キャラの固有スキル',cap:'スキル復活、駒の入れ替え、バリケード設置、後退。1回だけの切り札を、使いどころで決めよう。'},
    {glyph:'🎯',head:'タップ2回で確定',cap:'駒をタップ→行き先をタップで確認→もう一度タップで実行。まちがえても右クリックや長押しでキャンセルできます。'}],
  skills:{
    chrono:['スキル・リバイブ','使用済みの駒スキルを1つ、未使用に戻す(ターン消費)'],
    nox:['ポジション・スワップ','自分の駒2つを入れ替え、そのまま1手動かせる(このターンは駒スキル不可)'],
    gear:['バリケード','空きマス1つに、3ターンのあいだ通行不能のバリケードを置く(ターン消費)'],
    sion:['バック・ステップ','自分の駒1つを、ななめ後ろへ1マス後退させる(ターン消費)']},
  tips:{chrono:'スキル・リバイブは、使い切った駒スキルを復活させる切り札。ブーストやシールドをもう一度使えます。',nox:'ポジション・スワップは駒2つを入れ替える。後ろに眠るブーストやシールドを前線へ送り込み、そのまま1手動かせます。',gear:'バリケードは空きマスを3ターンふさぐ。相手の最奥列への道や、捕獲の着地点を止められます。',sion:'バック・ステップは、前にしか進めない駒が1回だけ後退できる技。ピンチの駒を引かせましょう。'},
  describe,
  scores:s=>M.scores(s),
  panic:(s,seat)=>M.panic(s,seat),
  sfx:(e,o)=>{try{const S=ADB.snd;if(!S)return;const V=x=>{try{ADB.voice&&ADB.voice.event&&ADB.voice.event('gev',{g:'checker',e:x});}catch(_){}};
    if(e.e==='move')S.play('slide',0);
    else if(e.e==='capture'){S.play('capture');V('capture');}
    else if(e.e==='promo'){S.play('goal');V('promo');}
    else if(e.e==='boost'){S.play('fmove');V('boost');}
    else if(e.e==='shield'){S.play('lock');V('shield');}
    else if(e.e==='push'){S.play('heavy');V('push');}
    else if(e.e==='barricade'){S.play('fieldlock');V('barricade');}
    else if(e.e==='pass'){S.play('pass');ADB.toast&&ADB.toast('動かせる駒がないため、手番がスキップされました');}}catch(x){}},
  explain:(room,res,hist)=>{const last=hist&&hist[hist.length-1];if(!last||!last.s||!last.s.over||last.s.winner<0)return null;const s=last.s,w=s.winner,names=room.players.map(p=>p.name);
    const L=[];const caps=[0,0],sk=[0,0];for(const h of hist){if(h.seat<0||!h.ev)continue;caps[h.seat]+=h.ev.filter(e=>e.e==='capture').length;if(h.ev.some(e=>e.e==='boost'||e.e==='shield'||e.e==='push'||e.e==='skill'))sk[h.seat]++;}
    L.push(s.reason==='far'?`${names[w]}の駒が最奥列に到達しました(全${s.ply}手)。`:s.reason==='all'?`${names[w]}が相手の駒をすべて取りました(全${s.ply}手)。`:`${names[1-w]}は動かせる駒がなくなりました。`);
    L.push(`捕獲数 ${names[0]} ${caps[0]} / ${names[1]} ${caps[1]}、スキル使用 ${names[0]} ${sk[0]}回 / ${names[1]} ${sk[1]}回`);
    return{head:'勝因',lines:L};}
});
})(window);
