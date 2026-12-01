// ===== グラビティ・ドロップ (gdrop) : UI (real-time view, keyboard only + touch pad on phones) =====
// ui.mount(rc) -> {el, draw, sample, reset, pause, destroy}. Orbs are drawn on canvas with a distinct SHAPE per colour.
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const W=6,H=12;
const COL=[null,'#ff5468','#3f9bff','#35cf83','#ffc93c','#8b93a7'];
const NAME=['','赤●','青◆','緑▲','黄★'];

K.defineKeys('gdrop',{left:K.STD.left,right:K.STD.right,down:K.STD.down,rotL:['KeyZ'],rotR:['KeyX','ArrowUp'],skill:['Space','KeyC']},
  {left:'左へ移動',right:'右へ移動',down:'高速落下',rotL:'左回転',rotR:'右回転',skill:'スキル発動'});

// ---------------------------------------------------------------- orb sprites
const cache=new Map();
function glyph(g,v,r){
  g.beginPath();
  if(v===1){g.arc(0,0,r*.62,0,Math.PI*2);}
  else if(v===2){g.moveTo(0,-r);g.lineTo(r*.78,0);g.lineTo(0,r);g.lineTo(-r*.78,0);g.closePath();}
  else if(v===3){g.moveTo(0,-r*.9);g.lineTo(r*.92,r*.68);g.lineTo(-r*.92,r*.68);g.closePath();}
  else if(v===4){for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,k=i%2?r*.46:r*1.05;const x=Math.cos(a)*k,y=Math.sin(a)*k;i?g.lineTo(x,y):g.moveTo(x,y);}g.closePath();}
  else{for(let i=0;i<8;i++){const a=-Math.PI/2+i*Math.PI/4,k=i%2?r*.28:r*1.15;const x=Math.cos(a)*k,y=Math.sin(a)*k;i?g.lineTo(x,y):g.moveTo(x,y);}g.closePath();}
  g.fill();g.stroke();}
function sprite(v,px){
  const key=v+':'+px;let c=cache.get(key);if(c)return c;
  c=document.createElement('canvas');c.width=c.height=px;const g=c.getContext('2d'),m=px/2,r=px*.46;
  g.translate(m,m);
  if(v===5){const s=px*.84;g.fillStyle='#4b5266';g.strokeStyle='#aab2c8';g.lineWidth=Math.max(1,px*.06);
    const q=px*.16;g.beginPath();g.moveTo(-s/2+q,-s/2);g.lineTo(s/2-q,-s/2);g.lineTo(s/2,-s/2+q);g.lineTo(s/2,s/2-q);g.lineTo(s/2-q,s/2);g.lineTo(-s/2+q,s/2);g.lineTo(-s/2,s/2-q);g.lineTo(-s/2,-s/2+q);g.closePath();g.fill();g.stroke();
    g.strokeStyle='#d5dbea';g.lineWidth=Math.max(1,px*.09);g.beginPath();g.moveTo(-s*.22,-s*.22);g.lineTo(s*.22,s*.22);g.moveTo(s*.22,-s*.22);g.lineTo(-s*.22,s*.22);g.stroke();}
  else{
    if(v===6){const hues=['#ff5468','#ffc93c','#35cf83','#3f9bff','#9b7bff','#ff7ad9'];hues.forEach((col,i)=>{g.fillStyle=col;g.beginPath();g.moveTo(0,0);g.arc(0,0,r,i*Math.PI/3,(i+1)*Math.PI/3+.02);g.closePath();g.fill();});}
    else{const grd=g.createRadialGradient(-r*.35,-r*.4,r*.1,0,0,r);grd.addColorStop(0,'#ffffff');grd.addColorStop(.22,COL[v]);grd.addColorStop(1,shade(COL[v],.55));g.fillStyle=grd;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();}
    g.lineWidth=Math.max(1,px*.045);g.strokeStyle='#0008';g.beginPath();g.arc(0,0,r-g.lineWidth/2,0,Math.PI*2);g.stroke();
    g.fillStyle='#ffffffee';g.strokeStyle='#0007';g.lineWidth=Math.max(1,px*.035);g.lineJoin='round';glyph(g,v,px*.23);}
  cache.set(key,c);return c;}
function shade(hex,f){const n=parseInt(hex.slice(1),16);const r=((n>>16)&255)*f|0,gg=((n>>8)&255)*f|0,b=(n&255)*f|0;return'rgb('+r+','+gg+','+b+')';}

