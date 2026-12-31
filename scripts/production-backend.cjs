// Production-only backend release. No credentials are available to PR tests.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {backendInput,changes,published,current}=require('./automatic-release.cjs');
const {selectedRelease,checkLive,checkBrowserOrigins}=require('./launch-release.cjs');
const {check:checkExplore}=require('./check-explore-release.cjs');
const ACCOUNT='a6f5643d2eb8927aef9e25596b8b587d';
const DB='8391df2d-37f5-471c-88f7-743d2a4d87e9';
const WORKER='/accounts/'+ACCOUNT+'/workers/scripts/hatri-api';
const D1='/accounts/'+ACCOUNT+'/d1/database/'+DB;
const BASE='159703f6bbd65abd1f458849b5c6f7a8e6327aa6'; // verified Pages #71 and schema 0017
const SHA=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const migrationPath=/^cloudflare\/migrations\/((?:00(?:1[89]|[2-9][0-9])|0[1-9][0-9]{2}|[1-9][0-9]{3})_[a-z0-9_]+\.sql)$/;
const apiSources=new Set(['cloudflare/worker.mjs','cloudflare/apple-revocation.mjs','cloudflare/community-blocks.mjs','src/account/community-text.js','cloudflare/explore.mjs','cloudflare/media.mjs','cloudflare/ingredient-photo.mjs','cloudflare/site-origins.mjs','functions/reel-duration.mjs']);
const manifestPath='scripts/production-migrations.json';
const digest=s=>createHash('sha256').update(s).digest('hex');
// Only single additive DDL statements, with ordinary identifiers and literals.
// Triggers, data rewrites, drops, renames, constraints on old rows and SQL with
// comments/quoted identifiers require the existing manual release path.
function additiveSQL(sql){
 const source=sql.split('\n').filter(line=>!/^\s*--/.test(line)).join('\n').trim();
 if(!source.endsWith(';')||/\/\*|\*\/|--|["`\[\]]/.test(source)||/\b(?:DELETE|DROP|UPDATE|INSERT|REPLACE|SELECT|ATTACH|DETACH|PRAGMA|RENAME|TRIGGER|VACUUM|REINDEX|AS|ON\s+CONFLICT)\b/i.test(source))throw Error('Migration must use reviewed additive DDL only');
 const statements=source.slice(0,-1).split(';').map(s=>s.trim());
 const id='[a-z][a-z0-9_]*';
 for(const s of statements){
  if(new RegExp('^CREATE TABLE '+id+'\\s*\\([\\s\\S]+\\)$','i').test(s))continue;
  if(new RegExp('^CREATE (?:UNIQUE )?INDEX '+id+' ON '+id+'\\s*\\([a-z0-9_, ]+\\)$','i').test(s)&&!/^CREATE UNIQUE/i.test(s))continue;
  if(new RegExp('^ALTER TABLE '+id+' ADD COLUMN '+id+' (?:TEXT|INTEGER|REAL|BLOB)(?: DEFAULT (?:NULL|[0-9]+|\'[a-z0-9_ -]*\'))?$','i').test(s))continue;
  throw Error('Migration requires manual review (unsupported automatic DDL)');
 }
 if(!statements.length||statements.some(s=>!s))throw Error('Empty migration');
 return statements.length;
}
function approvedMigrations(manifest,read=fs.readFileSync){
 if(!Array.isArray(manifest))throw Error('Invalid production migration manifest');
 let prev=17;const map=new Map();
 for(const entry of manifest){
  const file=entry?.file,match=migrationPath.exec(file||'');
  if(!match||Object.keys(entry).sort().join(',')!=='file,sha256'||!SHA.test(entry.sha256)||Number(match[1].slice(0,4))<=prev)throw Error('Invalid or out-of-order production migration approval');
  const sql=read(file,'utf8');if(digest(sql)!==entry.sha256)throw Error('Migration hash changed: '+file);
  additiveSQL(sql);prev=Number(match[1].slice(0,4));map.set(file,sql);
 }
 return map;
}
function classify(paths,approved){
 if(!Array.isArray(paths))throw Error('Published ancestry is unknown; manual verification required');
 const backend=paths.filter(backendInput);
 for(const p of backend){if(!apiSources.has(p)&&!approved.has(p))throw Error('Backend change requires verified manual deployment: '+p);}
 return backend.length>0;
}
function canonical(value){if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));return value;}
function same(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}
function activeId(result){const d=result?.deployments?.[0];if(!d||d.versions?.length!==1||d.versions[0].percentage!==100||!UUID.test(d.versions[0].version_id))throw Error('Production Worker is not a single verified deployment');return d.versions[0].version_id;}
function bindingSignature(bindings){
 if(!Array.isArray(bindings)||bindings.some(b=>!b.name||!['d1','r2_bucket','plain_text','secret_text','json'].includes(b.type))||new Set(bindings.map(b=>b.name)).size!==bindings.length)throw Error('Unknown Worker binding configuration; manual deployment required');
 if(bindings.filter(b=>b.name==='DB'&&b.type==='d1'&&b.database_id===DB).length!==1||!bindings.some(b=>b.name==='MEDIA'&&b.type==='r2_bucket'&&b.bucket_name))throw Error('Production DB/MEDIA binding mismatch');
 return bindings.map(b=>b.type==='secret_text'?{type:b.type,name:b.name}:b).sort((a,b)=>a.name.localeCompare(b.name));
}
function uploadMetadata(version,bindings,sha){
 const r=version?.resources?.script_runtime;
 if(!r||!/^\d{4}-\d{2}-\d{2}/.test(r.compatibility_date)||!Array.isArray(r.compatibility_flags||[]))throw Error('Cannot preserve Worker compatibility settings');
 if(r.migration_tag||Object.keys(r.exports||{}).some(k=>k!=='default')||r.exports?.default?.cache?.enabled)throw Error('Unsupported runtime configuration; manual deployment required');
 return {main_module:'worker.mjs',bindings:bindings.map(b=>({name:b.name,type:'inherit',version_id:'latest'})),compatibility_date:r.compatibility_date.slice(0,10),compatibility_flags:r.compatibility_flags||[],...(r.limits?{limits:r.limits}:{}),annotations:{'workers/message':'Hatri exact main '+sha}};
}
function migrationCommand(config){
 // Wrangler resolves migrations by name or binding. The UUID belongs in
 // the verified binding and REST URL only.
 const database={binding:'DB',database_name:'hatri-db',database_id:DB,migrations_dir:'.',migrations_table:'hatri_automated_migrations'};
 return {configuration:{name:'hatri-api',d1_databases:[database]},
  args:['--yes','wrangler@4','d1','migrations','apply',database.binding,'--remote','--config',config]};
}
async function verifyInheritanceSource(cf,old,previousVersion,paths){
 const versions=await cf(WORKER+'/versions');
 const latest=(versions?.items??versions?.versions)?.[0]?.id;
 if(latest===old)return;
 // Pages #97 uploaded this exact main revision before Wrangler rejected
 // its migration target. Never promote that upload or accept arbitrary drafts.
 const reject=()=>{throw Error('Latest Worker version differs from the active deployment; reconcile manually');};
 if(!UUID.test(latest||'')||!paths.includes('cloudflare/migrations/0018_daily_usage.sql'))reject();
 const draft=await cf(WORKER+'/versions/'+latest);
 if(draft?.id!==latest||draft.annotations?.['workers/message']!=='Hatri exact main a5bb005072e0242f87edcf9189bc9927c7dc94d5'||
    !same(previousVersion.resources.bindings,draft.resources?.bindings)||
    !same(previousVersion.resources.script_runtime,draft.resources?.script_runtime))reject();
}
function cfClient(token){return async (route,{method='GET',body}={})=>{
  const response=await fetch('https://api.cloudflare.com/client/v4'+route,{method,redirect:'error',signal:AbortSignal.timeout(60000),headers:{Authorization:'Bearer '+token,...(body&&!(body instanceof FormData)?{'Content-Type':'application/json'}:{})},...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})});
  const result=await response.json();if(!response.ok||result.success!==true)throw Error('Cloudflare request failed ('+response.status+', code '+(result.errors?.[0]?.code||'unknown')+')');return result.result;
 };}
