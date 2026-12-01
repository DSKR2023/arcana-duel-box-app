(function(G){
const ADB=G.ADB,h=ADB.h,F=ADB.fallen;const U=ADB.ui.fallen={};
const C=F.COLS,Rw=F.ROWS,B=F.BIT;
const WINN={score:'点数',cleared:'消した数',sent:'送った数'};
U.setup=(r,ed,on)=>h('div',null,ADB.tog('固有スキル(マナ5で1回使用)',r.skills,v=>on({skills:v}),ed),
  ADB.tog('大きいピースを出す(2連・4連の塊)',!!r.big,v=>on({big:v}),ed),
  ADB.seg('勝敗の決め方(時間切れ)',[{v:'score',t:'点数'},{v:'cleared',t:'消した数'},{v:'sent',t:'送った数'}],r.win||'score',v=>on({win:v}),ed),
  h('div',{class:'mut'},'リアルタイム180秒。1秒に1セル落下(30秒ごとに加速)。左端子(青)と右端子(赤)を導線でつなぐと消去・攻撃。時間切れは選んだ基準の多い方が勝ち(同じなら次の基準→引き分け)。点数=消したセル×10+連鎖ボーナス+全消し1000。'));
U.summary=r=>`リアルタイム180秒 / スキル${r.skills?'ON':'OFF'} / 大ピース${r.big?'ON':'OFF'} / 勝敗:${WINN[r.win||'score']}`;
U.hud=(s,seat)=>{const b=s.b[seat];return{mana:s.rules.skills?b.mana:null,lines:[`点${b.score|0} / 送信${b.sent} / 消去${b.cleared}`+(b.pend?` / 予告${b.pend}`:'')]};};
const DUR=180000;
const COLN='#8fa3c7',COLL='#4da3ff',COLR='#ff6674',COLB='#d9b8ff';
const GL='#a8d2ff',GR='#ffb3b9';
// side: 0 neutral / 1 connected to the LEFT wall (blue) / 2 connected to the RIGHT wall (red) / 3 both / 4 falling piece
function drawTile(g,t,x,y,s,side){
  const O=t.k==='O';
  g.fillStyle=O?'#5b4630':side===1?'#0f2d57':side===2?'#3d1a2c':side===3?'#3a2d5c':'#12254a';g.fillRect(x+1,y+1,s-2,s-2);
  if(O){g.strokeStyle='#8a6c48';g.lineWidth=2;g.strokeRect(x+3,y+3,s-6,s-6);g.beginPath();g.moveTo(x+4,y+4);g.lineTo(x+s-4,y+s-4);g.moveTo(x+s-4,y+4);g.lineTo(x+4,y+s-4);g.stroke();return;}
  const cx_=x+s/2,cy=y+s/2;g.lineCap='round';g.lineWidth=Math.max(3,s*0.2);
  g.strokeStyle=side===1?COLL:side===2?COLR:side===3?COLB:side===4?'#dff3ff':COLN;
  if(side&&side!==4){g.shadowColor=side===1?'#4da3ff':side===2?'#ff6674':'#d9b8ff';g.shadowBlur=8;}
  g.beginPath();if(t.m&B.N){g.moveTo(cx_,cy);g.lineTo(cx_,y);}if(t.m&B.E){g.moveTo(cx_,cy);g.lineTo(x+s,cy);}if(t.m&B.S){g.moveTo(cx_,cy);g.lineTo(cx_,y+s);}if(t.m&B.W){g.moveTo(cx_,cy);g.lineTo(x,cy);}g.stroke();g.shadowBlur=0;
  g.fillStyle=t.k==='H'?'#e8c978':side===1?GL:side===2?GR:side===3?'#fff':side===4?'#fff':'#dbe5f7';g.beginPath();g.arc(cx_,cy,s*0.16,0,7);g.fill();}
// tiles hanging off one wall (side 0 = left terminal, 1 = right terminal)
function wcomp(gr,side){const set=new Set();const st=[];const x0=side?C-1:0,bit=side?B.E:B.W;
  for(let y=0;y<Rw;y++){const t=gr[y][x0];if(t&&(t.m&bit)){set.add(y*C+x0);st.push([x0,y]);}}
  while(st.length){const[x,y]=st.pop();for(const[nx,ny,a,bb]of[[x+1,y,B.E,B.W],[x-1,y,B.W,B.E],[x,y+1,B.S,B.N],[x,y-1,B.N,B.S]]){if(nx<0||ny<0||nx>=C||ny>=Rw)continue;const k=ny*C+nx;if(set.has(k))continue;const d=gr[ny][nx],c=gr[y][x];if(d&&(c.m&a)&&(d.m&bb)){set.add(k);st.push([nx,ny]);}}}return set;}
// a whole (possibly multi-tile) piece fitted into a box
function drawPieceFit(g,pc,x,y,w,hh,maxTile){const cs=F.cells(pc,F.baseO(pc));const t=Math.min(maxTile,w/cs.w,hh/cs.h);const ox=x+(w-t*cs.w)/2,oy=y+(hh-t*cs.h)/2;
  for(const c of cs.cells)drawTile(g,c,ox+c.dx*t,oy+c.dy*t,t,0);}

U.drawStatic=function(cv,b,cs,opts){opts=opts||{};const ox=12,ww=10;cv.width=C*cs+24;cv.height=Rw*cs+(opts.next?cs*1.7:0);const g=cv.getContext('2d');
  g.fillStyle='#0a1326';g.fillRect(0,0,cv.width,cv.height);
  const lc=wcomp(b.grid,0),rc=wcomp(b.grid,1);
  for(let y=0;y<Rw;y++){const on=b.grid[y][0]&&(b.grid[y][0].m&B.W),on2=b.grid[y][C-1]&&(b.grid[y][C-1].m&B.E);g.fillStyle=on?GL:'#25406a';g.fillRect(1,y*cs+cs*0.35,ww,cs*0.3);g.fillStyle=on2?GR:'#25406a';g.fillRect(ox+C*cs,y*cs+cs*0.35,ww,cs*0.3);}
  g.fillStyle='#0f1d3a';g.fillRect(ox,0,C*cs,2*cs);g.fillStyle='#142347';g.fillRect(ox,2*cs,C*cs,(Rw-2)*cs);
  for(let y=0;y<Rw;y++)for(let x=0;x<C;x++){const t=b.grid[y][x];if(t){const k=y*C+x;drawTile(g,t,ox+x*cs,y*cs,cs,(lc.has(k)?1:0)|(rc.has(k)?2:0));}}
  (opts.hl||[]).forEach(([x,y])=>{g.strokeStyle='#ffd966';g.lineWidth=3;g.strokeRect(ox+x*cs+1,y*cs+1,cs-2,cs-2);});
  if(opts.next){g.fillStyle='#9fb0d0';g.font=`${cs*0.55}px sans-serif`;g.fillText('NEXT',2,Rw*cs+cs*1.1);b.queue.slice(0,3).forEach((t,i)=>drawPieceFit(g,t,ox+cs*2.2+i*cs*1.3,Rw*cs+cs*0.25,cs*1.2,cs*1.2,cs*1.2));}
  if(!b.alive){g.fillStyle='#0009';g.fillRect(ox,0,C*cs,Rw*cs);}};

U.mount=function(cx){
  const mode=cx.mode;let fs=cx.state||F.init(cx.rules,cx.seed,cx.first,cx.chars,mode==='local'?'turn':'rt');
  const auth=cx.auth!==false;let el=h('div',{class:'fc'});let alive=true;
  let elapsed=0,last=performance.now(),acc=[0,0],lockT=[0,0],fp=[null,null];
  let tg=null,ccw=false,paused=false;                    // tg = skill targeting {mode,cx,cy,sel,dir,age}
  const fx=[],gfall=[],banners=[];const cur=[null,null];let aiSt=[{},{}];const lastLock=[null,null];
  const me=cx.seatMe;
  const aiSeats=cx.aiSeats||(mode==='npc'?[1]:[]);
  const humanSeats=mode==='online'?[me]:[0,1].filter(s=>!aiSeats.includes(s));
  const clocks=[ADB.TIME.bank,ADB.TIME.bank];
  const cvs=[h('canvas'),h('canvas')];const ctxs=cvs.map(c=>c.getContext('2d'));
  const CS=[26,26];let mainSeat=0,isWide=true,boxes=[];const padOf=c=>c>=14?12:5;const topOf=c=>c>=14?Math.round(c*1.3):0;   // header strip above the board: incoming-garbage warning
  const mainOf=()=>mode==='local'?fs.turn:mode==='online'?me:0;
  const coarse=()=>{try{return matchMedia('(pointer:coarse)').matches;}catch(e){return false;}};
  // while a Fallen board is on screen, skill cut-ins are always the small bottom banner (never full screen)
  const cutOrig=ADB.cutin&&ADB.cutin.show;let cutWrap=null;
  if(cutOrig){cutWrap=o=>cutOrig.call(ADB.cutin,Object.assign({},o,{compact:true}));ADB.cutin.show=cutWrap;}
  // PC / tablet: both boards side by side. Phone: my board big, opponent as a mini board.
  // landscape phone (short + touch): my board big, the pad moves to the right of it so nothing needs scrolling
  const landPhone=()=>{try{return window.innerWidth>window.innerHeight&&window.innerHeight<520&&matchMedia('(pointer:coarse)').matches;}catch(e){return false;}};
  function size(){const W=window.innerWidth,H=window.innerHeight,bot=4.2;mainSeat=mainOf();
    const lp=landPhone();document.documentElement.classList.toggle('fc-lp',lp);
    isWide=!lp&&(W>=1060||(W>=620&&H<520));
    if(lp){const mini=6,miniW=C*mini+10;const c=Math.max(10,Math.min(30,Math.floor((W-24-miniW-14-24-220)/C),Math.floor((H-95)/(Rw+bot))));CS[mainSeat]=c;CS[1-mainSeat]=mini;}
    else if(isWide){const per=Math.min((W-48)/2,560);const c=Math.max(10,Math.min(30,Math.floor((per-24)/C),Math.floor((H-(H<520?120:250))/(Rw+bot))));CS[0]=CS[1]=c;}
    else{const mini=6,miniW=C*mini+10;const c=Math.max(12,Math.min(30,Math.floor((W-24-miniW-14-24)/C),Math.floor((H-(coarse()?335:300))/(Rw+bot))));CS[mainSeat]=c;CS[1-mainSeat]=mini;}
    // the canvas keeps its CSS size (_lw x _lh) but its pixel buffer follows the screen's pixel ratio, so boards stay sharp on phones
    const dpr=Math.max(1,Math.min(3,window.devicePixelRatio||1));
    cvs.forEach((cv,i)=>{const c=CS[i],p=padOf(c);cv._lw=C*c+2*p;cv._lh=Math.round(Rw*c+c*(bot-1.3))+topOf(c);cv._dpr=dpr;cv.width=Math.round(cv._lw*dpr);cv.height=Math.round(cv._lh*dpr);cv.style.width=cv._lw+'px';cv.style.height=cv._lh+'px';});
    if(boxes.length){el.style.flexWrap=isWide?'wrap':'nowrap';el.style.alignItems='flex-start';
      boxes.forEach((bx,i)=>{bx.style.order=isWide?i:(i===mainSeat?0:1);bx.classList.toggle('mini',!isWide&&i!==mainSeat);});}}
  const isMine=seat=>mode!=='local'&&humanSeats.includes(seat);   // voice lines only for the local player's own board
  const spawnPiece=seat=>{const b=fs.b[seat];if(!b.piece){fp[seat]=null;return;}const pc=b.piece;fp[seat]={x:F.SPAWN_X,y:0,m:F.baseO(pc),k:pc.k,sh:pc.sh,c:pc.c,no:b.pieceNo};acc[seat]=0;lockT[seat]=0;};
  spawnPiece(0);spawnPiece(1);
  const activeSeat=()=>mode==='local'?fs.turn:mode==='online'?me:0;
  const grid=seat=>fs.b[seat].grid;
  const pcells=seat=>F.cells(fp[seat],fp[seat].m);
  const canMove=(seat,dx)=>{const p=fp[seat];return F.fits(grid(seat),pcells(seat).cells,p.x+dx,Math.floor(p.y));};
  const grounded=seat=>{const p=fp[seat];return!F.fits(grid(seat),pcells(seat).cells,p.x,Math.floor(p.y)+1);};
  // rotate the falling piece as a unit (small wall kicks: sideways, then one row up)
  function rotate(seat,dir){const p=fp[seat];if(!p)return false;const gr=grid(seat),ry=Math.floor(p.y);const o2=F.rotO(p,p.m,dir),cs=F.cells(p,o2);
    for(const dy of[0,-1])for(const dx of[0,-1,1,-2,2]){const x=Math.max(0,Math.min(C-cs.w,p.x+dx)),y=ry+dy;if(y<0)continue;if(F.fits(gr,cs.cells,x,y)){p.m=o2;p.x=x;p.y=y;return true;}}
    return false;}
  function sendAuth(res,seat){ // after authority state change
    if(cx.send)cx.send({t:'fcs',s:fs,el:elapsed,ev:res&&res.events||[]});}
  function handleEvents(evs){for(const e of evs||[]){const now=performance.now();
    if(e.e==='clear'){fx.push({seat:e.seat,cells:e.cells,t:now});ADB.snd.play('connect',e.chain);if(e.chain>=2&&isMine(e.seat)&&ADB.voice)ADB.voice.event('chain',{n:e.chain});}
    else if(e.e==='lock'){lastLock[e.seat]=e.cells&&e.cells.length?e.cells[0]:[e.x,e.y];ADB.snd.play('lock');}
    else if(e.e==='attack')ADB.snd.play('attack');
    else if(e.e==='garbage'){const L=e.cells.length;e.cells.forEach(([x,y],i)=>gfall.push({seat:e.seat,x,y,t:now+i*55,d:260+Math.min(y,15)*22}));ADB.snd.play('garbage');if(isMine(e.seat)&&ADB.voice)ADB.voice.event('short');}
    else if(e.e==='allclear'){banners.push({seat:e.seat,t:now,text:'ALL CLEAR!',sub:'+5攻撃 / +1マナ / +1000点'});ADB.snd.play('mana');}
    else if(e.e==='hold')ADB.snd.play('swap');
    else if(e.e==='skill'){ADB.snd.play('skill');cx.onSkill&&cx.onSkill(e.seat);}}}
  function applyResult(res,seat){
    if(res.err)return false;fs=res.s;handleEvents(res.events);
    for(const sd of[0,1]){const b=fs.b[sd];if(b.piece&&(!fp[sd]||fp[sd].no!==b.pieceNo))spawnPiece(sd);if(!b.piece)fp[sd]=null;}
    if(mode==='local'&&res.events.some(e=>e.e==='lock')&&!fs.over){const w=fs.turn;fs.turn=1-w;clocks[w]=Math.min(ADB.TIME.cap,clocks[w]+ADB.TIME.add);}
    if(cx.onStep)cx.onStep(res.events,fs);
    if(auth)sendAuth(res,seat);
    if(fs.over)finish(fs.winner,'ko');return true;}
  function finish(w,reason){if(!alive||cx.done)return;cx.done=true;const b=fs.b;
    const dt=x=>`点${x.score|0}/送信${x.sent}/消去${x.cleared}`;
    cx.onEnd({winner:w,reason,scores:[b[0].score|0,b[1].score|0],detail:[dt(b[0]),dt(b[1])],ms:Math.min(elapsed,DUR)});}
  // lock the falling piece; if its column no longer fits (state changed under it) look for the nearest column that does
  function tryLock(seat,p){let r=F.lock(fs,seat,p.x,p.m);
    if(r.err==='column'){const pc=fs.b[seat].piece;if(pc){const cs=F.cells(pc,p.m);for(let d=1;d<C&&r.err;d++)for(const x of[p.x-d,p.x+d]){if(x<0||x+cs.w>C)continue;const r2=F.lock(fs,seat,x,p.m);if(!r2.err){r=r2;break;}}}}
    return r;}
  function lockNow(seat){const p=fp[seat];if(!p)return;
    if(auth){const r=tryLock(seat,p);fp[seat]=null;
      if(r.err){if(r.err==='column')applyResult({s:F.kill(fs,seat),events:[]},seat);return;}
      applyResult(r,seat);}
    else{cx.send({t:'fc',op:'lock',x:p.x,m:p.m,no:p.no});fp[seat]=null;}}
  function doHold(seat){const p=fp[seat];if(!p)return;
    if(fs.b[seat].held||p.holdSent){ADB.snd.play('err');return;}
    if(auth){const r=F.hold(fs,seat);if(r.err){ADB.snd.play('err');return;}applyResult(r,seat);}
    else{p.holdSent=true;cx.send({t:'fc',op:'hold',no:p.no});}}
  function doSkill(seat,a){
    if(auth){const r=F.skill(fs,seat,a);if(r.err){ADB.snd.play('err');return;}applyResult(r,seat);}
    else cx.send({t:'fc',op:'skill',a});}
  // network in
  cx.onMsg=function(m){
    if(m.t==='fcs'&&!auth){fs=m.s;elapsed=m.el;handleEvents(m.ev);if(cx.onStep&&m.ev&&m.ev.length)cx.onStep(m.ev,fs);for(const sd of[0,1]){const b=fs.b[sd];if(sd===me){if(b.piece&&(!fp[sd]||fp[sd].no!==b.pieceNo))spawnPiece(sd);if(!b.piece)fp[sd]=null;}}
      if(fs.over&&!cx.done){cx.done=true;}}
    else if(m.t==='fc'&&auth){const seat=1;
      if(m.op==='lock'){const b=fs.b[seat];if(b.piece&&b.pieceNo===m.no){const r=tryLock(seat,{x:m.x,m:m.m});if(!r.err)applyResult(r,seat);else cx.send({t:'fcs',s:fs,el:elapsed,ev:[]});}else cx.send({t:'fcs',s:fs,el:elapsed,ev:[]});}
      else if(m.op==='hold'){const b=fs.b[seat];if(b.piece&&b.pieceNo===m.no){const r=F.hold(fs,seat);if(!r.err)applyResult(r,seat);else cx.send({t:'fcs',s:fs,el:elapsed,ev:[]});}else cx.send({t:'fcs',s:fs,el:elapsed,ev:[]});}
      else if(m.op==='skill'){doSkill(seat,m.a);}}
    else if(m.t==='fcc'){cur[m.seat]=m;}};
  // ---- input ----
  function act(seat,k){
    if(paused||cx.done||fs.over)return;const p=fp[seat];if(!p)return;
    if(mode==='local'&&seat!==fs.turn)return;
    if(tg)return;
    if(k==='L'&&canMove(seat,-1))p.x--;else if(k==='R'&&canMove(seat,1))p.x++;
    else if(k==='rot')rotate(seat,1);else if(k==='rotc')rotate(seat,-1);
    else if(k==='hard'){ADB.snd.play('hard');lockNow(seat);}
    else if(k==='hold'){doHold(seat);return;}
    else if(k==='soft'){const ry=Math.floor(p.y);if(!grounded(seat)){p.y=ry+1;acc[seat]=0;}}
    if(k==='L'||k==='R')ADB.snd.play('fmove');else if(k==='rot'||k==='rotc')ADB.snd.play('rot');}
  // ---- skills / targeting ----
  const validTarget=(seat,x,y)=>{const t=grid(seat)[y]&&grid(seat)[y][x];return !!t&&t.k!=='O'&&(fs.chars[seat]!=='chrono'||t.k!=='H');};
  function startCursor(seat){let tx=4,ty=8;const ll=lastLock[seat];
    if(ll){tx=ll[0];ty=ll[1];}
    if(!validTarget(seat,tx,ty)){let best=null,bd=1e9;const gr=grid(seat);
      for(let y=0;y<Rw;y++)for(let x=0;x<C;x++){if(!validTarget(seat,x,y))continue;const d=Math.abs(x-tx)+Math.abs(y-ty);if(d<bd){bd=d;best=[x,y];}}
      if(best){tx=best[0];ty=best[1];}else if(!ll){tx=4;ty=8;}}
    return[Math.max(0,Math.min(C-1,tx)),Math.max(0,Math.min(Rw-1,ty))];}
  function skillBtn(seat){
    if(paused||cx.done)return;
    const b=fs.b[seat];if(!fs.rules.skills||fs.over)return;
    if(tg){tg=null;updatePanel();return;}
    if(b.mana<5){ADB.snd.play('err');flashPanel();return;}
    if(mode==='local'&&seat!==fs.turn)return;
    const ch=fs.chars[seat];
    if(ch==='nox'||ch==='gear'){doSkill(seat,{k:ch});return;}
    const[c0,r0]=startCursor(seat);tg={mode:ch,cx:c0,cy:r0,sel:null,dir:null,age:0};ADB.snd.play('click');updatePanel();}
  function tgEnd(){tg=null;updatePanel();}
  function tgConfirm(seat,ccwF){
    if(!tg)return;tg.age=0;
    if(tg.mode==='chrono'){const a={k:'chrono',x:tg.cx,y:tg.cy,ccw:!!ccwF};if(F.skillCheck(fs,seat,a)){ADB.snd.play('err');return;}tgEnd();doSkill(seat,a);}
    else if(tg.mode==='sion'){
      if(!tg.sel){if(validTarget(seat,tg.cx,tg.cy)){tg.sel=[tg.cx,tg.cy];tg.dir=null;ADB.snd.play('click');updatePanel();}else ADB.snd.play('err');return;}
      if(!tg.dir){ADB.snd.play('err');return;}
      const a={k:'sion',x:tg.sel[0],y:tg.sel[1],dx:tg.dir[0],dy:tg.dir[1]};if(F.skillCheck(fs,seat,a)){ADB.snd.play('err');return;}tgEnd();doSkill(seat,a);}}
  function tgKey(e,seat){
    const k=e.key;const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k];tg.age=0;
    if(d){e.preventDefault();
      if(tg.mode==='sion'&&tg.sel){tg.dir=d;tg.cx=tg.sel[0]+d[0];tg.cy=tg.sel[1]+d[1];}
      else{tg.cx=Math.max(0,Math.min(C-1,tg.cx+d[0]));tg.cy=Math.max(0,Math.min(Rw-1,tg.cy+d[1]));}
      ADB.snd.play('fmove');return;}
    if(k==='Enter'||k==='z'||k==='Z'){e.preventDefault();if(e.repeat)return;tgConfirm(seat,(k==='z'||k==='Z')||e.shiftKey);return;}
    if(k==='Escape'||k==='q'||k==='Q'){ // cancel after the app's own handler had its chance (app calls cancelModal() first for its pause menu)
      const t0=tg;setTimeout(()=>{if(tg===t0)tgEnd();},0);return;}
    if(k==='e'||k==='E'){if(e.repeat)return;tgEnd();return;}
    if(k===' ')e.preventDefault();}
  const key=e=>{if(!alive||paused||['INPUT','TEXTAREA'].includes(document.activeElement&&document.activeElement.tagName))return;
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const seat=activeSeat();
    if(tg){tgKey(e,seat);return;}
    const map={ArrowLeft:'L',ArrowRight:'R',ArrowUp:'rot',x:'rot',X:'rot',z:'rotc',Z:'rotc',' ':'hard',ArrowDown:'soft'};
    if(mode==='local'){const m2={a:'L',d:'R',w:'rot',s:'soft'};if(m2[e.key])act(seat,m2[e.key]);}
    if(map[e.key]){e.preventDefault();act(seat,map[e.key]);}
    if(e.key==='h'||e.key==='H'){if(!e.repeat)act(seat,'hold');}
    if(e.key==='e'||e.key==='E'||e.key==='c'||e.key==='C'||e.key==='Shift'){if(!e.repeat)skillBtn(seat);}};
  document.addEventListener('keydown',key);
  const colAt=(seat,ev)=>{const c=cvs[seat],r=c.getBoundingClientRect();return Math.floor(((ev.clientX-r.left)*(c._lw/r.width)-padOf(CS[seat]))/CS[seat]);};
  const rowAt=(seat,ev)=>{const c=cvs[seat],r=c.getBoundingClientRect();return Math.floor(((ev.clientY-r.top)*(c._lh/r.height)-topOf(CS[seat]))/CS[seat]);};
  let gest=null;
  cvs.forEach((c,seat)=>{
    c.addEventListener('pointerdown',ev=>{if(paused)return;const sk=activeSeat();
      if(tg){if(seat!==sk)return;const gx=colAt(seat,ev),gy=rowAt(seat,ev);if(gx<0||gx>=C||gy<0||gy>=Rw)return;tg.age=0;
        if(tg.mode==='chrono'){tg.cx=gx;tg.cy=gy;const a={k:'chrono',x:gx,y:gy,ccw:ccw||ev.button===2||ev.shiftKey};if(F.skillCheck(fs,sk,a)){ADB.snd.play('err');return;}tgEnd();doSkill(sk,a);}
        else if(tg.mode==='sion'){if(!tg.sel){tg.cx=gx;tg.cy=gy;if(validTarget(sk,gx,gy)){tg.sel=[gx,gy];tg.dir=null;ADB.snd.play('click');}else ADB.snd.play('err');}
          else{const a={k:'sion',x:tg.sel[0],y:tg.sel[1],dx:gx-tg.sel[0],dy:gy-tg.sel[1]};if(F.skillCheck(fs,sk,a)){ADB.snd.play('err');tg.sel=null;tg.dir=null;return;}tgEnd();doSkill(sk,a);}}
        return;}
      if(seat!==sk||cx.done||fs.over||!fp[seat])return;if(ev.pointerType==='mouse'&&ev.button!==0)return;
      gest={seat,x0:ev.clientX,y0:ev.clientY,t0:performance.now(),moved:false,id:ev.pointerId};try{c.setPointerCapture(ev.pointerId);}catch(e){}});
    // targeting with a mouse: the cursor follows the pointer
    c.addEventListener('pointermove',ev=>{if(!tg||paused||seat!==activeSeat()||ev.pointerType!=='mouse')return;const gx=colAt(seat,ev),gy=rowAt(seat,ev);if(gx<0||gx>=C||gy<0||gy>=Rw)return;
      if(tg.mode==='sion'&&tg.sel){const dx=gx-tg.sel[0],dy=gy-tg.sel[1];if(Math.abs(dx)+Math.abs(dy)===1){tg.dir=[dx,dy];tg.cx=gx;tg.cy=gy;}}else if(!tg.sel){tg.cx=gx;tg.cy=gy;}});
    // touch: drag = the piece follows the finger, tap = rotate, quick flick down = hard drop
    c.addEventListener('pointermove',ev=>{const g=gest;if(!g||g.seat!==seat||ev.pointerId!==g.id||paused||tg)return;if(Math.abs(ev.clientX-g.x0)>10)g.moved=true;
      if(g.moved){const p=fp[seat];if(!p)return;const w=pcells(seat).w;const tc=Math.max(0,Math.min(C-w,colAt(seat,ev)-Math.floor((w-1)/2)));let n=0;while(p.x!==tc&&n++<12){const d=tc>p.x?1:-1;if(!canMove(seat,d))break;p.x+=d;ADB.snd.play('fmove');}}});
    const end=ev=>{const g=gest;if(!g||g.seat!==seat||ev.pointerId!==g.id)return;gest=null;if(ev.type==='pointercancel'||paused||tg)return;
      const dx=ev.clientX-g.x0,dy=ev.clientY-g.y0,dt=Math.max(1,performance.now()-g.t0);
      if(!g.moved&&Math.abs(dy)<12&&dt<350)act(seat,'rot');else if(dy>45&&Math.abs(dx)<60&&dy/dt>0.35)act(seat,'hard');};
    c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);});
  cvs.forEach(c=>c.addEventListener('contextmenu',e=>e.preventDefault()));
  const tgText=()=>{if(!tg)return'';const t=coarse();
    if(tg.mode==='chrono')return t?'回転させるタイルをタップ(キャンセル:スキルボタン)':'矢印キーで選択 / Enter 決定(右回り) / Z 左回り / Esc 取消';
    if(!tg.sel)return t?'動かすタイルをタップ(キャンセル:スキルボタン)':'矢印キーで選択 / Enter 決定 / Esc 取消';
    return t?'移動先(隣の空きマス)をタップ':'矢印キーで移動先の向きを選択 / Enter 決定 / Esc 取消';};
  // ---- draw ----
  function draw(seat,now){
    const cs=CS[seat],g=ctxs[seat],cv=cvs[seat],b=fs.b[seat],ox=padOf(cs),ww=ox-2;const dp=cv._dpr||1,LW=cv._lw||cv.width,LH=cv._lh||cv.height;g.setTransform(dp,0,0,dp,0,0);g.clearRect(0,0,LW,LH);
    g.fillStyle='#0a1326';g.fillRect(0,0,LW,LH);
    const top=topOf(cs);if(top||b.pend)drawPend(g,b,cs,ox,now,top);
    g.save();g.translate(0,top);
    const lc=wcomp(b.grid,0),rc=wcomp(b.grid,1);
    // walls: left terminal blue / right terminal red when a conduit touches them
    for(let y=0;y<Rw;y++){const on=(b.grid[y][0]&&(b.grid[y][0].m&B.W)),on2=(b.grid[y][C-1]&&(b.grid[y][C-1].m&B.E));
      g.fillStyle=on?COLL:'#25406a';g.fillRect(1,y*cs+cs*0.35,ww,cs*0.3);g.fillStyle=on2?COLR:'#25406a';g.fillRect(ox+C*cs,y*cs+cs*0.35,ww,cs*0.3);}
    g.fillStyle='#0f1d3a';g.fillRect(ox,0,C*cs,2*cs);g.fillStyle='#142347';g.fillRect(ox,2*cs,C*cs,(Rw-2)*cs);
    g.strokeStyle='#223a66';g.lineWidth=1;for(let x=0;x<=C;x++){g.beginPath();g.moveTo(ox+x*cs,0);g.lineTo(ox+x*cs,Rw*cs);g.stroke();}for(let y=0;y<=Rw;y++){g.beginPath();g.moveTo(ox,y*cs);g.lineTo(ox+C*cs,y*cs);g.stroke();}
    if(cs>=14&&!b.pend){g.fillStyle='#e8c97899';g.font=`${cs*0.4}px sans-serif`;g.fillText('出現領域',ox+3,cs*0.6);}
    // falling garbage animation lookup
    let fall=null;for(const f of gfall){if(f.seat!==seat)continue;(fall||(fall=new Map())).set(f.y*C+f.x,f);}
    for(let y=0;y<Rw;y++)for(let x=0;x<C;x++){const t=b.grid[y][x];if(!t)continue;const k=y*C+x;let yy=y*cs;
      if(fall&&fall.has(k)){const f=fall.get(k);if(now<f.t)continue;const u=Math.min(1,(now-f.t)/f.d);if(u<1)yy=(-1.2+(y+1.2)*u*u)*cs;}
      drawTile(g,t,ox+x*cs,yy,cs,(lc.has(k)?1:0)|(rc.has(k)?2:0));}
    // clear flashes
    for(const f of fx){if(f.seat!==seat)continue;const a=1-(now-f.t)/380;if(a<=0)continue;g.fillStyle=`rgba(255,255,255,${a*0.8})`;for(const[x,y]of f.cells)g.fillRect(ox+x*cs,y*cs,cs,cs);}
    // falling piece
    const p=fp[seat];
    if(p&&!fs.over){const ry=Math.floor(p.y);const pc=F.cells(p,p.m);const land=F.landY(b.grid,pc.cells,p.x);
      if(land>=0){g.globalAlpha=.25;for(const c of pc.cells)drawTile(g,c,ox+(p.x+c.dx)*cs,(land+c.dy)*cs,cs,0);g.globalAlpha=1;}
      for(const c of pc.cells)drawTile(g,c,ox+(p.x+c.dx)*cs,(p.y+c.dy)*cs,cs,4);g.strokeStyle='#e8c978';g.lineWidth=2;g.strokeRect(ox+p.x*cs+1,p.y*cs+1,pc.w*cs-2,pc.h*cs-2);}
    else if(!p&&cur[seat]&&seat!==activeSeat()&&mode==='online'&&b.piece){const c=cur[seat];const o=F.orients(b.piece).includes(c.m)?c.m:F.baseO(b.piece);const pc=F.cells(b.piece,o);g.globalAlpha=.6;for(const q of pc.cells)drawTile(g,q,ox+(c.x+q.dx)*cs,(c.y+q.dy)*cs,cs,0);g.globalAlpha=1;}
    // skill targeting cursor
    if(tg&&seat===activeSeat()){const pulse=.6+.4*Math.sin(now/120);g.strokeStyle='#7ab8ff';g.lineWidth=2;g.strokeRect(ox,0,C*cs,Rw*cs);
      if(tg.sel){g.strokeStyle='#ffd966';g.lineWidth=3;g.strokeRect(ox+tg.sel[0]*cs+1,tg.sel[1]*cs+1,cs-2,cs-2);
        if(tg.dir){g.fillStyle='#ffd966';const bx=ox+(tg.sel[0]+.5)*cs,by=(tg.sel[1]+.5)*cs,dx=tg.dir[0],dy=tg.dir[1];g.beginPath();g.moveTo(bx+dx*cs*.95,by+dy*cs*.95);g.lineTo(bx+dx*cs*.45-dy*cs*.28,by+dy*cs*.45+dx*cs*.28);g.lineTo(bx+dx*cs*.45+dy*cs*.28,by+dy*cs*.45-dx*cs*.28);g.closePath();g.fill();}}
      if(!(tg.sel&&tg.mode==='sion')||tg.dir){g.strokeStyle=`rgba(255,255,255,${.5+.5*pulse})`;g.lineWidth=3;g.strokeRect(ox+tg.cx*cs+1,tg.cy*cs+1,cs-2,cs-2);g.fillStyle=`rgba(255,255,255,${.12*pulse})`;g.fillRect(ox+tg.cx*cs,tg.cy*cs,cs,cs);}
      if(cs>=14){const tx=tgText();let fz=cs*0.5;g.font=`bold ${fz}px sans-serif`;const mw=g.measureText(tx).width+cs*0.6;if(mw>C*cs-6){fz*=(C*cs-6)/mw;g.font=`bold ${fz}px sans-serif`;}const tw=Math.min(C*cs-6,g.measureText(tx).width+cs*0.6);const bx=ox+(C*cs-tw)/2,by=cs*2.2;g.fillStyle='#0a1326e6';g.fillRect(bx,by,tw,cs*0.85);g.strokeStyle='#7ab8ff';g.lineWidth=1;g.strokeRect(bx,by,tw,cs*0.85);g.fillStyle='#fff';g.textBaseline='middle';g.fillText(tx,bx+cs*0.3,by+cs*0.44);g.textBaseline='alphabetic';}}
    // all-clear banner
    for(const bn of banners){if(bn.seat!==seat)continue;const u=(now-bn.t)/1800;if(u<0||u>1)continue;const sc=u<.15?.4+u/.15*.6:1,al=u>.75?(1-u)/.25:1;
      g.save();g.globalAlpha=Math.max(0,al);g.translate(ox+C*cs/2,Rw*cs*0.42);g.scale(sc,sc);g.textAlign='center';g.textBaseline='middle';
      g.font=`900 ${Math.max(14,cs*1.5)}px sans-serif`;g.lineWidth=Math.max(3,cs*0.2);g.strokeStyle='#3a2300';g.strokeText(bn.text,0,0);g.fillStyle='#ffe27a';g.fillText(bn.text,0,0);
      if(cs>=14){g.font=`bold ${cs*0.5}px sans-serif`;g.fillStyle='#fff';g.fillText(bn.sub,0,cs*1.1);}g.restore();}
    if(!b.alive){g.fillStyle='#0009';g.fillRect(ox,0,C*cs,Rw*cs);}
    // next + hold + mana strip
    const by=Rw*cs;if(cs>=14){g.fillStyle='#9fb0d0';g.font=`${cs*0.5}px sans-serif`;g.fillText('NEXT',4,by+cs*0.95);}
    for(let i=0;i<3;i++){const t=b.queue[i];if(t)drawPieceFit(g,t,ox+cs*1.6+i*cs*1.2,by+cs*0.2,cs*1.1,cs*1.1,cs);}
    const hx=ox+cs*7.2;if(cs>=14){g.fillStyle='#9fb0d0';g.font=`${cs*0.5}px sans-serif`;g.fillText('HOLD',hx-cs*1.55,by+cs*0.95);}
    g.strokeStyle=b.held?'#4a5576':'#e8c978';g.lineWidth=1.5;g.strokeRect(hx,by+cs*0.15,cs*1.3,cs*1.2);
    if(b.hold){g.globalAlpha=b.held?.4:1;drawPieceFit(g,b.hold,hx+cs*0.05,by+cs*0.2,cs*1.2,cs*1.1,cs);g.globalAlpha=1;}
    if(cs>=14){g.fillStyle='#9fb0d0';g.font=`${cs*0.45}px sans-serif`;g.fillText('マナ',4,by+cs*2.35);}
    for(let i=0;i<5;i++){g.fillStyle=i<b.mana?(b.mana>=5?'#e8c978':'#7ab8ff'):'#2a3858';g.fillRect(ox+cs*1.6+i*cs*1.0,by+cs*1.95,cs*0.85,cs*0.5);}
    if(cs>=14){g.fillStyle='#e8c978';g.font=`bold ${cs*0.5}px sans-serif`;g.textAlign='right';g.fillText((b.score|0)+'点',ox+C*cs,by+cs*2.4);g.textAlign='left';}
    g.restore();
  }
  function drawPend(g,b,cs,ox,now,top){
    const q=(b.pq&&b.pq.length===b.pend)?b.pq:null;let d1=99,c1=0;
    if(q){for(const e of q)if(e[1]<d1)d1=e[1];for(const e of q)if(e[1]===d1)c1++;}
    const pulse=.5+.5*Math.sin(now/140);
    if(cs<14){if(b.pend){g.fillStyle='#ff4655';g.fillRect(ox,0,Math.min(C,b.pend)*cs,Math.max(2,cs*0.5));}return;}
    if(!b.pend){g.fillStyle='#5f6f94';g.font=`${cs*0.42}px sans-serif`;g.textBaseline='middle';g.fillText('予告なし',ox+cs*0.2,cs*0.5);g.textBaseline='alphabetic';return;}
    g.fillStyle=`rgba(255,60,75,${.7+.2*pulse})`;g.fillRect(ox,0,C*cs,cs*0.8);
    g.fillStyle='#fff';g.font=`bold ${cs*0.5}px sans-serif`;g.textBaseline='middle';
    g.fillText(`⚠ 来襲 ${b.pend}個`+(q?`  あと${d1}手で${c1}個`+(b.pend>c1?`(その後+${b.pend-c1})`:''):''),ox+cs*0.25,cs*0.42);g.textBaseline='alphabetic';
    if(q){const cnt=Array(C).fill(0),soon=Array(C).fill(false);for(const[x,d]of q){if(x<0)continue;cnt[x]++;if(d<=d1)soon[x]=true;}
      for(let x=0;x<C;x++){if(!cnt[x])continue;const cx_=ox+(x+.5)*cs,y0=cs*0.84;g.fillStyle=soon[x]?'#ff3347':'#ff9a4d';g.strokeStyle='#fff';g.lineWidth=1;
        g.beginPath();g.moveTo(cx_-cs*0.32,y0);g.lineTo(cx_+cs*0.32,y0);g.lineTo(cx_,y0+cs*0.44);g.closePath();g.fill();g.stroke();
        if(cnt[x]>1){g.fillStyle='#fff';g.font=`bold ${cs*0.4}px sans-serif`;g.textAlign='center';g.fillText(cnt[x],cx_,y0+cs*0.2);g.textAlign='left';}}}
  }
  // ---- CPU ----
  let hudT=0,curT=0,alarmT=2;
  function aiTick(seat,dt,now){
    const st=aiSt[seat],p=fp[seat];if(!p||fs.over)return;
    const rawd=(cx.diffs&&cx.diffs[seat])||cx.diff;const diff=ADB.lv(rawd);const P=F.aiParams(diff,rawd);const sp=[P.d0,P.d1];
    if(st.no!==p.no){st.no=p.no;st.t=sp[0]*(0.6+Math.random()*0.8);st.plan=null;st.wait=true;st.mt=0;}
    if(st.wait){st.t-=dt;if(st.t<=0){st.wait=false;st.plan=F.plan(fs,seat,rawd)||{x:p.x,m:p.m};const sk=F.planSkill(fs,seat,rawd);if(sk&&diff>=4)doSkill(seat,sk);if(!fp[seat])return;}return;}
    st.mt=(st.mt||0)-dt;if(st.mt>0)return;st.mt=sp[1];
    if(p.m!==st.plan.m){if(!rotate(seat,1))st.plan.m=p.m;return;}
    if(p.x<st.plan.x){if(canMove(seat,1)){p.x++;return;}lockNow(seat);return;}if(p.x>st.plan.x){if(canMove(seat,-1)){p.x--;return;}lockNow(seat);return;}
    if(p.x===st.plan.x&&p.m===st.plan.m){if(diff<=3&&!grounded(seat)){p.y=Math.min(Rw-1,Math.floor(p.y)+1);st.mt=0.08;}else lockNow(seat);}}
  const softHeld=[false,false];
  function stepFall(seat,dt){const p=fp[seat];if(!p)return;acc[seat]+=dt;const iv=(humanSeats.includes(seat)&&softHeld[seat])?0.05:F.interval(elapsed);
    if(acc[seat]>=iv){acc[seat]-=iv;if(!grounded(seat))p.y=Math.floor(p.y)+1;}
    if(grounded(seat)){lockT[seat]+=dt;if(lockT[seat]>0.35){lockT[seat]=0;lockNow(seat);}}else lockT[seat]=0;}
  let raf;
  function sim(dt,now){                // one step of the game (the picture is drawn by loop())
    if(!paused&&!fs.over&&!cx.done){
      if(tg){tg.age+=dt;if(tg.age>15||fs.b[activeSeat()].mana<5)tgEnd();}
      if(mode!=='local'){elapsed+=dt*1000;
        if(auth){
          for(const seat of[0,1]){const p=fp[seat];if(!p)continue;
            if(tg&&humanSeats.includes(seat)&&seat===activeSeat())continue;   // frozen while the player picks a skill target
            if(aiSeats.includes(seat))aiTick(seat,dt,now);
            if(!fp[seat])continue;
            stepFall(seat,dt);}
          if(elapsed>=DUR&&!cx.done){finish(F.byTime(fs),'time');}
        }else{ // guest: simulate own piece only
          const seat=me;if(fp[seat]&&!tg)stepFall(seat,dt);}
      }else{ // practice turn mode: clocks
        const t=fs.turn;clocks[t]-=dt*1000;elapsed+=dt*1000;
        if(clocks[t]<=0&&!cx.done){fs=F.forfeit(fs,t);finish(fs.winner,'time');}
        else if(elapsed>=ADB.TIME.eventMax&&!cx.done){finish(F.byTime(fs),'time');}}
      curT+=dt;if(curT>0.2&&mode==='online'&&cx.send&&fp[me]){curT=0;cx.send({t:'fcc',seat:me,x:fp[me].x,y:fp[me].y,m:fp[me].m});}
    }
  }
  // A hidden tab gets no animation frames. Online that would stop this side's falling piece (switching tabs to avoid losing) or, for the
  // host, freeze the opponent too: keep the game running from a timer (timers in hidden tabs run about once a second: catch up in small steps).
  const hiddenPump=setInterval(()=>{if(!alive||!document.hidden||mode!=='online')return;const now=performance.now();let rest=Math.min(2,(now-last)/1000);last=now;
    while(rest>0&&alive&&!fs.over&&!cx.done){const d=Math.min(0.1,rest);rest-=d;sim(d,now);}},250);
  function loop(now){
    if(!alive)return;raf=requestAnimationFrame(loop);if(!isWide&&mainOf()!==mainSeat)size();const dt=paused?0:Math.min(0.1,Math.max(0,(now-last)/1000));last=now;
    sim(dt,now);
    const nowp=performance.now();
    for(let i=fx.length-1;i>=0;i--)if(nowp-fx[i].t>400)fx.splice(i,1);
    for(let i=gfall.length-1;i>=0;i--)if(nowp-gfall[i].t>gfall[i].d+50)gfall.splice(i,1);
    for(let i=banners.length-1;i>=0;i--)if(nowp-banners[i].t>1900)banners.splice(i,1);
    draw(0,nowp);draw(1,nowp);
    if(!paused){alarmT-=dt;if(alarmT<=0){alarmT=1.6;const mb=fs.b[mainOf()];if(mb&&mb.alive&&!fs.over){const top=mb.grid.findIndex(r=>r.some(Boolean));if(top>=0&&top<=4)ADB.snd.play('alarm');}}}
    hudT+=dt;if(hudT>0.2||(paused&&hudT>0.5)){hudT=0;updatePanel();cx.onHud&&cx.onHud(fs,mode==='local'?clocks:null,elapsed,tg?tg.mode:null);}
  }
  const ku=e=>{if(e.key==='ArrowDown')softHeld[me>=0?me:0]=false;if(e.key==='s'||e.key==='S')softHeld[0]=false;};
  const kd=e=>{if(e.key==='ArrowDown'&&mode!=='local'&&!tg&&!paused)softHeld[me>=0?me:0]=true;};
  document.addEventListener('keyup',ku);document.addEventListener('keydown',kd);
  // ---- layout ----
  const names=cx.names||['P1','P2'];
  boxes=[0,1].map(seat=>h('div',{class:'fcb'},h('div',{class:'mut fcname'},names[seat]),cvs[seat]));
  const padBtn=(t,aria,down,up,cls)=>h('button',{class:'btn '+(cls||''),'aria-label':aria,onpointerdown:e=>{e.preventDefault();down();},onpointerup:up||null,onpointerleave:up||null,onpointercancel:up||null},t);
  const stopSoft=()=>{softHeld[0]=softHeld[1]=false;};
  const padSkill=padBtn('★ スキル','スキル',()=>skillBtn(activeSeat()),null,'pri2 padsk');
  const pad=h('div',{class:'pad'},padBtn('◀','左',()=>act(activeSeat(),'L')),padBtn('⟳','回転',()=>act(activeSeat(),'rot')),padBtn('▶','右',()=>act(activeSeat(),'R')),
    padBtn('▼','下(長押しで加速)',()=>{if(mode==='local')act(activeSeat(),'soft');else softHeld[activeSeat()]=true;},stopSoft),padBtn('⤓ 即落下','即落下',()=>act(activeSeat(),'hard'),null,'pri'),
    padBtn('HOLD','ホールド',()=>act(activeSeat(),'hold'),null,'padhold'),padSkill);
  const ctl=h('div',{class:'col',style:{alignItems:'center',width:'100%'}});
  // skill panel: the player's own character skill
  const skFace=h('img',{class:'skface',alt:''}),skName=h('b',{class:'skn'}),skSub=h('div',{class:'sksub'}),skDesc=h('div',{class:'skd'}),skKey=h('div',{class:'skk'}),skTg=h('div',{class:'sktg'});
  const skPips=h('div',{class:'skpips'},[0,1,2,3,4].map(()=>h('i')));const skMana=h('span',{class:'skmn'});
  const skillB=h('button',{class:'btn skbtn',onclick:()=>skillBtn(activeSeat())},'スキル発動 [E]');
  const panel=h('div',{class:'fcskill'},h('div',{class:'skh'},skFace,h('div',{class:'skt'},skSub,skName),h('div',{class:'skmw'},skMana,skPips)),skDesc,h('div',{class:'skrow'},skKey,skillB),skTg);
  let panelSeat=-1;
  function flashPanel(){panel.classList.remove('flash');void panel.offsetWidth;panel.classList.add('flash');}
  function updatePanel(){const seat=activeSeat(),b=fs.b[seat],ch=fs.chars[seat];if(!b)return;
    if(panelSeat!==seat){panelSeat=seat;const c=ADB.CHARS[ch];skFace.src=ADB.img(ch,'normal');skSub.textContent=(mode==='local'?`P${seat+1} `:'あなたのスキル / ')+c.name;
      const sk=c.skills.fallen;skName.textContent=sk[0];skDesc.textContent=sk[1];}
    const on=fs.rules.skills;panel.classList.toggle('off',!on);panel.classList.toggle('ready',on&&b.mana>=5);
    skMana.textContent=on?`マナ ${b.mana}/5`:'スキルOFF';skPips.querySelectorAll('i').forEach((i,k)=>i.className=k<b.mana?(b.mana>=5?'on full':'on'):'');
    skKey.textContent=on?(b.mana>=5?'使えます! [E]キー(Shift/Cでも可)':'マナ5で使用 [E]キー'):'このルームではスキルは使えません';
    skillB.disabled=!on;skillB.classList.toggle('pri',on&&b.mana>=5);padSkill.classList.toggle('rdy',on&&b.mana>=5);padSkill.classList.toggle('dis',!on||b.mana<5);
    const tx=tgText();skTg.textContent=tx;skTg.style.display=tx?'':'none';
    const hb=pad.querySelector('.padhold');if(hb)hb.classList.toggle('dis',!!b.held);}
  const legend=h('div',{class:'fclegend mut'},h('span',{class:'lgl'},'■ 左=青'),' / ',h('span',{class:'lgr'},'■ 右=赤'),': つながると消える');
  const ccwB=h('button',{class:'btn sm',onclick:()=>{ccw=!ccw;ccwB.textContent=ccw?'回転方向:左回り':'回転方向:右回り';}},'回転方向:右回り');
  el.append(...boxes);size();window.addEventListener('resize',size);
  ctl.append(h('div',{class:'mut center fcl'},h('div',{class:'kbd'},mode==='local'?'練習モード(交互に1手ずつ)  ←→移動 ↑回転 Space即落下 H HOLD E スキル':'←→移動  ↑/X回転  Z逆回転  ↓加速  Space即落下  H ホールド  E スキル'),h('div',{class:'tch'},mode==='local'?'練習モード:盤面ドラッグで移動・タップで回転・下フリックで即落下':'盤面をドラッグで移動・タップで回転・下フリックで即落下')),legend,pad,panel,h('div',{class:'actions'},ccwB));
  updatePanel();
  const root=h('div',{class:'fcroot',style:{width:'100%'}},el,ctl);
  raf=requestAnimationFrame(loop);
  return{el:root,destroy(){alive=false;cancelAnimationFrame(raf);clearInterval(hiddenPump);document.documentElement.classList.remove('fc-lp');document.removeEventListener('keydown',key);document.removeEventListener('keydown',kd);document.removeEventListener('keyup',ku);window.removeEventListener('resize',size);
      if(cutWrap&&ADB.cutin&&ADB.cutin.show===cutWrap)ADB.cutin.show=cutOrig;},
    getState:()=>fs,getPiece:s=>fp[s],onMsg:m=>cx.onMsg(m),setState(s){fs=s;},
    // pause menu hooks (app.js): freeze falling / timers / CPU / clocks; busy() = a skill target is being picked; cancelModal() = cancel it (true when consumed)
    pause(on){on=!!on;if(on===paused)return;paused=on;if(on){softHeld[0]=softHeld[1]=false;gest=null;}else{last=performance.now();}},
    isPaused:()=>paused,busy:()=>!!tg,cancelModal(){if(tg){tgEnd();return true;}return false;},
    act:(seat,k)=>act(seat,k),skillKey:()=>skillBtn(activeSeat()),getTarget:()=>tg};
};
})(window);
