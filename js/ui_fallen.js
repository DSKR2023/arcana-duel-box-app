(function(G){
const ADB=G.ADB,h=ADB.h,F=ADB.fallen;const U=ADB.ui.fallen={};
const C=F.COLS,Rw=F.ROWS,B=F.BIT;
U.setup=(r,ed,on)=>h('div',null,ADB.tog('固有スキル(マナ5で1回使用)',r.skills,v=>on({skills:v}),ed),
  h('div',{class:'mut'},'リアルタイム180秒。1秒に1セル落下(30秒ごとに加速)。左右の端子を導線でつなぐと消去・攻撃。'));
U.summary=r=>`リアルタイム180秒 / スキル${r.skills?'ON':'OFF'}`;
U.hud=(s,seat)=>{const b=s.b[seat];return{mana:s.rules.skills?b.mana:null,lines:[`送信${b.sent} / 消去${b.cleared}`+(b.pend?` / 予告${b.pend}`:'')]};};
const DUR=180000;
const TEAL='#3fd6c2',DIM='#1f8f86';
  function drawTile(g,t,x,y,s,glow){
    g.fillStyle=t.k==='O'?'#5b4630':'#12254a';g.fillRect(x+1,y+1,s-2,s-2);
    if(t.k==='O'){g.strokeStyle='#8a6c48';g.lineWidth=2;g.strokeRect(x+3,y+3,s-6,s-6);g.beginPath();g.moveTo(x+4,y+4);g.lineTo(x+s-4,y+s-4);g.moveTo(x+s-4,y+4);g.lineTo(x+4,y+s-4);g.stroke();return;}
    const cx_=x+s/2,cy=y+s/2;g.lineCap='round';g.lineWidth=Math.max(3,s*0.2);g.strokeStyle=glow?'#9bfff0':TEAL;
    if(glow){g.shadowColor='#6ff';g.shadowBlur=8;}
    g.beginPath();if(t.m&B.N){g.moveTo(cx_,cy);g.lineTo(cx_,y);}if(t.m&B.E){g.moveTo(cx_,cy);g.lineTo(x+s,cy);}if(t.m&B.S){g.moveTo(cx_,cy);g.lineTo(cx_,y+s);}if(t.m&B.W){g.moveTo(cx_,cy);g.lineTo(x,cy);}g.stroke();g.shadowBlur=0;
    g.fillStyle=t.k==='H'?'#e8c978':glow?'#fff':'#bff7ef';g.beginPath();g.arc(cx_,cy,s*0.16,0,7);g.fill();}
  function leftComp(gr){const set=new Set();const st=[];for(let y=0;y<Rw;y++){const t=gr[y][0];if(t&&(t.m&B.W)){set.add(y*C);st.push([0,y]);}}
    while(st.length){const[x,y]=st.pop();for(const[nx,ny,a,bb]of[[x+1,y,B.E,B.W],[x-1,y,B.W,B.E],[x,y+1,B.S,B.N],[x,y-1,B.N,B.S]]){if(nx<0||ny<0||nx>=C||ny>=Rw)continue;const k=ny*C+nx;if(set.has(k))continue;const d=gr[ny][nx],c=gr[y][x];if(d&&(c.m&a)&&(d.m&bb)){set.add(k);st.push([nx,ny]);}}}return set;}

U.drawStatic=function(cv,b,cs,opts){opts=opts||{};const ox=12,ww=10;cv.width=C*cs+24;cv.height=Rw*cs+(opts.next?cs*1.7:0);const g=cv.getContext('2d');
  g.fillStyle='#0a1326';g.fillRect(0,0,cv.width,cv.height);
  for(let y=0;y<Rw;y++){const on=b.grid[y][0]&&(b.grid[y][0].m&B.W),on2=b.grid[y][C-1]&&(b.grid[y][C-1].m&B.E);g.fillStyle=on?'#9bfff0':'#25406a';g.fillRect(1,y*cs+cs*0.35,ww,cs*0.3);g.fillStyle=on2?'#9bfff0':'#25406a';g.fillRect(ox+C*cs,y*cs+cs*0.35,ww,cs*0.3);}
  g.fillStyle='#0f1d3a';g.fillRect(ox,0,C*cs,2*cs);g.fillStyle='#142347';g.fillRect(ox,2*cs,C*cs,(Rw-2)*cs);
  const lc=leftComp(b.grid);for(let y=0;y<Rw;y++)for(let x=0;x<C;x++){const t=b.grid[y][x];if(t)drawTile(g,t,ox+x*cs,y*cs,cs,lc.has(y*C+x));}
  (opts.hl||[]).forEach(([x,y])=>{g.strokeStyle='#ffd966';g.lineWidth=3;g.strokeRect(ox+x*cs+1,y*cs+1,cs-2,cs-2);});
  if(opts.next){g.fillStyle='#9fb0d0';g.font=`${cs*0.55}px sans-serif`;g.fillText('NEXT',2,Rw*cs+cs*1.1);b.queue.slice(0,3).forEach((t,i)=>drawTile(g,t,ox+cs*2.2+i*cs*1.3,Rw*cs+cs*0.25,cs*1.2,false));}
  if(!b.alive){g.fillStyle='#0009';g.fillRect(ox,0,C*cs,Rw*cs);}};
U.mount=function(cx){
  const mode=cx.mode;let fs=cx.state||F.init(cx.rules,cx.seed,cx.first,cx.chars,mode==='local'?'turn':'rt');
  const auth=cx.auth!==false;let el=h('div',{class:'fc'});let alive=true;
  let elapsed=0,last=performance.now(),acc=[0,0],lockT=[0,0],fp=[null,null],sound=0;
  let skillMode=null,skillSel=null,skillT=0,ccw=false;const fx=[];const cur=[null,null];let aiSt=[{},{}];
  const me=cx.seatMe;const humanSeats=mode==='npc'?[0]:mode==='online'?[me]:[0,1];
  const clocks=[ADB.TIME.bank,ADB.TIME.bank];
  const cvs=[h('canvas'),h('canvas')];const ctxs=cvs.map(c=>c.getContext('2d'));
  const CS=[26,26];let mainSeat=0,isWide=true,boxes=[];const padOf=c=>c>=14?12:5;
  const mainOf=()=>mode==='local'?fs.turn:mode==='online'?me:0;
  // PC / tablet: both boards side by side. Phone: my board big, opponent as a mini board.
  // landscape phone (short + touch): my board big, the pad moves to the right of it so nothing needs scrolling
  const landPhone=()=>{try{return window.innerWidth>window.innerHeight&&window.innerHeight<520&&matchMedia('(pointer:coarse)').matches;}catch(e){return false;}};
  function size(){const W=window.innerWidth,H=window.innerHeight,bot=2.9;mainSeat=mainOf();
    const lp=landPhone();document.documentElement.classList.toggle('fc-lp',lp);
    isWide=!lp&&(W>=1060||(W>=620&&H<520));
    if(lp){const mini=6,miniW=C*mini+10;const c=Math.max(10,Math.min(30,Math.floor((W-24-miniW-14-24-220)/C),Math.floor((H-95)/(Rw+bot))));CS[mainSeat]=c;CS[1-mainSeat]=mini;}
    else if(isWide){const per=Math.min((W-48)/2,560);const c=Math.max(10,Math.min(30,Math.floor((per-24)/C),Math.floor((H-(H<520?120:250))/(Rw+bot))));CS[0]=CS[1]=c;}
    else{const mini=6,miniW=C*mini+10;const c=Math.max(12,Math.min(30,Math.floor((W-24-miniW-14-24)/C),Math.floor((H-300)/(Rw+bot))));CS[mainSeat]=c;CS[1-mainSeat]=mini;}
    // the canvas keeps its CSS size (_lw x _lh) but its pixel buffer follows the screen's pixel ratio, so boards stay sharp on phones
    const dpr=Math.max(1,Math.min(3,window.devicePixelRatio||1));
    cvs.forEach((cv,i)=>{const c=CS[i],p=padOf(c);cv._lw=C*c+2*p;cv._lh=Math.round(Rw*c+c*bot);cv._dpr=dpr;cv.width=Math.round(cv._lw*dpr);cv.height=Math.round(cv._lh*dpr);cv.style.width=cv._lw+'px';cv.style.height=cv._lh+'px';});
    if(boxes.length){el.style.flexWrap=isWide?'wrap':'nowrap';el.style.alignItems='flex-start';
      boxes.forEach((bx,i)=>{bx.style.order=isWide?i:(i===mainSeat?0:1);bx.classList.toggle('mini',!isWide&&i!==mainSeat);});}}
  const spawnPiece=seat=>{const b=fs.b[seat];if(!b.piece){fp[seat]=null;return;}fp[seat]={x:F.SPAWN_X,y:0,m:b.piece.m,k:b.piece.k,no:b.pieceNo};acc[seat]=0;lockT[seat]=0;};
  spawnPiece(0);spawnPiece(1);
  const activeSeat=()=>mode==='local'?fs.turn:me;
  const grid=seat=>fs.b[seat].grid;
  const canMove=(seat,dx)=>{const p=fp[seat];const nx=p.x+dx;if(nx<0||nx>=C)return false;return !grid(seat)[Math.floor(p.y)][nx];};
  const grounded=seat=>{const p=fp[seat];const ry=Math.floor(p.y);return ry>=Rw-1||!!grid(seat)[ry+1][p.x];};
  function sendAuth(res,seat){ // after authority state change
    if(cx.send)cx.send({t:'fcs',s:fs,el:elapsed,ev:res&&res.events||[]});}
  function handleEvents(evs){for(const e of evs||[]){
    if(e.e==='clear'){fx.push({seat:e.seat,cells:e.cells,t:performance.now()});ADB.snd.play('connect',e.chain);}
    else if(e.e==='lock')ADB.snd.play('lock');
    else if(e.e==='attack')ADB.snd.play('attack');else if(e.e==='garbage')ADB.snd.play('garbage');
    else if(e.e==='skill'){ADB.snd.play('skill');cx.onSkill&&cx.onSkill(e.seat);}}}
  function applyResult(res,seat){
    if(res.err)return false;fs=res.s;handleEvents(res.events);
    for(const sd of[0,1]){const b=fs.b[sd];if(b.piece&&(!fp[sd]||fp[sd].no!==b.pieceNo))spawnPiece(sd);if(!b.piece)fp[sd]=null;}
    if(mode==='local'&&res.events.some(e=>e.e==='lock')&&!fs.over){const w=fs.turn;fs.turn=1-w;clocks[w]=Math.min(ADB.TIME.cap,clocks[w]+ADB.TIME.add);}
    if(cx.onStep)cx.onStep(res.events,fs);
    if(auth)sendAuth(res,seat);
    if(fs.over)finish(fs.winner,'ko');return true;}
  function finish(w,reason){if(!alive||cx.done)return;cx.done=true;const b=fs.b;
    cx.onEnd({winner:w,reason,scores:[b[0].sent,b[1].sent],detail:[`送信${b[0].sent}/消去${b[0].cleared}`,`送信${b[1].sent}/消去${b[1].cleared}`],ms:Math.min(elapsed,DUR)});}
  function lockNow(seat){const p=fp[seat];if(!p)return;
    if(auth){const r=F.lock(fs,seat,p.x,p.m);if(r.err){fp[seat]=null;return;}fp[seat]=null;applyResult(r,seat);}
    else{cx.send({t:'fc',op:'lock',x:p.x,m:p.m,no:p.no});fp[seat]=null;}}
  function doSkill(seat,a){
    if(auth){const r=F.skill(fs,seat,a);if(r.err){ADB.snd.play('err');return;}applyResult(r,seat);}
    else cx.send({t:'fc',op:'skill',a});}
  // network in
  cx.onMsg=function(m){
    if(m.t==='fcs'&&!auth){fs=m.s;elapsed=m.el;handleEvents(m.ev);if(cx.onStep&&m.ev&&m.ev.length)cx.onStep(m.ev,fs);for(const sd of[0,1]){const b=fs.b[sd];if(sd===me){if(b.piece&&(!fp[sd]||fp[sd].no!==b.pieceNo))spawnPiece(sd);if(!b.piece)fp[sd]=null;}}
      if(fs.over&&!cx.done){cx.done=true;}}
    else if(m.t==='fc'&&auth){const seat=1;
      if(m.op==='lock'){const b=fs.b[seat];if(b.piece&&b.pieceNo===m.no){const r=F.lock(fs,seat,m.x,m.m);if(!r.err)applyResult(r,seat);}else cx.send({t:'fcs',s:fs,el:elapsed,ev:[]});}
      else if(m.op==='skill'){doSkill(seat,m.a);}}
    else if(m.t==='fcc'){cur[m.seat]=m;}};
  // input
  function act(seat,k){
    if(cx.done||fs.over)return;const p=fp[seat];if(!p)return;
    if(mode==='local'&&seat!==fs.turn)return;
    if(k==='L'&&canMove(seat,-1))p.x--;else if(k==='R'&&canMove(seat,1))p.x++;
    else if(k==='rot'){let m=F.rotm(p.m);p.m=m;}else if(k==='rotc'){let m=p.m;for(let i=0;i<3;i++)m=F.rotm(m);p.m=m;}
    else if(k==='hard'){ADB.snd.play('hard');lockNow(seat);}
    else if(k==='soft'){const ry=Math.floor(p.y);if(!grounded(seat)){p.y=ry+1;acc[seat]=0;}}
    if(k==='L'||k==='R')ADB.snd.play('fmove');else if(k==='rot'||k==='rotc')ADB.snd.play('rot');}
  function skillBtn(seat){
    const b=fs.b[seat];if(!fs.rules.skills||b.mana<5||fs.over)return;
    if(skillMode){skillMode=null;skillSel=null;return;}
    const ch=fs.chars[seat];
    if(ch==='nox'||ch==='gear'){doSkill(seat,{k:ch});return;}
    skillMode=ch;skillSel=null;skillT=performance.now();ADB.snd.play('skill');}
  const key=e=>{if(!alive||['INPUT','TEXTAREA'].includes(document.activeElement&&document.activeElement.tagName))return;
    const seat=activeSeat();const map={ArrowLeft:'L',ArrowRight:'R',ArrowUp:'rot',x:'rot',X:'rot',z:'rotc',Z:'rotc',' ':'hard',ArrowDown:'soft'};
    if(mode==='local'){const m2={a:'L',d:'R',w:'rot',s:'soft',q:'rotc',e:'rot'};if(m2[e.key])act(seat,m2[e.key]);}
    if(map[e.key]){e.preventDefault();act(seat,map[e.key]);}
    if(e.key==='Shift'||e.key==='c'||e.key==='C'){skillBtn(seat);}
    if(e.key==='Escape'){skillMode=null;skillSel=null;}};
  document.addEventListener('keydown',key);
  const colAt=(seat,ev)=>{const c=cvs[seat],r=c.getBoundingClientRect();return Math.floor(((ev.clientX-r.left)*(c._lw/r.width)-padOf(CS[seat]))/CS[seat]);};
  const rowAt=(seat,ev)=>{const c=cvs[seat],r=c.getBoundingClientRect();return Math.floor(((ev.clientY-r.top)*(c._lh/r.height))/CS[seat]);};
  let gest=null;
  cvs.forEach((c,seat)=>{
    c.addEventListener('pointerdown',ev=>{const sk=activeSeat();
      if(skillMode){if(seat!==sk)return;const gx=colAt(seat,ev),gy=rowAt(seat,ev);if(gx<0||gx>=C||gy<0||gy>=Rw)return;
        if(skillMode==='chrono'){const a={k:'chrono',x:gx,y:gy,ccw:ccw||ev.button===2||ev.shiftKey};if(F.skillCheck(fs,sk,a)){ADB.snd.play('err');return;}skillMode=null;doSkill(sk,a);}
        else if(skillMode==='sion'){if(!skillSel){if(fs.b[sk].grid[gy][gx]&&fs.b[sk].grid[gy][gx].k!=='O')skillSel=[gx,gy];}
          else{const a={k:'sion',x:skillSel[0],y:skillSel[1],dx:gx-skillSel[0],dy:gy-skillSel[1]};if(F.skillCheck(fs,sk,a)){ADB.snd.play('err');skillSel=null;return;}skillMode=null;skillSel=null;doSkill(sk,a);}}
        return;}
      if(seat!==sk||cx.done||fs.over||!fp[seat])return;if(ev.pointerType==='mouse'&&ev.button!==0)return;
      gest={seat,x0:ev.clientX,y0:ev.clientY,t0:performance.now(),moved:false,id:ev.pointerId};try{c.setPointerCapture(ev.pointerId);}catch(e){}});
    // touch: drag = the piece follows the finger, tap = rotate, quick flick down = hard drop
    c.addEventListener('pointermove',ev=>{const g=gest;if(!g||g.seat!==seat||ev.pointerId!==g.id)return;if(Math.abs(ev.clientX-g.x0)>10)g.moved=true;
      if(g.moved){const p=fp[seat];if(!p)return;const tc=Math.max(0,Math.min(C-1,colAt(seat,ev)));let n=0;while(p.x!==tc&&n++<12){const d=tc>p.x?1:-1;if(!canMove(seat,d))break;p.x+=d;ADB.snd.play('fmove');}}});
    const end=ev=>{const g=gest;if(!g||g.seat!==seat||ev.pointerId!==g.id)return;gest=null;if(ev.type==='pointercancel')return;
      const dx=ev.clientX-g.x0,dy=ev.clientY-g.y0,dt=Math.max(1,performance.now()-g.t0);
      if(!g.moved&&Math.abs(dy)<12&&dt<350)act(seat,'rot');else if(dy>45&&Math.abs(dx)<60&&dy/dt>0.35)act(seat,'hard');};
    c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);});
  cvs.forEach(c=>c.addEventListener('contextmenu',e=>e.preventDefault()));
  // draw
  function draw(seat,now){
    const cs=CS[seat],g=ctxs[seat],cv=cvs[seat],b=fs.b[seat],ox=padOf(cs),ww=ox-2;const dp=cv._dpr||1,LW=cv._lw||cv.width,LH=cv._lh||cv.height;g.setTransform(dp,0,0,dp,0,0);g.clearRect(0,0,LW,LH);
    g.fillStyle='#0a1326';g.fillRect(0,0,LW,LH);
    // walls
    for(let y=0;y<Rw;y++){const on=(b.grid[y][0]&&(b.grid[y][0].m&B.W)),on2=(b.grid[y][C-1]&&(b.grid[y][C-1].m&B.E));
      g.fillStyle=on?'#9bfff0':'#25406a';g.fillRect(1,y*cs+cs*0.35,ww,cs*0.3);g.fillStyle=on2?'#9bfff0':'#25406a';g.fillRect(ox+C*cs,y*cs+cs*0.35,ww,cs*0.3);}
    g.fillStyle='#0f1d3a';g.fillRect(ox,0,C*cs,2*cs);g.fillStyle='#142347';g.fillRect(ox,2*cs,C*cs,(Rw-2)*cs);
    g.strokeStyle='#223a66';g.lineWidth=1;for(let x=0;x<=C;x++){g.beginPath();g.moveTo(ox+x*cs,0);g.lineTo(ox+x*cs,Rw*cs);g.stroke();}for(let y=0;y<=Rw;y++){g.beginPath();g.moveTo(ox,y*cs);g.lineTo(ox+C*cs,y*cs);g.stroke();}
    if(cs>=14){g.fillStyle='#e8c97899';g.font=`${cs*0.4}px sans-serif`;g.fillText('出現領域',ox+3,cs*0.6);}
    const lc=leftComp(b.grid);
    for(let y=0;y<Rw;y++)for(let x=0;x<C;x++){const t=b.grid[y][x];if(t)drawTile(g,t,ox+x*cs,y*cs,cs,lc.has(y*C+x));}
    // clear flashes
    for(const f of fx){if(f.seat!==seat)continue;const a=1-(now-f.t)/380;if(a<=0)continue;g.fillStyle=`rgba(255,255,255,${a*0.8})`;for(const[x,y]of f.cells)g.fillRect(ox+x*cs,y*cs,cs,cs);}
    // falling piece
    const p=fp[seat];
    if(p&&!fs.over){const ry=Math.floor(p.y);const land=F.landing(b.grid,p.x);
      if(land>=0){g.globalAlpha=.25;drawTile(g,{k:p.k,m:p.m},ox+p.x*cs,land*cs,cs,false);g.globalAlpha=1;}
      drawTile(g,{k:p.k,m:p.m},ox+p.x*cs,p.y*cs,cs,true);g.strokeStyle='#e8c978';g.lineWidth=2;g.strokeRect(ox+p.x*cs+1,p.y*cs+1,cs-2,cs-2);}
    else if(!p&&cur[seat]&&seat!==activeSeat()&&mode==='online'){const c=cur[seat];g.globalAlpha=.6;drawTile(g,{k:'I',m:c.m},ox+c.x*cs,c.y*cs,cs,false);g.globalAlpha=1;}
    // skill selection
    if(skillMode&&seat===activeSeat()){g.strokeStyle='#7ab8ff';g.lineWidth=2;g.strokeRect(ox,0,C*cs,Rw*cs);if(skillSel){g.strokeStyle='#fff';g.strokeRect(ox+skillSel[0]*cs,skillSel[1]*cs,cs,cs);}}
    // pending
    if(b.pend){g.fillStyle='#ff6b6b';if(cs>=14){g.font=`bold ${cs*0.6}px sans-serif`;g.fillText('⚠ 予告 '+b.pend,ox+C*cs-cs*3.6,cs*1.5);}else g.fillRect(ox+C*cs+1,Math.max(0,(Rw-b.pend)*cs),3,Math.min(Rw,b.pend)*cs);}
    if(!b.alive){g.fillStyle='#0009';g.fillRect(ox,0,C*cs,Rw*cs);}
    // next + mana strip
    const by=Rw*cs;if(cs>=14){g.fillStyle='#9fb0d0';g.font=`${cs*0.5}px sans-serif`;g.fillText('NEXT',4,by+cs*0.95);}
    for(let i=0;i<3;i++){const t=b.queue[i];if(t)drawTile(g,t,ox+cs*1.6+i*cs*1.15,by+cs*0.3,cs,false);}
    if(cs>=14){g.fillStyle='#9fb0d0';g.font=`${cs*0.45}px sans-serif`;g.fillText('マナ',4,by+cs*2.35);}
    for(let i=0;i<5;i++){g.fillStyle=i<b.mana?(b.mana>=5?'#e8c978':'#7ab8ff'):'#2a3858';g.fillRect(ox+cs*1.6+i*cs*1.0,by+cs*1.95,cs*0.85,cs*0.5);}
  }
  let aiLast=[0,0],hudT=0,curT=0,alarmT=2;
  function aiTick(seat,dt,now){
    const st=aiSt[seat],p=fp[seat];if(!p||fs.over)return;
    const diff=ADB.lv(cx.diff);const sp=[[1.8,1.5,1.25,1,.8,.65,.5,.4,.32,.25][diff-1],[.2,.17,.15,.13,.11,.095,.08,.07,.06,.05][diff-1]];
    if(st.no!==p.no){st.no=p.no;st.t=sp[0]*(0.6+Math.random()*0.8);st.plan=null;st.wait=true;st.mt=0;}
    if(st.wait){st.t-=dt;if(st.t<=0){st.wait=false;st.plan=F.plan(fs,seat,diff)||{x:p.x,m:p.m};const sk=F.planSkill(fs,seat,diff);if(sk&&diff>=4)doSkill(seat,sk);if(!fp[seat])return;}return;}
    st.mt=(st.mt||0)-dt;if(st.mt>0)return;st.mt=sp[1];
    if(p.m!==st.plan.m){p.m=F.rotm(p.m);return;}
    if(p.x<st.plan.x){if(canMove(seat,1)){p.x++;return;}lockNow(seat);return;}if(p.x>st.plan.x){if(canMove(seat,-1)){p.x--;return;}lockNow(seat);return;}
    if(p.x===st.plan.x&&p.m===st.plan.m){if(diff<=3&&!grounded(seat)){p.y=Math.min(Rw-1,Math.floor(p.y)+1);st.mt=0.08;}else lockNow(seat);}}
  let raf;
  function loop(now){
    if(!alive)return;raf=requestAnimationFrame(loop);if(!isWide&&mainOf()!==mainSeat)size();const dt=Math.min(0.1,(now-last)/1000);last=now;
    if(!fs.over&&!cx.done){
      if(mode!=='local'){elapsed+=dt*1000;
        if(auth){
          const frozen=skillMode&&performance.now()-skillT<8000;
          for(const seat of[0,1]){const p=fp[seat];if(!p)continue;
            if(humanSeats.includes(seat)&&skillMode&&seat===activeSeat()&&frozen)continue;
            if(!(humanSeats.includes(seat))&&mode==='npc')aiTick(seat,dt,now);
            if(!fp[seat])continue;
            acc[seat]+=dt;const iv=(humanSeats.includes(seat)&&softHeld[seat])?0.05:F.interval(elapsed);
            if(acc[seat]>=iv){acc[seat]-=iv;if(!grounded(seat))p.y=Math.floor(p.y)+1;}
            if(grounded(seat)){lockT[seat]+=dt;if(lockT[seat]>0.35){lockT[seat]=0;lockNow(seat);}}else lockT[seat]=0;}
          if(elapsed>=DUR&&!cx.done){finish(F.byTime(fs),'time');}
        }else{ // guest: simulate own piece only
          const seat=me;const p=fp[seat];if(p){acc[seat]+=dt;const iv=softHeld[seat]?0.05:F.interval(elapsed);
            if(acc[seat]>=iv){acc[seat]-=iv;if(!grounded(seat))p.y=Math.floor(p.y)+1;}
            if(grounded(seat)){lockT[seat]+=dt;if(lockT[seat]>0.35){lockT[seat]=0;lockNow(seat);}}else lockT[seat]=0;}}
      }else{ // practice turn mode: clocks
        const t=fs.turn;clocks[t]-=dt*1000;elapsed+=dt*1000;
        if(clocks[t]<=0&&!cx.done){fs=F.forfeit(fs,t);finish(fs.winner,'time');}
        else if(elapsed>=ADB.TIME.eventMax&&!cx.done){finish(F.byTime(fs),'time');}}
      if(skillMode&&performance.now()-skillT>8000){skillMode=null;skillSel=null;}
      curT+=dt;if(curT>0.2&&mode==='online'&&cx.send&&fp[me]){curT=0;cx.send({t:'fcc',seat:me,x:fp[me].x,y:fp[me].y,m:fp[me].m});}
    }
    for(let i=fx.length-1;i>=0;i--)if(now-fx[i].t>400)fx.splice(i,1);
    draw(0,now);draw(1,now);
    alarmT-=dt;if(alarmT<=0){alarmT=1.6;const mb=fs.b[mainOf()];if(mb&&mb.alive&&!fs.over){const top=mb.grid.findIndex(r=>r.some(Boolean));if(top>=0&&top<=4)ADB.snd.play('alarm');}}
    hudT+=dt;if(hudT>0.2){hudT=0;cx.onHud&&cx.onHud(fs,mode==='local'?clocks:null,elapsed,skillMode);}
  }
  const softHeld=[false,false];
  const ku=e=>{if(e.key==='ArrowDown')softHeld[me>=0?me:0]=false;if(e.key==='s'||e.key==='S')softHeld[0]=false;};
  const kd=e=>{if(e.key==='ArrowDown'&&mode!=='local')softHeld[me>=0?me:0]=true;};
  document.addEventListener('keyup',ku);document.addEventListener('keydown',kd);
  // layout
  const names=cx.names||['P1','P2'];
  boxes=[0,1].map(seat=>h('div',{class:'fcb'},h('div',{class:'mut fcname'},names[seat]),cvs[seat]));
  const padBtn=(t,aria,down,up,cls)=>h('button',{class:'btn '+(cls||''),'aria-label':aria,onpointerdown:e=>{e.preventDefault();down();},onpointerup:up||null,onpointerleave:up||null,onpointercancel:up||null},t);
  const stopSoft=()=>{softHeld[0]=softHeld[1]=false;};
  const pad=h('div',{class:'pad'},padBtn('◀','左',()=>act(activeSeat(),'L')),padBtn('⟳','回転',()=>act(activeSeat(),'rot')),padBtn('▶','右',()=>act(activeSeat(),'R')),
    padBtn('▼','下(長押しで加速)',()=>{if(mode==='local')act(activeSeat(),'soft');else softHeld[activeSeat()]=true;},stopSoft),padBtn('⤓ 即落下','即落下',()=>act(activeSeat(),'hard'),null,'pri'));
  const ctl=h('div',{class:'col',style:{alignItems:'center',width:'100%'}});
  const skillB=h('button',{class:'btn',onclick:()=>skillBtn(activeSeat())},'スキル(Shift/C)');
  const ccwB=h('button',{class:'btn sm',onclick:()=>{ccw=!ccw;ccwB.textContent=ccw?'回転方向:左回り':'回転方向:右回り';}},'回転方向:右回り');
  el.append(...boxes);size();window.addEventListener('resize',size);
  ctl.append(h('div',{class:'mut center fcl'},h('div',{class:'kbd'},mode==='local'?'練習モード(交互に1手ずつ)  ←→移動 ↑回転 Space即落下 Shift/Cスキル':'←→移動  ↑/X回転  Z逆回転  ↓加速  Space即落下  Shift/Cスキル'),h('div',{class:'tch'},mode==='local'?'練習モード:盤面ドラッグで移動・タップで回転・下フリックで即落下':'盤面をドラッグで移動・タップで回転・下フリックで即落下')),pad,h('div',{class:'actions'},skillB,ccwB));
  const root=h('div',{class:'fcroot',style:{width:'100%'}},el,ctl);
  raf=requestAnimationFrame(loop);
  return{el:root,destroy(){alive=false;cancelAnimationFrame(raf);document.documentElement.classList.remove('fc-lp');document.removeEventListener('keydown',key);document.removeEventListener('keydown',kd);document.removeEventListener('keyup',ku);window.removeEventListener('resize',size);},
    getState:()=>fs,getPiece:s=>fp[s],onMsg:m=>cx.onMsg(m),setState(s){fs=s;}};
};
})(window);
