const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {directCatalogue,verifyDirectCatalogue}=require('../scripts/direct-catalogue.cjs');
const {selectedRelease,releaseMetas}=require('../scripts/launch-release.cjs');
const sha=data=>createHash('sha256').update(data).digest('hex');
const original=Buffer.from('original'),thumbnail=Buffer.from('thumbnail');
const row={path:'images/a.webp',sha256:sha(original),bytes:original.length,key:'catalogue/sha256/'+sha(original)+'.webp'};
const thumb={sha256:sha(thumbnail),bytes:thumbnail.length,key:'catalogue/thumb-v1/'+sha(thumbnail)+'.webp'};
const archive={images:[row]},manifest={[row.path]:{...row,thumbnail:thumb}},origin='https://photos.example.com';
test('direct CDN validates manifest identity and restricts keys to public catalogue',()=>{
 const config=directCatalogue(archive,manifest,origin);
 assert.deepEqual(config.mapping[row.path],[row.key,thumb.key]);
 for(const unsafe of ['http://photos.example.com','https://photos.example.com/','https://foo.workers.dev','https://foo.r2.dev','https://foo.r2.cloudflarestorage.com','https://user@photos.example.com']){
   assert.throws(()=>directCatalogue(archive,manifest,unsafe));
 }
 assert.throws(()=>directCatalogue(archive,{[row.path]:{...row,key:'private/object',thumbnail:thumb}},origin));
 assert.throws(()=>directCatalogue(archive,{[row.path]:{...row,thumbnail:{...thumb,key:'media/private'}}},origin));
 assert.throws(()=>directCatalogue(archive,{[row.path]:row},origin));
 assert.throws(()=>directCatalogue(archive,{...manifest,extra:row},origin));
});
test('public CDN release checks real original and thumbnail byte identities and CORS',async()=>{
 const config=directCatalogue(archive,manifest,origin);
 const calls=[];
 await verifyDirectCatalogue(config,async(url,options)=>{
   calls.push(url);assert.equal(options.credentials,'omit');
   return new Response(url.endsWith(row.key)?original:thumbnail,{headers:{'Content-Type':'image/webp','Access-Control-Allow-Origin':'*'}});
 });
 assert.deepEqual(calls,[origin+'/'+row.key,origin+'/'+thumb.key]);
 await assert.rejects(verifyDirectCatalogue(config,async()=>new Response(original,{headers:{'Content-Type':'image/webp'}})),/byte\/CORS/);
 await assert.rejects(verifyDirectCatalogue(config,async()=>new Response('wrong',{headers:{'Content-Type':'image/webp','Access-Control-Allow-Origin':'*'}})),/byte\/CORS/);
});
test('operator-selected release remains explicit and never enables erasure accidentally',()=>{
 const config={mode:'legacy'};
 assert.deepEqual(selectedRelease(config,''),config);
 assert.match(releaseMetas(selectedRelease(config,'cloudflare')),/hatri-kitchen-backend/);
 assert.doesNotMatch(releaseMetas(selectedRelease(config,'cloudflare')),/hatri-account-deletion/);
 assert.match(releaseMetas(selectedRelease(config,'cloudflare-erasure')),/hatri-account-deletion/);
 assert.throws(()=>selectedRelease(config,'invalid'));
 assert.throws(()=>selectedRelease({mode:'invalid'},'cloudflare'));
});
test('optional CDN build keeps exact browse and shuffle URLs, detail originals and backend cache isolation',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const {execFileSync}=require('node:child_process');
 const {Script}=require('node:vm');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-direct-'));
 try{
   const full=require('../cloudflare/catalogue-archive.json'),mapping=Object.fromEntries(full.images.map(r=>[r.path,{...r,...(/\/meal-previews[^/]*\.webp$/.test(r.path)?{}:{thumbnail:thumb})}]));
   const manifestPath=path.join(dir,'manifest.json');fs.writeFileSync(manifestPath,JSON.stringify(mapping));
   const dest=path.join(dir,'site');
   execFileSync(process.execPath,['scripts/stage-site.cjs',dest],{env:{...process.env,HATRI_R2_IMAGE_DELIVERY:'1',HATRI_CATALOGUE_CDN_ORIGIN:origin,HATRI_CATALOGUE_CDN_MANIFEST:manifestPath,HATRI_RELEASE_MODE:'cloudflare'},stdio:'pipe'});
   const html=fs.readFileSync(path.join(dest,'index.html'),'utf8'),sw=fs.readFileSync(path.join(dest,'sw.js'),'utf8');
   const selected=full.images.find(r=>mapping[r.path].thumbnail);
   const start=html.indexOf('var HATRI_DIRECT_CATALOGUE='),end=html.indexOf('\n// Most bundled photos',start);
   assert.ok(start>=0&&end>start);
   const warm=html.slice(html.indexOf('function shuffleBrowsePhotoURL('),html.indexOf('function rollSuggestions('));
   const funcs=new Function('dishPhotoRevisions','escapeHTML','HATRI_PROGRESSIVE_BROWSE',html.slice(start,end)+warm+';return {photoSrc,recipeImage,shuffleBrowsePhotoURL};')({},x=>x,true);
   assert.equal(funcs.photoSrc(selected.path),origin+'/'+selected.key);
   assert.equal(funcs.shuffleBrowsePhotoURL(selected.path),origin+'/'+thumb.key);
   assert.ok(funcs.recipeImage(selected.path).includes(origin+'/'+thumb.key));
   assert.ok(funcs.recipeImage(selected.path,true).includes(origin+'/'+selected.key));
   assert.equal(funcs.photoSrc('private-id'),'/_blob/private-id');
   assert.match(html,/hatri-kitchen-backend/);
   assert.doesNotMatch(html,/name="hatri-account-deletion"/);
   assert.match(sw,/const CACHE = 'hatri-v\d+-catalogue-only-[a-f0-9]{12}'/);
   assert.ok(sw.includes('const DIRECT_CDN_ORIGIN = "'+origin+'";'));
   new Script(sw);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('optional public CDN supports verified bounded detail variants while accepting older manifests',async()=>{
 const detail=Buffer.from('detail'),variant={sha256:sha(detail),bytes:detail.length,key:'catalogue/thumb-v1/'+sha(detail)+'.webp'};
 const config=directCatalogue(archive,{[row.path]:{...row,thumbnail:thumb,detail:variant}},origin);
 assert.deepEqual(config.mapping[row.path],[row.key,thumb.key,variant.key]);
 const calls=[];
 await verifyDirectCatalogue(config,async url=>{
   calls.push(url);
   return new Response(url.endsWith(row.key)?original:url.endsWith(thumb.key)?thumbnail:detail,{headers:{'Content-Type':'image/webp','Access-Control-Allow-Origin':'*'}});
 });
 assert.deepEqual(calls,[origin+'/'+row.key,origin+'/'+thumb.key,origin+'/'+variant.key]);
 assert.throws(()=>directCatalogue(archive,{[row.path]:{...row,thumbnail:thumb,detail:{...variant,key:'private/object'}}},origin));
});
