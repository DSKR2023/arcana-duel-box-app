(function(G){
const ADB=G.ADB,h=ADB.h,store=ADB.store;
const root=document.getElementById('app');
const MODS={rune:ADB.rune,eclipse:ADB.eclipse,astral:ADB.astral,fallen:ADB.fallen};
const UI=()=>ADB.ui;
const DIFF=[{v:'easy',t:'易'},{v:'normal',t:'普通'},{v:'hard',t:'難'}];
const app=G.__adb=window.__adb={screen:'title',mode:null,role:null,net:null,netState:'none',room:null,match:null,fc:null,fcEl:null,skillFlash:[0,0],coverFor:-1,graceT:null,connModal:null,hist:[]};
const myName=()=>store.get('name','')||'Player 1';
const isOnline=()=>app.mode==='online';
const seatMe=()=>isOnline()?(app.role==='host'?0:1):0;
const isAuth=()=>!isOnline()||app.role==='host';
const gname=id=>ADB.GAMES[id]?ADB.GAMES[id].name:'';
function newRoom(){return{id:ADB.uid(),gameId:null,rules:{},bo:1,level:Math.max(1,Math.min(10,store.get('level',5)|0||5)),phase:'games',players:[{id:ADB.uid(),name:myName(),char:store.get('char','chrono'),ready:false,ctl:'human'},
  {id:ADB.uid(),name:'CPU',char:'gear',ready:true,ctl:'npc'}],stats:{rune:{w:[0,0],d:0},eclipse:{w:[0,0],d:0},fallen:{w:[0,0],d:0},astral:{w:[0,0],d:0}},series:null,result:null,gameNo:0};}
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
function render(force){
  ADB.snd.scene(sceneFor());wakeScreen(app.screen==='play');
  if(app.screen==='play'&&app.fc&&!force&&app.fcEl&&root.contains(app.fcEl))return;
  root.replaceChildren();document.querySelectorAll('.netpanel').forEach(e=>e.remove());
  const f=SCREENS[app.screen];if(f)root.append(f());
  if(lastScreen!==app.screen){lastScreen=app.screen;window.scrollTo(0,0);ADB.voice&&ADB.voice.screen(app.screen);}   // a new screen starts at the top (phones keep the old scroll position otherwise)
  if(isOnline()&&['lobby','setup','result','play'].includes(app.screen))document.body.append(netPanel());
}
// ---------- screens ----------
const SCREENS={};
const back=(to,label)=>h('button',{class:'btn sm',onclick:()=>{ADB.snd.play('click');to();}},label||'← 戻る');
SCREENS.title=()=>h('div',{class:'col title'},
  h('div',{class:'brand'},'ARCANA DUEL BOX / v'+ADB.VERSION),
  h('div',{class:'hero'},['chrono','nox','gear','sion','lumi'].map(c=>h('img',{src:ADB.img(c,'normal'),alt:ADB.CHARS[c].name}))),
  h('h1',null,'ARCANA DUEL BOX'),h('div',{class:'gold'},'アルカナ・デュエル・ボックス'),h('div',{class:'mut'},'魔導・機械・戦術を巡る、2人対戦ミニゲーム集'),
  h('div',{class:'menu'},app.newVer?h('button',{class:'btn pri',onclick:doUpdate},`🔄 新しいバージョン ${app.newVer.version} に更新`):null,app.newPc?h('button',{class:'btn pri',onclick:()=>window.open(app.newPc.url,'_blank')},`⬇ PC版の新バージョン ${app.newPc.version} をダウンロード`):null,h('button',{class:'btn pri',onclick:()=>{ADB.snd.play('click');if(!store.get('name','')){askName(()=>go('mode'));}else go('mode');}},'スタート'),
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
    h('div',{class:'card col'},ADB.voice.card(()=>render())),installCard());};
// ---------- install as an app (PWA) ----------
const isStandalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true;}catch(e){return false;}};
const isIOS=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isWeb=()=>location.protocol==='http:'||location.protocol==='https:';
const secureCtx=()=>window.isSecureContext===true;
function installCard(){
  let body;
  if(!isWeb())body=[h('div',{class:'mut'},'いま開いているのはファイル版(または配布版アプリ)です。スマホにインストールするには、公開されたWebページ(https)から開いてください。')];
  else if(isStandalone())body=[h('div',{class:'banner'},'アプリとして起動中です(インストール済み)')];
  else if(app.installEv)body=[h('div',{class:'mut'},'ホーム画面にアイコンを追加して、全画面のアプリとして起動できます。オフラインでも遊べます(オンライン対戦を除く)。'),
    h('button',{class:'btn pri',onclick:async()=>{const e=app.installEv;app.installEv=null;try{e.prompt();const r=await e.userChoice;ADB.toast(r&&r.outcome==='accepted'?'インストールしました':'キャンセルしました');}catch(x){}render();}},'📲 アプリとしてインストール')];
  else if(isIOS())body=[h('div',{class:'mut'},'iPhone / iPad は Safari で開き、画面下(または上)の共有ボタン □↑ →「ホーム画面に追加」を選ぶとインストールできます。(Chrome など他のブラウザでは追加できないことがあります)')];
  else if(!secureCtx())body=[h('div',{class:'mut'},'このページは http で開かれているため、アプリとしてのインストールはできません(ブラウザの「ホーム画面に追加」でショートカットは作れます)。インストールするには https で公開されたURLから開いてください。')];
  else body=[h('div',{class:'mut'},'ブラウザのメニュー(︙ や ⋯)から「アプリをインストール」または「ホーム画面に追加」を選んでください。表示されない場合は、ページを開き直してしばらくしてからお試しください。')];
  return h('div',{class:'card col install-card'},h('h3',null,'スマホ・PCにインストール'),...body,
    h('div',{class:'mut'},`バージョン ${ADB.VERSION}。PCとスマホで対戦するときは、どちらも同じバージョンにしてください。`),
    isElectron()?h('div',{class:'row'},h('button',{class:'btn sm',onclick:()=>checkPcUpdate(true)},'🔄 PC版の更新を確認'),app.newPc?h('button',{class:'btn sm pri',onclick:()=>window.open(app.newPc.url,'_blank')},`${app.newPc.version} をダウンロード`):null):isWeb()?h('div',{class:'row'},h('button',{class:'btn sm',onclick:()=>checkUpdate(true)},'🔄 更新を確認'),app.newVer?h('button',{class:'btn sm pri',onclick:doUpdate},`${app.newVer.version} に更新する`):null):null);}
// ---------- updates (web / installed version): version.json on the server says which build is newest ----------
async function fetchLatest(){try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return null;const j=await r.json();return j&&Number.isInteger(j.build)&&j.version?j:null;}catch(e){return null;}}
let lastUpdChk=0;
async function checkUpdate(manual){if(!isWeb())return;lastUpdChk=Date.now();const j=await fetchLatest();
  if(!j){if(manual)ADB.toast('更新を確認できませんでした(オフラインかもしれません)');return;}
  if(j.build>ADB.BUILD){app.newVer=j;if(app.screen==='title'||app.screen==='settings')render();ADB.toast(`新しいバージョン ${j.version} があります`);}
  else{app.newVer=null;if(manual){ADB.toast(`最新のバージョンです(${ADB.VERSION})`);if(app.screen==='settings')render();}}}
// the desktop (exe) version: look at the newest PC release on GitHub (tag pc-vX, "build N" in the release name); it is downloaded by hand (the exe can't replace itself)
const isElectron=()=>location.protocol==='file:'&&/Electron/i.test(navigator.userAgent);
async function checkPcUpdate(manual){if(!isElectron()||!ADB.REPO)return;lastUpdChk=Date.now();
  try{const r=await fetch('https://api.github.com/repos/'+ADB.REPO+'/releases/latest',{cache:'no-store'});if(!r.ok)throw new Error('http '+r.status);const j=await r.json();
    const m=/build\s*(\d+)/i.exec(j.name||'');const b=m?+m[1]:0;
    if(b>ADB.BUILD){app.newPc={version:String(j.tag_name||'').replace(/^pc-v/,''),url:j.html_url};if(app.screen==='title'||app.screen==='settings')render();ADB.toast(`PC版の新しいバージョン ${app.newPc.version} があります`);}
    else{app.newPc=null;if(manual){ADB.toast(`最新のバージョンです(${ADB.VERSION})`);if(app.screen==='settings')render();}}
  }catch(e){if(manual)ADB.toast('更新を確認できませんでした(オフラインかもしれません)');}}
