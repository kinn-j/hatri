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
 for(const path of ['cloudflare/worker.mjs','cloudflare/media.mjs','cloudflare/explore.mjs','cloudflare/migrations/0013.sql','cloudflare/catalogue-versioned.sql','cloudflare/catalogue-new-worker.mjs','functions/index.js','firestore.rules','firebase.json']){
  assert.equal(backendInput(path),true,path);
  assert.throws(()=>plan({...defaults,publishedChanges:[path]}),/verified manual deployment/);
 }
 assert.throws(()=>plan({...defaults,publishedChanges:null}),/verified manual deployment/);
 assert.equal(plan({...defaults,publishedChanges:['cloudflare/worker.mjs'],manualBackend:true}).reuse,true);
 assert.equal(imageInput('cloudflare/catalogue-versioned.sql'),false,'D1 schema is not a public image input');
 for(const path of ['cloudflare/catalogue-archive.json','cloudflare/catalogue-image-manifest.json','cloudflare/catalogue-images.mjs','cloudflare/catalogue-public.mjs'])assert.equal(backendInput(path),false,path);
});
test('production workflow is triggered by successful main regression and keeps the release gates',()=>{
 const pages=fs.readFileSync('.github/workflows/publish-pages.yml','utf8');
 const checks=fs.readFileSync('.github/workflows/regression.yml','utf8');
 const dry=checks.slice(checks.indexOf('\n  delivery:'),checks.indexOf('\n  firebase:'));
 assert.ok(dry.includes('Image delivery validation'));
 assert.ok(dry.includes('scripts/catalogue-cleanup.py worker'));
 assert.ok(dry.includes('tests/catalogue-public.test.cjs tests/catalogue-r2-delivery.test.cjs tests/catalogue-audit.test.cjs'));
 assert.match(checks,/needs: \[browser, firebase, delivery\]/);
 assert.ok(checks.includes('test "$DELIVERY_RESULT" = success'));
 assert.equal(fs.existsSync('.github/workflows/catalogue-production.yml'),false);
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
 assert.ok(workflow.indexOf('Require PR candidate to include current main')<workflow.indexOf('Require browser, Firebase and image delivery checks to pass'));
 const sw=fs.readFileSync('sw.js','utf8');
 assert.match(sw,/const CACHE = 'hatri-v[1-9]\d*-catalogue-delivery';/);
});

