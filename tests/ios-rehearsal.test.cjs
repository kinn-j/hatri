const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {prepare,firebaseConfig,verifyResources,verifyPackage,writeSecrets,catalogueSnapshot,API,ORIGIN,BUNDLE,WORKER,MEDIA}=require('../scripts/ios-rehearsal.cjs');
const {verifyIOSRelease}=require('../scripts/verify-ios-release.cjs');
const config={apiKey:'AIza'+'A'.repeat(35),authDomain:'hatri-rehearsal-test.firebaseapp.com',projectId:'hatri-rehearsal-test',appId:'1:123456789:web:abcdef',messagingSenderId:'123456789'};
const env={HATRI_IOS_REHEARSAL_ISOLATED:'1',HATRI_IOS_REHEARSAL_FIREBASE_CONFIG:JSON.stringify(config),HATRI_GOOGLE_IOS_CLIENT_ID:'123456789-test.apps.googleusercontent.com',HATRI_IOS_REHEARSAL_DB_ID:'11111111-2222-3333-4444-555555555555',APPLE_TEAM_ID:'ABCDEFGHIJ',APPLE_KEY_ID:'123456789A',HATRI_IOS_REHEARSAL_CATALOGUE_SNAPSHOT:'a'.repeat(64)};
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-ios-rehearsal-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const file of ['cloudflare/worker.mjs','cloudflare/apple-revocation.mjs','cloudflare/site-origins.mjs','src/account/auth.js','src/account/community-text.js','src/state/preferences.js','src/ui/catalogue-preview.js','src/account/recipe-reels.js','src/account/recipe-explore.js','src/account/recipe-comments.js','scripts/stage-site.cjs','index.html','capacitor.config.json','ios/App/App.xcodeproj/project.pbxproj']){
  const dest=path.join(root,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(file,dest);
 }
 return root;
}
test('rehearsal rejects production, malformed or mixed Firebase identity and missing explicit isolation',t=>{
 for(const bad of [{projectId:'hatri-5b44d'},{messagingSenderId:'253486795611'},{apiKey:'AIzaSyAWl1eHaT9tbHqGWvfve4OkoVYJFEo2Se4'},{authDomain:'hatri-5b44d.firebaseapp.com'},{appId:'1:253486795611:web:abc'},{storageBucket:'hatri-5b44d.appspot.com'}])assert.throws(()=>firebaseConfig(JSON.stringify({...config,...bad})));
 const root=fixture(t);
 assert.throws(()=>prepare(root,'backend',{...env,HATRI_IOS_REHEARSAL_ISOLATED:'0'}),/Confirm dedicated/);
 assert.throws(()=>prepare(root,'native',{...env,HATRI_GOOGLE_IOS_CLIENT_ID:'253486795611-live.apps.googleusercontent.com'}),/Google iOS client/);
 assert.throws(()=>prepare(root,'backend',{...env,HATRI_IOS_REHEARSAL_DB_ID:'349f65a0-9e80-49aa-979d-8ebbb2b309a9'}),/Dedicated rehearsal database/);
});
test('protected environment configuration is resolved in the consuming steps, never at job scope',()=>{
 function job(file) {
  const source=fs.readFileSync('.github/workflows/'+file,'utf8').split(/^  ios-rehearsal:\s*$/m)[1];
  assert.ok(source,file);
  const body=source.split(/^  [\w-]+:\s*$/m)[0];
  const [header,steps]=body.split(/^    steps:\s*$/m);
  assert.match(header,/^    environment: ios-rehearsal$/m);
  assert.match(header,/github.ref == 'refs\/heads\/main'/);
  assert.doesNotMatch(header,/vars\./);
  return name=>{
   const step=steps.split('      - name: '+name+'\n')[1];
   assert.ok(step,name);
   return step.split(/^      - /m)[0];
  };
 }
 function check(step,expected) {
  const block=step.split(/^        env:\s*$/m)[1]?.split(/^        run:/m)[0];
  assert.ok(block);
  for(const [key,variable] of Object.entries(expected)) {
   assert.ok(block.split('\n').includes('          '+key+': ${{ vars.'+variable+' }}'),key);
  }
 }
 const shared={HATRI_IOS_REHEARSAL_ISOLATED:'HATRI_IOS_REHEARSAL_ISOLATED',HATRI_IOS_REHEARSAL_FIREBASE_CONFIG:'HATRI_IOS_REHEARSAL_FIREBASE_CONFIG'};
 const backend=job('hatri-staging.yml');
 check(backend('Generate isolated Worker package'),{...shared,HATRI_IOS_REHEARSAL_DB_ID:'HATRI_IOS_REHEARSAL_DB_ID',APPLE_TEAM_ID:'HATRI_IOS_TEAM',APPLE_KEY_ID:'HATRI_REHEARSAL_APPLE_KEY_ID'});
 check(backend('Verify dedicated resources, migrate and deploy rehearsal only'),{HATRI_IOS_REHEARSAL_DB_ID:'HATRI_IOS_REHEARSAL_DB_ID'});
 const native=job('native-preview.yml');
 check(native('Prepare isolated rehearsal candidate'),{...shared,HATRI_GOOGLE_IOS_CLIENT_ID:'HATRI_GOOGLE_IOS_CLIENT_ID'});
});
test('blank protected configuration fails before editing files or querying Cloudflare and names only missing inputs',async t=>{
 const root=fixture(t);
 const file=path.join(root,'cloudflare/worker.mjs');
 const original=fs.readFileSync(file,'utf8');
 assert.throws(()=>prepare(root,'backend',{}),/Missing protected rehearsal configuration: HATRI_IOS_REHEARSAL_ISOLATED, HATRI_IOS_REHEARSAL_FIREBASE_CONFIG, HATRI_IOS_REHEARSAL_DB_ID, APPLE_TEAM_ID, APPLE_KEY_ID, HATRI_IOS_REHEARSAL_CATALOGUE_SNAPSHOT$/);
 assert.throws(()=>prepare(root,'native',{...env,HATRI_IOS_REHEARSAL_FIREBASE_CONFIG:'   ',HATRI_GOOGLE_IOS_CLIENT_ID:''}),/Missing protected rehearsal configuration: HATRI_IOS_REHEARSAL_FIREBASE_CONFIG, HATRI_GOOGLE_IOS_CLIENT_ID$/);
 assert.equal(fs.readFileSync(file,'utf8'),original);
 assert.equal(fs.existsSync(path.join(root,'wrangler.ios-rehearsal.json')),false);
 await assert.rejects(verifyResources({...env,HATRI_IOS_REHEARSAL_DB_ID:''},async()=>assert.fail('Must not query Cloudflare')),/Missing protected rehearsal configuration: HATRI_IOS_REHEARSAL_DB_ID$/);
});
test('backend template denies all production origins and uses a separate app, project and storage',async t=>{
 const root=fixture(t);prepare(root,'backend',env);
 const c=JSON.parse(fs.readFileSync(path.join(root,'wrangler.ios-rehearsal.json')));
 assert.equal(c.name,WORKER);assert.equal(c.vars.APPLE_CLIENT_ID,BUNDLE);assert.equal(c.vars.EXPLORE_CATALOGUE_SNAPSHOT,env.HATRI_IOS_REHEARSAL_CATALOGUE_SNAPSHOT);
 assert.equal(c.d1_databases[0].database_name,WORKER);assert.equal(c.r2_buckets[0].bucket_name,MEDIA);
 assert.equal(c.vars.FIREBASE_WEB_API_KEY,config.apiKey);assert.equal(c.vars.PRIVATE_PREFERENCES_PILOT,'0');
 const origins=await import('file://'+path.join(root,'cloudflare/site-origins.mjs'));
 assert.equal(origins.isHatriCommunityOrigin(ORIGIN,c.vars),true);
 for(const origin of ['https://hatri.app','https://www.hatri.app','https://kinn-j.github.io','https://android.hatri.app','capacitor://android.hatri.app'])assert.equal(origins.isHatriOrigin(origin,c.vars),false,origin);
 assert.match(fs.readFileSync(path.join(root,'cloudflare/worker.mjs'),'utf8'),/const PROJECT = "hatri-rehearsal-test"/);
 const apple=await import('file://'+path.join(root,'cloudflare/apple-revocation.mjs'));
 const appleEnv={...c.vars,APPLE_PRIVATE_KEY:'BEGIN PRIVATE KEY'};
 assert.equal(apple.appleRevocationConfigured(appleEnv),true);
 assert.equal(apple.appleRevocationConfigured({...appleEnv,APPLE_CLIENT_ID:'app.hatri.mobile'}),false);
});
test('rehearsal configures instant community sharing without a reviewer',t=>{
 const root=fixture(t);
 prepare(root,'backend',{...env,HATRI_REHEARSAL_REVIEWER_UID:'obsolete-reviewer'});
 const {vars}=JSON.parse(fs.readFileSync(path.join(root,'wrangler.ios-rehearsal.json'),'utf8'));
 assert.equal(vars.REHEARSAL_INSTANT_PHOTOS,'1');
 assert.equal(vars.REHEARSAL_REVIEWER_SHA256,undefined);
 assert.equal(vars.PRODUCTION_COMMUNITY_REVIEW,'1');
 assert.equal(vars.PRODUCTION_COMMUNITY_BLOCKING,'1');
});
test('native template isolates OAuth, app identity, API and exact local hostname; packaged verifier fails closed',t=>{
 const root=fixture(t);prepare(root,'native',env);
 const c=JSON.parse(fs.readFileSync(path.join(root,'capacitor.config.json')));
 assert.equal(c.appId,BUNDLE);assert.equal(c.server.hostname,'ios-rehearsal.hatri.app');
 const auth=fs.readFileSync(path.join(root,'src/account/auth.js'),'utf8');
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const explore=fs.readFileSync(path.join(root,'src/account/recipe-explore.js'),'utf8');
 assert.ok(explore.includes(API+'/community/explore')&&!explore.includes('hatri-api.kinjangid09.workers.dev'));
 assert.doesNotMatch(explore,/const rehearsalEmptyFeed=null;/);
 assert.ok(explore.includes('This test version uses a separate feed.')&&explore.includes('इस टेस्ट संस्करण की फ़ीड अलग है।'));
 assert.ok(explore.includes('You have not posted any photos yet.')&&explore.includes('Awaiting moderation'));
 assert.ok(auth.includes(config.projectId)&&auth.includes(API));
 assert.ok(auth.includes("location.hostname === 'ios-rehearsal.hatri.app'"));
 assert.ok(!auth.includes('hatri-5b44d')&&!auth.includes('hatri-api.kinjangid09.workers.dev'));
 assert.match(fs.readFileSync(path.join(root,'ios/App/App.xcodeproj/project.pbxproj'),'utf8'),/PRODUCT_BUNDLE_IDENTIFIER = app\.hatri\.mobile\.rehearsal;/);
 fs.mkdirSync(path.join(root,'.native-dist'));
 fs.writeFileSync(path.join(root,'.native-dist/index.html'),html);fs.writeFileSync(path.join(root,'.native-dist/auth.js'),auth);
 verifyPackage(root,env);
 fs.appendFileSync(path.join(root,'.native-dist/auth.js'),'hatri-5b44d');
 assert.throws(()=>verifyPackage(root,env),/Production backend or Firebase identifier/);
});
test('Cloudflare resource check rejects any mismatched database before migration',async()=>{
 const cf={...env,CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'mock'};
 const response=result=>new Response(JSON.stringify({success:true,result}));
 await assert.rejects(verifyResources(cf,async()=>response({name:'hatri-db',uuid:env.HATRI_IOS_REHEARSAL_DB_ID})),/name\/ID mismatch/);
 await verifyResources(cf,async url=>response(url.includes('/d1/')?{name:WORKER,uuid:env.HATRI_IOS_REHEARSAL_DB_ID}:{name:MEDIA}));
});
test('rehearsal live gate targets only isolated API and does not weaken the production defaults',async()=>{
 let calls=0;
 const fetcher=async(url,options)=>{
  assert.ok(url.startsWith(API+'/'));assert.equal(options.headers.Origin,ORIGIN);calls++;
  const headers={'access-control-allow-origin':ORIGIN};
  if(url.endsWith('/community/explore/status')&&options.method==='GET')return Response.json({ready:true,format:3},{headers});
  if(url.endsWith('/community/explore')&&options.method==='GET')return Response.json({items:[],next:null},{headers});
  if(options.method==='GET')return new Response(JSON.stringify({enabled:{iosAuth:true,iosCommunity:true,erasure:true},legacy:{retired:true}}),{headers});
  return new Response(null,{status:204,headers:{...headers,'access-control-allow-methods':options.headers['Access-Control-Request-Method'],'access-control-allow-headers':options.headers['Access-Control-Request-Headers']}});
 };
 assert.equal(await verifyIOSRelease(fetcher,{rehearsal:true}),true);assert.equal(calls,13);
 await assert.rejects(verifyIOSRelease((url,options)=>url.endsWith('/community/explore/status')?Response.json({error:'explore_unavailable'},{status:503}):fetcher(url,options),{rehearsal:true}),/Explore data not ready/);
 await assert.rejects(verifyIOSRelease(async()=>new Response(null,{status:403})),/expected exact origin capacitor:\/\/android.hatri.app/);
});
test('all migrations apply to a fresh isolated database, including erasure and moderation',()=>{
 const result=spawnSync('python3',['-c',"import sqlite3,pathlib; db=sqlite3.connect(':memory:'); [db.executescript(p.read_text()) for p in sorted(pathlib.Path('cloudflare/migrations').glob('*.sql'))]; assert db.execute(\"select count(*) from sqlite_master where name='hatri_apple_revocations'\").fetchone()[0]==1"],{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
});

test('actual rehearsal package compiles from repository source without production identifiers',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-ios-package-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const files=spawnSync('git',['ls-files','-z'],{encoding:'utf8'});
 assert.equal(files.status,0,files.stderr);
 for(const file of files.stdout.split('\0').filter(Boolean)){
  const dest=path.join(root,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(file,dest);
 }
 fs.symlinkSync(path.resolve('node_modules'),path.join(root,'node_modules'),'junction');
 prepare(root,'native',env);
 const result=spawnSync(process.execPath,['scripts/build-native.cjs','--ios-candidate'],{cwd:root,encoding:'utf8',timeout:120000});
 assert.equal(result.status,0,result.stderr);
 verifyPackage(root,env);
});
test('rehearsal Apple secret fails closed and writes only the validated key to private file',t=>{
 const root=fixture(t),file=path.join(root,'secrets.json');
 assert.throws(()=>writeSecrets(file,{APPLE_PRIVATE_KEY:'DO NOT LOG'}),e=>e.message==='Invalid rehearsal Apple private key');
 assert.equal(fs.existsSync(file),false);
 const {privateKey}=require('node:crypto').generateKeyPairSync('ec',{namedCurve:'prime256v1',privateKeyEncoding:{format:'pem',type:'pkcs8'},publicKeyEncoding:{format:'pem',type:'spki'}});
 writeSecrets(file,{APPLE_PRIVATE_KEY:privateKey});
 assert.deepEqual(JSON.parse(fs.readFileSync(file)),{APPLE_PRIVATE_KEY:privateKey});
 if(process.platform!=='win32')assert.equal(fs.statSync(file).mode&0o777,0o600);
});

test('post-deploy gate waits for the new Worker, then validates its actual status and all preflights',async t=>{
 const root=fixture(t);
 fs.symlinkSync(path.resolve('functions'),path.join(root,'functions'),'junction');
 fs.symlinkSync(path.resolve('node_modules'),path.join(root,'node_modules'),'junction');
 for(const file of fs.readdirSync('cloudflare').filter(name=>name.endsWith('.mjs')||name==='catalogue-image-manifest.json')){
  fs.copyFileSync(path.join('cloudflare',file),path.join(root,'cloudflare',file));
 }
 prepare(root,'backend',env);
 const {vars}=JSON.parse(fs.readFileSync(path.join(root,'wrangler.ios-rehearsal.json')));
 const deployment=vars.HATRI_REHEARSAL_DEPLOYMENT;
 const worker=(await import('file://'+path.join(root,'cloudflare/worker.mjs'))).default;
 const schema=spawnSync('python3',['-c',`import sqlite3,pathlib,json
db=sqlite3.connect(':memory:')
for p in sorted(pathlib.Path('cloudflare/migrations').glob('*.sql')): db.executescript(p.read_text())
print(json.dumps([dict(name=r[0]) for r in db.execute('select name from sqlite_master')]))`],{encoding:'utf8'});
 assert.equal(schema.status,0,schema.stderr);
 const results=JSON.parse(schema.stdout);
 const runtime={...vars,APPLE_PRIVATE_KEY:'BEGIN PRIVATE KEY',MEDIA:{head(){},get(){},put(){},delete(){}},DB:{prepare(sql){return {
  async all(){if(sql.startsWith('PRAGMA table_info'))return {results:['recipe_mapped','caption','tags'].map(name=>({name}))};throw Error('Unexpected SQL: '+sql);},
  bind(...args){return {async all(){
   if(sql.startsWith('SELECT name FROM sqlite_master'))return {results:results.filter(row=>args.includes(row.name))};
   if(sql.startsWith('PRAGMA table_info'))return {results:['recipe_mapped','caption','tags'].map(name=>({name}))};
   if(sql.includes('FROM hatri_explore_posts p'))return {results:[]};
   throw Error('Unexpected SQL: '+sql);
  },async first(){if(sql.includes('catalog_v_recipes')&&args[0]===vars.EXPLORE_CATALOGUE_SNAPSHOT)return {name:'Dal'};throw Error('Unexpected SQL: '+sql);}}}
 }}}};
 const delays=[];let calls=0;
 const probe=async(url,options)=>{
  assert.ok(url.startsWith(API+'/'));assert.equal(options.headers.Origin,ORIGIN);
  calls++;
  if(calls===1)return new Response('Hello World!');
  if(calls===2)return new Response(null,{status:503});
  const response=await worker.fetch(new Request(url,options),calls===3?{...runtime,HATRI_REHEARSAL_DEPLOYMENT:'previous'}:runtime,{});
  if(calls===3)assert.equal(response.status,200);
  return response;
 };
 assert.equal(await verifyIOSRelease(probe,{rehearsal:true,deployment,sleep:async ms=>delays.push(ms)}),true);
 assert.deepEqual(delays,[1000,2000,4000]);assert.equal(calls,16);
 assert.match(fs.readFileSync('.github/workflows/hatri-staging.yml','utf8'),/node scripts\/verify-ios-release\.cjs --rehearsal --after-deploy/);
});
test('rehearsal propagation is bounded and never masks invalid current responses',async()=>{
 const deployment='11111111-2222-3333-4444-555555555555';
 const opts={rehearsal:true,deployment,sleep:async()=>{}};
 let calls=0;
 await assert.rejects(verifyIOSRelease(async()=>{calls++;return new Response('old')},opts),/refusing stale readiness/);
 assert.equal(calls,8);
 await assert.rejects(verifyIOSRelease(async()=>assert.fail(),{...opts,deployment:null}),/invalid rehearsal deployment marker/);
 const headers={'x-hatri-rehearsal':deployment,'access-control-allow-origin':'*'};
 await assert.rejects(verifyIOSRelease(async()=>new Response(null,{headers}),opts),/expected exact origin/);
 headers['access-control-allow-origin']=ORIGIN;
 await assert.rejects(verifyIOSRelease(async()=>Response.json({enabled:{iosAuth:false}},{headers}),opts),/release gate/);
 await assert.rejects(verifyIOSRelease(async()=>new Response(null,{status:403}),opts),/HTTP 403/);
});

test('rehearsal catalogue snapshot is exact-commit, checksum verified and pinned before deploy',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-rehearsal-catalogue-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const commit='b'.repeat(40),snapshot='a'.repeat(64);
 const write=(name,data)=>fs.writeFileSync(path.join(dir,name),typeof data==='string'?data:JSON.stringify(data));
 write('manifest.json',{snapshot,recipes:2});write('catalogue.json',{recipes:[{name:'Dal'},{name:'Rice'}]});write('catalogue-stage.sql','SELECT 1;');
 write('catalogue-normalized.sql','SELECT 2;');
 const sha256=Object.fromEntries(['manifest.json','catalogue.json','catalogue-stage.sql'].map(name=>[name,require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(dir,name))).digest('hex')]));
 write('validation-report.json',{commit,snapshot,packageIntegrity:true,sha256});
 write('normalized-verification.json',{snapshot,sqliteVerified:true,counts:{catalog_v_snapshots:1,catalog_v_recipes:2}});
 assert.equal(catalogueSnapshot(dir,commit),snapshot);
 assert.throws(()=>catalogueSnapshot(dir,'c'.repeat(40)),/exact-main/);
 write('catalogue.json','tampered');
 assert.throws(()=>catalogueSnapshot(dir,commit),/checksum mismatch/);
 const workflow=fs.readFileSync('.github/workflows/hatri-staging.yml','utf8').split(/^  ios-rehearsal:\s*$/m)[1];
 assert.match(workflow,/gh run download "\$RUN_ID" --name "hatri-catalogue-\$GITHUB_SHA"/);
 assert.ok(workflow.indexOf('ios-rehearsal.cjs resources')<workflow.indexOf('d1 execute hatri-ios-rehearsal'));
 assert.match(workflow,/STATE=\$\(python3 scripts\/verify-remote-d1\.py .*--ios-rehearsal --plan\)\s+if \[ "\$STATE" = absent \]; then/);
 assert.match(workflow,/--file "\$CATALOGUE_DIR\/ios-rehearsal.sql"\s+fi\s+python3 scripts\/verify-remote-d1.py "\$REPORT" --ios-rehearsal/);
 assert.doesNotMatch(workflow,/--file ".*catalogue-normalized.sql"/);
 assert.ok(workflow.lastIndexOf('verify-remote-d1.py')<workflow.indexOf('deploy --config wrangler.ios-rehearsal.json --secrets-file'));
});
