// ARCANA DUEL BOX service worker: lets the game be installed and played offline.
// Strategy: pictures/icons come from the cache first; code/pages try the network first (so updates arrive) and fall back to the cache.
// VERSION is written by tools/version.js (it equals ADB.VERSION in js/core.js): do not edit by hand. Old caches are deleted on activate.
const VERSION='0.0.008',CACHE='adb-'+VERSION;
const CORE=[
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'css/ui2.css',
  'js/core.js',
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
  'js/replay.js',
  'js/anim.js',
  'js/first.js',
  'js/voice.js',
  'js/cutin.js',
  'js/demo.js',
  'js/net.js',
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
// 'reload' below = always fetch fresh copies of the files, never the browser's HTTP cache
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll([...CORE,...ASSETS].map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));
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
