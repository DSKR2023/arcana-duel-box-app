// Version numbers: 0.0.001 -> 0.0.002 -> ... one step per update.
// Rule: the last part is a 3-digit counter and trailing zeros are dropped.
//   build   1 -> 0.0.001      build  9 -> 0.0.009     build 10 -> 0.0.01     build 11 -> 0.0.011
//   build  20 -> 0.0.02       build 99 -> 0.0.099     build 100 -> 0.0.1     build 101 -> 0.0.101
// The counter lives in version.json ({"build":N}). "apply" copies it into js/core.js, sw.js, package.json and version.json.
//   node tools/version.js           show the current version
//   node tools/version.js bump      build +1 and apply
//   node tools/version.js apply     re-apply the current build (after editing version.json by hand)
//   node tools/version.js set N     set the build number and apply
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const file=p=>path.join(root,p);
const MAX_BUILD=999;   // above this the "drop trailing zeros" rule would produce duplicates (build 100 and 1000 both -> 0.0.1)

function display(build){
  if(!Number.isInteger(build)||build<1)throw new Error('build must be a positive integer: '+build);
  if(build>MAX_BUILD)throw new Error('build '+build+' is over '+MAX_BUILD+'. The 0.0.NNN rule would repeat version names; change the rule in tools/version.js first.');
  return '0.0.'+String(build).padStart(3,'0').replace(/0+$/,'');
}
function readBuild(){return JSON.parse(fs.readFileSync(file('version.json'),'utf8')).build;}
function replaceIn(rel,re,to){
  const p=file(rel);const t=fs.readFileSync(p,'utf8');
  if(!re.test(t))throw new Error('pattern not found in '+rel+': '+re);
  fs.writeFileSync(p,t.replace(re,to));
}
function apply(build){
  const v=display(build);
  replaceIn('js/core.js',/ADB\.VERSION\s*=\s*'[^']*'/,`ADB.VERSION = '${v}'`);
  replaceIn('js/core.js',/ADB\.BUILD\s*=\s*\d+/,`ADB.BUILD = ${build}`);
  replaceIn('sw.js',/const VERSION='[^']*'/,`const VERSION='${v}'`);
  const pk=JSON.parse(fs.readFileSync(file('package.json'),'utf8'));pk.version='0.0.'+build;   // npm needs a valid semver here
  fs.writeFileSync(file('package.json'),JSON.stringify(pk,null,2)+'\n');
  fs.writeFileSync(file('version.json'),JSON.stringify({build,version:v},null,2)+'\n');
  return v;
}
module.exports={display,readBuild,apply,MAX_BUILD};
if(require.main===module){
  const [cmd,arg]=process.argv.slice(2);
  try{
    if(!cmd){const b=readBuild();console.log(`version ${display(b)} (build ${b})`);}
    else if(cmd==='bump'){const b=readBuild()+1;const v=apply(b);console.log(`version -> ${v} (build ${b})`);}
    else if(cmd==='apply'){const b=readBuild();console.log(`applied ${apply(b)} (build ${b})`);}
    else if(cmd==='set'){const b=parseInt(arg,10);console.log(`applied ${apply(b)} (build ${b})`);}
    else{console.error('usage: node tools/version.js [bump | apply | set N]');process.exit(1);}
  }catch(e){console.error('ERROR: '+e.message);process.exit(1);}
}
