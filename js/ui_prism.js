// ===== プリズム・ブレイカー (prism) : UI (real-time view, canvas) =====
// Mouse / touch: the paddle follows the pointer (target x 0..1000 sent as an integer every tick it changes), left click = skill.
// Keyboard mode (toggle under the board, or just press <- ->): a virtual cursor moves at a fixed speed while a key is held.
// Local 2-player: seat 0 = mouse + A/D + C, seat 1 = arrow keys + "/" .
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const M=ADB.mods.prism,C=M.C,W=C.W,H=C.H,TOP=24,LH=H+TOP,U=C.U;
K.defineKeys('prism',{left:K.STD.left,right:K.STD.right,skill:['Space']},{left:'左へ(キーボードモード)',right:'右へ(キーボードモード)',skill:'スキル発動'});
const BLK=['#ff6f91','#ffa94d','#ffe066','#5fd6a0','#6cb8ff'];
const CORE={0:{c:'#ffd84a',t:'S',n:'スプリット'},1:{c:'#5fe0a0',t:'T',n:'テトリス'},2:{c:'#ff5a6e',t:'A',n:'アタック'}};
const ctlGet=()=>ADB.store.get('prismCtl','mouse')==='key'?'key':'mouse';
const ctlSet=v=>ADB.store.set('prismCtl',v);
const rr=(g,x,y,w,hh,r)=>{g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+hh,r);g.arcTo(x+w,y+hh,x,y+hh,r);g.arcTo(x,y+hh,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();};
const lastVoice={};
const voice=(e)=>{const now=performance.now();if(lastVoice[e]!=null&&now-lastVoice[e]<(e==='danger'?20000:5000))return;lastVoice[e]=now;try{ADB.voice&&ADB.voice.event('gev',{g:'prism',e});}catch(x){}};

function drawBlock(g,v,x,y){
  if(v>=8){g.fillStyle='#3b4254';rr(g,x+1,y+1,C.CW-2,C.CH-2,3);g.fill();g.strokeStyle='#8b93a6';g.lineWidth=1.2;g.stroke();g.beginPath();g.moveTo(x+6,y+4);g.lineTo(x+C.CW-6,y+C.CH-4);g.moveTo(x+C.CW-6,y+4);g.lineTo(x+6,y+C.CH-4);g.stroke();if(v===9){g.strokeStyle='#e8edf7';g.beginPath();g.moveTo(x+C.CW/2,y+2);g.lineTo(x+C.CW/2-3,y+C.CH/2);g.lineTo(x+C.CW/2+2,y+C.CH-2);g.stroke();}return;}
  if(v>=6){g.fillStyle='#8f7bd8';rr(g,x+1,y+1,C.CW-2,C.CH-2,3);g.fill();g.fillStyle='#e4d9ff';g.beginPath();g.moveTo(x+4,y+C.CH/2);g.lineTo(x+C.CW/2,y+3);g.lineTo(x+C.CW-4,y+C.CH/2);g.lineTo(x+C.CW/2,y+C.CH-3);g.closePath();g.fill();g.strokeStyle='#fff';g.lineWidth=1;g.stroke();
    if(v===7){g.strokeStyle='#2a1f5a';g.beginPath();g.moveTo(x+C.CW/2-4,y+3);g.lineTo(x+C.CW/2+1,y+C.CH/2);g.lineTo(x+C.CW/2-2,y+C.CH-3);g.stroke();}return;}
  const c=BLK[(v-1)%5];g.fillStyle=c;rr(g,x+1,y+1,C.CW-2,C.CH-2,3);g.fill();g.fillStyle='rgba(255,255,255,.35)';g.fillRect(x+3,y+2,C.CW-6,3);g.fillStyle='rgba(0,0,0,.22)';g.fillRect(x+2,y+C.CH-5,C.CW-4,3);
  // a small mark per colour (colour-blind friendly): dot / triangle / square / diamond / bar
  const mx=x+C.CW/2,my=y+C.CH/2+0.5,k=(v-1)%5;g.fillStyle='rgba(20,10,30,.5)';g.beginPath();
  if(k===0)g.arc(mx,my,2.6,0,6.3);else if(k===1){g.moveTo(mx,my-3);g.lineTo(mx+3.2,my+2.6);g.lineTo(mx-3.2,my+2.6);}else if(k===2)g.rect(mx-2.5,my-2.5,5,5);else if(k===3){g.moveTo(mx,my-3.2);g.lineTo(mx+3.2,my);g.lineTo(mx,my+3.2);g.lineTo(mx-3.2,my);}else g.rect(mx-4,my-1,8,2);
  g.closePath();g.fill();}
