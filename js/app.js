(function(G){
const ADB=G.ADB,h=ADB.h,store=ADB.store;
const root=document.getElementById('app');
const MODS=ADB.mods;                                    // id -> engine (filled by ADB.registerGame)
const GD=id=>ADB.GAMES[id]||{};                         // game definition
const isRT=g=>GD(g).flavour==='rt';                     // real-time game (runs inside app.fc)
const stOf=(r,g)=>r.stats[g]||(r.stats[g]={w:[0,0],d:0});
const newStats=()=>{const o={};ADB.ALL_GAME_IDS.forEach(g=>{o[g]={w:[0,0],d:0};});return o;};
// ---- 通算戦績 is kept in this browser until the player presses "勝敗をリセット" ----
// Tiny on purpose: only [wins P1, wins P2, draws] for the games that were played (no replays, no move lists), saved once per finished match.
// Scopes: "npc" (vs the CPU) and "local" (two players on one device). Story matches and online matches are not carried over (the opponent is different every time).
const STATKEY='stats';
const statScope=()=>app.story?null:(app.mode==='npc'||app.mode==='local')?app.mode:null;
const cleanN=x=>Math.max(0,Math.min(99999,x|0));
function loadStats(scope){const o=newStats();if(!scope)return o;
  const j=store.get(STATKEY,null),t=j&&typeof j==='object'?j[scope]:null;
  if(t&&typeof t==='object')for(const g of ADB.ALL_GAME_IDS){const a=t[g];if(Array.isArray(a))o[g]={w:[cleanN(a[0]),cleanN(a[1])],d:cleanN(a[2])};}
  return o;}
function saveStats(){const sc=statScope(),r=app.room;if(!sc||!r)return;
  const j=store.get(STATKEY,null),all=j&&typeof j==='object'?j:{},t={};
  for(const g in r.stats){const s=r.stats[g];if(s&&(s.w[0]||s.w[1]||s.d))t[g]=[s.w[0],s.w[1],s.d];}
  if(Object.keys(t).length)all[sc]=t;else delete all[sc];
  store.set(STATKEY,all);}
const UI=()=>ADB.ui;
const DIFF=[{v:'easy',t:'易'},{v:'normal',t:'普通'},{v:'hard',t:'難'}];
const app=G.__adb=window.__adb={screen:'title',mode:null,role:null,net:null,netState:'none',room:null,match:null,fc:null,fcEl:null,skillFlash:[0,0],coverFor:-1,graceT:null,connModal:null,hist:[]};
const myName=()=>store.get('name','')||'Player 1';
const isOnline=()=>app.mode==='online';
const seatMe=()=>isOnline()?(app.role==='host'?0:1):0;
const isAuth=()=>!isOnline()||app.role==='host';
const gname=id=>ADB.GAMES[id]?ADB.GAMES[id].name:'';
function newRoom(){return{id:ADB.uid(),gameId:null,rules:{},bo:1,level:Math.max(1,Math.min(10,store.get('level',5)|0||5)),phase:'games',players:[{id:ADB.uid(),name:myName(),char:store.get('char','chrono'),ready:false,ctl:'human'},
  {id:ADB.uid(),name:'CPU',char:'gear',ready:true,ctl:'npc'}],stats:newStats(),series:null,result:null,gameNo:0};}
function resetReady(){const r=app.room;r.players.forEach((p,i)=>{p.ready=(p.ctl!=='human'||(!isOnline()&&true))?true:false;});if(isOnline())r.players.forEach(p=>p.ready=false);}
function pushRoom(){if(isOnline()&&app.role==='host'&&app.net)app.net.send({t:'room',room:app.room});render();}
function go(s){app.screen=s;render();}
// ---------- sync screen from room phase (online guest) ----------
function syncScreen(){const r=app.room;if(!r)return;
  if(isOnline()&&app.role==='guest'){const map={games:'lobby',setup:'setup',play:'play',result:'result'};
    if(['lobby','setup','play','result'].includes(app.screen)||app.screen==='mode'){if(r.phase==='play'&&!app.match&&!app.fc){return;}app.screen=map[r.phase];}}
  render();}
// ---------- render ----------
let lastScreen=null;
// keep the phone screen awake during a match (ignored where the Wake Lock API is missing)
let wakeLock=null;
async function wakeScreen(on){try{
  if(on&&!wakeLock&&navigator.wakeLock&&!document.hidden){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null;});}
  else if(!on&&wakeLock){const w=wakeLock;wakeLock=null;await w.release();}
}catch(e){wakeLock=null;}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&app.screen==='play')wakeScreen(true);});
ADB.i18n.onChange=()=>{try{render();}catch(e){}};
function render(force){
  ADB.snd.scene(sceneFor());wakeScreen(app.screen==='play');
  if(app.screen==='play'&&app.fc&&!force&&app.fcEl&&root.contains(app.fcEl))return;
  root.replaceChildren();document.querySelectorAll('.netpanel,.cover').forEach(e=>e.remove());   // a "pass the device" cover never outlives its screen
  const f=SCREENS[app.screen];if(f)root.append(f());
  if(lastScreen!==app.screen){lastScreen=app.screen;window.scrollTo(0,0);if(ADB.voice){ADB.voice.stop();ADB.voice.screen(app.screen);}}   // the line of the old screen is cut off at once   // a new screen starts at the top (phones keep the old scroll position otherwise)
  if(isOnline()&&['lobby','setup','result','play'].includes(app.screen))document.body.append(netPanel());
  fitPlay();
  if(app.screen==='lobby')setTimeout(announceNewGames,350);
}
// "new mini-games were added!": shown once for every game that opened since the player last saw the selection screen
function announceNewGames(){if(app.screen!=='lobby'||!ADB.meta||document.querySelector('.modal .newgames'))return;const n=ADB.meta.takeNew();if(!n.length)return;
  ADB.snd.play('mana');let m;const GD2=g=>ADB.GAMES[g]||{};
  const box=h('div',{class:'col newgames'},h('h3',null,'🎉 新しいミニゲームが追加されました!'),
    ...n.map(({g,src,lv})=>h('div',{class:'ng'},h('div',{class:'pv'},gamePreview(g)),h('div',{class:'col',style:{gap:'2px'}},h('b',null,GD2(g).name||g),h('div',{class:'mut'},GD2(g).desc||''),
      h('div',{class:'gold'},src==='level'?`レベルアップで解放(Lv.${lv||'?'} 到達)`:src==='online'?'オンラインで勝って解放':'ストーリーで勝って解放')))),
    h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:()=>m.remove()},'OK')));
  m=ADB.modal(box);}
// games whose board must fit the window without a page scroll: the centre column is scaled down (CSS zoom) just enough
const FIT_GAMES=['janken'];
function fitPlay(){const col=document.querySelector('.play > .center-col');if(!col)return;col.style.zoom='';
  if(app.screen!=='play'||!app.room||!FIT_GAMES.includes(app.room.gameId))return;
  const de=document.documentElement;let z=1;
  for(let k=0;k<3;k++){const ov=de.scrollHeight-window.innerHeight;if(ov<=1)break;const ch=col.getBoundingClientRect().height;if(ch<50)break;z=Math.max(.5,z*(ch-ov-2)/ch);col.style.zoom=z.toFixed(3);}}
addEventListener('resize',()=>{try{fitPlay();}catch(e){}});
// ---------- screens ----------
const SCREENS={};
const back=(to,label)=>h('button',{class:'btn sm',onclick:()=>{ADB.snd.play('click');to();}},label||'← 戻る');
SCREENS.title=()=>h('div',{class:'col title'},
  ADB.i18n.button('langtop'),
  h('div',{class:'brand'},'ARCANA DUEL BOX / v'+ADB.VERSION),
  h('div',{class:'hero'},['chrono','nox','gear','sion','lumi'].map(c=>{const im=h('img',{src:ADB.img(c,'normal'),alt:ADB.CHARS[c].name});if(c==='lumi')im.addEventListener('click',()=>ADB.meta.lumiTap());return im;})),
  h('h1',null,'ARCANA DUEL BOX'),h('div',{class:'gold'},'アルカナ・デュエル・ボックス'),h('div',{class:'mut'},'魔導・機械・戦術を巡る、2人対戦ミニゲーム集'),
  h('div',{class:'menu'},app.newVer?h('button',{class:'btn pri',onclick:doUpdate},`🔄 新しいバージョン ${app.newVer.version} に更新`):null,app.newRel?h('button',{class:'btn pri',onclick:()=>window.open(app.newRel.url,'_blank')},`⬇ ${REL_NAME[relKind()]}の新バージョン ${app.newRel.version} をダウンロード`):null,h('button',{class:'btn pri',onclick:()=>{ADB.snd.play('click');if(!store.get('name','')){askName(()=>go('mode'));}else go('mode');}},'スタート'),
    ADB.meta.chip(()=>{ADB.snd.play('click');go('achv');}),
    h('button',{class:'btn',onclick:()=>{ADB.snd.play('click');go('intro');}},'キャラクター紹介'),
    h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn grow',onclick:()=>go('howto')},'遊び方'),h('button',{class:'btn grow',onclick:()=>go('settings')},'設定'),h('button',{class:'btn grow',onclick:()=>go('credits')},'クレジット'))));
function askName(then){const inp=h('input',{type:'text',maxlength:'20',value:'Player 1','aria-label':'表示名'});
  const m=ADB.modal(h('div',{class:'col'},h('h3',null,'表示名を決めてください'),h('div',{class:'mut'},'1〜20文字。対戦相手にも表示されます。あとから設定で変更できます。'),inp,
    h('button',{class:'btn pri',onclick:()=>{const n=cleanName(inp.value)||'Player 1';store.set('name',n);m.remove();then();}},'決定')));setTimeout(()=>inp.select(),50);}
const cleanName=v=>String(v||'').replace(/[\u0000-\u001f]/g,'').trim().slice(0,20);
SCREENS.settings=()=>{const inp=h('input',{type:'text',maxlength:'20',value:myName()});
  const sl=(k,val)=>h('input',{type:'range',min:'0',max:'1',step:'0.05',value:String(val),'aria-label':k==='bgm'?'BGMの音量':'効果音の音量',style:{width:'100%'},oninput:e=>{ADB.snd.setVol(k,+e.target.value);},onchange:()=>{if(k==='se')ADB.snd.play('place');}});
  return h('div',{class:'col'},h('div',{class:'topbar'},back(()=>go('title')),h('h2',null,'設定')),
    h('div',{class:'card col'},h('div',{class:'field'},h('label',null,'プレイヤー表示名(この端末に保存)'),inp),
      ADB.seg('石の動く速さ(ルーン・ハーベスト)',[{v:1.6,t:'ゆっくり'},{v:1,t:'ふつう'},{v:0.6,t:'はやい'}],+store.get('animSpeed',1),v=>{store.set('animSpeed',v);render();},true),
      ADB.seg('先攻・後攻の決め方(CPU戦)',[{v:'ask',t:'毎回選ぶ'},{v:'janken',t:'いつもじゃんけん'},{v:'self',t:'いつも自分で'}],store.get('firstMode','ask'),v=>{store.set('firstMode',v);render();},true),
      h('div',{class:'field'},h('label',null,'BGMの音量'),sl('bgm',ADB.snd.vb)),h('div',{class:'field'},h('label',null,'効果音(SE)の音量'),sl('se',ADB.snd.vs)),
      h('div',{class:'row'},h('button',{class:'btn sm',onclick:()=>{ADB.snd.play('place');ADB.snd.play('flip',0,.15);ADB.snd.play('connect',2,.45);}},'効果音を試す'),h('span',{class:'mut'},'音はこの端末だけに保存されます。画面右上の🔊でもオン/オフできます。')),
      h('button',{class:'btn pri',onclick:()=>{const n=cleanName(inp.value);if(!n){ADB.toast('表示名を入力してください');return;}store.set('name',n);ADB.snd.play('place');ADB.toast('保存しました');}},'表示名を保存')),
    ADB.ui.kit.settingsCard(()=>render()),
    h('div',{class:'card col'},ADB.voice.card(()=>render())),
    h('div',{class:'card col'},h('div',{class:'field'},h('label',{'data-notr':''},'Language / 言語'),h('div',{class:'row'},ADB.i18n.button('')),h('div',{class:'mut'},'表示言語を切り替えます(ボイスは日本語のままです)。'))),installCard());};
// ---------- install as an app (PWA) ----------
const isStandalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true;}catch(e){return false;}};
const isIOS=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isAndroidApp=()=>/ArcanaDuelApp\/android/.test(navigator.userAgent);   // the APK (android/MainActivity.java): files are inside the app
const isWeb=()=>(location.protocol==='http:'||location.protocol==='https:')&&!isAndroidApp();
const secureCtx=()=>window.isSecureContext===true;
function installCard(){
  let body;
  if(isAndroidApp())body=[h('div',{class:'banner'},'Androidアプリ版を使っています')];
  else if(!isWeb())body=[h('div',{class:'mut'},'いま開いているのはファイル版(または配布版アプリ)です。スマホにインストールするには、公開されたWebページ(https)から開いてください。')];
  else if(isStandalone())body=[h('div',{class:'banner'},'アプリとして起動中です(インストール済み)')];
  else if(app.installEv)body=[h('div',{class:'mut'},'ホーム画面にアイコンを追加して、全画面のアプリとして起動できます。オフラインでも遊べます(オンライン対戦を除く)。'),
    h('button',{class:'btn pri',onclick:async()=>{const e=app.installEv;app.installEv=null;try{e.prompt();const r=await e.userChoice;ADB.toast(r&&r.outcome==='accepted'?'インストールしました':'キャンセルしました');}catch(x){}render();}},'📲 アプリとしてインストール')];
  else if(isIOS())body=[h('div',{class:'mut'},'iPhone / iPad は Safari で開き、画面下(または上)の共有ボタン □↑ →「ホーム画面に追加」を選ぶとインストールできます。(Chrome など他のブラウザでは追加できないことがあります)')];
  else if(!secureCtx())body=[h('div',{class:'mut'},'このページは http で開かれているため、アプリとしてのインストールはできません(ブラウザの「ホーム画面に追加」でショートカットは作れます)。インストールするには https で公開されたURLから開いてください。')];
  else body=[h('div',{class:'mut'},'ブラウザのメニュー(︙ や ⋯)から「アプリをインストール」または「ホーム画面に追加」を選んでください。表示されない場合は、ページを開き直してしばらくしてからお試しください。')];
  return h('div',{class:'card col install-card'},h('h3',null,'スマホ・PCにインストール'),...body,
    h('div',{class:'mut'},`バージョン ${ADB.VERSION}。PCとスマホで対戦するときは、どちらも同じバージョンにしてください。`),
    relKind()?h('div',{class:'row'},h('button',{class:'btn sm',onclick:()=>checkReleaseUpdate(true)},`🔄 ${REL_NAME[relKind()]}の更新を確認`),app.newRel?h('button',{class:'btn sm pri',onclick:()=>window.open(app.newRel.url,'_blank')},`${app.newRel.version} をダウンロード`):null):isWeb()?h('div',{class:'row'},h('button',{class:'btn sm',onclick:()=>checkUpdate(true)},'🔄 更新を確認'),app.newVer?h('button',{class:'btn sm pri',onclick:doUpdate},`${app.newVer.version} に更新する`):null):null);}
// ---------- updates (web / installed version): version.json on the server says which build is newest ----------
async function fetchLatest(){try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return null;const j=await r.json();return j&&Number.isInteger(j.build)&&j.version?j:null;}catch(e){return null;}}
let lastUpdChk=0;
async function checkUpdate(manual){if(!isWeb())return;lastUpdChk=Date.now();const j=await fetchLatest();
  if(!j){if(manual)ADB.toast('更新を確認できませんでした(オフラインかもしれません)');return;}
  if(j.build>ADB.BUILD){app.newVer=j;if(app.screen==='title'||app.screen==='settings')render();ADB.toast(`新しいバージョン ${j.version} があります`);}
  else{app.newVer=null;if(manual){ADB.toast(`最新のバージョンです(${ADB.VERSION})`);if(app.screen==='settings')render();}}}
// The installed versions (PC exe / Android APK) look at the releases of the download project (ADB.REPO): tags pc-vX / android-vX with
// "build N" in the release name. Each looks only at its own kind, so the two can be updated at different times. Downloaded by hand.
const isElectron=()=>location.protocol==='file:'&&/Electron/i.test(navigator.userAgent);
const relKind=()=>isElectron()?'pc':isAndroidApp()?'android':null;
const REL_NAME={pc:'PC版',android:'Android版'};
async function checkReleaseUpdate(manual){const kind=relKind();if(!kind||!ADB.REPO)return;lastUpdChk=Date.now();
  try{const r=await fetch('https://api.github.com/repos/'+ADB.REPO+'/releases?per_page=30',{cache:'no-store'});if(!r.ok)throw new Error('http '+r.status);
    const best=(await r.json()).filter(x=>!x.draft&&!x.prerelease&&String(x.tag_name||'').startsWith(kind+'-v'))
      .map(x=>({b:+((/build\s*(\d+)/i.exec(x.name||'')||[])[1]||0),version:String(x.tag_name).slice(kind.length+2),url:x.html_url})).sort((a,b)=>b.b-a.b)[0];
    if(best&&best.b>ADB.BUILD){app.newRel=best;if(app.screen==='title'||app.screen==='settings')render();ADB.toast(`${REL_NAME[kind]}の新しいバージョン ${best.version} があります`);}
    else{app.newRel=null;if(manual){ADB.toast(`最新のバージョンです(${ADB.VERSION})`);if(app.screen==='settings')render();}}
  }catch(e){if(manual)ADB.toast('更新を確認できませんでした(オフラインかもしれません)');}}