async function doUpdate(){
  if(app.screen==='play'||(app.net&&app.netState==='connected')){if(!confirm('対戦中・接続中です。更新すると接続が切れます。更新しますか?'))return;}
  ADB.toast('更新しています…');
  try{const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();
    if(reg){await reg.update();const w=reg.installing||reg.waiting;
      if(w&&w.state!=='activated')await new Promise(res=>{const tm=setTimeout(res,15000);w.addEventListener('statechange',()=>{if(w.state==='activated'){clearTimeout(tm);res();}});});}
  }catch(e){}
  location.reload();}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();app.installEv=e;if(app.screen==='settings')render();});
window.addEventListener('appinstalled',()=>{app.installEv=null;ADB.toast('インストールしました');if(app.screen==='settings')render();});
SCREENS.credits=()=>{const sec=(t,items)=>h('div',{class:'cr-sec'},h('div',{class:'cr-h'},t),items.map(x=>h('div',{class:'cr-i'},x)));
  return h('div',{class:'col'},h('div',{class:'topbar'},h('span'),h('h2',null,'クレジット'),h('span')),
    h('div',{class:'card col center cr'},h('div',{class:'brand'},'ARCANA DUEL BOX'),
      sec('制作者',['千野羅樹夢']),sec('使用AI',['Claude AI(コード生成)','GEMINI(企画相談)','Chat GPT(画像生成)','ElevenLabs(ボイス生成)']),sec('テストプレイヤー',['射矢　カルマ'])),
    h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:()=>{ADB.snd.play('click');go('title');}},'タイトルに戻る')));};
SCREENS.howto=()=>{let tab='rune';const body=h('div');const TXT={
  rune:['マンカラ型のゲームです。魔石を反時計回りに1個ずつ配り、自分のゴールに蓄えます。','・自陣の空でない穴を選ぶと、その穴の石を右隣から1個ずつ配ります。出る順番は、黒石(重石)がいちばん先、そのあとは「先に入った石から先に」。いちばん新しい石がいちばん遠くに着きます。相手ゴールは飛ばします。','・最後の1個が自分のゴールに入ると、もう一度動かせます(再行動)。','・捕獲:最後の1個が自陣の「空だった穴」に止まり、対面に石があれば、その1個と対面の石を全部ゴールに回収します(1個だけ配る手でも起きる、強い手です)。','・白1点/黒2点(重いので、配るときいちばん先に出る)/赤3点(最後の1個が相手の穴で止まると爆発して、その穴を空にする)/青1点(ゴールに入る時、既存石を1個複製)。','・ゴールに石が入るたびマナ+1(最大5)。マナ5でスキル。',
  '・【ミラーボーナス】最後の石が自陣の穴に止まり、その対面(上下)の穴と石数が同じ(4個以上)だと、上下2つの穴の点数の合計がボーナスとして得点に加算されます(石は盤上に残ります)。1回のボーナスは最大6点。ボーナスはゴールの石ではないのでマナにはならず、スキルには使えません。ルール設定でOFFにもできます。','・どちらかの側の穴がすべて空になったら終局。残った石は、それぞれの側の持ち主のゴールに入って得点になります(設定でOFFにもできます)。'],
  eclipse:['相手の石を挟んで自色に反転させる、リバーシ系の盤面ゲームです。','・空きマスに置き、8方向で相手石を挟める場所だけ置けます。置けなければパス。','・特殊コマは各1個:爆弾(3手後に隣接石を反転)/アンカー(反転されない)/ゴースト(相手石に上書き、次の自手番で消える)。','・石数が多い方が勝ち。壁・空きマスは数えません。'],
  fallen:['落下する導線タイルを積み、左右の端子をつなぐと消去・攻撃になる対戦パズルです(リアルタイム180秒)。','・左端子につながったタイルは青、右端子につながったタイルは赤で光ります。青と赤がつながる(左右がつながる)と、枝分かれ分も含めて消え、重力で落ちて連鎖します。','・得点は、消したセル×10+連鎖ボーナス。盤面が空になる「全消し」は、攻撃+5・マナ+1・1000点です。','・消したセル数に応じて相手に邪魔ブロックを送ります。邪魔は予告され、約2手かけて上から落ちてきます(「来襲N個 あとM手」と▼の位置で確認できます)。','・操作: ←→で移動、↑/Xで回転、Zで逆回転、↓で加速、Spaceで即落下、Hでホールド(1ピースにつき1回)。ときどき2連・4連の大きなピースも出ます(設定でOFF可)。','・通電5セルごとにマナ+1。マナ5でスキルを、Eキー1つで使えます(Shift/Cでも可)。盤面下に、自分のキャラのスキルが表示されます。クロノ・シオンは、矢印キー+Enterで対象を選びます(マウス・タッチでも選べます。Escで取消)。','・時間切れは、設定した基準(点数/消した数/送った数)の多い方が勝ち。出現できなくなったら負けです。'],
  astral:['寿命つきの○×で、規定数を縦横斜めに並べるゲームです。','・通常記号は各自「盤面の一辺」個まで。超えると最古が消滅予定になり、次の自手番に消えます。','・特殊記号は各1回:鍵(固定)/矢印(隣を押す)/幻影(相手の記号を消して置く)/罠(秘密の封印)。','・スキルは1回/ゲーム。クロノ・ノクス・ギアは通常の手の前に、シオンは手の代わりに使います。']};
  const draw=()=>{body.replaceChildren(h('div',{class:'row'},ADB.GAME_IDS.map(g=>h('button',{class:'btn sm'+(tab===g?' on':''),onclick:()=>{tab=g;draw();}},ADB.GAMES[g].name))),
    h('div',{class:'card col',style:{marginTop:'8px'}},TXT[tab].map(t=>h('div',null,t)),tab==='rune'?h('button',{class:'btn sm',style:{alignSelf:'flex-start'},onclick:()=>ADB.ui.rune.guide()},'ⓘ 石とルールの説明を開く'):null,
      h('div',{class:'mut'},'固有スキル:'),ADB.CHAR_IDS.map(c=>h('div',null,h('span',{class:'dot',style:{background:ADB.CHARS[c].color}}),`${ADB.CHARS[c].name}「${ADB.CHARS[c].skills[tab][0]}」${ADB.CHARS[c].skills[tab][1]}`))));};
  draw();
  return h('div',{class:'col'},h('div',{class:'topbar'},back(()=>go('title')),h('h2',null,'遊び方')),
    h('div',{class:'lumi'},ADB.portrait('lumi','explain'),h('div',{class:'bubble'},'ようこそ! 4つのミニゲームを、CPU・オンライン・ローカルで遊べます。ルールを選んで確認してくださいね。')),body);};
function startMode(m){app.mode=m;app.role=null;if(m==='online'){closeNet();app.role='host';}
  app.room=newRoom();const r=app.room;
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
  const setPv=m=>{sel=m;app.pvMode=m;holder.replaceChildren(modePreview(m));[...cardsEl.children].forEach(c=>c.classList.toggle('sel',c.dataset.m===m));startBtn.textContent=({npc:'CPUとの勝負',online:'ほかのプレイヤーと勝負',local:'ローカル'}[m])+' を始める';};
  const pick=m=>{ADB.snd.play('click');startMode(m);};
  const mc=(t,d,m)=>h('div',{class:'card modecard','data-m':m,role:'button',tabindex:'0',
    onmouseenter:()=>{if(!touch)setPv(m);},onfocus:()=>{if(!touch)setPv(m);},
    onclick:()=>pick(m),
    onkeydown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(m);}}},h('h3',null,t),h('div',{class:'mut'},d));
  const cardsEl=h('div',{class:'cards'},mc('CPUとの勝負','1人でCPUと対戦(ネット接続不要)','npc'),mc('ほかのプレイヤーと勝負','オンライン1対1(P2P直接通信)','online'),mc('ローカル','1台で両側を操作(ひとり二役・練習用)','local'));
  const startBtn=h('button',{class:'btn pri',onclick:()=>pick(sel)},'');
  const out=h('div',{class:'col'},h('div',{class:'topbar'},back(()=>go('title')),h('h2',null,'どのモードで遊ぶか')),cardsEl,
    h('div',{class:'mut center'},touch?'モードをタップすると、そのモードで始まります。(PCでは、カーソルを合わせると下にプレビューが出ます)':'モードにカーソルを合わせると、下にその対戦画面のプレビューが出ます。クリックで始まります。'),holder,
    h('div',{class:'row',style:{justifyContent:'center'}},startBtn));
  setPv(sel);return out;};
