// ===== ミュータント・ワーム (worm) : UI (real-time view, canvas) =====
// Keyboard first (arrows / WASD + Space, remappable); phones get a d-pad and swipe; "mouse follow" (settings) turns toward the pointer.
// Local 2-player: P1 = WASD + C, P2 = arrows + "/" (fixed tables of the shared kit). The arena is not mirrored: both players see the same board.
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const M=ADB.mods.worm,C=M.C,N=C.N,PX=24,SZ=N*PX;
K.defineKeys('worm',{up:K.STD.up,down:K.STD.down,left:K.STD.left,right:K.STD.right,skill:['Space']},{up:'上へ',down:'下へ',left:'左へ',right:'右へ',skill:'スキル発動'});
const COL=[{main:'#4fc3ff',dark:'#1d5f9e',lite:'#c8efff'},{main:'#ff7f9a',dark:'#9e2d52',lite:'#ffd3dd'}];
const DIRS=['up','right','down','left'];
const FOOD_NAME=['','ゴーストベリー','ミラーアップル','ツインシード'];
const VOICE=['','ghost','mirror','twin'];
const lastVoice={};
const voice=e=>{const now=performance.now();if(lastVoice[e]!=null&&now-lastVoice[e]<(e==='crash'?7000:4000))return;lastVoice[e]=now;try{ADB.voice&&ADB.voice.event('gev',{g:'worm',e});}catch(x){}};
const rr=(g,x,y,w,hh,r)=>{g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+hh,r);g.arcTo(x+w,y+hh,x,y+hh,r);g.arcTo(x,y+hh,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();};
const cx_=c=>(c%N)*PX+PX/2,cy_=c=>((c/N)|0)*PX+PX/2;

// ---------- drawing helpers (shared by the live view and the replay picture) ----------
function drawBase(g){
  g.fillStyle='#0b1220';g.fillRect(0,0,SZ,SZ);
  g.fillStyle='#101a30';for(let y=0;y<N;y++)for(let x=(y%2);x<N;x+=2)g.fillRect(x*PX,y*PX,PX,PX);}
function drawStone(g,c){const x=(c%N)*PX,y=((c/N)|0)*PX;g.fillStyle='#6b7388';rr(g,x+1,y+1,PX-2,PX-2,4);g.fill();g.strokeStyle='#c3cbe0';g.lineWidth=1.5;g.stroke();
  g.strokeStyle='#353c50';g.beginPath();g.moveTo(x+5,y+7);g.lineTo(x+12,y+11);g.lineTo(x+10,y+19);g.moveTo(x+12,y+11);g.lineTo(x+19,y+8);g.stroke();}
// foods differ by SHAPE, not only by colour
function drawFood(g,f,t){const x=cx_(f.c),y=cy_(f.c);g.save();g.translate(x,y);
  if(f.k===0){g.fillStyle='#ff6b5e';g.beginPath();g.arc(0,2,6.5,0,6.3);g.fill();g.strokeStyle='#7ee08a';g.lineWidth=2.5;g.beginPath();g.moveTo(0,-4);g.quadraticCurveTo(2,-9,7,-9);g.stroke();}
  else{const p=1+0.08*Math.sin(t/160);g.scale(p,p);
    if(f.k===1){g.fillStyle='#b58cff';g.strokeStyle='#fff';g.lineWidth=1.4;g.beginPath();g.arc(0,-1,9,Math.PI,0);g.lineTo(9,10);g.lineTo(4.5,6);g.lineTo(0,10);g.lineTo(-4.5,6);g.lineTo(-9,10);g.closePath();g.fill();g.stroke();g.fillStyle='#1a1033';g.fillRect(-4.5,-3,3,4);g.fillRect(1.5,-3,3,4);}
    else if(f.k===2){g.fillStyle='#5fe3ff';g.strokeStyle='#fff';g.lineWidth=1.4;g.beginPath();g.moveTo(0,-11);g.lineTo(11,0);g.lineTo(0,11);g.lineTo(-11,0);g.closePath();g.fill();g.stroke();
      g.strokeStyle='#06324a';g.lineWidth=2;g.beginPath();g.moveTo(-5,-2);g.lineTo(5,-2);g.lineTo(2,-5);g.moveTo(5,3);g.lineTo(-5,3);g.lineTo(-2,6);g.stroke();}
    else{g.fillStyle='#ffd45a';g.strokeStyle='#fff';g.lineWidth=1.4;for(const s of[-1,1]){g.beginPath();g.ellipse(s*4.5,0,5,8.5,s*0.45,0,6.3);g.fill();g.stroke();}}}
  g.restore();
  if(f.k>0){const left=Math.max(0,Math.min(1,(f.t-f._now)/C.SPECIAL_LIFE));if(f._now!=null){g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=1.5;g.beginPath();g.arc(x,y,11.5,-1.57,-1.57+6.283*left);g.stroke();}}}
