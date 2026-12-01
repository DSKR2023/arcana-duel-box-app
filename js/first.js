// ===== who moves first: rock-paper-scissors with three cards (the winner chooses 先攻 / 後攻), or choose yourself =====
// CPU match : pick the method (じゃんけん / 自分で選ぶ). Local (one device): choose directly. Online: always じゃんけん (host-authoritative).
//   host -> guest {t:'jk',st:'start'|'res'|'again'|'ask'|'done', ...}   guest -> host {t:'jk',st:'pick'|'choose', ...}
// `first` handed to the callback is the SEAT that moves first (0 = host / player 1).
(function(G){
const ADB=G.ADB,h=ADB.h,store=ADB.store;const F=ADB.first={};
const CARDS=[{k:0,face:'✊',name:'グー'},{k:1,face:'✌️',name:'チョキ'},{k:2,face:'✋',name:'パー'}];
const beats=(a,b)=>(a-b+3)%3===2;                 // 0 beats 1, 1 beats 2, 2 beats 0
const verdict=(a,b)=>a===b?-1:beats(a,b)?0:1;     // 0: first argument wins, 1: second wins, -1: tie
let cur=null,modals=[];
function show(box,opts){const m=h('div',{class:'modal firstmodal'},h('div',{class:'box card col',style:{maxWidth:'460px'}},box));document.body.append(m);modals.push(m);return m;}
function clear(){modals.forEach(m=>m.remove());modals=[];}
F.cancel=function(){clear();cur=null;};
F.active=()=>!!cur;
const cardBtn=(c,on,dis)=>h('button',{class:'btn jkcard',disabled:!!dis,'aria-label':c.name,onclick:()=>on(c.k)},h('div',{class:'jkface'},c.face),h('div',null,c.name));
const vo=(k)=>{try{ADB.voice&&ADB.voice.event('first',{k});}catch(e){}};   // voice lines (tools/voice_new_games.json)
function pickModal(title,sub,on){clear();let m;if(title==='じゃんけん')vo('start');const row=h('div',{class:'jkrow'},CARDS.map(c=>cardBtn(c,k=>{[...row.children].forEach(b=>b.disabled=true);row.dataset.picked=String(k);msg.textContent='相手を待っています…';vo('call');on(k);})));
  const msg=h('div',{class:'mut center'},sub||'');m=show([h('h3',{class:'center'},title),h('div',{class:'mut center'},'札を1枚選んでください(グー > チョキ > パー > グー)'),row,msg]);return m;}
const CHANT=[['じゃん…',0],['けん…',430],['ぽいっ！',860]],CHANT_MS=1200;   // the cards open only after "じゃん・けん・ぽいっ"
function revealModal(aLabel,a,bLabel,b,w,after){clear();
  const face=h('div',{class:'jkface big'},'✊'),face2=h('div',{class:'jkface big'},'✊'),nm=h('div',null,'　'),nm2=h('div',null,'　');
  const side=(lab,f,n)=>h('div',{class:'jkside'},h('div',{class:'mut'},lab),f,n);
  const txt=w===-1?'あいこ!もう一度':w===0?`${aLabel}の勝ち!`:`${bLabel}の勝ち!`;
  const msg=h('div',{class:'center gold big jkchant',style:{fontSize:'26px',minHeight:'1.6em'}},'');
  const mine=show([h('h3',{class:'center'},'じゃんけん'),h('div',{class:'jkrow reveal shaking'},side(aLabel,face,nm),h('div',{class:'jkvs'},'VS'),side(bLabel,face2,nm2)),msg]);
  const row=mine.querySelector('.jkrow'),live=()=>modals.includes(mine);
  CHANT.forEach(([word,at])=>setTimeout(()=>{if(!live())return;msg.textContent=word;msg.classList.remove('beat');void msg.offsetWidth;msg.classList.add('beat');ADB.snd.play('tick');},at));
  setTimeout(()=>{if(!live())return;row.classList.remove('shaking');
    face.textContent=CARDS[a].face;face2.textContent=CARDS[b].face;nm.textContent=CARDS[a].name;nm2.textContent=CARDS[b].name;msg.textContent=txt;msg.style.fontSize='20px';
    ADB.snd.play(w===-1?'click':'extra');
    // close THIS result screen only (a newer modal, e.g. the next round's card choice, must stay)
    setTimeout(()=>{if(live()){clear();after&&after();}},1900);},CHANT_MS);}
function chooseModal(title,on){clear();if(title==='あなたの勝ち!')vo('win');show([h('h3',{class:'center'},title),h('div',{class:'mut center'},'先に動く「先攻」と、あとから動く「後攻」のどちらにしますか?'),
  h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:()=>{clear();on(true);}},'先攻(先に動く)'),h('button',{class:'btn',onclick:()=>{clear();on(false);}},'後攻(あとに動く)'))]);}