function statLine(gid){const st=app.room.stats[gid];const p=app.room.players;return `${st.w[0]}勝 ${st.w[1]}敗 ${st.d}分`;}
SCREENS.lobby=()=>{const r=app.room,online=isOnline(),guest=online&&app.role==='guest',connected=online?app.netState==='connected':true;
  const can=!guest&&connected;
  const prev={rune:()=>h('div',{class:'row',style:{gap:'2px',flexWrap:'nowrap'}},[...'wkru'].map(t=>{const g=ADB.gem(t);g.style.width='40px';g.style.position='static';return g;})),
    eclipse:()=>h('div',{style:{fontSize:'22px'}},'● ○ ●'),fallen:()=>h('div',{style:{fontSize:'22px',color:'#3fd6c2'}},'━┓┏━'),astral:()=>h('div',{style:{fontSize:'26px'}},h('span',{style:{color:'var(--p0)'}},'○'),h('span',{style:{color:'var(--p1)'}},'×'),h('span',{style:{color:'var(--p0)'}},'○'))};
  const total=ADB.GAME_IDS.reduce((a,g)=>[a[0]+r.stats[g].w[0],a[1]+r.stats[g].w[1],a[2]+r.stats[g].d],[0,0,0]);
  return h('div',{class:'col'},h('div',{class:'topbar'},back(()=>{closeNet();go('mode');}),h('h2',null,'ミニゲームを選択'),h('span',{class:'mut'},{npc:'CPUとの勝負',online:'ほかのプレイヤーと勝負',local:'ローカル'}[app.mode])),
    online&&!connected?h('div',{class:'banner'},'右下の「対戦相手を接続」から、ホスト/参加を選んで接続してください。'):null,
    guest&&connected?h('div',{class:'banner'},'ホストがミニゲームを選びます。しばらくお待ちください。'):null,
    app.mode==='npc'?h('div',{class:'row'},lvButton()):null,
    h('div',{class:'cards'},ADB.GAME_IDS.map(g=>h('div',{class:'card gamecard'},h('h3',null,ADB.GAMES[g].name),h('div',{class:'mut'},ADB.GAMES[g].desc),h('div',{class:'pv'},prev[g]()),
      h('div',{class:'mut'},'戦績:'+statLine(g)),h('button',{class:'btn pri',disabled:!can,onclick:()=>hostSetGame(g)},'選択する')))),
    h('div',{class:'card row'},h('div',{class:'grow'},h('b',null,'種目選択'),h('div',{class:'mut'},'手動:上の4種から選択 / ランダム:4種から等確率で抽選(各1/4)')),
      h('button',{class:'btn',disabled:!can,onclick:()=>startRoulette()},'🎰 ランダム抽選')),
    h('div',{class:'card'},h('b',null,'通算戦績'),h('div',{class:'mut'},`${r.players[0].name} ${total[0]}勝 / ${r.players[1].name} ${total[1]}勝 / 引き分け ${total[2]}`),
      h('button',{class:'btn sm',style:{marginTop:'6px'},disabled:guest,onclick:resetStats},'勝敗をリセット(ホストのみ)')),
    h('div',{style:{height:'90px'}}));};
function resetStats(){const m=ADB.modal(h('div',{class:'col'},h('h3',null,'通算戦績をリセットしますか?'),h('div',{class:'mut'},'4種目すべての勝敗が0に戻ります。接続・名前・設定は維持されます。'),
  h('div',{class:'row'},h('button',{class:'btn pri',onclick:()=>{ADB.GAME_IDS.forEach(g=>app.room.stats[g]={w:[0,0],d:0});m.remove();pushRoom();ADB.toast('戦績をリセットしました');}},'リセットする'),h('button',{class:'btn',onclick:()=>m.remove()},'キャンセル'))));}
function hostSetGame(g,rand){const r=app.room;r.gameId=g;r.rules=MODS[g].defaults();r.phase='setup';resetReady();ADB.snd.play('click');if(rand)ADB.toast('抽選結果:'+gname(g));app.screen='setup';pushRoom();}
const charPicker=(sel,on,ed)=>h('div',{class:'charpick'},ADB.CHAR_IDS.map(c=>h('div',{class:'charcard'+(sel===c?' sel':''),role:'button',tabindex:ed?'0':'-1','aria-pressed':sel===c,onclick:()=>{if(ed)on(c);},style:{opacity:ed?1:.7}},
  h('img',{src:ADB.img(c,'normal'),alt:'',style:{width:'100%',height:'96px',objectFit:'cover',objectPosition:'50% 6%',display:'block'}}),h('div',null,ADB.CHARS[c].name))));
SCREENS.setup=()=>{const r=app.room,g=r.gameId,online=isOnline(),guest=online&&app.role==='guest',me=seatMe(),connected=online?app.netState==='connected':true;
  const ui=ADB.ui[g];const ed=!guest;
  const rules=ui.setup(r.rules,ed,patch=>{Object.assign(r.rules,patch);if(g==='astral'&&r.rules.L>r.rules.n)r.rules.L=r.rules.n;resetReady();pushRoom();});
  const seatCard=i=>{const p=r.players[i];const editable=!online?true:i===me;const inp=h('input',{type:'text',maxlength:'20',value:p.name,disabled:!editable,'aria-label':`P${i+1}の表示名`});
    const commit=()=>{const n=cleanName(inp.value)||(i===0?'Player 1':'Player 2');if(n!==p.name)setProfile(i,{name:n});};inp.addEventListener('change',commit);
    return h('div',{class:'card col'},h('div',{class:'row'},h('b',null,`P${i+1}`),h('span',{class:'mut'},p.ctl==='npc'?'CPU':online&&i===me?'あなた':p.ctl==='remote'?(connected?'接続中の相手':'未接続'):p.ctl==='local'?'同じ端末':i===me?'あなた':''),
      online&&p.ready?h('span',{class:'gold'},'READY ✓'):null),
      h('div',{class:'field'},h('label',null,'表示名(相手にも表示)'),inp),charPicker(p.char,c=>setProfile(i,{char:c}),editable),
      h('div',{class:'mut'},`キャラ:${ADB.CHARS[p.char].name}(${ADB.CHARS[p.char].role}) / スキル「${ADB.CHARS[p.char].skills[g][0]}」`));};
  const boSel=ADB.seg('マッチ形式',[{v:1,t:'BO1'},{v:3,t:'BO3'},{v:5,t:'BO5'}],r.bo,v=>{r.bo=v;resetReady();pushRoom();},ed);
  const diffSel=app.mode==='npc'?h('div',{class:'field'},h('label',null,'CPUの強さ'),lvButton()):null;
  const startOk=online?(connected&&r.players[0].ready&&r.players[1].ready):true;
  return h('div',{class:'col'},h('div',{class:'topbar'},guest?h('span'):back(()=>{r.phase='games';app.screen='lobby';pushRoom();},'← ゲーム選択へ'),h('h2',null,ADB.GAMES[g].name),h('span',{class:'mut'},ADB.GAMES[g].en)),
    guest?h('div',{class:'banner'},'設定の変更はホストのみです。内容を確認してREADYを押してください。'):null,
    h('div',{class:'cards',style:{gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))'}},
      h('div',{class:'card'},h('h3',null,'ゲーム設定'+(ed?'(ホスト)':'(閲覧のみ)')),rules,boSel,diffSel),
      h('div',{class:'col'},seatCard(0),seatCard(1))),
    h('div',{class:'row sticky-actions',style:{justifyContent:'center'}},
      online?h('button',{class:'btn'+(r.players[me].ready?' on':''),disabled:!connected,onclick:()=>setReady(!r.players[me].ready)},r.players[me].ready?'READY解除':'確定・READY'):null,
      !guest?h('button',{class:'btn pri',disabled:!startOk,onclick:()=>startSeries()},online?'スタート':'対戦開始'):null),
    h('div',{style:{height:'90px'}}));};
