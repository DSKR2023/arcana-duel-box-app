// Builds the Android app (APK) without Gradle:  node tools/build_apk.js [--no-voice]
//   result: dist/ArcanaDuelBox_android_v<version>.apk      (--debug: a test build that can be inspected, never publish it)
// Needs: Android SDK (build-tools + platforms) at %ANDROID_HOME% or C:\Android\sdk, and a JDK (javac, keytool) on PATH.
// The signing key is created once in %USERPROFILE%\.arcanaduel\ (release.jks + release.pass). KEEP THAT FOLDER: an update can only
// be installed over the old app when it is signed with the same key. It is never put in Git or inside the project.
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),{spawnSync}=require('child_process');
const root=path.join(__dirname,'..');
const V=require('./version.js');
const die=m=>{console.error('\nERROR: '+m);process.exit(1);};
const flag=k=>process.argv.includes('--'+k);
const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT||'C:\\Android\\sdk';
const latest=d=>{try{return fs.readdirSync(d).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).pop();}catch(e){return null;}};
const bt=path.join(sdk,'build-tools',latest(path.join(sdk,'build-tools'))||'');
const platform=['android-34','android-35','android-36'].map(p=>path.join(sdk,'platforms',p,'android.jar')).find(fs.existsSync);
if(!platform||!fs.existsSync(path.join(bt,'aapt2.exe')))die('Android SDK not found at '+sdk);
const run=(cmd,args,o={})=>{const r=spawnSync(cmd,args,{encoding:'utf8',cwd:root,...o});if(r.status!==0)die(path.basename(cmd)+' failed:\n'+(r.stdout||'')+(r.stderr||'')+(r.error?r.error.message:''));return r.stdout;};
const bat=(file,args)=>{const r=spawnSync('cmd.exe',['/d','/c',file,...args],{encoding:'utf8',cwd:root});if(r.status!==0)die(path.basename(file)+' failed:\n'+(r.stdout||'')+(r.stderr||''));return r.stdout;};

const build=V.readBuild(),ver=V.display(build);
const work=path.join(root,'build_tmp','apk');fs.rmSync(work,{recursive:true,force:true});
const www=path.join(work,'assets','www');fs.mkdirSync(www,{recursive:true});
console.log(`Android app ${ver} (build ${build})`);
// 1. the game files
for(const f of ['index.html','manifest.webmanifest','version.json','css','js','assets','icons'])fs.cpSync(path.join(root,f),path.join(www,f),{recursive:true});
if(!flag('no-voice')&&fs.existsSync(path.join(root,'voice','manifest.js'))){
  try{require('./voice_sync').sync(null,'voice',true);}catch(e){console.log('(voice sync skipped: '+e.message+')');}
  let ok=false;
  for(const py of ['python','py','python3']){
    const r=spawnSync(py,[path.join('tools','voice_slim.py'),'voice',path.join(www,'voice'),'--cache',path.join('dist','_voice_slim_cache')],{cwd:root,stdio:'inherit'});
    if(r.status===0){ok=true;break;}
  }
  if(!ok)fs.cpSync(path.join(root,'voice'),path.join(www,'voice'),{recursive:true});
}
// 2. launcher icon
const res=path.join(work,'res');
const sizes={mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192};
const py=`
import sys,os
from PIL import Image
src,out=sys.argv[1],sys.argv[2]
for d,s in ${JSON.stringify(Object.entries(sizes)).replace(/\[/g,'(').replace(/\]/g,')')}:
    os.makedirs(os.path.join(out,'mipmap-'+d),exist_ok=True)
    Image.open(src).convert('RGBA').resize((s,s),Image.LANCZOS).save(os.path.join(out,'mipmap-'+d,'ic_launcher.png'))
`;
const icon=path.join(root,'icons','icon-maskable-512.png');
const ir=spawnSync('python',['-c',py,icon,res],{encoding:'utf8',cwd:root});
if(ir.status!==0){fs.mkdirSync(path.join(res,'mipmap-xxxhdpi'),{recursive:true});fs.copyFileSync(icon,path.join(res,'mipmap-xxxhdpi','ic_launcher.png'));console.log('(icon resize skipped: Pillow not available)');}
// 3. resources + manifest + assets
const compiled=path.join(work,'res.zip');
run(path.join(bt,'aapt2.exe'),['compile','--dir',res,'-o',compiled]);
const unsigned=path.join(work,'app-unsigned.apk');
run(path.join(bt,'aapt2.exe'),['link','-I',platform,'--manifest',path.join(root,'android','AndroidManifest.xml'),'-A',path.join(work,'assets'),
  ...(flag('debug')?['--debug-mode']:[]),'--min-sdk-version','24','--target-sdk-version','34','--version-code',String(build),'--version-name',ver,'-o',unsigned,compiled]);
// 4. code
const classes=path.join(work,'classes');fs.mkdirSync(classes,{recursive:true});
run('javac',['-nowarn','-encoding','utf-8','--release','8','-classpath',platform,'-d',classes,path.join(root,'android','src','com','dskr2023','arcanaduelbox','MainActivity.java')]);
const list=[];(function w(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())w(p);else if(p.endsWith('.class'))list.push(p);}})(classes);
bat(path.join(bt,'d8.bat'),['--release','--min-api','24','--lib',platform,'--output',work,...list]);
run('python',['-c',"import sys,zipfile;z=zipfile.ZipFile(sys.argv[1],'a',zipfile.ZIP_DEFLATED);z.write(sys.argv[2],'classes.dex');z.close()",unsigned,path.join(work,'classes.dex')]);
// 5. align + sign
const aligned=path.join(work,'app-aligned.apk');
run(path.join(bt,'zipalign.exe'),['-f','-p','4',unsigned,aligned]);
const keyDir=path.join(os.homedir(),'.arcanaduel'),ks=path.join(keyDir,'release.jks'),pass=path.join(keyDir,'release.pass');
if(!fs.existsSync(ks)){
  if(fs.existsSync(pass))die('the password file exists but the key does not: '+keyDir);
  fs.mkdirSync(keyDir,{recursive:true});
  fs.writeFileSync(pass,crypto.randomBytes(24).toString('base64url')+'\n',{mode:0o600});
  run('keytool',['-genkeypair','-keystore',ks,'-storetype','PKCS12','-alias','arcanaduel','-keyalg','RSA','-keysize','3072','-validity','10000',
    '-storepass:file',pass,'-keypass:file',pass,'-dname','CN=ARCANA DUEL BOX, O=DSKR2023']);
  console.log('Created a new signing key in '+keyDir+'  (back this folder up; without it the app cannot be updated)');
}
fs.mkdirSync(path.join(root,'dist'),{recursive:true});
const out=path.join(root,'dist',`ArcanaDuelBox_android_v${ver}${flag('debug')?'_debug':''}.apk`);
bat(path.join(bt,'apksigner.bat'),['sign','--ks',ks,'--ks-key-alias','arcanaduel','--ks-pass','file:'+pass,'--out',out,aligned]);   // PKCS12: the key uses the store password
bat(path.join(bt,'apksigner.bat'),['verify',out]);
try{fs.rmSync(out+'.idsig',{force:true});}catch(e){}
fs.rmSync(work,{recursive:true,force:true});
console.log(`APK: ${out}  (${(fs.statSync(out).size/1048576).toFixed(1)} MB), signature verified`);
