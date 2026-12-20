const {test}=require('node:test');
const assert=require('node:assert/strict');
test('Cloudflare foundation exposes only a read-only health check',async()=>{
  const {default:worker}=await import('../cloudflare/worker.mjs');
  let calls=0;
  const env={DB:{prepare(sql){calls++;assert.equal(sql,'SELECT 1 AS ok FROM catalogue_versions LIMIT 1');return {first:async()=>null};}}};
  for(const path of ['/recipes','/users','/admin','/']){
    assert.equal((await worker.fetch(new Request('https://example.test'+path),env)).status,404);
  }
  assert.equal((await worker.fetch(new Request('https://example.test/health',{method:'POST'}),env)).status,405);
  assert.equal(calls,0);
  const result=await worker.fetch(new Request('https://example.test/health'),env);
  assert.equal(result.status,200);
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.deepEqual(await result.json(),{ok:true,catalogueInitialized:false});
  assert.equal(calls,1);
  const failed=await worker.fetch(new Request('https://example.test/health'),{});
  assert.equal(failed.status,503);
  assert.deepEqual(await failed.json(),{ok:false});
});

test('D1 staging exporter preserves exact text and rejects duplicate or incomplete recipes',()=>{
  const {spawnSync}=require('node:child_process');
  const path=require('node:path');
  const python=process.platform==='win32'?'python':'python3';
  const script=path.join(__dirname,'../scripts/stage-d1-catalogue.py');
  const recipe={name:"Cook's dish",nameHi:"व्यंजन",diet:'vegetarian',categories:['Main'],regions:['North Indian'],amounts:['1 cup'],steps:['Cook.'],image:'images/test.webp'};
  const input={recipes:[recipe],ingredients:[{id:'salt',name:'Salt'}]};
  const run=data=>spawnSync(python,[script],{input:JSON.stringify(data),encoding:'utf8'});
  const good=run(input);assert.ifError(good.error);assert.equal(good.status,0,good.stderr);
  const manifest=JSON.parse(good.stdout);assert.equal(manifest.recipes,1);assert.equal(manifest.published,false);
  assert.equal(JSON.parse(run(input).stdout).snapshot,manifest.snapshot);
  assert.notEqual(run({...input,recipes:[recipe,recipe]}).status,0);
  assert.notEqual(run({...input,recipes:[{...recipe,steps:[]}]}).status,0);
});