function setProfile(i,p){const r=app.room;
  if(isOnline()&&app.role==='guest'){if(i!==1)return;app.net.send({t:'profile',name:p.name,char:p.char});Object.assign(r.players[1],p);if(p.name)store.set('name',p.name);if(p.char)store.set('char',p.char);render();return;}
  Object.assign(r.players[i],p);if(i===0){if(p.name)store.set('name',p.name);if(p.char)store.set('char',p.char);}if(p.char&&ADB.voice)ADB.voice.event('charpick',{char:p.char});resetReady();pushRoom();}
function setReady(v){const r=app.room;if(isOnline()&&app.role==='guest'){app.net.send({t:'ready',v});r.players[1].ready=v;render();return;}r.players[0].ready=v;pushRoom();}
// ---------- series / game start ----------
// who moves first is decided by rock-paper-scissors (the winner chooses) or by choosing directly (js/first.js); Fallen is real-time: random
function firstOpts(){const r=app.room;return{mode:app.mode,online:isOnline(),role:app.role,names:r.players.map(p=>p.name),cpuName:'CPU',send:m=>{if(app.net)app.net.send(m);}};}
function startSeries(){const r=app.room;
  const go=first=>{if(app.room!==r)return;r.series={wins:[0,0],draws:0,played:0,first};r.result=null;r.gameNo=0;ADB.snd.play('click');startGame();};
  if(r.gameId==='fallen'){go(Math.random()<.5?0:1);return;}
  ADB.first.decide(firstOpts(),go);}
function startGame(){const r=app.room,g=r.gameId,mod=MODS[g];r.phase='play';r.result=null;r.gameNo=r.series.played+1;
  const seed=(Math.random()*2147483647)|0;const first=r.series.first^(r.series.played%2);
  const chars=[r.players[0].char,r.players[1].char];const rules=ADB.clone(r.rules);
  teardownPlay();app.skillFlash=[0,0];app.coverFor=-1;if(ADB.ui.rune.reset)ADB.ui.rune.reset();
  if(g==='fallen'){const mode=app.mode;const st=mod.init(rules,seed,first,chars,mode==='local'?'turn':'rt');
    app.fcInit={seed,first};
    if(isOnline())app.net.send({t:'start',room:r,seed,first});
    app.screen='play';mountFC(st,true);render(true);return;}
  const s=mod.init(rules,seed,first,chars);const now=Date.now();
  app.match={mod,s,clocks:[ADB.TIME.bank,ADB.TIME.bank],turnAt:now,startAt:now,npcT:null,ev:[],seed,first};app.hist=[{seat:-1,desc:'対戦開始',s,ev:[]}];
  app.screen='play';if(isOnline()){sendState([]);app.net.send({t:'start',room:r,seed,first});sendState([]);}
  render();scheduleNpc();}
function teardownPlay(){closePause(false);app.paused=false;hideGameEnd();ADB.anim.stop();if(app.match&&app.match.npcT)clearTimeout(app.match.npcT);app.match=null;if(app.fc){app.fc.destroy();app.fc=null;app.fcEl=null;}}
// ---------- turn-based match ----------
function viewFor(s,seat){return s.g==='astral'?ADB.astral.view(s,seat):s;}
function sendState(ev,desc,seat){const m=app.match;if(!isOnline()||app.role!=='host'||!m)return;app.net.send({t:'state',s:viewFor(m.s,1),clocks:m.clocks,ev:ev||[],over:m.s.over,desc:desc||'',seat:seat==null?-1:seat});}
function settle(){const m=app.match;const now=Date.now();if(!m.s.over)m.clocks[m.s.turn]-=now-m.turnAt;m.turnAt=now;}
function noteEvents(ev){const g=app.room&&app.room.gameId,N=app.match&&app.match.s&&app.match.s.N;let di=0,fi=0;const sowAnim=(ev||[]).some(e=>e.e==='sow');
  for(const e of ev||[]){const S=ADB.snd;
    if(e.e==='skill'){app.skillFlash[e.seat]=Date.now();S.play('skill');showSkillCutin(e.seat);continue;}
    if(ADB.voice&&(g==='eclipse'||g==='astral'))ADB.voice.event('gevent',{g,e:e.e==='boom'?'boom':e.e,sp:e.sp});
    if(g==='rune'){
      if(sowAnim)continue;   // played by the animation (js/anim.js)
      if(e.e==='drop'){if(e.c===N||e.c===2*N+1)S.play('goal',0,di*.075);else S.play('drop',di,di*.075);di++;}
      else if(e.e==='extra')S.play('extra',0,di*.075+.1);else if(e.e==='capture')S.play('capture',0,di*.075+.1);
      else if(e.e==='heavy')S.play('heavy',0,di*.075+.05);else if(e.e==='bomb')S.play('boom',0,di*.075+.05);else if(e.e==='sion')S.play('swap');
      else if(e.e==='bonus'){S.play('mana',0,di*.075+.2);ADB.toast(`ミラーボーナス! 上下の穴がそろって +${e.pts}点`);}}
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
  const seat=m.s.turn;m.npcT=setTimeout(()=>{if(app.match!==m||m.s.over||m.s.turn!==seat)return;let a;try{a=m.mod.ai(m.s,app.room.level);}catch(e){console.error(e);a=null;}
    if(!a){settle();finishTurnGame(1-seat,'error');return;}const r=submitAuth(seat,a);if(r.err){console.warn('npc err',r.err,a);m.npcT=setTimeout(()=>{if(app.match===m&&!m.s.over){settle();m.s=m.mod.forfeit(m.s,seat);finishTurnGame(m.s.winner,'error');}},100);}},350+Math.random()*750);}
function finishTurnGame(w,reason){const m=app.match;settle();const wasOver=m.s.over;m.s.over=true;m.s.winner=w;
  if(reason!=='normal'&&!wasOver||(reason!=='normal'&&app.hist.length&&app.hist[app.hist.length-1].s!==m.s)){const lose=w>=0?1-w:-1;const names=app.room.players.map(p=>p.name);
    const d=reason==='retire'?`${names[lose]}がリタイアしました`:reason==='time'?`${names[lose]}の持ち時間が切れました`:reason==='timeup'?'制限時間(5分)に到達。現在の状況で判定':reason==='error'?'エラーのため終了':'終了';
    app.hist.push({seat:-1,desc:d,s:ADB.clone(m.s),ev:[]});sendState([],d,-1);}const sc=m.s.g==='rune'?[ADB.rune.score(m.s,0),ADB.rune.score(m.s,1)]:m.s.g==='eclipse'?ADB.eclipse.counts(m.s):null;
  endGame({winner:w,reason,scores:sc,detail:null,ms:Date.now()-m.startAt});}
function matchTick(){const m=app.match;if(!m||m.s.over||app.screen!=='play')return;
  if(app.paused){m.turnAt=Date.now();return;}                         // paused: nobody's clock runs
  if(ADB.anim.active()){m.turnAt=Date.now();updatePortraits();return;}   // the stones are moving: nobody's clock runs
  {const t=m.s.turn,ms=m.clocks[t]-(Date.now()-m.turnAt),human=app.room.players[t].ctl!=='npc'&&(!isOnline()||t===seatMe());const sec=Math.ceil(ms/1000);if(human&&ms>0&&ms<=10000&&m._ls!==sec){m._ls=sec;ADB.snd.play('warn');if(sec===10&&ADB.voice)ADB.voice.event('low');}}
  if(isAuth()){settle();const t=m.s.turn;if(m.clocks[t]<=0){m.s=m.mod.forfeit(m.s,t);finishTurnGame(m.s.winner,'time');return;}
    if(Date.now()-m.startAt>=ADB.TIME.eventMax){finishTurnGame(m.mod.byTime(m.s),'timeup');return;}}
  document.querySelectorAll('[data-clock]').forEach(e=>{const sd=+e.dataset.clock;let ms=m.clocks[sd]-(m.s.turn===sd&&!m.s.over?Date.now()-m.turnAt:0);if(!isAuth()&&false)ms=ms;e.textContent=ADB.fmt(ms);e.classList.toggle('low',ms<=10000);});
  updatePortraits();}
setInterval(matchTick,250);
// ---------- end of game ----------
function endGame(res){const r=app.room;if(r.phase==='result')return;const g=r.gameId,st=r.stats[g];
  if(res.winner===-1)st.d++;else st.w[res.winner]++;
  const s=r.series;s.played++;if(res.winner===-1)s.draws++;else s.wins[res.winner]++;const need=(r.bo+1)/2;
  const final=s.wins[0]>=need||s.wins[1]>=need||s.played>=r.bo;let sw=-1;if(final)sw=s.wins[0]===s.wins[1]?-1:s.wins[0]>s.wins[1]?0:1;
  r.result={...res,final,seriesWinner:sw,wins:s.wins.slice(),draws:s.draws,played:s.played,bo:r.bo};
  r.phase='result';if(app.match&&app.match.npcT)clearTimeout(app.match.npcT);
  const fin=app.fc?app.fc.getState():null;if(fin)r.finalFc=fin.g?{b:fin.b.map(b=>({sent:b.sent,cleared:b.cleared}))}:null;
  // end-of-game timeline (counted from the moment the last move has finished moving): +2s "ゲーム終了!" banner, +4s result screen
  const quick=res.reason==='disconnect'||res.reason==='error'||res.reason==='retire';
  const tOver=quick?0:2000,tRes=quick?700:4000;
  const jingle=()=>ADB.snd.play(res.winner===-1?'click':(app.mode==='local'?'win':(res.winner===seatMe()?'win':'lose')));
  if(!quick&&isOnline()&&app.role==='host'&&app.net)app.net.send({t:'gend',d:tOver});   // the guest shows the same banner
  if(quick)jingle();else setTimeout(()=>{if(app.room===r){showGameEnd();jingle();}},tOver);
  setTimeout(()=>{if(app.room!==r)return;hideGameEnd();app.screen='result';if(app.fc){app.fc.destroy();app.fc=null;app.fcEl=null;}pushRoom();},tRes);}
function showGameEnd(){hideGameEnd();const d=h('div',{class:'gameend',role:'status'},h('span',null,'ゲーム終了!'));document.body.append(d);setTimeout(()=>d.remove(),5000);}
function hideGameEnd(){document.querySelectorAll('.gameend').forEach(e=>e.remove());}
SCREENS.result=()=>{const r=app.room,res=r.result;if(!res)return h('div',null,'...');const online=isOnline(),guest=online&&app.role==='guest',me=seatMe();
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
      ADB.GAME_IDS.map(g=>h('tr',null,h('td',null,ADB.GAMES[g].name),h('td',null,r.stats[g].w[0]),h('td',null,r.stats[g].w[1]),h('td',null,r.stats[g].d))))),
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
function leaveRoom(){if(isOnline()&&app.net){app.net.send({t:'leave'});}closeNet();teardownPlay();app.mode=null;app.room=null;go('title');}
// ---------- play screen ----------
function pstate(seat){const r=app.room,m=app.match;const res=r.result;
  if(r.phase==='result'&&res)return res.winner===-1?'normal':res.winner===seat?'win':'lose';
  if(Date.now()-app.skillFlash[seat]<2500)return'skill';
  if(m&&!m.s.over){const ms=m.clocks[seat]-(m.s.turn===seat?Date.now()-m.turnAt:0);if(ms<=10000&&m.s.turn===seat)return'panic';}
  if(app.fc){const s=app.fc.getState();if(s&&s.b[seat].pend>=5)return'panic';}
  return'normal';}
