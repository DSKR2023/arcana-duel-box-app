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

// ---- copy ----
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const cp=(rel)=>{const s=path.join(root,rel),d=path.join(out,rel);fs.mkdirSync(path.dirname(d),{recursive:true});fs.cpSync(s,d,{recursive:true});};
['index.html','sw.js','manifest.webmanifest','version.json','css','js','assets','icons'].forEach(cp);
const readme=path.join(root,'tools','web_README.txt');
if(fs.existsSync(readme))fs.copyFileSync(readme,path.join(out,'README.txt'));
fs.writeFileSync(path.join(out,'.nojekyll'),'');   // GitHub Pages: serve the files as they are
fs.writeFileSync(path.join(out,'_headers'),'/sw.js\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n/manifest.webmanifest\n  Cache-Control: no-cache\n/version.json\n  Cache-Control: no-cache\n');
let n=0,bytes=0;(function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else{n++;bytes+=fs.statSync(p).size;}}})(out);
console.log(`built Web version ${ver.version} (build ${ver.build}) -> ${out}  [${n} files, ${(bytes/1048576).toFixed(1)} MB]`);
