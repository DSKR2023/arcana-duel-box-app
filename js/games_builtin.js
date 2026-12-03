// ===== the four built-in games, registered through ADB.registerGame (see js/core.js and dev_docs/GAME_API.md) =====
// Their engines (rune.js, eclipse.js, astral.js, fallen.js) and UIs (ui_*.js) are unchanged; this file only adds the metadata the
// shell needs: names, genre, how-to text, slideshow captions, and the few per-game hooks that used to be hard-coded in app.js.
(function(G){
const ADB=G.ADB,h=ADB.h;
// how-to text (shown in the "遊び方" screen)
const TXT={
  rune:['マンカラ型のゲームです。魔石を反時計回りに1個ずつ配り、自分のゴールに蓄えます。','・自陣の空でない穴を選ぶと、その穴の石を右隣から1個ずつ配ります。出る順番は、黒石(重石)がいちばん先、そのあとは「先に入った石から先に」。いちばん新しい石がいちばん遠くに着きます。相手ゴールは飛ばします。','・最後の1個が自分のゴールに入ると、もう一度動かせます(再行動)。','・捕獲ボーナス:最後の1個が自陣の「空だった穴」に止まり、対面に3個以上あれば、上下の穴の点数の合計(最大2点)が得点に加算されます。石は盤に残ります。','・白1点/黒2点(重いので、配るときいちばん先に出る。黒石だけの穴で、最後の1個が自陣の穴に止まると、その黒石は対面の穴へ送られる)/赤3点(最後の1個が相手の穴で止まると爆発して、その穴を空にする)/青1点(ゴールに入る時、既存石を1個複製)。','・ゴールに石が入るたびマナ+1(最大5)。マナ5でスキル。',
  '・【ミラーボーナス】最後の石が自陣の穴に止まり、その対面(上下)の穴と石数が同じ(4個以上)だと、上下2つの穴の点数の合計がボーナスとして得点に加算されます(石は盤上に残ります)。1回のボーナスは最大6点。ボーナスはゴールの石ではないのでマナにはならず、スキルには使えません。ルール設定でOFFにもできます。','・どちらかの側の穴がすべて空になったら終局。盤上に残った石は回収せず、得点にも数えません(ゴールの石とボーナスで勝敗が決まります)。'],
  eclipse:['相手の石を挟んで自色に反転させる、リバーシ系の盤面ゲームです。','・空きマスに置き、8方向で相手石を挟める場所だけ置けます。置けなければパス。','・特殊コマは各1個:爆弾(3手後に隣接石を反転)/アンカー(反転されない)/ゴースト(相手石に上書き、次の自手番で消える)。','・石数が多い方が勝ち。壁・空きマスは数えません。'],
  fallen:['落下する導線タイルを積み、左右の端子をつなぐと消去・攻撃になる対戦パズルです(リアルタイム180秒)。','・左端子につながったタイルは青、右端子につながったタイルは赤で光ります。青と赤がつながる(左右がつながる)と、枝分かれ分も含めて消え、重力で落ちて連鎖します。','・得点は、消したセル×10+連鎖ボーナス。盤面が空になる「全消し」は、攻撃+5・マナ+1・1000点です。','・消したセル数に応じて相手に邪魔ブロックを送ります。邪魔は予告され、約2手かけて上から落ちてきます(「来襲N個 あとM手」と▼の位置で確認できます)。','・操作: ←→で移動、↑/Xで回転、Zで逆回転、↓で加速、Spaceで即落下、Hでホールド(1ピースにつき1回)。ときどき2連・4連の大きなピースも出ます(設定でOFF可)。','・通電5セルごとにマナ+1。マナ5でスキルを、Eキー1つで使えます(Shift/Cでも可)。盤面下に、自分のキャラのスキルが表示されます。クロノ・シオンは、矢印キー+Enterで対象を選びます(マウス・タッチでも選べます。Escで取消)。','・時間切れは、設定した基準(点数/消した数/送った数)の多い方が勝ち。出現できなくなったら負けです。'],
  astral:['寿命つきの○×で、規定数(既定は4×4盤で3つ。ルール設定で変更できます)を縦横斜めに並べたら勝ちのゲームです。','・通常記号は各自「盤面の一辺」個まで。超えると最古が消滅予定になり、次の自手番に消えます。','・特殊記号は各1回:鍵(固定)/矢印(隣を押す)/幻影(相手の記号を消して置く)/罠(秘密の封印)。','・スキルは1回/ゲーム。クロノ・ノクス・ギアは通常の手の前に、シオンは手の代わりに使います。']};

// lobby card previews (a small picture on the card)
const pvRune=()=>h('div',{class:'row',style:{gap:'2px',flexWrap:'nowrap'}},[...'wkru'].map(t=>{const g=ADB.gem(t);g.style.width='40px';g.style.position='static';return g;}));
const pvEclipse=()=>h('div',{style:{fontSize:'22px'}},'● ○ ●');
const pvFallen=()=>h('div',{style:{fontSize:'22px',color:'#3fd6c2'}},'━┓┏━');
const pvAstral=()=>h('div',{style:{fontSize:'26px'}},h('span',{style:{color:'var(--p0)'}},'○'),h('span',{style:{color:'var(--p1)'}},'×'),h('span',{style:{color:'var(--p0)'}},'○'));
const HINT='ミスの確率と、何手先まで読むかが変わります。';
ADB.registerGame({id:'rune',name:'ルーン・ハーベスト',en:'RUNE HARVEST',desc:'魔石を巡らせ、ゴールに蓄える',genre:'board',control:'mouse',flavour:'turn',classic:true,glyph:'💎',color:'#6aa7ff',
  mod:ADB.rune,ui:ADB.ui.rune,howto:TXT.rune,preview:pvRune,levelHint:HINT,
  noTimeCap:r=>+r.N>=9,   // the two biggest board sizes (9 and 10 pockets) have no 5-minute cap: they cannot be finished in time
  slides:[
    {glyph:'💎',head:'穴を選んで石を配る',cap:'自陣の穴を1つ選ぶと、その穴の石をぜんぶ手に取り、反時計回りに1個ずつ隣の穴へ配ります。相手のゴールは飛ばします。'},
    {glyph:'🔁',head:'ゴールで再行動',cap:'最後の1個が自分のゴールにちょうど入ると、もう一度動かせます。数を数えて、連続で動く手順を探しましょう。'},
    {glyph:'⚔️',head:'捕獲ボーナスで追い上げ',cap:'最後の1個が自陣の「空だった穴」に止まり、向かいに3個以上あれば、点数が加算(最大2点・石は残ります)。黒石(2点)・赤石(爆発)・青石(複製)も使いこなそう。'},
    {glyph:'✨',head:'マナがたまったらスキル',cap:'ゴールに石が入るたびマナ+1。5たまると、キャラ固有のスキルで配る向きを変えたり、石を入れ替えたりできます。'}]});
ADB.registerGame({id:'eclipse',name:'エクリプス・グリッド',en:'ECLIPSE GRID',desc:'魔導石を挟んで反転させる',genre:'board',control:'mouse',flavour:'turn',classic:true,glyph:'🌗',color:'#8f7bff',
  mod:ADB.eclipse,ui:ADB.ui.eclipse,howto:TXT.eclipse,preview:pvEclipse,levelHint:HINT,
  noTimeCap:r=>+r.n>=11,  // 11x11 and 12x12 (the two biggest) have no 5-minute cap
  slides:[
    {glyph:'⚫',head:'置いて、挟んで、反転',cap:'空きマスに石を置き、相手の石を縦・横・斜めで挟むと、挟まれた石が自分の色にひっくり返ります。挟める場所にしか置けません。'},
    {glyph:'💣',head:'3つの特殊コマ',cap:'爆弾(3手後に隣の石を反転)、アンカー(反転されない)、ゴースト(相手の石に重ねて置け、次の自手番で消える)が各1個使えます。'},
    {glyph:'🌀',head:'固有スキルで流れを変える',cap:'相手の石を消す、奪う、自分の石を動かす。キャラごとの切り札を、角を取られた直後などに使うと効果的です。'},
    {glyph:'🏁',head:'石の数で勝負',cap:'置ける場所がなければパス。終局したとき、盤上の石が多い方の勝ち。角を押さえると安定します。'}]});
ADB.registerGame({id:'fallen',name:'フォールン・コア',en:'FALLEN CORE',desc:'導線を左右の端子へつなぐ',genre:'action',control:'keyboard',flavour:'rt',runner:'custom',classic:true,glyph:'⚡',color:'#3fd6c2',duration:180000,
  mod:ADB.fallen,ui:ADB.ui.fallen,howto:TXT.fallen,preview:pvFallen,levelHint:'ミスの確率・読みの深さ・操作の速さが変わります。',
  panic:(s,seat)=>!!(s&&s.b&&s.b[seat]&&s.b[seat].pend>=5),
  describeRt:(evs,names)=>ADB.replay.describeFc(evs,names),
  slides:[
    {glyph:'🧩',head:'導線タイルを積む',cap:'落ちてくる導線タイルを ←→ で動かし、↑/X で回転、Space で一気に落とします。ホールド(H)も使えます。'},
    {glyph:'🔌',head:'左右の端子をつなぐ',cap:'左端子から青、右端子から赤の電気が流れます。青と赤がつながると、つながったタイルが消え、重力で落ちて連鎖します。'},
    {glyph:'💥',head:'消すほど相手に邪魔ブロック',cap:'消したセルの数に応じて、相手に邪魔ブロックが予告つきで降ります。盤面が空になる「全消し」は大きなボーナスです。'},
    {glyph:'⏱️',head:'マナとスキル、そして180秒',cap:'通電5セルごとにマナ+1。5たまったらEキーでスキル。時間切れは設定した基準で判定し、出現口が塞がれたら負けです。'}]});
ADB.registerGame({id:'astral',name:'アストラル・クロス',en:'ASTRAL CROSS',desc:'寿命とラインの駆け引き',genre:'puzzle',control:'mouse',flavour:'turn',classic:true,glyph:'○×',color:'#ff7f9a',
  mod:ADB.astral,ui:ADB.ui.astral,howto:TXT.astral,preview:pvAstral,levelHint:HINT,hidden:false,
  noTimeCap:r=>+r.n>=5,   // 5x5 and 6x6 (the two biggest) have no 5-minute cap
  normalizeRules:r=>{if(r.L>r.n)r.L=r.n;},
  cover:s=>!!(s.traps&&s.traps.length),
  slides:[
    {glyph:'○×',head:'ラインを先に完成',cap:'○と×を交互に置き、縦・横・斜めに決まった数(3〜5)を先に並べた方の勝ち。盤面サイズと目標数はルーム設定で選べます。'},
    {glyph:'⌛',head:'記号には寿命がある',cap:'通常の記号は各自「盤面の一辺」個まで。超えると最古の記号が消滅予定になり、次の自分の手番で消えます。'},
    {glyph:'🗝️',head:'特殊記号を1回ずつ',cap:'鍵(固定)・矢印(隣を押す)・幻影(相手の記号を消して置く)・罠(秘密の封印)。タイミングで形勢が一変します。'},
    {glyph:'⚡',head:'スキルは1ゲーム1回',cap:'クロノ・ノクス・ギアは通常の手の前に、シオンは手の代わりに使います。ここぞという場面まで取っておきましょう。'}]});
})(window);
