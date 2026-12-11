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
