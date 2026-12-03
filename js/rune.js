// ===== RUNE HARVEST engine =====
(function(G){
const ADB=G.ADB; const PTS={w:1,k:2,r:3,u:1};
const R=ADB.rune={};
R.defaults=()=>({N:6,K:3,black:true,red:true,blue:true,skills:true,bonus:true,sweepEnd:false,capkeep:true});
// "mirror bonus": the last stone stops in one of MY pockets and the pocket facing it (upper/lower) holds the same number of
// (the capture above uses the same cap) stones (>= BONUS_MIN = 4, and it is not a capture/heavy/bomb move) -> the combined point value of both pockets is added to my score.
// The stones stay on the board. Bonus points are NOT stones in the goal: they never give mana, so they can't power a skill.
const BONUS_MIN=4;   // equal stone counts needed (2 was almost every game; 4 is roughly one game in three or four)
const BONUS_CAP=6;   // most points one mirror bonus can give. Simulation: without a cap the bonus was 20-35% of all points on big boards / against the AI; with 6 it stays at 8-14%
R.bonusOn=s=>s.rules.bonus!==false;
// "capture" (last stone lands in my empty pocket, the facing pocket holds stones): by default the stones now STAY on the board and only points are added
// (same cap as the mirror bonus, no mana), so one capture can no longer decide the whole game. capkeep=false restores the old rule (stones go to the goal).
R.capKeep=s=>s.rules.capkeep!==false;
R.cap={min:3,max:2};   // capture bonus: the facing pocket needs at least `min` stones; at most `max` points per capture (balance: see README)
// "sweepEnd" (OFF unless a custom game turns it on): when the game ends, the stones still on a side go into that side owner's goal and count as points.
// The player asked for the stones left on the board to NOT be scored (only the goals + bonus points count), so the default is OFF.
// New key on purpose: the old key "sweep" was ON by default and may still be stored in saved rules, and must not switch this back on.
R.sweepOn=s=>s.rules.sweepEnd===true;
const cnt=s=>s.length;
R.init=function(rules,seed,first,chars){
  const N=rules.N,K=rules.K,s={g:'rune',rules,N,K,rs:seed|0,turn:first,rev:0,over:false,winner:null,chars,
    p:[[],[]],goal:['',''],mana:[0,0],bonus:[0,0],swept:[0,0],wall:null,last:null,log:[]};
  const slots=[];for(let i=0;i<N;i++)for(let j=0;j<K;j++)slots.push([i,j]);
  const pick=()=>slots.splice(ADB.rint(s,slots.length),1)[0];
  const sp=[];
  if(rules.black)sp.push(['k',pick()]);
  if(rules.red)sp.push(['r',pick()]);
  if(rules.blue)sp.push(['u',pick()]);
  for(let side=0;side<2;side++)for(let i=0;i<N;i++){
    const a=Array(K).fill('w');
    sp.forEach(([t,[pi,sj]])=>{if(pi===i)a[sj]=t;});
    s.p[side].push(a.join(''));
  }
  return s;
};
// ring cell index: p0 pockets 0..N-1, goal0=N, p1 pockets N+1..2N, goal1=2N+1
const get=(s,c)=>c<s.N?s.p[0][c]:c===s.N?s.goal[0]:c<2*s.N+1?s.p[1][c-s.N-1]:s.goal[1];
const set=(s,c,v)=>{if(c<s.N)s.p[0][c]=v;else if(c===s.N)s.goal[0]=v;else if(c<2*s.N+1)s.p[1][c-s.N-1]=v;else s.goal[1]=v;};
R.cellOf=(s,seat,i)=>seat===0?i:s.N+1+i;
R.goalCell=(s,seat)=>seat===0?s.N:2*s.N+1;
const ownPocket=(s,seat,c)=>seat===0?(c>=0&&c<s.N):(c>s.N&&c<2*s.N+1);
const isGoal=(s,c)=>c===s.N||c===2*s.N+1;
R.opp=(s,c)=>2*s.N-c;
function enterGoal(s,seat,st){
  const gc=R.goalCell(s,seat);let g=s.goal[seat];let add=st,m=1;
  if(st==='u'){let f=null;for(const t of 'rkw'){if(g.includes(t)){f=t;break;}}if(f){add='u'+f;m=2;}}
  s.goal[seat]=g+add;
  if(s.rules.skills)s.mana[seat]=Math.min(5,s.mana[seat]+m);
}
R.score=(s,seat)=>{let t=s.bonus?s.bonus[seat]:0;for(const ch of s.goal[seat])t+=PTS[ch];return t;};
R.goalScore=(s,seat)=>R.score(s,seat)-(s.bonus?s.bonus[seat]:0);   // points from stones in the goal only
const onSide=(s,seat)=>s.p[seat].reduce((a,b)=>a+b.length,0);
R.pocketsEmpty=(s,seat)=>onSide(s,seat)===0;
// validate move; return error string or null
R.check=function(s,a){
  if(s.over)return'over';if(a.t!=='move')return'bad';
  const seat=s.turn;if(!ownPocket(s,seat,a.c))return'own';
  const sk=a.sk;if(sk){
    if(!s.rules.skills||s.mana[seat]<5)return'mana';
    // Nox "等価交換": the WHOLE move is the swap of one of my pockets with the pocket facing it. Nothing is sown, nothing enters a goal, the turn passes.
    if(sk.k==='nox'){ if(!ownPocket(s,seat,sk.x)||a.c!==sk.x)return'nox'; if(!get(s,sk.x).length&&!get(s,R.opp(s,sk.x)).length)return'nox'; return null; }
    if(sk.k==='gear'){ if(!ownPocket(s,seat,sk.w))return'gear'; }
    if(sk.k==='sion'){ if(!ownPocket(s,seat,sk.to)||!ownPocket(s,seat,sk.from)||sk.to===sk.from)return'sion'; }
  }
  if(!get(s,a.c).length)return'empty';return null;
};
// rec (optional array) records the board after every single stone (for the one-by-one animation). The AI calls apply without it (no cost).
// structural copy for the CPU search only (same result as ADB.clone, ~10x faster; `fast` = the move already came from R.legal, so it is not re-validated)
function fastClone(s){const t=Object.assign({},s);t.p=[s.p[0].slice(),s.p[1].slice()];t.goal=s.goal.slice();t.mana=s.mana.slice();if(s.bonus)t.bonus=s.bonus.slice();if(s.swept)t.swept=s.swept.slice();return t;}
function core(s0,a,rec,fast){
  if(!fast){const err=R.check(s0,a);if(err)return{err};}
  const s=fast?fastClone(s0):ADB.clone(s0);s.rev++;const seat=s.turn;const ev=[];
  const o=1-seat;let rev=false;const sk=a.sk;
  if(sk){s.mana[seat]=0;ev.push({e:'skill',seat,k:sk.k});
    if(sk.k==='chrono')rev=true;
    if(sk.k==='nox'){   // 等価交換: swap my pocket with the facing pocket, whole. That is the entire move: no sowing, no goal, the turn passes.
      const x=sk.x,y=R.opp(s,x),mine=get(s,x),theirs=get(s,y);set(s,x,theirs);set(s,y,mine);
      ev.push({e:'swap',seat,x,y,a:mine.length,b:theirs.length});s.last={seat,c:x};return finish(s,ev,false,seat,o);}
    if(sk.k==='gear'){s.wall={c:sk.w,seat:o};}
  }
  const wall=(s.wall&&s.wall.seat===o&&false)?null:null;
  const myWall=(s.wall&&s.wall.seat===seat)?s.wall.c:-1; // wall that blocks me
  const total=2*s.N+2;const step=rev?-1:1;
  // Sowing order: heavy (black) stones leave the pocket first; then the stones in the order they entered (oldest first), so the
  // newest stone goes farthest. From the picked pocket the stones go one per hole, counter-clockwise:
  // own holes -> own goal -> opponent holes (the opponent's goal is skipped).
  let stones=get(s,a.c);set(s,a.c,'');
  stones=stones.split('').filter(t=>t==='k').join('')+stones.split('').filter(t=>t!=='k').join('');
  let c=a.c,lastC=c,lastSt='';
  const MAXF=24;   // frames kept for the animation (a huge pocket is animated for its first 24 stones only)
  const snap=(k,cell)=>{const d=[s.p[0].slice(),s.p[1].slice()];const rem=stones.slice(k);   // stones still in hand are shown in the source pocket
    if(rem){if(a.c<s.N)d[0][a.c]=rem+d[0][a.c];else d[1][a.c-s.N-1]=rem+d[1][a.c-s.N-1];}
    return{p:d,g:[s.goal[0],s.goal[1]],m:s.mana.slice(),c:cell,h:rem.length};};
  if(rec){rec.push(snap(0,-1));ev.push({e:'sow',seat,c:a.c,n:stones.length,fr:rec});}
  for(let i=0;i<stones.length;i++){
    do{c=(c+step+total)%total;}while(c===R.goalCell(s,o)||c===myWall||(c===a.c&&false));
    const st=stones[i];lastC=c;lastSt=st;
    if(isGoal(s,c))enterGoal(s,seat,st);else set(s,c,get(s,c)+st);
    ev.push({e:'drop',c,st});
    if(rec&&rec.length<=MAXF)rec.push(snap(i+1,c));
  }
  let extra=false,special=false;
  if(c===R.goalCell(s,seat)){extra=true;ev.push({e:'extra'});}
  else if(ownPocket(s,seat,c)){
    const op=R.opp(s,c);
    if(get(s,c).length===1&&get(s,op).length>0){
      special=true;
      if(R.capKeep(s)){
        const opn=get(s,op).length;
        if(opn>=R.cap.min){let pts=0;for(const t of get(s,c)+get(s,op))pts+=PTS[t];pts=Math.min(pts,R.cap.max);
          if(!s.bonus)s.bonus=[0,0];s.bonus[seat]+=pts;ev.push({e:'bonus',kind:'cap',seat,c,n:opn,pts});}
      }else{
        const all=get(s,c)+get(s,op);set(s,c,'');set(s,op,'');
        for(const t of all)enterGoal(s,seat,t);ev.push({e:'capture',c,n:all.length});
      }
    }else if(lastSt==='k'){
      const pk=get(s,c);const idx=pk.lastIndexOf('k');special=true;
      set(s,c,pk.slice(0,idx)+pk.slice(idx+1));set(s,op,get(s,op)+'k');ev.push({e:'heavy',c,to:op});
    }
  }else if(!isGoal(s,c)&&lastSt==='r'){
    ev.push({e:'bomb',c,n:get(s,c).length});set(s,c,'');special=true;
  }
  // mirror bonus: facing pockets hold the same number of stones -> their combined point value is added to my score (no mana)
  if(R.bonusOn(s)&&!special&&!isGoal(s,c)){
    const up=get(s,c),dn=get(s,R.opp(s,c));
    if(ownPocket(s,seat,c)&&up.length>=BONUS_MIN&&up.length===dn.length){
      let pts=0;for(const t of up+dn)pts+=PTS[t];pts=Math.min(pts,BONUS_CAP);
      if(!s.bonus)s.bonus=[0,0];s.bonus[seat]+=pts;ev.push({e:'bonus',seat,c,n:up.length,pts});
    }
  }
  if(sk&&sk.k==='sion'){
    const f=get(s,sk.from);
    if(f.length&&sk.from!==a.c){set(s,sk.from,f.slice(0,-1));set(s,sk.to,get(s,sk.to)+f.slice(-1));ev.push({e:'sion'});}
  }
  s.last={seat,c:a.c};
  return finish(s,ev,extra,seat,o);
}
// end check + turn hand-over (shared by a normal move and the Nox swap)
function finish(s,ev,extra,seat,o){
  if(R.pocketsEmpty(s,0)||R.pocketsEmpty(s,1)){
    // stones still left in the pockets are NOT collected and NOT scored (unless the custom rule "sweepEnd" is on): only the goals + bonus points count
    if(R.sweepOn(s)){const sw=[0,0],cnt=[0,0];
      for(const sd of[0,1]){const left=s.p[sd].join('');for(const t of left)sw[sd]+=PTS[t];cnt[sd]=left.length;s.goal[sd]+=left;s.p[sd]=s.p[sd].map(()=>'');}
      if(!s.swept)s.swept=[0,0];s.swept[0]+=sw[0];s.swept[1]+=sw[1];if(sw[0]||sw[1])ev.push({e:'sweep',pts:sw,n:cnt});
    }
    s.over=true;const a0=R.score(s,0),a1=R.score(s,1);s.winner=a0===a1?-1:a0>a1?0:1;ev.push({e:'end'});
  }else if(!extra){
    s.turn=o; if(s.wall&&s.wall.seat===seat)s.wall=null; // wall that blocked me expires after my turn
  }
  return{s,ev,confirmed:true};
}
R.apply=(s0,a)=>core(s0,a,null);
R.applyS=(s0,a)=>core(s0,a,null,true);   // CPU search: no validation, cheap copy
R.applyT=(s0,a)=>core(s0,a,[]);   // same result, plus a 'sow' event holding the step-by-step frames
R.byTime=s=>{const side=sd=>R.sweepOn(s)?s.p[sd].join('').split('').reduce((q,t)=>q+PTS[t],0):0;   // time is up: with the sweep rule the stones on a side count for its owner
  const a0=R.score(s,0)+side(0),a1=R.score(s,1)+side(1);return a0===a1?-1:a0>a1?0:1;};
R.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;return t;};
// legal actions (for AI & validation UI). skills: include limited param set
R.legal=function(s,withSkills){
  const seat=s.turn,out=[];
  for(let i=0;i<s.N;i++){const c=R.cellOf(s,seat,i);if(s.p[seat][i].length)out.push({t:'move',c});}
  if(withSkills&&s.rules.skills&&s.mana[seat]>=5){
    const base=[...out];const k=s.chars[seat];
    if(k==='chrono')base.forEach(a=>out.push({t:'move',c:a.c,sk:{k}}));
    if(k==='nox')for(let x=0;x<s.N;x++){const cx=R.cellOf(s,seat,x);out.push({t:'move',c:cx,sk:{k,x:cx}});}   // the swap is the whole move (R.check drops the useless ones)
    if(k==='gear')for(let w=0;w<s.N;w++)base.forEach(a=>out.push({t:'move',c:a.c,sk:{k,w:R.cellOf(s,seat,w)}}));
    if(k==='sion')base.forEach(a=>{for(let f=0;f<s.N;f++)for(let t=0;t<s.N;t++){if(f===t)continue;if(Math.random()<0.25)out.push({t:'move',c:a.c,sk:{k,from:R.cellOf(s,seat,f),to:R.cellOf(s,seat,t)}});}});
  }
  return out.filter(a=>R.check(s,a)===null);
};
// value of a stone left on a side when leftover stones are NOT scored (the standard rule). Depends on how deep the CPU reads (simulation, 20-30 games each):
//   deep levels (Lv.6+, depth 3+): 0.08 made Lv.9/10 lose to Lv.7 (7-12, 6-13); 1.0 fixes it (Lv10 v Lv7 27-2, Lv9 v Lv7 25-4)
//   shallow levels (Lv.1-5, depth 1): 1.0 made Lv.5 no better than Lv.2 (14-16); 0.08 keeps the order (Lv5 v Lv2 19-1, Lv7 v Lv5 17-3)
R.W_SIDE0=1.0;R.W_SIDE0_LOW=0.08;R._ws=R.W_SIDE0_LOW;
R.W_SIDE=1.0;   // value of a stone left on a side (with the "sweep" rule it ends up in that side owner's goal): 0.3 made deeper searches PLAY WORSE (Lv.10 lost to Lv.7); 1.0 makes the ladder monotonic (simulation, 20 games each)
R.eval=function(s,me){
  const d=R.score(s,me)-R.score(s,1-me);
  let side=0;for(const t of s.p[me].join(''))side+=PTS[t];for(const t of s.p[1-me].join(''))side-=PTS[t];
  return d*3+side*(R.sweepOn(s)?(R.W_SIDE==null?0.3:R.W_SIDE):R._ws)+(s.mana[me]-s.mana[1-me])*0.3;   // with the sweep rule the stones on my side are (mostly) my points
};
R.ai=function(s,d){
  const lv=ADB.lv(d),me=s.turn;
  R._ws=lv>=6?R.W_SIDE0:R.W_SIDE0_LOW;   // side-stone weight for this search (see R.W_SIDE0)
  const pRand=[.8,.55,.35,.18,.05,.04,0,0,0,0][lv-1],noise=[3.5,2.5,1.8,1,.3,1.2,0,0,0,0][lv-1];
  const plain=R.legal(s,false);
  if(Math.random()<pRand)return plain[Math.floor(Math.random()*plain.length)];
  // odd depths only: measured, an even depth (ends on the opponent's reply) played weaker than the next lower odd one (depth 2 < depth 1: 33%; depth 4 < depth 3: 43%)
  const depth=[1,1,1,1,1,3,3,5,7,9][lv-1],lim=lv>=10?1400:lv>=9?1000:600;
  let deadline=Infinity;
  function search(st,dd,alpha,beta){
    if(st.over)return(st.winner===me?1000+dd:st.winner===-1?0:-1000-dd)+R.eval(st,me)*0.01;   // +dd: a win found sooner (more depth left) is better, a loss found sooner is worse
    if(dd===0)return R.eval(st,me);
    if(Date.now()>deadline)throw ADB.TIMEUP;
    const mx=st.turn===me;const l=R.legal(st,false);let best=mx?-1e9:1e9;
    for(const a of l){const r=R.applyS(st,a);const v=search(r.s,r.s.turn===st.turn?dd:dd-1,alpha,beta);
      if(mx){if(v>best)best=v;alpha=Math.max(alpha,v);}else{if(v<best)best=v;beta=Math.min(beta,v);}if(beta<=alpha)break;}
    return best;}
  const cand=lv>=3?R.legal(s,true):plain;
  return ADB.deepen(cand,depth,lim,(a,dd,dl,alpha)=>{deadline=dl;const r=R.applyS(s,a);
    let v=search(r.s,r.s.turn===me?dd:dd-1,noise?-1e9:alpha,1e9)+Math.random()*noise;
    if(a.sk)v+=(R.eval(r.s,me)-R.eval(s,me)>3)?0.5:-1.5;return v;})||plain[0];
};
})(typeof globalThis!=='undefined'?globalThis:window);