function updatePortraits(){document.querySelectorAll('img[data-pseat]').forEach(img=>{const st=pstate(+img.dataset.pseat);const cls='pst pst-'+st;if(img.className!==cls)img.className=cls;});}
function plate(seat,s){const r=app.room,p=r.players[seat];const ui=ADB.ui[r.gameId];const hud=s?ui.hud(s,seat):{mana:null,lines:[]};const turn=s&&!s.over&&s.turn===seat&&r.gameId!=='fallen';
  const m=app.match;const clk=r.gameId==='fallen'?null:h('div',{class:'clock','data-clock':seat},ADB.fmt(m?m.clocks[seat]:0));
  return h('div',{class:'side '+(seat?'sideR':'sideL')},(()=>{const im=ADB.portrait(p.char,pstate(seat));im.dataset.pseat=seat;return im;})(),
    h('div',{class:'plate'+(turn?' turn':''),'data-plate':seat},h('div',{class:'nm'},p.name),h('div',{class:'cn'},`${ADB.CHARS[p.char].name} / P${seat+1}${p.ctl==='npc'?' / CPU Lv.'+r.level:''}`),
      clk,hud.lines.map(l=>h('div',{class:'cn'},l)),hud.mana!=null?h('div',{class:'mana'+(hud.mana>=5?' full':''),'aria-label':`マナ${hud.mana}/5`},h('span',{class:'ml'},'マナ'),[0,1,2,3,4].map(i=>h('i',{class:i<hud.mana?'on':''}))):null));}
function mountFC(st,authority){const r=app.room;const mode=app.mode;const me=seatMe();
  const cx={mode,state:st,auth:authority,seatMe:me,rules:ADB.clone(r.rules),seed:app.fcInit.seed,first:app.fcInit.first,chars:[r.players[0].char,r.players[1].char],diff:r.level,names:[r.players[0].name,r.players[1].name],
    send:isOnline()?(m=>app.net.send(m)):null,
    onEnd:res=>{if(!isAuth())return;endGame(res);},
    onSkill:seat=>{app.skillFlash[seat]=Date.now();showSkillCutin(seat);},
    onStep:(evs,fs)=>{const names=app.room.players.map(p=>p.name);const d=ADB.replay.describeFc(evs,names);if(!d)return;const f=evs.find(e=>e.seat!==undefined);app.hist.push({seat:f?f.seat:-1,desc:d,s:fs,ev:evs});},
    onHud:(fs,clocks,elapsed,sm)=>{if(app.screen!=='play')return;
      [0,1].forEach(sd=>{const pl=document.querySelector(`[data-plate="${sd}"]`);if(!pl)return;const hud=ADB.ui.fallen.hud(fs,sd);
        const lines=pl.querySelectorAll('.cn');if(lines[1])lines[1].textContent=hud.lines[0];const mn=pl.querySelector('.mana');if(mn){mn.className='mana'+(hud.mana>=5?' full':'');mn.querySelectorAll('i').forEach((i,k)=>i.className=k<hud.mana?'on':'');}
        const c=pl.querySelector('.clock');if(c){const left=clocks?clocks[sd]:Math.max(0,180000-elapsed);c.textContent=ADB.fmt(left);c.classList.toggle('low',left<=10000);}});
      const t=document.getElementById('fctotal');if(t)t.textContent=clocks?`手番: P${fs.turn+1}`:ADB.fmt(180000-elapsed);updatePortraits();}};
  app.hist=[{seat:-1,desc:'対戦開始',s:st,ev:[]}];app.fc=ADB.ui.fallen.mount(cx);app.fcEl=app.fc.el;}
