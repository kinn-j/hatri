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