// ---------------------------------------------------------------- board
function sizeCanvas(cv,w,hh){const dpr=Math.max(1,Math.min(3,G.devicePixelRatio||1));cv._w=w;cv._h=hh;cv._dpr=dpr;cv.width=Math.round(w*dpr);cv.height=Math.round(hh*dpr);cv.style.width=w+'px';cv.style.height=hh+'px';}
// where the two orbs of the falling pair will end up
function ghostCells(b){const pr=b.pr,DX=[0,1,0,-1],DY=[-1,0,1,0];const cells=[[pr.x,pr.y,pr.cp],[pr.x+DX[pr.o],pr.y+DY[pr.o],pr.cs]];
  const n=[0,0,0,0,0,0];for(let c=0;c<W;c++)for(let r=0;r<H;r++)if(b.g[r*W+c])n[c]++;
  cells.sort((p,q)=>b.grav*(q[1]-p[1]));
  return cells.map(([x,,v])=>{const row=b.grav===1?H-1-n[x]:n[x];n[x]++;return[x,row,v];});}
function drawBoard(cv,s,seat,opt){
  opt=opt||{};const b=s.b[seat],g=cv.getContext('2d'),cs=cv._w/W;const dpr=cv._dpr||1;
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,cv._w,cv._h);
  const flipped=b.grav===-1;
  const bg=g.createLinearGradient(0,0,0,cv._h);bg.addColorStop(flipped?1:0,'#101c3a');bg.addColorStop(flipped?0:1,flipped?'#241a45':'#0b1326');g.fillStyle=bg;g.fillRect(0,0,cv._w,cv._h);
  // grid + gravity chevrons
  g.strokeStyle='#ffffff0c';g.lineWidth=1;g.beginPath();for(let x=1;x<W;x++){g.moveTo(x*cs+.5,0);g.lineTo(x*cs+.5,cv._h);}for(let y=1;y<H;y++){g.moveTo(0,y*cs+.5);g.lineTo(cv._w,y*cs+.5);}g.stroke();
  g.strokeStyle=flipped?'#9b7bff33':'#5fd3ff1c';g.lineWidth=Math.max(2,cs*.12);g.lineCap='round';
  for(let k=0;k<3;k++){const cy=cv._h*(.28+k*.22),cx=cv._w/2,d=b.grav*cs*.45;g.beginPath();g.moveTo(cx-cs*.8,cy-d);g.lineTo(cx,cy+d*.2);g.lineTo(cx+cs*.8,cy-d);g.stroke();}
  // spawn mouth (column 3, the edge new pairs come from)
  const sx=2*cs,sy=flipped?cv._h-2*cs:0;const warn=opt.danger;
  g.fillStyle=warn?'rgba(255,80,90,'+(0.22+0.18*Math.sin((opt.now||0)/120))+')':'#f2c46d14';g.fillRect(sx,sy,cs,2*cs);
  g.strokeStyle=warn?'#ff5468':'#f2c46d';g.lineWidth=2;g.beginPath();const ey=flipped?cv._h-1.5:1.5;g.moveTo(sx,ey);g.lineTo(sx+cs,ey);g.stroke();
  // orbs
  const px=Math.max(8,Math.round(cs*dpr));
  const flipT=ADB.mods.gdrop.consts.FLIP_T;
  let colN=null,fr=0;if(b.ph==='flip'&&!opt.static){const u=1-b.t/flipT;fr=1-u*u;colN=[0,0,0,0,0,0];for(let c=0;c<W;c++)for(let r=0;r<H;r++)if(b.g[r*W+c])colN[c]++;}
  const yOf=(r,c)=>colN?r-b.grav*(H-colN[c])*fr:r;
  const marked=b.ph==='clear'?new Set(b.mk):null;
  // links between neighbours of the same colour
  if(!colN)for(let i=0;i<W*H;i++){const v=b.g[i];if(v<1||v>4)continue;const x=i%W,y=(i/W)|0;g.fillStyle=COL[v]+'b0';
    if(x+1<W&&b.g[i+1]===v)g.fillRect((x+.5)*cs,(y+.32)*cs,cs,cs*.36);
    if(y+1<H&&b.g[i+W]===v)g.fillRect((x+.32)*cs,(y+.5)*cs,cs*.36,cs);}
  for(let i=0;i<W*H;i++){const v=b.g[i];if(!v)continue;const x=i%W,y=(i/W)|0;const dy=yOf(y,x);
    if(marked&&marked.has(i)){const phase=(b.t>>1)&1;const k=0.55+0.45*Math.min(1,b.t/ADB.mods.gdrop.consts.CLEAR_T);
      g.drawImage(sprite(v,px),(x+(1-k)/2)*cs,(dy+(1-k)/2)*cs,cs*k,cs*k);
      if(phase){g.fillStyle='#ffffffaa';g.beginPath();g.arc((x+.5)*cs,(dy+.5)*cs,cs*.46*k,0,Math.PI*2);g.fill();}}
    else g.drawImage(sprite(v,px),x*cs,dy*cs,cs,cs);}
  // falling pair + landing ghost
  if(b.pr&&b.ph==='fall'){const pr=b.pr,DX=[0,1,0,-1],DY=[-1,0,1,0];
    g.globalAlpha=.3;for(const[x,y,v]of ghostCells(b))if(y>=0&&y<H)g.drawImage(sprite(v,px),(x+.08)*cs,(y+.08)*cs,cs*.84,cs*.84);g.globalAlpha=1;
    const can=ADB.mods.gdrop.canFall(b.g,pr,b.grav);const iv=ADB.mods.gdrop.fallInterval(s);const off=can&&!opt.static?b.grav*Math.max(0,Math.min(1,1-b.ft/iv)):0;
    const p1=[pr.x,pr.y+off],p2=[pr.x+DX[pr.o],pr.y+DY[pr.o]+off];
    g.drawImage(sprite(pr.cp,px),p1[0]*cs,p1[1]*cs,cs,cs);g.drawImage(sprite(pr.cs,px),p2[0]*cs,p2[1]*cs,cs,cs);
    g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc((p1[0]+.5)*cs,(p1[1]+.5)*cs,cs*.47,0,Math.PI*2);g.stroke();}     // ring = pivot orb
  // incoming garbage: one pip per orb along the spawn edge
  if(b.pg){const n=Math.min(b.pg,18);g.fillStyle='#d5dbea';const yy=flipped?cv._h-5:2;for(let i=0;i<n;i++)g.fillRect(3+i*(cv._w-6)/18,yy,(cv._w-6)/18-2,3);}
  if(b.dead){g.fillStyle='#000b';g.fillRect(0,0,cv._w,cv._h);g.fillStyle='#ff8793';g.font=`800 ${cs*.9}px system-ui`;g.textAlign='center';g.fillText('出現口が',cv._w/2,cv._h/2-cs*.3);g.fillText('塞がった',cv._w/2,cv._h/2+cs*.8);}
}
function drawNext(cv,s,seat){const b=s.b[seat],g=cv.getContext('2d'),dpr=cv._dpr||1,u=cv._h;g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,cv._w,cv._h);
  const px=Math.max(8,Math.round(u/2*dpr));const list=[b.keep||ADB.mods.gdrop.pairAt(s.qs,b.qi),ADB.mods.gdrop.pairAt(s.qs,b.qi+(b.keep?0:1))];
  list.forEach((p,i)=>{const x=i*u*.7;g.globalAlpha=i?.6:1;g.drawImage(sprite(p[1],px),x,0,u/2,u/2);g.drawImage(sprite(p[0],px),x,u/2,u/2,u/2);});g.globalAlpha=1;}

