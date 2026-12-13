const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
test('isolated review requires exact receipt, path, digest and object bytes',async()=>{
  const {default:worker}=await import('../scripts/photo-intake-worker.mjs');
  const bytes=Buffer.from('test content');
  const digest=createHash('sha256').update(bytes).digest('hex');
  const row={path:'images/example.webp',sha256:digest,bytes:bytes.length,key:'catalogue/sha256/'+digest+'.webp'};
  const receipt='catalogue/review-v1/'+digest+'/example.webp.json';
  const objects=new Map([[receipt,Buffer.from(JSON.stringify(row))],[row.key,bytes]]);
  const env={CATALOGUE:{async get(key){
    const b=objects.get(key);return b?{size:b.length,text:async()=>b.toString(),arrayBuffer:async()=>Uint8Array.from(b).buffer}:null;
  }}};
  const request=(path,method='GET')=>worker.fetch(new Request('https://example.test/'+path,{method}),env);
  const path=row.path+'?rev='+digest+'-v1';
  let response=await request(path);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('X-Hatri-Image-Source'),'r2');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
  assert.equal((await request(path,'HEAD')).status,200);
  assert.equal((await request(path,'POST')).status,405);
  assert.equal((await request(row.path)).status,404);
  assert.equal((await request('images/other.webp?rev='+digest+'-v1')).status,404);
  objects.delete(receipt);
  assert.equal((await request(path)).status,404);
  objects.set(receipt,Buffer.from(JSON.stringify(row)));
  objects.set(row.key,Buffer.from('x'.repeat(bytes.length)));
  assert.equal((await request(path)).status,502);
});
