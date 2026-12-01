// ===== ブラフ・ジョーカー (bluff) : ENGINE + CPU + registration =====
// 1v1 psychological "joker" game (spec 5.3). The spec leaves the cycle open; the complete rule set is documented in dev_docs/QA_bluff.md:
//   * each ROUND both players hold 3 SAFE + 1 JOKER (shuffled). The mover (offerer) puts one card face down and declares "safe".
//   * the receiver BELIEVES (takes it) or DOUBTS.   joker believed -> receiver loses the round | joker doubted -> offerer loses
//     safe doubted -> receiver loses | safe believed -> the card is set aside (cannot be offered again) and the RECEIVER becomes the offerer.
//   * a round therefore ends after at most 7 offers (6 safe cards are used up one by one, then the joker is forced) -> no stalemate.
//   * the loser of a round offers first in the next round. 2 round losses lose the match (3 rounds at most).
// Hidden information: the order and identity of the hand cards, the offered card (for the receiver) and Nox's see-through result.
(function(G){
const ADB=G.ADB;
const M={};
const TELLS=['😊','😰','😏','😐','🥶','😅'];
M.defaults=()=>({skills:true,tells:true});
const shuffle=(s,a)=>{for(let i=a.length-1;i>0;i--){const j=ADB.rint(s,i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
const deal=s=>{s.hand=[shuffle(s,['S','S','S','J']),shuffle(s,['S','S','S','J'])];s.taken=[0,0];s.pub=[3,3];};   // pub = PUBLIC safe-card count per player (a card on the table still counts until it is resolved)
M.init=(rules,seed,first,chars)=>{
  rules=Object.assign(M.defaults(),rules||{});
  const s={g:'bluff',rules,rs:seed|0,rev:0,turn:first,over:false,winner:null,chars,first,round:1,loss:[0,0],phase:'offer',off:null,ban:null,seal:false,used:[false,false],nx:null,tell:null,last:null,log:[],hand:[],taken:[0,0],shuf:0,cv:0,stat:{offers:[0,0],jokers:[0,0],doubts:[0,0],resp:[0,0]},pub:[3,3]};
  deal(s);return s;};
const pushLog=(s,e)=>{e.r=s.rev;s.log.push(e);if(s.log.length>40)s.log.shift();};
M.GEAR_MAXA=2;   // Gear may only be used while the offerer has at most this many SAFE cards left (balance: see QA_bluff.md)
function endRound(s,ev,loser,kind,card,from){
  s.loss[loser]++;s.last={t:'round',kind,card,from,loser,round:s.round,loss:s.loss.slice()};
  ev.push({e:'round',loser,kind,card,from});
  s.off=null;s.seal=false;s.nx=null;s.tell=null;s.ban=null;
  if(s.loss[loser]>=2){s.over=true;s.winner=1-loser;ev.push({e:'lose2',loser});return;}
  ev.push({e:'lose1',loser});
  s.round++;deal(s);s.phase='offer';s.turn=loser;s.cv=s.rev;}
M.check=(s,a)=>{
  if(s.over)return'over';if(!a||typeof a.t!=='string')return'bad';const me=s.turn;
  if(a.t==='offer'){if(s.phase!=='offer')return'phase';if(!Number.isInteger(a.i)||a.i<0||a.i>=s.hand[me].length)return'slot';
    return s.ban&&s.ban.seat===me&&s.ban.i===a.i?'banned':null;}
  if(a.t==='believe')return s.phase==='respond'?null:'phase';
  if(a.t==='doubt')return s.phase!=='respond'?'phase':s.seal?'sealed':null;
  if(a.t==='skill'){const k=s.chars[me];if(!s.rules.skills||s.used[me]||a.k!==k)return'skill';
    if(k==='gear')return s.phase==='offer'&&!s.seal&&s.pub[me]<=M.GEAR_MAXA?null:'phase';
    if(k==='sion')return s.phase==='offer'&&!s.ban?null:'phase';          // not while a returned card is marked (the shuffle would move the mark)
    if(k==='nox')return s.phase==='respond'?null:'phase';
    if(k==='chrono')return s.phase==='respond'&&s.hand[s.off.from].length>0?null:'phase';   // needs a different card to re-offer
    return'skill';}
  return'bad';};
M.apply=(s0,a)=>{
  const err=M.check(s0,a);if(err)return{err};
  const s=ADB.clone(s0);s.rev++;const me=s.turn,ev=[];
  if(a.t==='offer'){
    const c=s.hand[me].splice(a.i,1)[0];
    s.off={from:me,c,sealed:s.seal,slot:a.i,re:!!s.ban};s.ban=null;s.phase='respond';s.turn=1-me;s.nx=null;   // slot = position in the offerer's hand (visible to both, like at a real table)
    s.tell=(s.rules.tells&&TELLS.includes(a.tell))?{seat:me,e:a.tell}:null;
    s.last={t:'offer',seat:me};ev.push({e:'offer',seat:me});
  }else if(a.t==='believe'||a.t==='doubt'){
    const o=s.off,c=o.c;s.stat.resp[me]++;if(a.t==='doubt')s.stat.doubts[me]++;s.stat.offers[o.from]++;if(c==='J')s.stat.jokers[o.from]++;   // statistics are only updated when the card is revealed
    pushLog(s,{t:'r',s:me,act:a.t==='doubt'?'d':'b',c,f:o.from,a:s.pub[o.from],b:s.pub[me],sl:o.sealed?1:0});
    if(a.t==='believe'){ev.push({e:'believe',seat:me,card:c});
      if(c==='J')endRound(s,ev,me,'jaccept','J',o.from);
      else{s.taken[me]++;s.pub[o.from]--;s.last={t:'believe',seat:me,card:'S',from:o.from};s.off=null;s.seal=false;s.nx=null;s.tell=null;s.phase='offer';}
    }else{ev.push({e:'doubt',seat:me,card:c});
      if(c==='J')endRound(s,ev,o.from,'jdoubt','J',o.from);else endRound(s,ev,me,'sdoubt','S',o.from);}
  }else if(a.t==='skill'){
    const k=s.chars[me];s.used[me]=true;ev.push({e:'skill',seat:me,k});
    if(k==='gear'){s.seal=true;s.last={t:'gear',seat:me};}
    else if(k==='sion'){shuffle(s,s.hand[me]);s.shuf=s.rev;s.last={t:'sion',seat:me};}
    else if(k==='nox'){const ok=ADB.rnd(s)<.5;s.nx={seat:me,r:ok?s.off.c:'?',rev:s.rev};s.last={t:'nox',seat:me};}
    else if(k==='chrono'){const o=s.off,h=s.hand[o.from],at=Math.min(o.slot,h.length);h.splice(at,0,o.c);s.ban={seat:o.from,i:at};s.off=null;s.seal=false;s.nx=null;s.tell=null;s.phase='offer';s.turn=o.from;s.cv=s.rev;s.last={t:'chrono',seat:me,from:o.from};}
  }
  return{s,ev,confirmed:true};};
M.forfeit=(s,seat)=>{const t=ADB.clone(s);t.over=true;t.winner=1-seat;return t;};
M.byTime=s=>s.loss[0]===s.loss[1]?-1:s.loss[0]<s.loss[1]?0:1;
M.scores=s=>s.loss.map(l=>2-Math.min(2,l));   // shown as "得点": remaining lives
// what `seat` may see: own hand; the opponent's hand as '?' cards; the offered card only for its owner; Nox's result only for Nox's owner; no RNG
M.view=(s,seat)=>{const t=ADB.clone(s);t.rs=0;
  t.hand[1-seat]=t.hand[1-seat].map(()=>'?');
  if(t.off&&t.off.from!==seat)t.off.c='?';
  if(t.nx&&t.nx.seat!==seat)t.nx={seat:t.nx.seat,r:'?',rev:t.nx.rev,hid:1};
  return t;};
// hot-seat: the screen always shows the hand of the player to act, so cover every time that player changes:
// before each response, at the start of each round, and after Chrono hands the turn back (cv).  (believe -> offer keeps the same player.)
M.cover=s=>!s.over&&(s.phase==='respond'||s.cv===s.rev);
M.panic=(s,seat)=>!s.over&&s.loss[seat]>=1&&s.loss[1-seat]===0;

// ---------- the exact round game (used by the CPU) ----------
// L(a,b): probability that the OFFERER loses the round under optimal play. a/b = safe cards left of offerer / receiver (each still holds the joker).
const Lm={};
function mix(cont){   // offerer chooses J with p, receiver believes with q; matrix of offerer loss probability  J:[0,1]  S:[cont,0]
  let bp=0,bv=2;for(let i=0;i<=200;i++){const p=i/200,v=Math.max(p*0+(1-p)*cont,p*1);if(v<bv){bv=v;bp=p;}}
  return{v:bv,p:bp};}
function L(a,b){const k=a*10+b;if(Lm[k]!=null)return Lm[k];if(a<=0)return Lm[k]=1;return Lm[k]=mix(1-L(b,a-1)).v;}
M.L=L;M.eqP=(a,b)=>a<=0?1:mix(1-L(b,a-1)).p;   // equilibrium probability of offering the joker

// ---------- CPU ----------
// Bayesian opponent model: Beta posteriors of  lie = P(offers joker | has safe cards)  and  doubt = P(doubts).  Updated from the public log.
// priors are centred near the equilibrium rates (~.38), so a fresh CPU does not deviate
const PRI={easy:[2,3.2],normal:[2,3.2],hard:[1.5,2.4]};
M.EXPLOIT=1.5;   // how far the CPU leaves the equilibrium per unit of the opponent's deviation (bounded: a pattern player cannot flip it wholesale)
function ingest(s,mem,seat){
  mem.lie=mem.lie||{a:0,b:0};mem.dbt=mem.dbt||{a:0,b:0};mem.lastR=mem.lastR==null?-1:mem.lastR;
  for(const e of s.log){if(e.r<=mem.lastR)continue;
    if(e.t==='r'){
      if(e.f!==seat){mem.lie[e.c==='J'?'a':'b']++;}                 // opponent as offerer: joker offered or not
      if(e.s!==seat){mem.dbt[e.act==='d'?'a':'b']++;}}}              // opponent as receiver: doubted or believed
  mem.lastR=s.rev;}
const beta=(m,pri)=>(m.a+pri[0])/(m.a+m.b+pri[0]+pri[1]);
const nOf=m=>m.a+m.b;
M.ai=(s,level,ctx)=>{
  const me=s.turn,opp=1-me,rnd=ctx.rnd||Math.random,mem=ctx.mem,tier=ctx.tier||ADB.cpuTier(level);
  ingest(s,mem,me);
  const w=ADB.cpuParam(level,{easy:0,normal:[.15,.4],hard:[.6,.85]})*Math.min(1,Math.max(nOf(mem.lie),nOf(mem.dbt))/4+.25);  // how much the CPU trusts its model
  const noise=ADB.cpuParam(level,{easy:.3,normal:[.12,.05],hard:.0});
  const pri=PRI[tier];const lieHat=beta(mem.lie,pri),dbtHat=beta(mem.dbt,pri);const clip=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const sk=s.rules.skills&&!s.used[me],ch=s.chars[me];
  const delay=()=>tier!=='easy'||rnd()<.5;
  if(s.phase==='offer'){
    const mine=s.hand[me],a=s.pub[me],b=s.pub[opp];
    let pJ;
    if(a<=0)pJ=1;
    else{const eq=M.eqP(a,b);
      if(tier==='easy')pJ=Math.min(eq,.18);
      // the opponent doubts more than equilibrium (= eq) -> lie less; believes more -> lie more
      else pJ=eq+M.EXPLOIT*w*(eq-dbtHat);
      pJ=clip(pJ,.07,.93);
      if(tier!=='hard'&&rnd()<noise)pJ=rnd();}
    // Gear: a sealed joker cannot be doubted, so use it as soon as it is legal (EASY: later)  /  Sion: reshuffle when the opponent seems to read the hand
    if(sk&&ch==='gear'&&!M.check(s,{t:'skill',k:'gear'})&&mine.includes('J')&&(tier!=='easy'||rnd()<.4))return{t:'skill',k:'gear'};
    if(sk&&ch==='sion'&&!M.check(s,{t:'skill',k:'sion'})&&s.round>=2&&rnd()<ADB.cpuParam(level,{easy:.2,normal:.3,hard:.4}))return{t:'skill',k:'sion'};
    const ok=i=>!(s.ban&&s.ban.seat===me&&s.ban.i===i);
    const wantJ=a<=0||s.seal||rnd()<pJ;
    let idx=[];mine.forEach((c,i)=>{if(ok(i)&&(c==='J')===wantJ)idx.push(i);});
    if(!idx.length)idx=mine.map((c,i)=>i).filter(ok);
    const pick=idx[Math.floor(rnd()*idx.length)];
    const card=mine[pick];
    // face "tell" (spec 2.1): EASY shows honest hints, NORMAL only now and then, HARD never
    let tell=null;if(s.rules.tells){const hon=tier==='easy'?.85:tier==='normal'?.25:0;const isJ=card==='J';
      tell=rnd()<hon?(isJ?'😰':'😊'):TELLS[Math.floor(rnd()*TELLS.length)];}
    return{t:'offer',i:pick,tell};}
  // respond
  const o=s.off,from=o.from,a=s.pub[from],b=s.pub[me];
  const sure=a<=0;                         // the offerer has only the joker left: the card IS the joker
  const eqq=sure?1:M.eqP(a,b);               // P(card is joker) under equilibrium
  let q=eqq;if(!sure&&tier!=='easy')q=clip((1-w)*eqq+w*lieHat,.03,.95);
  if(!sure&&tier==='easy')q=.25;
  const re=o.re&&!sure?(1-eqq):1;            // re-offer after Chrono: the first card is banned, so a joker is less likely
  q*=re;
  // see-through result (only the owner sees it)
  let known=null;if(s.nx&&s.nx.seat===me&&s.nx.r!=='?')known=s.nx.r;
  // honest tell of an EASY opponent is not read; the CPU does not read aura (it is a human-facing aid)
  if(known==null&&sk&&ch==='nox'&&!sure&&q>.2&&q<.8&&delay())return{t:'skill',k:'nox'};
  const canChrono=sk&&ch==='chrono'&&!M.check(s,{t:'skill',k:'chrono'});
  if(canChrono&&o.sealed&&delay())return{t:'skill',k:'chrono'};
  if(canChrono&&known==null&&!sure&&q>=.25&&(s.loss[me]>=1||s.round>=2||rnd()<.5)&&(tier!=='easy'||rnd()<.3))return{t:'skill',k:'chrono'};
  if(known==='J')return o.sealed?{t:'believe'}:{t:'doubt'};
  if(known==='S')return{t:'believe'};
  if(o.sealed)return{t:'believe'};
  // equilibrium response: doubt with probability cont/(1+cont), which leaves the offerer indifferent (a deterministic choice here would be exploitable);
  // lean toward doubting when the opponent lies more than equilibrium, toward believing when they lie less (bounded by M.EXPLOIT).
  const cont=1-L(b,Math.max(0,a-1));
  let pDoubt=sure?1:clip(cont/(1+cont)+M.EXPLOIT*w*(lieHat-eqq),.05,.95)*re;
  if(tier==='easy')pDoubt=sure?.9:.45;
  else if(!sure&&rnd()<noise)pDoubt=.5;
  return{t:rnd()<pDoubt?'doubt':'believe'};};

// ---------- replay text / explanation / sounds ----------
const SK={chrono:'巻き戻し',nox:'透視',gear:'ダウト封じ',sion:'シャッフル'};
function describe(prev,a,r,seat){const L2=r.s.last||{},nm=sd=>'P'+(sd+1);
  if(a.t==='offer')return'カードを裏向きで差し出し「セーフ」と宣言';
  if(a.t==='skill')return`スキル「${SK[a.k]}」`;
  if(a.t==='believe'||a.t==='doubt'){const act=a.t==='doubt'?'ダウト':'信じる';
    if(L2.t==='round')return`${act}:`+(L2.kind==='jaccept'?'ジョーカーを受け取り1敗':L2.kind==='jdoubt'?'ジョーカーを見抜き、差し出した側が1敗':'セーフにダウトしてしまい1敗')+(r.s.over?'(決着)':'');
    return`${act}:セーフカードを受け取った`;}
  return'';}
function explain(room,res,hist){const s=hist[hist.length-1].s;if(!s||!s.stat)return null;const w=res.winner;if(w<0)return null;
  const st=s.stat,nm=sd=>room.players[sd].name;
  const lines=[`${nm(w)}は ${s.round}ラウンドで決着(敗数 ${s.loss[w]}-${s.loss[1-w]})`,`ダウト回数:${nm(0)} ${st.doubts[0]}/${st.resp[0]}  ${nm(1)} ${st.doubts[1]}/${st.resp[1]}`,`ジョーカーを出した回数:${nm(0)} ${st.jokers[0]}/${st.offers[0]}  ${nm(1)} ${st.jokers[1]}/${st.offers[1]}`];
  return{head:`${nm(w)}の勝利`,lines};}
function sfx(e,o){const S=ADB.snd,V=ADB.voice;const ve=k=>{try{V&&V.event('gev',{g:'bluff',e:k});}catch(x){}};
  const vc=(k,seat)=>{try{if(V&&G.__adb&&G.__adb.room){const p=G.__adb.room.players[seat];V.event('gchar',{g:'bluff',e:k,char:p&&p.char});}}catch(x){}};
  if(e.e==='offer'){S.play('place');if(o&&(o.mode==='local'||o.me!==e.seat))ve('offer');}   // only when a person on this device now has to answer
  else if(e.e==='believe'){vc('believe',e.seat);S.play('click');if(e.card==='S')ve('safe');}
  else if(e.e==='doubt'){vc('doubt',e.seat);S.play('decide');}
  else if(e.e==='round'){S.play(e.kind==='jdoubt'?'capture':'boom',0,.5);
    ve(e.kind==='jdoubt'?'doubtok':e.kind==='sdoubt'?'doubtng':'joker');}
  else if(e.e==='lose1')ve('lose1');}

ADB.registerGame({
  id:'bluff',name:'ブラフ・ジョーカー',en:'BLUFF JOKER',desc:'1対1の心理戦ババ抜き',
  genre:'board',control:'mouse',flavour:'turn',
  enabled:true,implemented:true,isNew:true,glyph:'🎭',color:'#e8453c',
  hidden:true,thinkMs:true,
  mod:M,
  rules:[{k:'tells',label:'CPUの表情アイコン',type:'tog',def:true},{k:'skills',label:'固有スキル',type:'tog',def:true}],
  levelHint:'初級は素直な表情アイコンと低いブラフ率、中級はたまに本音が出ます。上級は表情を読ませず、あなたのダウト率・嘘つき率を学習して逆を突きます。',
  howto:[
    '互いにセーフカード3枚とジョーカー(爆弾)1枚、計4枚の手札で始める心理戦です。先に2回「敗北」した方が負け(最大3ラウンド)。',
    '・手番の人(提示側)は手札から1枚を裏向きで差し出し「これはセーフ」と宣言します。本当にセーフを出すか、嘘をついてジョーカーを押し付けるかは自由です。',
    '・受け手は「信じる」か「ダウト!」を選びます。ジョーカーを信じて受け取る/セーフにダウトする=受け手が1敗。ジョーカーにダウトする=見抜かれた提示側が1敗。',
    '・セーフを信じて受け取ると、そのカードは「受け取り済み」として脇に置かれ(再提示不可)、今度は受け手が提示側になります。セーフが尽きるとジョーカーを出すしかなくなるので、1ラウンドは必ず決着します(提示は最大7回+巻き戻しの出し直し)。',
    '・ラウンドが終わると手札は3+1に配り直され、負けた側から提示します。',
    '・相手がカードを選ぶ間、どのカードにカーソルを合わせて迷っているかが、相手の手札の背面に淡いオーラとして見えます(オーラはカードの中身を教えません。ブラフに使えます)。',
    '・固有スキル(1試合1回):クロノ=受け手のとき、差し出されたカードを相手の手札に戻し、別のカードで言い直させる/ノクス=差し出されたカードを50%の確率で透視(失敗時は何も分かりません)/ギア=自分のセーフが残り2枚以下のとき、提示前に使うと、このターンの提示にダウトできない/シオン=提示前に使うと、自分の手札の並びをシャッフルし、相手に見えていたオーラの記憶を消す。'],
  slides:[
    {glyph:'🎭',head:'嘘をついて爆弾を渡す',cap:'カードを裏向きで差し出し「これはセーフ」と宣言。本当でも嘘でもかまいません。'},
    {glyph:'🤔',head:'信じる? ダウト?',cap:'ジョーカーを受け取るか、セーフにダウトすると1敗。先に2敗した方の負けです。'},
    {glyph:'✨',head:'迷いが見える',cap:'相手がどのカードに迷っているか、手札の背面のオーラで読み合いましょう。'},
    {glyph:'🃏',head:'セーフが尽きる前に',cap:'信じて受け取ったセーフは再提示できません。残りが減るほど、ブラフのタイミングが重要になります。'}],
  skills:{
    chrono:['巻き戻し','受け手のとき、差し出されたカードを相手の手札に戻し、別のカードで言い直させる(1回)'],
    nox:['透視','差し出されたカードを50%の確率で透視する。成功すれば本当の中身、失敗すれば「見えなかった」と出るだけ(1回)'],
    gear:['ダウト封じ','自分の手札のセーフが2枚以下のとき、提示の前に使うと、このターンに差し出すカードに対して相手はダウトできない(1回)'],
    sion:['シャッフル','自分の手札の並びを相手の見ている前でシャッフルし、相手のオーラの記憶をリセットする(1回)']},
  describe,explain,sfx,panic:M.panic,scores:M.scores,cover:M.cover
});
})(window);