// the Android back button (MainActivity calls this): true = handled inside the game, false = leave the app
window.__adbBack=function(){
  const m=[...document.querySelectorAll('.modal:not(.firstmodal)')].pop();
  if(app.screen==='play'){openPause();return true;}
  if(m){m.remove();if(app.connModal===m)app.connModal=null;return true;}
  const b=document.querySelector('.topbar button');if(app.screen!=='title'&&b){b.click();return true;}
  return false;};
async function doUpdate(){
  if(app.screen==='play'||(app.net&&app.netState==='connected')){if(!confirm(ADB.t('対戦中・接続中です。更新すると接続が切れます。更新しますか?')))return;}
  ADB.toast('更新しています…');
  try{const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();
    if(reg){await reg.update();const w=reg.installing||reg.waiting;
      if(w&&w.state!=='activated')await new Promise(res=>{const tm=setTimeout(res,15000);w.addEventListener('statechange',()=>{if(w.state==='activated'){clearTimeout(tm);res();}});});}
  }catch(e){}
  location.reload();}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();app.installEv=e;if(app.screen==='settings')render();});
window.addEventListener('appinstalled',()=>{app.installEv=null;ADB.toast('インストールしました');if(app.screen==='settings')render();});
SCREENS.credits=()=>{ADB.meta.creditsSeen();const sec=(t,items)=>h('div',{class:'cr-sec'},h('div',{class:'cr-h'},t),items.map(x=>h('div',{class:'cr-i'},x)));
  return h('div',{class:'col'},h('div',{class:'topbar'},h('span'),h('h2',null,'クレジット'),h('span')),
    h('div',{class:'card col center cr'},h('div',{class:'brand'},'ARCANA DUEL BOX'),
      sec('制作者',['千野羅樹夢']),sec('使用AI',['Claude AI(コード生成)','GEMINI(企画相談)','Chat GPT(画像生成)','ElevenLabs(ボイス生成)']),sec('テストプレイヤー',['射矢　カルマ'])),
    h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:()=>{ADB.snd.play('click');go('title');}},'タイトルに戻る')));};
SCREENS.howto=()=>{let tab=ADB.GAME_IDS[0];const body=h('div');
  const draw=()=>{const gd=GD(tab);body.replaceChildren(h('div',{class:'row'},ADB.GAME_IDS.map(g=>h('button',{class:'btn sm'+(tab===g?' on':''),onclick:()=>{tab=g;draw();}},ADB.GAMES[g].name))),
    h('div',{class:'card col',style:{marginTop:'8px'}},(gd.howto||[]).map(t=>h('div',null,t)),ADB.ui[tab]&&ADB.ui[tab].guide?h('button',{class:'btn sm',style:{alignSelf:'flex-start'},onclick:()=>ADB.ui[tab].guide()},'ⓘ 石とルールの説明を開く'):null,
      h('div',{class:'mut'},'固有スキル:'),ADB.CHAR_IDS.map(c=>{const sk=ADB.skillOf(c,tab);return h('div',null,h('span',{class:'dot',style:{background:ADB.CHARS[c].color}}),`${ADB.CHARS[c].name}「${sk[0]}」${sk[1]}`);})));};
  draw();
  return h('div',{class:'col'},h('div',{class:'topbar'},back(()=>go('title')),h('h2',null,'遊び方')),
    h('div',{class:'lumi'},ADB.portrait('lumi','explain'),h('div',{class:'bubble'},`ようこそ! ${ADB.GAME_IDS.length}つのミニゲームを、CPU・オンライン・ローカルで遊べます。ルールを選んで確認してくださいね。`)),body);};
function startMode(m){app.mode=m;app.role=null;if(m==='online'){closeNet();app.role='host';}
  app.room=newRoom();const r=app.room;r.stats=loadStats(m==='npc'||m==='local'?m:null);   // the saved win/loss record comes back
  if(m==='npc'){r.players[1]={id:ADB.uid(),name:'CPU',char:'gear',ready:true,ctl:'npc'};}
  else if(m==='local'){r.players[0].name=myName();r.players[1]={id:ADB.uid(),name:'Player 2',char:'nox',ready:true,ctl:'local'};}
  else{r.players[1]={id:ADB.uid(),name:'(未接続)',char:'nox',ready:false,ctl:'remote'};}
  go('lobby');}
// ---------- mode select: hovering (or focusing / tapping) a mode shows a looping preview of that kind of match underneath ----------
let pvFrames=null;
function pvBuild(){if(pvFrames)return pvFrames;
  try{const R=ADB.rune;let s=R.init({...R.defaults(),N:5,K:3,skills:false},777,0,['chrono','gear']);const fr=[s];
    for(let i=0;i<9&&!s.over;i++){const a=R.ai(s,3);const r=R.apply(s,a);if(r.err)break;s=r.s;fr.push(s);}
    pvFrames=fr;}catch(e){console.warn('preview failed',e);pvFrames=[];}
  return pvFrames;}
function modePreview(m){
  const fr=pvBuild();const me=store.get('name','')||'Player 1',char=store.get('char','chrono'),lv=Math.max(1,Math.min(10,store.get('level',5)|0||5));
  const info={npc:{title:'CPUとの勝負',chip:'CPU Lv.'+lv,opp:'CPU',oc:'gear',note:'1人でCPUと対戦します。強さ(Lv.1〜10)は、ミニゲームの選択画面で変えられます。'},
    story:{title:'ストーリー(勝ち抜き戦)',chip:'4段階',opp:'CPU',oc:'nox',note:'ほかの3キャラと、ランダムな順番で勝ち抜き戦。勝ってミニゲームを解放しましょう。'},
    online:{title:'ほかのプレイヤーと勝負',chip:'● 接続中(P2P)',opp:'相手のプレイヤー',oc:'nox',note:'招待コード/リンクで友だちとつなぎ、それぞれの端末で対戦します。先攻・後攻はじゃんけんで決めます。'},
    local:{title:'ローカル',chip:'1台で2人分',opp:'Player 2',oc:'nox',note:'1台の端末で、両方のプレイヤーを交代で操作します(練習用・ひとり二役)。'}}[m];
  const stage=h('div',{class:'pvstage'}),cap=h('div',{class:'pvcap'});let i=0,tm=null;
  const players=[{name:me,char},{name:info.opp,char:info.oc}];
  const show=k=>{if(!fr.length){stage.replaceChildren(h('div',{class:'mut'},'(プレビューを表示できませんでした)'));return;}
    i=k%fr.length;const st=fr[i];
    try{const out=ADB.ui.rune.render({s:st,vs:0,act:-1,submit(){},refresh(){},players,replay:true});stage.replaceChildren(out.el);}catch(e){stage.replaceChildren(h('div',{class:'mut'},'(プレビュー)'));}
    cap.textContent=st.over?'決着!':(st.turn===0?'あなたの番です':(m==='local'?'Player 2 の番です':info.opp+(m==='npc'?'が考えています…':'の番です')));};
  const top=h('div',{class:'pvtop'},h('img',{src:ADB.img(char,'normal'),alt:''}),h('b',null,me),h('span',{class:'pvvs'},'VS'),h('b',null,info.opp),h('img',{src:ADB.img(info.oc,'normal'),alt:''}),h('span',{class:'pvchip'},info.chip));
  const el=h('div',{class:'modepv card col','aria-live':'polite'},h('div',{class:'pvhead'},h('b',null,info.title),h('span',{class:'mut'},'  ←  この種類の対戦画面(イメージ)')),
    h('div',{class:'pvscreen'},top,stage,cap),h('div',{class:'mut'},info.note));
  show(0);tm=setInterval(()=>{if(!el.isConnected){clearInterval(tm);return;}show(i+1);},1900);
  return el;}
SCREENS.mode=()=>{let sel=app.pvMode||'npc';const holder=h('div');
  const touch=(()=>{try{return matchMedia('(hover: none)').matches;}catch(e){return false;}})();
  const setPv=m=>{sel=m;app.pvMode=m;holder.replaceChildren(modePreview(m));[...cardsEl.children].forEach(c=>c.classList.toggle('sel',c.dataset.m===m));startBtn.textContent=({story:'ストーリー',npc:'CPUとの勝負',online:'ほかのプレイヤーと勝負',local:'ローカル'}[m])+' を始める';};
  const pick=m=>{ADB.snd.play('click');if(m==='story')go('story');else startMode(m);};
  const mc=(t,d,m)=>h('div',{class:'card modecard','data-m':m,role:'button',tabindex:'0',
    onmouseenter:()=>{if(!touch)setPv(m);},onfocus:()=>{if(!touch)setPv(m);},
    onclick:()=>pick(m),
    onkeydown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(m);}}},h('h3',null,t),h('div',{class:'mut'},d));
  const cardsEl=h('div',{class:'cards'},mc('ストーリー','4人と勝ち抜き戦。クリアでミニゲーム解放','story'),mc('CPUとの勝負','1人でCPUと対戦(ネット接続不要)','npc'),mc('ほかのプレイヤーと勝負','オンライン1対1(P2P直接通信)','online'),mc('ローカル','1台で両側を操作(ひとり二役・練習用)','local'));
  const startBtn=h('button',{class:'btn pri',onclick:()=>pick(sel)},'');
  const out=h('div',{class:'col'},h('div',{class:'topbar'},back(()=>go('title')),h('h2',null,'どのモードで遊ぶか')),cardsEl,
    h('div',{class:'mut center'},touch?'モードをタップすると、そのモードで始まります。(PCでは、カーソルを合わせると下にプレビューが出ます)':'モードにカーソルを合わせると、下にその対戦画面のプレビューが出ます。クリックで始まります。'),holder,
    h('div',{class:'row',style:{justifyContent:'center'}},startBtn));
  setPv(sel);return out;};
