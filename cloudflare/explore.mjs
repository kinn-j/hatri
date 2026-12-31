import {allowsCommunityText,communityDetailsIssue,communityBlockingEnabled,communityPublication,communityTermsAccepted,blockCommunityAuthor,listCommunityBlocks,unblockCommunityAuthor,blockFilter,isCommunityBlocked} from './community-blocks.mjs';
import {isHatriCommunityOrigin,isNativeOrigin} from './site-origins.mjs';
// Public recipe photographs; immutable private R2 objects gated by D1.
export const EXPLORE_PATH='/community/explore';
export const MAX_PHOTO=512*1024;
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SNAP=/^[0-9a-f]{64}$/;
const key=id=>'explore/'+id+'.jpg';
const DAY=86400000;
const reasons=['spam','harmful','privacy','copyright','other'];
const validText=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n&&v===v.trim()&&!/[\x00-\x1f\x7f<>]/.test(v);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys;
// Canvas uploads baseline JPEG. Strip every APP/COM segment (EXIF/GPS, comments)
// before persisting; reject extra scans/markers or bytes after the final EOI.
export function cleanJPEG(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<20||bytes.length>MAX_PHOTO||bytes[0]!==255||bytes[1]!==216)throw Error('invalid_photo');
 let i=2,width=0,height=0,scan=false;
 const chunks=[bytes.slice(0,2)];
 while(i<bytes.length){
  const start=i;
  if(bytes[i++]!==255)throw Error('invalid_photo');
  const marker=bytes[i++];
  if(marker===0||marker===255||marker===216||marker===217||marker===1||(marker>=208&&marker<=215)||i+2>bytes.length)throw Error('invalid_photo');
  const len=bytes[i]*256+bytes[i+1],end=i+len;
  if(len<2||end>bytes.length)throw Error('invalid_photo');
  if(marker===192){
   if(width||len<11||bytes[i+2]!==8)throw Error('invalid_photo');
   height=bytes[i+3]*256+bytes[i+4];width=bytes[i+5]*256+bytes[i+6];
   if(!width||!height||width>1600||height>1600)throw Error('invalid_photo');
  }else if(marker>=193&&marker<=207&&marker!==196&&marker!==204)throw Error('invalid_photo');
  if(marker===218){
   if(!width||len<6)throw Error('invalid_photo');
   for(let p=end;p<bytes.length;p++){
    if(bytes[p]!==255)continue;
    const next=bytes[++p];
    if(next===0||(next>=208&&next<=215))continue;
    if(next===217&&p===bytes.length-1){scan=true;break;}
    throw Error('invalid_photo');
   }
   if(!scan)throw Error('invalid_photo');
   chunks.push(bytes.slice(start));break;
  }
  if(!(marker>=224&&marker<=239)&&marker!==254)chunks.push(bytes.slice(start,end));
  i=end;
 }
 if(!scan)throw Error('invalid_photo');
 const data=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));let p=0;
 for(const c of chunks){data.set(c,p);p+=c.length;}
 return {data,width,height};
}
async function readBytes(request,limit){
 const length=request.headers.get('Content-Length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))throw Error('invalid_photo');
 if(!request.body)throw Error('invalid_photo');
 const reader=request.body.getReader();let total=0;const chunks=[];
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;
   if((total+=value.length)>limit)throw Error('invalid_photo');chunks.push(value);
  }
 }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
 if(length!==null&&Number(length)!==total)throw Error('invalid_photo');
 const data=new Uint8Array(total);let p=0;for(const c of chunks){data.set(c,p);p+=c.length;}
 return data;
}
function validDetails(body){
 return validText(body.dishName,140)&&typeof body.mapped==='boolean'&&
  typeof body.caption==='string'&&body.caption.length<=500&&body.caption===body.caption.trim()&&
  !/[\x00-\x09\x0b-\x1f\x7f]/.test(body.caption)&&
  Array.isArray(body.tags)&&body.tags.length<=5&&body.tags.every(tag=>validText(tag,30));
}
function publicPhotoDetails(row){
 const item={...row,mapped:!!row.mapped,tags:JSON.parse(row.tags),owner:!!row.owner,liked:!!row.liked,url:EXPLORE_PATH+'/'+row.id+'/photo'};
 if(!allowsCommunityText(item.username))item.username='Hatri cook';
 if(communityDetailsIssue({dishName:item.recipeName,caption:item.caption,tags:item.tags})){
  if(!allowsCommunityText(item.recipeName)){item.recipeName='Hatri';item.mapped=false;}
  item.caption='';
  item.tags=[];
 }
 return item;
}
async function activeSnapshot(env){
 const pinned=env.EXPLORE_CATALOGUE_SNAPSHOT||env.CATALOGUE_PREVIEW_SNAPSHOT;
 if(pinned){if(!SNAP.test(pinned))throw Error('catalogue_unavailable');return pinned;}
 const {results=[]}=await env.DB.prepare('SELECT snapshot FROM catalog_v_snapshots LIMIT 2').bind().all();
 if(results.length!==1||!SNAP.test(results[0].snapshot))throw Error('catalogue_unavailable');
 return results[0].snapshot;
}
export const EXPLORE_SCHEMA_NAMES=Object.freeze(['hatri_explore_profiles','hatri_explore_profile_guard','hatri_explore_profile_update_guard','hatri_explore_profile_erasure','hatri_explore_posts','hatri_explore_likes','hatri_explore_reports','hatri_explore_garbage','hatri_explore_reserve','hatri_explore_update_guard','hatri_explore_enqueue','hatri_explore_like_guard','hatri_explore_like_add','hatri_explore_like_remove','hatri_explore_report_guard','hatri_explore_erasure']);
export async function cleanupExplore(env,now=Date.now()){
 if(env?.PRODUCTION_MEDIA!=='1'||!env.MEDIA)return;
 const stmt=(sql,...args)=>env.DB.prepare(sql).bind(...args);
 // Old Workers/DBs can coexist during the additive migration.
 const ready=await stmt("SELECT name FROM sqlite_master WHERE name='hatri_explore_garbage'").first();if(!ready)return;
 await stmt('DELETE FROM hatri_explore_posts WHERE id IN (SELECT id FROM hatri_explore_posts WHERE published_at IS NULL AND created_at<? LIMIT 100)',now-3600000).run();
 const {results=[]}=await stmt('SELECT id FROM hatri_explore_garbage WHERE not_before<=? ORDER BY not_before LIMIT 100',now).all();
 for(const {id} of results){if(!ID.test(id))continue;try{
  await env.MEDIA.delete(key(id));await stmt('DELETE FROM hatri_explore_garbage WHERE id=? AND not_before<=?',id,now).run();
 }catch{/* retry from durable queue */}}
}
export async function exploreResponse(request,env,url,headers,{verifyToken,accountCheck,boundedJson,claimsFor,ctx,edge=globalThis.caches?.default}){
 const origin=request.headers.get('Origin');
 headers.Vary='Origin';if(isHatriCommunityOrigin(origin,env))headers['Access-Control-Allow-Origin']=origin;
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!isHatriCommunityOrigin(origin,env))return reply({error:'forbidden'},403);
 if(env?.PRODUCTION_MEDIA!=='1'||!env.MEDIA||!env.DB)return reply({error:'explore_disabled'},503);
 const path=url.pathname===EXPLORE_PATH?'':url.pathname.slice(EXPLORE_PATH.length+1);
 const photo=/^([0-9a-f-]+)\/photo$/.exec(path);
 if(path&&path!=='status'&&(!photo||!ID.test(photo[1])))return reply({error:'not_found'},404);
 if(request.method==='OPTIONS'){
  const methods=path?['GET','HEAD']:['GET','POST'];
  const requested=(request.headers.get('Access-Control-Request-Headers')||'').toLowerCase().split(',').map(v=>v.trim()).filter(Boolean);
  if(!isHatriCommunityOrigin(origin,env)||!methods.includes(request.headers.get('Access-Control-Request-Method'))||requested.some(v=>!['authorization','content-type','x-hatri-community-terms'].includes(v)))return reply({error:'forbidden'},403);
  return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':methods.join(', '),'Access-Control-Allow-Headers':'Authorization, Content-Type, X-Hatri-Community-Terms','Access-Control-Max-Age':'300'}});
 }
 const stmt=(sql,...args)=>env.DB.prepare(sql).bind(...args);
 const get=id=>stmt('SELECT * FROM hatri_explore_posts WHERE id=?',id).first();
 const q=url.searchParams;
 // Apply the same publication policy to listing, bytes, uploads, edits and
 // interactions. Leave stored review decisions intact.
 const {review,rehearsal}=communityPublication(env,url);
 const privatePreview=async row=>{
  const object=await env.MEDIA.get(key(row.id),{onlyIf:{etagMatches:row.etag}});
  if(!object||object.size>MAX_PHOTO||object.etag!==row.etag||object.size!==row.size_bytes||!object.body)return reply({error:'not_found'},404);
  const bytes=await new Response(object.body).arrayBuffer();
  if(bytes.byteLength!==row.size_bytes)return reply({error:'photo_unavailable'},503);
  return new Response(request.method==='HEAD'?null:bytes,{headers:{...headers,'Content-Type':'image/jpeg','Content-Length':String(row.size_bytes),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 };
 const keys=allowed=>[...q.keys()].every(k=>allowed.includes(k)&&q.getAll(k).length===1);
 try{
  if(path==='status'){
   if(request.method!=='GET'||url.search)return reply({error:'invalid_request'},400);
   const {results=[]}=await stmt('SELECT name FROM sqlite_master WHERE name IN ('+EXPLORE_SCHEMA_NAMES.map(()=>'?').join(',')+')',...EXPLORE_SCHEMA_NAMES).all();
   const snapshot=await activeSnapshot(env);
   const catalog=await stmt('SELECT name FROM catalog_v_recipes WHERE snapshot=? LIMIT 1',snapshot).first();
   const {results:columns=[]}=await stmt('PRAGMA table_info(hatri_explore_posts)').all();
   const ready=results.length===EXPLORE_SCHEMA_NAMES.length&&['recipe_mapped','caption','tags'].every(k=>columns.some(column=>column.name===k))&&!!catalog&&['get','put','delete','head'].every(k=>typeof env.MEDIA[k]==='function');
   return reply({ready,format:3},ready?200:503);
  }
  if(photo){
   if(!['GET','HEAD'].includes(request.method)||url.search)return reply({error:'invalid_request'},400);
   const row=await get(photo[1]);if(!row?.published_at||!row.etag)return reply({error:'not_found'},404);
   if(review&&row.reviewed!==1){
    // Authorized owner preview is never served from the shared image cache.
    const token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(request.headers.get('Authorization')||'')?.[1];
    if(!token)return reply({error:'not_found'},404);
    let owner;try{owner=await verifyToken(token);}catch{return reply({error:'not_found'},404);}
    if(owner.provider==='anonymous'||owner.uid!==row.uid||await accountCheck(token,owner.uid,claimsFor(token).auth_time,env.FIREBASE_WEB_API_KEY)!==true)return reply({error:'not_found'},404);
    return await privatePreview(row);
   }
   // The database publication gate runs BEFORE any edge-cache lookup or 304.
   // Cache bytes only, never the authorization/visibility decision or the feed.
   const etag='"'+encodeURIComponent(row.etag)+'"';
   const photoHeaders={...headers,'Content-Type':'image/jpeg','Content-Length':String(row.size_bytes),'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=60',ETag:etag};
   if(request.method==='HEAD'){
    const obj=await env.MEDIA.head(key(row.id));
    if(!obj||obj.etag!==row.etag||obj.size!==row.size_bytes)return reply({error:'not_found'},404);
    return new Response(null,{headers:photoHeaders});
   }
   // Synthetic cache URL is NOT a public endpoint. Immutable identity includes
   // the verified object version; cached bytes expire after one hour.
   const cacheKey=new Request(new URL('/__explore_photo_cache/'+row.id+'/'+encodeURIComponent(row.etag),url.origin),{method:'GET'});
   let saved;
   if(edge)try{saved=await edge.match(cacheKey);}catch{}
   let bytes;
   if(saved?.ok&&saved.headers.get('ETag')===etag&&saved.headers.get('Content-Length')===String(row.size_bytes)&&saved.headers.get('Content-Type')==='image/jpeg'){
    try{bytes=await saved.arrayBuffer();if(bytes.byteLength!==row.size_bytes)bytes=undefined;}catch{}
   }
   const hit=!!bytes;
   if(!bytes){
    const obj=await env.MEDIA.get(key(row.id),{onlyIf:{etagMatches:row.etag}});
    if(!obj||obj.etag!==row.etag||obj.size!==row.size_bytes||!obj.body)return reply({error:'not_found'},404);
    // A photo is bounded to 512 KiB. Complete the read before sending any
    // image bytes: never deliver/cache a truncated object as a successful JPEG.
    bytes=await new Response(obj.body).arrayBuffer();
    if(bytes.byteLength!==row.size_bytes)return reply({error:'photo_unavailable'},503);
    if(edge&&ctx)try{ctx.waitUntil(edge.put(cacheKey,new Response(bytes,{headers:{'Content-Type':'image/jpeg','Content-Length':String(row.size_bytes),'Cache-Control':'public, max-age=3600',ETag:etag}})).catch(()=>{}));}catch{}
   }
   photoHeaders['X-Hatri-Photo-Cache']=hit?'HIT':'MISS';
   if(request.headers.get('If-None-Match')?.split(',').map(v=>v.trim()).some(v=>v===etag||v==='W/'+etag||v==='*')){
    delete photoHeaders['Content-Length'];
    return new Response(null,{status:304,headers:photoHeaders});
   }
   return new Response(bytes,{headers:photoHeaders});
  }
  if(!['GET','POST'].includes(request.method))return reply({error:'method_not_allowed'},405);
  let identity=null,token=null;
  const raw=request.headers.get('Authorization');
  if(raw!==null||request.method==='POST'){
   token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(raw||'')?.[1];
   try{identity=await verifyToken(token);}catch{return reply({error:'unauthorized'},401);}
  }
  const uid=identity?.provider==='anonymous'?'':identity?.uid||'';
  // Only the isolated rehearsal Worker can admit a test moderator.
  // Ordinary profile and photo routes keep their existing owner restrictions.
  const rehearsalReviewer=async()=>{
   if(!review||!uid||!rehearsal||!SNAP.test(env.REHEARSAL_REVIEWER_SHA256||''))return false;
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid));
   return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('')===env.REHEARSAL_REVIEWER_SHA256;
  };
  const googleName=()=>{
   const name=String(token?claimsFor(token)?.name||'':'').trim().slice(0,40).trim();
   return validText(name,40)&&allowsCommunityText(name)&&!/@[^\s]+\.[^\s]+/.test(name)?name:'Hatri cook';
  };
  const readProfile=async()=>{
   const row=await stmt('SELECT custom_name,display_name FROM hatri_explore_profiles WHERE uid=?',uid).first();
   return {name:row?.display_name&&allowsCommunityText(row.display_name)?row.display_name:googleName(),customName:row?.custom_name||''};
  };
  if(request.method==='GET'&&q.has('review')){
   headers['Cache-Control']='private, no-store';
   if(q.get('review')!=='1'||!await rehearsalReviewer())return reply({error:'forbidden'},403);
   if(env.readLimited)return reply({error:'explore_unavailable'},429);
   if(await accountCheck(token,uid,claimsFor(token).auth_time,env.FIREBASE_WEB_API_KEY)!==true||
      await stmt('SELECT 1 AS erased FROM hatri_kitchen_erasure WHERE uid=?',uid).first())return reply({error:'forbidden'},403);
   if(q.has('id')){
    if(!keys(['review','id','revision'])||!ID.test(q.get('id'))||!/^([1-9]\d{0,14})$/.test(q.get('revision')))return reply({error:'invalid_query'},400);
    const row=await get(q.get('id'));
    if(!row?.published_at||!row.etag||row.reviewed!==0||row.review_version!==Number(q.get('revision')))return reply({error:'review_changed'},409);
    return await privatePreview(row);
   }
   if(!keys(['review','after']))return reply({error:'invalid_query'},400);
   const after=q.get('after'),cursor=after&&/^(\d{1,16}):([0-9a-f-]{36})$/.exec(after);
   if(after!==null&&(!cursor||!ID.test(cursor[2])||!Number.isSafeInteger(Number(cursor[1]))))return reply({error:'invalid_query'},400);
   // Oldest first. The cursor remains valid after approval or deletion.
   const {results=[]}=await stmt('SELECT id,recipe_name AS recipeName,username,caption,tags,review_version AS revision,published_at AS publishedAt FROM hatri_explore_posts WHERE reviewed=0 AND published_at IS NOT NULL AND etag IS NOT NULL'+
    (cursor?' AND (published_at,id)>(?,?)':'')+' ORDER BY published_at,id LIMIT 2',...(cursor?[Number(cursor[1]),cursor[2]]:[])).all();
   const item=results[0];
   return reply({item:item?{...item,tags:JSON.parse(item.tags)}:null,next:results.length>1?item.publishedAt+':'+item.id:null});
  }
  if(request.method==='GET'&&q.has('blocks')){
   if(!keys(['blocks'])||q.get('blocks')!=='1'||!uid||!communityBlockingEnabled(env))return reply({error:'forbidden'},403);
   if(await accountCheck(token,uid,claimsFor(token).auth_time,env.FIREBASE_WEB_API_KEY)!==true)return reply({error:'account_check_failed'},403);
   return reply({blocks:await listCommunityBlocks(env,uid)});
  }
  if(request.method==='GET'){
   if(!keys(['after','mine'])||(q.has('mine')&&(q.get('mine')!=='1'||!uid)))return reply({error:'invalid_query'},400);
   const after=q.get('after'),cursor=after&&/^(\d{1,16}):([0-9a-f-]{36})$/.exec(after);
   if(after&&(!cursor||!ID.test(cursor[2])||!Number.isSafeInteger(Number(cursor[1]))))return reply({error:'invalid_query'},400);
   if(env.readLimited&&!q.has('mine'))return reply({error:'explore_unavailable'},429);
   const snapshot=await activeSnapshot(env);
   const canReview=q.has('mine')&&await rehearsalReviewer();
   const args=[uid,uid,snapshot];let filter='';
   if(review){filter+=' AND (p.reviewed=1 OR p.uid=?)';args.push(uid);}
   if(uid&&communityBlockingEnabled(env)){filter+=blockFilter('p');args.push(uid,uid);}
   if(q.has('mine')){filter+=' AND p.uid=?';args.push(uid);}
   if(cursor){filter+=' AND (p.published_at,p.id)<(?,?)';args.push(Number(cursor[1]),cursor[2]);}
   const {results=[]}=await stmt('SELECT '+(canReview?'p.review_version AS rehearsalRevision,':'')+(review?'p.reviewed AS reviewed,':'')+'p.id,p.recipe_name AS recipeName,CASE WHEN c.name IS NULL THEN 0 ELSE p.recipe_mapped END AS mapped,p.caption,p.tags,'+(review?'p.username':'COALESCE(pr.display_name,p.username)')+' AS username,p.width,p.height,p.like_count AS likes,p.published_at AS publishedAt,(p.uid=?) AS owner,EXISTS(SELECT 1 FROM hatri_explore_likes l WHERE l.id=p.id AND l.uid=?) AS liked FROM hatri_explore_posts p LEFT JOIN hatri_explore_profiles pr ON pr.uid=p.uid LEFT JOIN catalog_v_recipes c ON p.recipe_mapped=1 AND c.snapshot=? AND c.name=p.recipe_name WHERE p.published_at IS NOT NULL'+filter+' ORDER BY p.published_at DESC,p.id DESC LIMIT 25',...args).all();
   const page=results.slice(0,24),last=page.at(-1);
   return reply({...(canReview?{canReview:true}:{}),items:page.map(publicPhotoDetails),next:results.length>24?last.publishedAt+':'+last.id:null,...(uid&&communityBlockingEnabled(env)?{blocking:true}:{}),...(q.has('mine')?{profile:await readProfile()}:{})});
  }
  if(!uid)return reply({error:'registered_account_required'},403);
  if(await stmt('SELECT 1 AS erased FROM hatri_kitchen_erasure WHERE uid=?',uid).first())return reply({error:'kitchen_erased'},410);
  const claims=claimsFor(token);
  if(await accountCheck(token,uid,claims.auth_time,env.FIREBASE_WEB_API_KEY)!==true)return reply({error:'account_check_failed'},403);
  const recipeExists=async name=>validText(name,140)&&!!(await stmt('SELECT name FROM catalog_v_recipes WHERE snapshot=? AND name=?',await activeSnapshot(env),name).first());
  const contentType=request.headers.get('Content-Type')||'';
  if(contentType==='image/jpeg'||contentType.startsWith('multipart/form-data;')){
   if(isNativeOrigin(origin)&&!communityTermsAccepted(request))return reply({error:'community_terms_required'},403);
   if(env.writeLimited)return reply({error:'media_service_budget'},429);
   let details,image;
   if(contentType==='image/jpeg'){
    if(!keys(['recipe','username'])||!(await recipeExists(q.get('recipe'))))return reply({error:'invalid_recipe_or_username'},400);
    details={dishName:q.get('recipe'),mapped:true,caption:'',tags:[]};
    image=cleanJPEG(await readBytes(request,MAX_PHOTO));
   }else{
    if(url.search)return reply({error:'invalid_query'},400);
    const bytes=await readBytes(request,MAX_PHOTO+8192);
    let fields;
    try{
     const form=await new Response(bytes,{headers:{'Content-Type':contentType}}).formData();
     if([...form.keys()].sort().join(',')==='details,photo')fields={details:JSON.parse(form.get('details')),photo:form.get('photo')};
    }catch{/* Reject malformed multipart bodies. */}
    if(!fields||!exact(fields.details,'caption,dishName,mapped,tags')||!validDetails(fields.details))return reply({error:'invalid_details'},400);
    details=fields.details;
    const reason=communityDetailsIssue(details);
    if(reason)return reply({error:'invalid_details',reason},400);
    if(details.mapped!==await recipeExists(details.dishName))return reply({error:'invalid_dish'},400);
    if(!(fields.photo instanceof Blob)||fields.photo.type!=='image/jpeg')return reply({error:'invalid_photo'},400);
    image=cleanJPEG(new Uint8Array(await fields.photo.arrayBuffer()));
   }
   const now=Date.now(),day=Math.floor(now/DAY),displayName=(await readProfile()).name;
   // Share the existing global/user community upload quotas and erasure fence.
   // Reserve both counters in one statement. A full shared bucket must
   // never charge a user or restart their 30-second cooldown.
   const scope='user:'+uid;
   const {results:reserved}=await stmt(`WITH buckets(scope) AS (VALUES (?1),('global'))
    INSERT INTO hatri_media_budget(scope,day,used,last_at)
    SELECT scope,?2,1,?3 FROM buckets WHERE NOT EXISTS (
      SELECT 1 FROM hatri_media_budget WHERE scope IN (?1,'global') AND
       (day>?2 OR (day=?2 AND used>=CASE WHEN scope=?1 THEN 5 ELSE 100 END)
        OR last_at>?3-CASE WHEN scope=?1 THEN 30000 ELSE 0 END))
    ON CONFLICT(scope) DO UPDATE SET day=excluded.day,
     used=CASE WHEN hatri_media_budget.day<excluded.day THEN 1 ELSE hatri_media_budget.used+1 END,
     last_at=excluded.last_at RETURNING scope`,scope,day,now).all();
   if(!reserved.length){
    const row=await stmt('SELECT day,used,last_at FROM hatri_media_budget WHERE scope=?',scope).first();
    const reason=row?.day===day&&row.used>=5?'media_daily_budget':
     row?.last_at>now-30000?'media_cooldown':'media_service_budget';
    return reply({error:reason},429);
   }
   if(reserved.length!==2)throw Error('reservation_failed');
   const id=crypto.randomUUID();
   await stmt('INSERT INTO hatri_explore_posts(id,uid,recipe_name,username,width,height,size_bytes,created_at,recipe_mapped,caption,tags) VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,uid,details.dishName,displayName,image.width,image.height,image.data.length,now,Number(details.mapped),details.caption,JSON.stringify(details.tags)).run();
   try{
    const obj=await env.MEDIA.put(key(id),image.data,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'image/jpeg'}});
    if(!obj||obj.size!==image.data.length||!obj.etag)throw Error('upload_invalid');
    const saved=await stmt('UPDATE hatri_explore_posts SET published_at=?,etag=? WHERE id=? AND uid=? AND published_at IS NULL AND NOT EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=?) RETURNING id',Date.now(),obj.etag,id,uid,uid).first();
    if(saved?.id!==id)throw Error('upload_conflict');
    return reply({id,...(review?{pendingReview:true}:{})},201);
   }catch{
    await stmt('DELETE FROM hatri_explore_posts WHERE id=? AND uid=? AND published_at IS NULL',id,uid).run();
    return reply({error:'upload_failed'},503);
   }
  }
  if(url.search)return reply({error:'invalid_query'},400);
  let body;try{body=await boundedJson(request);}catch{return reply({error:'invalid_body'},400);}
  if(env.writeLimited&&['like','edit','profile'].includes(body?.action))return reply({error:'explore_unavailable'},429);
  if(body?.action==='unblock'){
   if(!exact(body,'action,handle')||typeof body.handle!=='string'||!/^[a-f0-9]{64}$/.test(body.handle)||!communityBlockingEnabled(env))return reply({error:'invalid_body'},400);
   return reply({unblocked:await unblockCommunityAuthor(env,uid,body.handle)});
  }
  if(body?.action==='profile'){
   if(!exact(body,'action,name')||typeof body.name!=='string'||(body.name!==''&&(!validText(body.name,40)||!allowsCommunityText(body.name)||/@[^\s]+\.[^\s]+/.test(body.name))))return reply({error:'invalid_profile_name'},400);
   const name=body.name||googleName();
   await stmt('INSERT INTO hatri_explore_profiles(uid,custom_name,display_name) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET custom_name=excluded.custom_name,display_name=excluded.display_name WHERE custom_name IS NOT excluded.custom_name OR display_name IS NOT excluded.display_name',uid,body.name,name).run();
   return reply({profile:{name,customName:body.name}});
  }
  if(!body||!ID.test(body.id||''))return reply({error:'invalid_body'},400);
  if(body.action==='approveRehearsal'){
   if(!await rehearsalReviewer())return reply({error:'forbidden'},403);
   if(!exact(body,'action,id,revision')||!Number.isSafeInteger(body.revision)||body.revision<1)return reply({error:'invalid_body'},400);
   if(env.writeLimited)return reply({error:'explore_unavailable'},429);
   const result=await stmt('UPDATE hatri_explore_posts SET reviewed=1 WHERE id=? AND reviewed=0 AND review_version=? AND published_at IS NOT NULL AND etag IS NOT NULL',body.id,body.revision).run();
   return result.meta?.changes===1?reply({reviewed:true}):reply({error:'review_changed'},409);
  }
  const row=await get(body.id);
  if(!row?.published_at||(review&&row.reviewed!==1&&row.uid!==uid))return reply({error:'not_found'},404);
  if(body.action==='block'){
   if(!communityBlockingEnabled(env)||!exact(body,'action,id')||row.uid===uid)return reply({error:'forbidden'},403);
   await blockCommunityAuthor(env,uid,row.uid);return reply({blocked:true});
  }
  if(await isCommunityBlocked(env,uid,row.uid))return reply({error:'not_found'},404);
  if(body.action==='like'){
   if(!exact(body,'action,id,liked')||typeof body.liked!=='boolean')return reply({error:'invalid_body'},400);
   if(body.liked)await stmt('INSERT INTO hatri_explore_likes VALUES(?,?) ON CONFLICT(id,uid) DO NOTHING',row.id,uid).run();
   else await stmt('DELETE FROM hatri_explore_likes WHERE id=? AND uid=?',row.id,uid).run();
   const state=await stmt('SELECT like_count AS likes,EXISTS(SELECT 1 FROM hatri_explore_likes WHERE id=? AND uid=?) AS liked FROM hatri_explore_posts WHERE id=?',row.id,uid,row.id).first();
   return state?reply({likes:state.likes,liked:!!state.liked}):reply({error:'not_found'},404);
  }
  if(body.action==='report'){
   if(!exact(body,'action,id,reason')||!reasons.includes(body.reason))return reply({error:'invalid_body'},400);
   await stmt('INSERT INTO hatri_explore_reports VALUES(?,?,?) ON CONFLICT(id,uid) DO NOTHING',row.id,uid,body.reason).run();
   return reply({reported:true});
  }
  if(row.uid!==uid&&!(body.action==='hide'&&claims.reelModerator===true))return reply({error:'forbidden'},403);
  if(['delete','hide'].includes(body.action)&&exact(body,'action,id')){
   await stmt('DELETE FROM hatri_explore_posts WHERE id=?',row.id).run();return reply({removed:true});
  }
  if(body.action==='edit'){
   if(isNativeOrigin(origin)&&!communityTermsAccepted(request))return reply({error:'community_terms_required'},403);
   const name=(await readProfile()).name;
   let result;
   if(exact(body,'action,caption,dishName,id,mapped,tags')&&validDetails(body)){
    const reason=communityDetailsIssue(body);
    if(reason)return reply({error:'invalid_details',reason},400);
    if(body.mapped!==await recipeExists(body.dishName))return reply({error:'invalid_dish'},400);
    result=await stmt('UPDATE hatri_explore_posts SET recipe_name=?,recipe_mapped=?,username=?,caption=?,tags=? WHERE id=? AND uid=?',body.dishName,Number(body.mapped),name,body.caption,JSON.stringify(body.tags),row.id,uid).run();
   }else if((exact(body,'action,id,recipeName')||exact(body,'action,id,recipeName,username'))&&await recipeExists(body.recipeName)){
    result=await stmt('UPDATE hatri_explore_posts SET recipe_name=?,recipe_mapped=1,username=? WHERE id=? AND uid=?',body.recipeName,name,row.id,uid).run();
   }else return reply({error:'invalid_details'},400);
   return result.meta?.changes===1?reply({id:row.id,...(review?{pendingReview:true}:{})}):reply({error:'not_found'},404);
  }
  return reply({error:'invalid_body'},400);
 }catch(e){
  if(e?.message==='invalid_photo')return reply({error:'invalid_photo'},400);
  if(/explore_(?:reservation|like|report|update|profile)_denied/.test(String(e?.message)))return reply({error:'explore_conflict'},409);
  return reply({error:'explore_unavailable'},503);
 }
}
