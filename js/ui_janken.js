// ===== タクティカル・ジャンケン (janken) : UI (turn-based board, mouse / tap only) =====
// ui.render(ctx) -> {el, ctl}. All icons are inline SVG / CSS. UI-only selection state lives at module level and is reset when s.rev changes.
(function(G){
const ADB=G.ADB,h=ADB.h,K=ADB.ui.kit;
const NM=['グー','チョキ','パー'],COL=['#ff5a5f','#37c985','#4aa8ff'],SHORT=['G','C','P'];
const ROUNDS=9;
// ---------------------------------------------------------------- icons
const ICON=[
  // rock: a fist (four knuckles + thumb)
  '<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="currentColor" stroke="#0007" stroke-width="2" stroke-linejoin="round"><rect x="13" y="24" width="40" height="30" rx="12"/><circle cx="20" cy="24" r="7.5"/><circle cx="30" cy="21" r="8"/><circle cx="40" cy="21" r="8"/><circle cx="49" cy="25" r="7"/></g><path d="M25 28v10M35 27v11M44 29v9" stroke="#0006" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M14 38c-4 0-7 3-6 8 1 5 6 8 14 8h4" fill="currentColor" stroke="#0007" stroke-width="2" stroke-linejoin="round"/></svg>',
  // scissors: two blades + two rings
  '<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="currentColor" stroke-linecap="round" fill="none"><path d="M23 6l17 30" stroke-width="8"/><path d="M41 6L24 36" stroke-width="8"/></g><g stroke="#0007" stroke-linecap="round" fill="none" opacity=".55"><path d="M23 6l17 30" stroke-width="2"/><path d="M41 6L24 36" stroke-width="2"/></g><g fill="none" stroke="currentColor" stroke-width="5"><circle cx="21" cy="48" r="8"/><circle cx="43" cy="48" r="8"/></g><circle cx="32" cy="29" r="3.2" fill="#0b1220"/></svg>',
  // paper: an open hand
  '<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="currentColor" stroke="#0007" stroke-width="2" stroke-linejoin="round"><rect x="14" y="30" width="36" height="26" rx="11"/><rect x="15" y="12" width="7.5" height="28" rx="3.7"/><rect x="24" y="6" width="7.5" height="34" rx="3.7"/><rect x="33" y="6" width="7.5" height="34" rx="3.7"/><rect x="42" y="12" width="7.5" height="28" rx="3.7"/><rect x="6" y="30" width="7.5" height="22" rx="3.7" transform="rotate(-32 10 46)"/></g></svg>'];
const EFF=['攻撃+1','封印','盾-1'];
const iconEl=t=>h('span',{class:'jk-ico',style:{'--c':COL[t]},html:ICON[t]});
// a card. size: 'sm'|'md'|'lg'
function card(t,size,extra){return h('div',{class:'jk-card t'+t+' '+(size||'md')+(extra?' '+extra:''),'data-t':t,style:{'--c':COL[t]}},
  h('span',{class:'jk-mk'},SHORT[t]),iconEl(t),h('span',{class:'jk-nm'},NM[t]));}
const back=(cls)=>h('div',{class:'jk-card back sm'+(cls?' '+cls:'')},h('span',{class:'jk-bk'}));
const sum=a=>a?a[0]+a[1]+a[2]:0;
const fcount=(f,t)=>f.filter(c=>c[0]===t).length;

// ---------------------------------------------------------------- module state
const P={rev:-1,sel:null,panel:null,arg:null,anim:-2,open:'',hold:-1};
const reduced=()=>K.reduced&&K.reduced();

function effects(s,seat){const f=s.field[seat];const out=[];
  const r=fcount(f,0),p=fcount(f,2);
  if(r)out.push('グー勝利+'+r);
  if(!s.over&&M().sealed(s,1-seat))out.push('相手のパーを封印中');
  if(p)out.push(s.rules.barrier==='keep'?'被ダメ-'+p:'盾あと'+p+'回(-1)');
  return out;}
function hpBar(s,seat,mine){const v=s.hp[seat];
  return h('div',{class:'jk-hp'+(v<=4?' low':'')+(mine?' mine':'')},h('div',{class:'jk-hpbar'},h('i',{style:{width:Math.max(0,v)*10+'%'}}),h('b',{class:'jk-hpn'},'HP '+v+' / 10')));}
function fieldRow(s,seat,cls){
  const f=s.field[seat];const row=h('div',{class:'jk-field '+(cls||'')});
  for(let i=0;i<3;i++){const c=f[i];
    if(c){const spent=c[0]===1&&c[1]!==s.round-1&&!(s.pend&&c[1]===s.round);      // a Scissors seals only in the round after it was won
      row.append(h('div',{class:'jk-slot full'+(spent?' spent':''),'data-i':i},card(c[0],'sm'),h('span',{class:'jk-eff'},spent?'効果済み':EFF[c[0]])));}
    else row.append(h('div',{class:'jk-slot empty','data-i':i},h('span',{class:'jk-eff'},'空き')));}
  return row;}
function discLine(arr,label){return h('div',{class:'jk-disc'},label,[0,1,2].map(t=>h('span',{class:'jk-dc t'+t,title:NM[t]},SHORT[t]+'×'+(arr?arr[t]:0))));}

// ---------------------------------------------------------------- the arena (both locked cards / the reveal)
function arena(ctx,s,me,opp,decide){
  const showRev=!!(s.last&&(P.sel==null||ctx.act<0)&&(s.pend||((s.fresh||s.over)&&s.picks[0]==null&&s.picks[1]==null)));   // a freshly resolved round is shown until somebody locks again
  const el=h('div',{class:'jk-arena'});
  const L=h('div',{class:'jk-pick jk-pick-opp'}),R=h('div',{class:'jk-pick jk-pick-me'});
  const vs=h('div',{class:'jk-vs'},'VS');
  if(showRev){
    const l=s.last;if(P.anim!==s.rev&&!ctx.replay&&!reduced()){P.anim=s.rev;P.animAt=Date.now();P.revealUntil=P.animAt+2300;}
    const since=Date.now()-(P.animAt||0),first=P.anim===s.rev&&!ctx.replay&&!!P.animAt&&since<2600;   // "じゃん・けん・ぽいっ", then the cards open
    const cm=l.p[me],co=l.p[opp];
    const win=l.w===me?'win':l.w===opp?'lose':'draw';
    L.append(card(co,'md',(first?'flip ':'')+(win==='lose'?'won':win==='win'?'lost':'')));R.append(card(cm,'md',(first?'flip ':'')+(win==='win'?'won':win==='lose'?'lost':'')));
    if(first){el.style.setProperty('--t0',`-${since}ms`);for(const side of[L,R])side.append(h('div',{class:'jk-card back md jk-hide','aria-hidden':'true'},h('span',{class:'jk-bk'})));
      el.append(h('div',{class:'jk-chant','aria-hidden':'true'},h('span',{class:'c1'},'じゃん…'),h('span',{class:'c2'},'けん…'),h('span',{class:'c3'},'ぽいっ！')));}
    const bdTxt=l.bd&&l.dmg>0?`(内訳: 基本${l.bd[0]}${l.bd[1]?` +グー${l.bd[1]}枚`:''}${l.bd[2]?` -盾${l.bd[2]}`:''}${l.sion?' / あいこ勝ち':''})`:'';
    const txt=l.w<0?'あいこ':(l.w===me?`勝ち! 相手に ${l.dmg} ダメージ`:`負け… ${l.dmg} ダメージ`)+(l.sion?'(あいこ勝ち)':'')+(l.guard?'(看破でガード)':'');
    const stay=[l.w>=0&&l.stay==='kept'?`${NM[l.p[l.w]]}が${l.w===me?'自分':'相手'}の場に残った`:l.stay==='full'?'場がいっぱい…':'',l.broke!=null?`${l.broke===me?'自分':'相手'}の盾が壊れた`:''].filter(Boolean).join(' / ');
    el.classList.add('revealed',win);if(first)el.classList.add('anim');
    el.append(h('div',{class:'jk-rround'},`第${l.r>ROUNDS?'S':l.r}回戦 の結果`),L,vs,R,h('div',{class:'jk-res '+win},txt),bdTxt?h('div',{class:'jk-bd'},bdTxt):null,stay?h('div',{class:'jk-stay'},stay):null);
    el.title='タップで演出をスキップ';el.onclick=()=>{el.classList.remove('anim');const g=el.closest('.g-janken');if(g)g.classList.remove('chanting');P.animAt=0;P.revealUntil=0;};
  }else{
    const op=s.picks[opp],mp=s.picks[me];
    L.append(op!=null?h('div',{class:'jk-card back md locked'},h('span',{class:'jk-bk'}),h('span',{class:'jk-lk'},'決定済み')):h('div',{class:'jk-card ghost md'},h('span',{class:'jk-lk'},'選択中…')));
    if(mp!=null&&mp!==true)R.append(card(mp,'md','locked'),h('span',{class:'jk-lk2'},'決定済み'));
    else if(P.sel!=null&&ctx.act>=0)R.append(card(P.sel,'md','preview'),h('span',{class:'jk-lk2'},'「決定」で確定'));
    else R.append(h('div',{class:'jk-card ghost md'},h('span',{class:'jk-lk'},'未選択')));
    el.append(L,vs,R);
  }
  const flags=h('div',{class:'jk-flags'});
  for(const sd of[opp,me]){const who=sd===me?'あなた':'相手',cls='jk-flag '+(sd===me?'me':'op');
    if(s.sion[sd]&&!s.over)flags.append(h('span',{class:cls},who+':あいこなら勝ち ⚡'));
    if(s.guard&&s.guard[sd]&&!s.over)flags.append(h('span',{class:cls},who+':このラウンドは被ダメ0 🛡'));}
  if(flags.childNodes.length)el.append(flags);
  if(decide)el.append(decide);
  return el;}

// ---------------------------------------------------------------- skill panel
function skillPanel(ctx,s,me,opp){
  const k=s.chars[me],sk=ADB.skillOf(k,'janken');const box=h('div',{class:'jk-panel kit-keep'},h('b',null,'【'+sk[0]+'】'),h('div',{class:'mut'},sk[1]));
  const go=a=>{P.panel=null;ctx.submit(a);};
  const row=h('div',{class:'row jk-prow'});
  if(k==='chrono'){box.append(h('div',null,'捨て札から手札に戻すカードを選んでください'));[0,1,2].forEach(t=>{const n=s.disc[me][t];row.append(h('button',{class:'btn jk-pbtn'+(P.arg===t?' on':''),disabled:!(n>0),onclick:()=>{P.arg=t;ctx.refresh();}},iconEl(t),NM[t]+' ×'+n));});}
  if(k==='gear'){box.append(h('div',null,'破壊する相手の場のカードを選んでください'));s.field[opp].forEach((c,i)=>row.append(h('button',{class:'btn jk-pbtn'+(P.arg===i?' on':''),onclick:()=>{P.arg=i;ctx.refresh();}},iconEl(c[0]),NM[c[0]]+'('+EFF[c[0]]+')')));}
  if(k==='sion')box.append(h('div',null,'このラウンドは、あいこでも自分の勝ちになります。発動すると相手にも見えます。'));
  if(k==='nox')box.append(h('div',null,'相手の残り手札の内訳がこの先ずっと表示され、このラウンドは負けてもダメージを受けません。発動すると相手にも見えます。'));
  const need=k==='chrono'||k==='gear';const ok=!need||P.arg!=null;
  const fire=()=>{if(k==='chrono')go({t:'skill',k,c:P.arg});else if(k==='gear')go({t:'skill',k,i:P.arg});else go({t:'skill',k});};
  box.append(row,h('div',{class:'row jk-prow'},h('button',{class:'btn pri',disabled:!ok,onclick:fire},'発動する'),h('button',{class:'btn',onclick:()=>{P.panel=null;P.arg=null;ctx.refresh();}},'やめる')));
  return box;}
function keepPanel(ctx,s,me){const t=s.pend.t,box=h('div',{class:'jk-panel kit-keep'},h('b',null,'場がいっぱいです'),h('div',{class:'mut'},`勝った${NM[t]}を残すには、場のカードを1枚捨てます。どれを捨てますか?`));
  const row=h('div',{class:'row jk-prow'});
  s.field[me].forEach((c,i)=>row.append(h('button',{class:'btn jk-pbtn',onclick:()=>ctx.submit({t:'keep',i})},iconEl(c[0]),`場の${NM[c[0]]}を捨てる`)));
  row.append(h('button',{class:'btn jk-pbtn',onclick:()=>ctx.submit({t:'keep',i:-1})},iconEl(t),`新しい${NM[t]}を捨てる`));
  box.append(row);return box;}

// ---------------------------------------------------------------- render
function render(ctx){
  const s=ctx.s,replay=!!ctx.replay;
  const me=replay?0:(ctx.mode==='local'?s.turn:ctx.vs),opp=1-me;
  if(!replay&&P.rev!==s.rev){if(s.rev<P.rev||s.rev===0){P.open='';P.anim=-2;}      // a new match: forget which hot-seat turn was already opened
    P.rev=s.rev;P.sel=null;P.panel=null;P.arg=null;}
  const can=ctx.act>=0&&!s.over&&!replay;
  const lockedMe=s.picks[me]!=null&&s.picks[me]!==true;
  const rd=s.round>ROUNDS?'SUDDEN DEATH':`ROUND ${Math.min(s.round,ROUNDS)} / ${ROUNDS}`;
  let msg;
  if(s.over)msg=s.winner<0?'引き分け':(replay?`P${s.winner+1}の勝ち`:s.winner===me?'あなたの勝ち!':'あなたの負け…');
  else if(s.pend)msg=s.pend.seat===me?'捨てるカードを選んでください':'相手が場のカードを選んでいます…';
  else if(lockedMe)msg='相手の決定を待っています…';
  else if(s.picks[opp]!=null&&can)msg='相手は決定済み。あなたの番です';
  else if(can)msg='カードを選んで「決定」(スキルは決定の前に)';
  else msg='相手が考えています…';
  const top=h('div',{class:'jk-top'},h('span',{class:'jk-round'},rd),h('span',{class:'jk-msg'},msg));
  // opponent zone
  const oppHandKnown=s.hand&&s.hand[opp];
  const oppCount=Math.max(0,(s.hn?s.hn[opp]:sum(s.hand[opp]))-(s.picks[opp]!=null&&!s.over&&!s.pend&&!(s.last&&s.fresh)?1:0));
  const backs=h('div',{class:'jk-backs'},Array.from({length:oppCount},()=>back()));
  const oppz=h('div',{class:'jk-zone jk-oppz'},
    h('div',{class:'jk-zh'},h('span',{class:'jk-who'},replay?'P'+(opp+1):'相手'),hpBar(s,opp,false),h('span',{class:'jk-n'},'手札 '+oppCount+'枚')),
    h('div',{class:'jk-hrow'},backs,oppHandKnown?h('div',{class:'jk-known'},'内訳 ',[0,1,2].map(t=>h('span',{class:'jk-dc t'+t},SHORT[t]+'×'+oppHandKnown[t]))):null),
    h('div',{class:'jk-fl'},fieldRow(s,opp,'opp'),h('div',{class:'jk-side'},h('span',{class:'jk-lbl'},'相手の場'),effects(s,opp).map(e=>h('span',{class:'jk-pill'},e)),discLine(s.disc[opp],'捨て札(公開) '))));
  const gate=ctx.mode==='local'&&can&&P.open!==s.rev+':'+s.turn;       // hot-seat: hide the hand until the player takes the device
  // my zone (behind the gate only the PUBLIC discard record is shown: the true pile would give away a Chrono recovery)
  const myz=h('div',{class:'jk-zone jk-myz'},
    h('div',{class:'jk-fl'},fieldRow(s,me,'me'),h('div',{class:'jk-side'},h('span',{class:'jk-lbl'},'自分の場'),effects(s,me).map(e=>h('span',{class:'jk-pill'},e)),M().sealed(s,me)&&!s.over?h('span',{class:'jk-pill warn'},'パー封印中(手札がパーだけなら出せる)'):null,discLine(gate?s.ever[me]:s.disc[me],'捨て札 '))),
    h('div',{class:'jk-zh'},h('span',{class:'jk-who'},replay?'P'+(me+1):'あなた'),hpBar(s,me,true),h('span',{class:'jk-n'},'手札 '+sum(s.hand[me])+'枚')));
  // hand piles
  const ctl=h('div',{class:'jk-ctl'});
  const piles=h('div',{class:'jk-hand'+(can&&!gate?'':' off')});
  const legal=M().legal(s,me);const sealed=M().sealed(s,me);
  for(let t=0;t<3;t++){const n=s.hand[me][t],ok=can&&!lockedMe&&!s.pend&&legal.includes(t);const sl=sealed&&t===2&&n>0&&!legal.includes(2);
    const b=h('button',{type:'button',class:'jk-pile t'+t+(P.sel===t?' sel':'')+(n<=0?' none':'')+(sl?' sealed':''),'data-pile':t,disabled:!ok,'aria-pressed':P.sel===t?'true':'false',
      onclick:()=>{P.sel=P.sel===t?null:t;ctx.refresh();}},
      h('span',{class:'jk-stack'},...Array.from({length:Math.max(0,Math.min(n,3))},(_,i)=>h('span',{class:'jk-sc','style':{'--i':i}})),card(t,'lg')),
      h('span',{class:'jk-cnt'},'×'+n),sl?h('span',{class:'jk-seal'},'🔒 封印'):null);
    piles.append(b);}
  const decide=h('button',{type:'button',class:'btn pri jk-decide',disabled:!(can&&!gate&&!lockedMe&&!s.pend&&P.sel!=null&&legal.includes(P.sel)),onclick:()=>{const c=P.sel;if(c==null)return;P.sel=null;ctx.submit({t:'pick',c});}},
    P.sel!=null?`${NM[P.sel]}で決定`:'決定');
  // log strip (public information: what was played in the previous rounds)
  const log=h('div',{class:'jk-log'},s.log.length?null:h('span',{class:'mut'},'まだ勝負はありません'),
    s.log.map(l=>h('span',{class:'jk-lg '+(l.w<0?'d':l.w===me?'w':'l'),title:`第${l.r>ROUNDS?'S':l.r}回戦`},h('i',null,l.r>ROUNDS?'S':l.r),iconEl(l.p[me]),h('em',null,l.w<0?'=':l.w===me?'>':'<'),iconEl(l.p[opp]))));
  const logWrap=h('div',{class:'jk-logw'},h('span',{class:'jk-lbl'},'履歴(左:自分 右:相手)'),log);
  let handArea;
  if(replay)handArea=h('div',{class:'mut center'},'(振り返り表示)');
  else if(s.pend&&can)handArea=keepPanel(ctx,s,me);
  else if(gate)handArea=h('div',{class:'jk-gate kit-keep'},h('div',null,`P${s.turn+1} の番です`),h('div',{class:'mut'},'相手は画面を見ないでください(手札が表示されます)'),
    h('button',{class:'btn pri',onclick:()=>{P.open=s.rev+':'+s.turn;ctx.refresh();}},'手札を開く'));
  else if(P.panel&&can&&!lockedMe)handArea=skillPanel(ctx,s,me,opp);
  else handArea=h('div',null,piles);
  // skill dock (central bottom, directly under the own hand)
  if(!replay){
    const k=s.chars[me];let st='ready';
    if(!s.rules.skills||s.sk[me]!=null)st=s.sk[me]!=null?'used':'disabled';else if(!(can&&!gate&&!lockedMe&&!s.pend&&M().canSkill(s,me)))st='disabled';
    const dock=K.skillDock({char:k,game:'janken',state:st,key:'',onClick:()=>{P.panel='skill';P.arg=null;P.sel=null;ctx.refresh();}});
    ctl.append(dock.el,h('div',{class:'g-janken jk-tail'},logWrap));        // the dock sits right under the hand, the history below it
    if(s.rules.skills&&s.sk[me]==null&&k==='chrono'&&!gate&&sum(s.disc[me])===0)dock.el.querySelector('.kit-skill-desc').textContent+=' (まだ捨て札がありません)';
  }
  const el=h('div',{class:'g-janken'+(s.over?' over':'')},top,oppz,arena(ctx,s,me,opp,replay||s.over||s.pend?null:decide),myz,handArea,replay?logWrap:null);
  el.addEventListener('contextmenu',e=>{if(P.sel==null&&!P.panel)return;e.preventDefault();P.sel=null;P.panel=null;P.arg=null;ctx.refresh();});   // right-click / long-press cancels
  const ar=el.querySelector('.jk-arena.anim');       // while "じゃん・けん・ぽいっ" runs, HP / fields / discards must not give the result away
  if(ar){el.classList.add('chanting');el.style.setProperty('--t0',ar.style.getPropertyValue('--t0'));}
  return{el,ctl};}
const M=()=>ADB.mods.janken;

// ---------------------------------------------------------------- CPU ghost cursor
function think(info,a,done){
  const wait=(P.revealUntil||0)-Date.now();      // let the last round's "じゃん・けん・ぽいっ" and result finish first
  if(wait>0){setTimeout(()=>{if(window.__adb&&window.__adb.paused)return;P.revealUntil=0;think(info,a,done);},wait);return;}
  const root=document.querySelector('.g-janken');if(!root){done();return;}
  const backs=[...root.querySelectorAll('.jk-oppz .jk-backs .jk-card')];
  let target=root.querySelector('.jk-pick-opp .jk-card')||root.querySelector('.jk-pick-opp')||root.querySelector('.jk-oppz');
  const o={level:info.level,tier:info.tier,color:'#ff7f9a',onDone:done};
  if(a.t==='skill'){target=root.querySelector('.jk-oppz .jk-hp')||target;o.minMs=700;o.maxMs=1100;}
  else if(a.t==='keep'){target=root.querySelector('.jk-oppz .jk-slot[data-i="'+Math.max(0,a.i)+'"]')||target;o.minMs=600;o.maxMs=1000;}
  o.cells=backs.length?backs:[target];o.target=target;o.host=target;
  K.cpuThink(o);}

// ---------------------------------------------------------------- sounds + voice (voice keys without files silently do nothing)
function vo(n,c){try{if(ADB.voice&&ADB.voice.event)ADB.voice.event(n,c);}catch(e){}}
function sfx(e,x){const S=ADB.snd;const p=(n,a,d)=>{try{S&&S.play(n,a,d);}catch(_){}};
  if(e.e==='lock'){p(x&&x.seat===x.me?'decide':'tick');vo('gchar',{g:'janken',e:'call',char:e.ch});}
  else if(e.e==='reveal'){p('tick');p('tick',0,.43);p('flip',0,1.2);if(e.w<0){p('pass',0,1.55);}else p(e.dmg>=3?'heavy':'attack',0,1.55);}   // じゃん・けん・ぽいっ
  else if(e.e==='stay'){p('place',0,1.8);setTimeout(()=>vo('gev',{g:'janken',e:['stayg','stayc','stayp'][e.t]}),1700);}
  else if(e.e==='draw'){setTimeout(()=>vo('gev',{g:'janken',e:'draw'}),1300);}
  else if(e.e==='final'){p('warn',0,2.2);setTimeout(()=>vo('gev',{g:'janken',e:'final'}),2100);}
  else if(e.e==='sudden'){p('alarm',0,2.2);}
  else if(e.e==='drop'){p('vanish');}
  else if(e.e==='break'){p('capture',0,1.75);}}

ADB.registerGame({id:'janken',sfx,endDelay:3200,ui:{
  summary:r=>`9ラウンド / HP10 / スキル${r.skills?'ON':'OFF'} / 盾:${r.barrier==='keep'?'ずっと残る':'1回で壊れる'}`,
  hud:(s,seat)=>{const hn=s.hn?s.hn[seat]:sum(s.hand&&s.hand[seat]);const f=s.field[seat];
    return{mana:null,lines:[`HP ${s.hp[seat]} / 10`,`勝ち${s.wins[seat]} 手札${hn} 場${f.length}/3`]};},
  render,think
}});
})(window);
