# GAME_API : how to add a game to ARCANA DUEL BOX

Audience: an agent / developer implementing ONE of the 10 new games (`dev_docs/SPEC_new10.txt`).
Rule number one: **you edit only your own three files** and nothing shared.

| game id | name | genre | control | flavour |
|---|---|---|---|---|
| `slide` | メルティング・スライド | puzzle | mouse | **B** real-time (race) |
| `mines` | シフト・マインズ | puzzle | mouse | A turn |
| `pairs` | アルカナ・ペアーズ | puzzle | mouse | A turn, hidden info |
| `connect` | エレメンタル・コネクト | puzzle | mouse | A turn |
| `prism` | プリズム・ブレイカー | action | mouse (+ keyboard mode) | **B** real-time |
| `worm` | ミュータント・ワーム | action | keyboard | **B** real-time |
| `gdrop` | グラビティ・ドロップ | action | keyboard | **B** real-time |
| `janken` | タクティカル・ジャンケン | board | mouse | A turn, hidden info (secret picks) |
| `checker` | スキル・チェッカー | board | mouse | A turn |
| `bluff` | ブラフ・ジョーカー | board | mouse | A turn, hidden info + aux messages |

(The table is a recommendation that matches the spec; `flavour` is what you register.)

## 0. Files, wiring, collisions

Each game owns exactly:

```
js/g_<id>.js     engine + CPU + the registerGame() call with all metadata (names, how-to, slides captions, skills, rules schema)
js/ui_<id>.js    the UI (turn: render(ctx) / real-time: mount(rc)); registers itself with registerGame({id, ui:{...}})
css/g_<id>.css   styles, everything scoped under .g-<id>
```

They already exist as stubs (`enabled:false, implemented:false`) and are already wired into `index.html`, `sw.js` (CORE list),
`tools/build_web.js` (reads index.html) and `tools/make_single.js` (reads index.html). **Do not edit** `js/app.js`, `js/core.js`,
`js/ui_kit.js`, `js/rt.js`, `js/slideshow.js`, `js/games_builtin.js`, `index.html`, `sw.js`, `css/style.css|ui2.css|kit.css`,
`js/replay.js`, `js/voice.js`, `tools/*`, another game's files. If you need a generic hook, ask for it (do not patch around it).
No version bumps (`ADB.VERSION`, `sw.js VERSION`), no `git push`, no deploy.

Load order (index.html): `core → audio → built-in engines → ui_common → built-in UIs → ui_kit → rt → replay → anim → first → voice → cutin → demo → slideshow → assets/slides/manifest.js → games_builtin → g_*.js → ui_*.js → net → relay → images → app`.
Everything is an IIFE on `window.ADB`; no modules, no build step, plain ES2020 for browsers (Chrome / Safari iOS 15+ / Electron).

### Developing and testing before the game is enabled
* Open `index.html?dev=1` (or `localStorage.setItem('adb.dev','true')`): games with `enabled:false` appear in the selection screen with a DEV badge.
  A game with `implemented:false` is shown as "準備中" and cannot be started. When your game works set `implemented:true` and (when it should ship) `enabled:true`.
* Dev server: `node tools/lan_server.js --port 8140` serves this folder (only top-level dirs `css js assets icons voice`).
* Playwright tests of the existing games: pass `localStorage adb.firstMode='random'` to skip the first-move janken modal.
* Complete working examples of both flavours: `dev_docs/examples/example_games.js` (a hidden-information turn game with CPU ghost cursor + 2-step confirm + skill dock, and a keyboard lockstep game). Read them first; copy the structure.
  To run them: copy `index.html` to a scratch file, add `<base href="file:///…/ArcanaDuelBox/">` and `<script src="dev_docs/examples/example_games.js"></script>` before `js/app.js`.

## 1. Registration: `ADB.registerGame(def)`  (js/core.js)

Call it from both of your files; fields are merged (`mod`, `ui` objects are merged key by key; `skills` is merged into `ADB.CHARS`).

