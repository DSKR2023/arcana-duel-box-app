// Builds ArcanaDuelBox_single.html (everything inlined, images embedded) from index.html.  usage: node tools/make_single.js
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=[...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m=>fs.readFileSync(path.join(root,m[1]),'utf8')).join('\n');
const srcs=[...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m=>m[1]);
const imgs={};
for(const f of fs.readdirSync(path.join(root,'assets')).sort()){
  if(!f.endsWith('.webp'))continue;
  imgs[f.slice(0,-5)]='data:image/webp;base64,'+fs.readFileSync(path.join(root,'assets',f)).toString('base64');
}
// assets/slides/manifest.js: the slideshow screenshots are embedded as data: URIs (the single file has no folders next to it)
function slidesManifest(src){
  try{const sb={};sb.window=sb;require('vm').runInNewContext(src,sb);const sl=sb.ADB_SLIDES||{};const mime={webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',svg:'image/svg+xml'};
    for(const id of Object.keys(sl))sl[id]=(sl[id]||[]).map(x=>{const f=path.join(root,x.src);if(/^(https?:|data:)/.test(x.src)||!fs.existsSync(f))return x;const ext=path.extname(f).slice(1).toLowerCase();
      return{...x,src:'data:'+(mime[ext]||'application/octet-stream')+';base64,'+fs.readFileSync(f).toString('base64')};});
    return'window.ADB_SLIDES='+JSON.stringify(sl)+';';}catch(e){return'window.ADB_SLIDES={};';}}
const body=srcs.map(s=>s.endsWith('images.js')?'window.ADB.IMG='+JSON.stringify(imgs)+';':s.endsWith('slides/manifest.js')?slidesManifest(fs.readFileSync(path.join(root,s),'utf8')):fs.readFileSync(path.join(root,s),'utf8'));
const last=body.pop();                       // app.js runs after everything else
const out='<!DOCTYPE html>\n<html lang="ja"><head><meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>ARCANA DUEL BOX</title>\n<style>'+css+'</style></head>\n<body><div id="app"></div>\n<script>'+body.join('\n')+'\n</script>\n<script>'+last+'</script></body></html>';
fs.writeFileSync(path.join(root,'ArcanaDuelBox_single.html'),out);
console.log('wrote ArcanaDuelBox_single.html ('+Math.round(out.length/1024)+' KB)');
