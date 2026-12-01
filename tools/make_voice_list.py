# Makes the voice-list PDF for the 10 new games from tools/voice_new_games.json.
#   python tools/make_voice_list.py [output.pdf]
import sys, os, json, html
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(HERE, 'voice_new_games.json'), encoding='utf-8'))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', '新規10種ミニゲーム_ボイス制作リスト.pdf')
e = html.escape

lumi_n = sum(len(g['lines']) for g in D['lumi']['games']) + len(D['lumi']['firstMove'])
char_n = sum(len(c['lines']) for c in D['chars'])
total = lumi_n + char_n

def row(i, folder, t, when):
    return f'<tr><td class="n">{i}</td><td class="f">{e(folder)}</td><td class="t">{e(t)}</td><td class="w">{e(when)}</td><td class="c">□</td></tr>'

def table(rows):
    return '<table><thead><tr><th>No.</th><th>フォルダ</th><th>セリフ(= ファイル名)</th><th>いつ鳴るか</th><th>作成</th></tr></thead><tbody>' + ''.join(rows) + '</tbody></table>'

body = []
# --- lumi
rows = []; i = 1
for g in D['lumi']['games']:
    for ln in g['lines']:
        rows.append(row(i, 'ルミ/' + g['name'], ln['t'], ln['when'])); i += 1
for ln in D['lumi']['firstMove']:
    rows.append(row(i, 'ルミ/' + ln['folder'], ln['t'], ln['when'])); i += 1
lumi_html = f'<h2>② ルミ(案内妖精)― {lumi_n}本</h2><p class="style">声の演技: {e(D["lumi"]["style"])}</p>' + table(rows)
# --- chars
chars_html = ''
for c in D['chars']:
    rows = [row(k + 1, c['name'] + '/' + ln['folder'], ln['t'], ln['when']) for k, ln in enumerate(c['lines'])]
    chars_html += f'<h2 class="keep">③ {e(c["name"])} ― {len(c["lines"])}本</h2><p class="style">声の演技: {e(c["style"])}</p>' + table(rows)
# --- reuse
reuse_rows = ''.join(f'<tr><td>{e(r["scene"])}</td><td>{e(r["from"])}</td><td>{e(r["note"])}</td></tr>' for r in D['reuse'])
reuse_html = f'<table class="reuse"><thead><tr><th>場面</th><th>使う既存の声</th><th>扱い</th></tr></thead><tbody>{reuse_rows}</tbody></table>'