test('migration package verification detects tampering and reports gaps without activating',()=>{
  const {spawnSync}=require('node:child_process');
  const path=require('node:path');
  const fs=require('node:fs');
  const os=require('node:os');
  const python=process.platform==='win32'?'python':'python3';
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-package-'));
  const run=(name,args=[],input)=>spawnSync(python,[path.join(__dirname,'../scripts',name),...args],{input,encoding:'utf8'});
  try {
    const recipe={name:"Cook's dish",nameHi:"व्यंजन",diet:'vegetarian',categories:['Main'],regions:['North Indian'],amounts:['1 cup'],steps:['Cook.'],image:'images/nonexistent-fixture.webp',pantry:['missing?'],required:['salt'],ingredientRows:[{line:'1 cup',ids:[]}]};
    const data={recipes:[recipe],ingredients:[{id:'salt',name:'Salt'}],pantryGroups:[['Basics',[['salt','Salt']]]]};
    const exported=run('stage-d1-catalogue.py',[dir],JSON.stringify(data));
    assert.ifError(exported.error);assert.equal(exported.status,0,exported.stderr);
    const verified=run('verify-d1-catalogue.py',[dir]);
    assert.ifError(verified.error);assert.equal(verified.status,0,verified.stderr);
    const report=JSON.parse(fs.readFileSync(path.join(dir,'validation-report.json'),'utf8'));
    assert.equal(report.packageIntegrity,true);assert.equal(report.sqliteRollback,true);
    assert.equal(report.activationReady,false);assert.equal(report.stagingRows,4);
    assert.ok(report.findingCounts.recipe_hindi);assert.ok(report.findingCounts.unresolved_ingredient);
    assert.ok(report.findingCounts.missing_image);
    fs.appendFileSync(path.join(dir,'catalogue-stage.sql'),'-- tampered');
    assert.notEqual(run('verify-d1-catalogue.py',[dir]).status,0);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('offline pantry dictionary covers the four audited labels',()=>{
  const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
  const context={HATRI_HINDI_CATALOG:{ingredients:{}}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/i18n/recipe-pantry-hindi.js'),'utf8'),context);
  for(const label of ['Sage','Collard greens (haak)','Fennel powder','Green chutney'])assert.match(context.HATRI_HINDI_CATALOG.ingredients[label],/\p{Script=Devanagari}/u);
});

test('versioned catalogue import preserves foreign keys, component links and rollback',()=>{
  const {spawnSync}=require('node:child_process');
  const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-normalized-'));
  const python=process.platform==='win32'?'python':'python3';
  const run=(name,input)=>spawnSync(python,[path.join(__dirname,'../scripts',name),dir],{encoding:'utf8',input});
  const base={nameHi:'व्यंजन',diet:'vegetarian',categories:['Snack'],regions:['North Indian'],amounts:['1 cup'],steps:['Cook.'],image:'images/test.webp',pantry:['salt?'],required:[],ingredientRows:[{line:'salt',ids:['salt']}]};
  try {
    const data={recipes:[{...base,name:'Samosa'},{...base,name:'Chaat',pantry:['samosa'],required:['samosa'],ingredientRows:[{line:'samosa',ids:['samosa'],componentRecipes:['Samosa']}]}],ingredients:[{id:'salt',name:'Salt'}]};
    const stage=run('stage-d1-catalogue.py',JSON.stringify(data));assert.equal(stage.status,0,stage.stderr);
    const result=run('normalize-d1-catalogue.py');assert.equal(result.status,0,result.stderr);
    const report=JSON.parse(fs.readFileSync(path.join(dir,'normalized-verification.json'),'utf8'));
    assert.equal(report.counts.catalog_v_recipes,2);assert.equal(report.counts.catalog_v_links,5);
    assert.equal(report.sqliteVerified,true);assert.equal(report.activationReady,false);
    assert.notEqual(run('normalize-d1-catalogue.py').status,0,'refuse overwrite');
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('catalogue preview defaults closed and uses bounded parameterized reads',async()=>{
  const {createWorker}=await import('../cloudflare/worker.mjs');
  const worker=createWorker(),snapshot='a'.repeat(64),calls=[];
  const request=(path,options)=>new Request('https://example.test/catalogue/'+path,options);
  assert.equal((await worker.fetch(request('manifest'),{})).status,503);
  const env={CATALOGUE_PREVIEW_SNAPSHOT:snapshot,DB:{prepare(sql){return {bind(...args){calls.push({sql,args});return {first:async()=>({manifest:JSON.stringify({manifest:{snapshot,published:false,recipes:1,ingredients:1},pantryGroups:[]})}),all:async()=>({results:[{id:'salt',payload:'{"id":"salt"}'}]})};}};}}};
  const manifest=await worker.fetch(request('manifest'),env);
  assert.equal(manifest.status,200);assert.equal((await manifest.json()).snapshot,snapshot);
  assert.equal((await worker.fetch(request('ingredients?snapshot='+snapshot),env)).status,200);
  assert.match(calls.at(-1).sql,/LIMIT 51/);assert.deepEqual(calls.at(-1).args,[snapshot,'']);
  const before=calls.length;
  assert.equal((await worker.fetch(request('ingredients?snapshot='+'b'.repeat(64)),env)).status,409);
  assert.equal((await worker.fetch(request('manifest',{method:'POST'}),env)).status,405);
  assert.equal((await worker.fetch(request('manifest',{headers:{Origin:'https://evil.test'}}),env)).status,403);
  assert.equal(calls.length,before);
  assert.equal((await worker.fetch(request('manifest'),{CATALOGUE_PREVIEW_SNAPSHOT:snapshot})).status,503);
});
test('catalogue client validates snapshot and falls back without mutating live state',async()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
  const context={crypto:crypto.webcrypto,TextEncoder,AbortSignal,fetch:async()=>{throw Error('offline')}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/ui/catalogue-preview.js'),'utf8'),context);
  const client=context.HatriCataloguePreview.create();
  assert.equal((await client.sync()).status,'bundled_fallback');
  const recipe={name:'Test'},ingredient={id:'salt'},groups=[];
  const records=[['ingredient','salt',JSON.stringify(ingredient)],['metadata','pantryGroups','[]'],['recipe','Test',JSON.stringify(recipe)]];
  const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
  const snapshot=hash(JSON.stringify(records));
  let calls=0,bad=false;
  const online=context.HatriCataloguePreview.create(async(url,options)=>{
    calls++;assert.equal(options.credentials,'omit');
    if(url.endsWith('/manifest'))return Response.json({format:1,preview:true,snapshot,recipes:1,ingredients:1,pantryGroups:groups});
    const items=url.includes('/recipes?')?[{id:hash('Test'),value:bad?{name:'Wrong'}:recipe}]:[{id:'salt',value:ingredient}];
    return Response.json({snapshot,items,next:null});
  });
  assert.equal((await online.sync()).status,'verified');assert.equal(calls,3);
  assert.equal((await online.sync()).status,'verified');assert.equal(calls,4);
  const broken=context.HatriCataloguePreview.create(async()=>Response.json({format:1,preview:true,snapshot,recipes:0,ingredients:1,pantryGroups:[]}));
  assert.equal((await broken.sync()).status,'bundled_fallback');
});

test('persistent catalogue fallback rejects corrupt cache and tolerates storage denial',async()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
  const context={crypto:crypto.webcrypto,TextEncoder,AbortSignal,fetch:async()=>{throw Error('offline')}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/ui/catalogue-preview.js'),'utf8'),context);
  for(const store of [{read:async()=>{throw Error('denied')}},{read:async()=>({manifest:{snapshot:'bad'}})}])assert.equal((await context.HatriCataloguePreview.create(undefined,store).sync()).status,'bundled_fallback');
});

test('live recipe detail pilot rejects any mismatch and detached records cannot alter cache',async()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
  const ctx={crypto:crypto.webcrypto,TextEncoder,AbortSignal,fetch:async()=>{throw Error('offline')}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/ui/catalogue-preview.js'),'utf8'),ctx);
  const api=ctx.HatriCataloguePreview,measured={serves:2,amounts:{en:['salt'],hi:['नमक']}},steps=['Cook.'];
  assert.equal(api.matchesDetails({measured,steps},measured,steps),true);
  assert.equal(api.matchesDetails({measured,steps:['Different']},measured,steps),false);
  assert.equal(api.matchesDetails({measured:{...measured,serves:4},steps},measured,steps),false);
  assert.equal(api.create().getVerifiedRecipes(),null);
});

test('full catalogue activation rejects metadata, recipe and ingredient drift atomically',()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const ctx={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/ui/catalogue-preview.js'),'utf8'),ctx);
  const prepare=ctx.HatriCataloguePreview.prepareCatalogue;
  const local={recipes:[{name:'A',required:['salt'],categories:['Main'],regions:['North Indian']},{name:'B'}],ingredients:[{id:'salt',name:'Salt'}],pantryGroups:[['Basics',[['salt','Salt']]]]};
  const copy=()=>JSON.parse(JSON.stringify(local));
  const reordered=copy();reordered.recipes.reverse();
  assert.equal(prepare(reordered,local).recipes.size,2);
  for(const mutate of [r=>r.recipes[0].required.push('oil'),r=>r.ingredients[0].name='Sugar',r=>r.pantryGroups=[],r=>r.recipes[1].name='A',r=>r.recipes.pop()]){
    const changed=copy();mutate(changed);assert.throws(()=>prepare(changed,local));
  }
});

test('default rollout activates verified cache before network and never switches active session',async()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const ctx={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/ui/catalogue-preview.js'),'utf8'),ctx);
  const api=ctx.HatriCataloguePreview,events=[];
  const client={loadCache:async()=>({status:'cached_preview',snapshot:'old'}),sync:async()=>{events.push('network');return {status:'verified',snapshot:'new'}},getVerifiedCatalogue:()=>({})};
  const result=await api.rollout(client,()=>{events.push('activate');return 1351;},{shouldCheck:()=>true});
  assert.deepEqual(events,['activate','network']);assert.equal(result.source,'cached_preview');
  events.length=0;
  assert.equal((await api.rollout(client,()=>1,{shouldCheck:()=>false})).status,'active');
  assert.deepEqual(events,[]);
  const unavailable={loadCache:async()=>({status:'bundled_fallback'}),sync:async()=>({status:'bundled_fallback'})};
  assert.equal((await api.rollout(unavailable,()=>{throw Error('must not activate')},{force:true})).status,'bundled_fallback');
  assert.equal((await api.rollout(client,()=>{throw Error('parity mismatch')},{force:true})).status,'bundled_fallback');
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  assert.equal(api.claimCheck(storage,1000000),true);
  assert.equal(api.claimCheck(storage,1000001),false);
  assert.equal(api.claimCheck(storage,1000000+6*60*60*1000),true);
  assert.equal(api.claimCheck({getItem(){throw Error('denied')}},1000000),false);
});


test('production Worker builds as one self-contained ES module with its trusted media parser',()=>{
  const path=require('node:path'),esbuild=require('esbuild');
  const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'../cloudflare/worker.mjs')],bundle:true,platform:'browser',format:'esm',target:'es2022',write:false,metafile:true});
  assert.equal(result.outputFiles.length,1);
  assert.ok(result.outputFiles[0].text.includes('mediaResponse'));
  assert.equal(Object.values(result.metafile.outputs)[0].imports.length,0);
});


test('fresh launch release defaults to legacy and requires all live prerequisites',async()=>{
 const {releaseMode,releaseMetas,verifyLaunch,checkLive}=require('../scripts/launch-release.cjs');
 const config=require('../cloudflare/production-release.json');
 assert.equal(releaseMode(config),config.mode);
 assert.equal(releaseMetas({mode:'legacy'}),'');
 for(const bad of [{},{mode:'unknown'},{mode:'cloudflare',extra:true},null])assert.throws(()=>releaseMode(bad));
 const flags=releaseMetas({mode:'cloudflare'});
 for(const name of ['hatri-kitchen-backend','hatri-discussions-backend','hatri-activity-backend','hatri-media-backend'])assert.ok(flags.includes(name));
 assert.ok(!flags.includes('hatri-account-deletion'));
 assert.ok(releaseMetas({mode:'cloudflare-erasure'}).includes('hatri-account-deletion'));
 const ready={schema:{kitchen:true,discussions:true,activity:true,media:true},enabled:{kitchen:true,discussions:true,activity:true,media:true,erasure:false},bindings:{media:true},legacy:{pilotDisabled:true,retired:false}};
 assert.equal(verifyLaunch(ready,'cloudflare'),true);
 for(const group of ['schema','enabled','bindings','legacy']){
   const key=group==='legacy'?'pilotDisabled':group==='schema'||group==='enabled'?'activity':'media';
   assert.throws(()=>verifyLaunch({...ready,[group]:{...ready[group],[key]:false}},'cloudflare'),/prerequisites missing/);
 }
 assert.throws(()=>verifyLaunch(ready,'cloudflare-erasure'),/legacy.retired/);
 const erased={...ready,schema:{...ready.schema,explore:true},enabled:{...ready.enabled,erasure:true},legacy:{...ready.legacy,retired:true}};
 assert.equal(verifyLaunch(erased,'cloudflare-erasure'),true);
 assert.throws(()=>verifyLaunch({...erased,schema:{...erased.schema,explore:false}},'cloudflare-erasure'),/schema.explore/);
 assert.throws(()=>verifyLaunch({...erased,schema:ready.schema},'cloudflare-erasure'),/schema.explore/);
 assert.throws(()=>verifyLaunch(erased,'cloudflare'),/enabled.erasure/);
 assert.equal(await checkLive('cloudflare',async(url,options)=>{assert.equal(url,'https://hatri-api.kinjangid09.workers.dev/launch/status');assert.equal(options.redirect,'error');return {status:200,json:async()=>ready};}),true);
 await assert.rejects(checkLive('cloudflare',async()=>({status:503})),/HTTP 503/);
});
