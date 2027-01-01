const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const origin='https://hatri-admin.example.test';
const token='x.'+Buffer.from(JSON.stringify({auth_time:123})).toString('base64url')+'.y';
const snapshot='a'.repeat(64);
const id='recipe-1';
const draftId='draft-12345678-1234-1234-1234-123456789abc';
const recipe={name:'Test dal',nameHi:'दाल',diet:'vegetarian',categories:['Dal'],regions:['North Indian'],pantry:['dal'],required:['dal'],amounts:['1 cup dal'],amountsHi:['1 कप दाल'],steps:['Cook dal'],stepsHi:['दाल पकाएं'],image:'images/test-dal.webp',legacyRow:['Test dal']};
function setup(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(fs.readFileSync(path.join(root,'cloudflare/catalogue-versioned.sql'),'utf8'));
 sql.exec(fs.readFileSync(path.join(root,'cloudflare/admin/schema.sql'),'utf8'));
 sql.prepare('INSERT INTO catalog_v_snapshots VALUES(?,?)').run(snapshot,'{}');
 sql.prepare('INSERT INTO catalog_v_recipes VALUES(?,?,?,?,?,?)').run(snapshot,id,recipe.name,recipe.nameHi,recipe.diet,JSON.stringify(recipe));
 sql.prepare('INSERT INTO catalog_v_ingredients VALUES(?,?,?)').run(snapshot,'dal',JSON.stringify({id:'dal',name:'Dal',nameHi:'दाल'}));
 let calls=0;
 const DB={prepare(query){calls++;const p=sql.prepare(query);return {bind(...args){return {async first(){return p.get(...args)||null;},async all(){return {results:p.all(...args)};},async run(){return {meta:{changes:Number(p.run(...args).changes)}};}};}};}};
 const objects=new Map();
 const ADMIN_MEDIA={async put(key,bytes,opts){if(objects.has(key))return null;const data={size:bytes.length,customMetadata:opts.customMetadata,body:bytes};objects.set(key,data);return data;},async head(key){return objects.get(key)||null;},async get(key){return objects.get(key)||null;}};
 const env={DB,ADMIN_MEDIA,HATRI_ADMIN_ENABLED:'1',HATRI_ADMIN_UID:'owner',FIREBASE_WEB_API_KEY:'test-key',ADMIN_CATALOGUE_SNAPSHOT:snapshot};
 const send=(worker,url,opts={},override={})=>worker.fetch(new Request(origin+url,{...opts,headers:{Authorization:'Bearer '+token,Origin:origin,...opts.headers}}),{...env,...override});
 const put=(worker,id,revision,body=recipe)=>send(worker,'/api/drafts/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({recipe:body,revision})});
 return {sql,env,send,put,objects,calls:()=>calls};
}
async function admin(deps={}){const {createAdmin}=await import('../cloudflare/admin/worker.mjs');return createAdmin({verify:async()=>({uid:'owner',provider:'google.com'}),check:async()=>true,...deps});}
test('admin is disabled by default and rejects unauthenticated, wrong account, revoked, and foreign-origin access before touching D1',async()=>{
 const s=setup();try{
 const worker=await admin();
 assert.equal((await s.send(worker,'/api/status',{}, {HATRI_ADMIN_ENABLED:'0'})).status,503);
 assert.equal((await s.send(worker,'/api/status',{headers:{Authorization:''}})).status,401);
 assert.equal((await s.send(await admin({verify:async()=>({uid:'other',provider:'google.com'})}),'/api/status')).status,403);
 assert.equal((await s.send(await admin({verify:async()=>({uid:'owner',provider:'anonymous'})}),'/api/status')).status,403);
 assert.equal((await s.send(await admin({check:async()=>false}),'/api/status')).status,403);
 assert.equal((await s.send(worker,'/api/status',{headers:{Origin:'https://bad.example'}})).status,403);
 assert.equal((await s.send(worker,'/api/drafts/'+id,{method:'PUT',headers:{Origin:''},body:'{}'})).status,403);
 assert.equal(s.calls(),0);
 const shell=await worker.fetch(new Request(origin+'/'),{});
 assert.equal(shell.status,200);assert.match(shell.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.match(await shell.text(),/Hatri Admin Studio/);
 }finally{s.sql.close();}
});
test('search, details and drafts use the pinned catalogue and optimistic revisions without changing published records',async()=>{
 const s=setup();try{const worker=await admin();
 const status=await (await s.send(worker,'/api/status')).json();assert.deepEqual([status.recipes,status.ingredients,status.drafts,status.publishing],[1,1,0,false]);
 assert.equal((await s.send(worker,'/api/status',{}, {ADMIN_CATALOGUE_SNAPSHOT:'b'.repeat(64)})).status,503);
 const list=await (await s.send(worker,'/api/recipes?q=dal')).json();assert.equal(list.items[0].id,id);
 assert.equal((await (await s.send(worker,'/api/ingredients?q=dal')).json()).items[0].id,'dal');
 assert.deepEqual((await (await s.send(worker,'/api/recipes/'+id)).json()).recipe,recipe);
 assert.equal((await s.send(worker,'/api/recipes?q=x&q=y')).status,400);
 assert.equal((await s.put(worker,id,0)).status,200);
 assert.equal((await s.put(worker,id,0)).status,409);
 assert.equal((await s.put(worker,id,1,{...recipe,name:'Edited dal'})).status,200);
 assert.equal((await s.put(worker,id,1)).status,409);
 assert.equal((await s.put(worker,'missing',0)).status,404);
 assert.equal((await s.put(worker,draftId,0,{...recipe,categories:[]})).status,400);
 assert.equal((await s.put(worker,draftId,0,{...recipe,categories:['Main','Chaat']})).status,400);
 assert.equal((await s.put(worker,draftId,0,{...recipe,name:'New draft'})).status,200);
 const current=await (await s.send(worker,'/api/drafts/'+id)).json();assert.equal(current.revision,2);assert.equal(current.recipe.name,'Edited dal');
 assert.equal((await (await s.send(worker,'/api/recipes/'+id)).json()).recipe.name,'Test dal');
 assert.equal((await (await s.send(worker,'/api/drafts')).json()).items.length,2);
 assert.equal((await s.send(worker,'/api/publish',{method:'POST'})).status,404);
 }finally{s.sql.close();}
});
test('image staging is authenticated, bounded and immutable; only the saved mapping is readable',async()=>{
 const s=setup();try{const worker=await admin();
 const url='/api/drafts/'+id+'/image';
 const bytes=Buffer.alloc(20);bytes.write('RIFF',0);bytes.writeUInt32LE(12,4);bytes.write('WEBPVP8L',8);
 const post=body=>s.send(worker,url,{method:'POST',headers:{'Content-Type':'image/webp'},body});
 assert.equal((await post(bytes)).status,409);
 assert.equal((await s.put(worker,id,0)).status,200);
 assert.equal((await post(Buffer.from('bad'))).status,400);
 assert.equal((await post(Buffer.alloc(524289))).status,413);
 const result=await (await post(bytes)).json();const key='admin-drafts/'+id+'/'+createHash('sha256').update(bytes).digest('hex')+'.webp';assert.equal(result.key,key);
 assert.equal((await (await post(bytes)).json()).key,key);assert.equal(s.objects.size,1);
 assert.equal((await s.send(worker,url)).status,404);
 assert.equal((await s.put(worker,id,1,{...recipe,image:key})).status,200);
 const photo=await s.send(worker,url);assert.equal(photo.status,200);assert.deepEqual(Buffer.from(await photo.arrayBuffer()),bytes);
 assert.equal((await s.put(worker,id,2,{...recipe,image:'admin-drafts/'+id+'/'+'b'.repeat(64)+'.webp'})).status,400);
 assert.equal((await s.put(worker,id,2,{...recipe,image:'https://evil.example/img.webp'})).status,400);
 }finally{s.sql.close();}
});

test('release preparation freezes exact new recipe revisions, validates mappings and hashes dedicated photos without publication',async()=>{
 const s=setup();try{
 const worker=await admin();
 s.sql.prepare('INSERT INTO catalog_v_tags VALUES(?,?,?)').run(snapshot,'category','Dal');
 s.sql.prepare('INSERT INTO catalog_v_tags VALUES(?,?,?)').run(snapshot,'region','North Indian');
 const input={...recipe,name:'Masala Dal',nameHi:'मसाला दाल',image:null,releaseMeta:{prep:5,cook:20,soak:0,serves:2,occasions:['Daily'],amountIds:[['dal']]}};
 const bytes=Buffer.from('UklGRtoAAABXRUJQVlA4IM4AAACQFgCdASosASwBPm02mUmkIyKhICgAgA2JaW7hd2EbQAnsA99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtWAA/v/rAAAAAAAAAAAAAAAAAA==','base64');
 assert.equal((await s.put(worker,draftId,0,input)).status,200);
 const upload=await s.send(worker,'/api/drafts/'+draftId+'/image',{method:'POST',headers:{'Content-Type':'image/webp'},body:bytes});
 assert.equal(upload.status,200,await upload.clone().text());
 const uploaded=await upload.json();
 assert.equal(uploaded.key,'admin-drafts/'+draftId+'/'+createHash('sha256').update(bytes).digest('hex')+'.webp');
 assert.equal((await s.put(worker,draftId,1,{...input,image:uploaded.key})).status,200);
 const prepare=(revision=2,over={})=>s.send(worker,'/api/release-packages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({snapshot,drafts:[{id:draftId,revision}],...over})});
 assert.equal((await prepare(1)).status,409);
 assert.equal((await prepare(2,{snapshot:'b'.repeat(64)})).status,400);
 const first=await prepare();assert.equal(first.status,201,await first.clone().text());const candidate=await first.json();assert.equal(candidate.published,false);
 assert.equal((await (await prepare()).json()).id,candidate.id);
 const manifest=await (await s.send(worker,'/api/release-packages/'+candidate.id)).json();
 assert.equal(createHash('sha256').update(manifest.payload).digest('hex'),candidate.id);
 const entry=JSON.parse(manifest.payload).entries[0];assert.equal(entry.recipe.legacyRow[0],input.name);assert.equal(entry.recipe.image,'images/masala-dal.webp');assert.deepEqual(entry.recipe.ingredientRows,[{line:'1 cup dal',ids:['dal'],componentRecipes:[]}]);
 assert.deepEqual([entry.photo.width,entry.photo.height],[300,300]);
 const readPhoto=await s.send(worker,'/api/release-packages/'+candidate.id+'/image/'+draftId);assert.deepEqual(Buffer.from(await readPhoto.arrayBuffer()),bytes);
 assert.equal((await s.put(worker,draftId,2,{...input,image:uploaded.key,name:'Test dal'})).status,200);
 assert.equal((await (await prepare(3)).json()).error,'release_duplicate_name');
 assert.equal((await (await s.send(worker,'/api/release-packages/'+candidate.id)).json()).payload,manifest.payload);
 assert.equal((await s.put(worker,draftId,3,{...input,image:uploaded.key,required:['unknown']})).status,200);
 assert.equal((await (await prepare(4)).json()).error,'release_required_mismatch');
 assert.equal(s.sql.prepare('SELECT count(*) n FROM catalog_v_recipes').get().n,1);
 assert.equal(s.sql.prepare('SELECT count(*) n FROM hatri_admin_release_packages').get().n,1);
 }finally{s.sql.close();}
});



test('Admin Studio Google sign-in uses the same Firebase web app key as Hatri',()=>{
 const app=fs.readFileSync(path.join(root,'src/account/auth.js'),'utf8');
 const adminUi=fs.readFileSync(path.join(root,'cloudflare/admin/ui.mjs'),'utf8');
 const appKey=app.split("apiKey: '")[1]?.split("'")[0];
 const adminKey=adminUi.split("initializeApp({apiKey:'")[1]?.split("'")[0];
 assert.ok(appKey,'Hatri Firebase web API key must exist');
 assert.equal(adminKey,appKey,'Admin Studio must use the same Firebase project web key');
});

// Firebase's popup resolver dynamically loads gapi from apis.google.com.
test('Admin shell allows Firebase Google popup bootstrap without loosening the private studio policy',async()=>{
 const worker=await admin();
 const shell=await worker.fetch(new Request(origin+'/'),{});
 assert.equal(shell.status,200);
 const directives=new Map(shell.headers.get('content-security-policy').split(';').map(part=>{const [name,...sources]=part.trim().split(/\s+/);return [name,sources];}));
 assert.ok(directives.get('script-src').includes('https://apis.google.com'));
 assert.ok(directives.get('script-src').includes('https://www.gstatic.com'));
 assert.ok(directives.get('frame-src').includes('https://hatri-5b44d.firebaseapp.com'));
 assert.deepEqual(directives.get('default-src'),["'none'"]);
 assert.deepEqual(directives.get('frame-ancestors'),["'none'"]);
 for(const forbidden of ['*',"'unsafe-inline'","'unsafe-eval'"])assert.ok(!directives.get('script-src').includes(forbidden));
 assert.equal(shell.headers.get('cross-origin-opener-policy'),'same-origin-allow-popups');
});

test('current published index powers photo tiles, combined filters, and frozen archive requests',async()=>{
 const s=setup();try{
 const worker=await admin();
 const rid=createHash('sha256').update(recipe.name).digest('hex');
 const other={...recipe,name:'Other rice',nameHi:'चावल',categories:['Rice'],regions:['South Indian'],image:'images/rice.webp',adminMeta:{groups:['Rice']}};
 const index={format:1,commit:'c'.repeat(40),snapshot:'b'.repeat(64),recipes:[{id:rid,recipe:{...recipe,adminMeta:{groups:['Dal']}}},{id:'e'.repeat(64),recipe:other}],ingredients:[{id:'dal',name:'Dal',nameHi:'दाल'}]};
 const bytes=Buffer.from(JSON.stringify(index));s.objects.set('published-catalogue/current.json',{etag:'index1',size:bytes.length,body:bytes});
 const status=await (await s.send(worker,'/api/status')).json();assert.equal(status.source,'published');assert.equal(status.recipes,2);assert.deepEqual(status.tags.groups,['Dal','Rice']);
 const list=await (await s.send(worker,'/api/recipes?category=Dal&group=Dal&region=North%20Indian&diet=vegetarian')).json();
 assert.equal(list.items.length,1);assert.equal(list.items[0].image,'images/test-dal.webp');assert.equal(list.items[0].id,rid);
 assert.equal((await (await s.send(worker,'/api/recipes/'+rid)).json()).recipe.name,recipe.name);
 assert.equal((await s.put(worker,rid,0,{...recipe,adminOperation:'archive'})).status,200);
 const withDraft=await (await s.send(worker,'/api/recipes?review=draft')).json();assert.equal(withDraft.items[0].id,rid);
 const request=(revision=1,snap=index.snapshot)=>s.send(worker,'/api/publish-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({snapshot:snap,drafts:[{id:rid,revision}]})});
 assert.equal((await request(2)).status,409);assert.equal((await request(1,snapshot)).status,400);
 const response=await request();assert.equal(response.status,201,await response.clone().text());
 const frozen=await response.json();assert.equal(frozen.published,false);assert.match(frozen.dispatch,/deploy-hatri-admin\.yml$/);
 const saved=await (await s.send(worker,'/api/release-packages/'+frozen.id)).json();
 const parsed=JSON.parse(saved.payload);assert.equal(parsed.entries[0].operation,'archive');assert.equal(parsed.entries[0].original.name,recipe.name);assert.equal(parsed.entries[0].photo,null);
 assert.equal(createHash('sha256').update(saved.payload).digest('hex'),frozen.id);
 const discard=revision=>s.send(worker,'/api/drafts/'+rid,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision})});
 assert.equal((await discard(2)).status,409);assert.equal((await discard(1)).status,200);
 assert.equal((await s.send(worker,'/api/recipes/'+rid)).status,200);
 assert.equal((await s.send(worker,'/api/drafts/'+rid)).status,404);
 assert.equal((await (await s.send(worker,'/api/release-packages/'+frozen.id)).json()).payload,saved.payload);
 assert.equal(s.sql.prepare('SELECT count(*) n FROM catalog_v_recipes').get().n,1);
 assert.equal((await s.send(worker,'/api/publish-requests',{method:'POST',headers:{Authorization:'', 'Content-Type':'application/json'},body:'{}'})).status,401);
 }finally{s.sql.close();}
});

test('published photo-only draft freezes only the image without cooking-review evidence; real edits still require it',async()=>{
 const s=setup();try{
 const worker=await admin(),rid=createHash('sha256').update(recipe.name).digest('hex');
 const meta={groups:['Dal'],course:'Main',region:'North Indian',aliases:[],source:'',review:'',prep:5,cook:20,soak:0,serves:2,occasions:['Daily'],amountIds:[['dal']]};
 const original={...recipe,adminMeta:meta,measured:{source:''},ingredientRows:[{line:'1 cup dal',ids:['dal'],componentRecipes:[]}]};
 const index={format:1,commit:'c'.repeat(40),snapshot:'b'.repeat(64),recipes:[{id:rid,recipe:original}],ingredients:[{id:'dal',name:'Dal',nameHi:'दाल'}]};
 const raw=Buffer.from(JSON.stringify(index));s.objects.set('published-catalogue/current.json',{etag:'photo-index',size:raw.length,body:raw});
 assert.equal((await s.put(worker,rid,0,{...original,releaseMeta:meta})).status,200);
 const bytes=Buffer.from('UklGRtoAAABXRUJQVlA4IM4AAACQFgCdASosASwBPm02mUmkIyKhICgAgA2JaW7hd2EbQAnsA99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtWAA/v/rAAAAAAAAAAAAAAAAAA==','base64');
 const result=await s.send(worker,'/api/drafts/'+rid+'/image',{method:'POST',headers:{'Content-Type':'image/webp'},body:bytes});
 assert.equal(result.status,200,await result.clone().text());
 const {key}=await result.json();
 const draft={...original,image:key,releaseMeta:meta};
 assert.equal((await s.put(worker,rid,1,draft)).status,200);
 const request=revision=>s.send(worker,'/api/publish-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({snapshot:index.snapshot,drafts:[{id:rid,revision}]})});
 const response=await request(2);assert.equal(response.status,201,await response.clone().text());
 const frozen=await response.json();assert.equal(frozen.published,false);
 const saved=await (await s.send(worker,'/api/release-packages/'+frozen.id)).json();
 const entry=JSON.parse(saved.payload).entries[0];
 assert.equal(entry.operation,'photo');assert.deepEqual(entry.original,original);assert.deepEqual(entry.recipe,{...original,image:key});
 assert.deepEqual([entry.photo.width,entry.photo.height],[300,300]);
 assert.equal((await (await request(2)).json()).id,frozen.id);
 assert.deepEqual((await (await s.send(worker,'/api/recipes/'+rid)).json()).recipe,original);
 let rev=2;
 for(const changed of [{...draft,steps:['Cook differently']},{...draft,amounts:['2 cups dal']},{...draft,releaseMeta:{...meta,prep:6}},{...draft,releaseMeta:{...meta,source:'Another source'}},{...draft,measured:{source:'Changed'}}]){
  assert.equal((await s.put(worker,rid,rev,changed)).status,200);rev++;
  assert.equal((await (await request(rev)).json()).error,'release_metadata_required');
 }
 assert.equal((await s.put(worker,rid,rev,{...draft,releaseMeta:{...meta,source:'Documented source',review:'tested-source: documented cooking'}})).status,200);rev++;
 const edit=await request(rev);assert.equal(edit.status,201,await edit.clone().text());
 const editId=(await edit.json()).id;
 const editPackage=await (await s.send(worker,'/api/release-packages/'+editId)).json();
 assert.equal(JSON.parse(editPackage.payload).entries[0].operation,'edit');
 assert.equal(s.sql.prepare('SELECT count(*) n FROM hatri_admin_release_packages').get().n,2);
 assert.equal((await (await s.send(worker,'/api/release-packages/'+frozen.id)).json()).payload,saved.payload);
 }finally{s.sql.close();}
});

test('one-click publication is owner-only, queues the exact revision once, and reports real state without writing live data',async()=>{
 const s=setup();try{
 let calls=0,replyStatus=204,seen;
 const worker=await admin({dispatch:async(url,options)=>{calls++;seen=JSON.parse(options.body);assert.equal(url,'https://api.github.com/repos/kinn-j/hatri/actions/workflows/deploy-hatri-admin.yml/dispatches');assert.equal(options.headers.Authorization,'Bearer fake-dispatch-token');assert.equal(options.redirect,'manual');return new Response(null,{status:replyStatus,headers:replyStatus===302?{Location:'https://untrusted.example/redirect'}:{}});}});
 const rid=createHash('sha256').update(recipe.name).digest('hex');
 const meta={groups:['Dal'],course:'Main',region:'North Indian',aliases:[],source:'',review:'',prep:5,cook:20,soak:0,serves:2,occasions:['Daily'],amountIds:[['dal']]};
 const original={...recipe,adminMeta:meta,ingredientRows:[{line:'1 cup dal',ids:['dal'],componentRecipes:[]}]};
 const index={format:1,commit:'c'.repeat(40),snapshot:'b'.repeat(64),recipes:[{id:rid,recipe:original}],ingredients:[{id:'dal',name:'Dal',nameHi:'दाल'}]};
 const raw=Buffer.from(JSON.stringify(index));s.objects.set('published-catalogue/current.json',{etag:'auto-index',size:raw.length,body:raw});
 const env={HATRI_STUDIO_AUTOPUBLISH:'1',HATRI_STUDIO_DISPATCH_TOKEN:'fake-dispatch-token'};
 const post=(revision,override=env,headers={})=>s.send(worker,'/api/publish-now',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({snapshot:index.snapshot,drafts:[{id:rid,revision}]})},override);
 assert.equal((await post(1,env,{Authorization:''})).status,401);
 assert.equal((await post(1,{})).status,503);assert.equal(calls,0);
 assert.equal((await s.put(worker,rid,0,{...original,releaseMeta:meta})).status,200);
 assert.equal((await (await post(1)).json()).error,'release_no_changes');assert.equal(calls,0);
 const bytes=Buffer.from('UklGRtoAAABXRUJQVlA4IM4AAACQFgCdASosASwBPm02mUmkIyKhICgAgA2JaW7hd2EbQAnsA99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtWAA/v/rAAAAAAAAAAAAAAAAAA==','base64');
 const upload=await s.send(worker,'/api/drafts/'+rid+'/image',{method:'POST',headers:{'Content-Type':'image/webp'},body:bytes});assert.equal(upload.status,200);
 const {key}=await upload.json(),draft={...original,image:key,releaseMeta:meta};
 assert.equal((await s.put(worker,rid,1,draft)).status,200);
 const response=await post(2);assert.equal(response.status,202,await response.clone().text());
 const job=await response.json();assert.equal(job.state,'queued');assert.equal(job.published,false);
 assert.deepEqual(seen,{ref:'main',inputs:{action:'prepare_release',release_id:job.id,auto_publish:'true'}});
 assert.equal(calls,1);
 assert.equal((await (await post(2)).json()).id,job.id);assert.equal(calls,1);
 const items=await (await s.send(worker,'/api/publications',{},env)).json();
 assert.equal(items.items[0].state,'queued');assert.ok(!JSON.stringify(items).includes('fake-dispatch-token'));
 assert.deepEqual((await (await s.send(worker,'/api/recipes/'+rid)).json()).recipe,original);
 const frozen=await (await s.send(worker,'/api/release-packages/'+job.id)).json();
 assert.deepEqual(JSON.parse(frozen.payload).entries[0].recipe,{...original,image:key});
 assert.equal((await s.put(worker,rid,2,draft)).status,200);
 assert.equal((await (await post(3)).json()).error,'publication_in_progress');assert.equal(calls,1);
 s.sql.prepare("UPDATE hatri_admin_publications SET state='failed' WHERE id=?").run(job.id);
 replyStatus=503;
 assert.equal((await (await post(3)).json()).error,'publication_dispatch_failed');assert.equal(calls,2);
 const failed=await (await s.send(worker,'/api/publications',{},env)).json();
 assert.equal(failed.items[0].state,'failed');
 assert.equal((await (await s.send(worker,'/api/drafts/'+rid)).json()).revision,3);
 // Redirected dispatches must fail closed without following the Location.
 assert.equal((await s.put(worker,rid,3,draft)).status,200);
 replyStatus=302;
 const redirected=await post(4);
 assert.equal(redirected.status,502);assert.equal((await redirected.json()).error,'publication_dispatch_failed');assert.equal(calls,3);
 assert.equal((await (await s.send(worker,'/api/drafts/'+rid)).json()).revision,4);
 }finally{s.sql.close();}
});

test('publication status lookup uses compatible manual redirects and never trusts redirected responses',async()=>{
 const s=setup();try{
 const pubId='d'.repeat(64),mergeSha='e'.repeat(40);
 s.sql.prepare("INSERT INTO hatri_admin_publications(id,label,state,message,merge_sha,created_at,updated_at) VALUES(?,?,'merged',?,?,?,?)").run(pubId,'Test dal','Waiting for deployment',mergeSha,1,1);
 let calls=0,replyStatus=302;
 const worker=await admin({dispatch:async(url,options)=>{
  calls++;assert.equal(url,'https://api.github.com/repos/kinn-j/hatri/actions/runs?head_sha='+mergeSha+'&per_page=30');
  assert.equal(options.redirect,'manual');assert.equal(options.headers.Authorization,'Bearer fake-dispatch-token');
  return replyStatus===302?new Response(null,{status:302,headers:{Location:'https://untrusted.example/redirect'}}):Response.json({workflow_runs:[{name:'Publish Hatri Pages',head_sha:mergeSha,event:'push',run_number:1,run_attempt:1,status:'completed',conclusion:'failure'}]});
 }});
 const env={HATRI_STUDIO_AUTOPUBLISH:'1',HATRI_STUDIO_DISPATCH_TOKEN:'fake-dispatch-token'};
 const first=await (await s.send(worker,'/api/publications',{},env)).json();
 assert.equal(first.items[0].state,'merged');assert.equal(first.items[0].message,'Waiting for deployment');assert.equal(calls,1);
 replyStatus=200;
 const next=await (await s.send(worker,'/api/publications',{},env)).json();
 assert.equal(next.items[0].state,'failed');assert.match(next.items[0].message,/Publish Hatri Pages failed/);assert.equal(calls,2);
 }finally{s.sql.close();}
});

test('one Save with a selected photo stages, saves and starts publication without any release selection',async()=>{
 const {JS}=await import('../cloudflare/admin/ui.mjs'),{runInNewContext}=require('node:vm');
 const source=JS.slice(JS.indexOf('async function saveAndPublish()'),JS.indexOf('async function compress('));
 const file={size:100},blob={},elements={recipeForm:{reportValidity:()=>true},file:{files:[file],value:'photo'},image:{value:''},preview:{},imageNote:{}};
 const active={id:'recipe1',revision:0};const calls=[];
 const ctx={active,epoch:1,tab:'recipes',$:id=>elements[id],compress:async f=>{assert.equal(f,file);calls.push('compress');return blob;},saveDraft:async()=>{calls.push('save');active.revision++;return true;},request:async(path,opts)=>{assert.equal(path,'/api/drafts/recipe1/image');assert.equal(opts.body,blob);calls.push('upload');return {key:'private-photo'};},clearPreview(){},previewUrl:null,URL:{createObjectURL:()=> 'blob:test'},publishSaved:async drafts=>{calls.push('publish');assert.equal(drafts[0].id,'recipe1');assert.equal(drafts[0].revision,2);assert.equal(elements.image.value,'private-photo');},refreshStatus:async()=>{},list:async()=>{}};
 await runInNewContext(source+'\nsaveAndPublish()',ctx);
 assert.deepEqual(calls,['compress','save','upload','save','publish']);
});

test('photo-only source override updates the real managed image map without adding a recipe edit',()=>{
 const vm=require('node:vm'),file=fs.readFileSync(path.join(root,'src/catalogue/north-india-recipes.js'),'utf8');
 const injection='const HATRI_ADMIN_RECIPE_CHANGES = [';
 const change={name:'Paneer Bhurji',operation:'photo',image:'images/paneer-bhurji-bbbbbbbbbbbbbbbb.webp'};
 const source=file.replace(injection,injection+JSON.stringify(change)+',');
 const ctx=vm.createContext({});vm.runInContext(source,ctx);
 assert.equal(vm.runInContext('HATRI_ADMIN_RECIPE_IMAGES.get("paneer-bhurji")',ctx),change.image);
 assert.equal(vm.runInContext('HATRI_ADMIN_RECIPE_CHANGES[0].recipe',ctx),undefined);
});

test('Admin renders a photo grid, real review filters and a separate editor with a protected release handoff',async()=>{
 const {HTML,CSS,JS}=await import('../cloudflare/admin/ui.mjs');
 for(const id of ['rows','editor','categoryFilter','groupFilter','regionFilter','dietFilter','reviewFilter','archiveRecipe','discardDraft','save','publicationStatus','publicationDetails'])assert.ok(HTML.includes('id="'+id+'"'),id);
 assert.match(CSS,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.ok(JS.includes('/api/publish-now'));assert.match(HTML,/Save & publish/);assert.doesNotMatch(HTML,/Add to release|Prepared package ID|Prepare selected recipes/);assert.ok(JS.includes('IntersectionObserver'));assert.ok(JS.includes('aria-current'));
 const action=fs.readFileSync(path.join(root,'.github/workflows/deploy-hatri-admin.yml'),'utf8');
 assert.match(action,/prepare_release/);assert.match(action,/--admin-release/);assert.match(action,/--admin-index/);assert.match(action,/hatri-catalogue-\$TARGET_SHA/);
 assert.doesNotMatch(action,/gh pr merge|--admin\b(?!-)|--force-push/);
 assert.ok(action.includes('secrets.HATRI_R2_ACCESS_KEY_ID'));assert.ok(!JS.includes('AWS_ACCESS_KEY_ID'));assert.ok(!JS.includes('HATRI_STUDIO_DISPATCH_TOKEN'));assert.match(action,/studio-autopublish.py publish/);
});

test('owner-approved catalogue tombstones and edits preserve unrelated recipes and historical source',()=>{
 const vm=require('node:vm'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const start=html.indexOf('if(typeof HATRI_ADMIN_RECIPE_CHANGES!=="undefined"){');
 const end=html.indexOf('// Keep badges and other features',start);
 assert.ok(start>0&&end>start);
 const a=['A',1,1,1,0,['dal'],'Everyday',0,['Daily'],''],b=['B',1,1,1,0,['dal'],'Everyday',0,['Daily'],''],c=['C',1,1,1,0,['dal'],'Everyday',0,['Daily'],''];
 const r={name:'B',nameHi:'बी',diet:'vegetarian',course:'Main',prep:5,cook:10,soak:0,serves:2,region:'Everyday',categories:['Main'],groups:['Dal'],aliases:[],ingredients:[{id:'dal',optional:false,en:'1 cup dal',hi:'1 कप दाल'}],steps:['Cook'],stepsHi:['पकाएं'],source:'Test',review:'tested-source: Test'};
 const ctx={HATRI_ADMIN_RECIPE_CHANGES:[{name:'A',operation:'archive'},{name:'B',operation:'edit',recipe:r,image:'images/b.webp'}],MEALS:[a,b,c],COURSEO:{},RMAP:{},HATRI_RECIPE_DETAILS:{},MEASURED_RECIPES:{},STEPS:{},HATRI_REVIEWED_METHODS:{},HATRI_HINDI_CATALOG:{titles:{},steps:{},amounts:{}},NORTH_INDIA_INGREDIENT_ROWS:new Map(),CATC:{},MBY:{}};
 vm.runInNewContext(html.slice(start,end),ctx);
 assert.deepEqual(Array.from(ctx.MEALS,m=>m[0]),['B','C']);assert.equal(ctx.MEALS[1],c);assert.equal(a[0],'A');
 assert.equal(ctx.MEALS[0][2],5);assert.equal(ctx.HATRI_RECIPE_DETAILS.B.serves,2);assert.equal(ctx.HATRI_HINDI_CATALOG.titles.B,'बी');assert.equal(ctx.NORTH_INDIA_INGREDIENT_ROWS.get('dal\n1 cup dal'),'dal');assert.equal(ctx.CATC,null);
});
test('community moderation queue is owner-only and can remove only reported content without exposing account IDs',async()=>{
 const s=setup();try{
  const worker=await admin();
  s.sql.exec(`CREATE TABLE hatri_discussion_messages(id TEXT PRIMARY KEY,recipe TEXT,body TEXT,uid TEXT,created_at INTEGER);
    CREATE TABLE hatri_discussion_reports(message_id TEXT REFERENCES hatri_discussion_messages(id) ON DELETE CASCADE,uid TEXT,reason TEXT);
    CREATE TABLE hatri_explore_posts(id TEXT PRIMARY KEY,recipe_name TEXT,caption TEXT,uid TEXT,published_at INTEGER);
    CREATE TABLE hatri_explore_reports(id TEXT REFERENCES hatri_explore_posts(id) ON DELETE CASCADE,uid TEXT,reason TEXT);`);
  const id='12345678-1234-1234-1234-123456789abc',untouched='12345678-1234-1234-1234-123456789abd';
  s.sql.prepare('INSERT INTO hatri_discussion_messages VALUES(?,?,?,?,?)').run(id,'dal','reported','private-author',1);
  s.sql.prepare('INSERT INTO hatri_discussion_messages VALUES(?,?,?,?,?)').run(untouched,'dal','normal','private-author',1);
  s.sql.prepare('INSERT INTO hatri_discussion_reports VALUES(?,?,?)').run(id,'private-reporter','spam');
  s.sql.prepare('INSERT INTO hatri_explore_posts VALUES(?,?,?,?,?)').run(id,'dal','reported photo','private-author',1);
  s.sql.prepare('INSERT INTO hatri_explore_reports VALUES(?,?,?)').run(id,'private-reporter','harmful');
  const route='/api/community/reports';
  assert.equal((await s.send(await admin({verify:async()=>({uid:'other',provider:'google.com'})}),route)).status,403);
  assert.equal((await s.send(worker,route,{headers:{Origin:'https://foreign.test'}})).status,403);
  assert.equal((await s.send(worker,'/api/status',{}, {ADMIN_CATALOGUE_SNAPSHOT:''})).status,503);
  const data=await (await s.send(worker,route,{}, {ADMIN_CATALOGUE_SNAPSHOT:''})).json();assert.equal(data.items.length,2);assert.doesNotMatch(JSON.stringify(data),/private-author|private-reporter|uid/);
  assert.equal((await s.send(worker,route+'/comment/'+untouched,{method:'DELETE'})).status,404);
  assert.equal((await s.send(worker,route+'/comment/'+id,{method:'DELETE'})).status,200);
  assert.equal((await s.send(worker,route+'/photo/'+id,{method:'DELETE'})).status,200);
  assert.equal(s.sql.prepare('SELECT count(*) AS n FROM hatri_discussion_messages').get().n,1);
  assert.deepEqual((await (await s.send(worker,route)).json()).items,[]);
 }finally{s.sql.close();}
});

test('owner moderation remains available during catalogue failure without unlocking editorial controls',async()=>{
 const {HTML,JS}=await import('../cloudflare/admin/ui.mjs'),{runInNewContext}=require('node:vm');
 assert.ok(HTML.indexOf('id="moderationPanel" hidden')<HTML.indexOf('id="studio" hidden'));
 const source=JS.slice(JS.indexOf('async function openOwnerWorkspace('),JS.indexOf('onAuthStateChanged(auth,openOwnerWorkspace);'));
 async function exercise({catalogue,moderation}){
  const elements=Object.fromEntries(['login','studio','logout','moderationPanel'].map(id=>[id,{hidden:true,open:false}]));
  let reported='',rendered=0,listed=0;
  const ctx={epoch:0,user:null,$:id=>elements[id],reset(){elements.login.hidden=false;elements.studio.hidden=true;elements.moderationPanel.hidden=true;elements.moderationPanel.open=false;},report:s=>reported=s,
   refreshStatus:async()=>{if(!catalogue)throw Error('catalogue unavailable');},
   list:async()=>listed++,pollPublications:async()=>{},request:async path=>{assert.equal(path,'/api/community/reports');if(!moderation)throw Error('admin_forbidden');return {items:[]};},
   renderReports:()=>rendered++};
  await runInNewContext(source+'\nopenOwnerWorkspace({})',ctx);
  return {elements,reported,rendered,listed};
 }
 const normal=await exercise({catalogue:true,moderation:true});
 assert.equal(normal.elements.studio.hidden,false);assert.equal(normal.elements.moderationPanel.hidden,false);assert.equal(normal.listed,1);
 const fallback=await exercise({catalogue:false,moderation:true});
 assert.equal(fallback.elements.studio.hidden,true);assert.equal(fallback.elements.moderationPanel.hidden,false);assert.equal(fallback.elements.moderationPanel.open,true);assert.equal(fallback.rendered,1);assert.equal(fallback.listed,0);
 const denied=await exercise({catalogue:false,moderation:false});
 assert.equal(denied.elements.studio.hidden,true);assert.equal(denied.elements.moderationPanel.hidden,true);assert.equal(denied.rendered,0);
});

test('prepublication review is owner-only, private, and rejects stale approval',async()=>{
 const s=setup();try{
  const worker=await admin(),id='12345678-1234-1234-1234-123456789abc';
  s.sql.exec('CREATE TABLE hatri_discussion_messages(id TEXT PRIMARY KEY,recipe TEXT,body TEXT,public_name TEXT,public_photo TEXT,review_version INTEGER,reviewed INTEGER,created_at INTEGER); CREATE TABLE hatri_explore_posts(id TEXT PRIMARY KEY,recipe_name TEXT,caption TEXT,tags TEXT,username TEXT,review_version INTEGER,reviewed INTEGER,published_at INTEGER,etag TEXT,size_bytes INTEGER);');
  s.sql.prepare('INSERT INTO hatri_discussion_messages VALUES(?,?,?,?,?,?,?,?)').run(id,'Dal','new comment','Cook',null,2,0,1);
  s.sql.prepare('INSERT INTO hatri_explore_posts VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,'Dal','photo','[]','Cook',3,0,1,'etag',3);
  const media={get:async(key,opts)=>key==='explore/'+id+'.jpg'&&opts.onlyIf.etagMatches==='etag'?{etag:'etag',size:3,body:Uint8Array.from([1,2,3])}:null};
  const override={COMMUNITY_MEDIA:media},route='/api/community/review';
  assert.equal((await s.send(worker,route)).status,503);
  assert.equal((await s.send(await admin({verify:async()=>({uid:'other',provider:'google.com'})}),route,{},override)).status,403);
  const queue=await (await s.send(worker,route,{},override)).json();assert.equal(queue.items.length,2);
  assert.equal((await s.send(worker,route+'/comment/'+id+'?revision=1',{method:'POST'},override)).status,409);
  assert.equal((await s.send(worker,route+'/photo/'+id+'/image?revision=2',{},override)).status,409);
  const photo=await s.send(worker,route+'/photo/'+id+'/image?revision=3',{},override);
  assert.equal(photo.status,200);assert.equal(photo.headers.get('cache-control'),'no-store');assert.deepEqual([...new Uint8Array(await photo.arrayBuffer())],[1,2,3]);
  assert.equal((await s.send(worker,route+'/comment/'+id+'?revision=2',{method:'POST'},override)).status,200);
  assert.equal((await s.send(worker,route+'/photo/'+id+'?revision=3',{method:'DELETE'},override)).status,200);
  assert.deepEqual((await (await s.send(worker,route,{},override)).json()).items,[]);
 }finally{s.sql.close();}
});

test('Studio photo overrides isolate air-fryer variants and preserve the legacy fallback and meal identity',()=>{
 const vm=require('node:vm'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const start=html.indexOf('function bundledPhotoPath('),end=html.indexOf('(async function(){',start);
 assert.ok(start>0&&end>start);
 const managed=new Map();
 const ctx={HATRI_ADMIN_RECIPE_IMAGES:managed,photoAliases:{'baingan-fry':'legacy-baingan.webp'},mealAliases:{}};
 vm.createContext(ctx);vm.runInContext(html.slice(start,end),ctx);
 const mealStart=html.indexOf('function mealDishKey('),mealEnd=html.indexOf('function mealTheme(',mealStart);
 vm.runInContext(html.slice(mealStart,mealEnd),ctx);
 const photo=n=>ctx.bundledPhotoPath(ctx.pslug(n));
 assert.equal(photo('Baingan Fry'),'images/legacy-baingan.webp');
 assert.equal(photo('Air Fryer Baingan Fry'),'images/legacy-baingan.webp');
 managed.set('air-fryer-baingan-fry','images/air-fryer-new.webp');
 assert.equal(photo('Air Fryer Baingan Fry'),'images/air-fryer-new.webp');
 assert.equal(photo('Baingan Fry'),'images/legacy-baingan.webp');
 assert.equal(ctx.mealDishKey('Air Fryer Baingan Fry'),ctx.mealDishKey('Baingan Fry'));
 managed.delete('air-fryer-baingan-fry');
 managed.set('baingan-fry','images/base-new.webp');
 assert.equal(photo('Baingan Fry'),'images/base-new.webp');
 assert.equal(photo('Air Fryer Baingan Fry'),'images/legacy-baingan.webp');
 managed.set('air-fryer-baingan-fry','images/air-fryer-new.webp');
 assert.equal(photo('Air Fryer Baingan Fry'),'images/air-fryer-new.webp');
 assert.equal(photo('Baingan Fry'),'images/base-new.webp');
 assert.equal(photo('Air Fryer Idli Fry'),'images/idli-fry.webp');
});
