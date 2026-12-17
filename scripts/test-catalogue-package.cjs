// Run real exported catalogue through the exact browser synchronization implementation.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const dir=process.argv[2];
const data=JSON.parse(fs.readFileSync(path.join(dir,'catalogue.json'),'utf8'));
const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
// The API serves exact canonical payload bytes. Reuse the generated staging SQL's
// hex payloads rather than re-serializing Python floats as JavaScript numbers.
const sql=fs.readFileSync(path.join(dir,'catalogue-stage.sql'),'utf8');
const rows={recipe:[],ingredient:[]};let groups;
for(const line of sql.split('\n')){
  if(!line.startsWith('INSERT INTO catalogue_stage'))continue;
  const fields=[...line.matchAll(/CAST\(X'([0-9a-f]+)' AS TEXT\)/g)].map(m=>Buffer.from(m[1],'hex').toString('utf8'));
  assert.equal(fields.length,4);
  const [,kind,id,raw]=fields;
  if(kind==='metadata')groups=raw;
  if(rows[kind])rows[kind].push({id:kind==='recipe'?crypto.createHash('sha256').update(id).digest('hex'):id,value:JSON.parse(raw),canonical:raw});
}
for(const list of Object.values(rows))list.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
const context={crypto:crypto.webcrypto,TextEncoder,AbortSignal,fetch:async()=>{throw Error('offline')}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/ui/catalogue-preview.js'),'utf8'),context);
let cached=null,calls=0,offline=false;
const store={read:async()=>cached,write:async v=>{cached=JSON.parse(JSON.stringify(v));}};
const fetcher=async url=>{
  calls++;if(offline)throw Error('offline');
  const u=new URL(url);
  if(u.pathname.endsWith('/manifest'))return Response.json({...manifest,preview:true,pantryGroups:data.pantryGroups,pantryCanonical:groups});
  const list=u.pathname.endsWith('/recipes')?rows.recipe:rows.ingredient;
  const items=list.filter(r=>r.id>(u.searchParams.get('after')||'')).slice(0,51);
  return Response.json({snapshot:manifest.snapshot,items:items.slice(0,50),next:items.length>50?items[49].id:null});
};
(async()=>{
  const create=context.HatriCataloguePreview.create;
  const client=create(fetcher,store);
  const result=await client.sync();assert.equal(result.status,'verified');assert.equal(result.recipes,manifest.recipes);
  const prepared=context.HatriCataloguePreview.prepareCatalogue(client.getVerifiedCatalogue(),data);
  assert.equal(prepared.recipes.size,manifest.recipes);assert.equal(prepared.ingredients.size,manifest.ingredients);
  const changed=client.getVerifiedCatalogue();changed.recipes[0].categories=['bad'];assert.throws(()=>context.HatriCataloguePreview.prepareCatalogue(changed,data));
  const total=calls;assert.equal((await create(fetcher,store).sync()).status,'verified');assert.equal(calls,total+1);
  const before=calls;
  const warm=create(fetcher,store);
  const warmResult=await context.HatriCataloguePreview.rollout(warm,remote=>context.HatriCataloguePreview.prepareCatalogue(remote,data).recipes.size,{shouldCheck:()=>false});
  assert.equal(warmResult.status,'active');assert.equal(warmResult.recipes,manifest.recipes);assert.equal(calls,before,'warm cache rollout makes zero network requests');
  offline=true;assert.equal((await create(fetcher,store).sync()).status,'cached_preview');
  const offlineCalls=calls;
  const offlineResult=await context.HatriCataloguePreview.rollout(create(fetcher,store),remote=>context.HatriCataloguePreview.prepareCatalogue(remote,data).recipes.size,{shouldCheck:()=>false});
  assert.equal(offlineResult.status,'active');assert.equal(offlineResult.source,'cached_preview');assert.equal(calls,offlineCalls);
  cached.recipes[0].value.name+=' corrupted';
  assert.equal((await create(fetcher,store).sync()).status,'bundled_fallback');
  console.log(JSON.stringify({fullCatalogueSync:true,recipes:manifest.recipes,ingredients:manifest.ingredients,initialRequests:total,persistentRecovery:true,corruptionRejected:true}));
})().catch(e=>{console.error(e);process.exitCode=1;});