```js
ADB.registerGame({
  id:'mines', name:'シフト・マインズ', en:'SHIFT MINES', desc:'地雷が動く、陣取りマインスイーパー',   // card texts
  genre:'puzzle'|'action'|'board',      // selection tabs (パズル・思考 / アクション / ボード・心理戦)
  control:'mouse'|'keyboard',           // icon on the card (🖱 / ⌨) ; the spec forbids mixing devices
  flavour:'turn'|'rt',                  // A or B below
  runner:'lockstep'|'custom',           // rt only. 'lockstep' (default) = shared runner js/rt.js ; 'custom' = your own ui.mount(cx) (Fallen)
  enabled:false, implemented:false,     // see section 0
  isNew:true, classic:false,            // NEW badge ; classic = shows in the 既存 tab
  glyph:'💣', color:'#ff6b6b', preview:()=>element,   // card picture (preview is optional) ; color = slideshow / card accent
  hidden:false,                         // true = per-seat hidden information (needs mod.view)  -> section 2.3
  thinkMs:true,                         // turn games: CPU waits ADB.cpuThink(level) = 1.2-2.5 s (+ ui.think ghost cursor)
  duration:90000,                       // rt: match length in ms (HUD clock). Also put it in mod.duration
  mod:{...engine...}, ui:{...ui...},    // sections 2 / 3
  rules:[{k:'size',label:'盤面',type:'seg',options:[[4,'4×4'],[5,'5×5']],def:4},{k:'skills',label:'固有スキル',type:'tog',def:true}],
  normalizeRules:r=>{...},              // optional: fix inconsistent rules after each change (e.g. L<=n)
  noTimeCap:rules=>boolean,             // optional (turn games): true = no overall 5-minute cap for these rules (only the players' own clocks). Use it for the biggest two sizes of a game with a changeable board (eclipse 11/12, astral 5/6, rune 9/10 pockets)
  levelHint:'ミスの確率と…',            // text under the CPU-level picker
  howto:['1行目…','・…'],               // array of strings: the 遊び方 screen. FINAL text, Japanese
  slides:[{glyph:'💣',head:'見出し',cap:'1〜2文の説明'}, ...3-4],   // slideshow captions (section 7)
  skills:{chrono:['名前','説明'],nox:[..],gear:[..],sion:[..]},   // ADB.CHARS[c].skills[id] (section 5)
  tips:{chrono:'キャラ紹介画面の解説文', ...},                      // optional, character-intro screen
  bgm:'rune',                           // optional: reuse an existing BGM scene (rune|eclipse|fallen|astral); default = silent
  // optional hooks (all on the definition):
  describe:(prevState,action,result,seat)=>'棋譜の1行',            // replay list text (turn games)
  describeRt:(events,names)=>'…'|'',                              // replay entries for rt games: return '' for "not worth a replay entry"
  explain:(room,res,hist)=>({head:'勝因…',lines:[..]})|null,      // "勝因" card on the result screen
  scores:s=>[a,b],                                                 // numbers shown as "得点 a - b" when a turn game ends
  sfx:(event,{seat,me,mode})=>{ ADB.snd.play('place'); },          // sound per engine event (see 8)
  panic:(state,seat)=>boolean,                                     // true while `seat` is losing -> panic portrait (also ADB.ui.kit.panic(seat,on))
  cover:s=>boolean,                                                // hot-seat only (see 2.3)
});
```
Helpers: `ADB.cpuTier(level)`, `ADB.cpuParam(level,{easy,normal,hard})`, `ADB.cpuThink(level)`, `ADB.skillOf(char,id)`, `ADB.defaultRules(id)`, `ADB.devMode()`.
Registry arrays: `ADB.GAMES[id]`, `ADB.mods[id]`, `ADB.ui[id]`, `ADB.GAME_IDS` (selectable, in order), `ADB.ALL_GAME_IDS`, `ADB.GAME_ORDER`.

**Rules / defaults / setup screen.** Default rules = `rules[].def` overridden by `mod.defaults()`. The setup screen is built from the `rules` schema
(`type:'seg'` with `options:[[value,label],…]`, or `type:'tog'`), unless `ui.setup(rules, editable, patch)` exists (return an element; call `patch({k:v})`). Rules are plain JSON,
are sent to the guest inside the room, and are passed to `mod.init(rules, …)`. Always use `ADB.seg / ADB.tog` (ui_common.js) for custom widgets and honour `editable` (guests are read-only).

**Stats / result format** are automatic: `room.stats[id]` is created for every registered game; the result screen shows winner, `scores`, `detail`, reason, time, BO series, the stats table.

## 2. Flavour A: turn-based / shared-state (host-authoritative)

