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
