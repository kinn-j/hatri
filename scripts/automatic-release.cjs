const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const SHA=/^[a-f0-9]{40}$/;
const imageInput=p=>/^cloudflare\/catalogue-/.test(p)||/^scripts\/catalogue-/.test(p)||['scripts/audit-catalogue.cjs','scripts/verify-live-image-release.cjs','scripts/automatic-release.cjs','package.json','package-lock.json','.github/workflows/catalogue-production.yml','.github/workflows/publish-pages.yml'].includes(p);
const backendInput=p=>(p.startsWith('cloudflare/')&&!p.startsWith('cloudflare/catalogue-')&&p!=='cloudflare/production-release.json')||p.startsWith('functions/')||/^(firebase\.json|firestore\.(rules|indexes\.json)|storage\.rules|\.firebaserc)$/.test(p);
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
 for(const workflow of ['catalogue-production.yml','publish-pages.yml']){
  for(const r of successfulRuns(workflow,sha)){
   if(!['workflow_dispatch','workflow_run'].includes(r.event))continue;
   if(jobs(r.id).some(j=>j.conclusion==='success'&&j.steps?.some(s=>s.name==='Deploy isolated image Worker and verify every image'&&s.conclusion==='success')))return r.id;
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
  if(auditId&&process.env.CDN_ORIGIN)manifestAvailable=api('actions/runs/'+auditId+'/artifacts?per_page=100').artifacts.some(a=>a.name==='hatri-image-manifest-'+live&&!a.expired);
 }catch(e){console.warn('Image reuse unavailable: '+e.message);live='';auditId=null;}
 const result=plan({imageChanges:changes(live,sha),publishedChanges:changes(lastPublished,sha),audited:!!auditId,direct:!!process.env.CDN_ORIGIN,manifestAvailable,manualBackend:process.env.BACKEND_VERIFIED==='true',forceImages:process.env.FORCE_IMAGES==='true'});
 const output={deploy_images:String(!result.reuse),image_revision:result.reuse?live:sha,prior_audit:result.reuse?String(auditId):''};
 fs.appendFileSync(process.env.GITHUB_OUTPUT,Object.entries(output).map(([k,v])=>k+'='+v+'\n').join(''));
 console.log('Release plan: '+JSON.stringify(output));
}
if(require.main===module){Promise.resolve().then(()=>process.argv[2]==='--current'?current(process.env.GITHUB_SHA):main()).catch(e=>{console.error(e.message);process.exitCode=1});}
module.exports={plan,imageInput,backendInput};