The host owns the truth. A guest's UI calls `ctx.submit(action)` -> sent to the host -> `mod.apply` -> host broadcasts the new state (`{t:'state', s: view(s,1), ev, ...}`).
The CPU (`npc` mode) and hot-seat (`local` mode) run through exactly the same `apply`. Turn clocks (45 s bank + 5 s per confirmed move, 5-minute cap) are handled by app.js.

### 2.1 Engine `mod` (js/g_<id>.js)
```js
M.defaults() -> rules                        // may be {} when `rules` schema has defaults
M.init(rules, seed, first, chars) -> s       // PURE. chars=['chrono','gear']; seed = int; first = seat that moves first
M.apply(s, a) -> {s:newS, ev:[...], confirmed:true} | {err:'reason'}     // PURE (clone with ADB.clone), never mutate the input
M.ai(s, level, ctx) -> a | null              // ctx={seat, mem, level, tier, rnd}; see 2.4
M.forfeit(s, seat) -> s'                     // seat gave up / ran out of time (over:true, winner:1-seat)
M.byTime(s) -> 0|1|-1                        // winner when the 5-minute limit hits
// optional: M.view(s,seat), M.cover(s), M.scores(s)
```
State must be JSON-serialisable (it is cloned with JSON and sent over the data channel) and contain:
`g:<id>`, `turn` (seat 0/1 who must act now), `over`, `winner` (0|1|-1|null), `rev` (increment on EVERY apply: the shell uses it to reset UI selections),
`chars`, `rules`, `rs` (RNG state: use `ADB.rnd(s)` / `ADB.rint(s,n)` from core.js so replays are deterministic).
Actions are small JSON objects with a `t` field. Skills are actions: `{t:'skill', k:'chrono', ...target}`; emit `{e:'skill', seat, k}` in `ev` when a skill is used:
app.js then plays the cut-in (`ADB.cutin`, name from `ADB.CHARS[c].skills[id][0]`), the skill portrait pose, and the voice line (`ADB.voice.event('skill')`) automatically.
`confirmed:true` means "a real move was made" (adds the 5 s clock bonus); return `confirmed:false` for pure UI-less bookkeeping steps.
Events `ev` are free-form `{e:'name',...}`; they go to `def.sfx` and to your UI through `ctx.fx` only if you keep your own state; simplest is to put what the UI needs to animate in the state.
If a seat has no legal move, handle the pass inside `apply` (advance `turn` yourself; astral.js does this).

Simultaneous choices (janken, bluff declarations): model as two consecutive actions (seat A commits, then seat B) with the first one hidden by `view`; resolve when both are in.

### 2.2 UI `ui` (js/ui_<id>.js)
```js
ui.setup?(rules, editable, patch) -> element      // optional (else built from the rules schema)
ui.summary(rules) -> string
ui.hud(s, seat) -> {mana:null|0..5, lines:[text,...]}     // the plate under each portrait (also used by rt games)
ui.render(ctx) -> {el, ctl}                       // el = the board, ctl = controls under it (skill dock, buttons)
ui.think?(info, action, done)                     // CPU ghost cursor (2.4)
ui.onAux?(payload)                                // ephemeral messages from the opponent's UI (hover aura etc.)
ui.guide?()                                       // optional "ⓘ" extra explanation button in the how-to screen
```
`ctx` (rebuilt on every render; render is cheap and pure from `ctx.s`):
`{ s, vs, act, submit(action), refresh(), aux(payload), players, mode, level, tier, replay, fx }`
* `s` = the state **as `vs` / the acting hot-seat player may see it** (already passed through `mod.view` for `hidden` games).
* `vs` = my seat (0 for npc/local; host 0 / guest 1 online). `act` = the seat that may act on this device right now, or `-1` (not my turn / CPU thinking / game over): when `act<0` disable all inputs.
* `submit(a)` sends an action (guest -> host automatically). `refresh()` re-renders (use after changing UI-only selection state).
* `aux(p)` sends an ephemeral payload to the opponent's `ui.onAux(p)` (online only; no-op otherwise).
* `replay:true` means you are drawn inside the result-screen replay / how-to demo: no listeners needed, show everything you may reveal after the game.
Keep UI-only selection state at module level and reset it when `s.rev` or `s.turn` changes (see ui_astral.js).
Mouse/touch only, 44 px minimum targets, no hover-only functions, no right-click-only functions (provide a button too). The board must fit 390 px width (use `%`, `fr`, `min()`, `aspect-ratio`). Style under `.g-<id>`.

