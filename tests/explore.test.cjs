const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
// A bounded baseline JPEG segment fixture; parser validates container,
// dimensions and metadata removal (not a full JPEG pixel decoder).
const jpeg=Uint8Array.from([255,216,255,225,0,6,1,2,3,4,255,192,0,11,8,0,20,0,30,1,1,17,0,255,218,0,8,1,1,0,0,63,0,1,255,0,2,255,217]);
test('Explore JPEG header validation strips metadata and rejects invalid data',async()=>{
 const {cleanJPEG,MAX_PHOTO}=await import('../cloudflare/explore.mjs');
 const result=cleanJPEG(jpeg);assert.equal(result.width,30);assert.equal(result.height,20);assert.equal(result.data.length,jpeg.length-8);
 assert.throws(()=>cleanJPEG(new Uint8Array(MAX_PHOTO+1)));assert.throws(()=>cleanJPEG(jpeg.slice(0,-1)));
 const oversized=jpeg.slice();oversized[15]=255;assert.throws(()=>cleanJPEG(oversized));
 assert.throws(()=>cleanJPEG(Uint8Array.from([...jpeg,0])));
 const progressive=jpeg.slice();progressive[11]=194;assert.throws(()=>cleanJPEG(progressive));
});
test('Explore real D1 schema, auth, exact recipe, likes, report, deletion and cleanup',async()=>{
 const {exploreResponse,cleanupExplore}=await import('../cloudflare/explore.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-explore-')),dbfile=path.join(dir,'test.db');
 const python=process.platform==='win32'?'python':'python3';
 const code=[
 'import sqlite3,sys,json',
 'db=sqlite3.connect(sys.argv[1]);db.row_factory=sqlite3.Row;db.execute("PRAGMA foreign_keys=ON")',
 'd=json.load(sys.stdin)',
 'if d["mode"]=="schema": db.executescript(d["sql"]);result={}',
 'else:',
 ' c=db.execute(d["sql"],d["args"])',
 ' if d["mode"]=="first":',
 '  r=c.fetchone();result=dict(r) if r else None',
 ' elif d["mode"]=="all": result={"results":[dict(r) for r in c.fetchall()]}',
 ' else: result={"meta":{"changes":c.rowcount}}',
 'db.commit();print(json.dumps(result))'
 ].join('\n');
 const sql=(mode,query,args=[])=>{
  const r=spawnSync(python,['-c',code,dbfile],{input:JSON.stringify({mode,sql:query,args}),encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
 };
 try{
  const migration=fs.readFileSync(path.join(root,'cloudflare/migrations/0012_explore.sql'),'utf8');
  const profiles=fs.readFileSync(path.join(root,'cloudflare/migrations/0013_explore_profiles.sql'),'utf8');
  const detailsMigration=fs.readFileSync(path.join(root,'cloudflare/migrations/0014_explore_post_details.sql'),'utf8');
  const media=fs.readFileSync(path.join(root,'cloudflare/migrations/0011_media.sql'),'utf8');
  const catalogue=fs.readFileSync(path.join(root,'cloudflare/catalogue-versioned.sql'),'utf8');
  sql('schema','CREATE TABLE hatri_kitchen_erasure(uid TEXT PRIMARY KEY,erased_at INTEGER);'+media+migration+migration+profiles+profiles);
  const snapshot='a'.repeat(64);

  const db={prepare(query){return {bind(...args){return {first:async()=>sql('first',query,args),all:async()=>sql('all',query,args),run:async()=>sql('run',query,args)};}};}};
  let r2Reads=0;const cached=new Map(),writes=[];
  const edge={match:async k=>cached.get(k.url)?.clone(),put:async(k,v)=>{cached.set(k.url,v.clone());}};
  const ctx={waitUntil:p=>writes.push(p)};
  const objects=new Map(),MEDIA={
   async put(k,bytes){if(objects.has(k))return null;const v={data:bytes,size:bytes.length,etag:'etag'};objects.set(k,v);return v;},
   async head(k){return objects.get(k)||null;},
   async get(k,opts){r2Reads++;const v=objects.get(k);return v&&opts.onlyIf.etagMatches===v.etag?{...v,body:new Response(v.data).body}:null;},
   async delete(k){objects.delete(k);}
  };
  const env={DB:db,MEDIA,PRODUCTION_MEDIA:'1',EXPLORE_CATALOGUE_SNAPSHOT:snapshot};
  const deps={verifyToken:async token=>{if(!token)throw Error('no token');return {uid:token,provider:token==='guest'?'anonymous':'google.com'};},accountCheck:async(_,uid)=>uid!=='revoked',claimsFor:token=>({auth_time:1,name:token==='cook'?'Google Cook':'Other Cook'}),boundedJson:r=>r.json(),edge,ctx};
  let base='https://example.test/community/explore';
  async function req(method,suffix='',who=null,body=null,type='application/json',expected=200,extraHeaders={}){
   const r=new Request(base+suffix,{method,headers:{Origin:'https://hatri.app',...extraHeaders,...(who?{Authorization:'Bearer '+who}:{}),...(body?{'Content-Type':type}:{})},...(body?{body:type==='application/json'?JSON.stringify(body):body}:{})});
   const result=await exploreResponse(r,env,new URL(r.url),{'Content-Type':'application/json','Cache-Control':'no-store'},deps);
   assert.equal(result.status,expected,await result.clone().text());return result;
  }
  // A fresh isolated deployment has only community migrations. Demonstrate
  // that CORS alone passes, while actual Explore/profile reads fail until a
  // verified catalogue is imported. Then exercise the full upload flow.
  await req('GET','/status',null,null,'application/json',503);
  await req('GET','',null,null,'application/json',503);
  await req('GET','?mine=1','cook',null,'application/json',503);
  sql('schema',catalogue);
  sql('run','INSERT INTO catalog_v_snapshots VALUES(?,?)',[snapshot,'{}']);
  sql('run','INSERT INTO catalog_v_recipes VALUES(?,?,?,?,?,?)',[snapshot,'dish','Aloo Paratha','आलू पराठा','vegetarian','{}']);
  // Run the migration against an existing post so the legacy defaults are exercised.
  const oldId='00000000-0000-4000-8000-000000000001';
  sql('run','INSERT INTO hatri_explore_posts(id,uid,recipe_name,username,width,height,size_bytes,created_at,published_at,etag) VALUES(?,?,?,?,?,?,?,?,?,?)',[oldId,'legacy','Aloo Paratha','Legacy Cook',30,20,20,1,2,'legacy']);
  assert.deepEqual(await (await req('GET','/status',null,null,'application/json',503)).json(),{ready:false,format:3});
  sql('schema',detailsMigration);
  assert.deepEqual(await (await req('GET','/status')).json(),{ready:true,format:3});
  const [legacy]=(await (await req('GET')).json()).items;
  assert.equal(legacy.mapped,true);assert.equal(legacy.caption,'');assert.deepEqual(legacy.tags,[]);
  sql('run','UPDATE hatri_explore_posts SET username=?,caption=? WHERE id=?',['Chutiya1','2025550147',oldId]);
  const [masked]=(await (await req('GET')).json()).items;
  assert.equal(masked.username,'Hatri cook');assert.equal(masked.caption,'');assert.equal(masked.recipeName,'Aloo Paratha');
  sql('run','DELETE FROM hatri_explore_posts WHERE id=?',[oldId]);
  await cleanupExplore(env,Date.now()+10800000);
  const details={dishName:'घर की थाली',mapped:false,caption:'रविवार का खाना\nMake it spicy',tags:['घर','weekend']};
  const upload=async(data,who='custom',expected=201,bytes=jpeg)=>{
   const form=new FormData();
   form.append('details',JSON.stringify(data));
   form.append('photo',new Blob([bytes],{type:'image/jpeg'}),'photo.jpg');
   // Submit the encoded wire bytes. Cancelling Undici's live FormData
   // encoder can close its stream before the encoder finishes on Node 24.
   const body=new Response(form);
   return req('POST','',who,await body.arrayBuffer(),body.headers.get('Content-Type'),expected);
  };
  await upload({...details,dishName:'Aloo Paratha'},'custom',400);
  await upload({...details,mapped:true},'custom',400);
  await upload({...details,caption:'a'.repeat(501)},'custom',400);
  await upload({...details,tags:Array(6).fill('a')},'custom',400);
  await upload(details,'custom',400,new Uint8Array(540*1024));
  await upload(details,'guest',403);
  for(const fields of [{dishName:'चूतिया'},{caption:'f.u.c.k'},{tags:['behenchod']},
    {dishName:'Chutiya1'},{caption:'202-555-0147'},{tags:['20255','50147']},{caption:'20255',tags:['50147']}]){
   await upload({...details,...fields},'custom',400);
  }
  await req('POST','','custom',{action:'profile',name:'asshole'},'application/json',400);
  await req('POST','','custom',{action:'profile',name:'2025550147'},'application/json',400);
  assert.equal(objects.size,0,'no blocked photo was stored');
  assert.equal(sql('first','SELECT count(*) AS n FROM hatri_media_budget').n,0);
  const {id:customId}=await (await upload(details)).json();
  assert.equal((await (await upload(details,'custom',429)).json()).error,'media_cooldown');
  sql('run',"UPDATE hatri_media_budget SET used=100 WHERE scope='global'");
  assert.equal((await (await upload(details,'second',429)).json()).error,'media_service_budget');
  assert.equal(sql('first',"SELECT used FROM hatri_media_budget WHERE scope='user:second'"),null);
  sql('run',"UPDATE hatri_media_budget SET used=1 WHERE scope='global'");
  sql('run',"UPDATE hatri_media_budget SET used=5 WHERE scope='user:custom'");
  assert.equal((await (await upload(details,'custom',429)).json()).error,'media_daily_budget');
  env.writeLimited=true;
  assert.equal((await (await upload(details,'second',429)).json()).error,'media_service_budget');
  delete env.writeLimited;
  const [custom]=(await (await req('GET')).json()).items;
  assert.equal(custom.recipeName,details.dishName);assert.equal(custom.mapped,false);
  assert.equal(custom.caption,details.caption);assert.deepEqual(custom.tags,details.tags);
  await req('POST','','other',{action:'edit',id:customId,...details},'application/json',403);
  await req('POST','','custom',{action:'edit',id:customId,...details,caption:'go die'},'application/json',400);
  await req('POST','','custom',{action:'edit',id:customId,...details,tags:['202','555','0147']},'application/json',400);
  assert.equal((await (await req('GET')).json()).items[0].caption,details.caption);
  const linked={...details,dishName:'Aloo Paratha',mapped:true,caption:'New caption'};
  await req('POST','','custom',{action:'edit',id:customId,...linked});
  const [updated]=(await (await req('GET','?mine=1','custom')).json()).items;
  assert.equal(updated.mapped,true);assert.equal(updated.caption,'New caption');
  const getMigration=name=>fs.readFileSync(path.join(root,'cloudflare/migrations',name),'utf8');
  sql('schema',getMigration('0009_discussions.sql')+getMigration('0015_discussion_public_profiles.sql')+getMigration('0016_community_blocks.sql')+getMigration('0017_ios_community_review.sql'));
  env.PRODUCTION_COMMUNITY_REVIEW='1';
  assert.deepEqual((await (await req('GET')).json()).items,[]);
  assert.equal((await (await req('GET','?mine=1','custom')).json()).items[0].reviewed,0);
  await req('GET','/'+customId+'/photo',null,null,'application/json',404);
  await req('GET','/'+customId+'/photo','other',null,'application/json',404);
  const preview=await req('GET','/'+customId+'/photo','custom');
  assert.match(preview.headers.get('Cache-Control'),/no-store/);
  assert.equal((await preview.arrayBuffer()).byteLength,jpeg.length-8);
  r2Reads=0;
  env.PRODUCTION_COMMUNITY_BLOCKING='1';
  sql('run','INSERT INTO hatri_community_blocks(blocker,blocked,created_at) VALUES(?,?,?)',['custom','other',Date.now()]);
  const blocks=(await (await req('GET','?blocks=1','custom')).json()).blocks;
  assert.equal(blocks.length,1);assert.match(blocks[0].handle,/^[a-f0-9]{64}$/);assert.equal(Object.hasOwn(blocks[0],'blocked'),false);
  assert.deepEqual((await (await req('GET','?blocks=1','other')).json()).blocks,[]);
  await req('POST','','custom',{action:'unblock',handle:blocks[0].handle},'application/json',200);
  assert.deepEqual((await (await req('GET','?blocks=1','custom')).json()).blocks,[]);
  delete env.PRODUCTION_COMMUNITY_BLOCKING;
  const approve={action:'approveRehearsal',id:customId,revision:1};
  const postApproval=(expected,who='custom')=>req('POST','',who,approve,'application/json',expected);
  await postApproval(403);
  const reviewerHash=who=>require('node:crypto').createHash('sha256').update(who).digest('hex');
  Object.assign(env,{HATRI_REHEARSAL_DEPLOYMENT:'test',APPLE_CLIENT_ID:'app.hatri.mobile.rehearsal',REHEARSAL_REVIEWER_SHA256:reviewerHash('custom')});
  await postApproval(403); // wrong host
  await req('GET','?review=1','custom',null,'application/json',403);
  const previousBase=base;
  base='https://hatri-ios-rehearsal.kinjangid09.workers.dev/community/explore';
  const pendingPhoto=async()=> (await (await req('GET','?mine=1','custom')).json()).items[0];
  // Instant sharing requires every isolation signal, even with a copied flag.
  env.REHEARSAL_INSTANT_PHOTOS='1';
  const feed=async who=>(await (await req('GET','',who)).json()).items;
  const rehearsalBase=base;
  base=previousBase;
  assert.deepEqual(await feed(),[]);
  base=rehearsalBase;
  env.APPLE_CLIENT_ID='app.hatri.mobile';
  assert.deepEqual(await feed(),[]);
  env.APPLE_CLIENT_ID='app.hatri.mobile.rehearsal';
  delete env.HATRI_REHEARSAL_DEPLOYMENT;
  assert.deepEqual(await feed(),[]);
  env.HATRI_REHEARSAL_DEPLOYMENT='test';
  assert.equal((await feed())[0].id,customId);
  assert.equal((await pendingPhoto()).reviewed,undefined);
  await postApproval(403);
  await req('GET','?review=1','custom',null,'application/json',403);
  const instant=await (await upload(details,'instant')).json();
  assert.equal(instant.pendingReview,undefined);
  assert.equal((await feed('custom')).some(p=>p.id===instant.id),true);
  assert.equal((await (await req('GET','/'+instant.id+'/photo')).arrayBuffer()).byteLength,jpeg.length-8);
  const editInstant=await req('POST','','instant',{action:'edit',id:instant.id,...linked});
  assert.equal((await editInstant.json()).pendingReview,undefined);
  assert.equal((await feed()).find(p=>p.id===instant.id).caption,linked.caption);
  await req('POST','','instant',{action:'delete',id:instant.id});
  assert.equal((await feed()).some(p=>p.id===instant.id),false);
  await req('GET','/'+instant.id+'/photo',null,null,'application/json',404);
  r2Reads=0;
  delete env.REHEARSAL_INSTANT_PHOTOS;
  assert.deepEqual(await feed(),[]);
  assert.equal((await pendingPhoto()).rehearsalRevision,1);
  assert.equal((await (await req('GET','','custom')).json()).items[0].rehearsalRevision,undefined);
  env.REHEARSAL_REVIEWER_SHA256=reviewerHash('other');
  assert.equal((await pendingPhoto()).rehearsalRevision,undefined);
  await postApproval(403);
  const queue=(who='other',status=200,suffix='')=>req('GET','?review=1'+suffix,who,null,'application/json',status);
  const imageQuery='&id='+customId+'&revision=1';
  await queue('guest',403);await queue('custom',403);await queue('custom',403,imageQuery);
  await queue('other',400,'&mine=1');
  await queue('other',400,'&after=bad');
  env.REHEARSAL_REVIEWER_SHA256=reviewerHash('revoked');
  await queue('revoked',403);await queue('revoked',403,imageQuery);
  env.REHEARSAL_REVIEWER_SHA256=reviewerHash('other');
  const reviewerProfile=await (await req('GET','?mine=1','other')).json();
  assert.equal(reviewerProfile.canReview,true);
  assert.deepEqual(reviewerProfile.items,[]);
  assert.deepEqual((await (await req('GET','','other')).json()).items,[]);
  await req('GET','/'+customId+'/photo','other',null,'application/json',404);
  const listing=await queue();
  assert.equal(listing.headers.get('Cache-Control'),'private, no-store');
  const first=(await listing.json()).item;
  assert.equal(first.id,customId);assert.equal(first.revision,1);assert.equal(first.caption,'New caption');
  assert.equal('uid' in first,false);
  const sample=await queue('other',200,imageQuery);
  assert.equal(sample.headers.get('Cache-Control'),'private, no-store');
  assert.equal((await sample.arrayBuffer()).byteLength,jpeg.length-8);
  assert.equal(r2Reads,1);r2Reads=0;
  const addition=await (await upload(details,'extra')).json();
  const page=await (await queue()).json();
  assert.ok(page.next);
  const later=await (await queue('other',200,'&after='+encodeURIComponent(page.next))).json();
  assert.equal(new Set([page.item.id,later.item.id]).size,2);assert.equal(later.next,null);
  const submitted=[page.item,later.item].find(item=>item.id===addition.id);
  // Finishing the upload sets its ETag, which advances the review revision.
  const otherApproval={action:'approveRehearsal',id:addition.id,revision:submitted.revision};
  await queue('other',200,'&id='+addition.id+'&revision='+submitted.revision);
  assert.equal(r2Reads,1);r2Reads=0;
  await req('POST','','extra',otherApproval,'application/json',403);
  await req('POST','','other',{action:'delete',id:addition.id},'application/json',404);
  const approved=await req('POST','','other',otherApproval);
  assert.equal((await approved.json()).reviewed,true);
  assert.equal((await (await req('GET')).json()).items[0].id,addition.id);
  await queue('other',409,'&id='+addition.id+'&revision='+submitted.revision);
  await req('POST','','extra',{action:'delete',id:addition.id});
  assert.equal((await (await queue()).json()).item.id,customId);
  await req('POST','','other',{...approve,revision:99},'application/json',409);
  env.REHEARSAL_REVIEWER_SHA256=reviewerHash('custom');
  sql('run','UPDATE hatri_explore_posts SET caption=? WHERE id=?',['Edited',customId]);
  await postApproval(409);
  await queue('custom',409,imageQuery);
  assert.equal((await pendingPhoto()).reviewed,0);
  approve.revision=(await pendingPhoto()).rehearsalRevision;
  assert.equal(approve.revision,2);
  assert.equal((await (await postApproval(200)).json()).reviewed,true);
  await postApproval(409);
  base=previousBase;
  delete env.HATRI_REHEARSAL_DEPLOYMENT;delete env.REHEARSAL_REVIEWER_SHA256;delete env.APPLE_CLIENT_ID;
  assert.equal((await (await req('GET')).json()).items[0].reviewed,1);
  env.EXPLORE_CATALOGUE_SNAPSHOT='b'.repeat(64);
  const [archived]=(await (await req('GET')).json()).items;
  assert.equal(archived.id,customId);assert.equal(archived.mapped,false);
  env.EXPLORE_CATALOGUE_SNAPSHOT=snapshot;
  await req('GET','/'+customId+'/photo');
  await req('POST','','custom',{action:'edit',id:customId,...linked,caption:'edited again'});
  await req('GET','/'+customId+'/photo',null,null,'application/json',404);
  await Promise.all(writes);
  assert.equal(r2Reads,1,'unapproved edited photo cannot use cached bytes');
  r2Reads=0;
  assert.deepEqual((await (await req('GET')).json()).items,[]);
  // Production shares completed photos across clients, including earlier pending uploads.
  env.EXPLORE_INSTANT_PHOTOS='0';
  assert.deepEqual(await feed(),[]);
  env.EXPLORE_INSTANT_PHOTOS='1';
  env.HATRI_REHEARSAL_DEPLOYMENT='test';
  assert.deepEqual(await feed(),[]);
  delete env.HATRI_REHEARSAL_DEPLOYMENT;
  assert.equal((await feed())[0].id,customId);
  assert.equal((await feed('other'))[0].id,customId);
  const shared=await req('GET','/'+customId+'/photo');
  assert.equal(shared.headers.get('X-Hatri-Photo-Cache'),'HIT');
  assert.equal(r2Reads,0,'sharing reuses the already cached photo');
  await postApproval(403);
  const live=await (await upload(details,'live')).json();
  assert.equal(live.pendingReview,undefined);
  await req('POST','','live',{action:'edit',id:live.id,...linked});
  assert.equal((await feed()).find(p=>p.id===live.id).caption,linked.caption);
  await req('POST','','live',{action:'delete',id:live.id});
  await req('GET','/'+live.id+'/photo',null,null,'application/json',404);
  delete env.EXPLORE_INSTANT_PHOTOS;
  assert.deepEqual(await feed(),[]);
  delete env.PRODUCTION_COMMUNITY_REVIEW;
  await req('POST','','custom',{action:'delete',id:customId});
  await cleanupExplore(env,Date.now()+10800000);
  const suffix='?recipe=Aloo+Paratha';
  await req('POST',suffix,null,jpeg,'image/jpeg',401);
  await req('POST',suffix,'guest',jpeg,'image/jpeg',403);
  await req('POST',suffix,'revoked',jpeg,'image/jpeg',403);
  await req('POST','?recipe=Invented&username=homecook','cook',jpeg,'image/jpeg',400);
  await req('POST',suffix,'cook',jpeg.slice(0,-1),'image/jpeg',400);
  const {id}=await(await req('POST',suffix,'cook',jpeg,'image/jpeg',201)).json();
  const anonymous=(await(await req('GET')).json()).items[0];
  assert.equal(anonymous.recipeName,'Aloo Paratha');assert.equal(anonymous.username,'Google Cook');assert.equal(anonymous.likes,0);assert.equal(anonymous.owner,false);assert.equal(Object.hasOwn(anonymous,'uid'),false);
  const image=await req('GET','/'+id+'/photo');assert.equal(image.headers.get('Content-Type'),'image/jpeg');assert.equal((await image.arrayBuffer()).byteLength,jpeg.length-8);assert.equal(image.headers.get('X-Hatri-Photo-Cache'),'MISS');
  await Promise.all(writes);assert.equal(r2Reads,1);
  const again=await req('GET','/'+id+'/photo');assert.equal(again.headers.get('X-Hatri-Photo-Cache'),'HIT');assert.equal((await again.arrayBuffer()).byteLength,jpeg.length-8);assert.equal(r2Reads,1);
  const conditional=await req('GET','/'+id+'/photo',null,null,'application/json',304,{'If-None-Match':image.headers.get('ETag')});assert.equal((await conditional.arrayBuffer()).byteLength,0);assert.equal(r2Reads,1);
  assert.equal((await req('HEAD','/'+id+'/photo')).headers.get('Content-Length'),String(jpeg.length-8));
  await req('POST',suffix,'cook',jpeg,'image/jpeg',429);
  env.PRODUCTION_COMMUNITY_REVIEW='1';
  const pending=await (await upload(details,'second')).json();
  assert.equal(pending.pendingReview,true);
  assert.equal((await (await req('GET','','second')).json()).items[0].id,pending.id);
  assert.equal((await (await req('GET','','cook')).json()).items.some(p=>p.id===pending.id),false);
  await req('POST','','second',{action:'delete',id:pending.id});
  await cleanupExplore(env,Date.now()+10800000);
  delete env.PRODUCTION_COMMUNITY_REVIEW;
  const like={action:'like',id,liked:true};
  await req('POST','','guest',like,'application/json',403);
  for(let i=0;i<2;i++)assert.deepEqual(await(await req('POST','','other',like)).json(),{likes:1,liked:true});
  assert.equal((await(await req('GET','','other')).json()).items[0].liked,true);
  assert.deepEqual(await(await req('POST','','other',{...like,liked:false})).json(),{likes:0,liked:false});
  await req('POST','','other',like);
  await req('POST','','other',{action:'report',id,reason:'spam'});
  env.PRODUCTION_COMMUNITY_BLOCKING='1';
  assert.equal((await (await req('GET','','other')).json()).blocking,true);
  assert.deepEqual(await (await req('POST','','other',{action:'block',id})).json(),{blocked:true});
  assert.equal((await (await req('GET','','other')).json()).items.some(item=>item.id===id),false);
  assert.equal((await (await req('GET','','cook')).json()).items.some(item=>item.id===id),true);
  delete env.PRODUCTION_COMMUNITY_BLOCKING;
  await req('POST','','other',{action:'delete',id},'application/json',403);
  sql('run','INSERT INTO hatri_kitchen_erasure VALUES(?,?)',['other',Date.now()]);
  assert.equal((await(await req('GET')).json()).items[0].likes,0);
  assert.deepEqual((await(await req('GET','?mine=1','cook')).json()).profile,{name:'Google Cook',customName:''});
  await req('POST','','guest',{action:'profile',name:'Guest'},'application/json',403);
  await req('POST','','revoked',{action:'profile',name:'Revoked'},'application/json',403);
  await req('POST','','cook',{action:'profile',name:'cook@example.com'},'application/json',400);
  await req('POST','','cook',{action:'profile',name:'newname'});
  await req('POST','','cook',{action:'edit',id,recipeName:'Aloo Paratha'});
  const mine=(await(await req('GET','?mine=1','cook')).json());
  assert.equal(mine.items[0].username,'newname');assert.deepEqual(mine.profile,{name:'newname',customName:'newname'});
  assert.equal((await(await req('GET')).json()).items[0].username,'newname');
  assert.deepEqual((await(await req('GET','?mine=1','other')).json()).items,[]);
  await req('POST','','cook',{action:'profile',name:''});
  assert.equal((await(await req('GET')).json()).items[0].username,'Google Cook');
  await req('POST','','cook',{action:'profile',name:'newname'});
  sql('run','INSERT INTO hatri_kitchen_erasure VALUES(?,?)',['cook',Date.now()]);
  assert.deepEqual((await(await req('GET')).json()).items,[]);
  assert.equal(sql('first','SELECT count(*) n FROM hatri_explore_profiles').n,0);
  await req('POST','','cook',{action:'profile',name:'No'},'application/json',410);
  await req('GET','/'+id+'/photo',null,null,'application/json',404);
  await req('GET','/'+id+'/photo',null,null,'application/json',404,{'If-None-Match':image.headers.get('ETag')});assert.equal(r2Reads,1,'removed photo cannot be served even from warm edge cache');
  assert.equal(sql('first','SELECT count(*) n FROM hatri_explore_garbage').n,1);
  await cleanupExplore({...env,MEDIA:{...MEDIA,delete:async()=>{throw Error('retry');}}},Date.now()+10800000);
  assert.equal(sql('first','SELECT count(*) n FROM hatri_explore_garbage').n,1);
  await cleanupExplore(env,Date.now()+10800000);assert.equal(objects.size,0);
  assert.equal(sql('first','SELECT count(*) n FROM hatri_explore_garbage').n,0);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('Cloudflare Explore publication gate rejects an unready or old backend',async()=>{
 const {check}=require('../scripts/check-explore-release.cjs');
 await check(async()=>new Response(JSON.stringify({ready:true,format:3})));
 await assert.rejects(check(async()=>new Response(JSON.stringify({ready:true,format:2}))));
 await assert.rejects(check(async()=>new Response(JSON.stringify({ready:true,format:1}))));
 await assert.rejects(check(async()=>new Response('{}',{status:503})));
 await assert.rejects(check(async()=>new Response(JSON.stringify({ready:true,format:0}))));
});
