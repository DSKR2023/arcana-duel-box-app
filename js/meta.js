// ===== ADB.meta : the "outside the game" layer — player level (XP), achievements (visible ones + secret ones that never show up until you unlock them), unlocks, story-mode progress =====
// Everything is saved on this device (localStorage key adb.meta). app.js reports events (match end, skill use, ...); this file decides what they mean.
//   unlocks   : the 4 classic games are always open. The other games open (for CPU / local / online) after you WIN them once in the story mode
//               (or win them as a guest in somebody's online game). ?dev=1 opens everything.
//   level     : reaching a level also opens games (M.UNLOCK_LV). Level comes from XP of every kind of match (CPU / online / story; local play gives a little).
//   story     : 4 tiers (イージー Lv3 / ノーマル Lv7 / ハード Lv9 / アルカナ・マイスター Lv10). Each tier clear adds 2 games to the story pool.
(function(G){
const ADB=G.ADB,h=ADB.h,store=ADB.store;const M=ADB.meta={};
const CLASSIC=['rune','eclipse','fallen','astral'];
M.CLASSIC=CLASSIC;
M.BASE_POOL=['rune','eclipse','fallen','astral','pairs','janken'];     // games a story run can use from the very start
M.TIERS=[
  {id:'easy',name:'イージー',lv:3,reward:['mines','connect'],blurb:'まずはここから。CPUはやさしめ(Lv.3)'},
  {id:'normal',name:'ノーマル',lv:7,reward:['checker','bluff'],blurb:'しっかりした手応え(Lv.7)'},
  {id:'hard',name:'ハード',lv:9,reward:['slide','gdrop'],blurb:'かなり強い(Lv.9)'},
  {id:'master',name:'アルカナ・マイスター',lv:10,reward:['prism','worm'],blurb:'最上級。箱庭の頂点に挑む(Lv.10)'}];
const TITLES=[[1,'見習い'],[3,'駒使い'],[6,'盤上の旅人'],[10,'策士'],[15,'魔導の徒'],[20,'工房の客人'],[28,'夜の遊技者'],[36,'時の番人'],[45,'アルカナの使い手'],[60,'アルカナの王']];
// player level needed to open each non-classic game by levelling (the story / online-win routes still work too)
M.UNLOCK_LV={pairs:2,janken:3,mines:4,connect:5,bluff:6,checker:7,slide:8,gdrop:9,prism:10,worm:12};
const GENRE=id=>(ADB.GAMES[id]||{}).genre;

// ---------- data ----------
const blank=()=>({v:1,xp:0,ach:{},free:[],cleared:{},tierChars:{},
  n:{played:0,wins:0,cpuPlayed:0,cpuWins:0,localPlayed:0,onlinePlayed:0,onlineWins:0,draws:0,skills:0,retires:0,jankenWins:0,jankenRow:0,storyWins:0,storyClears:0,lumiTaps:0},
  streak:0,bestStreak:0,loseRow:0,maxLvBeat:0,lv10:{w:0,l:0,row:0,games:{}},src:{},seen:null,perGame:{},charWins:{},skillChars:{},intro:{},flags:{},lastGame:'',rep:0});
let D;
function load(){try{const j=store.get('meta',null);D=j&&typeof j==='object'?Object.assign(blank(),j):blank();D.n=Object.assign(blank().n,D.n||{});D.lv10=Object.assign(blank().lv10,D.lv10||{});D.lv10.games=D.lv10.games||{};D.src=D.src||{};}catch(e){D=blank();}}
function save(){try{store.set('meta',D);}catch(e){}}
load();
M.data=()=>D;
M.reset=()=>{D=blank();save();};

// ---------- level ----------
const need=L=>80+40*L;
const lvXp=L=>{let s=0;for(let k=1;k<L;k++)s+=need(k);return s;};M.xpFor=lvXp;
M.level=()=>{let L=1,x=D.xp;while(x>=need(L)&&L<99){x-=need(L);L++;}return{level:L,into:x,need:need(L),xp:D.xp};};
M.title=L=>{let t=TITLES[0][1];for(const [lv,n] of TITLES)if(L>=lv)t=n;return t;};
function addXp(n){const before=M.level().level;D.xp+=n;const after=M.level().level;if(after>before){queue(`⭐ レベルアップ! Lv.${after}(${M.title(after)})`);levelUnlocks(true);}}
// open every game whose level has been reached (announce=false: silent catch-up for saves made before this rule existed)
function levelUnlocks(announce){const L=M.level().level;let got=false;
  for(const g of Object.keys(M.UNLOCK_LV)){if(L>=M.UNLOCK_LV[g]&&M.unlockFree(g,'level')){got=true;if(announce)queue(`🔓 Lv.${M.UNLOCK_LV[g]}到達: 「${(ADB.GAMES[g]||{}).name||g}」が解放されました`);}}
  if(got)save();return got;}
M.lockHint=g=>{const n=M.UNLOCK_LV[g];return (n?`Lv.${n} か、`:'')+'ストーリーで勝つと解放';};
M.lockShort=g=>{const n=M.UNLOCK_LV[g];return n?`🔒 Lv.${n}で解放`:'🔒 未解放';};
M.nextUnlock=()=>{const L=M.level().level;let best=null;for(const g of Object.keys(M.UNLOCK_LV)){if(D.free.includes(g)||M.UNLOCK_LV[g]<=L)continue;if(!best||M.UNLOCK_LV[g]<M.UNLOCK_LV[best])best=g;}return best;};

// ---------- unlocks ----------
M.isOpen=g=>CLASSIC.includes(g)||(ADB.devMode&&ADB.devMode())||D.free.includes(g);
// games that opened since the selection screen was last shown (the screen pops up "new game!" once for each)
M.takeNew=()=>{if(ADB.devMode&&ADB.devMode())return[];if(!Array.isArray(D.seen)){D.seen=CLASSIC.concat(D.free);save();return[];}
  const n=D.free.filter(g=>!D.seen.includes(g)&&ADB.GAMES[g]&&ADB.GAMES[g].implemented!==false);
  if(n.length){D.seen=D.seen.concat(n);save();}return n.map(g=>({g,src:D.src[g]||'story',lv:M.UNLOCK_LV[g]}));};
M.openCount=()=>ADB.GAME_IDS.filter(M.isOpen).length;
M.storyPool=()=>{const p=M.BASE_POOL.slice();for(const t of M.TIERS)if(D.cleared[t.id])p.push(...t.reward);return p.filter(g=>ADB.GAMES[g]&&ADB.GAMES[g].implemented!==false);};
M.tierOpen=i=>i===0||!!D.cleared[M.TIERS[i-1].id]||(ADB.devMode&&ADB.devMode());
M.unlockFree=(g,src)=>{if(!g||CLASSIC.includes(g)||D.free.includes(g))return false;D.free.push(g);D.src[g]=src||'story';return true;};
M.SRC={level:'レベルで解放',story:'ストーリーで解放',online:'オンライン勝利で解放'};

// ---------- achievements ----------
const sum=o=>Object.values(o||{}).reduce((a,b)=>a+b,0);
const allG=()=>ADB.GAME_IDS;
const pgW=g=>(D.perGame[g]||{}).w||0,pgP=g=>(D.perGame[g]||{}).p||0;
const cnt=(k,n,txt)=>({prog:()=>[Math.min(D.n[k],n),n],test:()=>D.n[k]>=n});
const A=[];const hid=[];
const def=(id,name,desc,test,prog)=>A.push({id,name,desc,test,prog,hidden:false});
const sec=(id,name,desc,test)=>hid.push({id,name,desc,test,hidden:true});
// -- first steps
def('first_win','はじめの一勝','どれかのゲームで勝利する',()=>D.n.wins>=1);
def('plays_100','百戦の入口','合計100試合をプレイする',()=>D.n.played>=100,()=>[Math.min(D.n.played,100),100]);
def('plays_500','五百の盤面','合計500試合をプレイする',()=>D.n.played>=500,()=>[Math.min(D.n.played,500),500]);
// -- CPU wins
def('cpuwins_10','CPU退治','CPU戦で合計10勝する',()=>D.n.cpuWins>=10,()=>[Math.min(D.n.cpuWins,10),10]);
def('cpuwins_100','百人抜き','CPU戦で合計100勝する',()=>D.n.cpuWins>=100,()=>[Math.min(D.n.cpuWins,100),100]);
def('cpuwins_1000','千の勝利','CPU戦で合計1000勝する',()=>D.n.cpuWins>=1000,()=>[Math.min(D.n.cpuWins,1000),1000]);
// -- streaks
def('streak_3','三連勝','CPU戦で3連勝する',()=>D.bestStreak>=3,()=>[Math.min(D.bestStreak,3),3]);
def('streak_5','五連勝','CPU戦で5連勝する',()=>D.bestStreak>=5,()=>[Math.min(D.bestStreak,5),5]);
def('streak_10','十連勝','CPU戦で10連勝する',()=>D.bestStreak>=10,()=>[Math.min(D.bestStreak,10),10]);
// -- CPU level
def('lv5','中堅キラー','CPU Lv.5以上に勝利する',()=>D.maxLvBeat>=5);
def('lv8','強者殺し','CPU Lv.8以上に勝利する',()=>D.maxLvBeat>=8);
def('lv10','最強に挑む者','CPU Lv.10に勝利する',()=>D.maxLvBeat>=10);
// -- games
def('all_played','全種目、制覇への一歩','すべてのミニゲームを1回ずつプレイする',()=>allG().every(g=>pgP(g)>0),()=>[allG().filter(g=>pgP(g)>0).length,allG().length]);
def('all_won','全種目、勝利','すべてのミニゲームで1回ずつ勝利する',()=>allG().every(g=>pgW(g)>0),()=>[allG().filter(g=>pgW(g)>0).length,allG().length]);
def('game_10','得意種目','同じゲームで10勝する',()=>allG().some(g=>pgW(g)>=10),()=>[Math.min(10,Math.max(0,...allG().map(pgW))),10]);
def('all_genres','三ジャンル制覇','パズル・アクション・ボードの3ジャンルすべてで勝利する',()=>['puzzle','action','board'].every(t=>allG().some(g=>GENRE(g)===t&&pgW(g)>0)));
def('unlock_all','箱庭の鍵','すべてのミニゲームを解放する',()=>allG().every(g=>CLASSIC.includes(g)||D.free.includes(g)),()=>[allG().filter(g=>CLASSIC.includes(g)||D.free.includes(g)).length,allG().length]);
// -- story
def('story_first','勝ち抜きの第一歩','ストーリーモードで1戦勝利する',()=>D.n.storyWins>=1);
def('story_easy','イージー踏破','ストーリー「イージー」をクリアする',()=>!!D.cleared.easy);
def('story_normal','ノーマル踏破','ストーリー「ノーマル」をクリアする',()=>!!D.cleared.normal);
def('story_hard','ハード踏破','ストーリー「ハード」をクリアする',()=>!!D.cleared.hard);
def('story_master','アルカナ・マイスター','ストーリー「アルカナ・マイスター」をクリアする',()=>!!D.cleared.master);
def('story_chars','四人四色','4キャラ全員で、ストーリーをどれかクリアする',()=>ADB.CHAR_IDS.every(c=>M.TIERS.some(t=>(D.tierChars[t.id]||{})[c])),()=>[ADB.CHAR_IDS.filter(c=>M.TIERS.some(t=>(D.tierChars[t.id]||{})[c])).length,ADB.CHAR_IDS.length]);
// -- modes
def('local_1','ひとり二役','ローカル対戦を1回プレイする',()=>D.n.localPlayed>=1);
def('online_1','箱庭の向こうへ','オンライン対戦を1回プレイする',()=>D.n.onlinePlayed>=1);
def('online_win','遠くの友に勝つ','オンライン対戦で勝利する',()=>D.n.onlineWins>=1);
// -- characters
def('chars_win','全員で勝つ','4キャラすべてでCPU戦に勝利する',()=>ADB.CHAR_IDS.every(c=>D.charWins[c]),()=>[ADB.CHAR_IDS.filter(c=>D.charWins[c]).length,ADB.CHAR_IDS.length]);
def('mirror_win','鏡の中の自分','相手と同じキャラで勝利する',()=>!!D.flags.mirror);
// -- skills
def('skill_1','切り札','固有スキルを初めて使う',()=>D.n.skills>=1);
def('skill_50','スキルの達人','固有スキルを合計50回使う',()=>D.n.skills>=50,()=>[Math.min(D.n.skills,50),50]);
def('skill_all','四つの切り札','4キャラ全員の固有スキルを使う',()=>ADB.CHAR_IDS.every(c=>D.skillChars[c]),()=>[ADB.CHAR_IDS.filter(c=>D.skillChars[c]).length,ADB.CHAR_IDS.length]);
// -- exploring
def('intro_all','顔なじみ','キャラクター紹介を、案内役のルミも含めて全員分見る',()=>[...ADB.CHAR_IDS,'lumi'].every(c=>D.intro[c]),()=>[[...ADB.CHAR_IDS,'lumi'].filter(c=>D.intro[c]).length,5]);
def('credits','裏方に拍手','クレジットを見る',()=>!!D.flags.credits);
// -- levels
def('lv_5','レベル5','プレイヤーレベルが5になる',()=>M.level().level>=5,()=>[Math.min(M.level().level,5),5]);
def('lv_10','レベル10','プレイヤーレベルが10になる',()=>M.level().level>=10,()=>[Math.min(M.level().level,10),10]);
// ---- hidden (15) ----
sec('h_lumi','ルミの休憩時間','タイトルでルミを7回タップする',()=>D.n.lumiTaps>=7);
sec('h_konami','おなじみの呪文','タイトル画面で、あの有名なコマンドを入力する',()=>!!D.flags.konami);
sec('h_night','夜更かしさん','午前3時台に試合を終える',()=>!!D.flags.night);
sec('h_morning','朝活','午前5時台に勝利する',()=>!!D.flags.morning);
sec('h_quick','電光石火','30秒以内に勝負を決める',()=>!!D.flags.quick);
sec('h_narrow','紙一重','得点差1で勝利する',()=>!!D.flags.narrow);
sec('h_repeat','同じ釜の飯','同じゲームを続けて5回プレイする',()=>D.rep>=5);
sec('h_muted','無音の勝者','音をミュートしたまま勝利する',()=>!!D.flags.muted);
sec('h_resilient','七転び八起き','5連敗のあとに勝利する',()=>!!D.flags.resilient);
sec('h_pause','休憩上手','1試合のうちに10回ポーズする',()=>!!D.flags.pause10);
sec('h_retire','潔い撤退','リタイアを10回する',()=>D.n.retires>=10);
sec('h_janken','じゃんけん王','先攻決めのじゃんけんで3連勝する',()=>D.n.jankenRow>=3||!!D.flags.janken3);
sec('h_masterall','マイスター・オブ・マイスターズ','4キャラ全員で「アルカナ・マイスター」をクリアする',()=>ADB.CHAR_IDS.every(c=>(D.tierChars.master||{})[c]));
sec('h_special','特別な日','1/1・12/25・12/31のどれかに遊ぶ',()=>!!D.flags.special);
// battle-record secrets (CPU matches only; Lv.10 includes the story's final tier)
sec('h_lv1_lose','油断大敵','最弱のCPU(Lv.1)に負ける',()=>!!D.flags.lv1lose);
sec('h_lose10','どん底の底','CPU戦で10連敗する',()=>!!D.flags.lose10||D.loseRow>=10);
sec('h_draw5','引き分けの美学','引き分けを合計5回経験する',()=>D.n.draws>=5);
sec('h_lv10_first','いきなり頂点','生まれて初めての勝利が、Lv.10のCPU戦',()=>!!D.flags.lv10first);
sec('h_lv10_row5','最強殺しの連鎖','Lv.10のCPUに5連勝する',()=>!!D.flags.lv10row5||D.lv10.row>=5);
sec('h_lv10_lose100','不屈の挑戦者','Lv.10のCPUに合計100回負ける',()=>D.lv10.l>=100,()=>[Math.min(D.lv10.l,100),100]);
sec('h_lv10_comeback','二十敗の果てに','Lv.10のCPUに20回以上負けたあと、初めて勝つ',()=>!!D.flags.lv10comeback);
sec('h_lv10_all','最強を知る者','全ミニゲームで、Lv.10のCPUに勝利する',()=>ADB.GAME_IDS.length>0&&ADB.GAME_IDS.every(g=>D.lv10.games[g]),()=>[ADB.GAME_IDS.filter(g=>D.lv10.games[g]).length,ADB.GAME_IDS.length]);
sec('h_streak100','不敗神話','CPU戦で100連勝する',()=>D.bestStreak>=100,()=>[Math.min(D.bestStreak,100),100]);
sec('h_complete','箱庭の完成','ほかのすべての実績を解除する',()=>[...A,...hid].filter(x=>x.id!=='h_complete').every(x=>D.ach[x.id]));
M.ACH=A.concat(hid);
levelUnlocks(false);
M.VISIBLE=A.length;M.HIDDEN=hid.length;

function check(){let got=false,again=true,guard=0;
  while(again&&guard++<4){again=false;
    for(const a of M.ACH){if(D.ach[a.id])continue;let ok=false;try{ok=!!a.test();}catch(e){}
      if(ok){D.ach[a.id]=Date.now();got=true;again=true;addXp(a.hidden?80:30);queue(`🏆 実績解除: ${a.name}${a.hidden?'(かくし)':''}`);}}}
  if(got)save();}
M.count=()=>({shown:A.filter(a=>D.ach[a.id]).length,hidden:hid.filter(a=>D.ach[a.id]).length});

// ---------- notifications (a small banner at the top, one after another) ----------
let qEl=null,qList=[],qBusy=false;
function queue(t){qList.push(t);if(!qBusy)pump();}
function pump(){const t=qList.shift();if(!t){qBusy=false;return;}qBusy=true;
  const el=h('div',{class:'metabanner',role:'status'},t);document.body.append(el);
  setTimeout(()=>el.classList.add('on'),30);setTimeout(()=>{el.classList.remove('on');setTimeout(()=>{el.remove();pump();},300);},2600);}
M.notify=queue;

// ---------- events from the game ----------
// info: {game, mode:'npc'|'local'|'online'|'story', result:'win'|'lose'|'draw'|'na', level, ms, reason, scores, myChar, oppChar, muted, pauses}
M.matchEnd=function(i){
  const d=D,n=d.n,g=i.game;n.played++;const pg=d.perGame[g]||(d.perGame[g]={p:0,w:0});pg.p++;
  const cpu=i.mode==='npc'||i.mode==='story',real=i.reason!=='retire'||i.result==='lose';
  if(i.mode==='local')n.localPlayed++;
  if(i.mode==='online')n.onlinePlayed++;
  if(cpu)n.cpuPlayed++;
  d.rep=g===d.lastGame?d.rep+1:1;d.lastGame=g;
  const now=new Date(),hr=now.getHours(),mo=now.getMonth()+1,da=now.getDate();
  if(hr===3)d.flags.night=1;
  if((mo===1&&da===1)||(mo===12&&(da===25||da===31)))d.flags.special=1;
  if((i.pauses|0)>=10)d.flags.pause10=1;
  const lv=i.level|0;
  if(i.result==='draw'&&i.mode!=='local')n.draws++;
  if(cpu&&lv>=10){const t=d.lv10;
    if(i.result==='win'){if(t.l>=20)d.flags.lv10comeback=1;t.w++;t.row++;t.games[g]=1;if(t.row>=5)d.flags.lv10row5=1;if(n.wins===0)d.flags.lv10first=1;}
    else if(i.result==='lose'){t.l++;t.row=0;}}
  if(cpu&&i.result==='lose'&&lv<=1)d.flags.lv1lose=1;
  let xp=8;
  if(i.result==='win'&&i.mode!=='local'){
    n.wins++;pg.w++;xp+=20+(cpu?(i.level|0)*3:10);
    if(cpu){n.cpuWins++;d.streak++;d.bestStreak=Math.max(d.bestStreak,d.streak);d.maxLvBeat=Math.max(d.maxLvBeat,i.level|0);if(i.myChar)d.charWins[i.myChar]=1;
      if(d.loseRow>=5)d.flags.resilient=1;d.loseRow=0;}
    if(i.mode==='online')n.onlineWins++;
    if(i.myChar&&i.myChar===i.oppChar)d.flags.mirror=1;
    if(hr===5)d.flags.morning=1;
    if((i.ms|0)>=3000&&i.ms<30000&&i.reason!=='retire'&&i.reason!=='disconnect'&&i.reason!=='time')d.flags.quick=1;
    if(i.scores&&Math.max(i.scores[0],i.scores[1])>=3&&Math.abs(i.scores[0]-i.scores[1])===1)d.flags.narrow=1;
    if(i.muted)d.flags.muted=1;
    if(i.mode==='story'||i.mode==='online'){if(M.unlockFree(g,i.mode==='story'?'story':'online'))queue(`🔓 「${(ADB.GAMES[g]||{}).name||g}」が解放されました(CPU・ローカル・オンラインで遊べます)`);}
  }else if(i.result==='lose'&&cpu){d.streak=0;d.loseRow++;if(d.loseRow>=10)d.flags.lose10=1;}
  if(i.mode==='story'&&i.result==='win')n.storyWins++;
  addXp(xp);check();save();};
M.skill=function(char){D.n.skills++;if(char)D.skillChars[char]=1;check();save();};
M.retire=function(){D.n.retires++;check();save();};
M.jankenFirst=function(win){if(win){D.n.jankenRow++;if(D.n.jankenRow>=3)D.flags.janken3=1;}else D.n.jankenRow=0;check();save();};
M.introSeen=function(c){if(c&&!D.intro[c]){D.intro[c]=1;check();save();}};
M.creditsSeen=function(){if(!D.flags.credits){D.flags.credits=1;check();save();}};
M.lumiTap=function(){D.n.lumiTaps++;if(D.n.lumiTaps===3)queue('…ルミ「あの、くすぐったいです」');if(D.n.lumiTaps===6)queue('…ルミ「あと一回で、休憩時間になりそうです」');check();save();};
M.tierClear=function(tier,char){const first=!D.cleared[tier.id];D.cleared[tier.id]=1;(D.tierChars[tier.id]||(D.tierChars[tier.id]={}))[char]=1;D.n.storyClears++;
  addXp(first?200+tier.lv*20:60);check();save();return first;};
// konami code on the title screen
(function(){const seq=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];let k=0;
  G.addEventListener('keydown',e=>{const a=G.__adb;if(!a||a.screen!=='title')return;const key=e.key.length===1?e.key.toLowerCase():e.key;
    if(key===seq[k]){k++;if(k===seq.length){k=0;if(!D.flags.konami){D.flags.konami=1;check();save();}else queue('✨ もう見つけていますよ');}}else k=key===seq[0]?1:0;});})();

// ---------- UI ----------
M.chip=function(onclick){const L=M.level(),c=M.count();
  return h('button',{type:'button',class:'metachip',onclick,'aria-label':`レベル${L.level}。実績とレベルを見る`},
    h('span',{class:'lv'},'Lv.'+L.level),h('span',{class:'ttl'},M.title(L.level)),
    h('span',{class:'bar'},h('i',{style:{width:Math.round(L.into/L.need*100)+'%'}})),
    h('span',{class:'ac'},`🏆 ${c.shown}/${M.VISIBLE}`));};
M.screen=function(o){
  levelUnlocks(false);const L=M.level(),c=M.count();let tab='all';const box=h('div',{class:'col'});
  const gname=g=>(ADB.GAMES[g]||{}).name||g;
  // level -> rewards (games that open + titles), so the player can see what the next level gives
  const rewards=()=>{const rows=[];const gl=Object.keys(M.UNLOCK_LV).sort((x,y)=>M.UNLOCK_LV[x]-M.UNLOCK_LV[y]);
    const nxt=gl.find(g=>!D.free.includes(g)&&M.UNLOCK_LV[g]>L.level);
    for(const g of gl){const lv=M.UNLOCK_LV[g],got=D.free.includes(g);
      rows.push(h('div',{class:'lvrow'+(got?' got':'')+(g===nxt?' next':'')},h('b',{class:'lvn'},'Lv.'+lv),h('span',{class:'lvt'},'🎮 '+gname(g)),
        h('span',{class:'lvs mut'},got?'✅ '+(M.SRC[D.src[g]]||'解放済み'):g===nxt?`次の報酬(あと XP ${Math.max(0,lvXp(lv)-D.xp)})`:'🔒 未解放')));}
    const ttl=TITLES.filter(([lv])=>lv>1).map(([lv,n])=>h('div',{class:'lvrow'+(L.level>=lv?' got':'')},h('b',{class:'lvn'},'Lv.'+lv),h('span',{class:'lvt'},'🏷 称号「',h('span',null,n),'」'),h('span',{class:'lvs mut'},L.level>=lv?'✅ 獲得済み':'🔒')));
    return h('details',{class:'card col lvrw',open:true},h('summary',null,h('b',null,'🎁 レベルごとの報酬'),h('span',{class:'mut'},'  (レベルが上がるとミニゲームが解放されます。ストーリー/オンラインで勝って解放することもできます)')),
      h('div',{class:'lvlist'},rows),h('div',{class:'mut',style:{marginTop:'6px'}},'称号'),h('div',{class:'lvlist'},ttl));};
  const draw=()=>{box.replaceChildren();
    box.append(h('div',{class:'card col metahead'},h('div',{class:'row'},h('b',{class:'big'},'Lv.'+L.level),h('span',{class:'gold'},M.title(L.level)),h('span',{class:'mut grow',style:{textAlign:'right'}},`XP ${L.into} / ${L.need}(合計 ${L.xp})`)),
      h('div',{class:'metabar'},h('i',{style:{width:Math.round(L.into/L.need*100)+'%'}})),
      h('div',{class:'mut'},`実績 ${c.shown} / ${M.VISIBLE}  ・  解放済みミニゲーム ${M.openCount()} / ${ADB.GAME_IDS.length}`),
      (()=>{const g=M.nextUnlock();return g?h('div',{class:'gold'},`次の解放: Lv.${M.UNLOCK_LV[g]} で「${gname(g)}」(あと XP ${Math.max(0,lvXp(M.UNLOCK_LV[g])-D.xp)})`):h('div',{class:'mut'},'レベルで解放できるミニゲームは、すべて解放済みです');})()));
    box.append(rewards());
    const T=[['all','すべて'],['done','解除済み'],['todo','未解除']];
    box.append(h('div',{class:'gtabs'},T.map(([k,t])=>h('button',{class:'btn sm'+(tab===k?' on':''),onclick:()=>{tab=k;draw();}},t))));
    // secret achievements are not listed (nor counted) until they have been unlocked
    const list=M.ACH.filter(a=>(!a.hidden||D.ach[a.id])&&(tab==='all'||(tab==='done'&&D.ach[a.id])||(tab==='todo'&&!D.ach[a.id])));
    box.append(h('div',{class:'achlist'},list.map(a=>{const on=!!D.ach[a.id];const pr=!on&&a.prog?a.prog():null;
      return h('div',{class:'ach'+(on?' on':'')+(a.hidden?' hid':'')},h('div',{class:'ai'},on?(a.hidden?'✨':'🏆'):'🔒'),
        h('div',{class:'at'},h('b',null,a.name),h('div',{class:'mut'},a.desc),
          pr?h('div',{class:'ap'},h('span',{class:'metabar sm'},h('i',{style:{width:Math.round(pr[0]/pr[1]*100)+'%'}})),h('span',{class:'mut'},`${pr[0]} / ${pr[1]}`)):null,
          on?h('div',{class:'mut'},new Date(D.ach[a.id]).toLocaleDateString()+' 解除'):null));})));};
  draw();
  return h('div',{class:'col'},h('div',{class:'topbar'},h('button',{class:'btn sm',onclick:o.back},'← 戻る'),h('h2',null,'実績・レベル'),h('span')),box);};
})(window);
