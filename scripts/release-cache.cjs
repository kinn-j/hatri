/* Local repair and early CI validation; never modify files in check mode. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const canonical = /const CACHE = 'hatri-v([1-9]\d*)-catalogue-delivery';/;
const declaration = /const CACHE = 'hatri-v([1-9]\d*)-[a-z0-9-]+';/;
function version(source, pattern = canonical) {
  const match = source.match(pattern);
  if (!match || !Number.isSafeInteger(Number(match[1]))) throw Error('Invalid Hatri cache declaration: expected hatri-vNNN-catalogue-delivery');
  return Number(match[1]);
}
function assets(source) {
  const shell = source.match(/const SHELL = \[([\s\S]*?)\];/);
  if (!shell) throw Error('Offline shell manifest missing');
  const preview = source.match(/const MEAL_PREVIEW = ('[^']+');/);
  return [...(shell[1]+(preview?.[1]||'')).matchAll(/['"]\.\/([^'"]+)['"]/g)].map(m=>m[1].split('?')[0]);
}
function dependencies(source) {
  return Object.fromEntries(Object.entries(JSON.parse(source).packages)
    .filter(([name])=>/^node_modules\/(?:firebase$|@firebase\/|esbuild$|mediabunny$)/.test(name)));
}
function evaluate({oldSW, sw, changed, dependencyChanged=false, fix=false}) {
  const base = version(oldSW);
  const current = version(sw,fix?declaration:canonical);
  const shellChanged = dependencyChanged || ['index.html','sw.js','scripts/stage-site.cjs','scripts/frontend-sources.cjs',...assets(oldSW),...assets(sw)].some(name=>changed.has(name));
  const required = base + Number(shellChanged);
  if (!Number.isSafeInteger(required)) throw Error('Cache version overflow');
  const next = Math.max(current,required);
  if (!fix && current<required) throw Error('Offline shell cache must be at least v'+required+'; run npm run release:cache:fix against current main');
  return fix ? sw.replace(declaration,"const CACHE = 'hatri-v"+next+"-catalogue-delivery';") : sw;
}
function main() {
  const args=process.argv.slice(2);
  if(args.length!==1 || !['--check','--fix'].includes(args[0])) throw Error('Usage: node scripts/release-cache.cjs --check|--fix');
  const fix=args[0]==='--fix', cwd=path.resolve(__dirname,'..');
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
  const base=process.env.HATRI_BASE_REF||'origin/main';
  if (/^0+$/.test(base)) throw Error('A valid baseline commit is required');
  const resolved=git('rev-parse','--verify',base+'^{commit}');
  const oldSW=git('show',resolved+':sw.js'), filename=path.join(cwd,'sw.js'), sw=fs.readFileSync(filename,'utf8');
  const changed=new Set([...git('diff','--name-only','--no-renames',resolved,'--').split('\n'),...git('ls-files','--others','--exclude-standard').split('\n')].filter(Boolean));
  const dependencyChanged=changed.has('package-lock.json')&&JSON.stringify(dependencies(git('show',resolved+':package-lock.json')))!==JSON.stringify(dependencies(fs.readFileSync(path.join(cwd,'package-lock.json'),'utf8')));
  const output=evaluate({oldSW,sw,changed,dependencyChanged,fix});
  if(output!==sw) fs.writeFileSync(filename,output);
  console.log('Offline cache validated: v'+version(output)+' against '+resolved.slice(0,12)+(output!==sw?' (updated sw.js)':''));
}
module.exports={evaluate,version};
if(require.main===module) {try{main()}catch(error){console.error(error.message);process.exitCode=1;}}