function statLine(gid){const st=stOf(app.room,gid);return `${st.w[0]}勝 ${st.w[1]}敗 ${st.d}分`;}
// ---------- selection screen: genre tabs, cards (name / en / desc / control icon / NEW), slideshow underneath ----------
const GENRE_NAME={puzzle:'パズル・思考',action:'アクション',board:'ボード・心理戦'};
function gamePreview(g){const d=GD(g);if(d.preview){try{return d.preview();}catch(e){}}return h('div',{style:{fontSize:'30px'}},d.glyph||'✦');}
SCREENS.lobby=()=>{const r=app.room,online=isOnline(),guest=online&&app.role==='guest',connected=online?app.netState==='connected':true;
  const can=!guest&&connected;
  const total=ADB.ALL_GAME_IDS.reduce((a,g)=>{const st=stOf(r,g);return[a[0]+st.w[0],a[1]+st.w[1],a[2]+st.d];},[0,0,0]);
  const ids=ADB.GAME_IDS;const tabsOn=ids.length>4;
  const tabOf=t=>ids.filter(g=>t==='all'||(t==='classic'?GD(g).classic:GD(g).genre===t)).map((g,i)=>({g,i,o:ADB.meta.isOpen(g)?0:1})).sort((a,b)=>a.o-b.o||a.i-b.i).map(x=>x.g);   // unlocked games first, locked ones after them (otherwise the original order)
  if(!tabsOn||!tabOf(app.lobbyTab||'all').length)app.lobbyTab='all';
  const tab=app.lobbyTab||'all';const shown=tabOf(tab);
  let sel=app.lobbySel&&shown.includes(app.lobbySel)?app.lobbySel:shown[0];app.lobbySel=sel;
  const slideHolder=h('div');
  const slideBox=g=>h('div',{class:'card slidecard'},h('div',{class:'row'},h('b',null,`「${GD(g).name}」の遊び方`),h('span',{class:'mut'},'(カードの「📖 遊び方を見る」で切り替わります。実際の画面が自動で切り替わります/◀▶で送れます)')),ADB.slideshow(g),
    h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',disabled:!can||GD(g).implemented===false||!ADB.meta.isOpen(g),onclick:()=>hostSetGame(g)},ADB.meta.isOpen(g)?'このゲームで遊ぶ':ADB.meta.lockShort(g))));
  // with many games the slides sit below the cards: bring them into view when another card is picked (as little scrolling as needed)
  const showSlides=()=>{try{slideHolder.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}catch(e){}};
  const list=h('div',{class:'cards glist'},shown.map(g=>{const d=GD(g);const pend=d.implemented===false;const lock=!ADB.meta.isOpen(g);
    const pickSlides=()=>{if(ADB.voice)ADB.voice.stop();if(app.lobbySel===g){showSlides();return;}app.lobbySel=g;[...list.children].forEach(c=>c.classList.toggle('sel',c.dataset.g===g));slideHolder.replaceChildren(slideBox(g));showSlides();
        const im=slideHolder.querySelector('img');if(im&&!im.complete)im.addEventListener('load',showSlides,{once:true});else setTimeout(showSlides,300);   // the picture makes the box taller
        ADB.snd.play('click');};
    return h('div',{class:'card gamecard'+(g===sel?' sel':'')+(lock?' locked':''),'data-g':g,style:{'--gc':d.color||'var(--line)'},onclick:e=>{if(e.target.closest('button'))return;pickSlides();}},
      h('div',{class:'corner'},d.isNew?h('span',{class:'badge new'},'NEW'):null,d.enabled===false?h('span',{class:'badge dev'},'DEV'):null),
      h('h3',null,d.name),h('div',{class:'en'},d.en),h('div',{class:'gdesc'},d.desc),h('div',{class:'pv'},gamePreview(g)),
      h('div',{class:'gmeta'},h('span',{class:'badge ctl',title:d.control==='keyboard'?'キーボードだけで遊びます':'マウス/タップだけで遊びます'},d.control==='keyboard'?'⌨ キーボード':'🖱 マウス/タップ'),GENRE_NAME[d.genre]?h('span',{class:'badge gen'},({puzzle:'🧩 ',action:'⚡ ',board:'♟ '}[d.genre]||'')+GENRE_NAME[d.genre]):null),
      h('div',{class:'mut'},lock?ADB.meta.lockHint(g):'戦績:'+statLine(g)),
      h('div',{class:'gbtns'},h('button',{type:'button',class:'btn sm gbtn-how',onclick:pickSlides},'📖 遊び方を見る'),
        h('button',{class:'btn pri',disabled:!can||pend||lock,onclick:()=>hostSetGame(g)},pend?'準備中':lock?ADB.meta.lockShort(g):'▶ 遊ぶ')));}));
  slideHolder.append(slideBox(sel));
  const tabsEl=tabsOn?h('div',{class:'gtabs',role:'tablist','aria-label':'ジャンル'},ADB.GENRES.filter(t=>tabOf(t.id).length).map(t=>h('button',{class:'btn sm'+(tab===t.id?' on':''),role:'tab','aria-selected':tab===t.id,onclick:()=>{ADB.snd.play('click');app.lobbyTab=t.id;render();}},t.name,h('span',{class:'gcount'},String(tabOf(t.id).length))))):null;
  return h('div',{class:'col'},h('div',{class:'topbar'},back(()=>{closeNet();go('mode');}),h('h2',null,'ミニゲームを選択'),h('span',{class:'mut'},{npc:'CPUとの勝負',online:'ほかのプレイヤーと勝負',local:'ローカル'}[app.mode])),
    online&&!connected?h('div',{class:'banner'},'右下の「対戦相手を接続」から、ホスト/参加を選んで接続してください。'):null,
    guest&&connected?h('div',{class:'banner'},'ホストがミニゲームを選びます。しばらくお待ちください。'):null,
    app.mode==='npc'?h('div',{class:'row'},lvButton()):null,
    tabsEl,list,slideHolder,
    h('div',{class:'card row'},h('div',{class:'grow'},h('b',null,'種目選択'),h('div',{class:'mut'},`手動:上の${ids.length}種から選択 / ランダム:${ids.length}種から等確率で抽選(各1/${ids.length})`)),
      h('button',{class:'btn',disabled:!can,onclick:()=>startRoulette()},'🎰 ランダム抽選')),
    h('div',{class:'card'},h('b',null,'通算戦績'),h('div',{class:'mut'},`${r.players[0].name} ${total[0]}勝 / ${r.players[1].name} ${total[1]}勝 / 引き分け ${total[2]}`),
      h('button',{class:'btn sm',style:{marginTop:'6px'},disabled:guest,onclick:resetStats},'勝敗をリセット(ホストのみ)')),
    h('div',{style:{height:'90px'}}));};
function resetStats(){const m=ADB.modal(h('div',{class:'col'},h('h3',null,'通算戦績をリセットしますか?'),h('div',{class:'mut'},'すべての種目の勝敗が0に戻ります(保存されている記録も消えます)。接続・名前・設定・レベル・実績は維持されます。'),
  h('div',{class:'row'},h('button',{class:'btn pri',onclick:()=>{ADB.ALL_GAME_IDS.forEach(g=>app.room.stats[g]={w:[0,0],d:0});saveStats();m.remove();pushRoom();ADB.toast('戦績をリセットしました');}},'リセットする'),h('button',{class:'btn',onclick:()=>m.remove()},'キャンセル'))));}
function hostSetGame(g,rand){if(ADB.voice)ADB.voice.stop();const r=app.room;if(!ADB.meta.isOpen(g)){ADB.toast('このゲームは、'+ADB.meta.lockHint(g));return;}r.gameId=g;r.rules=ADB.defaultRules(g);app.lobbySel=g;r.phase='setup';resetReady();ADB.snd.play('click');if(rand)ADB.toast('抽選結果:'+gname(g));app.screen='setup';pushRoom();}
const charPicker=(sel,on,ed)=>h('div',{class:'charpick'},ADB.CHAR_IDS.map(c=>h('div',{class:'charcard'+(sel===c?' sel':''),role:'button',tabindex:ed?'0':'-1','aria-pressed':sel===c,onclick:()=>{if(ed)on(c);},style:{opacity:ed?1:.7}},
  h('img',{src:ADB.img(c,'normal'),alt:'',style:{width:'100%',height:'96px',objectFit:'cover',objectPosition:'50% 6%',display:'block'}}),h('div',null,ADB.CHARS[c].name))));
SCREENS.setup=()=>{const r=app.room,g=r.gameId,online=isOnline(),guest=online&&app.role==='guest',me=seatMe(),connected=online?app.netState==='connected':true;
  const ui=ADB.ui[g];const ed=!guest;
  const onRules=patch=>{Object.assign(r.rules,patch);const nr=GD(g).normalizeRules;if(nr)nr(r.rules);resetReady();pushRoom();};
  const rules=ui.setup?ui.setup(r.rules,ed,onRules):ADB.ui.kit.rulesUI(GD(g),r.rules,ed,onRules);
  const seatCard=i=>{const p=r.players[i];const editable=!online?true:i===me;const inp=h('input',{type:'text',maxlength:'20',value:p.name,disabled:!editable,'aria-label':`P${i+1}の表示名`});
    const commit=()=>{const n=cleanName(inp.value)||(i===0?'Player 1':'Player 2');if(n!==p.name)setProfile(i,{name:n});};inp.addEventListener('change',commit);
    return h('div',{class:'card col'},h('div',{class:'row'},h('b',null,`P${i+1}`),h('span',{class:'mut'},p.ctl==='npc'?'CPU':online&&i===me?'あなた':p.ctl==='remote'?(connected?'接続中の相手':'未接続'):p.ctl==='local'?'同じ端末':i===me?'あなた':''),
      online&&p.ready?h('span',{class:'gold'},'READY ✓'):null),
      h('div',{class:'field'},h('label',null,'表示名(相手にも表示)'),inp),charPicker(p.char,c=>setProfile(i,{char:c}),editable),
      h('div',{class:'mut'},`キャラ:${ADB.CHARS[p.char].name}(${ADB.CHARS[p.char].role}) / スキル「${ADB.skillOf(p.char,g)[0]}」`));};
  const boSel=ADB.seg('マッチ形式',[{v:1,t:'BO1'},{v:3,t:'BO3'},{v:5,t:'BO5'}],r.bo,v=>{r.bo=v;resetReady();pushRoom();},ed);
  const diffSel=app.mode==='npc'?h('div',{class:'field'},h('label',null,'CPUの強さ'),lvButton()):null;
  const startOk=online?(connected&&r.players[0].ready&&r.players[1].ready):true;
  return h('div',{class:'col'},h('div',{class:'topbar'},guest?h('span'):back(()=>{r.phase='games';app.screen='lobby';pushRoom();},'← ゲーム選択へ'),h('h2',null,ADB.GAMES[g].name),h('span',{class:'mut'},ADB.GAMES[g].en)),
    guest?h('div',{class:'banner'},'設定の変更はホストのみです。内容を確認してREADYを押してください。'):null,
    h('div',{class:'cards',style:{gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))'}},
      h('div',{class:'card'},h('h3',null,'ゲーム設定'+(ed?'(ホスト)':'(閲覧のみ)')),rules,boSel,diffSel),
      h('div',{class:'col'},seatCard(0),seatCard(1))),
    h('div',{class:'row sticky-actions',style:{justifyContent:'center'}},
      online?h('button',{class:'btn'+(r.players[me].ready?' on':''),disabled:!connected||(guest&&!ADB.meta.isOpen(g)&&app.guestOK!==g),onclick:()=>setReady(!r.players[me].ready)},r.players[me].ready?'READY解除':'確定・READY'):null,
      !guest?h('button',{class:'btn pri',disabled:!startOk,onclick:()=>startSeries()},online?'スタート':'対戦開始'):null),
    h('div',{style:{height:'90px'}}));};
function setProfile(i,p){const r=app.room;
  if(isOnline()&&app.role==='guest'){if(i!==1)return;app.net.send({t:'profile',name:p.name,char:p.char});Object.assign(r.players[1],p);if(p.name)store.set('name',p.name);if(p.char)store.set('char',p.char);render();return;}
  Object.assign(r.players[i],p);if(i===0){if(p.name)store.set('name',p.name);if(p.char)store.set('char',p.char);}if(p.char&&ADB.voice)ADB.voice.event('charpick',{char:p.char});resetReady();pushRoom();}
function setReady(v){const r=app.room;if(isOnline()&&app.role==='guest'){app.net.send({t:'ready',v});r.players[1].ready=v;render();return;}r.players[0].ready=v;pushRoom();}

// ---------- meta: results -> level / achievements / unlocks ----------
function metaResult(res,r){try{const M=ADB.meta;if(!M||!r||!r.gameId||!res)return;const me=seatMe(),w=res.winner;
  const mode=app.story?'story':app.mode;const na=app.mode==='local'||res.reason==='disconnect'||res.reason==='error';
  M.matchEnd({game:r.gameId,mode,result:na?'na':w===-1?'draw':(w===me?'win':'lose'),level:r.level,ms:res.ms,reason:res.reason,scores:res.scores,
    myChar:r.players[me].char,oppChar:r.players[1-me].char,muted:ADB.snd.muted,pauses:app.pauses|0});}catch(e){console.error(e);}}
// an online guest who does not own the game the host picked: "you don't have this game, is that OK?" (with a short rule summary)
function guestGameCheck(){const r=app.room;if(!r||!isOnline()||app.role!=='guest')return;const g=r.gameId;
  if(!g||r.phase!=='setup'||ADB.meta.isOpen(g)||app.guestOK===g||app.asking===g)return;
  app.asking=g;const d=GD(g);
  const m=ADB.modal(h('div',{class:'col'},h('h3',null,`「${d.name}」を、まだ持っていません`),
    h('div',{class:'mut'},'このゲームは「'+ADB.meta.lockHint(g)+'」です。このまま遊びますか?(遊んで勝つと、あなたも解放されます)'),
    h('div',{class:'ruleshort'},h('b',null,d.desc),...(d.howto||[]).slice(0,5).map(t=>h('div',null,t))),
    h('div',{class:'row'},h('button',{class:'btn pri',onclick:()=>{app.guestOK=g;app.asking=null;m.remove();render();}},'OK(遊ぶ)'),
      h('button',{class:'btn',onclick:()=>{app.asking=null;m.remove();if(app.net)app.net.send({t:'decline',g});ADB.toast('辞退しました');}},'No(やめる)'))));}
SCREENS.achv=()=>ADB.meta.screen({back:()=>go('title')});
// ---------- story mode (勝ち抜き戦) ----------
app.story=null;
const foeName=c=>ADB.CHARS[c].name;
const storyRemain=S=>ADB.meta.storyPool().filter(g=>!S.used.includes(g));
SCREENS.story=()=>{const M=ADB.meta;let tier=app.storyTier||0;if(!M.tierOpen(tier))tier=0;let ch=store.get('char','chrono');const box=h('div',{class:'col'});
  const draw=()=>{box.replaceChildren(
    h('div',{class:'card col'},h('b',null,'ストーリー(勝ち抜き戦)'),h('div',{class:'mut'},'自分以外の3人のキャラと、ランダムな順番で1戦ずつ戦います。各戦は、じゃんけんに勝つとミニゲームを選べます(負けるとCPUが選びます)。同じゲームは、1回の挑戦で1度しか使えません。1戦でも負けると敗退です。')),
    h('div',{class:'cards'},M.TIERS.map((t,i)=>{const open=M.tierOpen(i);
      return h('button',{type:'button',class:'tiercard'+(tier===i?' sel':'')+(open?'':' locked'),disabled:!open,onclick:()=>{app.storyTier=tier=i;draw();}},
        h('span',{class:'tn'},t.name+(open?'':' 🔒')),h('span',{class:'mut'},open?t.blurb:`${M.TIERS[i-1].name}をクリアすると挑戦できます`),
        h('span',{class:'mut'},'クリアすると、ストーリーで使えるゲームが増える: '+t.reward.map(g=>ADB.GAMES[g].name).join('、')),M.data().cleared[t.id]?h('span',{class:'cl'},'✓ クリア済み'):null);})),
    h('div',{class:'card col'},h('b',null,'あなたのキャラクター'),charPicker(ch,c=>{ch=c;store.set('char',c);draw();},true)),
    h('div',{class:'mut center'},`いま、ストーリーで使えるゲーム: ${M.storyPool().length}種類。ストーリーで勝ったゲームは、CPU・ローカル・オンラインでも遊べるようになります。`),
    h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:()=>startStory(tier,ch)},'この設定で挑戦する')));};
  draw();return h('div',{class:'col'},h('div',{class:'topbar'},back(()=>go('mode')),h('h2',null,'ストーリー'),h('span')),box);};
function startStory(ti,ch){const M=ADB.meta,T=M.TIERS[ti];
  app.mode='npc';app.role=null;app.room=newRoom();const r=app.room;
  const foes=ADB.CHAR_IDS.filter(c=>c!==ch);for(let i=foes.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[foes[i],foes[j]]=[foes[j],foes[i]];}
  r.players[0].char=ch;r.level=T.lv;r.bo=1;
  app.story={ti,tier:T,ch,foes,idx:0,used:[],game:null,done:null};
  storyFoe();go('storyIntro');}
function storyFoe(){const S=app.story,r=app.room,c=S.foes[S.idx];r.players[1]={id:ADB.uid(),name:foeName(c),char:c,ready:true,ctl:'npc'};r.phase='games';r.gameId=null;}
function storyQuit(){teardownPlay();app.story=null;app.room=null;app.mode=null;go('story');}
SCREENS.storyIntro=()=>{const S=app.story;if(!S)return h('div');const foe=S.foes[S.idx];
  return h('div',{class:'col'},h('div',{class:'topbar'},h('button',{class:'btn sm',onclick:storyQuit},'やめる'),h('h2',null,`${S.tier.name} 第${S.idx+1}戦 / ${S.foes.length}`),h('span')),
    h('div',{class:'card col'},h('div',{class:'storyfoes'},S.foes.map((c,i)=>h('div',{class:'foe'+(i===S.idx?' now':'')+(i<S.idx?' done':'')},h('img',{src:ADB.img(c,'normal'),alt:''}),h('div',null,foeName(c)))))),
    h('div',{class:'card col center'},h('div',{class:'vsbanner'},h('img',{src:ADB.img(S.ch,'normal'),alt:''}),h('div',{class:'vs'},'VS'),h('img',{src:ADB.img(foe,'normal'),alt:''})),
      h('div',null,h('b',null,`${foeName(S.ch)} vs ${foeName(foe)}`)),h('div',{class:'mut'},`${ADB.CHARS[foe].role} / CPU Lv.${S.tier.lv}`),
      h('div',{class:'mut'},`まだ使えるゲーム: ${storyRemain(S).length}種類(使ったゲームは、この挑戦では選べません)`)),
    h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:storyDuel},'✊✌️✋ じゃんけんで、ゲームを決める')));};
function storyDuel(){const S=app.story;if(!S)return;const foe=S.foes[S.idx];
  ADB.first.duel({cpuName:foeName(foe)},w=>{if(app.story!==S)return;const pool=storyRemain(S);if(!pool.length){ADB.toast('使えるゲームが残っていません');storyQuit();return;}
    if(w===0){const m=ADB.modal(h('div',{class:'col'},h('h3',null,'勝ち! ゲームを選んでください'),
      h('div',{class:'gamepick'},pool.map(g=>h('button',{class:'btn',onclick:()=>{m.remove();storyStart(g);}},h('b',null,GD(g).name),h('span',{class:'mut'},GD(g).desc))))));}
    else{const g=pool[Math.floor(Math.random()*pool.length)];
      const m=ADB.modal(h('div',{class:'col center'},h('h3',null,`${foeName(foe)}が、ゲームを選びました`),h('b',{class:'gold big'},GD(g).name),h('div',{class:'mut'},GD(g).desc)));
      setTimeout(()=>{m.remove();if(app.story===S)storyStart(g);},1800);}});}
function storyStart(g){const S=app.story,r=app.room;if(!S||!r)return;S.game=g;
  r.gameId=g;r.rules=ADB.defaultRules(g);app.lobbySel=g;r.phase='setup';
  r.series={wins:[0,0],draws:0,played:0,first:Math.random()<.5?0:1};r.result=null;r.gameNo=0;ADB.snd.play('click');startGame();}
// called once from endGame with the result of the battle
function storyOutcome(res){const S=app.story;if(!S||S.done)return;const w=res.winner,M=ADB.meta;S.last=w===0?'win':w===-1?'draw':'lose';S.newGames=[];
  if(w===0){S.used.push(S.game);
    if(S.idx>=S.foes.length-1){S.done='clear';const before=M.storyPool();S.firstClear=M.tierClear(S.tier,S.ch);S.newGames=M.storyPool().filter(g=>!before.includes(g));}
    else S.idx++;}
  else if(w!==-1)S.done='lose';}
function storyResult(){const S=app.story,r=app.room,res=r.result,w=res.winner;
  const win=S.last==='win',draw=S.last==='draw';const foeIdx=S.done==='clear'?S.idx:S.idx-(win?1:0);const foe=S.foes[Math.max(0,foeIdx)];
  const sc=res.scores?`得点 ${res.scores[0]} - ${res.scores[1]}`:'';
  const head=S.done==='clear'?`🎉 ${S.tier.name} クリア!`:win?'勝利! 次の相手へ':draw?'引き分け(もう一度)':'敗退…';
  const btns=[];
  if(S.done==='clear'){const nx=ADB.meta.TIERS[S.ti+1];
    btns.push(h('button',{class:'btn pri',onclick:()=>{storyQuit();}},'ストーリー選択へ'));
    if(nx)btns.push(h('button',{class:'btn',onclick:()=>{const ti=S.ti+1,ch=S.ch;app.storyTier=ti;teardownPlay();app.story=null;startStory(ti,ch);}},`続けて「${nx.name}」に挑戦`));}
  else if(win)btns.push(h('button',{class:'btn pri',onclick:()=>{teardownPlay();storyFoe();go('storyIntro');}},`次の戦いへ(第${S.idx+1}戦)`));
  else if(draw)btns.push(h('button',{class:'btn pri',onclick:()=>{S.done=null;teardownPlay();storyStart(S.game);}},'同じゲームでもう一度'));
  else{btns.push(h('button',{class:'btn pri',onclick:()=>{const ti=S.ti,ch=S.ch;teardownPlay();app.story=null;startStory(ti,ch);}},'もう一度挑戦する'),h('button',{class:'btn',onclick:storyQuit},'ストーリー選択へ'));}
  btns.push(h('button',{class:'btn',onclick:()=>{teardownPlay();app.story=null;app.room=null;app.mode=null;go('title');}},'タイトルへ'));
  return h('div',{class:'col'},h('div',{class:'topbar'},h('h2',null,'ストーリー'),h('span',{class:'mut'},`${S.tier.name} / ${GD(r.gameId).name}`)),
    h('div',{class:'card col center'},h('div',{class:'vsbanner'},h('img',{src:ADB.img(S.ch,'normal'),alt:''}),h('div',{class:'vs'},'VS'),h('img',{src:ADB.img(foe,'normal'),alt:''})),
      h('div',{class:'big gold',style:{fontSize:'22px'}},head),h('div',{class:'mut'},`${foeName(S.ch)} vs ${foeName(foe)} ・ ${sc} ・ 試合時間 ${ADB.fmt(res.ms)}`),
      S.done==='lose'?h('div',{class:'mut'},w===1?'1戦でも負けると敗退です。もう一度、最初の相手から挑戦できます。':''):null,
      S.done==='clear'?h('div',{class:'col'},S.firstClear?h('div',{class:'gold'},'初クリアのごほうび'):null,
        S.newGames.length?h('div',null,'ストーリーで使えるゲームが増えました: ',h('b',null,S.newGames.map(g=>GD(g).name).join('、'))):h('div',{class:'mut'},'(すでに解放済みのごほうびです)')):null,
      win&&!S.done?h('div',{class:'mut'},`使ったゲームは、もう選べません。残り ${storyRemain(S).length} 種類`):null),
    why(r,res),
    h('div',{class:'row',style:{justifyContent:'center'}},btns),h('div',{style:{height:'90px'}}));}
