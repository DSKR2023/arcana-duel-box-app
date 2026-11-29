// FIRST-TIME setup: makes the git repository, creates the GitHub repository and turns on GitHub Pages (serving docs/).
//   node tools/github_setup.js --user <GitHub user name> [--repo arcana-duel-box] [--private]
// Needs git and the GitHub CLI (gh) signed in to that account  (gh auth login).  GitHub Pages on a free account needs a PUBLIC repository.
// After this, publish updates with update_web.bat.
const {spawnSync}=require('child_process');
const path=require('path'),fs=require('fs');
const V=require('./version.js');
const root=path.join(__dirname,'..');
const opt=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>=0&&process.argv[i+1]?process.argv[i+1]:d;};
const die=m=>{console.error('\nERROR: '+m);process.exit(1);};
const run=(cmd,args,o={})=>spawnSync(cmd,args,{cwd:root,encoding:'utf8',...o});
const out=r=>((r.stdout||'')+(r.stderr||'')).trim();
const trailer=opt('trailer','');const user=opt('user','');const repo=opt('repo','arcana-duel-box');const priv=process.argv.includes('--private');
if(!user)die('Give the GitHub user name:  node tools/github_setup.js --user <name>');
if(run('git',['--version']).status!==0)die('git was not found. Install Git for Windows: https://git-scm.com/');
if(run('gh',['--version']).status!==0)die('The GitHub CLI (gh) was not found. Install it from https://cli.github.com/ and run: gh auth login');
// make sure gh is using the requested account
const sw=run('gh',['auth','switch','--user',user]);
const who=out(run('gh',['api','user','--jq','.login']));
if(who.toLowerCase()!==user.toLowerCase())die(`gh is signed in as "${who}", not "${user}". Run:  gh auth login   (and sign in as ${user}), then try again.`);
console.log(`GitHub account: ${who}`);

// the public address of the site goes into js/core.js (ADB.SITE): invite links made by the exe / local file use it
{const site=`https://${user.toLowerCase()}.github.io/${repo}/`;const cp=path.join(root,'js','core.js');let c=fs.readFileSync(cp,'utf8');
 if(/ADB\.SITE\s*=\s*'[^']*'/.test(c)){c=c.replace(/ADB\.SITE\s*=\s*'[^']*'/,`ADB.SITE = '${site}'`);fs.writeFileSync(cp,c);console.log('ADB.SITE = '+site);}}

// git repository (+ a commit author that does not expose a personal e-mail: GitHub's no-reply address)
if(run('git',['rev-parse','--is-inside-work-tree']).status!==0){const r=run('git',['init','-b','main'],{stdio:'inherit'});if(r.status!==0)die('git init failed');}
run('git',['config','--local','user.name',user]);
run('git',['config','--local','user.email',`${user}@users.noreply.github.com`]);

// build the site into docs/ and make the first commit
const b=run(process.execPath,[path.join('tools','build_web.js'),'--out','docs'],{stdio:'inherit'});
if(b.status!==0)die('The build failed.');
run('git',['add','-A']);
if(out(run('git',['status','--porcelain']))){
  const c=run('git',['commit','-m',`First publish ${V.display(V.readBuild())}`+(trailer?`

${trailer}`:'')]);
  if(c.status!==0)die('git commit failed:\n'+out(c));
}

// GitHub repository + push
const exists=run('gh',['repo','view',`${user}/${repo}`]).status===0;
if(!exists){
  const r=run('gh',['repo','create',`${user}/${repo}`,priv?'--private':'--public','--description','ARCANA DUEL BOX - 2-player mini game collection (PWA)'],{stdio:'inherit'});
  if(r.status!==0)die('Could not create the repository.');
}
const remoteUrl=`https://github.com/${user}/${repo}.git`;
if(run('git',['remote','get-url','origin']).status!==0)run('git',['remote','add','origin',remoteUrl]);else run('git',['remote','set-url','origin',remoteUrl]);
run('git',['branch','-M','main']);
const p=run('git',['-c','credential.helper=','-c','credential.helper=!gh auth git-credential','push','-u','origin','main'],{stdio:'inherit'});
if(p.status!==0)die('git push failed.');

// GitHub Pages: branch main, folder /docs
const pagesArgs=['-f','source[branch]=main','-f','source[path]=/docs'];
let pg=run('gh',['api','-X','POST',`repos/${user}/${repo}/pages`,...pagesArgs]);
if(pg.status!==0)pg=run('gh',['api','-X','PUT',`repos/${user}/${repo}/pages`,...pagesArgs]);
if(pg.status!==0)console.log('\nNote: could not turn on Pages automatically ('+out(pg).slice(0,200)+').\nDo it by hand: GitHub > the repository > Settings > Pages > Source: "Deploy from a branch", branch main, folder /docs.');
console.log(`\nDone.\n  Repository: https://github.com/${user}/${repo}\n  Site (live in 1-3 minutes): https://${user}.github.io/${repo}/\nPublish later updates with update_web.bat.`);
