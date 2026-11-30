// ===== ARCANA DUEL BOX core =====
(function(G){
const ADB = G.ADB = G.ADB || {};
// Shown on the title screen and exchanged when two players connect (PC <-> phone must run the same version).
// These two lines (and sw.js VERSION, package.json, version.json) are written by tools/version.js: do not edit them by hand.
ADB.VERSION = '0.0.008';
ADB.BUILD = 8;
// Public address of the published Web version (used to make invite links when the game runs as the exe / a local file).
// Change it here (and tools/site_config.json) if the site moves.
ADB.SITE = 'https://arcana-duel-box.vercel.app/play/';
// GitHub project that holds the PC releases (the exe looks here for a newer version).
ADB.REPO = 'DSKR2023/arcana-duel-box-app';
// Optional TURN relay servers, used only when two devices cannot connect directly (strict NATs, some mobile data / school / company networks).
// Put iceServers entries here, e.g. [{urls:['turn:turn.example.com:3478','turns:turn.example.com:443?transport=tcp'],username:'...',credential:'...'}]
// (or set localStorage 'adb.turn' to the same JSON array). Empty = no relay. Free TURN accounts: metered.ca, Cloudflare Realtime TURN.
// Note: credentials written here are public in the published site.
ADB.TURN = [];
ADB.CHARS = {
  chrono:{bio:'時間操作を得意とする、冷静な魔導士。計算が崩れると少し焦ってしまう。',id:'chrono',name:'クロノ',role:'時間魔導士',age:19,h:176,color:'#6aa7ff',line:'次の一手で、時間を取り戻す。',
    skills:{rune:['逆行の針','その手の配布方向を反転'],eclipse:['時間巻き戻し','相手の直前の通常石を1つ消す'],fallen:['リワインド・リンク','固定済み導線1つを90°回転'],astral:['クロノス・ディレイ','自分の寿命を2手延長し相手の最古を消す']}},
  nox:{bio:'軽口と心理戦が得意な怪盗。でも、勝負の約束は必ず守る。',id:'nox',name:'ノクス',role:'怪盗',age:20,h:180,color:'#b77bff',line:'いい手だね。じゃあ、いただこうか。',
    skills:{rune:['等価交換','自陣1穴と対面の全石を交換'],eclipse:['ファントム奪取','相手の通常石1つを自色へ'],fallen:['ファントム・スワップ','双方のNEXT先頭を交換'],astral:['トリック・スワップ','自分と相手の記号の位置を交換']}},
  gear:{bio:'好奇心いっぱいの若き建築家。思いついたらすぐ行動、組み替えが得意。',id:'gear',name:'ギア',role:'建築家',age:17,h:158,color:'#ffb04a',line:'ここを組み替えれば、まだいける！',
    skills:{rune:['防壁の設置','次の相手ターン、指定の自陣穴に入れない'],eclipse:['通行止め構築','開始時、ランダムな壁2マス'],fallen:['ユニバーサル・ハブ','次の落下タイルを万能ハブに'],astral:['フィールド・ロック','空きマス2つを3手の間ロック']}},
  sion:{bio:'物静かな軍師。盤面を見渡し、一歩ずらして勝機を作る。',id:'sion',name:'シオン',role:'軍師',age:18,h:170,color:'#4fd1a5',line:'一歩ずらすだけで、勝機は生まれる。',
    skills:{rune:['二段階布石','配布後、別の穴から1石を自陣へ移す'],eclipse:['戦術移動','自石1つを隣接空きマスへ移動(手番消費)'],fallen:['タクティカル・リンク','固定済みタイル1つを隣の空きへ移動'],astral:['スライド・オーダー','自分の記号1つを隣接空きマスへ移動(手番消費)']}},
  lumi:{bio:'対戦の準備を案内してくれる妖精。公平な受付係で、プレイアブルではない。',id:'lumi',name:'ルミ',role:'案内妖精',age:18,h:0,color:'#9be3b0',line:'ようこそ！ 対戦の準備をしましょう。',skills:{}}
};
ADB.CHAR_IDS=['chrono','nox','gear','sion'];
ADB.GAMES = {
  rune:{id:'rune',name:'ルーン・ハーベスト',en:'RUNE HARVEST',desc:'魔石を巡らせ、ゴールに蓄える'},
  eclipse:{id:'eclipse',name:'エクリプス・グリッド',en:'ECLIPSE GRID',desc:'魔導石を挟んで反転させる'},
  fallen:{id:'fallen',name:'フォールン・コア',en:'FALLEN CORE',desc:'導線を左右の端子へつなぐ'},
  astral:{id:'astral_cross',name:'アストラル・クロス',en:'ASTRAL CROSS',desc:'寿命とラインの駆け引き'}
};
ADB.GAME_IDS=['rune','eclipse','fallen','astral'];
// seeded rng stored in a state object field `rs`
ADB.rnd = function(o){ let t=(o.rs=(o.rs+0x6D2B79F5)|0); t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
ADB.rint = (o,n)=>Math.floor(ADB.rnd(o)*n);
ADB.clone = o=>JSON.parse(JSON.stringify(o));
ADB.uid = ()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
ADB.store = {
  get(k,d){try{const v=localStorage.getItem('adb.'+k);return v==null?d:JSON.parse(v);}catch(e){return d;}},
  set(k,v){try{localStorage.setItem('adb.'+k,JSON.stringify(v));}catch(e){}}
};
// time rule shared by turn-based games
// CPU strength: 1 (beginner) .. 10 (strongest). Old string levels are still understood.
ADB.lv=d=>{const n=typeof d==='number'?d:({easy:2,normal:5,hard:9}[d]||5);return Math.max(1,Math.min(10,Math.round(n)));};
ADB.LEVELS=[
 {n:1,name:'はじめて',tag:'初めて遊ぶ人向け',desc:'ほとんど考えずに動きます。ミスがとても多いので、ルールを覚えたい人向けです。'},
 {n:2,name:'かんたん',tag:'初心者向け',desc:'ときどき良い手を打ちますが、大きなミスもよくします。'},
 {n:3,name:'やさしめ',tag:'初心者向け',desc:'目先の得は取りますが、少し先のことは考えません。'},
 {n:4,name:'ちょっと弱め',tag:'慣れてきた人向け',desc:'基本は押さえていますが、たまにうっかりします。スキルも使い始めます。'},
 {n:5,name:'ふつう',tag:'標準',desc:'1手先まで考えて動く、標準的な強さです。ミスはほぼありません。'},
 {n:6,name:'ちょっと強め',tag:'中級者向け',desc:'相手の返し手を読み始めます。素早く判断して操作します。'},
 {n:7,name:'つよい',tag:'中級者向け',desc:'数手先まで読み、スキルや特殊コマをうまく使います。'},
 {n:8,name:'かなり強い',tag:'上級者向け',desc:'深く読み、ミスはほとんどしません。操作もかなり速いです。'},
 {n:9,name:'達人',tag:'上級者向け',desc:'じっくり考えて最善に近い手を探します。経験者でも手強い相手です。'},
 {n:10,name:'最強',tag:'腕に自信がある人向け',desc:'CPUが本気を出します。勝てたら相当の腕前です。'}];
ADB.LEVEL_HINT={rune:'ミスの確率と、何手先まで読むかが変わります。',eclipse:'ミスの確率と、何手先まで読むかが変わります。',astral:'ミスの確率と、何手先まで読むかが変わります。',fallen:'ミスの確率・読みの深さ・操作の速さが変わります。'};
// iterative deepening: finish depth 1, 2, 3 ... until the time budget is gone; a half-finished depth is thrown away.
ADB.TIMEUP={timeup:true};
ADB.AI_SCALE=1;   // multiplies every CPU thinking time (the head-to-head tests use a small value to run fast)
ADB.deepen=function(cand,maxD,lim,scoreFn){
  lim*=ADB.AI_SCALE;const t0=Date.now();let best=cand[0],order=cand.slice();
  for(let dd=1;dd<=maxD;dd++){let bv=-1e9,bb=null;const vals=[];
    try{for(const a of order){const v=scoreFn(a,dd,dd===1?Infinity:t0+lim,bv);vals.push([a,v]);if(v>bv){bv=v;bb=a;}}}
    catch(e){if(e!==ADB.TIMEUP)throw e;break;}
    best=bb||best;order=vals.sort((x,y)=>y[1]-x[1]).map(x=>x[0]);
    if(Date.now()-t0>lim)break;}
  return best;};
ADB.TIME={bank:45000,add:5000,cap:60000,eventMax:300000};
})(typeof globalThis!=='undefined'?globalThis:window);