// ---------- series / game start ----------
// who moves first is decided by rock-paper-scissors (the winner chooses) or by choosing directly (js/first.js); Fallen is real-time: random
function firstOpts(){const r=app.room;return{mode:app.mode,online:isOnline(),role:app.role,names:r.players.map(p=>p.name),cpuName:'CPU',send:m=>{if(app.net)app.net.send(m);}};}
function startSeries(){const r=app.room;
  if(isOnline()&&app.verWarn&&isRT(r.gameId)){ADB.snd.play('err');ADB.toast('相手とバージョンが違うため、リアルタイムのゲームは始められません。どちらも最新版にしてください');return;}   // both sides simulate real-time games: different versions drift apart
  const go=first=>{if(app.room!==r)return;r.series={wins:[0,0],draws:0,played:0,first};r.result=null;r.gameNo=0;ADB.snd.play('click');startGame();};
  if(isRT(r.gameId)){go(Math.random()<.5?0:1);return;}
  ADB.first.decide(firstOpts(),go);}
function startGame(){const r=app.room,g=r.gameId,mod=MODS[g];app.pauses=0;r.phase='play';r.result=null;r.gameNo=r.series.played+1;
  const seed=(Math.random()*2147483647)|0;const first=r.series.first^(r.series.played%2);
  const chars=[r.players[0].char,r.players[1].char];const rules=ADB.clone(r.rules);
  teardownPlay();app.skillFlash=[0,0];app.coverFor=-1;if(ADB.ui.rune.reset)ADB.ui.rune.reset();
  if(isRT(g)){const mode=app.mode;const st=mod.init(rules,seed,first,chars,mode==='local'?'turn':'rt');
    app.fcInit={seed,first};
    if(isOnline())app.net.send({t:'start',room:r,seed,first});
    app.screen='play';mountFC(st,true);render(true);return;}
  const s=mod.init(rules,seed,first,chars);const now=Date.now();
  app.match={mod,s,clocks:[ADB.TIME.bank,ADB.TIME.bank],turnAt:now,startAt:now,npcT:null,ev:[],seed,first};app.hist=[{seat:-1,desc:'対戦開始',s,ev:[]}];
  app.screen='play';if(isOnline()){sendState([]);app.net.send({t:'start',room:r,seed:GD(g).hidden?0:seed,first});sendState([]);}   // hidden-information games: the guest must not be able to rebuild the secret state from the seed
  render();scheduleNpc();}
function teardownPlay(){closePause(false);closeRules();app.paused=false;app.panic=[false,false];if(ADB.ui.kit.cancelThink)ADB.ui.kit.cancelThink();hideGameEnd();ADB.anim.stop();if(app.match&&app.match.npcT)clearTimeout(app.match.npcT);app.match=null;if(app.fc){app.fc.destroy();app.fc=null;app.fcEl=null;}}
// ---------- turn-based match ----------
function viewFor(s,seat){const g=app.room&&app.room.gameId,v=g&&ADB.hook(g,'view');return v?v(s,seat):s;}   // per-seat view of the state (hidden information is removed before it goes to the guest)
function sendAux(d){if(isOnline()&&app.net)app.net.send({t:'aux',d});}
function sendState(ev,desc,seat){const m=app.match;if(!isOnline()||app.role!=='host'||!m)return;app.net.send({t:'state',s:viewFor(m.s,1),clocks:m.clocks,ev:ev||[],over:m.s.over,desc:desc||'',seat:seat==null?-1:seat});}
function settle(){const m=app.match;const now=Date.now();if(!m.s.over)m.clocks[m.s.turn]-=now-m.turnAt;m.turnAt=now;}
function noteEvents(ev){const g=app.room&&app.room.gameId,N=app.match&&app.match.s&&app.match.s.N;let di=0,fi=0;const sowAnim=(ev||[]).some(e=>e.e==='sow');
  for(const e of ev||[]){const S=ADB.snd;
    if(e.e==='skill'){app.skillFlash[e.seat]=Date.now();S.play('skill');showSkillCutin(e.seat);continue;}
    if(ADB.voice&&(g==='eclipse'||g==='astral'||g==='rune'))ADB.voice.event('gevent',{g,e:e.e==='boom'?'boom':e.e,sp:e.sp});
    const sfx=GD(g).sfx;if(sfx&&!['rune','eclipse','astral'].includes(g)){try{sfx(e,{seat:e.seat,me:isOnline()?seatMe():0,mode:app.mode});}catch(x){console.error(x);}continue;}
    if(g==='rune'){
      if(sowAnim)continue;   // played by the animation (js/anim.js)
      if(e.e==='drop'){if(e.c===N||e.c===2*N+1)S.play('goal',0,di*.075);else S.play('drop',di,di*.075);di++;}
      else if(e.e==='extra')S.play('extra',0,di*.075+.1);else if(e.e==='capture')S.play('capture',0,di*.075+.1);
      else if(e.e==='heavy')S.play('heavy',0,di*.075+.05);else if(e.e==='bomb')S.play('boom',0,di*.075+.05);else if(e.e==='sion')S.play('swap');
      else if(e.e==='swap'){S.play('swap');ADB.toast(`${whoIs(e.seat)}の等価交換! 自陣の穴と対面の石を丸ごと入れ替えました(${e.a}個 ⇄ ${e.b}個)`);}
      else if(e.e==='bonus'){S.play('mana',0,di*.075+.2);ADB.toast(e.kind==='cap'?`捕獲ボーナス! 空の穴に止まって +${e.pts}点(石は残ります)`:`ミラーボーナス! 上下の穴がそろって +${e.pts}点`);}}
    else if(g==='eclipse'){
      if(e.e==='place'){S.play(e.sp?'special':'place',{hi:e.seat===1});(e.flips||[]).slice(0,8).forEach((_,i)=>S.play('flip',i,.12+i*.07));}
      else if(e.e==='boom'){S.play('boom');(e.hit||[]).slice(0,6).forEach((_,i)=>S.play('flip',i,.2+i*.06));}
      else if(e.e==='remove'||e.e==='ghostgone')S.play('vanish');else if(e.e==='flip')S.play('flip');else if(e.e==='move')S.play('slide');else if(e.e==='pass'){S.play('pass');ADB.toast(`${whoIs(e.seat)}は置ける場所がないため、スキップしました`);}}
    else if(g==='astral'){
      if(e.e==='place')S.play(e.sp?'special':'place',{hi:e.seat===1});else if(e.e==='push'||e.e==='slide')S.play('slide',0,e.e==='push'?.1:0);
      else if(e.e==='swap')S.play('swap');else if(e.e==='phantom')S.play('phantom');else if(e.e==='trap')S.play('trap');else if(e.e==='settrap')S.play('trapset');
      else if(e.e==='vanish')S.play('vanish');else if(e.e==='schedule')S.play('warn');else if(e.e==='lock')S.play('fieldlock');else if(e.e==='pass'){S.play('pass');ADB.toast(`${whoIs(e.seat)}は動かせる場所がないため、スキップしました`);}}}}
// "あなた" for my own seat, the player's name for the other one (used in short messages)
function whoIs(sd){const p=app.room&&app.room.players[sd];if(!p)return '';const me=isOnline()?seatMe():(app.mode==='local'?-1:0);return sd===me?'あなた':p.name;}
function submitAuth(seat,a){const m=app.match;if(!m||m.s.over||m.s.turn!==seat)return{err:'turn'};settle();
  const prevS=m.s;const r=(m.s.g==='rune'?ADB.rune.applyT:m.mod.apply)(m.s,a);if(r.err){return r;}
  let desc='';try{desc=ADB.replay.describe(m.s.g,prevS,a,r,seat);}catch(e){console.warn(e);}
  if(m.s.g==='rune'&&r.s.mana[seat]>=5&&prevS.mana[seat]<5)ADB.snd.play('mana',0,.35);
  m.s=r.s;app.hist.push({seat,desc,s:r.s,ev:r.ev});if(r.confirmed)m.clocks[seat]=Math.min(ADB.TIME.cap,m.clocks[seat]+ADB.TIME.add);
  m.turnAt=Date.now();noteEvents(r.ev);
  sendState(r.ev,desc,seat);
  const after=()=>{if(app.match!==m)return;if(m.s.over){finishTurnGame(m.s.winner,'normal');return;}render();scheduleNpc();if(ADB.voice&&seat!==m.s.turn){const t=m.s.turn;ADB.voice.event('turn',{human:app.room.players[t].ctl!=='npc'&&(!isOnline()||t===seatMe())});}};
  // rune: the stones move one at a time (input is locked and the clocks wait until it ends); everything after the move waits for it
  if(m.s.g==='rune'&&ADB.anim.play({ev:r.ev,final:m.s,N:m.s.N,who:whoIs,render:()=>render(),done:after}))return r;
  after();return r;}
function submitUI(a){const m=app.match;if(!m||ADB.anim.active())return;
  if(!isAuth()){app.net.send({t:'act',a});return;}
  const seat=app.room.players[m.s.turn].ctl==='local'||app.mode==='local'?m.s.turn:seatMe();
  if(m.s.turn!==seat)return;
  const r=submitAuth(seat,a);if(r.err){ADB.snd.play('err');ADB.toast('その操作はできません');}}
function scheduleNpc(){const m=app.match;if(!m||app.paused)return;clearTimeout(m.npcT);if(!isAuth()||m.s.over||app.room.players[m.s.turn].ctl!=='npc')return;
  const seat=m.s.turn,g=app.room.gameId,def=GD(g),ui=ADB.ui[g]||{},lv=ADB.effLevel(g,app.room.level);
  const gen=m.npcGen=(m.npcGen||0)+1;          // a think that finishes after pause / resume / a newer schedule is ignored
  // newer games: the CPU waits like a person (ADB.cpuThink, 1.2-2.5 s); if the UI has think() it plays the ghost-cursor wander during that time
  const wait=def.thinkMs?(ui.think?200:ADB.cpuThink(lv)):350+Math.random()*750;
  m.npcT=setTimeout(()=>{if(app.match!==m||m.s.over||m.s.turn!==seat)return;let a;
    try{const sv=def.hidden&&m.mod.view?m.mod.view(m.s,seat):m.s;a=m.mod.ai(sv,lv,{seat,mem:(m.aiMem=m.aiMem||{}),level:lv,tier:ADB.cpuTier(lv),rnd:Math.random});}catch(e){console.error(e);a=null;}
    if(!a){settle();finishTurnGame(1-seat,'error');return;}
    const commit=()=>{if(app.match!==m||m.npcGen!==gen||m.s.over||m.s.turn!==seat||app.paused)return;const r=submitAuth(seat,a);if(r.err){console.warn('npc err',r.err,a);m.npcT=setTimeout(()=>{if(app.match===m&&!m.s.over){settle();m.s=m.mod.forfeit(m.s,seat);finishTurnGame(m.s.winner,'error');}},100);}};
    if(def.thinkMs&&ui.think){try{ui.think({s:m.s,seat,level:lv,tier:ADB.cpuTier(lv),root:document.querySelector('.play')},a,commit);}catch(e){console.error(e);commit();}}
    else commit();},wait);}
function finishTurnGame(w,reason){const m=app.match;settle();const wasOver=m.s.over;m.s.over=true;m.s.winner=w;
  if(reason!=='normal'&&!wasOver||(reason!=='normal'&&app.hist.length&&app.hist[app.hist.length-1].s!==m.s)){const lose=w>=0?1-w:-1;const names=app.room.players.map(p=>p.name);
    const d=reason==='retire'?`${names[lose]}がリタイアしました`:reason==='time'?`${names[lose]}の持ち時間が切れました`:reason==='timeup'?'制限時間(5分)に到達。現在の状況で判定':reason==='error'?'エラーのため終了':'終了';
    app.hist.push({seat:-1,desc:d,s:ADB.clone(m.s),ev:[]});sendState([],d,-1);}const scf=ADB.hook(app.room.gameId,'scores');const sc=m.s.g==='rune'?[ADB.rune.score(m.s,0),ADB.rune.score(m.s,1)]:m.s.g==='eclipse'?ADB.eclipse.counts(m.s):scf?scf(m.s):null;
  endGame({winner:w,reason,scores:sc,detail:null,ms:Date.now()-m.startAt});}
// "at rest" = no half-finished action (a round whose cards are not both in, a flipped first card, an extra stone to place ...)
const REST={janken:s=>!s.pend&&s.picks[0]==null&&s.picks[1]==null,bluff:s=>s.phase==='offer',pairs:s=>!(s.up&&s.up.length),connect:s=>!s.bonus};
function atRest(s){try{const f=REST[s.g];return f?!!f(s):true;}catch(e){return true;}}
function matchTick(){const m=app.match;if(!m||m.s.over||app.screen!=='play')return;
  if(app.rulesOpen&&!isOnline()){m.turnAt=Date.now();return;}          // reading the rules (offline only): nobody's clock runs. Online the opponent is waiting, so it never stops.
  // pause: the game is frozen but the clock of the player to move keeps running (otherwise pausing = unlimited thinking time)
  if(ADB.anim.active()){m.turnAt=Date.now();updatePortraits();return;}   // the stones are moving: nobody's clock runs
  {const t=m.s.turn,ms=m.clocks[t]-(Date.now()-m.turnAt),human=app.room.players[t].ctl!=='npc'&&(!isOnline()||t===seatMe());const sec=Math.ceil(ms/1000);if(human&&ms>0&&ms<=30000&&m._ls!==sec){m._ls=sec;if(sec<=10)ADB.snd.play('warn');if(ADB.voice){if(sec===10)ADB.voice.event(Math.random()<.5?'low':'time',{sec});else if(sec===30||sec===5)ADB.voice.event('time',{sec});}}}
  if(!isOnline()&&app.room.players[m.s.turn].ctl==='npc')m.turnAt=Date.now();   // the CPU has no turn clock (pausing again and again must not make it run out of time)
  // watchdog: it is the CPU's turn but nothing happened for 12 s (a lost timer after a pause / animation) -> schedule the CPU again instead of waiting for the time limit
  if(isAuth()&&!m.s.over&&!app.paused&&app.room.players[m.s.turn]&&app.room.players[m.s.turn].ctl==='npc'){
    if(m.wRev!==m.s.rev||m.wTurn!==m.s.turn){m.wRev=m.s.rev;m.wTurn=m.s.turn;m.wAt=Date.now();}
    else if(Date.now()-m.wAt>12000&&!ADB.anim.active()){m.wAt=Date.now();console.warn('CPU watchdog: rescheduling');scheduleNpc();}}
  else m.wAt=Date.now();
  if(isAuth()){settle();const t=m.s.turn;if(m.clocks[t]<=0){closePause(false);if(app.rulesModal){app.rulesModal.remove();app.rulesModal=null;app.rulesOpen=false;}m.s=m.mod.forfeit(m.s,t);finishTurnGame(m.s.winner,'time');return;}
    // 5-minute cap: never cut a move / round in half (the result would be decided without the player seeing anything). Wait until the action in progress is complete (max +90 s).
    // the biggest two board sizes of a game with a changeable board (def.noTimeCap(rules)) have no overall cap: only the players' own clocks apply
    const noCap=(()=>{try{const f=GD(m.s.g).noTimeCap;return !!(f&&f(m.s.rules));}catch(e){return false;}})();
    if(!noCap&&Date.now()-m.startAt>=ADB.TIME.eventMax){
      if(!m.capAt){m.capAt=Date.now();if(!atRest(m.s)){try{ADB.toast('制限時間(5分)に到達しました。この手(このラウンド)が終わったら判定します');}catch(e){}}}
      if(atRest(m.s)||Date.now()-m.capAt>90000){closePause(false);finishTurnGame(m.mod.byTime(m.s),'timeup');return;}}}
  document.querySelectorAll('[data-clock]').forEach(e=>{const sd=+e.dataset.clock;let ms=m.clocks[sd]-(m.s.turn===sd&&!m.s.over?Date.now()-m.turnAt:0);if(!isAuth()&&false)ms=ms;e.textContent=ADB.fmt(ms);e.classList.toggle('low',ms<=10000);});
  updatePortraits();}