// ---------- CPU / local ----------
function runMethod(m,o,cb){clear();if(m==='janken')cpuJanken(o,cb);else chooseModal('先攻・後攻を選ぶ',f=>cb(f?0:1));}
function methodModal(o,cb){clear();
  const keep=h('input',{type:'checkbox',id:'fkeep'});
  show([h('h3',{class:'center'},'先攻・後攻の決め方'),h('div',{class:'mut center'},'どちらで決めますか?'),
    h('button',{class:'btn pri',onclick:()=>{if(keep.checked)store.set('firstMode','janken');runMethod('janken',o,cb);}},'✊✌️✋ じゃんけんで決める'),
    h('button',{class:'btn',onclick:()=>{if(keep.checked)store.set('firstMode','self');runMethod('self',o,cb);}},'自分で選ぶ(先攻・後攻をそのまま決める)'),
    h('label',{class:'stunbox',for:'fkeep'},keep,h('span',null,'今後も、この方法で決める(聞かない)。設定画面でいつでも変えられます'))]);}
function cpuJanken(o,cb){
  pickModal('じゃんけん',`あなた vs ${o.cpuName||'CPU'}`,k=>{const c=Math.floor(Math.random()*3);const w=verdict(k,c);
    setTimeout(()=>revealModal('あなた',k,o.cpuName||'CPU',c,w,()=>{
      if(w===-1)return cpuJanken(o,cb);
      try{ADB.meta&&ADB.meta.jankenFirst(w===0);}catch(e){}
      if(w===0)chooseModal('あなたの勝ち!',f=>cb(f?0:1));
      else{const f=Math.random()<.5;ADB.toast(`${o.cpuName||'CPU'}が${f?'先攻':'後攻'}を選びました`);cb(f?1:0);}}),350);});}
// rock-paper-scissors against the CPU for another purpose (story mode: the winner chooses the game). cb(0) = you won, cb(1) = the CPU won
F.duel=function(o,cb){clear();
  pickModal('じゃんけん(勝つとゲームを選べる)',`あなた vs ${o.cpuName||'CPU'}`,k=>{const c=Math.floor(Math.random()*3);const w=verdict(k,c);
    setTimeout(()=>revealModal('あなた',k,o.cpuName||'CPU',c,w,()=>{if(w===-1)return F.duel(o,cb);cb(w);}),350);});};
// ---------- online ----------
function hostJanken(o,cb){cur={o,cb,role:'host',mine:null,theirs:null};clear();
  o.send({t:'jk',st:'start'});openHostPick();}
function openHostPick(){const o=cur.o;cur.mine=cur.theirs=null;
  pickModal('じゃんけん',`あなた vs ${o.names[1]}`,k=>{cur.mine=k;maybeResolve();});}
function maybeResolve(){if(!cur||cur.role!=='host'||cur.mine==null||cur.theirs==null)return;
  const o=cur.o,a=cur.mine,b=cur.theirs,w=verdict(a,b);
  o.send({t:'jk',st:'res',a,b,w});
  revealModal('あなた',a,o.names[1],b,w,()=>{
    if(!cur)return;
    if(w===-1){o.send({t:'jk',st:'again'});openHostPick();return;}
    try{ADB.meta&&ADB.meta.jankenFirst(w===0);}catch(e){}
    if(w===0)chooseModal('あなたの勝ち!',f=>finishHost(f?0:1,0));
    else{o.send({t:'jk',st:'ask'});show([h('h3',{class:'center'},`${o.names[1]}の勝ち!`),h('div',{class:'mut center'},`${o.names[1]}が、先攻・後攻を選んでいます…`)]);}});}
function finishHost(first,winner){const o=cur&&cur.o,cb=cur&&cur.cb;if(!o)return;o.send({t:'jk',st:'done',first,by:winner});clear();cur=null;cb(first);}
F.decide=function(o,cb){F.cancel();
  if(store.get('firstMode','ask')==='random'){cb(Math.random()<.5?0:1);return;}   // (not in the settings screen: used by the automatic tests)
  if(o.mode==='local'){chooseModal('先攻・後攻を選ぶ(P1が先攻か後攻か)',f=>cb(f?0:1));return;}
  if(o.online){hostJanken(o,cb);return;}
  const mode=store.get('firstMode','ask');            // 'ask' (every time) | 'janken' | 'self'  (also set in the settings screen)
  if(mode==='janken'||mode==='self'){runMethod(mode,o,cb);return;}
  methodModal(o,cb);};
// messages from the other side (both roles)
F.onMsg=function(m,o){
  if(m.st==='start'&&o.role==='guest'){F.cancel();cur={o,role:'guest'};pickModal('じゃんけん',`あなた vs ${o.names[0]}`,k=>o.send({t:'jk',st:'pick',c:k}));return;}
  if(m.st==='pick'&&cur&&cur.role==='host'){cur.theirs=m.c|0;if(cur.theirs<0||cur.theirs>2)cur.theirs=0;maybeResolve();return;}
  if(!cur||cur.role!=='guest')return;
  if(m.st==='res'){revealModal('あなた',m.b,o.names[0],m.a,verdict(m.b,m.a),null);return;}      // shown from the guest's own point of view
  if(m.st==='again'){pickModal('じゃんけん(もう一度)',`あなた vs ${o.names[0]}`,k=>o.send({t:'jk',st:'pick',c:k}));return;}
  if(m.st==='ask'){chooseModal('あなたの勝ち!',f=>o.send({t:'jk',st:'choose',first:f?1:0}));return;}
  if(m.st==='done'){clear();const mine=m.first===1;ADB.toast(`あなたは${mine?'先攻':'後攻'}です`);cur=null;return;}
};
F.hostChoose=function(m){if(cur&&cur.role==='host'&&m.st==='choose'){finishHost(m.first===1?1:0,1);return true;}return false;};
})(window);
