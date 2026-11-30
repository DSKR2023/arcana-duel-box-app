// Publishes an update:  version +1  ->  build the Web version into docs/  ->  git commit  ->  git push.
// GitHub Pages serves the docs/ folder, so after the push the new version goes live in a minute or two, and phones that have the
// app installed see "new version available" and can update from the title screen / settings.
//   Voices are NOT published unless you add --with-voice (they would be downloadable by anyone).
//   node tools/publish.js [--message "what changed"] [--trailer "Co-Authored-By: ..."] [--no-bump] [--dry-run]
// (Normally run through update_web.bat.)  First-time setup of the repository: node tools/github_setup.js
const {spawnSync}=require('child_process');
const path=require('path'),fs=require('fs');
const V=require('./version.js');
const root=path.join(__dirname,'..');
const flag=k=>process.argv.includes('--'+k);
const opt=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>=0&&process.argv[i+1]?process.argv[i+1]:d;};
const die=m=>{console.error('\nERROR: '+m);process.exit(1);};
const run=(cmd,args,o={})=>spawnSync(cmd,args,{cwd:root,encoding:'utf8',shell:false,...o});
const git=(...a)=>run('git',a);
const out=r=>((r.stdout||'')+(r.stderr||'')).trim();

if(git('rev-parse','--is-inside-work-tree').status!==0)die('This folder is not a git repository yet. Run once: node tools/github_setup.js --user <GitHub user name>');
const remote=git('remote','get-url','origin');
if(remote.status!==0)die('No "origin" remote. Run once: node tools/github_setup.js --user <GitHub user name>');
const url=out(remote);
const m=/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/.exec(url);
const owner=m&&m[1],repo=m&&m[2];
const branch=out(git('rev-parse','--abbrev-ref','HEAD'))||'main';

const oldBuild=V.readBuild();
// if the version number was already raised by hand (version.json is ahead of what is published), publish THAT number instead of adding one more
let pubBuild=0;try{pubBuild=JSON.parse(out(git('show','HEAD:docs/version.json'))).build||0;}catch(e){}
const aheadAlready=oldBuild>pubBuild;
const noBump=flag('no-bump')||aheadAlready;
const nextBuild=noBump?oldBuild:oldBuild+1;
let nextVer;try{nextVer=V.display(nextBuild);}catch(e){die(e.message);}
console.log(`\nCurrent version : ${V.display(oldBuild)} (build ${oldBuild})`);
console.log(`New version     : ${nextVer} (build ${nextBuild})${flag('no-bump')?'  [--no-bump]':aheadAlready?'  [already ahead of the published build '+pubBuild+': no extra bump]':''}`);
console.log(`Repository      : ${owner?owner+'/'+repo:url}  (branch ${branch})`);
if(flag('dry-run')){
  const tmp=path.join(root,'dist','_dryrun');
  const b=run(process.execPath,[path.join('tools','build_web.js'),'--out',tmp,...(flag('with-voice')?[]:['--no-voice'])],{stdio:'inherit'});
  fs.rmSync(tmp,{recursive:true,force:true});
  console.log(b.status===0?'\nDry run OK: the build checks pass. Nothing was changed, committed or pushed.':'\nDry run: the build checks FAILED (see above).');
  process.exit(b.status===0?0:1);
}

// 1. bump + build (restore the old version if the build fails)
try{if(!noBump)V.apply(nextBuild);}catch(e){die(e.message);}
// the public build leaves the voices OUT (so nobody can download them) unless you explicitly pass --with-voice
const withVoice=flag('with-voice');
const b=run(process.execPath,[path.join('tools','build_web.js'),'--out','docs',...(withVoice?[]:['--no-voice'])],{stdio:'inherit'});
if(b.status!==0){try{V.apply(oldBuild);}catch(e){}die('The build failed, so nothing was published (version restored to '+V.display(oldBuild)+').');}

// 2. commit
git('add','-A');
const st=out(git('status','--porcelain'));
if(!st){console.log('\nNothing changed, so nothing to publish.');process.exit(0);}
const note=opt('message','');
const trailer=opt('trailer','');
const msg=`Update ${nextVer}`+(note?`\n\n${note}`:'')+(trailer?`\n\n${trailer}`:'');
const c=run('git',['commit','-m',msg]);
if(c.status!==0)die('git commit failed:\n'+out(c)+'\n(If it asks who you are: git config user.name "..." and git config user.email "...")');
console.log('\nCommitted: Update '+nextVer);

// 3. push (use the GitHub CLI login of the repository owner if available, so the right account is used)
if(owner)run('gh',['auth','switch','--user',owner]);
const useGh=run('gh',['--version']).status===0;
const pushArgs=useGh?['-c','credential.helper=','-c','credential.helper=!gh auth git-credential','push','-u','origin',branch]:['push','-u','origin',branch];
const p=run('git',pushArgs,{stdio:'inherit'});
if(p.status!==0)die(`git push failed. The update is committed locally (${nextVer}); fix the problem (sign in to GitHub?) and run:  git push -u origin ${branch}`);
console.log(`\nPublished ${nextVer}.`);
if(owner)console.log(`Site: https://${owner}.github.io/${repo}/   (it can take 1-2 minutes to update)`);