async function baseline(cf){
 const sql="SELECT name FROM sqlite_schema WHERE name IN ('hatri_community_blocks','hatri_discussion_review_queue','hatri_explore_review_queue','hatri_discussion_review_reset','hatri_explore_review_reset','hatri_apple_revocations','hatri_apple_revocation_erasure','hatri_apple_revocation_guard') UNION ALL SELECT 'comments.'||name FROM pragma_table_info('hatri_discussion_messages') WHERE name IN ('reviewed','review_version') UNION ALL SELECT 'photos.'||name FROM pragma_table_info('hatri_explore_posts') WHERE name IN ('reviewed','review_version')";
 const rows=await cf(D1+'/query',{method:'POST',body:{sql}});
 if(rows?.length!==1||rows[0].success!==true||rows[0].results?.length!==12)throw Error('Verified production baseline 0017 is missing');
}
async function live(mode){await checkLive(mode);await checkBrowserOrigins(fetch,mode);await checkExplore();}
function output(value){fs.appendFileSync(process.env.GITHUB_OUTPUT,'verified='+value+'\n');}
async function main(){
 const sha=process.env.GITHUB_SHA;current(sha);
 if(process.env.GITHUB_REF!=='refs/heads/main')throw Error('Production backend is main-only');
 const previous=published(),paths=changes(previous,sha);
 if(!Array.isArray(paths))throw Error('No verified publication ancestry');
 if(process.env.MANUAL_BACKEND==='true'){output(false);return;}
 const verifyOnly=process.env.VERIFY_BACKEND==='true';
 if(!paths.some(backendInput)&&!paths.includes(manifestPath)&&!verifyOnly){output(false);return;}
 if(process.env.ENABLE_BACKEND!=='1'||!process.env.CLOUDFLARE_API_TOKEN)throw Error('Configure protected production backend credentials before automated deployment');
 const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 const approved=approvedMigrations(manifest);
 const deploy=classify(paths,approved);
 if(changes(BASE,sha)?.some(p=>p.startsWith('cloudflare/migrations/')&&!migrationPath.test(p)))throw Error('Historical migrations are immutable');
 if(!changes(BASE,sha))throw Error('Verified historical baseline is not an ancestor');
 // No mutation of an already published approved migration or manifest entry.
 const oldText=(()=>{try{return execFileSync('git',['show',previous+':'+manifestPath],{encoding:'utf8'});}catch{return '[]';}})();
 const oldManifest=JSON.parse(oldText);
 for(const e of oldManifest)if(!manifest.some(n=>same(e,n)))throw Error('Published migration approval was modified');
 for(const e of manifest.filter(e=>!oldManifest.some(n=>same(e,n))))if(!paths.includes(e.file))throw Error('New approval does not accompany a new migration: '+e.file);
 for(const p of paths.filter(p=>migrationPath.test(p))){try{execFileSync('git',['cat-file','-e',previous+':'+p],{stdio:'ignore'});}catch{continue;}throw Error('Published migration was modified: '+p);}
 const mode=selectedRelease(require('../cloudflare/production-release.json'),process.env.HATRI_RELEASE_MODE).mode;
 if(mode==='legacy')throw Error('Automatic production backend requires the existing Cloudflare release mode');
 const cf=cfClient(process.env.CLOUDFLARE_API_TOKEN);
 const db=await cf(D1);if(db?.uuid!==DB||db.name!=='hatri-db')throw Error('Production database identity mismatch');
 const old=activeId(await cf(WORKER+'/deployments'));
 const settings=await cf(WORKER+'/settings');const bindings=bindingSignature(settings.bindings);
 const previousVersion=await cf(WORKER+'/versions/'+old);
 if(!previousVersion?.resources?.bindings||typeof previousVersion.resources.bindings!=='object')throw Error('Active version binding metadata unavailable');
 const metadata=uploadMetadata(previousVersion,bindings,sha);
 await baseline(cf);await live(mode);
 if(!deploy){console.log('Verified existing backend configuration; no writes.');output(false);return;}
 // Compile before writes, keep all secrets and settings server-side.
 const instant=process.env.EXPLORE_INSTANT_PHOTOS??'1';
 if(!['0','1'].includes(instant))throw Error('Invalid Explore publication setting');
 execFileSync('npm',['run','build:worker','--','--define:HATRI_INSTANT_PHOTOS='+(instant==='1')],{stdio:'inherit'});
 const form=new FormData();form.set('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));form.set('worker.mjs',new Blob([fs.readFileSync('dist-worker/worker.mjs')],{type:'application/javascript+module'}),'worker.mjs');
 current(sha);if(activeId(await cf(WORKER+'/deployments'))!==old)throw Error('Concurrent Worker change');
 await verifyInheritanceSource(cf,old,previousVersion,paths);
 const uploaded=await cf(WORKER+'/versions',{method:'POST',body:form});const id=uploaded?.id;if(!UUID.test(id||'')||id===old)throw Error('Worker version upload not verified');
 const candidate=await cf(WORKER+'/versions/'+id);
 if(!candidate?.resources?.bindings||!candidate?.resources?.script_runtime)throw Error('Candidate configuration unavailable');
 if(!same(previousVersion.resources.bindings,candidate.resources.bindings)||!same(previousVersion.resources.script_runtime,candidate.resources.script_runtime))throw Error('Candidate configuration differs; not deploying');
 if(approved.size){
  const dir=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP,'hatri-migrations-'));
  for(const [file,sql] of approved)fs.writeFileSync(path.join(dir,path.basename(file)),sql);
  const config=path.join(dir,'wrangler.json');
  const {configuration,args}=migrationCommand(config);
  fs.writeFileSync(config,JSON.stringify(configuration));
  current(sha);if(activeId(await cf(WORKER+'/deployments'))!==old)throw Error('Concurrent Worker change before D1 migration');
  execFileSync('npx',args,{stdio:'inherit',env:{...process.env,CLOUDFLARE_ACCOUNT_ID:ACCOUNT,CI:'true'}});
  const results=await cf(D1+'/query',{method:'POST',body:{sql:'SELECT name FROM hatri_automated_migrations'}});
  const applied=new Set(results?.[0]?.results?.map(x=>x.name));if(results?.[0]?.success!==true||[...approved.keys()].some(f=>!applied.has(path.basename(f))))throw Error('Migration ledger verification failed');
 }
 current(sha);if(activeId(await cf(WORKER+'/deployments'))!==old)throw Error('Concurrent Worker deployment');
 const promote=version_id=>cf(WORKER+'/deployments',{method:'POST',body:{strategy:'percentage',versions:[{version_id,percentage:100}]}});
 try{
  await promote(id);if(activeId(await cf(WORKER+'/deployments'))!==id)throw Error('New version not active');
  if(!same(bindings,bindingSignature((await cf(WORKER+'/settings')).bindings)))throw Error('Live binding configuration drifted');
  await live(mode);current(sha);
 }catch(error){
  if(activeId(await cf(WORKER+'/deployments'))===id){await promote(old);if(activeId(await cf(WORKER+'/deployments'))!==old)throw Error('API rollback not confirmed; operator intervention required');await live(mode);}
  throw error;
 }
 console.log('Verified production API version '+id+'; previous '+old+'.');output(true);
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={additiveSQL,approvedMigrations,classify,activeId,bindingSignature,uploadMetadata,migrationCommand,verifyInheritanceSource};
