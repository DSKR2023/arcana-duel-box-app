// ===== ADB.slideshow(gameId) : the auto-advancing "how it plays" slides shown under the game list =====
// Sources, in order:
//   1. images listed in assets/slides/manifest.js :  window.ADB_SLIDES = { gameId: [ {src:'assets/slides/mines_1.webp', cap:'caption'}, ... ] }
//   (a game that has pictures shows ONLY the pictures: real game screens are easier to understand than text. The text panels below are the fallback
//    for a game without pictures, or when none of its pictures can be loaded)
//   2. text-only panels from ADB.GAMES[id].slides = [ {glyph:'🔥', head:'heading', cap:'one or two sentences'}, ... ]  (3-4 steps)
//   3. text-only panels generated from ADB.GAMES[id].howto (the how-to lines)
// Auto-advances every 7 s (text steps) / 4.5 s (pictures); pauses while the pointer is over it / it has focus / it was just touched; dots + prev/next + a play/pause button.
// prefers-reduced-motion: no auto-advance and no fade (the player moves with the buttons).
(function(G){
const ADB=G.ADB,h=ADB.h;
const GENRE_COLOR={puzzle:'#4fb3ff',action:'#ff7a4d',board:'#b77bff'};
const INTERVAL=7000,IMG_INTERVAL=4500;   // reading time: Muse found 3.5 s too fast
const reduced=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return false;}};
function textSlides(id){
  const def=ADB.GAMES[id]||{};
  const sl=def.slides&&def.slides.length?def.slides:null;
  if(sl)return sl.map((s,i)=>({glyph:s.glyph,head:s.head,cap:s.cap,step:i+1}));
  const lines=(def.howto||[]).map(t=>String(t).replace(/^[・\s]+/,'')).filter(Boolean);
  if(lines.length)return lines.slice(0,4).map((t,i)=>({glyph:def.glyph||'✦',head:i===0?def.name:'ポイント '+i,cap:t,step:i+1}));
  return[{glyph:def.glyph||'✦',head:def.name||id,cap:def.desc||'',step:1}];}
function textOnly(id){const text=textSlides(id);text.forEach(s=>{s.of=text.length;});return text;}
function slidesOf(id){                 // real-screen pictures first (and only); text panels when there are no pictures
  const imgs=((G.ADB_SLIDES&&G.ADB_SLIDES[id])||[]).filter(s=>s&&s.src).map(s=>({img:s.src,cap:s.cap||''}));
  return imgs.length?imgs:textOnly(id);}
ADB.slideshow=function(id){
  const def=ADB.GAMES[id]||{};let list=slidesOf(id);let cur=0,timer=null,hold=false,holdUntil=0,manual=false,playing=!reduced();
  const color=def.color||GENRE_COLOR[def.genre]||'#c9a24a';
  const el=h('div',{class:'slides','data-game':id,style:{'--sc':color},role:'region','aria-roledescription':'carousel','aria-label':(def.name||'')+'の遊び方'});
  const stage=h('div',{class:'sl-stage','aria-live':'off'}),bar=h('div',{class:'sl-bar'}),dots=h('div',{class:'sl-dots'}),prog=h('div',{class:'sl-prog'});
  const prev=h('button',{type:'button',class:'btn sm sl-nav','aria-label':'前のスライド',onclick:()=>go(cur-1,true)},'◀'),next=h('button',{type:'button',class:'btn sm sl-nav','aria-label':'次のスライド',onclick:()=>go(cur+1,true)},'▶');
  const pp=h('button',{type:'button',class:'btn sm sl-nav','aria-label':'自動再生の切り替え',onclick:()=>{playing=!playing;pp.textContent=playing?'⏸':'▶ 再生';restart();}},playing?'⏸':'▶ 再生');
  const panels=[];
  function build(){stage.replaceChildren();panels.length=0;dots.replaceChildren();
    list.forEach((s,i)=>{let p;
      if(s.img){p=h('img',{class:'sl-img',src:s.img,alt:s.cap||'',loading:i===0?'eager':'lazy',draggable:'false',onerror:()=>{list=list.filter(x=>x!==s);if(!list.length)list=textOnly(id);cur=0;build();}});
        p.__capEl=s.cap?h('div',{class:'sl-icap',style:{display:'none'}},s.cap):null;panels.push(p);stage.append(p);if(p.__capEl)stage.append(p.__capEl);}
      else{p=h('div',{class:'sl-panel'},h('div',{class:'sl-step'},`STEP ${s.step||i+1} / ${s.of||list.length}`),s.glyph?h('div',{class:'sl-glyph','aria-hidden':'true'},s.glyph):null,h('div',{class:'sl-head'},s.head||''),h('div',{class:'sl-cap'},s.cap||''));panels.push(p);stage.append(p);}
      dots.append(h('i',{role:'button',tabindex:'0','aria-label':`${i+1}枚目へ`,onclick:()=>go(i,true),onkeydown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go(i,true);}}}));});
    show(0);}
  function show(i){cur=(i+list.length)%list.length;panels.forEach((p,k)=>{p.classList.toggle('on',k===cur);if(p.__capEl)p.__capEl.style.display=k===cur?'':'none';});
    [...dots.children].forEach((d,k)=>d.classList.toggle('on',k===cur));
    prog.style.animation='none';void prog.offsetWidth;if(playing&&list.length>1&&!reduced())prog.style.animation=`slprog ${dur()}ms linear forwards`;
    prog.style.animationPlayState=hold?'paused':'running';}
  function go(i,byUser){show(i);if(byUser){holdUntil=Date.now()+8000;restart();}}
  const dur=()=>list[cur]&&list[cur].img?IMG_INTERVAL:INTERVAL;
  function restart(){clearTimeout(timer);timer=null;if(!playing||list.length<2||reduced())return;
    const tick=()=>{if(!el.isConnected)return;if(!(hold||document.hidden||Date.now()<holdUntil))show(cur+1);timer=setTimeout(tick,dur());};
    show(cur);timer=setTimeout(tick,dur());}
  const setHold=v=>{hold=v;prog.style.animationPlayState=v?'paused':'running';};
  el.addEventListener('mouseenter',()=>setHold(true));el.addEventListener('mouseleave',()=>setHold(false));
  el.addEventListener('focusin',()=>setHold(true));el.addEventListener('focusout',()=>setHold(false));
  el.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){holdUntil=Date.now()+8000;}});
  el.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){go(cur-1,true);}else if(e.key==='ArrowRight'){go(cur+1,true);}});
  bar.append(prev,dots,next,reduced()?null:pp);
  el.append(prog,stage,bar);build();restart();
  el.destroy=()=>{clearTimeout(timer);};
  return el;};
})(window);