**Two-step confirm (spec 1.1)** is mandatory for board-position clicks: `ADB.ui.kit.twoStep({onConfirm, onPreview, onCancel, same})`; call `ts.click(target)` from your cell handler, draw the translucent preview for `ts.isPreview(target)` (`kit.previewMark(el,true)`, mark cells with `kit.targetMark(el)`), call `ts.attach()` in render (idempotent) so right-click / long-press / click on blank cancels. The player can switch it off in settings (then click confirms at once).

**Skill dock (spec 1.1)**: `kit.skillDock({char, game, state:'ready'|'used'|'cooling'|'disabled', cd, key, onClick}) -> {el, set(patch)}`; put `el` into `ctl` (directly under the player's own board, centred). Its label/description come from `ADB.CHARS[c].skills[id]`.
In turn games the skill is usually "press dock -> (pick targets with the 2-step helper) -> submit({t:'skill',...})".

### 2.3 Hidden information (pairs, janken, bluff) and per-seat views
* Set `hidden:true` and provide `M.view(s, seat)`: return a **copy** of `s` with everything `seat` must not know removed or replaced by a placeholder (e.g. face-down card values -> `null`, the opponent's committed pick -> `true`). Do not mutate `s`.
* The host sends `view(s,1)` to the guest instead of `s`; the host's own screen is drawn from `view(s,0)`; in hot-seat `local` mode from `view(s, s.turn)`.
  **The guest never receives the real state and, for `hidden` games, not even the seed** (`start` carries `seed:0`; the guest's `init` result is replaced by the first state message). Do not rely on `init` being identical on the guest.
* `M.apply` always receives the FULL state on the host. Actions from the guest are untrusted: validate in `apply` (`{err}` rejects).
* The CPU gets `view(s, cpuSeat)` only: it must play from what a human could see; remember things in `ctx.mem` (persistent for the match; e.g. flipped cards, the player's bluff / doubt statistics).
* Hot-seat (`local`, one device, two humans): `M.cover(s)` returns true while the board shows secrets for the player to move; app.js then shows a "pass the device" cover before each such turn (it re-appears whenever `s.turn` / `s.rev` changes).
* Anything that must be visible to the other player in real time but is not game state (cursor hover on cards: spec 5.3 "迷いゲージ") goes through `ctx.aux(payload)` -> opponent `ui.onAux(payload)`.
  Helper: `kit.hesitation({count})` (`hover(i)`, `payload()`, `receive(p)`, `paint(els)`, `simulate(i,sec)` for the CPU).

### 2.4 CPU API and the 3 tiers (spec 2.1)
`ADB.cpuTier(level)` -> `'easy'` (Lv1-3) | `'normal'` (Lv4-7) | `'hard'` (Lv8-10). `ctx.tier` / `ctx.level` are given to `ai`. The existing "CPUの強さ Lv.1-10" picker is the only difficulty setting.
Numeric parameters per tier, optionally interpolated across the levels of the tier:
```js
ADB.cpuParam(level, {easy:0.5, normal:[0.3,0.1], hard:0})     // [a,b] = value at the first / last level of that tier
```
Spec mapping (examples): EASY = 1-ply + 50 % chance to pick the 2nd/3rd best move + delayed skill use + low bluff frequency; NORMAL = 2-3 ply, avoids blunders, uses skills to escape / block reach, 1.0-2.5 s think time;
HARD = 4-5 ply (minimax + alpha-beta / MCTS), combos first, adapts to the player's statistics. Search must stay under ~150 ms per move on a phone (use `ADB.deepen(cand,maxD,limMs,scoreFn)` from core.js for iterative deepening; `ADB.AI_SCALE` scales all limits, tests set it small). `ai` may use `Math.random()` (CPU only runs on one machine).
**Human-like thinking (spec 2.2)**: set `thinkMs:true`. app.js waits `ADB.cpuThink(level)` (EASY 1.8-2.5 s, NORMAL 1.2-2.4 s, HARD 1.2-2.0 s) before calling `ai`. If you provide `ui.think(info, action, done)` the wait is short (200 ms) and you play the animation:
```js
think(info, a, done){ // info={s,seat,level,tier,root}
  const cells=[...document.querySelectorAll('.g-mines [data-cell]')];
  ADB.ui.kit.cpuThink({cells, target:cells[a.pos], level:info.level, onDone:done});   // ghost cursor wanders over 1-2 candidates (EASY 2), then clicks `target`, then done() submits `a`
}
```
Pause (Q / Esc / button) and teardown cancel the animation automatically (`kit.cancelThink()`); after resume `ai` is simply asked again. Panic: `def.panic(state,seat)` (polled) or `ADB.ui.kit.panic(seat,on)`.

## 3. Flavour B: real-time lockstep (slide, prism, worm, gdrop)

Do NOT write networking. Register `flavour:'rt'` (runner `'lockstep'`) and provide a deterministic engine + a view; `js/rt.js` runs both peers in lockstep.
(Fallen keeps its own host-snapshot runner, registered with `runner:'custom'`; new games should use lockstep.)

How it works: both peers `init` the same state from the same seed; every tick `T` needs one input per seat. A peer samples its own seat's input for tick `T+delay` (delay = 3 ticks online, 0 offline), sends it, and steps tick `T` only when both inputs are present (it shows "相手の入力を待っています" if the peer is late).
Every 60 ticks both exchange a hash of the state; if they differ the **host sends a snapshot** and the guest replays from it (a toast appears). The host alone reports the end of the match (`cx.onEnd`).

### 3.1 Engine `mod`
```js
M.tickHz = 30;            // fixed rate (default 30). Run slower game logic from state.tick (e.g. worm moves every 7-8 ticks)
M.inputDelay = 3;         // optional, ticks (online only)
M.duration = 90000;       // ms, HUD clock (also def.duration)
M.defaults() ; M.init(rules, seed, first, chars) -> state     // JSON-serialisable; has g:<id>, rs, tick
M.step(state, inputs) -> events[]     // MUTATE state IN PLACE, advance exactly ONE tick. inputs=[in0,in1]: whatever ui.sample(seat) returned (null = no input)
M.result(state) -> null | {winner:0|1|-1, scores:[a,b], detail:['..','..'], reason:'normal'|'time'}   // called after each tick; end on state.tick >= duration*hz/1000 yourself
M.ai(state, seat, level, ctx) -> input | null   // called every tick for the CPU seat; ctx={mem, tick, tier, level, seat}; cadence-limit yourself (e.g. think every N ticks and return ctx.mem.last)
M.hash?(state) -> uint32               // optional; default = FNV-1a of JSON.stringify(state)
```
**Determinism rules (a desync is a bug):** only `state` and `inputs` may influence `step`. No `Math.random`, `Date`, `performance.now`, DOM, floats from different code paths, `Object` key insertion order changes between peers.
Use `ADB.rnd(state)` / `ADB.rint(state,n)` (state.rs). Avoid `Math.sin/cos/pow/sqrt` on the hot path where the result decides game logic (engines may differ in the last bit): prefer integers / fixed-point (e.g. coordinates ×1000) or a lookup table. Do not store functions, `Map/Set`, `NaN`, `undefined` in the state.
Inputs must be small JSON (sent every tick online): e.g. `{d:-1}` / `{skill:true}` / `{x:512}` (paddle target 0..1000) / `{c:17}` (clicked tile); return `null` when idle.
Events: `{e:'skill',seat}` triggers the cut-in/voice on both peers; other events go to `def.sfx` and `ui.draw`.
The local peer's own input is applied with `delay` ticks of latency: keep controls tolerant (key held = direction, not "frame-perfect press"). The matches are 90-180 s.

### 3.2 UI `ui.mount(rc) -> view`
```js
rc = { host, state, seatMe, mode:'npc'|'local'|'online', online, localSeats:[..], cpuSeats:[..], rules, chars, names, level, tier, hz, delay, reduced, kit, isPaused(), def }
view = {
  el,                                   // optional: your root element (runner appends it into the host); or append into rc.host yourself
  draw(state, events, info),            // every animation frame. info={tick, alpha 0..1, dt, changed, over, paused, t}; redraw DOM only when info.changed
  sample(seat) -> input|null,           // polled ONCE PER TICK for each seat this device controls. Read keys / queued clicks, return the small input object
  reset?(state),                        // called after a re-sync snapshot
  pause?(on), cancel?() -> bool,        // pause hook; cancel = Esc closes a sub-mode (return true if something was cancelled)
  destroy()                             // remove listeners / timers
}
```
Seats: `online` -> you control only `seatMe` (board of the local player on the LEFT, opponent on the right; mirror yourself if you draw by seat); `npc` -> seat 0 human, seat 1 CPU; `local` -> both human, `sample(0)` and `sample(1)` (keyboard games: use `K.keys({local:true})`, P1 = WASD side, P2 = arrow side).
The page around you is app.js: portraits + plates (`ui.hud`), title bar with the match clock, the pause button. Your view is just the arena + the skill dock + (phones) the touch pad.

**Keyboard games (worm, gdrop; prism keyboard mode):**
```js
K.defineKeys('worm', {left:K.STD.left, right:K.STD.right, up:K.STD.up, down:K.STD.down, skill:['Space']}, {skill:'スキル発動'});   // once, at load: registers defaults for the key-config screen
const keys = K.keys({game:'worm', local: rc.mode==='local'});     // in mount; keys.held('left') / keys.pressed('skill') / keys.dir() ; keys.destroy() in destroy()
el.append(K.touchPad(keys, [{a:'left'},{a:'up'},{a:'down'},{a:'right'},{a:'skill',label:'✨'}]));   // phones only (hidden on mouse devices)
```
Reserved keys: Esc and Q (pause) never reach you. Arrow keys / Space are `preventDefault`-ed while bound. The player edits keys in 設定 -> キーコンフィグ. "Mouse follow" toggle: `K.mouseFollow.get()` + `K.pointer(el).x01` (0..1).
**Mouse games (slide, prism):** convert clicks / pointer position to inputs: `const q=K.inputQueue(); el.onpointerdown=e=>q.push({c:idx})`, `sample(seat){return q.pop()}`; for the prism paddle sample the pointer x each tick: `{x:Math.round(p.x01*1000)}` (use the paddle target, not deltas). Spec: 1 device only (no keyboard needed) for mouse games.
**Skill dock** in rt games: `kit.skillDock({char:rc.chars[seat], game:id, state, cd, key:'Space', onClick})` placed directly under YOUR board, centred; `state:'cooling'`+`cd` for timed effects; skills are inputs (`{skill:true}`), applied in `step`, shown in `draw` from state.
Canvas or DOM both fine; target 30 fps on a phone, avoid per-frame allocations and layout thrash. `info.alpha` lets you interpolate between ticks.

## 4. Characters, skills, cut-in, voice
* One skill per game per character: `skills:{chrono:[name,desc], nox:[…], gear:[…], sion:[…]}` in your `registerGame`. The stubs contain draft names from the spec: finalise them. Used by: skill dock, cut-in banner, how-to, setup screen, character introduction (`ADB.skillOf(char,id)` never throws).
* Mana: `hud().mana` 0..5 draws the pips (optional). Skill use must be at most once per game unless the spec says otherwise; show `used` state in the dock.
* Cut-in / skill pose / `ADB.voice.event('skill')` are triggered by `{e:'skill',seat}`. Other voice hooks you may call yourself: `ADB.voice.event('turn'|'low'|'chain'|'short', {...})`. Voice files are not part of this work (never touch `voice/`).

## 5. Pause, retire, skip
* Q / Esc / the ⏸ button open the pause menu (continue / options / restart / retire). Offline it stops the game: turn clocks stop, CPU thinking is cancelled (and re-run on resume), the rt runner stops ticking (`view.pause(on)`). Online it never pauses the match.
* Retire is handled by the shell: it ends the match with `reason:'retire'`. Nothing to implement.
* "スキップ" for animations: turn games should make any long animation skippable by a click/tap anywhere on the board (set a flag and finish immediately) and must never block `ctx.act` longer than ~2 s. Do not lock input with timers you cannot cancel.
* Never use `alert/confirm/prompt`; use `ADB.modal(el)` and `ADB.toast(text)`.

## 6. Replay, result, "勝因"
Turn games: `describe(prev,a,r,seat)` returns the one-line move description shown in the replay list; the shell records `{seat,desc,s,ev}` per move and re-renders each state with your `ui.render({replay:true,…})`.
Real-time games: return a short string from `describeRt(events,names)` only for key moments (a replay entry clones the whole state, so keep them rare, < 60 per match); the replay stage uses `ui.replayStage(state, room) -> element` (static picture) if you provide it. `explain(room,res,hist)` can return `{head, lines}` for the "勝因" card (optional).

## 7. Slideshow + assets
The selection screen shows `ADB.slideshow(id)` under the card list (auto 3.5 s, pauses on hover/touch, dots, prev/next; with `prefers-reduced-motion` it does not auto-advance).
Sources: (1) screenshots listed in `assets/slides/manifest.js` (`ADB_SLIDES.<id> = [{src:'assets/slides/<id>_1.webp', cap:'…'}]`; the PWA precache, `build_web` check and the single-file build pick them up automatically; image files go in `assets/slides/`), else (2) your `slides:[{glyph,head,cap}]` captions (3-4 steps, Japanese, 1-2 sentences each), else (3) generated from `howto`.
The manifest is a shared file: game agents do NOT edit it (captions are enough); the owner adds screenshots later.

## 8. Sound
`ADB.snd.play(name, arg?, delaySec?)` with: `click pick place drop goal capture heavy boom extra mana skill flip special slide swap phantom vanish trapset trap fieldlock pass fmove rot hard lock connect clear attack garbage alarm warn tick decide win lose err cutin online`. Win/lose jingles and the BGM are automatic. Use `def.sfx(e)` (called once per engine event on every peer) instead of playing sounds inside `render`.

## 9. Online, local, CPU matrix (what the shell does for you)
| mode | turn game | rt game |
|---|---|---|
| CPU (`npc`) | `ai` after think wait / ghost cursor | `ai` every tick, no network |
| local (hot-seat) | both seats on one screen, `cover` for secrets | both humans, K.LOCAL keys |
| online | host authoritative, `view` per seat, aux channel | lockstep, hash check, host snapshot re-sync |
The first-move janken modal is used for turn games; rt games pick a random `first`. BO1/3/5, stats, rematch, lobby return, disconnect (30 s grace) are shell features.

## 10. QA checklist (do all of it before setting `enabled:true`)
1. `node --check js/g_<id>.js js/ui_<id>.js`; no console errors on load (`?dev=1`), at 1280 px and 390 px width (no horizontal scroll, targets >= 44 px).
2. CPU match to the end at Lv1, Lv5, Lv10: no exception, CPU never makes an illegal action (the shell treats `{err}` from the CPU as a forfeit), think time in range, Lv1 clearly weaker than Lv10 (run 20 CPU-vs-CPU games in node against the engine).
3. Local match to the end; pause (Esc) mid-game freezes everything and resumes cleanly; retire works.
4. Online (two pages, `p2plib.py` style) to the end for BO3: states equal on both sides (rt: tick + hash equal; run 3 minutes with random inputs and check `window.__adb.fc.getTick()` / `getState()` on both), result screen on both, "再戦" works. Hidden games: print `window.__adb.match.s` on the guest and prove the secrets are absent.
5. Every skill of every character works, including at the edges (no target, used twice, last turn); cut-in plays; skill dock states correct; a skill cannot be used when it should not.
6. Determinism (rt): run `init + N × step` twice in node with the same inputs, compare `JSON.stringify(state)`; no `Math.random` in `step`.
7. Two-step confirm: first click previews, same click confirms, right-click / blank / long-press cancels (mouse games); keys remappable (keyboard games); touch pad works on a phone viewport.
8. Prefers-reduced-motion respected for your own animations; colour is not the only carrier of meaning (use icons/text).
9. Disabled-by-default: leave `implemented:true, enabled:false` until the owner flips it. Never edit shared files; report needed generic hooks instead.

## 11. Shell internals worth knowing (read-only)
`js/app.js`: `startGame` (flavour switch), `submitAuth` (turn engine call, history, events, clocks), `scheduleNpc` (think + ghost cursor), `mountFC` (rt: `ADB.rt.mount(def,cx)` or `ui.mount(cx)` for `runner:'custom'`), `SCREENS.lobby|setup|play|result|howto|intro`, `onNet` (`act`, `state`, `start`, `aux`, `rt`, …).
`window.__adb` is the debug handle: `__adb.match` (turn state), `__adb.fc` (rt instance: `getState()`, `getTick()`), `__adb.room`, `__adb.screen`.