setInterval(matchTick,250);
// ---------- end of game ----------
function endGame(res){const r=app.room;if(r.phase==='result')return;const g=r.gameId,st=stOf(r,g);
  if(res.winner===-1)st.d++;else st.w[res.winner]++;
  saveStats();
  const s=r.series;s.played++;if(res.winner===-1)s.draws++;else s.wins[res.winner]++;const need=(r.bo+1)/2;
  const final=s.wins[0]>=need||s.wins[1]>=need||s.played>=r.bo;let sw=-1;if(final)sw=s.wins[0]===s.wins[1]?-1:s.wins[0]>s.wins[1]?0:1;
  r.result={...res,final,seriesWinner:sw,wins:s.wins.slice(),draws:s.draws,played:s.played,bo:r.bo};
  metaResult(r.result,r);storyOutcome(r.result);
  r.phase='result';if(app.match&&app.match.npcT)clearTimeout(app.match.npcT);
  const fin=app.fc?app.fc.getState():null;if(fin&&fin.g==='fallen')r.finalFc={b:fin.b.map(b=>({sent:b.sent,cleared:b.cleared}))};
  // end-of-game timeline (counted from the moment the last move has finished moving): +2s "ゲーム終了!" banner, +4s result screen
  const quick=res.reason==='disconnect'||res.reason==='error'||res.reason==='retire';const endNoteTxt=endNote(res);
  const tOver=quick?0:Math.max(2000,GD(r.gameId).endDelay||0),tRes=quick?700:tOver+2000;   // a game with a longer last animation sets endDelay
  const jingle=()=>ADB.snd.play(res.winner===-1?'click':(app.mode==='local'?'win':(res.winner===seatMe()?'win':'lose')));
  if(!quick&&isOnline()&&app.role==='host'&&app.net)app.net.send({t:'gend',d:tOver,n:endNoteTxt});   // the guest shows the same banner
  if(quick)jingle();else setTimeout(()=>{if(app.room===r){showGameEnd(endNote(res));jingle();}},tOver);
  setTimeout(()=>{if(app.room!==r)return;hideGameEnd();app.screen='result';if(app.fc){app.fc.destroy();app.fc=null;app.fcEl=null;}pushRoom();},tRes);}
app._finish=w=>{if(app.match)finishTurnGame(w,'normal');else endGame({winner:w,reason:'ko',scores:null,detail:null,ms:3000});};   // used by the automatic tests
function endNote(res){const r=app.room,names=r&&r.players?r.players.map(p=>p.name):['P1','P2'];const w=res&&res.winner,lose=w>=0?1-w:-1;
  switch(res&&res.reason){
    case'time':return lose>=0?`${names[lose]}の持ち時間が切れました`:'持ち時間切れ';
    case'timeup':return '制限時間(5分)に到達。この時点の状況で判定しました';
    case'retire':return lose>=0?`${names[lose]}がリタイアしました`:'リタイア';
    case'disconnect':return '通信が切れました';case'error':return 'エラーのため終了';}
  const hist=app.hist||[];let last=null;for(let i=hist.length-1;i>=0;i--){if(hist[i]&&hist[i].desc&&hist[i].seat>=0){last=hist[i];break;}}
  return last?'最後の手: '+String(last.desc).replace(/\(得点[^)]*\)/,'').slice(0,60):'';}
function showGameEnd(note){hideGameEnd();const d=h('div',{class:'gameend',role:'status'},h('span',null,'ゲーム終了!'),note?h('small',null,note):null);document.body.append(d);setTimeout(()=>d.remove(),5000);}
function hideGameEnd(){document.querySelectorAll('.gameend').forEach(e=>e.remove());}
SCREENS.result=()=>{const r=app.room,res=r.result;if(!res)return h('div',null,'...');if(app.story)return storyResult();const online=isOnline(),guest=online&&app.role==='guest',me=seatMe();
  const lab=s=>res.winner===-1?'DRAW':res.winner===s?'WIN':'LOSE';
  const col=s=>h('div',{class:'col',style:{alignItems:'center'}},ADB.portrait(r.players[s].char,res.winner===-1?'normal':res.winner===s?'win':'lose'),
    h('div',{class:'big '+(res.winner===s?'win':'lose')},lab(s)),h('div',null,h('b',null,r.players[s].name)),h('div',{class:'mut'},`${ADB.CHARS[r.players[s].char].name} / P${s+1}`),h('div',null,`勝数 ${res.wins[s]}`));
  const reasons={normal:'通常決着',time:'時間切れ',timeup:'制限時間終了',ko:'決着',disconnect:'相手の切断',error:'エラー',retire:'リタイア'};
  const sc=res.scores?`得点 ${res.scores[0]} - ${res.scores[1]}`:'';const sd=res.detail?res.detail.join(' / '):'';
  const hostOnly=(label,fn,pri)=>h('button',{class:'btn'+(pri?' pri':''),disabled:guest,onclick:fn},label);
  return h('div',{class:'col'},h('div',{class:'topbar'},h('h2',null,'リザルト'),h('span',{class:'mut'},`${ADB.GAMES[r.gameId].name} / BO${res.bo} 第${res.played}試合`)),
    h('div',{class:'card'},h('div',{class:'result'},col(0),col(1)),h('div',{class:'center mut',style:{marginTop:'8px'}},`${reasons[res.reason]||''} ${sc} ${sd} / 試合時間 ${ADB.fmt(res.ms)}`),
      res.final?h('div',{class:'center gold big',style:{fontSize:'20px'}},res.seriesWinner===-1?'マッチ結果:DRAW':`マッチ勝者:${r.players[res.seriesWinner].name}`):h('div',{class:'center gold'},`シリーズ進行中 ${res.wins[0]} - ${res.wins[1]}`)),
    why(r,res),replayCard(r),
    h('div',{class:'card'},h('b',null,'通算戦績'),h('table',{class:'t'},h('tr',null,h('th',null,'種目'),h('th',null,r.players[0].name),h('th',null,r.players[1].name),h('th',null,'引き分け')),
      ADB.GAME_IDS.map(g=>{const st=stOf(r,g);return h('tr',null,h('td',null,ADB.GAMES[g].name),h('td',null,st.w[0]),h('td',null,st.w[1]),h('td',null,st.d));}))),
    h('div',{class:'row',style:{justifyContent:'center'}},
      !res.final?hostOnly('次の試合へ',()=>{startGame();},true):hostOnly('再戦',()=>{startSeries();},true),
      hostOnly('別ゲームへ',()=>{r.phase='games';r.gameId=null;resetReady();app.screen='lobby';pushRoom();}),
      hostOnly('勝敗リセット',resetStats),
      h('button',{class:'btn',onclick:()=>{leaveRoom();}},online?'部屋を退出':'タイトルへ')),
    guest?h('div',{class:'center mut'},'ホストの操作を待っています'):null,h('div',{style:{height:'90px'}}));};
function why(r,res){let ex=null;try{ex=app.hist.length>1?ADB.replay.explain(r,res,app.hist):null;}catch(e){console.error(e);}
  if(!ex)return null;return h('div',{class:'card col'},h('h3',null,res.winner===-1?'引き分けの理由':'勝因'),h('div',{class:'why'},ex.head),ex.lines.map(l=>h('div',{class:'mut'},'・'+l)));}
function replayCard(r){if(app.hist.length<2)return null;let el;try{el=ADB.replay.panel(r,app.hist);}catch(e){console.error(e);return null;}
  return h('div',{class:'card col'},h('h3',null,'対局の振り返り(一手ずつ)'),h('div',{class:'mut'},'ボタン・スライダー・右の一覧から好きな手に移動できます。'),el);}
function leaveRoom(){app.story=null;if(isOnline()&&app.net){app.net.send({t:'leave'});}closeNet();teardownPlay();app.mode=null;app.room=null;go('title');}
// ---------- play screen ----------
function pstate(seat){const r=app.room,m=app.match;const res=r.result;
  if(r.phase==='result'&&res)return res.winner===-1?'normal':res.winner===seat?'win':'lose';
  if(Date.now()-app.skillFlash[seat]<2500)return'skill';
  if(m&&!m.s.over){const ms=m.clocks[seat]-(m.s.turn===seat?Date.now()-m.turnAt:0);if(ms<=10000&&m.s.turn===seat)return'panic';}
  if(app.panic&&app.panic[seat])return'panic';                       // ADB.ui.kit.panic(seat,on)
  const pf=r.gameId&&GD(r.gameId).panic;if(pf){const cs=app.fc?app.fc.getState():(m&&m.s);try{if(cs&&!cs.over&&pf(cs,seat))return'panic';}catch(e){}}
  return'normal';}
function updatePortraits(){document.querySelectorAll('img[data-pseat]').forEach(img=>{const st=pstate(+img.dataset.pseat);const cls='pst pst-'+st;if(img.className!==cls)img.className=cls;});}
function plate(seat,s){const r=app.room,p=r.players[seat];const ui=ADB.ui[r.gameId];const hud=s?ui.hud(s,seat):{mana:null,lines:[]};const turn=s&&!s.over&&s.turn===seat&&!isRT(r.gameId);
  const m=app.match;const clk=isRT(r.gameId)?null:h('div',{class:'clock','data-clock':seat},ADB.fmt(m?m.clocks[seat]:0));
  return h('div',{class:'side '+(seat?'sideR':'sideL')},(()=>{const im=ADB.portrait(p.char,pstate(seat));im.dataset.pseat=seat;return im;})(),
    h('div',{class:'plate'+(turn?' turn':''),'data-plate':seat},h('div',{class:'nm'},p.name),h('div',{class:'cn'},`${ADB.CHARS[p.char].name} / P${seat+1}${p.ctl==='npc'?' / CPU Lv.'+r.level:''}`),
      clk,hud.lines.map(l=>h('div',{class:'cn'},l)),hud.mana!=null?h('div',{class:'mana'+(hud.mana>=5?' full':''),'aria-label':`マナ${hud.mana}/5`},h('span',{class:'ml'},'マナ'),[0,1,2,3,4].map(i=>h('i',{class:i<hud.mana?'on':''}))):null));}
function mountFC(st,authority){const r=app.room;const mode=app.mode;const me=seatMe();const g=r.gameId,def=GD(g);
  const cx={mode,state:st,auth:authority,seatMe:me,rules:ADB.clone(r.rules),seed:app.fcInit.seed,first:app.fcInit.first,chars:[r.players[0].char,r.players[1].char],diff:ADB.effLevel(g,r.level),names:[r.players[0].name,r.players[1].name],
    send:isOnline()?(m=>app.net.send(m)):null,
    onEnd:res=>{if(!isAuth())return;endGame(res);},
    onSkill:seat=>{app.skillFlash[seat]=Date.now();showSkillCutin(seat);},
    onStep:(evs,fs)=>{const names=app.room.players.map(p=>p.name);const dr=def.describeRt;if(!dr)return;const d=dr(evs,names);if(!d)return;const f=evs.find(e=>e.seat!==undefined);app.hist.push({seat:f?f.seat:-1,desc:d,s:ADB.clone(fs),ev:evs});},   // clone: a real-time engine keeps changing this object
    onHud:(fs,clocks,elapsed,sm)=>{if(app.screen!=='play')return;const dur=def.duration||180000;
      [0,1].forEach(sd=>{const pl=document.querySelector(`[data-plate="${sd}"]`);if(!pl)return;const hud=ADB.ui[g].hud(fs,sd);
        const lines=pl.querySelectorAll('.cn');(hud.lines||[]).forEach((tx,i)=>{if(lines[1+i])lines[1+i].textContent=tx;});const mn=pl.querySelector('.mana');if(mn){mn.className='mana'+(hud.mana>=5?' full':'');mn.querySelectorAll('i').forEach((i,k)=>i.className=k<hud.mana?'on':'');}
        const c=pl.querySelector('.clock');if(c){const left=clocks?clocks[sd]:Math.max(0,dur-elapsed);c.textContent=ADB.fmt(left);c.classList.toggle('low',left<=10000);}});
      const t=document.getElementById('fctotal');if(t)t.textContent=clocks?`手番: P${fs.turn+1}`:ADB.fmt(dur-elapsed);updatePortraits();}};
  app.hist=[{seat:-1,desc:'対戦開始',s:st,ev:[]}];
  // flavour 'rt' + runner 'lockstep' (default): the shared runner js/rt.js drives the game; runner 'custom' (Fallen): the game's own ui.mount(cx)
  app.fc=def.runner==='custom'?ADB.ui[g].mount(cx):ADB.rt.mount(def,cx);app.fcEl=app.fc.el;}
SCREENS.play=()=>{const r=app.room,g=r.gameId,m=app.match;let s=null,board;
  if(isRT(g)){const wrap=h('div',{class:'center-col'},h('div',{class:'row'},h('span',{class:'gold'},ADB.GAMES[g].name),h('span',{class:'mut'},`BO${r.bo} 第${r.gameNo}試合 (${r.series.wins[0]}-${r.series.wins[1]})`),h('span',{class:'clock',id:'fctotal'},ADB.fmt(GD(g).duration||180000)),h('button',{class:'btn sm pausebtn',onclick:openPause,'aria-label':'ポーズ'},'⏸ ポーズ')),app.fcEl);
    const st=app.fc.getState();
    return h('div',{class:'play fcplay'},plate(0,st),wrap,plate(1,st));}
  if(!m)return h('div',{class:'center mut'},h('div',{class:'lumi',style:{justifyContent:'center'}},ADB.portrait('lumi','explain')),'ホストの開始を待っています...');
  s=m.s;const vs=isOnline()?seatMe():0;
  const an=ADB.anim.active();const sv=(an&&ADB.anim.view())||s;   // while the stones move, draw the animation frame
  const A=(s.over||an)?-1:(isOnline()?(s.turn===vs?vs:-1):(app.room.players[s.turn].ctl==='npc'?-1:s.turn));
  // hot-seat privacy cover for astral traps
  const viewSeat=app.mode==='local'?s.turn:vs;const vw=GD(g).hidden&&m.mod.view&&!an?m.mod.view(sv,viewSeat):sv;   // hidden-information games: draw from the viewer's own view (host included)
  const ctx={s:vw,vs,act:A,submit:submitUI,refresh:()=>render(),aux:sendAux,players:r.players,fx:an?ADB.anim.fx():null,mode:app.mode,level:r.level,tier:ADB.cpuTier(r.level)};
  const out=ADB.ui[g].render(ctx);
  let turnName,turnCls='';
  if(s.over&&!an)turnName='ゲーム終了';
  else if(an)turnName='石を配っています…';
  else if(g==='rune'&&A>=0){const vertL=window.innerWidth<761&&s.N>=8;const row=A===vs?(vertL?'右の列':'下の段'):(vertL?'左の列':'上の段');turnName=(whoIs(A)==='あなた'?'あなたの番':r.players[A].name+' の番')+`:${row}の光っている穴をタップ`;turnCls=' mine';}
  else{turnName=r.players[s.turn].name+' の番'+(g==='rune'&&!s.over?'…':'');if(g==='rune'&&!s.over)turnCls=' theirs';}
  const lastMove=(()=>{const hh=app.hist[app.hist.length-1];if(g!=='rune'||an||!hh||hh.seat<0||!r.players[hh.seat])return null;return `直前の手 — ${r.players[hh.seat].name}:${hh.desc}`;})();
  const top=h('div',{class:'row topline',style:{justifyContent:'center'}},h('span',{class:'ttl'},h('span',{class:'gold'},ADB.GAMES[g].name),h('span',{class:'mut'},`BO${r.bo} 第${r.gameNo}試合 (${r.series.wins[0]}-${r.series.wins[1]})`)),h('span',{class:'banner'+turnCls},turnName),h('span',{class:'mclk','aria-label':'持ち時間'},[0,1].map(sd=>h('span',{class:'mc'+sd},`P${sd+1} `,h('b',{class:'clock','data-clock':sd},ADB.fmt(m?m.clocks[sd]:0))))),h('button',{class:'btn sm rulesbtn',onclick:openRules,'aria-label':'ルール'},'📖 ルール'),h('button',{class:'btn sm pausebtn',onclick:openPause,'aria-label':'ポーズ'},'⏸ ポーズ'));
  const el=h('div',{class:'play'+(g==='rune'?' wide':'')},plate(0,sv),h('div',{class:'center-col'},top,out.el,out.ctl,h('div',{class:'logline'},an?'画面をタップすると、動きを飛ばせます':A<0&&!s.over?(isOnline()?'相手の手番です':'CPUが考えています…'):''),lastMove?h('div',{class:'lastmove'},lastMove):null),plate(1,sv));
  const coverF=ADB.hook(g,'cover');
  if(coverF&&app.mode==='local'&&!s.over&&coverF(s)&&app.coverFor!==s.turn+':'+s.rev){
    const cv=h('div',{class:'cover'},h('h2',null,`${r.players[s.turn].name} の番です`),h('div',{class:'mut'},'相手は画面を見ないでください(秘密の情報が表示されます)'),h('button',{class:'btn pri',onclick:()=>{app.coverFor=s.turn+':'+s.rev;cv.remove();render();}},'画面を表示する'));
    document.body.append(cv);}
  return el;};
// ---------- pause (Q / Esc / the ⏸ button): continue / options / play again / retire ----------
app.paused=false;app.pauseModal=null;
function pauseAvailable(){return app.screen==='play'&&app.room&&app.room.phase==='play';}
function closePause(resume){
  if(app.pauseModal){app.pauseModal.remove();app.pauseModal=null;}
  document.querySelectorAll('.pausemodal').forEach(e=>e.remove());
  if(app.paused){app.paused=false;const m=app.match;if(m){m.turnAt=Date.now();app.pauseAt=0;}
    if(app.fc&&app.fc.pause)app.fc.pause(false);if(resume)scheduleNpc();}}