SCREENS.play=()=>{const r=app.room,g=r.gameId,m=app.match;let s=null,board;
  if(g==='fallen'){const wrap=h('div',{class:'center-col'},h('div',{class:'row'},h('span',{class:'gold'},ADB.GAMES[g].name),h('span',{class:'mut'},`BO${r.bo} 第${r.gameNo}試合 (${r.series.wins[0]}-${r.series.wins[1]})`),h('span',{class:'clock',id:'fctotal'},'3:00'),h('button',{class:'btn sm pausebtn',onclick:openPause,'aria-label':'ポーズ'},'⏸ ポーズ')),app.fcEl);
    const st=app.fc.getState();
    return h('div',{class:'play fcplay'},plate(0,st),wrap,plate(1,st));}
  if(!m)return h('div',{class:'center mut'},h('div',{class:'lumi',style:{justifyContent:'center'}},ADB.portrait('lumi','explain')),'ホストの開始を待っています...');
  s=m.s;const vs=isOnline()?seatMe():0;
  const an=ADB.anim.active();const sv=(an&&ADB.anim.view())||s;   // while the stones move, draw the animation frame
  const A=(s.over||an)?-1:(isOnline()?(s.turn===vs?vs:-1):(app.room.players[s.turn].ctl==='npc'?-1:s.turn));
  // hot-seat privacy cover for astral traps
  const ctx={s:sv,vs,act:A,submit:submitUI,refresh:()=>render(),players:r.players,fx:an?ADB.anim.fx():null};
  const out=ADB.ui[g].render(ctx);
  let turnName,turnCls='';
  if(s.over&&!an)turnName='ゲーム終了';
  else if(an)turnName='石を配っています…';
  else if(g==='rune'&&A>=0){const vertL=window.innerWidth<761&&s.N>=8;const row=A===vs?(vertL?'右の列':'下の段'):(vertL?'左の列':'上の段');turnName=(whoIs(A)==='あなた'?'あなたの番':r.players[A].name+' の番')+`:${row}の光っている穴をタップ`;turnCls=' mine';}
  else{turnName=r.players[s.turn].name+' の番'+(g==='rune'&&!s.over?'…':'');if(g==='rune'&&!s.over)turnCls=' theirs';}
  const lastMove=(()=>{const hh=app.hist[app.hist.length-1];if(g!=='rune'||an||!hh||hh.seat<0||!r.players[hh.seat])return null;return `直前の手 — ${r.players[hh.seat].name}:${hh.desc}`;})();
  const top=h('div',{class:'row',style:{justifyContent:'center'}},h('span',{class:'gold'},ADB.GAMES[g].name),h('span',{class:'mut'},`BO${r.bo} 第${r.gameNo}試合 (${r.series.wins[0]}-${r.series.wins[1]})`),h('span',{class:'banner'+turnCls},turnName),h('button',{class:'btn sm pausebtn',onclick:openPause,'aria-label':'ポーズ'},'⏸ ポーズ'));
  const el=h('div',{class:'play'+(g==='rune'?' wide':'')},plate(0,sv),h('div',{class:'center-col'},top,out.el,out.ctl,h('div',{class:'logline'},an?'画面をタップすると、動きを飛ばせます':A<0&&!s.over?(isOnline()?'相手の手番です':'CPUが考えています…'):''),lastMove?h('div',{class:'lastmove'},lastMove):null),plate(1,sv));
  if(g==='astral'&&app.mode==='local'&&!s.over&&s.traps.length&&app.coverFor!==s.turn+':'+s.rev){
    const cv=h('div',{class:'cover'},h('h2',null,`${r.players[s.turn].name} の番です`),h('div',{class:'mut'},'相手は画面を見ないでください(罠の位置が表示されます)'),h('button',{class:'btn pri',onclick:()=>{app.coverFor=s.turn+':'+s.rev;cv.remove();render();}},'画面を表示する'));
    document.body.append(cv);}
  return el;};
// ---------- pause (Q / Esc / the ⏸ button): continue / options / play again / retire ----------
app.paused=false;app.pauseModal=null;
function pauseAvailable(){return app.screen==='play'&&app.room&&app.room.phase==='play';}
function closePause(resume){
  if(app.pauseModal){app.pauseModal.remove();app.pauseModal=null;}
  document.querySelectorAll('.pausemodal').forEach(e=>e.remove());
  if(app.paused){app.paused=false;const m=app.match;if(m)m.turnAt=Date.now();if(app.fc&&app.fc.pause)app.fc.pause(false);if(resume)scheduleNpc();}}
function openPause(){
  if(!pauseAvailable())return;
  if(app.pauseModal){closePause(true);return;}                        // pressing it again = continue
  if(app.fc&&app.fc.cancelModal&&app.fc.cancelModal())return;         // Fallen: Esc / Q first cancels a skill's target selection
  const online=isOnline();
  if(!online){app.paused=true;app.pauseAt=Date.now();const m=app.match;if(m&&m.npcT){clearTimeout(m.npcT);m.npcT=null;}if(app.fc&&app.fc.pause)app.fc.pause(true);}
  ADB.anim.skip();                                                    // a running stone animation jumps to its end
  const guest=online&&app.role==='guest';
  const box=h('div',{class:'col pausebox'},h('h3',null,'ポーズ'),
    online?h('div',{class:'mut'},'オンライン対戦中は、ゲームは止まりません(相手が待っています)。'):h('div',{class:'mut'},'ゲームを止めています。'),
    h('button',{class:'btn pri',onclick:()=>closePause(true)},'▶ 続ける'),
    h('button',{class:'btn',onclick:pauseOptions},'⚙ オプション'),
    h('button',{class:'btn',disabled:guest,onclick:restartMatch},'↻ 再度行う'+(guest?'(ホストのみ)':'')),
    h('button',{class:'btn',onclick:retire},'🏳 リタイア'),
    h('div',{class:'mut'},'Q / Esc キーでも、続けます'));
  const m=h('div',{class:'modal pausemodal'},h('div',{class:'box card',style:{maxWidth:'380px'}},box));
  document.body.append(m);app.pauseModal=m;ADB.snd.play('click');}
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
  if(!confirm('最初から始め直しますか?(この試合は記録されません)'))return;
  closePause(false);app.paused=false;teardownPlay();startSeries();}
function retire(){
  if(!confirm('リタイアしますか?(負けになります)'))return;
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
  const self=isOnline()?seat===seatMe():seat===0;      // my skill comes in from the left, the opponent's from the right (mirrored)
  const sk=ADB.CHARS[ch]&&ADB.CHARS[ch].skills[r.gameId];if(!sk)return;
  ADB.cutin.show({char:ch,self,alt:(ch===oth&&!self),name:sk[0]});}
// ---------- character introduction ----------
const intro={ch:'chrono',game:'rune',pose:'normal'};
SCREENS.intro=()=>{const c=ADB.CHARS[intro.ch],lumi=intro.ch==='lumi';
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
  else{const sk=c.skills[intro.game];const frames=ADB.demo.build(intro.game,intro.ch);
    const tabs=h('div',{class:'row'},ADB.GAME_IDS.map(g=>h('button',{class:'btn sm'+(g===intro.game?' on':''),onclick:()=>{intro.game=g;ADB.snd.play('click');render();}},ADB.GAMES[g].name)));
    const players=[{name:'あなた',char:intro.ch},{name:'あいて',char:'gear'}];
    right=h('div',{class:'col'},prof,h('div',{class:'card col'},h('b',null,'固有スキル(ゲームごとに変わります)'),tabs,
      h('div',{class:'skillcard col'},h('div',{class:'skname'},'「'+sk[0]+'」'),h('div',null,sk[1]),
        h('div',{class:'say'},face.cloneNode(true),h('div',{class:'bubble2'},ADB.demo.TIPS[intro.game][intro.ch])),
        frames?ADB.demo.player(frames,intro.ch,players):h('div',{class:'mut'},'(このデモは準備中です)'),
        h('div',{class:'row'},h('button',{class:'btn sm',onclick:()=>ADB.cutin.show({char:intro.ch,self:true,alt:false,name:sk[0]})},'⚡ カットイン(自分側)'),
          h('button',{class:'btn sm',onclick:()=>ADB.cutin.show({char:intro.ch,self:false,alt:false,name:sk[0]})},'⚡ カットイン(相手側)')))),
      h('div',{class:'card'},h('b',null,`${c.name}の4つのスキル`),h('ul',{class:'intro-skills'},ADB.GAME_IDS.map(g=>h('li',null,h('b',null,ADB.GAMES[g].name+':'),` 「${c.skills[g][0]}」${c.skills[g][1]}`)))));}
  return h('div',{class:'col'},h('div',{class:'topbar'},back(()=>go('title')),h('h2',null,'キャラクター紹介'),h('span')),chips,h('div',{class:'intro-grid'},left,right),
    h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:()=>{ADB.snd.play('click');go('title');}},'タイトルに戻る')));};
