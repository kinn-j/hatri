const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {verify,retry}=require('../scripts/audit-catalogue.cjs');
test('thumbnail audit requires exact bytes, source, CORS and correct query',async()=>{
 const bytes=Buffer.from('fixture'),sha256=createHash('sha256').update(bytes).digest('hex');
 const row={path:'images/recipe.webp',thumbnail:{bytes:bytes.length,sha256}};
 let calls=0;
 await retry(()=>verify(row,'https://example.test','1',{thumbnail:true,fetcher:async(url,options)=>{
  calls++;
  assert.equal(url.searchParams.get('thumb'),'1');
  assert.equal(options.headers.Origin,'https://kinn-j.github.io');
  if(calls===1)return new Response(null,{status:503});
  return new Response(bytes,{headers:{'Content-Type':'image/webp','X-Hatri-Image-Source':'r2','Access-Control-Allow-Origin':'*'}});
 }}),{pause:async()=>{}});
 assert.equal(calls,2);
 await assert.rejects(verify(row,'https://example.test','1',{thumbnail:true,fetcher:async()=>new Response('wrong',{headers:{'Content-Type':'image/webp','X-Hatri-Image-Source':'r2','Access-Control-Allow-Origin':'*'}})}),/expected=.*actual=/);
});
test('persistent audit error fails closed after bounded attempts',async()=>{
 let calls=0;
 await assert.rejects(retry(async()=>{calls++;throw Error('bad checksum')},{attempts:3,pause:async()=>{}}),/bad checksum/);
 assert.equal(calls,3);
});