// rules / how-to window during a game. Offline (CPU / local) the clock stops while it is open; online it keeps running (the opponent is waiting).
app.rulesOpen=false;app.rulesModal=null;
function closeRules(){if(app.rulesModal){app.rulesModal.remove();app.rulesModal=null;}if(app.rulesOpen){app.rulesOpen=false;const m=app.match;if(m)m.turnAt=Date.now();}}
function openRules(){
  if(!app.room||app.rulesModal)return;const g=app.room.gameId,gd=GD(g),online=isOnline();
  app.rulesOpen=true;let m;
  const sl=ADB.slideshow(g);
  m=ADB.modal(h('div',{class:'col rulesbox'},h('div',{class:'row'},h('h3',{class:'grow'},`「${gd.name}」のルール`),h('button',{class:'btn sm',onclick:()=>{sl.destroy&&sl.destroy();closeRules();}},'閉じる')),
    h('div',{class:'banner'},online?'オンライン対戦中は、持ち時間は止まりません。':'ルールを見ている間、持ち時間は止まっています。'),
    sl,h('div',{class:'card col'},(gd.howto||[]).map(x=>h('div',null,x))),
    ADB.ui[g]&&ADB.ui[g].guide?h('button',{class:'btn sm',style:{alignSelf:'flex-start'},onclick:()=>ADB.ui[g].guide()},'ⓘ くわしい説明'):null));
  m.classList.add('rulesmodal');app.rulesModal=m;
  new MutationObserver((l,o)=>{if(!document.body.contains(m)){o.disconnect();if(sl.destroy)sl.destroy();if(app.rulesModal===m){app.rulesModal=null;if(app.rulesOpen){app.rulesOpen=false;const mm=app.match;if(mm)mm.turnAt=Date.now();}}}}).observe(document.body,{childList:true});}
function openPause(){
  if(!pauseAvailable())return;
  if(app.pauseModal){closePause(true);return;}                        // pressing it again = continue
  if(app.fc&&app.fc.cancelModal&&app.fc.cancelModal())return;         // Fallen: Esc / Q first cancels a skill's target selection
  const online=isOnline();
  if(!online){app.paused=true;app.pauseAt=Date.now();const m=app.match;if(m){m.npcGen=(m.npcGen||0)+1;if(m.npcT){clearTimeout(m.npcT);m.npcT=null;}}ADB.ui.kit.cancelThink();if(app.fc&&app.fc.pause)app.fc.pause(true);}
  ADB.anim.skip();                                                    // a running stone animation jumps to its end
  const guest=online&&app.role==='guest';
  const box=h('div',{class:'col pausebox'},h('h3',null,'ポーズ'),
    online?h('div',{class:'mut'},'オンライン対戦中は、ゲームは止まりません(相手が待っています)。'):h('div',{class:'mut'},'ゲームを止めています。(持ち時間は止まりません)'),
    h('button',{class:'btn pri',onclick:()=>closePause(true)},'▶ 続ける'),
    h('button',{class:'btn',onclick:pauseOptions},'⚙ オプション'),
    h('button',{class:'btn',disabled:guest||!!app.story,onclick:restartMatch},'↻ 再度行う'+(guest?'(ホストのみ)':app.story?'(ストーリー中は不可)':'')),
    h('button',{class:'btn',onclick:retire},'🏳 リタイア'),
    h('div',{class:'mut'},'Q / Esc キーでも、続けます'));
  const m=h('div',{class:'modal pausemodal'},h('div',{class:'box card',style:{maxWidth:'380px'}},box));
  document.body.append(m);app.pauseModal=m;app.pauses=(app.pauses|0)+1;ADB.snd.play('click');}
function pauseOptions(){
  const sl=(k,val,label)=>h('div',{class:'field'},h('label',null,label),h('input',{type:'range',min:'0',max:'1',step:'0.05',value:String(val),style:{width:'100%'},oninput:e=>ADB.snd.setVol(k,+e.target.value)}));
  const m=h('div',{class:'modal pausemodal opt'},h('div',{class:'box card col',style:{maxWidth:'420px'}},h('h3',null,'オプション'),
    sl('bgm',ADB.snd.vb,'BGMの音量'),sl('se',ADB.snd.vs,'効果音の音量'),
    ADB.seg('石の動く速さ(ルーン・ハーベスト)',[{v:1.6,t:'ゆっくり'},{v:1,t:'ふつう'},{v:0.6,t:'はやい'}],+store.get('animSpeed',1),v=>{store.set('animSpeed',v);},true),
    h('div',{class:'voiceopt'}),
    h('button',{class:'btn pri',onclick:()=>m.remove()},'戻る')));
  const fillVoice=()=>{const ph=m.querySelector('.voiceopt');if(ph)ph.replaceWith(h('div',{class:'voiceopt'},ADB.voice.card(fillVoice)));};fillVoice();
  document.body.append(m);}
function restartMatch(){
  if(!confirm(ADB.t('最初から始め直しますか?(この試合は記録されません)')))return;
  closePause(false);app.paused=false;teardownPlay();startSeries();}
function retire(){
  if(!confirm(ADB.t('リタイアしますか?(負けになります)')))return;
  try{ADB.meta.retire();}catch(e){}
  const online=isOnline();closePause(false);app.paused=false;
  if(online&&app.role==='guest'){if(app.net)app.net.send({t:'retire'});ADB.toast('リタイアしました');return;}   // the host ends the game when it receives this
  if(app.mode==='local'){teardownPlay();app.room.phase='games';app.screen='lobby';render();return;}                 // one device: just stop
  endRetire(0);}
function endRetire(seat){                                  // `seat` gave up -> the other side wins
  if(app.room.phase!=='play')return;
  if(app.fc){endGame({winner:1-seat,reason:'retire',scores:null,detail:null,ms:0});}
  else if(app.match)finishTurnGame(1-seat,'retire');}
document.addEventListener('keydown',e=>{
  if(!(e.key==='Escape'||e.key==='q'||e.key==='Q')||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
  const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;
  const opt=document.querySelector('.pausemodal.opt');if(opt){opt.remove();e.preventDefault();return;}
  if(document.querySelector('.modal:not(.pausemodal)'))return;
  if(app.pauseModal||pauseAvailable()){e.preventDefault();openPause();}});
// ---------- skill cut-in ----------
function showSkillCutin(seat){const r=app.room;if(!r||!r.gameId||!r.players[seat])return;const ch=r.players[seat].char,oth=r.players[1-seat].char;
  if(ADB.voice)ADB.voice.event('skill',{char:ch});
  if(ADB.meta&&(isOnline()?seat===seatMe():seat===0))ADB.meta.skill(ch);
  const self=isOnline()?seat===seatMe():seat===0;      // my skill comes in from the left, the opponent's from the right (mirrored)
  const sk=ADB.CHARS[ch]&&ADB.CHARS[ch].skills[r.gameId];if(!sk)return;
  const gd=ADB.GAMES[r.gameId]||{};                    // real-time games: a small banner, never cover the boards (the opponent could not see)
  ADB.cutin.show({char:ch,self,alt:(ch===oth&&!self),name:sk[0],compact:gd.flavour==='rt'&&gd.runner!=='custom'?true:undefined});}
// ---------- character introduction ----------
const intro={ch:'chrono',game:'rune',pose:'normal'};
SCREENS.intro=()=>{const c=ADB.CHARS[intro.ch],lumi=intro.ch==='lumi';ADB.meta.introSeen(intro.ch);
  const chips=h('div',{class:'row'},['chrono','nox','gear','sion','lumi'].map(id=>h('button',{class:'btn charchip'+(id===intro.ch?' on':''),onclick:()=>{intro.ch=id;intro.pose='normal';ADB.snd.play('click');render();}},h('img',{src:ADB.img(id,'normal'),alt:''}),ADB.CHARS[id].name)));
  const poses=lumi?[['normal','通常'],['explain','説明'],['cheer','応援'],['worry','おろおろ'],['joy','大よろこび']]:[['normal','通常'],['skill','スキル発動'],['panic','焦り'],['win','勝利'],['lose','敗北']];
  const left=h('div',{class:'intro-left'},h('img',{class:'intro-art',src:ADB.img(intro.ch,intro.pose),alt:c.name}),
    h('div',{class:'row',style:{justifyContent:'center'}},poses.map(([k,l])=>h('button',{class:'btn sm'+(intro.pose===k?' on':''),onclick:()=>{intro.pose=k;ADB.snd.play('click');render();}},l))));
  const face=h('img',{class:'face',src:ADB.img(intro.ch,'normal'),alt:''});
  const prof=h('div',{class:'card col'},h('div',{class:'row'},h('h2',null,c.name),h('span',{class:'mut'},c.role+(c.age?` / ${c.age}歳`:'')+(c.h?` / ${c.h}cm`:''))),
    h('div',{class:'say'},face,h('div',{class:'bubble2'},'「'+c.line+'」')),h('div',null,c.bio));
  let right;
  if(lumi){right=h('div',{class:'col'},prof,h('div',{class:'card col'},h('b',null,'ルミからのひとこと'),
      h('div',{class:'say'},h('img',{class:'face',src:ADB.img('lumi','cheer'),alt:''}),h('div',{class:'bubble2'},'ルームに入ったら、まず「ミニゲーム選択」から。ホストならランダム抽選もできますよ。スキルはマナ(または条件)がそろったら自分の手番で使ってくださいね!')),
      h('div',{class:'say'},h('img',{class:'face',src:ADB.img('lumi','explain'),alt:''}),h('div',{class:'bubble2'},'迷ったら「遊び方」を見てね。ルールをゲームごとに説明しています。')),
      h('button',{class:'btn sm',onclick:()=>go('howto')},'遊び方を見る')));}
  else{if(!ADB.GAME_IDS.includes(intro.game))intro.game=ADB.GAME_IDS[0];const sk=ADB.skillOf(intro.ch,intro.game);const frames=ADB.demo.build(intro.game,intro.ch);
    const tabs=h('div',{class:'row'},ADB.GAME_IDS.map(g=>h('button',{class:'btn sm'+(g===intro.game?' on':''),onclick:()=>{intro.game=g;ADB.snd.play('click');render();}},ADB.GAMES[g].name)));
    const players=[{name:'あなた',char:intro.ch},{name:'あいて',char:'gear'}];
    right=h('div',{class:'col'},prof,h('div',{class:'card col'},h('b',null,'固有スキル(ゲームごとに変わります)'),tabs,
      h('div',{class:'skillcard col'},h('div',{class:'skname'},'「'+sk[0]+'」'),h('div',null,sk[1]),
        h('div',{class:'say'},face.cloneNode(true),h('div',{class:'bubble2'},(ADB.demo.TIPS[intro.game]&&ADB.demo.TIPS[intro.game][intro.ch])||(GD(intro.game).tips&&GD(intro.game).tips[intro.ch])||sk[1])),
        frames?ADB.demo.player(frames,intro.ch,players):h('div',{class:'mut'},'(このデモは準備中です)'),
        h('div',{class:'row'},h('button',{class:'btn sm',onclick:()=>ADB.cutin.show({char:intro.ch,self:true,alt:false,name:sk[0]})},'⚡ カットイン(自分側)'),
          h('button',{class:'btn sm',onclick:()=>ADB.cutin.show({char:intro.ch,self:false,alt:false,name:sk[0]})},'⚡ カットイン(相手側)')))),
      h('div',{class:'card'},h('b',null,`${c.name}の${ADB.GAME_IDS.length}つのスキル`),h('ul',{class:'intro-skills'},ADB.GAME_IDS.map(g=>{const k=ADB.skillOf(intro.ch,g);return h('li',null,h('b',null,ADB.GAMES[g].name+':'),` 「${k[0]}」${k[1]}`);}))));}
  return h('div',{class:'col'},h('div',{class:'topbar'},back(()=>go('title')),h('h2',null,'キャラクター紹介'),h('span')),chips,h('div',{class:'intro-grid'},left,right),
    h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:()=>{ADB.snd.play('click');go('title');}},'タイトルに戻る')));};
// ---------- CPU strength (opens only when the button is pressed) ----------
function lvMeter(n){return h('span',{class:'lvmeter','aria-hidden':'true'},Array.from({length:10},(_,i)=>h('i',i<n?{style:{background:`hsl(${130-i*13} 70% 50%)`}}:null)));}
function lvButton(){const L=ADB.LEVELS[app.room.level-1];
  return h('button',{class:'btn lvbtn','aria-haspopup':'dialog',onclick:openLevel},h('span',null,'🎚 CPUの強さ'),h('b',{class:'gold'},`Lv.${L.n} ${L.name}`),lvMeter(L.n),h('span',{class:'mut'},'▾ 変更'));}
function openLevel(){let lv=app.room.level;const box=h('div',{class:'col'});let m;
  const draw=()=>{const L=ADB.LEVELS[lv-1];const hint=GD(app.room.gameId).levelHint||ADB.LEVEL_HINT[app.room.gameId]||'ゲームによって、ミスの確率・読みの深さ・操作の速さが変わります。';
    box.replaceChildren(h('div',{class:'row'},h('h3',{class:'grow'},'CPUの強さを選ぶ'),h('button',{class:'btn sm',onclick:()=>m.remove()},'閉じる')),
      h('div',{class:'lvgrid',role:'group','aria-label':'強さ1〜10'},ADB.LEVELS.map(x=>h('button',{class:'lvb'+(x.n===lv?' on':''),style:{'--c':`hsl(${130-(x.n-1)*13} 65% 45%)`},'aria-pressed':x.n===lv,onclick:()=>{lv=x.n;ADB.snd.play('click');draw();}},x.n))),
      h('div',{class:'lvmid'},lvMeter(lv)),h('div',{class:'lvname'},`Lv.${L.n} ${L.name}`),h('div',{class:'tagc'},'目安:'+L.tag),h('div',null,L.desc),h('div',{class:'mut'},hint),
      h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:()=>{app.room.level=lv;store.set('level',lv);ADB.snd.play('mana');m.remove();render();}},`Lv.${lv} に決定`)));};
  draw();m=ADB.modal(box);}
