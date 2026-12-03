(function(G){
const ADB=G.ADB,h=ADB.h;const RP=ADB.replay={};
const COL='ABCDEFGHIJKL';
const pn=(x,y)=>COL[x]+(y+1);
const nm=(room,seat)=>room.players[seat].name;
// ---------- per-move description (computed on the authority, sent to guests) ----------
RP.describe=function(g,prev,a,r,seat){
  const gd=ADB.GAMES[g];if(gd&&gd.describe)return gd.describe(prev,a,r,seat)||'';   // newer games supply their own (registerGame({describe}))
  const ev=r.ev||[],s=r.s;let t='';
  if(g==='rune'){const N=prev.N,i=seat===0?a.c:a.c-(N+1),R=ADB.rune;
    const swp=ev.find(e=>e.e==='swap');
    t=swp?`穴${i+1}の${swp.a}個と対面の${swp.b}個を丸ごと入れ替え(配布なし・ゴールには入りません)`:`穴${i+1}の${ev.filter(e=>e.e==='drop').length}個を配布`;
    if(a.sk)t=`【${ADB.CHARS[prev.chars[seat]].skills.rune[0]}】`+t;
    for(const e of ev){if(e.e==='extra')t+=' → ゴールに入り再行動';else if(e.e==='capture')t+=` → 自陣の空穴に止まり${e.n}個を捕獲`;else if(e.e==='heavy')t+=' → 黒石を対面へ移動';else if(e.e==='bonus')t+=e.kind==='cap'?` → 空の穴に止まり、対面(${e.n}個)を捕獲ボーナス +${e.pts}点(石は残る)`:` → ミラーボーナス!上下の穴が${e.n}個でそろい +${e.pts}点`;
      else if(e.e==='bomb')t+=` → 赤石が相手穴で爆発、${e.n}個を消去`;else if(e.e==='sion')t+=' → 1石を自陣へ移動';else if(e.e==='sweep')t+=` → 残った石を持ち主のゴールへ(P1 +${e.pts[0]}点・P2 +${e.pts[1]}点)`;else if(e.e==='end')t+=(R.sweepOn(prev)?' → 終局':' → 終局(盤上に残った石は得点に数えない)');}
    return t+`(得点 ${R.score(s,0)}-${R.score(s,1)})`;}
  if(g==='eclipse'){const E=ADB.eclipse,n=prev.n;const cn=E.counts(s);const tail=`(P1 ${cn[0]} - P2 ${cn[1]})`;
    if(a.t==='pass')return'パス(置ける場所がない)';
    if(a.t==='skill'){if(a.k==='chrono')return'【時間巻き戻し】相手の直前の石を消去'+tail;if(a.k==='nox')return`【ファントム奪取】${pn(a.pos%n,(a.pos/n)|0)}の石を奪取`+tail;
      return`【戦術移動】${pn(a.from%n,(a.from/n)|0)}→${pn(a.to%n,(a.to/n)|0)}`+tail;}
    const pl=ev.find(e=>e.e==='place');const sp={b:'爆弾',a:'アンカー',g:'ゴースト'}[a.sp]||'';
    t=`${sp?sp+'を':''}${pn(a.pos%n,(a.pos/n)|0)}に置き、${pl?pl.flips.length:0}個を反転`;
    const bm=ev.find(e=>e.e==='boom');if(bm)t+=` → 爆弾が起爆、${bm.hit.length}個を自色へ`+(bm.unlock&&bm.unlock.length?`・アンカー${bm.unlock.length}個の鍵が解除(普通の石に)`:'');
    if(a.t==='skill'&&a.k==='sion')t='';return t+tail;}
  if(g==='astral'){const n=prev.n,P=p=>pn(p%n,(p/n)|0),sym=seat===0?'○':'×';
    if(a.t==='pass')return'パス(動ける手がない)';
    if(a.t==='skill'){if(a.k==='chrono')t='【クロノス・ディレイ】寿命を2手延長し、相手の最古の記号を消去';else if(a.k==='nox')t=`【トリック・スワップ】${P(a.a)}と${P(a.b)}の記号を入れ替え`;else t=`【フィールド・ロック】${a.cells.map(P).join('・')}を3手の間ロック`;}
    else if(a.t==='slide')t=`【スライド・オーダー】${P(a.from)}→${P(a.to)}へ移動`;
    else{const tr=ev.find(e=>e.e==='trap');
      if(tr)t=`${P(a.pos)}は相手の罠!配置は無効になり手番を消費(2手の間そのマスは封鎖)`;
      else if(a.sp==='trap')t=`罠を秘密裏に${P(a.pos)}へ設置`;else if(a.sp==='anchor')t=`鍵(アンカー)を${P(a.pos)}に設置`;
      else if(a.sp==='push')t=`矢印を${P(a.pos)}に置き、隣の記号を押し出し`;else if(a.sp==='phantom')t=`幻影が${P(a.pos)}の相手記号を上書き(2手で消滅)`;
      else t=`${sym}を${P(a.pos)}に配置`;}
    if(ev.some(e=>e.e==='schedule'))t+=' / 最古の記号が消滅予定に';
    const v=ev.filter(e=>e.e==='vanish').length;if(v&&a.t!=='skill')t+=` / ${v}個の記号が消滅`;
    if(ev.some(e=>e.e==='win'))t+=' → ラインが完成!';return t;}
  return'';};
RP.describeFc=function(evs,names){const out=[];
  for(const e of evs||[]){if(e.e==='lock')out.push(`タイルを固定(列${e.x+1})`);
    else if(e.e==='clear')out.push(`導線が貫通:連鎖${e.chain}・${e.cells.length}セル消去`);
    else if(e.e==='attack')out.push(`妨害${e.n}個を送信`);else if(e.e==='garbage')out.push(`妨害${e.cells.length}個が落下`);
    else if(e.e==='skill')out.push('スキル発動');}
  return out.join(' → ');};
// ---------- why did they win ----------
function lineOf(s,w){const n=s.n,L=s.L;for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(const[dx,dy,nm_]of[[1,0,'横'],[0,1,'縦'],[1,1,'斜め'],[1,-1,'斜め']]){const cs=[];
  for(let k=0;k<L;k++){const nx=x+dx*k,ny=y+dy*k;if(nx<0||ny<0||nx>=n||ny>=n)break;const c=s.c[ny*n+nx];if(!c||c.o!==w)break;cs.push(pn(nx,ny));}if(cs.length===L)return{cells:cs,dir:nm_};}return null;}
RP.explain=function(room,res,hist){
  const gd0=ADB.GAMES[room.gameId];if(gd0&&gd0.explain)return gd0.explain(room,res,hist);   // newer games: registerGame({explain})
  const g=room.gameId,names=room.players.map(p=>p.name),w=res.winner,L=[];let head='';
  const last=hist[hist.length-1]&&hist[hist.length-1].s;const ev=hist.flatMap((e,i)=>(e.ev||[]).map(x=>({...x,_i:i,_seat:e.seat})));
  const ln=w>=0?names[1-w]:'',wn=w>=0?names[w]:'';
  const byReason=()=>{if(res.reason==='time')return`${ln}の持ち時間が切れたため、${wn}の勝ちです。`;if(res.reason==='disconnect')return`${ln}との接続が切れたため、${wn}の勝ちです。`;return null;};
  if(!last)return{head:'記録がありません',lines:[]};
  if(g==='rune'){const R=ADB.rune,sc=[R.score(last,0),R.score(last,1)];
    const cnt=s=>{const c={w:0,k:0,r:0,u:0};for(const ch of last.goal[s])c[ch]++;return c;};
    head=w===-1?`同点(${sc[0]}点)のため引き分けです。`:byReason()||`ゴール内の石の得点${last.bonus&&(last.bonus[0]||last.bonus[1])?'とボーナス':''}の合計で ${wn} が ${sc[w]}点 対 ${sc[1-w]}点 と上回りました(${sc[w]-sc[1-w]}点差)。`;
    for(const s of[0,1]){const c=cnt(s),b=last.bonus?last.bonus[s]:0;L.push(`${names[s]}の得点:白${c.w}×1 + 黒${c.k}×2 + 赤${c.r}×3 + 青${c.u}×1`+(b?` + ボーナス${b}`:'')+` = ${sc[s]}点`);}
    if(last.swept&&(last.swept[0]||last.swept[1]))L.push(`終局時に残った石は、それぞれの側の持ち主のゴールに入りました(${names[0]}側 +${last.swept[0]}点・${names[1]}側 +${last.swept[1]}点)`);
    else{const left=[0,1].map(sd=>last.p[sd].join('').length);if(left[0]+left[1])L.push(`終局時に盤上へ残った石(${names[0]}側${left[0]}個・${names[1]}側${left[1]}個)は得点に数えていません`);}
    for(const s of[0,1]){const mine=ev.filter(e=>e._seat===s);const caps=mine.filter(e=>e.e==='capture');
      L.push(`${names[s]}:手数${hist.filter(e=>e.seat===s&&e.ev).length}・再行動${mine.filter(e=>e.e==='extra').length}回・捕獲${caps.length+mine.filter(e=>e.e==='bonus'&&e.kind==='cap').length}回(${caps.reduce((a,e)=>a+e.n,0)}個を回収・捕獲ボーナス${mine.filter(e=>e.e==='bonus'&&e.kind==='cap').reduce((a,e)=>a+e.pts,0)}点)・爆弾で消した石${mine.filter(e=>e.e==='bomb').reduce((a,e)=>a+e.n,0)}個`+(last.rules.bonus!==false?`・ミラーボーナス${mine.filter(e=>e.e==='bonus'&&e.kind!=='cap').length}回(${mine.filter(e=>e.e==='bonus'&&e.kind!=='cap').reduce((a,e)=>a+e.pts,0)}点)`:'')+`・スキル${mine.filter(e=>e.e==='skill').length}回`);}
    if(w>=0){let best=null;for(let i=1;i<hist.length;i++){const a=hist[i-1].s,b=hist[i].s;if(!b||hist[i].seat!==w)continue;const gain=(R.score(b,w)-R.score(b,1-w))-(R.score(a,w)-R.score(a,1-w));if(!best||gain>best.gain)best={i,gain};}
      if(best&&best.gain>0)L.push(`最大の得点差がついたのは第${best.i}手:${hist[best.i].desc.replace(/\(得点.*$/,'')}(${best.gain}点の差を広げた)`);}
  }else if(g==='eclipse'){const E=ADB.eclipse,c=E.counts(last),n=last.n,corner=[0,n-1,n*(n-1),n*n-1];
    head=w===-1?`石数が${c[0]}個で並んだため引き分けです。`:byReason()||`終局時の石数で ${wn} が ${c[w]}個 対 ${c[1-w]}個 と上回りました(${c[w]-c[1-w]}個差)。`;
    for(const s of[0,1]){const mine=ev.filter(e=>e._seat===s);const fl=mine.filter(e=>e.e==='place').reduce((a,e)=>a+e.flips.length,0)+mine.filter(e=>e.e==='boom').reduce((a,e)=>a+e.hit.length,0);
      L.push(`${names[s]}:最終${c[s]}個・角${corner.filter(p=>last.o[p]===s).length}/4を確保・反転した石の合計${fl}個・特殊コマ${mine.filter(e=>e.e==='place'&&e.sp).length}回・スキル${mine.filter(e=>e.e==='skill').length}回・パス${mine.filter(e=>e.e==='pass').length}回`);}
    let best=null;for(const e of ev)if(e.e==='place'&&(!best||e.flips.length>best.flips.length))best=e;
    if(best&&best.flips.length>1)L.push(`最も多く反転したのは第${best._i}手(${names[best.seat]}):${best.flips.length}個を一度に反転`);
  }else if(g==='fallen'){const b=last.b;const st=s=>{const mine=ev.filter(e=>(e.seat!==undefined?e.seat:e._seat)===s);const cl=mine.filter(e=>e.e==='clear');return{lock:mine.filter(e=>e.e==='lock').length,cells:cl.reduce((a,e)=>a+e.cells.length,0),chain:cl.reduce((a,e)=>Math.max(a,e.chain),0),sent:b[s].sent,sk:mine.filter(e=>e.e==='skill').length};};
    const S=[st(0),st(1)];
    if(w===-1)head='同時に決着、または攻撃数・消去数が並んだため引き分けです。';
    else if(byReason())head=byReason();
    else if(res.reason==='ko'||(last.over&&!b[1-w].alive))head=`${ln}の盤面が出現領域まで積み上がり、新しいタイルを出せなくなったため ${wn} の勝ちです。`;
    else head=b[w].sent!==b[1-w].sent?`時間切れ時点で、送った妨害数が ${wn} ${b[w].sent}個 対 ${b[1-w].sent}個 と上回りました。`:`妨害数が同じため、消去したセル数 ${b[w].cleared} 対 ${b[1-w].cleared} で ${wn} が上回りました。`;
    for(const s of[0,1])L.push(`${names[s]}:固定${S[s].lock}個・消去${b[s].cleared}セル・最大連鎖${S[s].chain}・妨害送信${b[s].sent}個・スキル${S[s].sk}回`);
    const cl=ev.filter(e=>e.e==='clear').sort((a,c)=>c.cells.length-a.cells.length)[0];if(cl)L.push(`最大の消去:${names[cl.seat]}の連鎖${cl.chain}で${cl.cells.length}セル`);
  }else if(g==='astral'){
    const lastDesc=hist[hist.length-1].desc||'';
    if(w===-1){head=res.reason==='timeup'?'制限時間(5分)までに決着しなかったため引き分けです。':'両者が同時にラインを完成させた、または動ける手がなくなったため引き分けです。';}
    else if(byReason())head=byReason();
    else{const ln_=lineOf(last,w);head=ln_?`${wn}が ${w===0?'○':'×'} を${ln_.dir}に${last.L}つ並べて勝利しました(${ln_.cells.join('→')})。`:`${wn}の勝ちです。`;}
    for(const s of[0,1]){const mine=hist.filter(e=>e.seat===s&&e.ev);const sp=mine.filter(e=>/鍵|矢印|幻影|罠を秘密/.test(e.desc)).length;
      L.push(`${names[s]}(${s?'×':'○'}):行動${mine.length}回・特殊記号${sp}回・スキル${mine.filter(e=>/^【/.test(e.desc)).length}回・踏んだ罠${mine.filter(e=>/相手の罠/.test(e.desc)).length}回`);}
    if(w>=0)L.push(`決め手の一手:第${hist.length-1}手「${lastDesc}」`);
  }
  return head?{head,lines:L}:null;};
// ---------- replay panel ----------
RP.panel=function(room,hist){
  const g=room.gameId;let i=hist.length-1,timer=null;
  const stage=h('div',{class:'rp-stage'}),cap=h('div',{class:'rp-cap'}),list=h('div',{class:'rp-list'});
  const slider=h('input',{type:'range',min:'0',max:String(hist.length-1),value:String(i),'aria-label':'手順',style:{width:'100%'}});
  const items=hist.map((e,k)=>h('div',{class:'rp-item',onclick:()=>{stop();show(k);}},h('b',null,k===0?'開始':'第'+k+'手'),' ',k===0?'':h('span',{class:'mut'},(e.seat!=null&&e.seat>=0?'['+room.players[e.seat].name+'] ':'')),e.desc||''));
  list.append(...items);
  function show(k){i=Math.max(0,Math.min(hist.length-1,k));const e=hist[i];slider.value=String(i);
    if(g==='fallen'){stage.replaceChildren(fcStage(e.s,room));}
    else if(ADB.ui[g].render){const out=ADB.ui[g].render({s:e.s,vs:0,act:-1,submit(){},refresh(){},players:room.players,replay:true});stage.replaceChildren(out.el);}
    else if(ADB.ui[g].replayStage){stage.replaceChildren(ADB.ui[g].replayStage(e.s,room));}   // real-time games: ui.replayStage(state, room) -> element
    else stage.replaceChildren(h('div',{class:'mut'},'(この種目は盤面の再生に対応していません)'));
    cap.replaceChildren(h('b',{class:'gold'},i===0?'対戦開始':`第${i}手 / 全${hist.length-1}手`),' ',e.seat!=null&&e.seat>=0&&i>0?h('span',null,`【${room.players[e.seat].name}】`):'',e.desc||'');
    items.forEach((it,k2)=>it.classList.toggle('cur',k2===i));const cur=items[i];if(cur&&list.scrollHeight>list.clientHeight)list.scrollTop=Math.max(0,cur.offsetTop-list.offsetTop-60);}
  function stop(){if(timer){clearInterval(timer);timer=null;}play.textContent='▶ 自動再生';}
  const play=h('button',{class:'btn sm',onclick:()=>{if(timer){stop();return;}if(i>=hist.length-1)show(0);play.textContent='⏸ 停止';timer=setInterval(()=>{if(!el.isConnected){stop();return;}if(i>=hist.length-1){stop();return;}show(i+1);},1000);}},'▶ 自動再生');
  slider.addEventListener('input',()=>{stop();show(+slider.value);});
  const nav=(t,f)=>h('button',{class:'btn sm',onclick:()=>{stop();f();},'aria-label':t},t);
  const el=h('div',{class:'col'},h('div',{class:'rp-grid'},h('div',{class:'col',style:{minWidth:0}},stage,cap),list),
    h('div',{class:'row',style:{justifyContent:'center'}},nav('⏮',()=>show(0)),nav('◀ 1手戻る',()=>show(i-1)),play,nav('1手進む ▶',()=>show(i+1)),nav('⏭',()=>show(hist.length-1))),slider);
  show(i);return el;};
function fcStage(s,room){const wrap=h('div',{class:'row',style:{justifyContent:'center',alignItems:'flex-start',flexWrap:'nowrap'}});
  [0,1].forEach(sd=>{const cv=h('canvas');ADB.ui.fallen.drawStatic(cv,s.b[sd],13);cv.style.maxWidth='100%';const b=s.b[sd];
    wrap.append(h('div',{class:'col',style:{alignItems:'center',minWidth:0}},h('div',{class:'mut'},room.players[sd].name),cv,h('div',{class:'mut'},`送信${b.sent} / 消去${b.cleared}`+(b.pend?` / 予告${b.pend}`:''))));});
  return wrap;}
})(window);
