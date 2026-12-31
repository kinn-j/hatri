const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const SHA=/^[a-f0-9]{40}$/;
// Only the reviewed public image Worker and its manifests are exempt from
// private API/D1 deployment. A catalogue schema is not an image input.
const isolatedImageInputs=new Set(['cloudflare/catalogue-archive.json','cloudflare/catalogue-image-manifest.json','cloudflare/catalogue-images.mjs','cloudflare/catalogue-public.mjs']);
const imageInput=p=>isolatedImageInputs.has(p)||/^scripts\/catalogue-/.test(p)||['scripts/audit-catalogue.cjs','scripts/verify-live-image-release.cjs','scripts/automatic-release.cjs','package.json','package-lock.json','.github/workflows/catalogue-production.yml','.github/workflows/publish-pages.yml'].includes(p);
// Only these reviewed standalone admin files are outside the public backend
// deployment. Unknown Cloudflare paths remain fail-closed, including new
// admin files until their isolation is reviewed. Admin imports the public
// verifier, never the reverse.
const isolatedAdminInputs=new Set([
 'cloudflare/admin/worker.mjs',
 'cloudflare/admin/ui.mjs',
 'cloudflare/admin/schema.sql',
 'cloudflare/admin/wrangler.example.toml',
]);
// Shared with the account bundle. Policy-only edits must also publish the API.
const backendInput=p=>p==='src/account/community-text.js'||!isolatedAdminInputs.has(p)&&((p.startsWith('cloudflare/')&&!isolatedImageInputs.has(p)&&p!=='cloudflare/production-release.json')||p.startsWith('functions/')||/^(firebase\.json|firestore\.(rules|indexes\.json)|storage\.rules|\.firebaserc)$/.test(p));
function plan({imageChanges,publishedChanges,audited,manualBackend=false,direct=false,manifestAvailable=false,forceImages=false}){
 if(!manualBackend&&(!Array.isArray(publishedChanges)||publishedChanges.some(backendInput)))throw Error('Production API or database changes require verified manual deployment before publication.');
 return {reuse:audited&&Array.isArray(imageChanges)&&!imageChanges.some(imageInput)&&(!direct||manifestAvailable)&&!forceImages};
}
function run(cmd,args){return execFileSync(cmd,args,{encoding:'utf8',maxBuffer:32*1024*1024});}
function api(path){return JSON.parse(run('gh',['api','repos/'+process.env.GITHUB_REPOSITORY+'/'+path]));}
function changes(base,head){
 if(!SHA.test(base||'')||!SHA.test(head||''))return null;
 try{run('git',['merge-base','--is-ancestor',base,head]);return run('git',['diff','--name-only','--no-renames','-z',base,head]).split('\0').filter(Boolean);}catch{return null;}
}
function current(sha){
 if(!SHA.test(sha||'')||api('git/ref/heads/main').object.sha!==sha)throw Error('Release is no longer current main.');
}
function jobs(id){return api('actions/runs/'+id+'/jobs?per_page=100').jobs;}
function successfulRuns(workflow,sha){
 return api('actions/workflows/'+workflow+'/runs?branch=main&status=success&per_page=100'+(sha?'&head_sha='+sha:'')).workflow_runs.filter(r=>r.head_branch==='main'&&SHA.test(r.head_sha)&&(!sha||r.head_sha===sha));
}
function published(){
 for(const r of successfulRuns('publish-pages.yml')){
  if(jobs(r.id).some(j=>j.name==='publish'&&j.conclusion==='success'))return r.head_sha;
 }
 return null;
}
function audit(sha){
 // Only a real completed production audit, not a skipped step or PR dry run.
 for(const workflow of ['publish-pages.yml']){
  const runs=api('actions/workflows/'+workflow+'/runs?head_sha='+sha+'&branch=main&per_page=100').workflow_runs.filter(r=>r.head_sha===sha&&r.head_branch==='main'&&['workflow_dispatch','workflow_run'].includes(r.event)&&r.status==='completed'&&r.conclusion!=='cancelled');
  for(const r of runs){
   const auditJob=jobs(r.id).find(j=>j.steps?.some(s=>s.name==='Deploy isolated image Worker and verify every image'&&s.conclusion!=='skipped'));
   if(!auditJob)continue;
   if(r.conclusion!=='success'||auditJob.conclusion!=='success'||!auditJob.steps.some(s=>s.name==='Deploy isolated image Worker and verify every image'&&s.conclusion==='success'))return null;
   return r.id;
  }
 }
 return null;
}
async function main(){
 const sha=process.env.GITHUB_SHA;current(sha);
 const lastPublished=published();
 let live='',auditId=null,manifestAvailable=false;
 try{
  const res=await fetch('https://hatri-catalogue-images.kinjangid09.workers.dev/catalogue-ready?release-plan='+Date.now(),{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error('Live image readiness failed');
  live=(await res.json()).revision;
  if(!SHA.test(live))throw Error('Invalid live image revision');
  auditId=audit(live);
  if(auditId)manifestAvailable=api('actions/runs/'+auditId+'/artifacts?per_page=100').artifacts.some(a=>a.name==='hatri-image-manifest-'+live&&!a.expired);
 }catch(e){console.warn('Image reuse unavailable: '+e.message);live='';auditId=null;}
 const imageChanges=changes(live,sha);
 const result=plan({imageChanges,publishedChanges:changes(lastPublished,sha),audited:!!auditId,direct:!!process.env.CDN_ORIGIN,manifestAvailable,manualBackend:process.env.BACKEND_VERIFIED==='true',forceImages:process.env.FORCE_IMAGES==='true'});
 // Reuse variant metadata only when the encoder and its pinned dependency
 // definition are unchanged, and the manifest belongs to a successful audit.
 const incremental=!result.reuse&&auditId&&manifestAvailable&&Array.isArray(imageChanges)&&!imageChanges.some(p=>['scripts/catalogue-thumbnails.py','.github/workflows/catalogue-production.yml','.github/workflows/publish-pages.yml','package-lock.json'].includes(p))&&process.env.FORCE_IMAGES!=='true';
 const output={deploy_images:String(!result.reuse),image_revision:result.reuse?live:sha,prior_audit:result.reuse?String(auditId):'',previous_manifest_run:incremental?String(auditId):'',previous_manifest_revision:incremental?live:''};
 fs.appendFileSync(process.env.GITHUB_OUTPUT,Object.entries(output).map(([k,v])=>k+'='+v+'\n').join(''));
 console.log('Release plan: '+JSON.stringify(output));
}
if(require.main===module){Promise.resolve().then(()=>process.argv[2]==='--current'?current(process.env.GITHUB_SHA):main()).catch(e=>{console.error(e.message);process.exitCode=1});}
module.exports={plan,imageInput,backendInput,changes,published,current};
