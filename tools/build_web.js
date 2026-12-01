// Builds the Web version (a plain static site) into a folder.   usage: node tools/build_web.js [--out dist/web]
// Used by build_web.bat (-> dist\web) and tools/publish.js (-> docs, the folder GitHub Pages serves).
// It first checks that the version numbers agree and that sw.js precaches every file the game needs.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>=0&&process.argv[i+1]?process.argv[i+1]:d;};
const out=path.resolve(root,arg('out','dist/web'));
const rd=p=>fs.readFileSync(path.join(root,p),'utf8');
const fail=m=>{console.error('BUILD ERROR: '+m);process.exit(1);};

// ---- checks ----
const ver=JSON.parse(rd('version.json'));
const core=(rd('js/core.js').match(/ADB\.VERSION\s*=\s*'([^']+)'/)||[])[1];
const coreB=parseInt((rd('js/core.js').match(/ADB\.BUILD\s*=\s*(\d+)/)||[])[1],10);
const swv=(rd('sw.js').match(/const VERSION='([^']+)'/)||[])[1];
if(!(core===ver.version&&swv===ver.version&&coreB===ver.build))fail(`version mismatch: version.json=${ver.version}/${ver.build}, js/core.js=${core}/${coreB}, sw.js=${swv}. Run: node tools/version.js apply`);
const sw=rd('sw.js');
const inSw=f=>sw.includes("'"+f+"'");
const need=[];
const html=rd('index.html');
for(const m of html.matchAll(/<script src="([^"]+)"/g))need.push(m[1]);
for(const m of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g))need.push(m[1]);
for(const f of fs.readdirSync(path.join(root,'assets')))if(f.endsWith('.webp'))need.push('assets/'+f);
for(const f of fs.readdirSync(path.join(root,'icons')))if(f.endsWith('.png'))need.push('icons/'+f);
need.push('index.html','manifest.webmanifest');
const missing=need.filter(f=>!inSw(f));
if(missing.length)fail('sw.js does not precache these files (add them to CORE/ASSETS in sw.js): '+missing.join(', '));
for(const f of need)if(!fs.existsSync(path.join(root,f)))fail('missing file: '+f);
// slideshow screenshots: assets/slides/manifest.js lists them (sw.js precaches them by reading the same manifest) -> every listed file must exist
try{
  const sandbox={};sandbox.window=sandbox;require('vm').runInNewContext(rd('assets/slides/manifest.js'),sandbox);
  const sl=sandbox.ADB_SLIDES||{};let ns=0;
  for(const id of Object.keys(sl))for(const s of sl[id]||[]){ns++;if(!s||!s.src)fail('assets/slides/manifest.js: an entry of '+id+' has no src');
    if(!/^(https?:|data:)/.test(s.src)&&!fs.existsSync(path.join(root,s.src)))fail('assets/slides/manifest.js: missing slide image '+s.src);}
  if(ns)console.log('slideshow: '+ns+' screenshot(s) listed in assets/slides/manifest.js');
}catch(e){if(e&&e.code==='ENOENT')console.log('(no assets/slides/manifest.js)');else fail('assets/slides/manifest.js: '+(e&&e.message||e));}

// ---- voices: refresh voice/ from the voice folder (if it exists on this PC), then ship whatever voice/ holds ----
// --no-voice : leave the voices out of this build (used for the public GitHub Pages build, so nobody can download them)
// --full-voice : ship the voice files as they are (default: slim mono 24kHz copies made by tools/voice_slim.py, about 1/3 of the size)
const noVoice=process.argv.includes('--no-voice');
if(!noVoice)try{require('./voice_sync').sync(null,'voice',true);}catch(e){console.log('(voice sync skipped: '+e.message+')');}

// ---- copy ----
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const cp=(rel)=>{const s=path.join(root,rel),d=path.join(out,rel);fs.mkdirSync(path.dirname(d),{recursive:true});fs.cpSync(s,d,{recursive:true});};
['index.html','sw.js','manifest.webmanifest','version.json','css','js','assets','icons'].forEach(cp);
if(noVoice)console.log('voices: NOT included (--no-voice)');
else if(fs.existsSync(path.join(root,'voice/manifest.js'))){
  let slim=false;
  if(!process.argv.includes('--full-voice')){
    const py=['python','py','python3'];
    for(const c of py){
      const r=require('child_process').spawnSync(c,[path.join(__dirname,'voice_slim.py'),path.join(root,'voice'),path.join(out,'voice'),'--cache',path.join(root,'dist','_voice_slim_cache')],{encoding:'utf8'});
      if(r.status===0){slim=true;console.log((r.stdout||'').trim());break;}
    }
    if(!slim)console.log('(voice slimming skipped: python + soundfile + librosa not available; copying the voice files as they are)');
  }
  if(!slim)cp('voice');
}
const readme=path.join(root,'tools','web_README.txt');
if(fs.existsSync(readme))fs.copyFileSync(readme,path.join(out,'README.txt'));
fs.writeFileSync(path.join(out,'.nojekyll'),'');   // GitHub Pages: serve the files as they are
fs.writeFileSync(path.join(out,'_headers'),'/sw.js\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n/manifest.webmanifest\n  Cache-Control: no-cache\n/version.json\n  Cache-Control: no-cache\n');
let n=0,bytes=0;(function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else{n++;bytes+=fs.statSync(p).size;}}})(out);
console.log(`built Web version ${ver.version} (build ${ver.build}) -> ${out}  [${n} files, ${(bytes/1048576).toFixed(1)} MB]`);