// body: rounded segments joined to their neighbour; P2 carries a stripe so the two are not told apart by colour alone
function drawWorm(g,cells,dir,seat,o){
  const c=COL[seat];o=o||{};g.save();g.globalAlpha=o.alpha==null?1:o.alpha;
  for(let i=cells.length-1;i>=0;i--){const q=cells[i],x=(q%N)*PX,y=((q/N)|0)*PX;
    const head=i===0;g.fillStyle=head?c.main:(i%2?c.dark:c.main);
    rr(g,x+1.5,y+1.5,PX-3,PX-3,head?8:6);g.fill();
    if(i>0){const p=cells[i-1];const dx=(p%N)-(q%N),dy=((p/N)|0)-((q/N)|0);if(Math.abs(dx)+Math.abs(dy)===1){g.fillRect(x+4+dx*PX/2,y+4+dy*PX/2,PX-8,PX-8);}}
    if(!head){if(seat===1){g.strokeStyle=c.lite;g.lineWidth=2;g.beginPath();g.moveTo(x+7,y+PX-7);g.lineTo(x+PX-7,y+7);g.stroke();}else{g.fillStyle=c.lite;g.beginPath();g.arc(x+PX/2,y+PX/2,2.6,0,6.3);g.fill();}}
    if(o.dashed){g.setLineDash([3,3]);g.strokeStyle='#ffd45a';g.lineWidth=1.5;rr(g,x+1.5,y+1.5,PX-3,PX-3,6);g.stroke();g.setLineDash([]);}}
  if(cells.length){const q=cells[0],x=cx_(q),y=cy_(q),dx=C.DX[dir],dy=C.DY[dir];
    for(const s of[-1,1]){const ex=x+dx*4+(dy!==0?s*5:0),ey=y+dy*4+(dx!==0?s*5:0);g.fillStyle='#fff';g.beginPath();g.arc(ex,ey,3.6,0,6.3);g.fill();g.fillStyle='#10131f';g.beginPath();g.arc(ex+dx*1.3,ey+dy*1.3,1.9,0,6.3);g.fill();}
    if(o.mine){g.strokeStyle='#f2c46d';g.lineWidth=2.5;rr(g,x-PX/2+0.5,y-PX/2+0.5,PX-1,PX-1,9);g.stroke();}}
  g.restore();}
function drawAll(g,s,mine,t){
  drawBase(g);
  for(const q of s.stone)drawStone(g,q);
  for(const f of s.food){f._now=s.tick;drawFood(g,f,t);delete f._now;}
  for(let p=0;p<2;p++){const w=s.w[p];
    if(w.tb.length){const arming=w.tw>C.TWIN_T;drawWorm(g,w.tb,(w.dir+2)%4,p,{alpha:arming?(Math.floor(t/110)%2?0.2:0.45):0.7,dashed:true});}
    if(!w.alive)continue;
    const prot=w.pt>s.tick;let alpha=1;if(prot)alpha=Math.floor(t/100)%2?0.35:0.7;else if(w.gh>0)alpha=(w.gh<60&&Math.floor(t/100)%2)?1:0.6;
    drawWorm(g,w.b,w.dir,p,{alpha,mine:mine.includes(p)});
    const hx=cx_(w.b[0]),hy=cy_(w.b[0]);
    if(prot){g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=2;g.beginPath();g.arc(hx,hy,PX*0.75,0,6.3);g.stroke();}
    if(w.fast>0){g.strokeStyle='#f2c46d';g.lineWidth=2;for(const k of[1,2]){const bx=hx-C.DX[w.dir]*PX*0.55*k,by=hy-C.DY[w.dir]*PX*0.55*k;g.beginPath();g.moveTo(bx-C.DY[w.dir]*7,by-C.DX[w.dir]*7);g.lineTo(bx+C.DY[w.dir]*7,by+C.DX[w.dir]*7);g.stroke();}}
    if(w.jump){g.strokeStyle='#5fd6a0';g.lineWidth=2.5;g.setLineDash([3,3]);rr(g,hx+C.DX[w.dir]*PX*2-PX/2+2,hy+C.DY[w.dir]*PX*2-PX/2+2,PX-4,PX-4,5);g.stroke();g.setLineDash([]);}}}