// ---------- CPU strength (opens only when the button is pressed) ----------
function lvMeter(n){return h('span',{class:'lvmeter','aria-hidden':'true'},Array.from({length:10},(_,i)=>h('i',i<n?{style:{background:`hsl(${130-i*13} 70% 50%)`}}:null)));}
function lvButton(){const L=ADB.LEVELS[app.room.level-1];
  return h('button',{class:'btn lvbtn','aria-haspopup':'dialog',onclick:openLevel},h('span',null,'🎚 CPUの強さ'),h('b',{class:'gold'},`Lv.${L.n} ${L.name}`),lvMeter(L.n),h('span',{class:'mut'},'▾ 変更'));}
function openLevel(){let lv=app.room.level;const box=h('div',{class:'col'});let m;
  const draw=()=>{const L=ADB.LEVELS[lv-1];const hint=ADB.LEVEL_HINT[app.room.gameId]||'ゲームによって、ミスの確率・読みの深さ・操作の速さが変わります。';
    box.replaceChildren(h('div',{class:'row'},h('h3',{class:'grow'},'CPUの強さを選ぶ'),h('button',{class:'btn sm',onclick:()=>m.remove()},'閉じる')),
      h('div',{class:'lvgrid',role:'group','aria-label':'強さ1〜10'},ADB.LEVELS.map(x=>h('button',{class:'lvb'+(x.n===lv?' on':''),style:{'--c':`hsl(${130-(x.n-1)*13} 65% 45%)`},'aria-pressed':x.n===lv,onclick:()=>{lv=x.n;ADB.snd.play('click');draw();}},x.n))),
      h('div',{class:'lvmid'},lvMeter(lv)),h('div',{class:'lvname'},`Lv.${L.n} ${L.name}`),h('div',{class:'tagc'},'目安:'+L.tag),h('div',null,L.desc),h('div',{class:'mut'},hint),
      h('div',{class:'row',style:{justifyContent:'center'}},h('button',{class:'btn pri',onclick:()=>{app.room.level=lv;store.set('level',lv);ADB.snd.play('mana');m.remove();render();}},`Lv.${lv} に決定`)));};
  draw();m=ADB.modal(box);}
// ---------- roulette ----------
let roulBusy=false;
function runRoulette(o){const ids=ADB.GAME_IDS;let i=0,timer=null,done=false;
  const cards=ids.map(g=>h('div',{class:'rcard'},h('div',{class:'rname'},ADB.GAMES[g].name),h('div',{class:'mut'},ADB.GAMES[g].desc)));
  const title=h('h2',{class:'rtitle'},'抽選中…');const skip=h('button',{class:'btn sm',onclick:()=>{clearTimeout(timer);i=o.total;decide();}},'スキップ');
  const m=h('div',{class:'modal roulette'},h('div',{class:'box card center'},title,h('div',{class:'rgrid'},cards),skip));document.body.append(m);
  const lit=p=>cards.forEach((c,k)=>c.classList.toggle('lit',k===p));const slow=matchMedia('(prefers-reduced-motion: reduce)').matches?0.35:1;
  function step(){lit((o.st+i)%4);ADB.snd.play('tick',i);if(i>=o.total){decide();return;}const delay=(55+340*Math.pow(i/o.total,2.3))*slow;i++;timer=setTimeout(step,delay);}
  function decide(){if(done)return;done=true;lit(o.w);cards[o.w].classList.add('won');title.textContent='決定! '+ADB.GAMES[ids[o.w]].name;skip.remove();ADB.snd.play('decide');
    setTimeout(()=>{m.remove();o.onDone&&o.onDone();},1500);}
  step();}
function startRoulette(){if(roulBusy)return;roulBusy=true;const w=Math.floor(Math.random()*4),st=Math.floor(Math.random()*4),total=20+((w-st+4)%4);
  if(isOnline()&&app.net)app.net.send({t:'roulette',w,st,total});
  runRoulette({w,st,total,onDone:()=>{roulBusy=false;hostSetGame(ADB.GAME_IDS[w],true);}});}
// ---------- sound: scene per screen + mute button ----------
function sceneFor(){return app.screen==='play'&&app.room&&app.room.gameId?app.room.gameId:'menu';}
function muteBtn(){const b=h('button',{class:'mutebtn','aria-label':'音のオン/オフ',onclick:()=>{ADB.snd.setMute(!ADB.snd.muted);b.textContent=ADB.snd.muted?'🔇':'🔊';if(!ADB.snd.muted)ADB.snd.play('click');}},ADB.snd.muted?'🔇':'🔊');return b;}
// ---------- online ----------
function closeNet(){stopQuick();if(app.net){try{app.net.h={};app.net.close();}catch(e){}}app.net=null;app.netState='none';app.netPath=null;clearTimeout(app.graceT);}
function makeNet(){closeNet();const n=new ADB.Net({
  onstate:(s)=>{app.netState=s;if(s!=='connected'){const p=document.querySelector('.netpanel');if(p){document.querySelectorAll('.netpanel').forEach(e=>e.remove());if(isOnline())document.body.append(netPanel());}}},
  onopen:()=>{stopQuick();clearTimeout(app.joinTm);ADB.snd.play('online');if(ADB.voice)ADB.voice.event('net',{kind:'ok'});app.netState='connected';if(app.connModal){app.connModal.remove();app.connModal=null;}ADB.toast('接続しました');clearTimeout(app.graceT);
    app.verWarn=null;
    if(app.role==='guest')n.send({t:'hello',proto:1,ver:ADB.VERSION,name:myName(),char:store.get('char','chrono'),id:ADB.uid()});render();
    setTimeout(()=>n.path().then(p=>{app.netPath=p;refreshNetPanel();}),700);},   // how are we connected? (LAN / internet / relay)
  // "other networks" mode is ON by default: public STUN servers let two devices on different Wi-Fi / mobile data find each other
  // (they learn your public IP address). Turn it off in the connection screen to stay on the local network only.
  ice:ADB.Net.iceServers(store.get('stun',true)),
  onmessage:onNet,onclose:onLost,onfail:connFailed});app.net=n;return n;}
