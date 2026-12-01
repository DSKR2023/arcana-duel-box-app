// Builds the Windows (PC) version and publishes it as a GitHub Release (tag pc-v<version>) in the project named in tools/site_config.json.
//   node tools/release_pc.js [--notes "what changed"] [--no-voice] [--dry-run]      (published to site_config.json releaseRepo)
// The exe looks for the newest release here and shows "PC version x.x.x is available" (it is downloaded by hand).
// The phone / browser version is updated separately with tools/deploy_site.js, so the two can be updated at different times.
// (Both run the same game code: for online play between PC and phone, both sides need the same version number.)
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const root=path.join(__dirname,'..');
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'site_config.json'),'utf8'));
const V=require('./version.js');
const flag=k=>process.argv.includes('--'+k);
const opt=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>=0&&process.argv[i+1]?process.argv[i+1]:d;};
const die=m=>{console.error('\nERROR: '+m);process.exit(1);};
const sh=(cmd,args,o={})=>spawnSync(cmd,args,{cwd:root,encoding:'utf8',shell:true,stdio:o.stdio||'inherit'});
const build=V.readBuild(),ver=V.display(build),tag='pc-v'+ver;
const repo=cfg.releaseRepo||cfg.repo;   // downloads live in their own project (no source code, no voice files in Git)
console.log(`PC version ${ver} (build ${build})  ->  tag ${tag}  in ${repo}`);
const tmp=path.join(root,'build_tmp');fs.rmSync(tmp,{recursive:true,force:true});fs.mkdirSync(tmp);
for(const f of ['index.html','main.js','package.json','manifest.webmanifest','css','js','assets','icons'])fs.cpSync(path.join(root,f),path.join(tmp,f),{recursive:true});
if(!flag('no-voice')&&fs.existsSync(path.join(root,'voice','manifest.js'))){
  let ok=false;
  for(const py of ['python','py','python3']){
    const r=spawnSync(py,[path.join('tools','voice_slim.py'),'voice',path.join('build_tmp','voice'),'--cache',path.join('dist','_voice_slim_cache')],{cwd:root,stdio:'inherit'});
    if(r.status===0){ok=true;break;}
  }
  if(!ok){console.log('(voice slimming unavailable: copying the voices as they are)');fs.cpSync(path.join(root,'voice'),path.join(tmp,'voice'),{recursive:true});}
}
console.log('Packaging the exe (the first time this downloads Electron: it can take a few minutes)...');
const outDir=path.join(root,'dist');
const pk=sh('npx',['--yes','electron-packager','build_tmp','ArcanaDuelBox','--platform=win32','--arch=x64','--out=dist','--overwrite']);
fs.rmSync(tmp,{recursive:true,force:true});
const app=path.join(outDir,'ArcanaDuelBox-win32-x64');
if(pk.status!==0||!fs.existsSync(path.join(app,'ArcanaDuelBox.exe')))die('electron-packager failed');
if(fs.existsSync(path.join(root,'tools','dist_README.txt')))fs.copyFileSync(path.join(root,'tools','dist_README.txt'),path.join(app,'README.txt'));
const zip=path.join(outDir,`ArcanaDuelBox_win64_v${ver}.zip`);fs.rmSync(zip,{force:true});
const z=spawnSync('powershell',['-NoProfile','-Command',`Compress-Archive -Path '${app}' -DestinationPath '${zip}' -Force`],{stdio:'inherit'});
if(z.status!==0||!fs.existsSync(zip))die('zip failed');
console.log(`zip: ${zip}  (${(fs.statSync(zip).size/1048576).toFixed(0)} MB)`);
if(flag('dry-run')){console.log('Dry run: not published.');process.exit(0);}
const ex=spawnSync('gh',['release','view',tag,'--repo',repo],{cwd:root,encoding:'utf8'});
if(ex.status===0)die(`The release ${tag} already exists. Raise the version first (node tools/version.js bump) or delete that release.`);
const notes=opt('notes','PC (Windows) version.')+' Unzip and double-click ArcanaDuelBox.exe. No installation needed.';
const r=spawnSync('gh',['release','create',tag,zip,'--repo',repo,'--title',`ARCANA DUEL BOX PC ${ver} (build ${build})`,'--notes',notes],{cwd:root,stdio:'inherit'});
if(r.status!==0)die('gh release create failed');
console.log(`\nPublished: https://github.com/${repo}/releases/tag/${tag}`);
