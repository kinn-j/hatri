const {test}=require('node:test');
const assert=require('node:assert/strict');
test('public catalogue Worker exposes only read-only image paths',async()=>{
 const {default:worker}=await import('../cloudflare/catalogue-public.mjs');
 for(const path of ['/health','/private/preferences','/community/reels','/']){
  assert.equal((await worker.fetch(new Request('https://example.test'+path),{CATALOGUE_IMAGES:'1'})).status,404);
 }
 assert.equal((await worker.fetch(new Request('https://example.test/images/test.webp',{method:'PUT'}),{})).status,405);
 const result=await worker.fetch(new Request('https://example.test/images/test.webp'),{CATALOGUE_IMAGES:'1',ASSETS:{fetch:async()=>new Response('fallback')}});
 assert.equal(result.headers.get('Access-Control-Allow-Origin'),'*');
 assert.equal(result.headers.get('X-Hatri-Image-Source'),'fallback');
});

test('readiness exposes only the exact release when the catalogue binding is available',async()=>{
 const {default:worker}=await import('../cloudflare/catalogue-public.mjs');
 const request=new Request('https://example.test/catalogue-ready');
 const revision='a'.repeat(40);
 for(const env of [{},{CATALOGUE_IMAGES:'1',CATALOGUE_RELEASE:revision},{CATALOGUE_IMAGES:'1',CATALOGUE:{},CATALOGUE_RELEASE:'bad'}]){
   assert.equal((await worker.fetch(request,env)).status,503);
 }
 const response=await worker.fetch(request,{CATALOGUE_IMAGES:'1',CATALOGUE:{},CATALOGUE_RELEASE:revision});
 assert.equal(response.status,200);
 assert.equal(response.headers.get('Cache-Control'),'no-store');
 assert.deepEqual(await response.json(),{revision});
});

test('long public caching requires a verified content revision; errors and audits are never cached',async()=>{
 const {publicImageCacheControl:policy}=await import('../cloudflare/catalogue-public.mjs');
 const sha='a'.repeat(64), entries={'images/test.webp':{sha256:sha}};
 const url='https://example.test/images/test.webp';
 const ok=new Response('bytes',{headers:{'X-Hatri-Image-Source':'r2'}});
 const req=query=>new Request(url+query);
 assert.equal(policy(req('?rev='+sha+'-v1&thumb=1'),ok,entries),'public, max-age=2592000, immutable');
 assert.equal(policy(req('?rev='+sha+'-v1&thumb=2'),ok,entries),'public, max-age=2592000, immutable');
 assert.equal(policy(req('?v=38'),ok,entries),'public, max-age=86400');
 assert.equal(policy(req('?rev='+'b'.repeat(64)+'-v1'),ok,entries),'public, max-age=86400');
 assert.equal(policy(req('?rev='+sha+'-v1&catalogue-audit=1'),ok,entries),'no-store');
 assert.equal(policy(req('?rev='+sha+'-v1&photo-retry=1'),ok,entries),'no-store');
 assert.equal(policy(req(''),new Response('fallback',{headers:{'X-Hatri-Image-Source':'fallback'}}),entries),'no-store');
 assert.equal(policy(req(''),new Response(null,{status:503}),entries),'no-store');
});