function refreshNetPanel(){document.querySelectorAll('.netpanel').forEach(e=>e.remove());if(isOnline()&&['lobby','setup','result','play'].includes(app.screen))document.body.append(netPanel());}
// the connection could not be made (not a disconnect): say what to check
function connFailed(g){ADB.snd.play('warn');if(ADB.voice)ADB.voice.event('net',{kind:'fail'});const stunOn=store.get('stun',true);
  const why=stunOn?(g&&g.srflx===0?'公開アドレスを取得できませんでした(STUNがブロックされているネットワークかもしれません)。':''):'「別のネットワークともつなぐ」がOFFです。違うWi-Fi・スマホ回線の相手とつなぐには、両方の端末でONにしてください。';
  const txt='つながりませんでした。'+why+'両方の端末でこのページ/アプリを開いたまま、もう一度お試しください。会社・学校のWi-Fiやスマホ回線など、通信が制限されたネットワークでは直接つなげないことがあります(その場合は、中継サーバー(TURN)の設定が必要です)。';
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
  if(m.t==='roulette'&&app.role==='guest'){runRoulette({w:m.w,st:m.st,total:m.total,onDone:()=>{}});return;}
  if(m.t==='ver'&&app.role==='guest'){checkVer(m.ver);return;}
  if(m.t==='hello'&&app.role==='host'){checkVer(m.ver);app.net.send({t:'ver',ver:ADB.VERSION});const p=r.players[1];p.name=cleanName(m.name)||'Player 2';p.char=ADB.CHARS[m.char]&&ADB.CHAR_IDS.includes(m.char)?m.char:'nox';p.id=String(m.id||'').slice(0,20);p.ctl='remote';p.ready=false;pushRoom();return;}
  if(m.t==='profile'&&app.role==='host'){const p=r.players[1];if(m.name!=null)p.name=cleanName(m.name)||'Player 2';if(m.char&&ADB.CHAR_IDS.includes(m.char))p.char=m.char;resetReady();pushRoom();return;}
  if(m.t==='ready'&&app.role==='host'){r.players[1].ready=!!m.v;pushRoom();return;}
  if(m.t==='act'&&app.role==='host'){const res=submitAuth(1,m.a);if(res.err){app.net.send({t:'reject',reason:res.err});sendState([]);}return;}
  if(m.t==='room'&&app.role==='guest'){const prev=app.room?app.room.phase:null;app.room=m.room;
    if(m.room.phase==='result'&&prev!=='result'){hideGameEnd();app.screen='result';teardownPlay();ADB.snd.play(m.room.result&&m.room.result.winner===1?'win':m.room.result&&m.room.result.winner===-1?'click':'lose');render();return;}
    if(m.room.phase==='games'){teardownPlay();app.screen='lobby';}else if(m.room.phase==='setup'){teardownPlay();app.screen='setup';}else if(m.room.phase==='play'&&app.screen!=='play'){}
    render(app.screen==='play'?false:true);return;}
  if(m.t==='start'&&app.role==='guest'){app.room=m.room;teardownPlay();app.skillFlash=[0,0];const g=m.room.gameId,mod=MODS[g];
    if(g==='fallen'){app.fcInit={seed:m.seed,first:m.first};const st=mod.init(ADB.clone(m.room.rules),m.seed,m.first,[m.room.players[0].char,m.room.players[1].char],'rt');app.screen='play';mountFC(st,false);render(true);}
    else{const s=mod.init(ADB.clone(m.room.rules),m.seed,m.first,[m.room.players[0].char,m.room.players[1].char]);const now=Date.now();app.match={mod,s,clocks:[45000,45000],turnAt:now,startAt:now,ev:[]};app.hist=[{seat:-1,desc:'対戦開始',s,ev:[]}];app.screen='play';render();}return;}
  if(m.t==='state'&&app.role==='guest'){if(!app.match)return;const mm=app.match;if(mm.s.g==='rune'&&m.s.mana[1]>=5&&mm.s.mana[1]<5)ADB.snd.play('mana',0,.35);mm.s=m.s;mm.clocks=m.clocks;mm.turnAt=Date.now();noteEvents(m.ev);if(m.desc)app.hist.push({seat:m.seat,desc:m.desc,s:m.s,ev:m.ev||[]});
    const redraw=()=>{if(app.match===mm&&app.screen==='play')render();};
    if(mm.s.g==='rune'&&ADB.anim.play({ev:m.ev||[],final:m.s,N:m.s.N,who:whoIs,render:redraw,done:redraw}))return;
    if(app.screen==='play')render();return;}
  if(m.t==='gend'){const d=Math.max(0,Math.min(10000,+m.d||0));setTimeout(()=>{if(app.room&&app.room.phase!=='result')showGameEnd();},d);return;}
  if(m.t==='reject'){ADB.snd.play('err');return;}
  if(m.t==='jk'){if(app.role==='host'&&ADB.first.hostChoose(m))return;ADB.first.onMsg(m,firstOpts());return;}
  if(m.t==='retire'&&app.role==='host'){endRetire(1);return;}
  if(m.t==='leave'){ADB.toast('相手が退出しました');closeNet();app.netState='lost';if(app.room){app.room.players[1].name=app.role==='host'?'(未接続)':app.room.players[1].name;app.room.phase='games';}teardownPlay();app.screen='lobby';render();return;}
  if(['fc','fcs','fcc'].includes(m.t)&&app.fc){app.fc.onMsg(m);}}
function netPanel(){const st=app.netState;const cls={connected:'g',connecting:'y',offer_wait:'y',answer_wait:'y',lost:'r',failed:'r'}[st]||'n';
  const label={none:'未接続',offer_wait:'待機中(招待コード発行済み)',answer_wait:'応答コードをホストへ返してください',connecting:'接続中…',connected:'接続済み',lost:'切断されました',failed:'接続できませんでした',closed:'未接続'}[st]||st;
  const opp=app.room&&app.room.players[app.role==='host'?1:0];
  return h('div',{class:'netpanel'},h('div',null,h('b',null,'対戦相手を接続')),h('div',null,h('span',{class:'dot '+cls}),label,st==='connected'&&app.net?` (${app.net.rtt||'-'}ms)`:''),
    st==='connected'&&opp?h('div',{class:'mut'},`相手:${opp.name} / `+({lan:'同じネットワーク内で直接通信',internet:'インターネット越しに直接通信',relay:'中継サーバー経由'}[app.netPath]||'P2P直接通信')):null,
    st==='connected'&&app.verWarn?h('div',{class:'banner'},`⚠ バージョン違い(相手 ${app.verWarn} / 自分 ${ADB.VERSION})`):null,
    h('div',{class:'row',style:{marginTop:'6px'}},h('button',{class:'btn sm',onclick:openConn},st==='connected'?'接続情報':'接続する'),h('button',{class:'btn sm',onclick:()=>{leaveRoom();}},'退出')));}
function copyText(t,btn){const done=()=>{if(btn){const o=btn.textContent;btn.textContent='コピーしました';setTimeout(()=>btn.textContent=o,1500);}};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(done,()=>fallback());}else fallback();
  function fallback(){const ta=document.createElement('textarea');ta.value=t;document.body.append(ta);ta.select();try{document.execCommand('copy');done();}catch(e){ADB.toast('手動でコードを選択してコピーしてください');}ta.remove();}}
const inviteLink=c=>siteBase()+'#join='+c;
// ---- link join (relay) ----
const siteBase=()=>isWeb()?location.origin+location.pathname:ADB.SITE;
const roomLink=r=>siteBase()+'#j='+r;               // short: https://.../arcana-duel-box/#j=K7QM2XJ9PA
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
  stopQuick();setStatus('招待を探しています…');
  const offer=await ADB.relay.latest(room,'O',9000);
  if(!offer)throw new Error('招待が見つかりません。リンクが古いか、ホストが招待を作り直したかもしれません');
  setStatus('接続の準備をしています…(数秒かかります)');
  const n=makeNet();const ans=await n.guestJoin(offer);
  await ADB.relay.post(room,'A',ans);
  setStatus('ホストの応答を待っています…');}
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
    const web=isWeb();
    if(how==='quick'){
      const more=h('details',{class:'more'},h('summary',null,'くわしい説明 / 別のネットワークとつなぐ'),
        h('div',{class:'mut'},'リンクの受け渡しには、接続用の情報(IPアドレスを含む)だけを、公開の中継サービス(ntfy.sh)で一時的にやり取りします。ゲームの内容は端末どうしで直接通信します。'),
        tab==='host'?h('div',{class:'mut'},'「アプリ版用リンク」は、相手がPC版アプリ(exe)を入れているときに使います(開くとき「アプリを開きますか?」と聞かれます)。普通のリンクは、ブラウザ/インストール版でそのまま参加できます。'):null,
        stunBox,turnBox(),
        h('div',{class:'mut'},'つながらない場合:招待の作り直し、同じWi-Fiでの再試行、(別ネットワークなら)両方でSTUNをON、または上の「コードを手で渡す」方式をお試しください。すべての回線での接続は保証されません。'));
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
      box.append(h('div',{class:'mut'},'サーバーを使わず、2台の端末でコードを交換して直接つなぎます。コードは信頼できる相手とだけ共有してください。'),stunBox);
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
    if(how==='manual')box.append(h('div',{class:'mut'},'つながらない場合:招待の作り直し、同じWi-Fiでの再試行、(別ネットワークなら)両方でSTUNをON、または「リンクで接続」をお試しください。すべての回線での接続は保証されません。'));};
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
if(isElectron())setTimeout(()=>checkPcUpdate(false),3000);
if(isWeb()){setTimeout(()=>checkUpdate(false),2000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastUpdChk>10*60*1000)checkUpdate(false);});}
joinFromHash();
})(window);
