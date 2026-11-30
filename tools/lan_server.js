// Tiny static web server so phones / tablets on the same Wi-Fi can open the game from this PC.
//   usage: node tools/lan_server.js [--port 8080] [--dir <folder that holds index.html>] [--base /sub/path]
//   (--base serves the game under a sub path like GitHub Pages does: http://host:8080/arcana-duel-box/ )
// It only serves the files the game needs (index.html, sw.js, manifest, version.json, css/, js/, assets/, icons/),
// never the rest of the folder (original_images, node_modules, ...).  No dependencies.
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>=0&&process.argv[i+1]?process.argv[i+1]:d;};
const root=path.resolve(arg('dir',path.join(__dirname,'..')));
let port=parseInt(arg('port','8080'),10)||8080;
let base=arg('base','').replace(/\/+$/,'');if(base&&!base.startsWith('/'))base='/'+base;
const ALLOW_FILES=new Set(['/index.html','/sw.js','/manifest.webmanifest','/version.json']);
const ALLOW_DIRS=['/css/','/js/','/assets/','/icons/','/voice/'];
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.json':'application/json','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4','.aac':'audio/aac','.flac':'audio/flac'};
function handler(req,res){
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
  let p;try{p=decodeURIComponent(new URL(req.url,'http://x').pathname);}catch(e){res.writeHead(400);res.end();return;}
  if(base){if(p===base){res.writeHead(301,{Location:base+'/'});res.end();return;}
    if(!p.startsWith(base+'/')){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');return;}
    p=p.slice(base.length);}
  if(p==='/')p='/index.html';
  const ok=ALLOW_FILES.has(p)||ALLOW_DIRS.some(d=>p.startsWith(d));
  const file=path.normalize(path.join(root,p));
  if(!ok||!file.startsWith(root+path.sep)||p.includes('..')){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');return;}
  fs.readFile(file,(err,buf)=>{
    if(err){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');return;}
    const type=MIME[path.extname(file).toLowerCase()]||'application/octet-stream';
    const rg=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');          // audio on iPhone Safari asks for byte ranges
    if(rg&&p.startsWith('/voice/')){let a=rg[1]===''?buf.length-parseInt(rg[2],10):parseInt(rg[1],10),b=rg[1]===''||rg[2]===''?buf.length-1:Math.min(parseInt(rg[2],10),buf.length-1);
      if(!(a>=0&&a<=b&&a<buf.length)){res.writeHead(416,{'Content-Range':'bytes */'+buf.length});res.end();return;}
      res.writeHead(206,{'Content-Type':type,'Content-Range':`bytes ${a}-${b}/${buf.length}`,'Content-Length':b-a+1,'Accept-Ranges':'bytes','Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:buf.subarray(a,b+1));return;}
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:buf);
  });
}
function lanAddrs(){const out=[];for(const [name,list] of Object.entries(os.networkInterfaces()))for(const i of list||[])if(i.family==='IPv4'&&!i.internal)out.push({name,address:i.address});return out;}
function listen(tries){
  const srv=http.createServer(handler);
  srv.on('error',e=>{if(e.code==='EADDRINUSE'&&tries>0){port++;listen(tries-1);}else{console.error('Could not start the server:',e.message);process.exit(1);}});
  srv.listen(port,'0.0.0.0',()=>{
    console.log('\n=== ARCANA DUEL BOX  phone server ===');
    console.log('Serving: '+root);
    console.log('\nOn THIS PC :  http://localhost:'+port+base+'/');
    const a=lanAddrs();
    if(a.length){console.log('\nOn a phone / tablet on the SAME Wi-Fi, open one of these:');a.forEach(x=>console.log('   http://'+x.address+':'+port+base+'/    ('+x.name+')'));}
    else console.log('\n(No network address found. Connect this PC to Wi-Fi / LAN.)');
    console.log('\nNotes:');
    console.log(' - The first time, Windows may ask to allow Node.js through the firewall: choose "Private networks".');
    console.log(' - Over plain http a phone can play and add a home-screen shortcut, but cannot install it as a full app (that needs https).');
    console.log(' - Press Ctrl+C (or close this window) to stop.\n');
  });
}
// serving the development folder: keep voice/ in step with the voice folder (new files appear without restarting)
if(root===path.resolve(__dirname,'..')){try{require('./voice_sync').watch();}catch(e){console.log('(voice sync off: '+e.message+')');}}
listen(10);
