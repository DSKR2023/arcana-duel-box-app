// Optional screenshots for the slideshow under the game list (js/slideshow.js).
// Put images in this folder (assets/slides/) and list them per game id, in the order they should appear:
//   ADB_SLIDES.mines = [ {src:'assets/slides/mines_1.webp', cap:'安全マスを開けて得点'}, {src:'assets/slides/mines_2.webp', cap:'センサーで地雷を探る'} ];
// A game with no entry here (or whose images fail to load) shows text panels made from its how-to / slides captions instead.
// This file is also read by sw.js (offline precache), tools/build_web.js (existence check) and tools/make_single.js (images are embedded).
// Keep it a plain assignment like below (no other code): it must run both in the page and in the service worker.
(typeof window !== 'undefined' ? window : self).ADB_SLIDES = {
  slide: [ {src:"assets/slides/slide.webp", cap:"左右に並んだ盤を同時に進める競走。目標の配置を先に完成させよう"} ],
  mines: [ {src:"assets/slides/mines.webp", cap:"1つの盤を交互に開ける。地雷は閉じたマスの下を少しずつ移動する"} ],
  pairs: [ {src:"assets/slides/pairs.webp", cap:"効果つきの神経衰弱。王冠ペアは2点、罠カードは周りの位置を入れ替える"} ],
  connect: [ {src:"assets/slides/connect.webp", cap:"石を落として4つ並べる。衝撃石・氷結石・貫通石で盤が動く"} ],
  checker: [ {src:"assets/slides/checker.webp", cap:"駒は斜め前に1マス。駒ごとに1回だけの技(羽根・盾・拳)を持つ"} ],
  bluff: [ {src:"assets/slides/bluff.webp", cap:"伏せた札を差し出して宣言。信じるか、ダウトか"} ],
  janken: [ {src:"assets/slides/janken.webp", cap:"手札は各3枚。勝った札は場に残り、効果を持ち続ける"} ],
  prism: [ {src:"assets/slides/prism.webp", cap:"球を打ち返してブロックを壊し、相手にお邪魔を送る。コアで強化"} ],
  worm: [ {src:"assets/slides/worm.webp", cap:"2匹が同時に進むスネーク対戦。特殊な餌でルールが変わる"} ],
  gdrop: [ {src:"assets/slides/gdrop.webp", cap:"同じ色を4つつなげて消す。2連鎖で相手の重力が反転"} ],
  rune: [ {src:"assets/slides/rune.webp", cap:"魔石を1つずつ配り、自分の蔵にたくさん集めた方の勝ち"} ],
  eclipse: [ {src:"assets/slides/eclipse.webp", cap:"挟んで反転させる陣取り。爆弾・アンカー・ゴーストの特殊駒"} ],
  fallen: [ {src:"assets/slides/fallen.webp", cap:"回路タイルを積み、左右の端子をつなぐと消えて攻撃"} ],
  astral: [ {src:"assets/slides/astral.webp", cap:"寿命つきの○×。古い記号は消えていく"} ]
};