function replayStage(s){
  const cv=h('canvas',{class:'wm-cv wm-static',width:SZ,height:SZ});const g=cv.getContext('2d');drawAll(g,ADB.clone(s),[],0);
  return h('div',{class:'g-worm'},h('div',{class:'mut'},`P1 ${s.w[0].sc} - ${s.w[1].sc} P2`),cv);}

ADB.registerGame({id:'worm',ui:{
  replayStage,
  summary:r=>`90秒 / 特殊餌${r.special!==false?'ON':'OFF'} / スキル${r.skills!==false?'ON':'OFF'}`,
  hud:(s,seat)=>{const w=s.w[seat];return{mana:null,lines:[`得点 ${w.sc}`,w.alive?`長さ ${w.b.length}`:'復活待ち…']};},
  mount(rc){
    // real-time board: a full-screen skill cut-in would blind the opponent, so use the small banner while this view is mounted
    const cut=ADB.cutin,cutOrig=cut&&cut.show;let cutWrap=null;
    if(cutOrig){cutWrap=o=>cutOrig.call(cut,Object.assign({},o,{compact:true}));cut.show=cutWrap;}
    const mode=rc.mode,local=mode==='local';
    const humans=rc.localSeats.slice();
    const me=mode==='online'?rc.seatMe:0;
    const keys=K.keys({game:'worm',local});
    const queue=[[],[]],skillReq=[false,false];
    let st=rc.state,destroyed=false,follow=null,swipe=null,lastKey=0;
    const fx=[],banners=[];let shake=0,flash=0;
    const nameOf=p=>(rc.names&&rc.names[p])||('P'+(p+1));
    // ---- DOM ----
    const chips=[0,1].map(p=>{const sc=h('b',{class:'wm-sc'},'0'),fxt=h('span',{class:'wm-fx'},'');
      const el=h('div',{class:'wm-chip p'+p+(humans.includes(p)&&!local?' me':'')},h('span',{class:'wm-who'},h('i',{class:'wm-swatch'}),nameOf(p)+(humans.includes(p)&&mode!=='local'?'(あなた)':'')),sc,fxt);return{el,sc,fxt,sig:''};});
    const cv=h('canvas',{class:'wm-cv'}),g=cv.getContext('2d');
    const docks=humans.map(p=>{const d=K.skillDock({char:rc.chars[p],game:'worm',state:'ready',key:local?(p?'/':'C'):(K.keyTable('worm').skill||['Space'])[0],onClick:()=>{skillReq[p]=true;}});d.seat=p;d.sig='';return d;});
    const pad=p=>{const el=K.touchPad(keys,[{a:'up',label:'▲'},{a:'left',label:'◀'},{a:'down',label:'▼'},{a:'right',label:'▶'},{a:'skill',label:'✨'}],{seat:p});el.classList.add('wm-pad','p'+p);return el;};
    const pads=h('div',{class:'wm-pads'+(local?' two':'')},humans.map(p=>pad(p)));
    const help=h('div',{class:'mut wm-help'},local?'P1: WASD + C ／ P2: 矢印 + /':'矢印 / WASD で方向転換・Space でスキル(スマホは十字ボタンかスワイプ)');
    const legend=h('div',{class:'wm-legend'},[0,1,2,3].map(k=>{const c=h('canvas',{width:PX,height:PX});const x=c.getContext('2d');drawFood(x,{c:0,k,t:0},0);return h('span',null,c,['餌(+2)','ゴースト','ミラー','ツイン'][k]);}));
    const el=h('div',{class:'g-worm'},h('div',{class:'wm-top'},chips[0].el,chips[1].el),h('div',{class:'wm-stage'},cv),h('div',{class:'wm-docks'+(local?' two':'')},docks.map(d=>d.el)),pads,legend,help);
    function layout(){
      const aw=Math.max(240,(rc.host&&rc.host.clientWidth)||window.innerWidth-24),coarse=K.coarse();
      const ah=Math.max(260,window.innerHeight-(coarse?330:290));
      const w=Math.floor(Math.max(240,Math.min(aw-6,ah,600)));
      const dpr=Math.max(1,Math.min(2.5,window.devicePixelRatio||1));
      cv.style.width=w+'px';cv.style.height=w+'px';cv.width=cv.height=Math.round(w*dpr);cv._sc=w*dpr/SZ;}
    layout();window.addEventListener('resize',layout);
    // ---- input ----
    const push=(p,d)=>{const q=queue[p];if(q[q.length-1]!==d&&q.length<3)q.push(d);};
    const onDown=e=>{if(e.pointerType!=='mouse'){swipe={x:e.clientX,y:e.clientY,id:e.pointerId};try{cv.setPointerCapture(e.pointerId);}catch(x){}e.preventDefault();}};
    const onMove=e=>{
      if(swipe&&e.pointerId===swipe.id){const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;if(Math.max(Math.abs(dx),Math.abs(dy))>=22){push(me,Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0));swipe.x=e.clientX;swipe.y=e.clientY;}return;}
      if(e.pointerType==='mouse'&&!local&&K.mouseFollow.get()){const r=cv.getBoundingClientRect();follow={x:(e.clientX-r.left)/r.width*N,y:(e.clientY-r.top)/r.height*N,t:performance.now()};}};
    const onUp=e=>{if(swipe&&e.pointerId===swipe.id)swipe=null;};
    cv.addEventListener('pointerdown',onDown);cv.addEventListener('pointermove',onMove);cv.addEventListener('pointerup',onUp);cv.addEventListener('pointercancel',onUp);
    function sample(seat){
      if(!humans.includes(seat)||destroyed||!st)return null;
      for(let d=0;d<4;d++)if(keys.pressed(DIRS[d],seat)){push(seat,d);lastKey=performance.now();}
      if(keys.pressed('skill',seat))skillReq[seat]=true;
      const w=st.w[seat],out={};let any=false;
      if(queue[seat].length){out.d=queue[seat].shift();any=true;}
      else if(!local&&follow&&w.alive&&K.mouseFollow.get()&&follow.t>lastKey&&!w.q.length&&M.willStep(st,seat)){
        const hx=(w.b[0]%N)+0.5,hy=((w.b[0]/N)|0)+0.5,dx=follow.x-hx,dy=follow.y-hy;
        if(Math.max(Math.abs(dx),Math.abs(dy))>0.6){let d=Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0);if(d===(w.dir+2)%4)d=Math.abs(dx)>Math.abs(dy)?(dy>0?2:0):(dx>0?1:3);
          if(d!==w.dir&&d!==(w.dir+2)%4){out.d=d;any=true;}}}
      if(skillReq[seat]){out.s=1;any=true;skillReq[seat]=false;}
      return any?out:null;}
    // ---- effects ----
    const burst=(c,col,n,sp)=>{const x=cx_(c),y=cy_(c);for(let i=0;i<n&&fx.length<160;i++){const a=Math.random()*6.283,v=(0.3+Math.random())*(sp||80);fx.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:0.4+Math.random()*0.35,c:col});}};
    const banner=(text,c,col)=>{banners.push({text,x:Math.max(60,Math.min(SZ-60,cx_(c))),y:Math.max(24,cy_(c)-14),l:1.1,c:col});if(banners.length>5)banners.shift();};
    function onEvents(evs){
      for(const e of evs){
        if(e.e==='crash'){const c=e.y*N+e.x;burst(c,COL[e.seat].main,rc.reduced?6:26,120);banner('クラッシュ! '+(e.seat===0?'P2':'P1')+' +1',c,'#fff');shake=0.3;flash=0.2;voice('crash');}
        else if(e.e==='eat'){burst(e.c,e.k===0?'#ff9a7a':['','#b58cff','#5fe3ff','#ffd45a'][e.k],e.k?14:6,e.k?90:50);if(e.k){banner(FOOD_NAME[e.k]+(e.fail?'(出現できず)':'!'),e.c,['','#d3baff','#a6f0ff','#ffe49a'][e.k]);if(!e.fail)voice(VOICE[e.k]);}}
        else if(e.e==='spawn')burst(e.y*N+e.x,'#ffffff',10,60);
        else if(e.e==='jump'){const w=st.w[e.seat];if(w.alive)burst(w.b[0],'#5fd6a0',10,70);}}}
    let lastT=performance.now();
    return{el,
      draw(state,events,info){
        st=state;const now=performance.now(),dt=Math.min(0.1,(now-lastT)/1000);lastT=now;
        if(events&&events.length)onEvents(events);
        if(info.tick<30){skillReq[0]=skillReq[1]=false;}
        const sc=cv._sc;g.setTransform(sc,0,0,sc,0,0);
        g.save();if(shake>0){shake=Math.max(0,shake-dt);if(!rc.reduced)g.translate((Math.random()-.5)*10*shake,(Math.random()-.5)*10*shake);}
        drawAll(g,state,local?[]:humans,now);
        // where my worm goes next (queued turn included)
        for(const p of humans){const w=state.w[p];if(!w.alive||state.over)continue;let d=w.dir;if(!w.jump)for(const q of w.q){if(q!==w.dir&&q!==(w.dir+2)%4){d=q;break;}}
          let x=(w.b[0]%N)+C.DX[d]*(w.jump?2:1),y=((w.b[0]/N)|0)+C.DY[d]*(w.jump?2:1);if(w.gh>0){x=(x+N)%N;y=(y+N)%N;}
          if(x>=0&&y>=0&&x<N&&y<N){g.fillStyle='rgba(242,196,109,.55)';g.beginPath();g.arc(x*PX+PX/2,y*PX+PX/2,3,0,6.3);g.fill();}}
        for(let i=fx.length-1;i>=0;i--){const p=fx[i];p.l-=dt;if(p.l<=0){fx.splice(i,1);continue;}p.x+=p.vx*dt;p.y+=p.vy*dt;g.globalAlpha=Math.min(1,p.l/0.3);g.fillStyle=p.c;g.fillRect(p.x-2,p.y-2,4,4);}g.globalAlpha=1;
        g.font='bold 16px sans-serif';g.textAlign='center';g.textBaseline='middle';
        for(let i=banners.length-1;i>=0;i--){const b=banners[i];b.l-=dt;if(b.l<=0){banners.splice(i,1);continue;}g.globalAlpha=Math.min(1,b.l/0.3);g.lineWidth=4;g.strokeStyle='#0b1220';g.strokeText(b.text,b.x,b.y-(1.1-b.l)*14);g.fillStyle=b.c;g.fillText(b.text,b.x,b.y-(1.1-b.l)*14);}g.globalAlpha=1;
        // respawn countdown
        let line=0;for(let p=0;p<2;p++){const w=state.w[p];if(w.alive||state.over)continue;g.fillStyle='rgba(8,12,24,.8)';rr(g,SZ/2-110,SZ/2-18+line*40,220,34,8);g.fill();g.fillStyle=COL[p].main;g.fillText(`P${p+1} 復活まで ${Math.max(0,Math.ceil((w.rt-state.tick)/30))}`,SZ/2,SZ/2+line*40);line++;}
        g.restore();
        // arena frame: dashed when someone I control can pass through the walls
        const ghost=humans.some(p=>state.w[p].gh>0);g.setLineDash(ghost?[10,8]:[]);g.lineWidth=4;g.strokeStyle=ghost?'#b58cff':'#9b7bff';g.strokeRect(2,2,SZ-4,SZ-4);g.setLineDash([]);
        if(flash>0){flash=Math.max(0,flash-dt);g.fillStyle=`rgba(255,255,255,${flash})`;g.fillRect(0,0,SZ,SZ);}
        for(let p=0;p<2;p++){const w=state.w[p],ch=chips[p];const t=[];if(w.gh>0)t.push('👻'+Math.ceil(w.gh/30));if(w.tw>0)t.push('分身'+Math.ceil(Math.min(w.tw,C.TWIN_T)/30));if(w.fast>0)t.push('2倍速'+Math.ceil(w.fast/30));if(w.alive&&w.pt>state.tick)t.push('無敵');if(w.jump)t.push('ワープ準備');if(!w.alive)t.push('復活待ち');
          const sig=w.sc+'|'+t.join(' ')+'|'+(w.alive?w.b.length:0);if(sig!==ch.sig){ch.sig=sig;ch.sc.textContent=String(w.sc);ch.fxt.textContent=(w.alive?'長さ'+w.b.length+' ':'')+t.join(' ');}}
        for(const d of docks){const w=state.w[d.seat],ch=state.chars[d.seat];let s='ready',cd=0;
          if(state.rules.skills===false)s='disabled';else if(w.sk){if(ch==='chrono'&&w.fast>0){s='cooling';cd=w.fast/C.FAST_T;}else s='used';}else if(state.tick<30||!w.alive)s='disabled';
          const sig=s+Math.round(cd*20);if(sig!==d.sig){d.sig=sig;d.set({state:s,cd:1-cd});}}},
      sample,
      reset(s){st=s;fx.length=banners.length=0;queue[0].length=queue[1].length=0;},
      pause(on){if(on){keys.clear();queue[0].length=queue[1].length=0;swipe=null;}},
      cancel(){return false;},
      destroy(){destroyed=true;window.removeEventListener('resize',layout);keys.destroy();if(cutWrap&&cut.show===cutWrap)cut.show=cutOrig;}};
  }
}});
})(window);