// static picture of both fields (replay list on the result screen)
function replayStage(st){
  return h('div',{class:'g-prism'},h('div',{class:'pr-boards'},[0,1].map(i=>{const f=st.f[i],cv=h('canvas',{class:'pr-cv pr-static',width:C.W,height:C.H}),g=cv.getContext('2d');
    g.fillStyle='#0b1426';g.fillRect(0,0,C.W,C.H);g.strokeStyle='#ff6b6b';g.setLineDash([6,5]);g.beginPath();g.moveTo(0,C.DEAD*C.CH);g.lineTo(C.W,C.DEAD*C.CH);g.stroke();g.setLineDash([]);
    for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++)if(f.g[r][c])drawBlock(g,f.g[r][c],c*C.CW,r*C.CH);
    g.fillStyle='#bfe6ff';for(const b of M.boxes(f))g.fillRect(b[0]/U,b[2]/U,(b[1]-b[0])/U,(b[3]-b[2])/U);
    g.fillStyle='#fff';for(const b of f.balls){g.beginPath();g.arc(b.x/U,b.y/U,4,0,6.3);g.fill();}
    return h('div',{class:'pr-board'},h('div',{class:'pr-name'},'P'+(i+1)+' 残り'+f.n),cv);})));}

ADB.registerGame({id:'prism',ui:{
  replayStage,
  summary:r=>`ブロック量${({4:'少なめ',5:'ふつう',6:'多め'})[r.rows]||'ふつう'} / スキル${r.skills!==false?'ON':'OFF'} / 90秒`,
  hud:(s,seat)=>{const f=s.f[seat];return{mana:null,lines:[`残り${f.n}${f.gq?`(+${f.gq}来襲)`:''}`,`攻撃力${f.bk} / 送信${f.sent}`]};},
  mount(rc){
    // real-time board: a full-screen skill cut-in would blind the opponent, so use the small banner while this view is mounted
    const cut=ADB.cutin,cutOrig=cut&&cut.show;let cutWrap=null;
    if(cutOrig){cutWrap=o=>cutOrig.call(cut,Object.assign({},o,{compact:true}));cut.show=cutWrap;}
    const mode=rc.mode,local=mode==='local';
    const me=mode==='online'?rc.seatMe:0,opp=1-me;
    const humans=rc.localSeats.slice();
    const seats=[me,opp];                 // left board, right board
    const keys=K.keys({game:'prism',local});
    let ctl=local?'key':ctlGet();         // 'mouse' | 'key'   (main seat)
    const vx=[500,500],lastSent=[null,null],skillReq=[false,false];
    let ptrX=null,ptrDirty=false,touchCap=false,destroyed=false,st=rc.state,lastTick=0;
    const fx=[[],[]],shake=[0,0],trail=[[],[]],flash=[0,0];
    // ---- DOM ----
    const canv=[h('canvas',{class:'pr-cv'}),h('canvas',{class:'pr-cv'})],g2=canv.map(c=>c.getContext('2d'));
    const nm=i=>h('div',{class:'pr-name'+(i===0?' me':'')},(rc.names&&rc.names[seats[i]])||('P'+(seats[i]+1)));
    const boards=[0,1].map(i=>h('div',{class:'pr-board'+(i===0?' main':' opp')},nm(i),canv[i]));
    const docks=[];const dockEls=[];
    const mkDock=(seat)=>{const d=K.skillDock({char:rc.chars[seat],game:'prism',state:'ready',key:local?(seat?'/':'C'):'Space',onClick:()=>{skillReq[seat]=true;}});d.seat=seat;d.sig='';docks.push(d);return d;};
    const ctlRow=h('div',{class:'pr-ctl'});
    const btnMouse=h('button',{type:'button',class:'btn sm',onclick:()=>setCtl('mouse')},'🖱 マウス/タッチ'),btnKey=h('button',{type:'button',class:'btn sm',onclick:()=>setCtl('key')},'⌨ キーボード');
    const pads=[];
    const el=h('div',{class:'g-prism'});
    const row=h('div',{class:'pr-boards'},boards);
    el.append(row);
    const under=h('div',{class:'pr-under'});
    if(local){under.append(h('div',{class:'pr-ud'},mkDock(0).el,h('div',{class:'mut sm'},'P1: マウス / A D / C')),h('div',{class:'pr-ud'},mkDock(1).el,h('div',{class:'mut sm'},'P2: ← → / /')));}
    else{under.append(mkDock(me).el);}
    el.append(under);
    // touch pads: always for local seat 1; for my seat only in keyboard mode
    const padMe=h('div',{class:'pr-pad'},K.touchPad(keys,[{a:'left',label:'◀'},{a:'right',label:'▶'},{a:'skill',label:'✨'}],{seat:0}));
    pads.push(padMe);
    if(local){const p1=h('div',{class:'pr-pad'},K.touchPad(keys,[{a:'left',label:'◀'},{a:'right',label:'▶'},{a:'skill',label:'✨'}],{seat:1}));pads.push(p1);under.append(p1);padMe.style.display='';}
    if(!local){ctlRow.append(btnMouse,btnKey,h('span',{class:'mut sm'},'操作方法(←→を押すと自動でキーボードに切替)'));el.append(ctlRow);}
    el.append(padMe);
    function setCtl(v,quiet){ctl=v;ctlSet(v);btnMouse.classList.toggle('on',v==='mouse');btnKey.classList.toggle('on',v==='key');padMe.style.display=(v==='key'||local)?'':'none';el.classList.toggle('pr-keymode',v==='key');if(!quiet)ADB.toast(v==='key'?'キーボードモード: ←→(A/D)で移動・Spaceでスキル':'マウス/タッチモード: 動かして移動・左クリックでスキル');}
    if(!local)setCtl(ctl,true);else{padMe.style.display='';el.classList.add('pr-keymode');}
    // ---- layout ----
    function layout(){
      const aw=Math.max(200,(rc.host&&rc.host.clientWidth)||el.clientWidth||window.innerWidth-24),Hav=Math.max(240,Math.min(640,window.innerHeight-(local?300:290)));
      const hMax=Hav*W/LH;let wm,wo;
      if(aw<620){wm=Math.min(aw*0.62,hMax,300);wo=Math.min(aw-wm-10,wm*0.62);}
      else{wm=wo=Math.min((aw-24)/2,hMax,340);}
      const dpr=Math.max(1,Math.min(2.5,window.devicePixelRatio||1));
      [wm,wo].forEach((w,i)=>{const c=canv[i];c.style.width=Math.round(w)+'px';c.style.height=Math.round(w*LH/W)+'px';c.width=Math.round(w*dpr);c.height=Math.round(w*LH/W*dpr);c._sc=w*dpr/W;});}
    layout();const onResize=()=>layout();window.addEventListener('resize',onResize);
    // ---- input ----
    const mainSeat=me;
    const pxToUnits=px=>Math.max(0,Math.min(1000,Math.round((px-30)*1000/180)));
    function ptrFrom(e){const r=canv[0].getBoundingClientRect();return(e.clientX-r.left)/r.width*W;}
    const onMove=e=>{if(destroyed)return;if(e.pointerType==='mouse'){if(ctl!=='mouse'&&!local)return;ptrX=ptrFrom(e);ptrDirty=true;}
      else if(touchCap){ptrX=ptrFrom(e);ptrDirty=true;}};
    const onDownCv=e=>{if(e.pointerType!=='mouse'){touchCap=true;ptrX=ptrFrom(e);ptrDirty=true;try{canv[0].setPointerCapture(e.pointerId);}catch(x){}e.preventDefault();}};
    const onUp=e=>{if(e.pointerType!=='mouse')touchCap=false;};
    const onDownAny=e=>{if(destroyed||e.pointerType!=='mouse'||e.button!==0)return;if(ctl!=='mouse'&&!local)return;
      const t=e.target;if(t.closest&&t.closest('button,a,input,.modal,.kit-dock,.pr-ctl'))return;if(!el.contains(t)&&!(t.closest&&t.closest('.fcplay')))return;skillReq[mainSeat]=true;};
    window.addEventListener('pointermove',onMove);canv[0].addEventListener('pointerdown',onDownCv);window.addEventListener('pointerup',onUp);window.addEventListener('pointercancel',onUp);
    window.addEventListener('pointerdown',onDownAny);
    const kDir=seat=>keys.dir(seat).x;
    let toasted=false;
    function sample(seat){
      if(!humans.includes(seat)||destroyed)return null;
      const f=st&&st.f[seat];if(!f)return null;
      const isMain=seat===mainSeat&&(!local||seat===0);
      const ks=local?seat:0;
      let moved=false;
      // pointer (main seat only)
      if(isMain&&(local||ctl==='mouse')&&ptrDirty&&ptrX!=null){vx[seat]=pxToUnits(ptrX);ptrDirty=false;moved=true;}
      // keys
      const d=kDir(ks);
      if(d&&isMain&&!local&&ctl==='mouse'){setCtl('key');}
      if(d&&(local||ctl==='key')){vx[seat]=Math.max(0,Math.min(1000,vx[seat]+d*67));moved=true;if(local)ptrDirty=false;}
      let sk=keys.pressed('skill',ks);
      if(skillReq[seat]){sk=true;skillReq[seat]=false;}
      const out={};let any=false;
      if(lastSent[seat]!==vx[seat]){out.x=vx[seat];lastSent[seat]=vx[seat];any=true;}
      if(sk){out.s=1;any=true;}
      return any?out:null;}
    // ---- drawing ----
    function spawn(seat,x,y,col,n,sp){const a=fx[seat];for(let i=0;i<n&&a.length<140;i++){const an=Math.random()*6.283,v=(0.4+Math.random())*(sp||60);a.push({x,y,vx:Math.cos(an)*v,vy:Math.sin(an)*v-20,l:0.45+Math.random()*0.3,L:0.7,c:col});}}
    function onEvents(evs){
      for(const e of evs){const vi=seats.indexOf(e.seat);const mine=humans.includes(e.seat);
        if(e.e==='brk'){const col=e.v>=8?'#8b93a6':e.v>=6?'#cdb8ff':BLK[(e.v-1)%5];spawn(vi,e.c*C.CW+C.CW/2,TOP+e.r*C.CH+C.CH/2,col,rc.reduced?2:6,70);}
        else if(e.e==='hit'){spawn(vi,e.c*C.CW+C.CW/2,TOP+e.r*C.CH+C.CH/2,'#fff',2,40);}
        else if(e.e==='pad'){spawn(vi,e.x/U,TOP+C.PY,'#9be3ff',3,50);}
        else if(e.e==='garb'){shake[vi]=0.35;flash[vi]=0.4;}
        else if(e.e==='lost'){flash[vi]=0.5;spawn(vi,e.x/U,TOP+H-4,'#ff6b6b',10,90);}
        else if(e.e==='core'){spawn(vi,st.f[e.seat].pc/U,TOP+C.PY,CORE[e.k==='split'?0:e.k==='paddle'?1:2].c,14,110);if(mine||e.k==='attack')voice(e.k);}
        else if(e.e==='skill'){flash[vi]=0.5;}
        else if(e.e==='danger'&&mine)voice('danger');
        else if(e.e==='bar'){spawn(vi,e.x/U,TOP+392,'#7ff',10,90);}
        else if(e.e==='stall'&&mine)ADB.toast('停滞ペナルティ!ブロックを壊そう');}}
    function guide(f,b,len){const pts=[[b.x/U,b.y/U]];let x=b.x/U,y=b.y/U;const n=Math.hypot(b.dx,b.dy)||1;let dx=b.dx/n,dy=b.dy/n,run=0;
      while(run<len&&pts.length<40){x+=dx*3;y+=dy*3;run+=3;
        if(x<4){x=4;dx=Math.abs(dx);pts.push([x,y]);}else if(x>W-4){x=W-4;dx=-Math.abs(dx);pts.push([x,y]);}
        if(y<4){y=4;dy=Math.abs(dy);pts.push([x,y]);}
        const r=Math.floor(y/C.CH),c=Math.floor(x/C.CW);if(r>=0&&r<C.ROWS&&c>=0&&c<C.COLS&&f.g[r][c]){pts.push([x,y]);return pts;}
        if(dy>0&&y>=C.PY-4){pts.push([x,y]);return pts;}}
      pts.push([x,y]);return pts;}
    function drawCore(g,x,y,k,t){const d=CORE[k];g.save();g.translate(x,y);g.fillStyle=d.c;g.strokeStyle='#fff';g.lineWidth=1.4;g.shadowColor=d.c;g.shadowBlur=8;g.beginPath();
      if(k===0){g.moveTo(0,-7);g.lineTo(7,0);g.lineTo(0,7);g.lineTo(-7,0);g.closePath();}
      else if(k===1){rr(g,-6,-6,12,12,3);}
      else{g.moveTo(-7,-5);g.lineTo(7,-5);g.lineTo(0,7);g.closePath();}
      g.fill();g.shadowBlur=0;g.stroke();g.fillStyle='#10182c';g.font='bold 9px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(d.t,0,k===2?-1:0.5);g.restore();}
    function drawField(i,alpha,dt){
      const seat=seats[i],f=st.f[seat],cv=canv[i],g=g2[i],sc=cv._sc;if(!sc)return;
      g.setTransform(1,0,0,1,0,0);g.fillStyle='#070d1b';g.fillRect(0,0,cv.width,cv.height);
      g.setTransform(sc,0,0,sc,0,0);
      let sx=0,sy=0;if(shake[i]>0&&!rc.reduced){sx=(Math.random()-.5)*5*shake[i]/0.35;sy=(Math.random()-.5)*3*shake[i]/0.35;}
      g.save();g.translate(sx,sy+TOP);
      const bgG=g.createLinearGradient(0,0,0,H);bgG.addColorStop(0,'#101d3c');bgG.addColorStop(1,'#0a1226');g.fillStyle=bgG;g.fillRect(0,0,W,H);
      g.strokeStyle='rgba(120,150,220,.07)';g.lineWidth=1;g.beginPath();for(let c=1;c<C.COLS;c++){g.moveTo(c*C.CW,0);g.lineTo(c*C.CW,C.DEAD*C.CH);}g.stroke();
      if(f.slowT>0){g.fillStyle='rgba(80,160,255,.10)';g.fillRect(0,0,W,H);}
      // dead line
      const dang=f.lo>=C.DEAD-2;g.strokeStyle=dang?'#ff5566':'rgba(255,107,107,.65)';g.lineWidth=dang?2:1.2;g.setLineDash([6,5]);g.lineDashOffset=-(performance.now()/60)%11;g.beginPath();g.moveTo(0,C.DEAD*C.CH);g.lineTo(W,C.DEAD*C.CH);g.stroke();g.setLineDash([]);
      if(dang){g.fillStyle='rgba(255,60,80,'+(0.10+0.08*Math.sin(performance.now()/120))+')';g.fillRect(0,C.DEAD*C.CH-14,W,14);}
      g.fillStyle='rgba(255,140,140,.8)';g.font='8px sans-serif';g.textAlign='left';g.textBaseline='bottom';g.fillText('DEAD LINE',3,C.DEAD*C.CH-2);
      // blocks
      for(let r=0;r<C.ROWS;r++){const row=f.g[r];for(let c=0;c<C.COLS;c++){const v=row[c];if(v)drawBlock(g,v,c*C.CW,r*C.CH);}}
      // barrier
      if(f.bar){g.strokeStyle='#7ff';g.lineWidth=3;g.shadowColor='#5ff';g.shadowBlur=8;g.beginPath();g.moveTo(0,393);g.lineTo(W,393);g.stroke();g.shadowBlur=0;}
      // cores
      for(const c of f.cores)drawCore(g,c.x/U,(c.y+C.CORE_R*0)/U+0,c.k,0);
      // guide line (humans' own fields)
      if(humans.includes(seat)){const sp=M.ballSpeed(st,f);const long=f.slowT>0;
        for(const b of f.balls){if(b.tmp)continue;const pts=guide(f,b,long?900:70);g.strokeStyle=long?'rgba(120,220,255,.85)':'rgba(255,255,255,.35)';g.lineWidth=long?1.6:1;g.setLineDash([3,4]);g.beginPath();pts.forEach((p,k)=>k?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();g.setLineDash([]);}}
      // paddle
      const bs=M.boxes(f);const rev=f.revT>0;
      for(const b of bs){const x=b[0]/U,y=b[2]/U,w=(b[1]-b[0])/U,hh=(b[3]-b[2])/U;const gg=g.createLinearGradient(0,y,0,y+hh);gg.addColorStop(0,rev?'#ffb86b':f.shape?'#7dffc0':'#bfe6ff');gg.addColorStop(1,rev?'#c0602a':f.shape?'#2f9f72':'#6a7bff');g.fillStyle=gg;rr(g,x,y,w,hh,2.5);g.fill();g.strokeStyle='#fff';g.lineWidth=1;g.stroke();}
      if(rev){g.fillStyle='#ffd0a0';g.font='bold 12px sans-serif';g.textAlign='center';g.textBaseline='bottom';g.fillText('⇄ 逆操作',f.pc/U,C.PY-16);}
      // balls
      const sp=M.ballSpeed(st,f);
      if(!f.balls.length&&f.serve>0){g.fillStyle='#fff';g.beginPath();g.arc(f.pc/U,C.PY-C.R-1,C.R,0,6.3);g.fill();g.font='bold 13px sans-serif';g.textAlign='center';g.fillStyle='#e8c978';g.fillText(String(Math.ceil(f.serve/30)),f.pc/U,C.PY-24);}
      const tr=trail[i];
      for(const b of f.balls){const bx=(b.x+b.dx*sp/1000*alpha)/U,by=(b.y+b.dy*sp/1000*alpha)/U;
        const col=b.pr>0?'#ffb04a':b.tmp?'#7fe8ff':'#ffffff';
        g.fillStyle=col;g.shadowColor=col;g.shadowBlur=b.pr>0?12:7;g.beginPath();g.arc(bx,by,b.tmp?3.6:4.4,0,6.3);g.fill();g.shadowBlur=0;
        if(b.pr>0||f.slowT>0){g.strokeStyle=b.pr>0?'rgba(255,176,74,.6)':'rgba(120,200,255,.5)';g.lineWidth=2;g.beginPath();g.moveTo(bx,by);g.lineTo(bx-b.dx*sp/1000/U*4,by-b.dy*sp/1000/U*4);g.stroke();}}
      // particles
      const a=fx[i];for(let k=a.length-1;k>=0;k--){const p=a[k];p.l-=dt;if(p.l<=0){a.splice(k,1);continue;}p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=120*dt;g.globalAlpha=Math.min(1,p.l/0.3);g.fillStyle=p.c;g.fillRect(p.x-1.5,p.y-1.5,3,3);}g.globalAlpha=1;
      // effect chips
      let cx=3;const chip=(t,col,fr)=>{g.fillStyle='rgba(8,14,30,.8)';rr(g,cx,H-16,34,12,3);g.fill();g.fillStyle=col;g.fillRect(cx+2,H-6,30*Math.max(0,Math.min(1,fr)),2);g.font='bold 8px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText(t,cx+17,H-10.5);cx+=37;};
      if(f.splitT>0)chip('SPLIT','#ffd84a',f.splitT/C.SPLIT_T);if(f.shT>0)chip('T-PAD','#5fe0a0',f.shT/C.SHAPE_T);if(f.slowT>0)chip('SLOW','#6cb8ff',f.slowT/C.SLOW_T);if(f.bar)chip('BARRIER','#7ff',1);
      // stall warning
      if(f.nh>=C.STALL_T-90&&f.balls.length){g.fillStyle='rgba(255,200,80,'+(0.55+0.3*Math.sin(performance.now()/100))+')';g.font='bold 11px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(f.nh>=C.STALL_T?'停滞ペナルティ中!':'ブロックを壊そう!',W/2,C.DEAD*C.CH+16);}
      // pointer marker
      if(i===0&&humans.includes(seat)&&(local||ctl==='mouse')&&ptrX!=null){g.fillStyle='rgba(255,255,255,.25)';g.beginPath();g.moveTo(ptrX,H-2);g.lineTo(ptrX-4,H+3);g.lineTo(ptrX+4,H+3);g.fill();}
      g.restore();
      // top strip: incoming garbage
      g.fillStyle='#0b1326';g.fillRect(0,0,W,TOP);
      g.font='bold 10px sans-serif';g.textAlign='left';g.textBaseline='middle';
      if(f.gq>0){const blink=f.gt<30&&Math.floor(performance.now()/120)%2===0;g.fillStyle=blink?'#fff':'#ff6b6b';g.fillText('▼ 来襲 '+f.gq,4,TOP/2);const n=Math.min(f.gq,16);for(let k=0;k<n;k++){g.fillStyle=blink?'#fff':'#ff6b6b';g.fillRect(70+k*10,TOP/2-4,8,8);}}
      else{g.fillStyle='#6e7ea8';g.fillText('残り '+f.n+'  攻撃力 '+f.bk,4,TOP/2);}
      g.strokeStyle=humans.includes(seat)?'#e8c978':'#3b4d78';g.lineWidth=2;g.strokeRect(1,1,W-2,LH-2);
      if(flash[i]>0){g.fillStyle='rgba(255,255,255,'+Math.min(.35,flash[i])+')';g.fillRect(0,0,W,LH);}
      if(st.over){g.fillStyle='rgba(0,0,0,.35)';g.fillRect(0,0,W,LH);}}
    let lastT=performance.now();
    return{el,
      draw(state,events,info){
        st=state;const now=performance.now(),dt=Math.min(0.1,(now-lastT)/1000);lastT=now;
        if(info.tick<30){skillReq[0]=skillReq[1]=false;}
        if(events&&events.length)onEvents(events);
        for(let i=0;i<2;i++){if(shake[i]>0)shake[i]=Math.max(0,shake[i]-dt);if(flash[i]>0)flash[i]=Math.max(0,flash[i]-dt);}
        drawField(0,info.paused?0:info.alpha,dt);drawField(1,info.paused?0:info.alpha,dt);
        // docks
        for(const d of docks){const f=state.f[d.seat];let s='ready',cd=0;
          if(state.rules.skills===false)s='disabled';else if(f.sk){const ch=state.chars[d.seat];if(ch==='chrono'&&f.slowT>0){s='cooling';cd=f.slowT/C.SLOW_T;}else if(ch==='nox'&&state.f[1-d.seat].revT>0){s='cooling';cd=state.f[1-d.seat].revT/C.REV_T;}else s='used';}
          else if(state.tick<30)s='disabled';
          const sig=s+Math.round(cd*20);if(sig!==d.sig){d.sig=sig;d.set({state:s,cd:1-cd});}}},
      sample,
      reset(s){st=s;fx[0].length=fx[1].length=0;},
      pause(on){if(on)keys.clear();},
      cancel(){return false;},
      destroy(){destroyed=true;window.removeEventListener('resize',onResize);window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp);window.removeEventListener('pointercancel',onUp);window.removeEventListener('pointerdown',onDownAny);keys.destroy();if(cutWrap&&cut.show===cutWrap)cut.show=cutOrig;}};
  }
}});
})(window);
