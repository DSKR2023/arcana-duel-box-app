// Builds the whole site (home page + playable game) into dist/site/ :
//   /            the home page (site/index.html)   with links to the browser version, the phone version and the PC download
//   /play/       the game itself (the Web version, voices included)  <- also what the phone version (installed web app) is
// usage: node tools/build_site.js [--no-voice]      then deploy with: node tools/deploy_site.js
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const root=path.join(__dirname,'..');
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'site_config.json'),'utf8'));
const out=path.join(root,'dist','site');
const run=(args)=>{const r=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});if(r.status!==0){console.error('BUILD ERROR in: node '+args.join(' '));process.exit(1);}};
// keep dist/site/.vercel (the link to the Vercel project); clear everything else
fs.mkdirSync(out,{recursive:true});
for(const f of fs.readdirSync(out))if(f!=='.vercel')fs.rmSync(path.join(out,f),{recursive:true,force:true});
run([path.join('tools','build_web.js'),'--out',path.join('dist','site','play'),...(process.argv.includes('--no-voice')?['--no-voice']:[])]);
// the game cards come from the game registry itself, so the home page only lists games that can really be played
function registry(){
  const vm=require('vm'),noop=()=>{},el=()=>({style:{},classList:{add:noop,remove:noop,toggle:noop},append:noop,appendChild:noop,setAttribute:noop,addEventListener:noop});
  const sb={console,setTimeout,clearTimeout,setInterval:noop,clearInterval:noop,localStorage:{getItem:()=>null,setItem:noop},navigator:{},location:{search:'',protocol:'https:'},URLSearchParams,
    document:{createElement:el,addEventListener:noop,querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null,body:el(),head:el()},matchMedia:()=>({matches:false}),addEventListener:noop};
  sb.window=sb;sb.self=sb;sb.globalThis=sb;vm.createContext(sb);
  const files=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]).filter(f=>/^js\/(core|games_builtin|rune|eclipse|astral|fallen|g_[a-z]+)\.js$/.test(f));
  for(const f of files)vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),sb,{filename:f});
  return sb.ADB;
}
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const A=registry(),first=['rune','eclipse','fallen','astral'];
const cards=A.GAME_IDS.map(id=>{const g=A.GAMES[id],pic=path.join(out,'play','assets','slides',id+'.webp');
  return '      <div class="card game">'+(fs.existsSync(pic)?`<img src="play/assets/slides/${id}.webp" alt="${esc(g.name)}の対戦の様子" loading="lazy">`:'')+
    `<div class="txt"><div class="en">${esc(g.en||'')}</div><h3>${esc(g.name)}${first.includes(id)?'':'<span class="new">NEW</span>'}</h3><p>${esc(g.desc||'')}</p></div></div>`;}).join(String.fromCharCode(10));
let html=fs.readFileSync(path.join(root,'site','index.html'),'utf8');
html=html.replace('__GAMES__',()=>cards).replace(/__COUNT__/g,String(A.GAME_IDS.length));
const rel=cfg.releaseRepo||cfg.repo;
html=html.replace(/__REPO_URL__/g,'https://github.com/'+rel).replace(/__RELEASES__/g,'https://github.com/'+rel+'/releases').replace(/__REPO__/g,rel);
fs.writeFileSync(path.join(out,'index.html'),html);
// the play/ copy of README / _headers / .nojekyll are not needed on Vercel (headers are in vercel.json)
for(const f of ['_headers','README.txt','.nojekyll'])fs.rmSync(path.join(out,'play',f),{force:true});
const vj={
  cleanUrls:true,trailingSlash:true,
  headers:[
    {source:'/play/(sw.js|index.html|version.json|manifest.webmanifest)',headers:[{key:'Cache-Control',value:'no-cache'}]},
    {source:'/play/voice/(.*)',headers:[{key:'Cache-Control',value:'public, max-age=86400'}]},
    {source:'/play/assets/(.*)',headers:[{key:'Cache-Control',value:'public, max-age=604800'}]},
    {source:'/(.*)',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'}]}
  ]
};
fs.writeFileSync(path.join(out,'vercel.json'),JSON.stringify(vj,null,2));
let n=0,b=0;(function w(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.name==='.vercel')continue;if(e.isDirectory())w(p);else{n++;b+=fs.statSync(p).size;}}})(out);
console.log(`built site -> ${out}  [${n} files, ${(b/1048576).toFixed(1)} MB]`);