doc = f'''<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
@page {{ size: A4; margin: 14mm 12mm; }}
body {{ font-family: "Yu Gothic UI","Yu Gothic","Meiryo",sans-serif; color:#1b2336; font-size:10.5pt; line-height:1.55; }}
h1 {{ font-size:19pt; margin:0 0 2mm; letter-spacing:.04em; }}
.sub {{ color:#5a6786; margin:0 0 6mm; }}
h2 {{ font-size:13pt; margin:7mm 0 2mm; padding-left:3mm; border-left:4px solid #e0a53a; break-after:avoid; }}
p {{ margin:1.5mm 0; }}
.style {{ color:#3d4a6b; font-size:10pt; }}
table {{ width:100%; border-collapse:collapse; margin:2mm 0 4mm; font-size:9.3pt; }}
th,td {{ border:1px solid #c3cbe0; padding:1.4mm 2mm; vertical-align:top; }}
th {{ background:#edf0f8; text-align:left; font-weight:700; }}
tr {{ break-inside:avoid; }}
td.n {{ width:8mm; text-align:right; color:#6a7595; }}
td.f {{ width:36mm; color:#3d4a6b; }}
td.t {{ font-weight:700; }}
td.w {{ width:50mm; color:#4a5679; font-size:8.8pt; }}
td.c {{ width:11mm; text-align:center; font-size:12pt; }}
.box {{ background:#f6f8fd; border:1px solid #d5dcee; border-radius:2mm; padding:3mm 4mm; margin:3mm 0; }}
.box li {{ margin:.6mm 0; }}
code {{ background:#eef1f9; padding:0 1.2mm; border-radius:1mm; font-size:9.5pt; }}
.reuse td:nth-child(1) {{ width:48mm; font-weight:700; }}
.reuse td:nth-child(3) {{ width:42mm; }}
.big {{ font-size:15pt; font-weight:700; color:#b3741a; }}
</style></head><body>
<h1>新規10種ミニゲーム ボイス制作リスト</h1>
<p class="sub">ARCANA DUEL BOX / 対象: ルミ・クロノ・ノクス・ギア・シオン(5キャラ)/ 声の生成: ElevenLabs</p>

<h2>① このリストの考え方</h2>
<div class="box"><ul>
<li><b>今ある声(417本)で足りる場面は、そのまま使います。</b>手番・ピンチ・スキル発動・勝敗・連鎖・準備と開始などは、新規ゲームでも既存の声が鳴ります(次の表)。</li>
<li>新しく作るのは、<b>「そのゲームの出来事を声で知らせるもの」と「心理戦・じゃんけんの掛け声」だけ</b>です。</li>
<li>合計 <span class="big">{total}本</span>(ルミ {lumi_n}本 + クロノ/ノクス/ギア/シオン 各{len(D["chars"][0]["lines"])}本)。</li>
<li>スキル専用ボイスは作りません(10ゲーム×4キャラ=40種を作らず、既存の「スキル・アイテム」を共通で使います)。</li>
</ul></div>

<h2>流用する既存の声(新規に作らないもの)</h2>
{reuse_html}

<h2>置き場所とファイル名のルール</h2>
<div class="box"><ul>
<li>フォルダ: <code>Voice_AI_Game/キャラ名/フォルダ名/セリフ.mp3</code> (このリストの「フォルダ」列のとおり。ゲーム名のフォルダは、ゲームの正式名称と同じ表記にします)。</li>
<li><b>ファイル名 = セリフそのもの</b>(拡張子 .mp3)。句読点・！は<b>全角</b>。半角の「?」「/」「:」「"」などは、ファイル名に使えないので入れません。</li>
<li>置くと、ゲームが自動で読み込みます(起動中なら数秒〜20秒)。<b>セリフの文言を直したときは、ファイル名も同じに直してください</b>(ゲームはセリフの言葉で出番を決めています)。</li>
<li>1セリフは 1〜3 秒を目安にします。長いと試合のテンポを邪魔します。</li>
<li>鳴らす頻度は、ゲーム側で間引きます(設定の「しゃべる量」に従います)。</li>
</ul></div>

{lumi_html}
{chars_html}
<h2>仕様書で決まっていない点(仮に決めたもの)</h2>
<div class="box"><ul>
<li>ブラフ・ジョーカー: ジョーカーを押し付けられたときも、ダウトが当たったときも、ジョーカーを持っていた側(または受け取った側)が「1敗」になるものとして、セリフを用意しました。実際のルールは各ゲームの検証レポートで確認します。</li>
<li>タクティカル・ジャンケン: 9ラウンドで決着しない場合の扱いは、ゲーム側の仮ルールに従います(セリフは追加不要)。</li>
</ul></div>
</body></html>'''

tmp = os.path.join(HERE, '_voice_list.html')
open(tmp, 'w', encoding='utf-8').write(doc)
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    pg.goto('file:///' + tmp.replace('\\', '/'))
    pg.wait_for_timeout(400)
    pg.pdf(path=os.path.abspath(OUT), format='A4', print_background=True, prefer_css_page_size=True,
           display_header_footer=True, header_template='<span></span>',
           footer_template='<div style="font-size:8px;width:100%;text-align:center;color:#6a7595;font-family:sans-serif">ARCANA DUEL BOX 新規10種 ボイス制作リスト  <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
           margin={'top': '14mm', 'bottom': '16mm', 'left': '12mm', 'right': '12mm'})
    b.close()
os.remove(tmp)
print('wrote', os.path.abspath(OUT), '| lines:', total, '(lumi', lumi_n, '+ chars', char_n, ')')