// ---------------------------------------------------------------- sounds + voices
function vo(n,c){try{if(ADB.voice&&ADB.voice.event)ADB.voice.event(n,c);}catch(e){}}
function sfx(e,x){const p=(n,a,d)=>{try{ADB.snd&&ADB.snd.play(n,a,d);}catch(_){}};const mine=x&&(x.mode==='local'||e.seat===(x.mode==='online'?x.me:0));
  if(e.e==='rot'){if(mine)p('rot');}
  else if(e.e==='lock'){if(mine)p('lock');}
  else if(e.e==='mark'){p('connect',e.chain);if(e.chain>=2&&mine)vo('chain',{n:e.chain});}
  else if(e.e==='attack'){p('attack');vo('gev',{g:'gdrop',e:'garbage'});}
  else if(e.e==='garbage')p('garbage');
  else if(e.e==='overdrive'){if(e.first)p('alarm');}
  else if(e.e==='flip'){p(e.grav<0?'alarm':'swap');vo('gev',{g:'gdrop',e:e.grav<0?'flip':'back'});}
  else if(e.e==='flipq')p('warn');
  else if(e.e==='sionclear')p('special');
  else if(e.e==='noskill'){if(mine)p('err');}}

// ---------------------------------------------------------------- mount
function mount(rc){
  const local=rc.mode==='local';
  const order=rc.mode==='online'?[rc.seatMe,1-rc.seatMe]:[0,1];
  const mine=seat=>rc.localSeats.includes(seat);
  const keys=K.keys({game:'gdrop',local});
  const tbl=K.keyTable('gdrop');
  const root=h('div',{class:'g-gdrop'+(local?' local':'')});
  const fields=h('div',{class:'gd-fields'});
  const sides=[],pointers=[];let lastKeyAt=0,lastMouseAt=-1,mx=0;
  const onKey=()=>{lastKeyAt=performance.now();};G.addEventListener('keydown',onKey);
  for(const seat of order){
    const cv=h('canvas',{class:'gd-board'}),next=h('canvas',{class:'gd-next'});
    const who=local?'P'+(seat+1):mine(seat)?'あなた':rc.mode==='npc'?'CPU':'相手';
    const grav=h('span',{class:'gd-grav'}),pg=h('span',{class:'gd-pg'}),banner=h('div',{class:'gd-banner','aria-live':'polite'});
    const side=h('div',{class:'gd-side '+(mine(seat)?'me':'op'),'data-seat':seat},
      h('div',{class:'gd-head'},h('b',null,who),grav),
      h('div',{class:'gd-sub'},h('span',{class:'gd-nl'},'NEXT'),next,pg),
      h('div',{class:'gd-wrap'},cv,banner));
    let dock=null;
    if(mine(seat)){
      const keyName=local?(seat?'Slash':'KeyC'):(tbl.skill&&tbl.skill[0])||'Space';
      dock=K.skillDock({char:rc.chars[seat],game:'gdrop',state:rc.rules.skills?'ready':'disabled',key:keyName,onClick:()=>{keys.virtual('skill',seat,true);keys.virtual('skill',seat,false);}});
      side.append(dock.el);
      side.append(K.touchPad(keys,[{a:'left',label:'◀'},{a:'down',label:'▼'},{a:'right',label:'▶'},{a:'rotL',label:'↺'},{a:'rotR',label:'↻'},{a:'skill',label:'✨'}],{seat}));
      if(!local){const pt=K.pointer(cv);pointers.push(pt);cv.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){lastMouseAt=performance.now();mx=pt.x01;}});}}
    fields.append(side);
    sides.push({seat,side,cv,next,grav,pg,banner,dock,dockState:'',bannerUntil:0,danger:false,dangerAt:-1e9,txt:''});}
  const keyHint=local?'P1: A/D 移動・S 高速落下・Z/X 回転・C スキル  |  P2: ←/→・↓・,/. 回転・/ スキル  |  Esc/Q ポーズ'
    :`${K.keyName((tbl.left||[])[0])}${K.keyName((tbl.right||[])[0])} 移動 ・ ${K.keyName((tbl.down||[])[0])} 高速落下 ・ ${K.keyName((tbl.rotL||[])[0])}/${K.keyName((tbl.rotR||[])[0])} 回転 ・ ${K.keyName((tbl.skill||[])[0])} スキル ・ Esc/Q ポーズ`;
  root.append(fields,h('div',{class:'gd-hint'},keyHint));
  rc.host.append(root);

  function layout(){
    const vw=G.innerWidth,vh=G.innerHeight;const hostW=Math.min(vw-(vw>=1060?340:16),rc.host.clientWidth||vw);
    const narrow=vw<620;root.classList.toggle('narrow',narrow);
    let big,small;
    if(narrow){
      if(local){big=small=Math.floor((vw-34)/12);}
      else{big=Math.floor(Math.min((vw*0.64-8)/W,(vh-330)/H));big=Math.max(18,Math.min(34,big));small=Math.max(10,Math.min(big,Math.floor((vw-big*W-34)/W)));}}
    else{const c=Math.floor(Math.min((vh-(local?290:300))/H,(hostW-60)/(W*2)));big=small=Math.max(18,Math.min(38,c));}
    for(const sd of sides){const cs=mine(sd.seat)?big:small;sizeCanvas(sd.cv,cs*W,cs*H);const nu=Math.max(22,Math.min(36,cs*1.2));sizeCanvas(sd.next,nu*1.2,nu);sd.side.style.width=Math.max(cs*W+4,96)+'px';}
    dirty=true;}
  let dirty=true;
  layout();const onResize=()=>layout();G.addEventListener('resize',onResize);

  function say(sd,text,cls,ms){sd.banner.textContent=text;sd.banner.className='gd-banner on '+(cls||'');sd.bannerUntil=performance.now()+(ms||900);}
  const sideOf=seat=>sides.find(x=>x.seat===seat);
  const def=ADB.GAMES.gdrop;

  return{el:root,
    draw(s,events,info){
      const now=performance.now();
      for(const e of events||[]){if(e.e==='overdrive'){if(e.first)for(const x of sides)say(x,'オーバードライブ!','gar',1600);continue;}
        const sd=e.seat!=null&&sideOf(e.seat);if(!sd)continue;
        if(e.e==='mark'&&e.chain>=2)say(sd,e.chain+'連鎖!','chain',900);
        else if(e.e==='flip')say(sd,e.grav<0?'重力反転!':'重力が戻った','flip',1300);
        else if(e.e==='flipq')say(sd,'まもなく重力反転…','flip',900);
        else if(e.e==='attack'){const o=sideOf(1-e.seat);if(o&&e.n>=4)say(o,'お邪魔 +'+e.n,'gar',900);}
        else if(e.e==='noskill')say(sd,'今は効果がありません','gar',800);}
      for(const sd of sides){
        const b=s.b[sd.seat];const danger=!b.dead&&def.panic(s,sd.seat);
        if(danger&&!sd.danger&&mine(sd.seat)&&now-sd.dangerAt>15000){sd.dangerAt=now;vo('gev',{g:'gdrop',e:'danger'});}
        sd.danger=danger;
        if(sd.bannerUntil&&now>sd.bannerUntil){sd.bannerUntil=0;sd.banner.className='gd-banner';}
        if(info.changed||dirty||danger){drawBoard(sd.cv,s,sd.seat,{danger,now});drawNext(sd.next,s,sd.seat);}
        const txt=b.grav+'|'+b.pg+'|'+(b.imm>0?Math.ceil(b.imm/30):0)+'|'+(b.fq?1:0);
        if(txt!==sd.txt){sd.txt=txt;
          sd.grav.textContent=b.grav===1?(b.imm>0?`↓ 固定 ${Math.ceil(b.imm/30)}秒`:b.fq?'↓ → 反転予告':'↓ 通常'):'↑ 反転中';
          sd.grav.className='gd-grav'+(b.grav===-1?' flipped':'')+(b.fq?' queued':'');
          sd.pg.textContent=b.pg?'お邪魔 '+b.pg:'';sd.side.classList.toggle('flipped',b.grav===-1);}
        if(sd.dock){const st=!rc.rules.skills?'disabled':b.skUsed?'used':b.dead||b.skq?'disabled':'ready';if(st!==sd.dockState){sd.dockState=st;sd.dock.set({state:st});}}}
      dirty=false;},
    sample(seat){
      const inp={};
      const pl=keys.pressed('left',seat),pr=keys.pressed('right',seat),hl=keys.held('left',seat),hr=keys.held('right',seat);
      if(pl&&!pr){inp.d=-1;inp.n=1;}else if(pr&&!pl){inp.d=1;inp.n=1;}else if(hl!==hr)inp.d=hl?-1:1;
      const pd=keys.pressed('down',seat);if(keys.held('down',seat)||pd)inp.s=1;
      if(keys.pressed('rotL',seat))inp.r=-1;else if(keys.pressed('rotR',seat))inp.r=1;
      if(keys.pressed('skill',seat))inp.k=1;
      // optional "mouse follow" mode (settings): the pair follows the mouse column over your own board until a key is used again
      if(!local&&!inp.d&&K.mouseFollow.get()&&lastMouseAt>lastKeyAt&&pointers[0]&&pointers[0].inside)inp.tx=Math.max(0,Math.min(W-1,Math.floor(mx*W)));
      for(const k in inp)return inp;
      return null;},
    reset(){dirty=true;for(const sd of sides){sd.txt='';sd.dockState='';}},
    pause(on){keys.clear();dirty=true;},
    destroy(){keys.destroy();pointers.forEach(p=>p.destroy());G.removeEventListener('resize',onResize);G.removeEventListener('keydown',onKey);root.remove();}
  };}

// static picture of both fields for the replay list on the result screen
function replayStage(s,room){
  return h('div',{class:'g-gdrop replay'},h('div',{class:'gd-fields'},[0,1].map(seat=>{const cv=h('canvas',{class:'gd-board'});sizeCanvas(cv,20*W,20*H);drawBoard(cv,s,seat,{static:true});
    return h('div',{class:'gd-side'},h('div',{class:'gd-head'},h('b',null,room&&room.players?room.players[seat].name:'P'+(seat+1)),h('span',{class:'gd-grav'+(s.b[seat].grav===-1?' flipped':'')},s.b[seat].grav===1?'↓':'↑ 反転')),cv);})));}

ADB.registerGame({id:'gdrop',sfx,ui:{
  summary:r=>`150秒 / スキル${r.skills?'ON':'OFF'} / 重力反転${r.flip?'ON':'OFF'}`,
  hud:(s,seat)=>{const b=s.b[seat];return{mana:null,lines:[`点 ${b.sc}`,`送信${b.sent} ・ 最大${b.mc}連鎖`+(b.pg?` ・ 予告${b.pg}`:'')]};},
  mount,replayStage
}});
})(window);
