// ===== character voices =====
// The files live in voice/ (copied there, with a list, by tools/voice_sync.js from the "Voice_AI_Game" folder).
// voice/manifest.js sets window.ADB_VOICE_LIB = {v, items:[{f:file, c:character folder, k:category path, n:spoken line}]}.
// The list is re-read while the game runs (title / lobby / every 20 s / the "reload" button), so files added later show up right away.
// Everything here is optional: no voice/ folder = silence, nothing breaks.
(function(G){
const ADB=G.ADB,h=ADB.h,store=ADB.store;const V=ADB.voice={};
const ROSTER=['chrono','nox','gear','sion','lumi'];
const dirOf=id=>ADB.CHARS[id]?ADB.CHARS[id].name:id;
const rnd=a=>a[Math.floor(Math.random()*a.length)];
// ---------- library ----------
let lib=[],idx=new Map(),libV=0,lastRef=0;
function readLib(){const L=G.ADB_VOICE_LIB;if(!L||!Array.isArray(L.items)||L.v===libV&&lib.length)return;
  lib=L.items;libV=L.v;idx=new Map();
  for(const it of lib){const parts=it.k?it.k.split('/'):[];for(let i=0;i<=parts.length;i++){const key=it.c+'|'+parts.slice(0,i).join('/');(idx.get(key)||idx.set(key,[]).get(key)).push(it);}}}
// list of lines for (character folder name, category path); the category matches its sub-folders too. `re` filters by the spoken line.
function pool(c,k,re){const a=idx.get(c+'|'+(k||''))||[];return re?a.filter(it=>re.test(it.n)):a.slice();}
V.pool=pool;V.count=()=>lib.length;V.chars=()=>ROSTER.filter(id=>(idx.get(dirOf(id)+'|')||[]).length);
let misses=0;   // times in a row the manifest was missing (e.g. a build without voices): then stop asking so often
V.refresh=function(force){const now=Date.now();if(!force&&now-lastRef<8000)return Promise.resolve(lib.length);lastRef=now;
  return new Promise(res=>{const s=document.createElement('script');s.src='voice/manifest.js?t='+now;
    const done=()=>{s.remove();try{readLib();}catch(e){}res(lib.length);};s.onload=()=>{misses=0;done();};s.onerror=()=>{misses++;done();};document.head.append(s);});};
try{readLib();}catch(e){}
// ---------- settings (saved on this device) ----------
const on=()=>store.get('voiceOn',true)!==false;
const VOL0=0.5;   // the voices start at half volume (the slider in the settings goes up to 100%)
const vol=()=>{const v=+store.get('voiceVol',VOL0);return isNaN(v)?VOL0:Math.max(0,Math.min(1,v));};
const freq=()=>{const f=store.get('voiceFreq','normal');return['many','normal','few','title'].includes(f)?f:'normal';};
V.settings=()=>({on:on(),vol:vol(),freq:freq(),title:store.get('voiceTitle',true)!==false});
const audible=()=>on()&&!ADB.snd.muted&&vol()>0;
// ---------- playback ----------
const active=new Set();let curPr=0,lastEnd=0,stopGen=0;const recent=[];
const GAP={many:1200,normal:3200,few:6500,title:6500};
function effVol(){return ADB.snd.muted?0:vol();}
V.stop=function(){stopGen++;for(const a of [...active]){try{a.pause();}catch(e){}a._done&&a._done(true);}active.clear();curPr=0;};
V.sync=function(){if(!audible())V.stop();else active.forEach(a=>{a.volume=effVol();});};   // called when mute / volume changes
function playOne(it,o){return new Promise(res=>{
  const a=new Audio('voice/'+it.f);a.preload='auto';a.volume=effVol();let fin=false;
  const done=bad=>{if(fin)return;fin=true;active.delete(a);lastEnd=Date.now();if(!active.size)curPr=0;res(!bad);};
  a._done=done;a.onended=()=>done(false);a.onerror=()=>done(true);
  a.onloadedmetadata=()=>{try{ADB.snd.duck&&ADB.snd.duck(isFinite(a.duration)?a.duration+.15:2);}catch(e){}};
  active.add(a);
  const p=a.play();if(p&&p.then)p.then(()=>{if(o&&o.again&&pendingGesture===o.again)pendingGesture=null;},err=>{done(true);if(err&&err.name==='NotAllowedError'&&o&&o.again)pendingGesture=o.again;});});}
let pendingGesture=null;
const unlock=()=>{if(pendingGesture){const f=pendingGesture;pendingGesture=null;setTimeout(()=>{try{f();}catch(e){}},0);}};
['pointerdown','keydown','touchstart'].forEach(ev=>addEventListener(ev,()=>{lastAct=Date.now();unlock();},{capture:true,passive:true}));
function noRepeat(items){const fresh=items.filter(it=>!recent.includes(it.f));return fresh.length?fresh:items;}
const remember=it=>{recent.push(it.f);if(recent.length>14)recent.shift();};
// say(items, {mode:'one'|'seq'|'all', pr:1..3, gap:ms between sequence parts})  -> true when it started
// items: a list of candidates (mode one: one is picked) or, for seq/all, a list of lines to play in order / together
function say(items,o){o=o||{};if(!audible()||!items||!items.length)return false;
  const pr=o.pr||1;
  if(active.size){if(pr>curPr||o.replace)V.stop();else return false;}
  else if(pr<2&&Date.now()-lastEnd<GAP[freq()]&&!o.ignoreGap)return false;   // quiet chatter keeps a minimum gap; important lines (start, skill, result, title) don't wait
  curPr=pr;const g0=stopGen;   // a sequence of lines must not go on talking after somebody called stop() (it used to start the next line over the new one)
  if(o.mode==='all'){items.forEach(it=>{remember(it);playOne(it,o);});return true;}
  if(o.mode==='seq'){(async()=>{for(const it of items){if(!audible()||g0!==stopGen)break;remember(it);const ok=await playOne(it,o);if(g0!==stopGen||(ok===false&&!active.size&&!audible()))break;await new Promise(r=>setTimeout(r,o.gap==null?180:o.gap));if(g0!==stopGen)break;}})();return true;}
  const it=rnd(noRepeat(items));remember(it);playOne(it,o);return true;}
V.say=say;
// ---------- the title call lottery ----------
// 1 person normal 40% / 1 person special 20% / everyone at once 15% / one after another 15% / 1 person silly 7% / several people silly banter 3%
const TITLE_TABLE=[['normal',40],['special',20],['all',15],['seq',15],['fool',7],['banter',3]];
V.titleLottery=function(r){let x=(r==null?Math.random():r)*100;for(const [k,w] of TITLE_TABLE){if(x<w)return k;x-=w;}return 'normal';};
const solo=(re,cats)=>{const a=[];for(const id of ROSTER){const d=dirOf(id);for(const k of cats)for(const it of pool(d,k))if(!re||re.test(it.k))a.push(it);}return a;};
function byChar(items){const m=new Map();items.forEach(it=>{(m.get(it.c)||m.set(it.c,[]).get(it.c)).push(it);});return m;}
function pickChar(items){const m=byChar(items);if(!m.size)return null;return rnd(noRepeat(rnd([...m.values()])));}   // each character is equally likely, then one of their lines
function groupLines(){return pool('複数人','タイトルコール');}                       // 複数人/タイトルコール (anything inside, incl. sub-folders)
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const numOf=n=>{const m=/^\s*(\d+)\s*[_.\-]/.exec(n.normalize('NFKC'));return m?+m[1]:999;};   // "2_ボックス、ですよ。" -> 2
let lastBanter='';
function banterSet(){const sets=new Map();for(const it of pool('複数人','掛け合い')){(sets.get(it.k)||sets.set(it.k,[]).get(it.k)).push(it);}
  let keys=[...sets.keys()];if(!keys.length)return[];if(keys.length>1)keys=keys.filter(k=>k!==lastBanter);lastBanter=rnd(keys);
  return sets.get(lastBanter).slice().sort((a,b)=>numOf(a.n)-numOf(b.n)||a.n.localeCompare(b.n,'ja'));}
function relay(){const words=['アルカナ','デュエル','ボックス'],ids=shuffle(ROSTER),out=[];
  for(const w of words){const re=new RegExp('^'+w+'[！!]*$');let it=null;
    for(const id of ids){if(out.some(o=>o.c===dirOf(id)))continue;const a=pool(dirOf(id),'共通セリフ',re);if(a.length){it=a[0];break;}}
    if(!it)return[];out.push(it);ids.push(ids.shift());}
  return out;}
V.titleCall=function(kind){                     // returns the kind that was actually played (null: silence)
  kind=kind||V.titleLottery();
  const TO={pr:3,ignoreGap:true,again:()=>{if(G.__adb&&G.__adb.screen==='title')V.titleCall(kind);}};
  const normal=()=>pickChar(solo(null,['タイトルコール/真面目']));
  const order=[kind,'normal','fool'];
  for(const k of order){
    if(k==='normal'){const it=normal();if(it&&say([it],TO))return 'normal';}
    else if(k==='special'){const it=pickChar(solo(null,['タイトルコール']).filter(x=>/特別|スペシャル/.test(x.k)));if(it&&say([it],TO))return 'special';}
    else if(k==='fool'){const it=pickChar(solo(null,['タイトルコール/おふざけ']));if(it&&say([it],TO))return 'fool';}
    else if(k==='all'){                       // everyone at once: the recorded "all together" files in 複数人/タイトルコール
      const g=groupLines();if(g.length&&say([rnd(noRepeat(g))],TO))return 'all';}
    else if(k==='seq'){                       // taking turns: three characters say アルカナ！ → デュエル！ → ボックス！
      const items=relay();if(items.length===3&&say(items,Object.assign({},TO,{mode:'seq',gap:120})))return 'seq';}
    else if(k==='banter'){                    // 複数人/掛け合い/<folder>/1_…, 2_… : one folder is picked, ALL its files play in number order
      const items=banterSet();if(items.length&&say(items,Object.assign({},TO,{mode:'seq',gap:250})))return 'banter';}}
  return null;};
// ---------- game events ----------
// pr: priority (a higher one cuts in on a lower one).  p: chance per frequency level (many / normal / few).  cd: seconds before the same event can speak again.
const EV={
  mode:{pr:1,p:[.9,.6,.3],cd:20},lobby:{pr:1,p:[.9,.5,.2],cd:20},gameintro:{pr:1,p:[.9,.6,.3],cd:15},
  charpick:{pr:2,p:[1,.8,.4],cd:0,replace:true},ready:{pr:1,p:[.5,.25,0],cd:20},
  start:{pr:2,p:[1,1,.8],cd:5},turn:{pr:1,p:[.25,.1,0],cd:25},skill:{pr:2,p:[1,1,.7],cd:2,replace:true},
  low:{pr:2,p:[1,.8,.4],cd:15},result:{pr:3,p:[1,1,.8],cd:3},idle:{pr:1,p:[1,1,0],cd:60},
  net:{pr:2,p:[1,1,.8],cd:3},time:{pr:2,p:[1,1,.8],cd:3},gevent:{pr:1,p:[.6,.35,.15],cd:12},chain:{pr:1,p:[.9,.6,.3],cd:6},
  title:{pr:3,p:[1,1,1,1],cd:0}};
const lastEv={};
const lvIdx=()=>({many:0,normal:1,few:2,title:3})[freq()];
function gate(name){const e=EV[name];if(!e||!audible())return null;
  const li=lvIdx();if(li===3&&name!=='title')return null;
  if(Math.random()>(e.p[li]==null?0:e.p[li]))return null;
  const now=Date.now();if(e.cd&&lastEv[name]&&now-lastEv[name]<e.cd*1000)return null;return e;}
function fire(name,items,o){const e=gate(name);if(!e||!items||!items.length)return false;
  const ok=say(items,Object.assign({pr:e.pr,replace:e.replace},o||{}));if(ok)lastEv[name]=Date.now();return ok;}
const room=()=>(G.__adb&&G.__adb.room)||null;
const seatOf=()=>{const a=G.__adb;if(!a||!a.room)return 0;return a.mode==='online'?(a.role==='host'?0:1):0;};
const myChar=()=>{const r=room();return r?r.players[seatOf()].char:rnd(['chrono','nox','gear','sion']);};
const oppChar=()=>{const r=room();return r?r.players[1-seatOf()].char:'gear';};
const L=(id,k,re)=>pool(dirOf(id),k,re);
// classify a result line from its words (new files are picked up without any extra list)
const LOSE=/失敗|しっぱい|敗北|負け|悔|くっ|学び|甘かった|一人に|帰りたい|余って|誤ら|巻き戻|壊れて|こんなはず|盗む|覚えてろ|練習試合|お茶|次は|残念|ごめん|やられ|くやし|無念/;
const DRAW=/保留|拮抗|手ぶら|読み切|引き分け|互角|同点|ドロー|ひきわけ|どっちも/;
const WIN=/勝利|成功|天才|やった|間に合|予定どおり|実を結|勝ち|完璧|圧勝|さすが|当然|見事|ふふん|勝った|いただいた/;
V.classify=n=>LOSE.test(n)?'lose':DRAW.test(n)?'draw':WIN.test(n)?'win':'neutral';
function resultLines(id,kind){const a=L(id,'勝負結果');const m=a.filter(it=>V.classify(it.n)===kind);const n=a.filter(it=>V.classify(it.n)==='neutral');return m.length?(Math.random()<.85||!n.length?m:m.concat(n)):n;}
function onResult(){const r=room();if(!r||!r.result)return;const res=r.result,w=res.winner,me=seatOf(),local=G.__adb.mode==='local';
  const lv=lvIdx();const seq=[];
  const lum=(re)=>{const a=L('lumi','結果発表',re);return a.length?rnd(noRepeat(a)):null;};
  if(lv===0&&w!==-1){const a=lum(w===0?/プレイヤー1/:/プレイヤー2/);if(a)seq.push(a);}
  if(res.final&&w!==-1&&res.seriesWinner!==-1&&(local||res.seriesWinner===me)&&lv<=1){const a=lum(/総合優勝/);if(a)seq.push(a);}
  else if(!local&&w===me&&lv<=0){const a=lum(/^おめでとう/);if(a)seq.push(a);}
  const who=local?(w===-1?me:w):me;const ch=r.players[who].char;const kind=w===-1?'draw':(local?'win':(w===me?'win':'lose'));
  const lines=resultLines(ch,kind);if(lines.length)seq.push(rnd(noRepeat(lines)));
  if(lv===0&&!local&&w!==-1){const oc=r.players[1-me].char,ol=resultLines(oc,w===me?'lose':'win');if(ol.length)seq.push(rnd(noRepeat(ol)));}   // (many) the other character answers too
  // a match that ended within 30 seconds: Nox comments on it (files in a Nox folder whose name says so, e.g. ノクス/早期決着)
  if((res.ms|0)>0&&res.ms<30000&&!/retire|disconnect|error/.test(res.reason||'')&&lv<=1){const q=pool(dirOf('nox'),'').filter(it=>/30秒|早期|早く終|すぐ終|即決|瞬殺|あっけな/.test(it.k));if(q.length)seq.push(rnd(noRepeat(q)));}
  fire('result',seq,{mode:'seq',gap:350});}
// entering a screen
V.screen=function(s){lastAct=Date.now();
  if(s==='title'){titleDue();return;}
  if(s==='mode')fire('mode',L('lumi','モード選択'));
  else if(s==='lobby')fire('lobby',L('lumi','ミニゲーム選択'));
  else if(s==='setup'){const r=room(),g=r&&r.gameId;const re={rune:/頭脳戦/,eclipse:/挟んで/,astral:/寿命/,fallen:/つないで/}[g];
    const gnm={rune:'ルーン・ハーベスト',eclipse:'エクリプス・グリッド',astral:'アストラル・クロス',fallen:'フォールン・コア'}[g];const gi=gnm?L('lumi',gnm,re):[];   // newer games have no lumi lines yet -> the generic setup line is used
    if(!fire('gameintro',gi))fire('gameintro',L('lumi','対戦準備',/ルール/));}
  else if(s==='play'){const r=room();if(!r)return;const lv=lvIdx();
    const seq=[];const bo=r.bo,no=r.gameNo||1;
    const st=L('lumi','対戦開始');let a=null;
    if(bo>1&&no>=bo)a=st.filter(it=>/最終/.test(it.n));else if(bo>1)a=st.filter(it=>it.n.includes('第'+no+'ゲーム'));
    if(!a||!a.length)a=st.filter(it=>/対戦スタート|スタート/.test(it.n));if(a&&a.length)seq.push(rnd(a));
    if(lv<=1){const c=L(myChar(),'対戦準備・開始');if(c.length)seq.push(rnd(noRepeat(c)));}
    fire('start',seq,{mode:'seq',gap:250});}
  else if(s==='result')onResult();};
// something happened in the game: V.event('skill',{char}) etc.
/*GEV:begin (generated by tools/sync_voice_events.js from tools/voice_new_games.json: do not edit by hand)*/
const GEV={slide:{pick:/^メルティング・スライド/,ice:/氷結タイル/,bomb:/ボム壁/,close:/目標に近づ/},mines:{pick:/^シフト・マインズ/,mine:/地雷を踏/,shift:/地雷が移動/,alarm:/警報/},pairs:{pick:/^アルカナ・ペアーズ/,pair:/^ペア成立/,crown:/王冠/,trap:/罠/,skillcard:/スキルカード/},connect:{pick:/^エレメンタル・コネクト/,reach:/^リーチ/,dreach:/ダブルリーチ/,shock:/衝撃石/,freeze:/氷結石/,pierce:/貫通石/},prism:{pick:/^プリズム・ブレイカー/,split:/スプリット/,paddle:/パドル/,attack:/アタックコア/,danger:/デッドライン/},worm:{pick:/^ミュータント・ワーム/,crash:/クラッシュ/,ghost:/ゴースト/,mirror:/ミラー/,twin:/ツイン/},gdrop:{pick:/^グラビティ・ドロップ/,flip:/重力反転/,back:/元に戻/,garbage:/お邪魔珠が/,danger:/出現口/},janken:{pick:/^タクティカル・ジャンケン/,stayg:/グーが場/,stayc:/チョキが場/,stayp:/パーが場/,draw:/^あいこ/,final:/最終ラウンド/},checker:{pick:/^スキル・チェッカー/,capture:/駒を取/,promo:/プロモーション/,boost:/ブースト/,shield:/シールド/,push:/プッシュ/,barricade:/バリケード/},bluff:{pick:/^ブラフ・ジョーカー/,offer:/信じますか/,safe:/^セーフカード/,joker:/^ジョーカー/,doubtok:/ダウト成功/,doubtng:/ダウト失敗/,lose1:/あと1回/}};
const GEV_FIRST={start:/先攻と後攻を決めます/,win:/先攻か後攻/};
const GEV_CHAR={call:/ポン/,doubt:/ダウト/,believe:/^(?!.*ダウト).*信じ/};
/*GEV:end*/
V.event=function(name,c){c=c||{};
  if(name==='charpick'){fire('charpick',L(c.char||myChar(),'キャラクター選択'));}
  else if(name==='skill'){const ch=c.char||myChar();const seq=L(ch,'スキル・アイテム');
    if(!fire('skill',seq)||lvIdx()!==0)return;const a=L('lumi','対戦中アナウンス',/スキル/);if(a.length)say(a,{pr:1,ignoreGap:true});}
  else if(name==='turn'){if(c.human===false)return;fire('turn',L(myChar(),'自分のターン・思考'));}
  else if(name==='low'){fire('low',L(myChar(),'不利・焦り・残り時間'));}
  else if(name==='ready'){fire('ready',L(myChar(),'対戦準備・開始'));}
  else if(name==='net'){const re={ok:/接続できました/,fail:/失敗|できませんでした/,lost:/切れて/}[c.kind];if(re)fire('net',L('lumi','通信・オンライン接続',re));}
  else if(name==='gevent'){const g=c.g,e=c.e;
    const map={eclipse:{place:c.sp==='bomb'?/時限爆弾/:c.sp==='anchor'?/封鎖/:null,ghostgone:/ゴースト/,pass:/配置可能/,end:/集計/},astral:{lock:/封鎖されました/,push:/押し出/,win:/勝利ライン/,trap:/封印トラップ/},rune:{bomb:/爆弾石が爆発/,sweep:/得点を集計/}}[g];
    const re=map&&map[e];if(!re)return;const dir={eclipse:'エクリプス・グリッド',astral:'アストラル・クロス',rune:'ルーン・ハーベスト'}[g];fire('gevent',L('lumi',dir,re));}
  else if(name==='time'){const a=L('lumi','対戦中アナウンス',new RegExp('残り'+(c.sec|0)+'秒'));if(a.length)fire('time',a);}   // 'time left' announcements (30 / 10 / 5 s)
  else if(name==='gev'){const g=c.g,e=c.e,d=ADB.GAMES&&ADB.GAMES[g];if(!d)return;      // events of the 10 new games: ADB.voice.event('gev',{g:'slide',e:'ice'}); lines come from the list in tools/voice_new_games.json
    const re=e==='pick'?new RegExp('^'+d.name):GEV[g]&&GEV[g][e];if(!re)return;
    const a=L('lumi',d.name,re);if(!a.length)return;
    if(e==='pick')say(a,{pr:2,ignoreGap:true});else fire('gevent',a);}
  else if(name==='gchar'){const d=ADB.GAMES&&ADB.GAMES[c.g],re=GEV_CHAR[c.e];if(!d||!re)return;      // a character's own line: {g,e:'call'|'doubt'|'believe',char}
    const a=L(c.char||myChar(),d.name,re);if(a.length)say(a,{pr:2,ignoreGap:true});}
  else if(name==='first'){const re=GEV_FIRST[c.k];                                                   // rock-paper-scissors for who moves first: k = 'start' | 'win' | 'call'
    if(c.k==='call'){const a=L(c.char||myChar(),'タクティカル・ジャンケン',GEV_CHAR.call);if(a.length)say(a,{pr:2,ignoreGap:true});return;}
    if(!re)return;const a=L('lumi','対戦準備',re);if(a.length)say(a,{pr:2,ignoreGap:true});}
  else if(name==='chain'){const n=c.n|0;const a=L('lumi','フォールン・コア',n>=5?/5連鎖|大連鎖/:n===4?/4連鎖/:n>=2?/連鎖発生/:/^$/);if(a.length)fire('chain',a);}
  else if(name==='short'){fire('chain',L('lumi','フォールン・コア',/ショート/));}};
// ---------- the title call: once each time the title appears (it waits for the first tap where the browser blocks sound) ----------
let titleAt=0,lastAct=Date.now();
function titleDue(){if(store.get('voiceTitle',true)===false||!on())return;
  const now=Date.now();if(now-titleAt<25000)return;titleAt=now;
  V.refresh(true).then(()=>{if(!G.__adb||G.__adb.screen!=='title'||!lib.length||!audible())return;V.titleCall();});}
// idle chatter on calm screens
setInterval(()=>{const a=G.__adb;if(!a||document.hidden||!audible())return;const li=lvIdx();if(li>=2)return;
  if(!['mode','lobby','setup','result'].includes(a.screen))return;
  if(Date.now()-lastAct<(li===0?35000:60000)||active.size)return;
  const id=a.room?myChar():rnd(['chrono','nox','gear','sion']);const ln=L(id,'再戦・待機雑談');lastAct=Date.now();if(ln.length)fire('idle',ln);},5000);
// keep the list fresh: every 20 s and when the window comes back
setInterval(()=>{if(document.hidden)return;if(!lib.length&&misses>=3&&Date.now()-lastRef<600000)return;V.refresh(true);},20000);   // no voices found 3 times: retry only every 10 minutes
document.addEventListener('visibilitychange',()=>{if(!document.hidden)V.refresh();});
// ---------- the settings card (settings screen and the pause options) ----------
V.card=function(rerender){
  const re=()=>{rerender&&rerender();};
  const n=lib.length;
  const mute=h('button',{class:'btn'+(ADB.snd.muted?' on':''),'aria-pressed':!!ADB.snd.muted,onclick:()=>{ADB.snd.setMute(!ADB.snd.muted);re();}},ADB.snd.muted?'🔇 ミュート中(タップで解除)':'🔊 すべての音をミュートする');
  const info=h('div',{class:'mut'},n?`ボイス ${n} 本を読み込み済み。ファイルが追加されると自動で反映されます。`:'ボイスはまだありません(voice フォルダが空か、このバージョンに含まれていません)。');
  const reload=h('button',{class:'btn sm',onclick:async()=>{const before=lib.length;misses=0;const c=await V.refresh(true);ADB.toast(c===before?`ボイス ${c} 本(変化なし)`:`ボイスを再読み込みしました: ${before} → ${c} 本`);re();}},'ボイスを再読み込み');
  const test=h('button',{class:'btn sm',onclick:()=>{V.stop();const a=L('lumi','モード選択').concat(L('lumi','ゲーム起動'));if(!a.length){ADB.toast('ボイスがありません');return;}if(!audible()){ADB.toast(ADB.snd.muted?'ミュート中です':'ボイスがオフ/音量0です');return;}say(a,{pr:3,ignoreGap:true});}},'ボイスを試す');
  return h('div',{class:'col voicecard'},h('h3',null,'ボイス(キャラクターの声)'),mute,
    ADB.seg('ボイス',[{v:true,t:'オン'},{v:false,t:'オフ'}],on(),v=>{store.set('voiceOn',v);V.sync();re();},true),
    h('div',{class:'field'},h('label',null,'ボイスの音量'),h('input',{type:'range',min:'0',max:'1',step:'0.05',value:String(vol()),'aria-label':'ボイスの音量',style:{width:'100%'},oninput:e=>{store.set('voiceVol',+e.target.value);V.sync();}})),
    ADB.seg('しゃべる量(うるさいときは減らせます)',[{v:'many',t:'多め'},{v:'normal',t:'ふつう'},{v:'few',t:'少なめ'},{v:'title',t:'タイトルだけ'}],freq(),v=>{store.set('voiceFreq',v);re();},true),
    ADB.seg('タイトルコール',[{v:true,t:'あり'},{v:false,t:'なし'}],store.get('voiceTitle',true)!==false,v=>{store.set('voiceTitle',v);re();},true),
    h('div',{class:'row'},test,reload),info);};
V.stats=()=>({lines:lib.length,v:libV,active:active.size});
})(window);
