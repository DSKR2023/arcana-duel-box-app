// ARCANA DUEL BOX service worker: lets the game be installed and played offline.
// Strategy: pictures/icons come from the cache first; code/pages try the network first (so updates arrive) and fall back to the cache.
// VERSION is written by tools/version.js (it equals ADB.VERSION in js/core.js): do not edit by hand. Old caches are deleted on activate.
const VERSION='0.0.016',CACHE='adb-'+VERSION;
const CORE=[
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'css/ui2.css',
  'css/kit.css',
  'css/meta.css',
  'css/g_slide.css',
  'css/g_mines.css',
  'css/g_pairs.css',
  'css/g_connect.css',
  'css/g_prism.css',
  'css/g_worm.css',
  'css/g_gdrop.css',
  'css/g_janken.css',
  'css/g_checker.css',
  'css/g_bluff.css',
  'js/core.js',
  'js/i18n_en.js',
  'js/i18n.js',
  'js/audio.js',
  'js/rune.js',
  'js/eclipse.js',
  'js/astral.js',
  'js/fallen.js',
  'js/ui_common.js',
  'js/ui_rune.js',
  'js/ui_eclipse.js',
  'js/ui_astral.js',
  'js/ui_fallen.js',
  'js/ui_kit.js',
  'js/rt.js',
  'js/replay.js',
  'js/anim.js',
  'js/first.js',
  'js/voice.js',
  'js/cutin.js',
  'js/demo.js',
  'js/slideshow.js',
  'assets/slides/manifest.js',
  'js/games_builtin.js',
  'js/g_slide.js',
  'js/g_mines.js',
  'js/g_pairs.js',
  'js/g_connect.js',
  'js/g_prism.js',
  'js/g_worm.js',
  'js/g_gdrop.js',
  'js/g_janken.js',
  'js/g_checker.js',
  'js/g_bluff.js',
  'js/ui_slide.js',
  'js/ui_mines.js',
  'js/ui_pairs.js',
  'js/ui_connect.js',
  'js/ui_prism.js',
  'js/ui_worm.js',
  'js/ui_gdrop.js',
  'js/ui_janken.js',
  'js/ui_checker.js',
  'js/ui_bluff.js',
  'js/meta.js',
  'js/net.js',
  'js/mqttlink.js',
  'js/relay.js',
  'js/images.js',
  'js/app.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png'
];
const ASSETS=[
  'assets/chrono_lose.webp',
  'assets/chrono_normal.webp',
  'assets/chrono_panic.webp',
  'assets/chrono_skill.webp',
  'assets/chrono_win.webp',
  'assets/gear_lose.webp',
  'assets/gear_normal.webp',
  'assets/gear_panic.webp',
  'assets/gear_skill.webp',
  'assets/gear_win.webp',
  'assets/lumi_cheer.webp',
  'assets/lumi_explain.webp',
  'assets/lumi_joy.webp',
  'assets/lumi_normal.webp',
  'assets/lumi_worry.webp',
  'assets/nox_lose.webp',
  'assets/nox_normal.webp',
  'assets/nox_panic.webp',
  'assets/nox_skill.webp',
  'assets/nox_win.webp',
  'assets/sion_lose.webp',
  'assets/sion_normal.webp',
  'assets/sion_panic.webp',
  'assets/sion_skill.webp',
  'assets/sion_win.webp'
];
// Slideshow screenshots (assets/slides/): the list comes from assets/slides/manifest.js (window.ADB_SLIDES), so adding a picture never means editing this file.
// importScripts() also makes the browser re-check this worker whenever the manifest changes. A missing manifest / picture never breaks the install.
const SLIDES=[];
try{importScripts('assets/slides/manifest.js');const m=self.ADB_SLIDES||{};for(const k in m)for(const s of m[k]||[])if(s&&typeof s.src==='string'&&!/^([a-z]+:|\/)/i.test(s.src))SLIDES.push(s.src);}catch(err){}
// 'reload' below = always fetch fresh copies of the files, never the browser's HTTP cache
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(async c=>{
    await c.addAll([...CORE,...ASSETS].map(u=>new Request(u,{cache:'reload'})));
    await Promise.allSettled([...new Set(SLIDES)].map(u=>c.add(new Request(u,{cache:'reload'}))));
  }).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('adb-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
const timeout=(ms)=>new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms));
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==location.origin)return;
  if(r.headers.has('range')||/\/voice\//.test(u.pathname))return;   // voices (audio, range requests) go straight to the network / the browser's own cache
  const media=/\/(assets|icons)\//.test(u.pathname);
  e.respondWith((async()=>{
    const c=await caches.open(CACHE);
    const hit=await c.match(r,{ignoreSearch:true});
    if(media&&hit)return hit;
    try{
      const res=await Promise.race([fetch(r,{cache:'no-cache'}),...(hit?[timeout(4000)]:[])]);
      if(res&&res.ok)c.put(r,res.clone());
      return res;
    }catch(err){
      if(hit)return hit;
      if(r.mode==='navigate'){const idx=await c.match('index.html')||await c.match('./');if(idx)return idx;}
      throw err;
    }
  })());
});
