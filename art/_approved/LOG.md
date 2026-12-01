# 生成画像の判定ログ

## slide_kv (メルティング・スライド / キービジュアル)  ->  assets/slides/slide_1.webp
- v1 (2026-12-01): 構図・キャラ(クロノ/ギア)・4x4の盤と空き1つ・ボム/歯車/氷・下1/4の空き = OK。
  NG: (1) 全体がつるつるした光沢のデジタル塗り(手描き感が弱い) (2) タイルがガラスのようにツヤツヤ (3) 背景の大時計/砂時計が細かく縮小で潰れそう。
  直し指示: 線の強弱と揺れ・ベタ塗り+塗り分けの影・発光を弱める / 石板のマットな質感(氷だけ少しツヤ) / 背景を大きく単純に。
- v2: 上記3点が改善(マット、塗り分け、背景が単純)。文字なし、盤のルール表現OK -> 採用。

## slide  ->  assets/slides/slide.webp
- v2を採用(v1の光沢・ガラス質のタイル・細かい背景を直してもらった)

## mines  ->  assets/slides/mines.webp
- v1: 扇に読めない文字のような模様、開いたマスに爆弾と矢印(ルールと矛盾) -> 直し指示。v2で2点とも修正されたので採用(盤8x8を確認)

## pairs  ->  assets/slides/pairs.webp
- v1: 前のゲームの羅針盤が混入、25枚(正しくは20枚)、ノクスに不要な手札 -> 直し指示。v2: 5列x4段=20枚、混入なし。採用

## connect  ->  assets/slides/connect.webp
- v1: 斜めの石が宙に浮き重力ルールと矛盾 -> 直し指示。v2: 全部下から積まれ、盤7x6。採用

## checker  ->  assets/slides/checker.webp
- v1: 駒が1段に6個/青7個、技の輪に3種、扇に文字状の模様。v2: 矢印が味方を飛び越えて2マス。v3: 青が5個。各回指摘して直してもらい v4 を採用

## bluff  ->  assets/slides/bluff.webp
- v1: 左がシオンになっていた(依頼はノクス) -> 直し指示。v2はChatGPTが2案を提示、元のキャラに近い1案目を採用

## janken  ->  assets/slides/janken.webp
- v1: バリアがグーの札に付き、鎖が場の札にあった(ルール違い) -> 直し指示。v2: 場にグー(炎)とパー(盾)、手札のパーに封印。採用

## prism  ->  assets/slides/prism.webp
- v1: 危険ラインが片方の場だけ -> 直し指示。v2で両方に。採用

## worm  ->  assets/slides/worm.webp
- v1: 左がクロノ(依頼はギア)、体が滑らかでマス目に見えない、石壁が多すぎる -> 直し指示。v2で3点とも修正。採用

## gdrop  ->  assets/slides/gdrop.webp
- v1: 扇に読めない文字状の模様 -> 画像を添付し直して指示。v2で雲の模様に。採用

## rune  ->  assets/slides/rune.webp
- v1で採用(穴6x2と蔵2つ、キャラ一致、文字なし)

## eclipse  ->  assets/slides/eclipse.webp
- v1で採用(盤8列を目盛りで確認、爆弾・錨・幽霊の駒、キャラ一致、文字なし)

## fallen  ->  assets/slides/fallen.webp
- v1で採用(青い左端子と赤い右端子、片側の通電、ギアとシオン、扇は雲模様)

## astral  ->  assets/slides/astral.webp
- v1で採用(○×、薄れて消える記号、鍵・矢印・幻影の表現、クロノとギア。懐中時計は描かれていないが衣装は一致)
