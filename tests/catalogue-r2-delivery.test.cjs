const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
test('catalogue delivery is gated, read-only, typed, and has a bundled fallback',async()=>{
  const {catalogueImageResponse:serve}=await import('../cloudflare/catalogue-images.mjs');
  const bytes=Buffer.from('test image bytes'), sha256=createHash('sha256').update(bytes).digest('hex');
  const entries={'images/test.webp':{sha256,bytes:bytes.length}};
  let reads=0,fallbacks=0, key;
  const env={CATALOGUE_IMAGES:'1',CATALOGUE:{get:async k=>{reads++;key=k;return {size:bytes.length,body:new Response(bytes).body};}},ASSETS:{fetch:async()=>{fallbacks++;return new Response('bundled');}}};
  const req=(path='/images/test.webp?v=123',method='GET')=>new Request('https://example.test'+path,{method,headers:{'Cache-Control':'no-cache'}});
  assert.equal(await serve(req(),{},entries,null),null);
  assert.equal(await serve(req('/community/reels'),env,entries,null),null);
  const res=await serve(req(),env,entries,null);
  assert.equal(res.headers.get('X-Hatri-Image-Source'),'r2');
  assert.equal(res.headers.get('Content-Type'),'image/webp');
  assert.equal(res.headers.get('ETag'),'"'+sha256+'"');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),bytes);
  assert.equal(key,'catalogue/sha256/'+sha256+'.webp');
  const head=await serve(req('/images/test.webp','HEAD'),env,entries,null);
  assert.equal(head.headers.get('Content-Length'),String(bytes.length));
  assert.equal(await head.text(),'');
  assert.equal((await serve(req('/images/test.webp','POST'),env,entries,null)).status,405);
  assert.equal(await (await serve(req('/images/photos.json'),env,entries,null)).text(),'bundled');
  assert.equal(reads,2);
  env.CATALOGUE.get=async()=>null;
  assert.equal(await (await serve(req(),env,entries,null)).text(),'bundled');
  env.CATALOGUE.get=async()=>({size:0});
  assert.equal(await (await serve(req(),env,entries,null)).text(),'bundled');
  assert.equal(fallbacks,3);
});

test('strict live audit rejects fallback and reports the actual failure reason',async()=>{
 const {catalogueImageResponse:serve}=await import('../cloudflare/catalogue-images.mjs');
 const entries={'images/test.webp':{sha256:'a'.repeat(64),bytes:4}};
 let fallbackPath;
 const env={CATALOGUE_IMAGES:'1',CATALOGUE_FALLBACK_PREFIX:'1',CATALOGUE:{get:async()=>null},ASSETS:{fetch:async req=>{fallbackPath=new URL(req.url).pathname;return new Response('safe');}}};
 const audit=new Request('https://example.test/images/test.webp?catalogue-audit=1',{headers:{'Cache-Control':'no-cache'}});
 const normal=new Request('https://example.test/images/test.webp?v=1');
 const missing=await serve(audit,env,entries,null);
 assert.equal(missing.status,503);
 assert.equal(missing.headers.get('X-Hatri-Image-Reason'),'object_missing');
 assert.equal(fallbackPath,undefined);
 const fallback=await serve(normal,env,entries,null);
 assert.equal(await fallback.text(),'safe');
 assert.equal(fallbackPath,'/__bundled_catalogue/images/test.webp');
 assert.equal(fallback.headers.get('Cache-Control'),'no-store');
 env.CATALOGUE.get=async()=>{throw Error('unavailable');};
 assert.equal((await serve(audit,env,entries,null)).headers.get('X-Hatri-Image-Reason'),'r2_read_failed');
 delete env.CATALOGUE;
 assert.equal((await serve(audit,env,entries,null)).headers.get('X-Hatri-Image-Reason'),'binding_missing');
});

test('browse thumbnail uses a distinct immutable key and enforces its size',async()=>{
 const {catalogueImageResponse:serve}=await import('../cloudflare/catalogue-images.mjs');
 const bytes=Buffer.from('thumbnail fixture'),sha256=createHash('sha256').update(bytes).digest('hex');
 const entries={'images/test.webp':{sha256:'a'.repeat(64),bytes:99999,thumbnail:{sha256,bytes:bytes.length}}};
 let key;
 const env={CATALOGUE_IMAGES:'1',CATALOGUE:{get:async k=>{key=k;return {size:bytes.length,body:new Response(bytes).body}}}};
 const response=await serve(new Request('https://example.test/images/test.webp?thumb=1'),env,entries,null);
 assert.equal(response.status,200);
 assert.equal(key,'catalogue/thumb-v1/'+sha256+'.webp');
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
 const missing=await serve(new Request('https://example.test/images/test.webp?thumb=1&catalogue-audit=1',{headers:{'Cache-Control':'no-cache'}}),env,{'images/test.webp':{sha256,bytes:bytes.length}},null);
 assert.equal(missing.status,503);
 assert.equal(missing.headers.get('X-Hatri-Image-Reason'),'thumbnail_missing');
});

test('detail photos use the separate bounded WebP object, never the large original',async()=>{
 const {catalogueImageResponse:serve}=await import('../cloudflare/catalogue-images.mjs');
 const bytes=Buffer.from('detail fixture'),sha256=createHash('sha256').update(bytes).digest('hex');
 const entries={'images/test.png':{sha256:'b'.repeat(64),bytes:1000000,detail:{sha256,bytes:bytes.length}}};
 let key;
 const env={CATALOGUE_IMAGES:'1',CATALOGUE:{get:async k=>{key=k;return {size:bytes.length,body:new Response(bytes).body}}}};
 const response=await serve(new Request('https://example.test/images/test.png?thumb=2'),env,entries,null);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('Content-Type'),'image/webp');
 assert.equal(key,'catalogue/thumb-v1/'+sha256+'.webp');
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
});
