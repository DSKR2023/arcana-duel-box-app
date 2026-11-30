// Updates the public site on Vercel: the home page (/), the browser version (/play/) and the phone version (the same /play/ page, installed from the browser).
//   node tools/deploy_site.js [--bump] [--no-voice]
//   --bump      raise the version by 1 first (phones/browsers that already have the game then show "new version available")
//   --no-voice  leave the voices out (not the default: the site includes the voices)
// First time: it links this folder to the Vercel project named in tools/site_config.json (you must be logged in: npx vercel login).
// The GAME code is shared with the PC version; this script only updates the web / phone side. The PC side is released with tools/release_pc.js.
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const root=path.join(__dirname,'..');
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'site_config.json'),'utf8'));
const flag=k=>process.argv.includes('--'+k);
const die=m=>{console.error('\nERROR: '+m);process.exit(1);};
const sh=(cmd,args,o={})=>spawnSync(cmd,args,{cwd:o.cwd||root,encoding:'utf8',shell:true,stdio:o.stdio||'pipe'});
const node=(args)=>spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});
if(flag('bump')){const r=node([path.join('tools','version.js'),'bump']);if(r.status!==0)die('version bump failed');}
const b=node([path.join('tools','build_site.js'),...(flag('no-voice')?['--no-voice']:[])]);if(b.status!==0)die('site build failed');
const site=path.join(root,'dist','site');
const who=sh('npx',['--yes','vercel','whoami'],{cwd:site});
if(who.status!==0)die('Not logged in to Vercel. Run once:  npx vercel login   (then run this again)');
console.log('Vercel account: '+(who.stdout||'').trim().split(/\r?\n/).pop());
if(!fs.existsSync(path.join(site,'.vercel','project.json'))){
  console.log('Linking the Vercel project "'+cfg.vercelProject+'" (first time)...');
  const l=sh('npx',['--yes','vercel','link','--yes','--project',cfg.vercelProject],{cwd:site,stdio:'inherit'});
  if(l.status!==0)die('vercel link failed');
}
console.log('Deploying to production...');
const d=sh('npx',['--yes','vercel','deploy','--prod','--yes'],{cwd:site});
const text=(d.stdout||'')+(d.stderr||'');
process.stdout.write(text);
if(d.status!==0)die('vercel deploy failed');
const urls=text.match(/https:\/\/[a-z0-9.-]+\.vercel\.app/gi)||[];
console.log('\nDeployed. Deployment URL: '+(urls[urls.length-1]||'(see above)'));
console.log('Home page: https://'+cfg.vercelProject+'.vercel.app/   (the address may differ: see "Aliased" above / the project page on vercel.com)');
