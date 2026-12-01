// Copies the voice files into the game (voice/) and writes the list the game reads (voice/manifest.js).
//   node tools/voice_sync.js [--src <voice folder>] [--out voice] [--watch]
// The voice folder is laid out as   <character or 複数人>/<category>[/<sub category>]/<spoken line>.mp3   (the file name IS the line).
// Default source: the path in voice_source.txt (next to package.json), else env ADB_VOICE_SRC, else C:\Users\tinor\Desktop\Voice_AI_Game.
// --watch keeps running and re-syncs a moment after files are added / renamed / removed, so new voices show up in the game right away.
// Files are stored under short ASCII ids (hash of the relative path) so odd characters in names never cause URL problems.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.join(__dirname,'..');
const AUDIO=/\.(mp3|wav|ogg|m4a|aac|flac)$/i;
function defaultSrc(){
  try{const t=fs.readFileSync(path.join(root,'voice_source.txt'),'utf8').split(/\r?\n/)[0].trim();if(t)return t;}catch(e){}
  return process.env.ADB_VOICE_SRC||'C:\\Users\\tinor\\Desktop\\Voice_AI_Game';
}
function walk(dir,rel,items){
  let ents;try{ents=fs.readdirSync(dir,{withFileTypes:true});}catch(e){return;}
  for(const e of ents){
    if(e.name.startsWith('.')||e.name.startsWith('~$'))continue;
    const p=path.join(dir,e.name);
    if(e.isDirectory()){walk(p,[...rel,e.name],items);continue;}
    if(!AUDIO.test(e.name)||rel.length===0)continue;           // loose files at the top level are ignored
    const st=fs.statSync(p);const ext=path.extname(e.name).toLowerCase();
    const key=[...rel,e.name].join('/').normalize('NFC');
    const id=crypto.createHash('sha1').update(key).digest('hex').slice(0,12)+ext;
    items.push({f:id,c:rel[0].normalize('NFC'),k:rel.slice(1).join('/').normalize('NFC'),n:path.basename(e.name,ext).normalize('NFC'),src:p,size:st.size,mtime:st.mtimeMs});
  }
}
// voices that sound "in a room" are replaced by cleaned copies (tools/voice_clean.py, settings in tools/voice_clean.json; originals untouched)
function useCleaned(src,items,quiet){
  if(!fs.existsSync(path.join(__dirname,'voice_clean.json')))return;
  const out=path.join(root,'dist','_voice_clean');
  const {spawnSync}=require('child_process');
  for(const py of ['python','py','python3']){
    const r=spawnSync(py,[path.join(__dirname,'voice_clean.py'),src,'--out',out,'--quiet'],{encoding:'utf8'});
    if(r.status===0){if(r.stdout&&r.stdout.trim()&&!quiet)console.log(r.stdout.trim());break;}
  }
  for(const it of items){const q=path.join(out,path.relative(src,it.src));
    try{const st=fs.statSync(q);if(st.mtimeMs>=it.mtime-2000){it.src=q;it.size=st.size;it.mtime=st.mtimeMs;}}catch(e){}}
}
function sync(src,outDir,quiet){
  src=src||defaultSrc();outDir=path.resolve(root,outDir||'voice');
  if(!fs.existsSync(src)){if(!quiet)console.log('[voice] source folder not found: '+src+'  (nothing copied; the existing voice/ is kept)');return{ok:false,total:0};}
  const items=[];walk(src,[],items);items.sort((a,b)=>(a.c+'/'+a.k+'/'+a.n).localeCompare(b.c+'/'+b.k+'/'+b.n,'ja'));
  useCleaned(src,items,quiet);
  fs.mkdirSync(outDir,{recursive:true});
  let added=0,updated=0,removed=0;const keep=new Set();
  for(const it of items){keep.add(it.f);const dst=path.join(outDir,it.f);let need=true;
    try{const s=fs.statSync(dst);need=!(s.size===it.size&&s.mtimeMs>=it.mtime-2000);}catch(e){}
    if(!need&&it.src.includes('_voice_clean')){need=!fs.readFileSync(dst).equals(fs.readFileSync(it.src));}
    if(need){const had=fs.existsSync(dst);fs.copyFileSync(it.src,dst);if(had)updated++;else added++;}}
  for(const f of fs.readdirSync(outDir))if(/^[0-9a-f]{12}\.[a-z0-9]+$/.test(f)&&!keep.has(f)){fs.unlinkSync(path.join(outDir,f));removed++;}
  const list=items.map(({f,c,k,n})=>({f,c,k,n}));
  const stamp=Date.now();
  fs.writeFileSync(path.join(outDir,'manifest.js'),'window.ADB_VOICE_LIB='+JSON.stringify({v:stamp,items:list})+';\n');
  fs.writeFileSync(path.join(outDir,'manifest.json'),JSON.stringify({v:stamp,items:list},null,1));
  if(!quiet||added||updated||removed)console.log(`[voice] ${list.length} lines  (+${added} new, ${updated} updated, -${removed} removed)  <- ${src}`);
  return{ok:true,total:list.length,added,updated,removed};
}
function watch(src,outDir){
  src=src||defaultSrc();let t=null;
  const run=()=>{try{sync(src,outDir,true);}catch(e){console.log('[voice] sync error: '+e.message);}};
  run();
  const trigger=()=>{clearTimeout(t);t=setTimeout(run,900);};
  try{fs.watch(src,{recursive:true},trigger);console.log('[voice] watching '+src+'  (new / changed files are copied automatically; Ctrl+C to stop)');}
  catch(e){console.log('[voice] cannot watch ('+e.message+'); falling back to checking every 5 seconds');setInterval(run,5000);}
}
module.exports={sync,watch,defaultSrc};
if(require.main===module){
  const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>=0&&process.argv[i+1]&&!process.argv[i+1].startsWith('--')?process.argv[i+1]:d;};
  const src=arg('src',null),out=arg('out','voice');
  if(process.argv.includes('--watch'))watch(src,out);else{const r=sync(src,out,false);process.exit(r.ok?0:0);}
}