// ---------- roulette ----------
let roulBusy=false;
function runRoulette(o){const ids=o.ids&&o.ids.length?o.ids:ADB.GAME_IDS;const N=ids.length;let i=0,timer=null,done=false;
  const cards=ids.map(g=>h('div',{class:'rcard'},h('div',{class:'rname'},ADB.GAMES[g]?ADB.GAMES[g].name:g),h('div',{class:'mut'},ADB.GAMES[g]?ADB.GAMES[g].desc:'')));
  const title=h('h2',{class:'rtitle'},'抽選中…');const skip=h('button',{class:'btn sm',onclick:()=>{clearTimeout(timer);i=o.total;decide();}},'スキップ');
  const m=h('div',{class:'modal roulette'},h('div',{class:'box card center'},title,h('div',{class:'rgrid',style:N>4?{gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))'}:null},cards),skip));document.body.append(m);
  const lit=p=>cards.forEach((c,k)=>c.classList.toggle('lit',k===p));const slow=matchMedia('(prefers-reduced-motion: reduce)').matches?0.35:1;
  function step(){lit((o.st+i)%N);ADB.snd.play('tick',i);if(i>=o.total){decide();return;}const delay=(55+340*Math.pow(i/o.total,2.3))*slow;i++;timer=setTimeout(step,delay);}
  function decide(){if(done)return;done=true;lit(o.w);cards[o.w].classList.add('won');title.textContent='決定! '+(ADB.GAMES[ids[o.w]]?ADB.GAMES[ids[o.w]].name:'');skip.remove();ADB.snd.play('decide');
    setTimeout(()=>{m.remove();o.onDone&&o.onDone();},1500);}
  step();}
function startRoulette(){if(roulBusy)return;roulBusy=true;const ids=ADB.GAME_IDS.filter(g=>GD(g).implemented!==false&&ADB.meta.isOpen(g)),N=ids.length;const w=Math.floor(Math.random()*N),st=Math.floor(Math.random()*N),total=20+((w-st+N)%N);
  if(isOnline()&&app.net)app.net.send({t:'roulette',w,st,total,ids});
  runRoulette({w,st,total,ids,onDone:()=>{roulBusy=false;hostSetGame(ids[w],true);}});}
// ---------- sound: scene per screen + mute button ----------
function sceneFor(){return app.screen==='play'&&app.room&&app.room.gameId?(GD(app.room.gameId).bgm||app.room.gameId):'menu';}
function muteBtn(){const b=h('button',{class:'mutebtn','aria-label':'音のオン/オフ',onclick:()=>{ADB.snd.setMute(!ADB.snd.muted);b.textContent=ADB.snd.muted?'🔇':'🔊';if(!ADB.snd.muted)ADB.snd.play('click');}},ADB.snd.muted?'🔇':'🔊');return b;}
// ---------- online ----------
function closeNet(){app.joinRoom=null;clearInterval(app.joinPoll);stopQuick();if(app.net){try{app.net.h={};app.net.close();}catch(e){}}app.net=null;app.netState='none';app.netPath=null;clearTimeout(app.graceT);}
function makeNet(){closeNet();const n=new ADB.Net({
  onstate:(s)=>{app.netState=s;if(s!=='connected'){const p=document.querySelector('.netpanel');if(p){document.querySelectorAll('.netpanel').forEach(e=>e.remove());if(isOnline())document.body.append(netPanel());}}},
  onopen:()=>{stopQuick();clearTimeout(app.joinTm);ADB.snd.play('online');if(ADB.voice)ADB.voice.event('net',{kind:'ok'});app.netState='connected';if(app.connModal){app.connModal.remove();app.connModal=null;}ADB.toast('接続しました');clearTimeout(app.graceT);
    app.verWarn=null;
    if(app.role==='guest')n.send({t:'hello',proto:1,ver:ADB.VERSION,name:myName(),char:store.get('char','chrono'),id:ADB.uid()});render();
    setTimeout(()=>n.path().then(p=>{app.netPath=p;refreshNetPanel();}),700);},   // how are we connected? (LAN / internet / relay)
  // "other networks" mode is ON by default: public STUN servers let two devices on different Wi-Fi / mobile data find each other
  // (they learn your public IP address). Turn it off in the connection screen to stay on the local network only.
  ice:ADB.Net.iceServers(store.get('stun',true)),
  // when the direct link cannot be made (cafe / free / school / mobile Wi-Fi), game messages go through an encrypted public relay (js/mqttlink.js).
  // It follows the "other networks" switch: with that OFF nothing leaves the local network.
  relay:!!store.get('stun',true)&&!!store.get('relayfb',true),
  onnote:t=>{if(app.connModal&&app.connUi&&app.netState!=='connected')app.connUi.msg.textContent=t;},
  onmessage:onNet,onclose:onLost,onfail:connFailed});app.net=n;return n;}
function refreshNetPanel(){document.querySelectorAll('.netpanel').forEach(e=>e.remove());if(isOnline()&&['lobby','setup','result','play'].includes(app.screen))document.body.append(netPanel());}
// the connection could not be made (not a disconnect): say what to check
function connFailed(g){ADB.snd.play('warn');if(ADB.voice)ADB.voice.event('net',{kind:'fail'});const stunOn=store.get('stun',true);
  const relayOn=stunOn&&store.get('relayfb',true);
  const why=stunOn?(relayOn?(g&&g.relayTried?'直接も、中継サーバー経由でもつながりませんでした。':''):'「つながらないとき中継サーバーを使う」がOFFです。'):'「違うWi-Fi・スマホ回線の相手ともつなぐ」がOFFです。違うWi-Fi・スマホ回線の相手とつなぐには、両方の端末でONにしてください。';
  const txt='つながりませんでした。'+why+'両方の端末でこのページ/アプリを開いたまま、もう一度お試しください。両方の「違うWi-Fi・スマホ回線の相手ともつなぐ」「つながらないとき中継サーバーを使う」がONか確認してください。通信がとても制限されたネットワーク(一部の会社・学校のWi-Fiなど)では、中継サーバーにもつながらないことがあります。別の回線(スマホのテザリングなど)でもお試しください。';
  if(app.connModal&&app.connUi){app.connUi.msg.textContent=txt;app.connUi.enable();}else ADB.toast('接続できませんでした。もう一度お試しください');
  // host: one answer is used up per invitation, so publish a fresh invitation under the SAME link; the guest can simply try again
  if(app.role==='host'&&app.quick){const room=app.quick.room;
    quickHost(null,room).then(()=>{if(app.connModal&&app.connUi)app.connUi.msg.textContent=txt+' 同じリンクのまま招待を作り直しました。相手にもう一度、リンクを開いてもらってください。';}).catch(()=>{});}
  render();}
function checkVer(v){const mine=ADB.VERSION;if(String(v||'')===mine){app.verWarn=null;return;}
  app.verWarn=String(v||'不明');ADB.toast(`相手のバージョン(${app.verWarn})が自分(${mine})と違います。動作が不安定なときは、どちらも最新版にしてください`);render();}
function onLost(){ADB.first.cancel();app.netState='lost';ADB.snd.play('warn');if(ADB.voice)ADB.voice.event('net',{kind:'lost'});
  if(app.room&&app.room.phase==='play'){ADB.toast('接続が切れました。30秒以内に復帰しなければ試合は終了します');
    clearTimeout(app.graceT);app.graceT=setTimeout(()=>{if(app.netState==='connected')return;
      if(app.role==='host'&&app.room.phase==='play'){const w=0;if(app.match){settle();app.match.s.over=true;}app.room.result=null;endGame({winner:w,reason:'disconnect',scores:null,detail:null,ms:0});}
      else{teardownPlay();app.room.phase='games';app.screen='lobby';render();}},30000);}
  else{ADB.toast('接続が切れました');if(app.room){app.room.players[1].name=app.role==='host'?'(未接続)':app.room.players[1].name;}}
  render();}
function onNet(m){const r=app.room;
  if(m.t==='roulette'&&app.role==='guest'){runRoulette({w:m.w,st:m.st,total:m.total,ids:Array.isArray(m.ids)?m.ids.filter(x=>typeof x==='string'&&ADB.GAMES[x]):null,onDone:()=>{}});return;}
  if(m.t==='ver'&&app.role==='guest'){checkVer(m.ver);return;}
  if(m.t==='hello'&&app.role==='host'){checkVer(m.ver);app.net.send({t:'ver',ver:ADB.VERSION});const p=r.players[1];p.name=cleanName(m.name)||'Player 2';p.char=ADB.CHARS[m.char]&&ADB.CHAR_IDS.includes(m.char)?m.char:'nox';p.id=String(m.id||'').slice(0,20);p.ctl='remote';p.ready=false;pushRoom();return;}
  if(m.t==='profile'&&app.role==='host'){const p=r.players[1];if(m.name!=null)p.name=cleanName(m.name)||'Player 2';if(m.char&&ADB.CHAR_IDS.includes(m.char))p.char=m.char;resetReady();pushRoom();return;}
  if(m.t==='decline'&&app.role==='host'&&typeof m.g==='string'){ADB.toast(`${r.players[1].name}が「${gname(m.g)}」を辞退しました。ほかのゲームを選んでください`);r.phase='games';r.gameId=null;resetReady();app.screen='lobby';pushRoom();return;}
  if(m.t==='ready'&&app.role==='host'){r.players[1].ready=!!m.v;pushRoom();return;}
  if(m.t==='act'&&app.role==='host'){const res=submitAuth(1,m.a);if(res.err){app.net.send({t:'reject',reason:res.err});sendState([]);}return;}
  if(m.t==='room'&&app.role==='guest'){const prev=app.room?app.room.phase:null;app.room=m.room;
    if(m.room.phase==='result'&&prev!=='result'){metaResult(m.room.result,m.room);hideGameEnd();app.screen='result';teardownPlay();ADB.snd.play(m.room.result&&m.room.result.winner===1?'win':m.room.result&&m.room.result.winner===-1?'click':'lose');render();return;}
    if(m.room.phase==='games'){teardownPlay();app.screen='lobby';}else if(m.room.phase==='setup'){teardownPlay();app.screen='setup';setTimeout(guestGameCheck,0);}else if(m.room.phase==='play'&&app.screen!=='play'){}
    render(app.screen==='play'?false:true);return;}
  if(m.t==='start'&&app.role==='guest'){app.room=m.room;teardownPlay();app.skillFlash=[0,0];const g=m.room.gameId,mod=MODS[g];app.panic=[false,false];
    if(!mod){ADB.toast('このゲームは、お使いのバージョンでは対応していません');return;}
    if(isRT(g)){app.fcInit={seed:m.seed,first:m.first};const st=mod.init(ADB.clone(m.room.rules),m.seed,m.first,[m.room.players[0].char,m.room.players[1].char],'rt');app.screen='play';mountFC(st,false);render(true);}
    else{const s=mod.init(ADB.clone(m.room.rules),m.seed,m.first,[m.room.players[0].char,m.room.players[1].char]);const now=Date.now();app.match={mod,s,clocks:[45000,45000],turnAt:now,startAt:now,ev:[]};app.hist=[{seat:-1,desc:'対戦開始',s,ev:[]}];app.screen='play';render();}return;}
  if(m.t==='state'&&app.role==='guest'){if(!app.match)return;const mm=app.match;if(mm.s.g==='rune'&&m.s.mana[1]>=5&&mm.s.mana[1]<5)ADB.snd.play('mana',0,.35);mm.s=m.s;mm.clocks=m.clocks;mm.turnAt=Date.now();noteEvents(m.ev);if(m.desc)app.hist.push({seat:m.seat,desc:m.desc,s:m.s,ev:m.ev||[]});
    const redraw=()=>{if(app.match===mm&&app.screen==='play')render();};
    if(mm.s.g==='rune'&&ADB.anim.play({ev:m.ev||[],final:m.s,N:m.s.N,who:whoIs,render:redraw,done:redraw}))return;
    if(app.screen==='play')render();return;}
  if(m.t==='gend'){const d=Math.max(0,Math.min(10000,+m.d||0)),nt=String(m.n||'').slice(0,80);setTimeout(()=>{if(app.room&&app.room.phase!=='result')showGameEnd(nt);},d);return;}
  if(m.t==='reject'){ADB.snd.play('err');return;}
  if(m.t==='jk'){if(app.role==='host'&&ADB.first.hostChoose(m))return;ADB.first.onMsg(m,firstOpts());return;}
  if(m.t==='retire'&&app.role==='host'){endRetire(1);return;}
  if(m.t==='leave'){ADB.toast('相手が退出しました');closeNet();app.netState='lost';if(app.room){app.room.players[1].name=app.role==='host'?'(未接続)':app.room.players[1].name;app.room.phase='games';}teardownPlay();app.screen='lobby';render();return;}
  if(m.t==='aux'){const u=ADB.ui[r&&r.gameId];if(u&&u.onAux&&m.d!==undefined){try{u.onAux(m.d);}catch(e){console.error(e);}}return;}
  if(['fc','fcs','fcc','rt'].includes(m.t)&&app.fc){app.fc.onMsg(m);}}
function netPanel(){const st=app.netState;const cls={connected:'g',connecting:'y',offer_wait:'y',answer_wait:'y',lost:'r',failed:'r'}[st]||'n';
  const label={none:'未接続',offer_wait:'待機中(招待コード発行済み)',answer_wait:'応答コードをホストへ返してください',connecting:'接続中…',connected:'接続済み',lost:'切断されました',failed:'接続できませんでした',closed:'未接続'}[st]||st;
  const opp=app.room&&app.room.players[app.role==='host'?1:0];
  return h('div',{class:'netpanel'},h('div',null,h('b',null,'対戦相手を接続')),h('div',null,h('span',{class:'dot '+cls}),label,st==='connected'&&app.net?` (${app.net.rtt||'-'}ms)`:''),
    st==='connected'&&opp?h('div',{class:'mut'},`相手:${opp.name} / `+({lan:'同じネットワーク内で直接通信',internet:'インターネット越しに直接通信',relay:'中継サーバー経由(暗号化・少し遅れます)'}[app.netPath]||'P2P直接通信')):null,
    st==='connected'&&app.verWarn?h('div',{class:'banner'},`⚠ バージョン違い(相手 ${app.verWarn} / 自分 ${ADB.VERSION})`):null,
    h('div',{class:'row',style:{marginTop:'6px'}},h('button',{class:'btn sm',onclick:openConn},st==='connected'?'接続情報':'接続する'),h('button',{class:'btn sm',onclick:()=>{leaveRoom();}},'退出')));}
function copyText(t,btn){const done=()=>{if(btn){const o=btn.textContent;btn.textContent='コピーしました';setTimeout(()=>btn.textContent=o,1500);}};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(done,()=>fallback());}else fallback();
  function fallback(){const ta=document.createElement('textarea');ta.value=t;document.body.append(ta);ta.select();try{document.execCommand('copy');done();}catch(e){ADB.toast('手動でコードを選択してコピーしてください');}ta.remove();}}
const inviteLink=c=>siteBase()+'#join='+c;
// ---- link join (relay) ----
const siteBase=()=>isWeb()?location.origin+location.pathname:ADB.SITE;
const roomLink=r=>siteBase()+'?openExternalBrowser=1#j='+r;               // short: https://.../play/?openExternalBrowser=1#j=K7QM2XJ9PA  (LINE opens such a link in the phone's own browser)
const appLink=r=>'arcanaduel://j/'+r;               // opens the installed exe (the browser asks "open the app?")
function parseRoom(txt){txt=String(txt||'').trim();const m=/[#?&]j=([A-Za-z0-9]{6,16})/.exec(txt)||/arcanaduel:\/\/j\/([A-Za-z0-9]{6,16})/i.exec(txt);
  if(m)return m[1].toUpperCase();return /^[A-Za-z0-9]{6,16}$/.test(txt)?txt.toUpperCase():null;}
function stopQuick(){if(app.quick){try{app.quick.stop();}catch(e){}clearTimeout(app.quick.tm);app.quick=null;}}
// host: publish the offer under a new room id, then accept the first answer that shows up (no copy & paste)
async function quickHost(setStatus,sameRoom){
  stopQuick();const n=makeNet();const code=await n.hostCreate();const room=sameRoom||ADB.relay.newRoom();
  await ADB.relay.post(room,'O',code);
  const q=app.quick={room,tm:setTimeout(stopQuick,11*60*1000),stop:ADB.relay.watch(room,'A',async ans=>{
    try{await n.hostAccept(ans);if(setStatus)setStatus('相手が参加しました。接続しています…');}catch(e){/* an old / duplicate answer */}})};
  return q.room;}
// guest: fetch the offer, post the answer; the host connects by itself
async function quickJoin(room,setStatus){
  app.joinRoom=room;stopQuick();setStatus('招待を探しています…');
  const offer=await ADB.relay.latest(room,'O',9000);
  if(!offer)throw new Error('招待が見つかりません。リンクが古いか、ホストが招待を作り直したかもしれません');
  setStatus('接続の準備をしています…(数秒かかります)');
  const n=makeNet();app.joinRoom=room;                    // (makeNet closes the previous connection and clears joinRoom: set it again)
  const ans=await n.guestJoin(offer);
  await ADB.relay.post(room,'A',ans);
  setStatus('ホストの応答を待っています…');
  // Phones suspend a page that is in the background (the host was sharing the link in another app): the host then publishes a NEW offer under the same
  // link, and the answer sent for the old one is useless. So keep looking for a newer offer and answer it too (a few minutes at most, slow polling).
  clearInterval(app.joinPoll);let tries=0;
  app.joinPoll=setInterval(async()=>{
    if(app.netState==='connected'||app.joinRoom!==room||app.mode!=='online'||++tries>28){clearInterval(app.joinPoll);return;}
    try{const o=await ADB.relay.latest(room,'O',0);
      if(o&&o!==offer&&app.netState!=='connected'&&app.joinRoom===room){clearInterval(app.joinPoll);ADB.toast('ホストが招待を更新したので、もう一度つなぎます');quickJoin(room,setStatus).catch(()=>{});}}catch(e){}},8000);}
// ---- in-app browsers (Discord / LINE / X ... open links in their own small browser, which is closed when you go back to the app) ----
// Known ones are recognised by the user agent. Discord's own in-app browser looks like a normal Chrome / Safari, so it cannot be recognised:
// that is why the page keeps working without leaving it (the link connects by itself), and the manual code exchange shows a warning.
function inAppName(){const u=navigator.userAgent||'';if(/ArcanaDuelApp|Electron/i.test(u))return null;
  const m=/(FBAN|FBAV|FB_IAB|Instagram|Line\/|LIAPP|Twitter|MicroMessenger|KAKAOTALK|NAVER\(inapp|Snapchat|Discord|Slack|TikTok|musical_ly|BytedanceWebview)/i.exec(u);if(m)return m[1];
  if(/Android/.test(u)&&/; wv\)/.test(u))return'WebView';
  const stand=navigator.standalone===true||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches);
  if(isIOS()&&!/Safari\//.test(u)&&!stand)return'WebView';return null;}
function openInChromeUrl(link){const m=/^https?:\/\/([^\/]+)(\/[^#]*)?(#.*)?$/.exec(link);if(!m)return null;return'intent://'+m[1]+(m[2]||'/')+(m[3]||'')+'#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(link)+';end';}
function iabBanner(how,tab){
  const nm=inAppName(),link=app.joinHint?roomLink(app.joinHint):siteBase();
  const copy=h('button',{class:'btn sm',onclick:function(){copyText(link,this);}},'このページのリンクをコピー');
  const droid=/Android/.test(navigator.userAgent)&&openInChromeUrl(link);
  const chrome=droid?h('button',{class:'btn sm',onclick:()=>{location.href=droid;}},'Chromeで開く(Android)'):null;
  if(nm)return h('div',{class:'banner'},h('div',null,'⚠ アプリ内ブラウザで開いている可能性があります。'),
    h('div',{class:'mut'},'アプリ内ブラウザでは、アプリに戻るとこのページが閉じて、接続が切れることがあります。画面の「…」や共有ボタンから「ブラウザで開く」(Chrome / Safari)を選んで、開き直してください。上のボタンでリンクをコピーして、ブラウザに貼り付けてもかまいません。'),
    h('div',{class:'row'},copy,chrome));
  if(how==='manual'&&tab==='guest')return h('div',{class:'mut'},'応答コードをホストへ送る間も、このページを閉じないでください。Discord・LINEなどのアプリ内ブラウザで開いていると、アプリに戻ったときにこのページが閉じて、応答コードが使えなくなります。その場合は、「リンクで接続(かんたん)」を使うか、ブラウザで開き直してください(Discordは「設定 → アプリの設定 → ウェブブラウザ」で外部ブラウザを選べます)。');
  return null;}
// ---- manual code exchange helpers ----
// optional TURN relay (advanced): pasted JSON is kept in this browser only (localStorage 'adb.turn') and used when a direct connection is impossible
function turnBox(){
  const ta=h('textarea',{placeholder:'[{"urls":["turn:turn.example.com:3478","turns:turn.example.com:443?transport=tcp"],"username":"...","credential":"..."}]',style:{minHeight:'80px'}});
  const cur=store.get('turn',null);if(Array.isArray(cur))ta.value=JSON.stringify(cur);
  const save=()=>{let v;try{v=JSON.parse(ta.value);}catch(e){ADB.toast('JSONの形式が正しくありません');return;}
    if(!Array.isArray(v)||!v.length||!v.every(x=>x&&(typeof x.urls==='string'||Array.isArray(x.urls))))   {ADB.toast('[{"urls":...,"username":...,"credential":...}] の形で入れてください');return;}
    store.set('turn',v);ADB.toast('保存しました。招待を作り直してください');};
  return h('details',{class:'more'},h('summary',null,'上級者向け:中継(TURN)サーバー'),
    h('div',{class:'mut'},'直接つなげないネットワーク(会社・学校・一部のスマホ回線など)用です。無料のTURN(metered.ca、Cloudflare Realtime TURN など)のアカウントで作った接続情報を、JSONの配列で貼り付けます。この端末にだけ保存されます。使われるのは、直接つながらないときだけです。通信は暗号化されますが、中継サービスを通ります。'),
    ta,h('div',{class:'row'},h('button',{class:'btn sm',onclick:save},'保存'),h('button',{class:'btn sm',onclick:()=>{store.set('turn',null);ta.value='';ADB.toast('削除しました');}},'削除')));}
function shareText(text,btn){
  if(navigator.share){navigator.share({title:'ARCANA DUEL BOX',text}).catch(()=>{});return;}
  copyText(text,btn);}
function pasteInto(ta){
  if(navigator.clipboard&&navigator.clipboard.readText)navigator.clipboard.readText().then(v=>{ta.value=v.trim();ta.dispatchEvent(new Event('input'));},()=>ADB.toast('貼り付けできません。入力欄を長押しして「貼り付け」を選んでください'));
  else ADB.toast('入力欄を長押しして「貼り付け」を選んでください');}
function openConn(opt){if(!opt||opt.target)opt={};if(app.connModal){app.connModal.remove();}
  if(opt.room)app.joinHint=opt.room;
  const box=h('div',{class:'col'});let tab=app.role||'host';let how=opt.room?'quick':opt.invite?'manual':store.get('connHow','quick');
  const selAll=e=>{try{e.target.select();}catch(x){}};
  const close=()=>{if(app.connModal){app.connModal.remove();app.connModal=null;}};
  const draw=()=>{box.replaceChildren();const st=app.netState;
    box.append(h('div',{class:'row'},h('h3',{class:'grow'},'対戦相手を接続(P2P)'),h('button',{class:'btn sm',onclick:close},'閉じる')));
    if(st==='connected'){box.append(h('div',{class:'banner'},'接続済みです'),h('div',{class:'mut'},`通信遅延 ${app.net.rtt||'-'}ms`));return;}
    const msg=h('div',{class:'mut',role:'status'});app.connUi={msg,enable:()=>{}};
    box.append(h('div',{class:'row'},h('button',{class:'btn'+(tab==='host'?' on':''),onclick:()=>{tab='host';app.role='host';if(app.room)app.room.players[1].ctl='remote';draw();}},'ホスト(招待する)'),h('button',{class:'btn'+(tab==='guest'?' on':''),onclick:()=>{tab='guest';app.role='guest';draw();}},'参加(招待を受ける)')),
      h('div',{class:'row'},h('button',{class:'btn sm'+(how==='quick'?' on':''),onclick:()=>{how='quick';store.set('connHow',how);draw();}},'リンクで接続(かんたん)'),h('button',{class:'btn sm'+(how==='manual'?' on':''),onclick:()=>{how='manual';store.set('connHow',how);draw();}},'コードを手で渡す(サーバー不使用)')));
    // connection range: LAN only (default) or internet (public STUN; both players must turn it on)
    const stun=h('input',{type:'checkbox',id:'stunck',checked:!!store.get('stun',true),onchange:e=>{store.set('stun',e.target.checked);msg.textContent='設定を変えたので、招待を作り直してください(参加側は、もう一度「参加する」)。';}});
    const stunBox=h('label',{class:'stunbox',for:'stunck'},stun,h('span',null,h('b',null,'違うWi-Fi・スマホ回線の相手ともつなぐ(標準でON)'),h('br'),'公開STUNサーバー(Google/Cloudflare)で、あなたの公開IPアドレスを調べて相手に伝えます。違うネットワークの相手とつなぐには、両方の端末でONが必要です。OFFにすると同じWi-Fi/LAN内だけになり、外部へは何も送りません。ONでも、通信が制限されたネットワーク(会社・学校・一部のスマホ回線)ではつながらないことがあります。'));
    const relayCk=h('input',{type:'checkbox',id:'relayck',checked:!!store.get('relayfb',true),onchange:e=>{store.set('relayfb',e.target.checked);msg.textContent='設定を変えたので、招待を作り直してください(参加側は、もう一度「参加する」)。';}});
    const relayBox=h('label',{class:'stunbox',for:'relayck'},relayCk,h('span',null,h('b',null,'つながらないとき、中継サーバー経由で通信する(標準でON)'),h('br'),'カフェ・無料Wi-Fi・学校・スマホ回線など、直接つなげないときだけ使います。公開の無料サーバー(HiveMQ / EMQX / Mosquitto)を通りますが、通信内容は暗号化され、サーバーには読めません(鍵は招待の中にだけあります)。無料の公開サーバーなので、混み合うと遅くなったり、つながらないことがあります。リアルタイムのゲームは、遅れが出ます。「違うWi-Fi・スマホ回線の相手ともつなぐ」がOFFのときは使われません。'));
    const iab=tab==='guest'||opt.room?iabBanner(how,tab):null;if(iab)box.append(iab);
    const web=isWeb();
    if(how==='quick'){
      const more=h('details',{class:'more'},h('summary',null,'くわしい説明 / 別のネットワークとつなぐ'),
        h('div',{class:'mut'},'リンクの受け渡しには、接続用の情報(IPアドレスを含む)だけを、公開の中継サービス(ntfy.sh)で一時的にやり取りします。ゲームの内容は端末どうしで直接通信します(直接つなげないときだけ、暗号化した中継サーバー経由になります)。'),
        tab==='host'?h('div',{class:'mut'},'「アプリ版用リンク」は、相手がPC版アプリ(exe)を入れているときに使います(開くとき「アプリを開きますか?」と聞かれます)。普通のリンクは、ブラウザ/インストール版でそのまま参加できます。'):null,
        stunBox,relayBox,turnBox(),
        h('div',{class:'mut'},'つながらない場合:招待の作り直し、同じWi-Fiでの再試行、両方で「違うWi-Fi・スマホ回線の相手ともつなぐ」と「中継サーバー」をON、または上の「コードを手で渡す」方式をお試しください。すべての回線での接続は保証されません。'));
      box.append(h('div',{class:'mut'},tab==='host'?'リンクを相手に送るだけでつながります。':'招待リンクを開くだけでつながります(開いていれば自動で参加します)。'));
      if(tab==='host'){
        const out=h('input',{type:'text',readonly:true,placeholder:'ここに招待リンクが表示されます',onclick:selAll,style:{display:app.quick?'':'none'}});
        if(app.quick)out.value=roomLink(app.quick.room);
        const btns=h('div',{class:'codebtns',style:{display:app.quick?'':'none'}});
        const fill=room=>{out.style.display='';btns.style.display='';out.value=roomLink(room);btns.replaceChildren(
          h('button',{class:'btn',onclick:function(){copyText(roomLink(room),this);}},'リンクをコピー'),
          navigator.share?h('button',{class:'btn',onclick:()=>shareText(roomLink(room))},'共有…'):null,
          h('button',{class:'btn',onclick:function(){copyText(appLink(room),this);}},'アプリ版用リンクをコピー'));};
        if(app.quick)fill(app.quick.room);
        const gen=h('button',{class:'btn pri',onclick:async()=>{gen.disabled=true;msg.textContent='招待リンクを作っています…(数秒かかります)';
          try{const room=await quickHost(t=>{msg.textContent=t;});fill(room);msg.textContent='このリンクを相手に送ってください。相手が開くと自動でつながります(10分有効・1回限り)。';}catch(e){msg.textContent='エラー:'+e.message;}gen.disabled=false;}},app.quick?'招待リンクを作り直す':'招待リンクを作る');
        box.append(gen,out,btns,msg,more);
      }else{
        const inp=h('input',{type:'text',placeholder:'招待リンク、または招待ID(10文字)を貼り付け','aria-label':'招待リンク'});
        const go_=h('button',{class:'btn pri',onclick:async()=>{const room=parseRoom(inp.value);if(!room){msg.textContent='招待リンクか招待IDを入れてください';return;}
          go_.disabled=true;try{await quickJoin(room,t=>{msg.textContent=t;});
            clearTimeout(app.joinTm);app.joinTm=setTimeout(()=>{if(app.netState!=='connected'&&app.netState!=='failed'&&app.connModal)msg.textContent='つながりませんでした。ホストの画面が開いているか、「違うWi-Fi・スマホ回線の相手ともつなぐ」を両方ONにしているか確認し、もう一度お試しください。';go_.disabled=false;},45000);
          }catch(e){msg.textContent='エラー:'+e.message;go_.disabled=false;}}},'参加する');
        app.connUi.enable=()=>{go_.disabled=false;};
        box.append(inp,h('div',{class:'row'},h('button',{class:'btn sm',onclick:()=>pasteInto(inp)},'📋 貼り付け'),go_),msg,more);
        if(opt.room){inp.value=opt.room;opt.room=null;msg.textContent='招待リンクを開きました。自動で参加します…';setTimeout(()=>go_.click(),80);}
      }
    }else{
      box.append(h('div',{class:'mut'},'コードの受け渡しにサーバーは使いません。コードは信頼できる相手とだけ共有してください(直接つなげないときだけ、コードの中の鍵で暗号化した中継サーバー経由になります)。'),stunBox,relayBox);
      if(tab==='host'){const out=h('textarea',{readonly:true,placeholder:'ここに招待コードが表示されます',onclick:selAll});const ans=h('textarea',{placeholder:'相手から返された応答コードを貼り付け'});
        const setBtns=on=>[cp,lk,sh].forEach(b=>{if(b)b.disabled=!on;});
        const gen=h('button',{class:'btn pri',onclick:async()=>{gen.disabled=true;msg.textContent='招待コードを作成中…(数秒かかります)';try{stopQuick();const n=makeNet();const c=await n.hostCreate();out.value=c;msg.textContent='招待コードを相手に送ってください(有効10分・1回限り)。';setBtns(true);}catch(e){msg.textContent='エラー:'+e.message;}gen.disabled=false;}},'招待コードを発行');
        const cp=h('button',{class:'btn',disabled:true,onclick:()=>copyText(out.value,cp)},'コードをコピー');
        const lk=web?h('button',{class:'btn',disabled:true,onclick:()=>copyText(inviteLink(out.value),lk)},'(長い)招待リンクをコピー'):null;
        const sh=navigator.share?h('button',{class:'btn',disabled:true,onclick:()=>shareText(web?inviteLink(out.value):out.value,sh)},'共有…'):null;
        const go_=h('button',{class:'btn pri',onclick:async()=>{try{if(!app.net)throw new Error('先に招待コードを発行してください');msg.textContent='接続中…';await app.net.hostAccept(ans.value);msg.textContent='接続を確立しています…';}catch(e){msg.textContent='エラー:'+e.message;}}},'P2P接続を開始');
        const ps=h('button',{class:'btn sm',onclick:()=>pasteInto(ans)},'📋 貼り付け');
        box.append(h('div',{class:'field'},h('label',null,'1. 招待コード(相手へ個別送信)'),gen,out,h('div',{class:'codebtns'},cp,lk,sh)),h('div',{class:'field'},h('label',null,'2. 応答コードを貼り付け'),ans,h('div',{class:'row'},ps,go_)),msg);}
      else{const inv=h('textarea',{placeholder:'ホストから受け取った招待コードを貼り付け'});const out=h('textarea',{readonly:true,placeholder:'ここに応答コードが表示されます',onclick:selAll});
        const cp=h('button',{class:'btn',disabled:true,onclick:()=>copyText(out.value,cp)},'応答コードをコピー');
        const sh=navigator.share?h('button',{class:'btn',disabled:true,onclick:()=>shareText(out.value,sh)},'共有…'):null;
        const gen=h('button',{class:'btn pri',onclick:async()=>{gen.disabled=true;msg.textContent='応答コードを作成中…(数秒かかります)';try{const n=makeNet();const c=await n.guestJoin(inv.value);out.value=c;cp.disabled=false;if(sh)sh.disabled=false;msg.textContent='応答コードをホストへ返してください。ホストが接続を開始すると自動でつながります。';}catch(e){msg.textContent='エラー:'+e.message;}gen.disabled=false;}},'応答コードを発行');
        const ps=h('button',{class:'btn sm',onclick:()=>pasteInto(inv)},'📋 貼り付け');
        box.append(h('div',{class:'field'},h('label',null,'1. 招待コードを貼り付け'),inv,h('div',{class:'row'},ps,gen)),h('div',{class:'field'},h('label',null,'2. 応答コードをホストへ返す'),out,h('div',{class:'codebtns'},cp,sh)),msg);
        if(opt.invite){inv.value=opt.invite;opt.invite=null;msg.textContent='招待リンクから招待コードを入力しました。応答コードを作成します…';setTimeout(()=>gen.click(),60);}}
    }
    if(how==='manual')box.append(h('div',{class:'mut'},'つながらない場合:招待の作り直し、同じWi-Fiでの再試行、両方で「違うWi-Fi・スマホ回線の相手ともつなぐ」と「中継サーバー」をON、または「リンクで接続」をお試しください。すべての回線での接続は保証されません。'));};
  draw();app.connModal=ADB.modal(box);}
// ---------- boot ----------
app.render=render;
document.body.append(muteBtn());
G.addEventListener('beforeunload',()=>{if(app.net)app.net.send({t:'leave'});});
render();
// installable app: the service worker only runs on https (or localhost); the file version / exe skip it
if('serviceWorker' in navigator&&isWeb()&&secureCtx()){window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{});});}
// an invite link (...#join=ADB1.xxxx) opens the guest side of the connection screen with the code filled in
// (also handled when the app is already open and only the #... part of the URL changes)
function joinFromHash(){const h0=location.hash||'';
  const mj=/^#j=([A-Za-z0-9]{6,16})$/.exec(h0),mc=/^#join=(ADB1\.[A-Za-z0-9_-]+)$/.exec(h0);if(!mj&&!mc)return;
  try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}
  if(app.screen==='play'){ADB.toast('対戦中なので、招待リンクは使えません。終わってからもう一度開いてください');return;}
  const run=()=>{teardownPlay();startMode('online');app.role='guest';openConn(mj?{room:mj[1].toUpperCase()}:{invite:mc[1]});};
  if(!store.get('name',''))askName(run);else run();}
G.addEventListener('hashchange',joinFromHash);
// Phones suspend a page that is in the background (e.g. while the invite link is being shared in another app): its pending connection dies.
// When the page comes back and nobody has connected yet, the host publishes a fresh offer under the SAME link, and a guest joins again.
document.addEventListener('visibilitychange',()=>{if(document.hidden||app.netState==='connected')return;
  if(app.role==='host'&&app.quick&&app.mode==='online'){const room=app.quick.room;setTimeout(async()=>{
    if(app.netState==='connected'||app.role!=='host'||!app.quick||app.quick.room!==room)return;
    const n=app.net;if(n&&n.used)return;                                      // an answer was already accepted: the direct / relay link is being made
    try{const a=n&&await ADB.relay.latest(room,'A',0);if(a&&app.net===n&&!n.used){await n.hostAccept(a);ADB.toast('相手の参加を受け付けました。接続しています…');return;}}catch(e){/* the answer is for an older offer: publish a new one */}
    if(app.netState!=='connected'&&app.role==='host'&&app.quick)quickHost(null,room).then(()=>ADB.toast('接続を準備し直しました')).catch(()=>{});},600);}
  else if(app.role==='guest'&&app.joinRoom&&app.mode==='online'){const room=app.joinRoom;setTimeout(()=>{if(app.netState!=='connected'&&app.role==='guest'&&app.joinRoom===room)quickJoin(room,()=>{}).then(()=>ADB.toast('もう一度、接続しています…')).catch(()=>{});},3500);}});
if(relKind())setTimeout(()=>checkReleaseUpdate(false),3000);
if(isWeb()){setTimeout(()=>checkUpdate(false),2000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastUpdChk>10*60*1000)checkUpdate(false);});}
joinFromHash();
})(window);
