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
