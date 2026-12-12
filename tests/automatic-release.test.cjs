const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {plan,imageInput,backendInput}=require('../scripts/automatic-release.cjs');
const defaults={imageChanges:[],publishedChanges:[],audited:true};
test('frontend-only releases reuse the actual audited deployed image revision',()=>{
 for(const path of ['index.html','sw.js','translation.js','recipe-explore.js','tests/regression.cjs','README.md']){
  assert.equal(plan({...defaults,imageChanges:[path],publishedChanges:[path]}).reuse,true,path);
 }
});
test('all image inputs and uncertain history require the complete production audit',()=>{
 for(const path of ['cloudflare/catalogue-archive.json','cloudflare/catalogue-images.mjs','cloudflare/catalogue-public.mjs','scripts/catalogue-thumbnails.py','scripts/audit-catalogue.cjs','package-lock.json','.github/workflows/publish-pages.yml']){
  assert.equal(imageInput(path),true,path);
  assert.equal(plan({...defaults,imageChanges:[path]}).reuse,false,path);
 }
 assert.equal(plan({...defaults,audited:false}).reuse,false);
 assert.equal(plan({...defaults,imageChanges:null}).reuse,false);
 assert.equal(plan({...defaults,forceImages:true}).reuse,false);
});
test('optional direct CDN requires a retained audited manifest',()=>{
 assert.equal(plan({...defaults,direct:true}).reuse,false);
 assert.equal(plan({...defaults,direct:true,manifestAvailable:true}).reuse,true);
});
test('private API or D1 changes since last actual publication cannot be silently released',()=>{
 for(const path of ['cloudflare/worker.mjs','cloudflare/media.mjs','cloudflare/explore.mjs','cloudflare/migrations/0013.sql','functions/index.js','firestore.rules','firebase.json']){
  assert.equal(backendInput(path),true,path);
  assert.throws(()=>plan({...defaults,publishedChanges:[path]}),/verified manual deployment/);
 }
 assert.throws(()=>plan({...defaults,publishedChanges:null}),/verified manual deployment/);
 assert.equal(plan({...defaults,publishedChanges:['cloudflare/worker.mjs'],manualBackend:true}).reuse,true);
});
test('production workflow is triggered by successful main regression and keeps the release gates',()=>{
 const pages=fs.readFileSync('.github/workflows/publish-pages.yml','utf8');
 const dry=fs.readFileSync('.github/workflows/catalogue-production.yml','utf8');
 assert.match(pages,/workflows: \['Regression tests'\]/);
 for(const gate of ["github.event.workflow_run.event == 'push'","github.event.workflow_run.conclusion == 'success'","github.event.workflow_run.head_sha == github.sha","verified-release-gate.cjs","node scripts/automatic-release.cjs --current","scripts/audit-catalogue.cjs","scripts/verify-live-image-release.cjs","scripts/check-explore-release.cjs","Reject stale main before publication","HATRI_R2_IMAGE_DELIVERY: '1'"]){assert.ok(pages.includes(gate),gate)}
 assert.match(pages,/name: Deploy isolated image Worker and verify every image\n\s+if: steps.release.outputs.deploy_images == 'true'/);
 assert.match(pages,/name: Generate and verify R2 thumbnails before production deployment\n\s+if: steps.release.outputs.deploy_images == 'true'/);
 assert.match(pages,/--previous-manifest/);
 assert.match(dry,/--dry-run/);
 assert.doesNotMatch(dry,/secrets\.|--upload --output|node scripts\/audit-catalogue\.cjs/);
});

test('aggregate regression rejects a stale PR base before reporting success',()=>{
 const workflow=fs.readFileSync('.github/workflows/regression.yml','utf8');
 assert.match(workflow,/name: Require PR candidate to include current main/);
 assert.ok(workflow.includes('github.event.pull_request.base.sha'));
 assert.ok(workflow.includes('git/ref/heads/main'));
 assert.ok(workflow.includes('[ "$current" != "$TESTED_BASE" ]'));
 assert.ok(workflow.indexOf('Require PR candidate to include current main')<workflow.indexOf('Require browser and Firebase checks to pass'));
 const sw=fs.readFileSync('sw.js','utf8');
 assert.match(sw,/const CACHE = 'hatri-v[1-9]\d*-catalogue-delivery';/);
});
