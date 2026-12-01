// Builds the Android app and publishes it as a GitHub Release (tag android-v<version>) in the download project (site_config.json releaseRepo).
//   node tools/release_apk.js [--notes "what changed"] [--dry-run]
// The installed app looks at that project for a newer "android-v" release and shows a download button. PC and Android are released separately.
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const root=path.join(__dirname,'..');
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'site_config.json'),'utf8'));
const V=require('./version.js');
const opt=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>=0&&process.argv[i+1]?process.argv[i+1]:d;};
const die=m=>{console.error('\nERROR: '+m);process.exit(1);};
const repo=cfg.releaseRepo||cfg.repo;
const build=V.readBuild(),ver=V.display(build),tag='android-v'+ver;
console.log(`Android version ${ver} (build ${build})  ->  tag ${tag}  in ${repo}`);
const b=spawnSync(process.execPath,[path.join('tools','build_apk.js')],{cwd:root,stdio:'inherit'});
if(b.status!==0)die('APK build failed');
const apk=path.join(root,'dist',`ArcanaDuelBox_android_v${ver}.apk`);
if(!fs.existsSync(apk))die('APK not found: '+apk);
if(process.argv.includes('--dry-run')){console.log('Dry run: not published.');process.exit(0);}
if(spawnSync('gh',['release','view',tag,'--repo',repo],{cwd:root,encoding:'utf8'}).status===0)die(`The release ${tag} already exists. Raise the version first (node tools/version.js bump).`);
const notes=opt('notes','Android version.')+' Download the apk on the phone and open it (allow installing apps from this source once).';
const r=spawnSync('gh',['release','create',tag,apk,'--repo',repo,'--title',`ARCANA DUEL BOX Android ${ver} (build ${build})`,'--notes',notes],{cwd:root,stdio:'inherit'});
if(r.status!==0)die('gh release create failed');
console.log(`\nPublished: https://github.com/${repo}/releases/tag/${tag}`);
