// ===== Rune Harvest: one-stone-at-a-time animation =====
// The engine (rune.js applyT) records the board after every stone; this module plays those frames:
//   pick up -> each stone hops to its hole (and the hole pulses) -> special effects (capture / heavy / bomb explosion) -> final board -> bonus.
// While it plays, input is locked and the clocks are paused (app.js). Click anywhere on the board to skip it.
(function(G){
const ADB=G.ADB;const A=ADB.anim={cur:null};
const BASE={LEAD:160,FLY:240,STEP:360,POST:420,FXMS:750};   // milliseconds at the normal speed (settings: slow x1.6 / normal x1 / fast x0.6)
const speed=()=>{const v=+ADB.store.get('animSpeed',1);return v>0?v:1;};
const flying=new Set();   // every stone currently in the air (a capture sends several at once: all of them must be removed)
function wipeFly(){flying.forEach(e=>e.remove());flying.clear();document.querySelectorAll('body > .gem.fly,body > [data-fly]').forEach(e=>e.remove());}
A.active=()=>!!A.cur;
A.view=()=>A.cur?A.cur.view:null;     // the board to draw instead of the real one (null = draw the real, final board)
A.fx=()=>A.cur?A.cur.fx:null;         // highlight / explosion to draw on top
A.remaining=()=>A.cur?Math.max(0,A.cur.endAt-Date.now()):0;
function clear(){const c=A.cur;if(c)c.timers.forEach(clearTimeout);wipeFly();}
A.stop=function(){clear();A.cur=null;wipeFly();};                       // leave quietly (screen closed)
A.skip=function(){const c=A.cur;if(!c)return;clear();A.cur=null;c.o.render();if(c.o.done)c.o.done();};   // jump to the end
function cellEl(cell){return document.querySelector(`.rune [data-c="${cell}"]`);}
function fly(st,from,to,FLY){
  const ea=cellEl(from),eb=cellEl(to);if(!ea||!eb)return;const a=ea.getBoundingClientRect(),b=eb.getBoundingClientRect();
  const ax=a.left+a.width/2,ay=a.top+a.height/2,bx=b.left+b.width/2,by=b.top+b.height/2;
  const W=Math.max(24,Math.min(46,a.width*0.38));
  const g=ADB.gem(st,'fly');g.style.cssText=`position:fixed;left:${ax}px;top:${ay}px;width:${W}px;margin:${-W/2}px 0 0 ${-W/2}px;z-index:70;pointer-events:none`;
  g.setAttribute('data-fly','1');document.body.append(g);flying.add(g);const dx=bx-ax,dy=by-ay;
  try{g.animate([{transform:'translate(0,0) scale(1)'},{transform:`translate(${dx/2}px,${dy/2-34}px) scale(1.45)`,offset:.5},{transform:`translate(${dx}px,${dy}px) scale(1)`}],{duration:FLY,easing:'ease-in-out',fill:'forwards'});}
  catch(e){g.style.left=bx+'px';g.style.top=by+'px';}
  setTimeout(()=>{g.remove();flying.delete(g);},FLY+30);
}
// o: {ev, final, N, render(), done()}  -> true when an animation started (false: nothing to animate, draw normally)
A.play=function(o){
  if(A.cur)A.skip();
  const ev=o.ev||[],so=ev.find(e=>e.e==='sow');
  if(!so||!so.fr||so.fr.length<2)return false;
  const K=speed(),LEAD=BASE.LEAD*K,FLY=BASE.FLY*K,STEP=BASE.STEP*K,POST=BASE.POST*K,FXMS=BASE.FXMS*K;
  const fin=o.final,N=o.N,fr=so.fr,drops=ev.filter(e=>e.e==='drop'),S=ADB.snd;
  const b0=fin.bonus?fin.bonus.slice():[0,0];ev.filter(e=>e.e==='bonus').forEach(e=>{b0[e.seat]-=e.pts;});   // the bonus shows up only after the sowing
  const mk=f=>Object.assign({},fin,{p:f.p,goal:f.g,mana:f.m,bonus:b0,over:false,winner:null});
  const c={o,timers:[],view:mk(fr[0]),fx:null,endAt:0};A.cur=c;
  const at=(ms,fn)=>{c.timers.push(setTimeout(()=>{if(A.cur===c)fn();},ms));};
  const opp=cell=>2*N-cell;const who=sd=>(o.who?o.who(sd):'');
  const n=Math.min(fr.length-1,drops.length);
  let prev=so.c;
  for(let k=1;k<=n;k++){
    const d=drops[k-1],t0=LEAD+(k-1)*STEP,from=prev,to=d.c;prev=to;
    at(t0,()=>fly(d.st,from,to,FLY));
    at(t0+FLY,()=>{c.view=mk(fr[k]);c.fx={pulse:[to]};o.render();(to===N||to===2*N+1)?S.play('goal'):S.play('drop',k-1);});
  }
  let T=LEAD+(n-1)*STEP+FLY+POST;
  const sp=ev.find(e=>e.e==='capture'||e.e==='heavy'||e.e==='bomb');
  if(sp&&sp.e==='capture'){
    // flash the two pockets, then the captured stones fly into the goal one by one (they leave the pockets as they fly)
    at(T,()=>{c.fx={flash:[sp.c,opp(sp.c)],kind:'cap'};S.play('capture');o.render();});T+=Math.round(FXMS*0.55);
    const lf=fr[n],take=cell=>lf.p[cell<N?0:1][cell<N?cell:cell-N-1]||'';
    const stones=[...take(sp.c)].map(ch=>({ch,from:sp.c})).concat([...take(opp(sp.c))].map(ch=>({ch,from:opp(sp.c)})));
    const gcell=so.seat===0?N:2*N+1,gs=so.seat;
    at(T-1,()=>{c.view=Object.assign({},c.view,{p:[c.view.p[0].slice(),c.view.p[1].slice()],goal:c.view.goal.slice()});});
    stones.forEach((st,i)=>{const t0=T+i*110;
      at(t0,()=>{const sd=st.from<N?0:1,ix=st.from<N?st.from:st.from-N-1;c.view.p[sd][ix]=c.view.p[sd][ix].slice(1);c.fx=null;o.render();fly(st.ch,st.from,gcell,FLY);});
      at(t0+FLY,()=>{c.view.goal[gs]+=st.ch;c.fx={pulse:[gcell]};S.play('goal');o.render();});});
    T+=stones.length*110+FLY;
  }else if(sp){
    at(T,()=>{
      if(sp.e==='heavy'){c.fx={flash:[sp.c,sp.to],kind:'heavy'};S.play('heavy');}
      else{c.fx={boom:sp.c};S.play('boom');}
      o.render();});
    T+=FXMS;
  }
  const swp=ev.find(e=>e.e==='sweep');
  at(T,()=>{c.view=null;c.fx=null;o.render();});          // the real (resolved) board
  if(swp){at(T+120,()=>{c.fx={pulse:[N,2*N+1]};S.play('goal');ADB.toast(`残りの石を、持ち主のゴールへ回収:${who(0)} +${swp.pts[0]}点 / ${who(1)} +${swp.pts[1]}点`);o.render();});T+=700;}
  const sion=ev.find(e=>e.e==='sion');if(sion){at(T+40,()=>S.play('swap'));T+=200;}
  const bon=ev.find(e=>e.e==='bonus');
  if(bon){at(T+120,()=>{c.fx={flash:[bon.c,opp(bon.c)],kind:'bonus'};S.play('mana',0,0);ADB.toast(bon.kind==='cap'?`${who(bon.seat)}の捕獲ボーナス! 空の穴に止まって +${bon.pts}点(石はそのまま残ります)`:`${who(bon.seat)}にミラーボーナス! 上下の穴がそろって +${bon.pts}点(石はそのまま残ります)`);o.render();});T+=FXMS;}
  if(ev.find(e=>e.e==='extra')&&!ev.find(e=>e.e==='end')){at(T+60,()=>{S.play('extra');ADB.toast(`${who(so.seat)}はゴールに入ったので、もう一度!`);});T+=250;}
  T+=120;c.endAt=Date.now()+T;
  at(T,()=>{A.cur=null;o.render();if(o.done)o.done();});
  o.render();   // pick-up frame
  return true;
};
// a click anywhere on the play screen skips the animation
document.addEventListener('click',e=>{if(A.cur&&e.target.closest&&e.target.closest('.play'))A.skip();},true);
})(window);
