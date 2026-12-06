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