test('standalone admin changes do not require production API deployment',()=>{
 const admin=['cloudflare/admin/worker.mjs','cloudflare/admin/ui.mjs','cloudflare/admin/schema.sql','cloudflare/admin/wrangler.example.toml'];
 for(const path of admin){
  assert.equal(backendInput(path),false,path);
  assert.equal(imageInput(path),false,path);
 }
 assert.equal(plan({...defaults,imageChanges:admin,publishedChanges:admin}).reuse,true);
 // Reproduce the merged PR's complete changed-path set. Package changes
 // still trigger image verification; they do not require API deployment.
 const merged=['.gitignore','HATRI_RULEBOOK.md',...admin,'docs/HATRI_ADMIN.md','package.json','tests/hatri-admin.test.cjs','tests/regression.cjs'];
 assert.equal(plan({...defaults,imageChanges:merged,publishedChanges:merged}).reuse,false);
 for(const path of ['cloudflare/admin/new-module.mjs','cloudflare/admin/schema.sql.bak','cloudflare/admin-other/worker.mjs','cloudflare/worker.mjs','cloudflare/migrations/0013.sql','functions/index.cjs','firestore.rules']){
  assert.equal(backendInput(path),true,path);
  assert.throws(()=>plan({...defaults,publishedChanges:[...admin,path]}),/verified manual deployment/);
 }
 assert.throws(()=>plan({...defaults,publishedChanges:null}),/verified manual deployment/);
});
test('the isolated admin is not imported by either public Worker or staged into Pages',()=>{
 for(const path of ['cloudflare/worker.mjs','cloudflare/catalogue-public.mjs','cloudflare/catalogue-images.mjs','cloudflare/explore.mjs','cloudflare/media.mjs','cloudflare/ingredient-photo.mjs','scripts/stage-site.cjs']){
  assert.doesNotMatch(fs.readFileSync(path,'utf8'),/['"][^'"\n]*admin\/(?:worker|ui|schema|wrangler)/,path);
 }
});

test('staging rewrite executes against real source and admits only the isolated preview origin',()=>{
 const vm=require('node:vm');
 const workflow=fs.readFileSync('.github/workflows/hatri-staging.yml','utf8');
 const start=workflow.indexOf("          const fs = require('node:fs');");
 const end=workflow.indexOf("          fs.writeFileSync('cloudflare/production-release.json'",start);
 assert.ok(start>=0&&end>start);
 const written=new Map();
 vm.runInNewContext(workflow.slice(start,end),{require(name){
   assert.equal(name,'node:fs');
   return {readFileSync(file,encoding){return written.get(file)??fs.readFileSync(file,encoding);},writeFileSync(file,source){written.set(file,source);}};
 }});
 const preview='https://hatri-staging.kinjangid09.workers.dev';
 for(const file of ['src/account/auth.js','src/account/recipe-reels.js','src/account/recipe-comments.js','index.html','cloudflare/site-origins.mjs']){
   const source=written.get(file);assert.ok(source,file);
   assert.ok(source.includes(JSON.stringify([preview])),file);
   assert.doesNotMatch(source,/https:\/\/(?:kinn-j\.github\.io|(?:(?:www|android)\.)?hatri\.app)/,file);
 }
 for(const file of ['src/account/auth.js','src/state/preferences.js','src/ui/catalogue-preview.js','src/account/recipe-reels.js','src/account/recipe-explore.js','src/account/recipe-comments.js','scripts/stage-site.cjs','index.html']){
   assert.ok(written.get(file).includes(preview),file);
   assert.doesNotMatch(written.get(file),/https:\/\/hatri-api\.kinjangid09\.workers\.dev/,file);
 }
});

test('Admin deployment runs owner authorization and editorial/moderation regressions before resource writes',()=>{
 const workflow=fs.readFileSync('.github/workflows/deploy-hatri-admin.yml','utf8');
 const testStep=workflow.indexOf('run: node --test tests/hatri-admin.test.cjs');
 assert.ok(testStep>0);
 assert.ok(testStep<workflow.indexOf('Verify production resources, add isolated schema and prepare Worker config'));
 assert.ok(testStep<workflow.indexOf('npx --yes wrangler@4 deploy'));
});

test('automatic backend admits explicit API source and hash-reviewed additive DDL only',()=>{
 const {additiveSQL,approvedMigrations,classify}=require('../scripts/production-backend.cjs');
 const crypto=require('node:crypto');
 const file='cloudflare/migrations/0018_example.sql',sql='CREATE TABLE hatri_example (id INTEGER PRIMARY KEY);\nALTER TABLE hatri_example ADD COLUMN label TEXT;\nCREATE INDEX hatri_example_label ON hatri_example(label);';
 assert.equal(additiveSQL(sql),3);
 const manifest=[{file,sha256:crypto.createHash('sha256').update(sql).digest('hex')}];
 const approved=approvedMigrations(manifest,()=>sql);
 assert.equal(classify(['index.html'],approved),false);
 assert.equal(classify(['src/account/community-text.js'],approved),true,'a policy change alone must deploy the Worker');
 assert.equal(classify(['src/account/recipe-comments.js'],approved),false);
 assert.equal(classify(['cloudflare/worker.mjs',file],approved),true);
 for(const p of ['cloudflare/migrations/0017_ios_community_review.sql','cloudflare/migrations/0019_unreviewed.sql','cloudflare/catalogue-versioned.sql','cloudflare/wrangler.example.toml','firebase.json','functions/index.js'])assert.throws(()=>classify([p],approved),/manual/);
 assert.throws(()=>approvedMigrations(manifest,()=>sql+' '),/hash/);
 for(const unsafe of ['DROP TABLE users;','DELETE FROM users;','ALTER TABLE users RENAME TO old;','ALTER TABLE users ADD COLUMN must TEXT NOT NULL;','CREATE UNIQUE INDEX ix ON users(id);','CREATE TABLE copy AS SELECT * FROM users;','CREATE TRIGGER t AFTER DELETE ON users BEGIN SELECT 1; END;','CREATE TABLE ok (id INTEGER); DELETE FROM users;'])assert.throws(()=>additiveSQL(unsafe));
});
test('automatic version upload inherits every existing binding without revealing secrets and rejects unexpected runtime',()=>{
 const {activeId,bindingSignature,uploadMetadata}=require('../scripts/production-backend.cjs');
 const db='8391df2d-37f5-471c-88f7-743d2a4d87e9';const bindings=[{name:'DB',type:'d1',database_id:db},{name:'MEDIA',type:'r2_bucket',bucket_name:'hatri-media'},{name:'TOKEN',type:'secret_text',text:'never-copy'},{name:'PRODUCTION_ERASURE',type:'plain_text',text:'0'}];
 const sig=bindingSignature(bindings);const meta=uploadMetadata({resources:{script_runtime:{compatibility_date:'2026-01-01',compatibility_flags:[]}}},sig,'abc');
 assert.equal(meta.bindings.length,4);assert.ok(meta.bindings.every(b=>b.type==='inherit'));assert.doesNotMatch(JSON.stringify(meta),/never-copy|hatri-media/);
 assert.throws(()=>bindingSignature(bindings.filter(b=>b.name!=='DB')),/mismatch/);
 assert.throws(()=>bindingSignature([...bindings,{name:'EXTRA',type:'service'}]),/Unknown/);
 assert.throws(()=>uploadMetadata({resources:{script_runtime:{compatibility_date:'2026-01-01',exports:{Admin:{}}}}},sig,'abc'),/Unsupported/);
 const id='01234567-1234-1234-1234-012345678901';assert.equal(activeId({deployments:[{versions:[{version_id:id,percentage:100}]}]}),id);assert.throws(()=>activeId({deployments:[{versions:[{version_id:id,percentage:50}]}]}));
});
test('backend deployment stays behind exact main regression and gates Pages',()=>{
 const pages=fs.readFileSync('.github/workflows/publish-pages.yml','utf8');
 assert.match(pages,/environment: hatri-production-backend/);
 assert.ok(pages.indexOf('Require successful regression on exact main commit')<pages.indexOf('Deploy and verify eligible private backend changes'));
 assert.ok(pages.indexOf('Deploy and verify eligible private backend changes')<pages.indexOf('Plan release from audited live revisions'));
 assert.match(pages,/steps\.backend\.outputs\.verified == 'true'/);
 assert.match(pages,/secrets\.HATRI_PRODUCTION_CLOUDFLARE_TOKEN/);
 assert.doesNotMatch(fs.readFileSync('.github/workflows/regression.yml','utf8'),/HATRI_PRODUCTION_CLOUDFLARE_TOKEN/);
});

test('production migrations resolve the DB binding and retain the approved isolated ledger',()=>{
 const {migrationCommand,approvedMigrations}=require('../scripts/production-backend.cjs');
 const config='/tmp/hatri-migrations-test/wrangler.json';
 const {configuration,args}=migrationCommand(config);
 assert.deepEqual(configuration.d1_databases,[{
  binding:'DB',database_name:'hatri-db',database_id:'8391df2d-37f5-471c-88f7-743d2a4d87e9',
  migrations_dir:'.',migrations_table:'hatri_automated_migrations'
 }]);
 assert.deepEqual(args,['--yes','wrangler@4','d1','migrations','apply','DB','--remote','--config',config]);
 const approved=approvedMigrations(JSON.parse(fs.readFileSync('scripts/production-migrations.json','utf8')));
 assert.ok(approved.has('cloudflare/migrations/0018_daily_usage.sql'));
});

test('only the verified Pages 97 upload may precede a fresh release when latest is inactive',async()=>{
 const {verifyInheritanceSource}=require('../scripts/production-backend.cjs');
 const old='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
 const resources={bindings:[{name:'DB',type:'d1'}],script_runtime:{compatibility_date:'2026-01-01'}};
 const draft={id,resources,annotations:{'workers/message':'Hatri exact main a5bb005072e0242f87edcf9189bc9927c7dc94d5'}};
 const check=(latest,details,paths=['cloudflare/migrations/0018_daily_usage.sql'])=>verifyInheritanceSource(async route=>{
  if(route.endsWith('/versions'))return {items:[{id:latest}]};
  assert.ok(route.endsWith('/versions/'+id));
  return details;
 },old,{resources},paths);
 await check(old);
 await check(id,draft);
 await assert.rejects(check(id,draft,[]),/reconcile manually/);
 for(const patch of [{id:old},{annotations:{}},{resources:{...resources,bindings:[]}},{resources:{...resources,script_runtime:{}}}]){
  await assert.rejects(check(id,{...draft,...patch}),/reconcile manually/);
 }
 await assert.rejects(check(''),/reconcile manually/);
});
