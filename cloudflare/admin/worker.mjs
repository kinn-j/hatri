import {verifyFirebaseToken,checkRehearsalAccount} from '../worker.mjs';
import {HTML,CSS,JS} from './ui.mjs';

const hex=/^[a-f0-9]{64}$/;
const idPattern=/^[A-Za-z0-9_-]{1,128}$/;
const logicalImage=/^images\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g|avif)$/i;
const newId=/^draft-[a-f0-9-]{36}$/;
const MAX_JSON=65536,MAX_IMAGE=524288;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const error=(code,status)=>json({error:code},status);
const shellHeaders={...headers,'Content-Security-Policy':"default-src 'none'; script-src 'self' https://www.gstatic.com https://hatri-5b44d.firebaseapp.com; style-src 'self'; img-src 'self' blob: https://hatri-catalogue-images.kinjangid09.workers.dev; connect-src 'self' https://*.googleapis.com https://hatri-5b44d.firebaseapp.com https://www.gstatic.com; frame-src https://hatri-5b44d.firebaseapp.com https://accounts.google.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",'Cross-Origin-Opener-Policy':'same-origin-allow-popups'};
const asset=(body,type)=>new Response(body,{headers:{...shellHeaders,'Content-Type':type}});
function isObject(v){return v!==null&&typeof v==='object'&&!Array.isArray(v);}
function safeJson(v,depth=0){
 if(depth>16)return false;
 if(v===null||typeof v==='boolean')return true;
 if(typeof v==='number')return Number.isFinite(v);
 if(typeof v==='string')return v.length<=16000;
 if(Array.isArray(v))return v.length<=500&&v.every(x=>safeJson(x,depth+1));
 return isObject(v)&&Object.entries(v).every(([k,x])=>k.length<=128&&!['__proto__','prototype','constructor'].includes(k)&&safeJson(x,depth+1));
}
const strings=(v,max=200)=>Array.isArray(v)&&v.length<=max&&v.every(x=>typeof x==='string'&&x.trim()&&x.length<=2000);
const nameOk=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=160;
function stageKey(id,key){return typeof key==='string'&&key.startsWith('admin-drafts/'+id+'/')&&/^[a-f0-9]{64}\.webp$/.test(key.slice(('admin-drafts/'+id+'/').length));}
export function validRecipe(recipe,id){
 return isObject(recipe)&&safeJson(recipe)&&nameOk(recipe.name)&&nameOk(recipe.nameHi)&&['vegetarian','nonvegetarian'].includes(recipe.diet)&&strings(recipe.categories,30)&&recipe.categories.length>0&&strings(recipe.regions,30)&&recipe.regions.length>0&&strings(recipe.pantry)&&strings(recipe.required)&&strings(recipe.amounts)&&strings(recipe.amountsHi)&&strings(recipe.steps)&&strings(recipe.stepsHi)&&recipe.steps.length>0&&recipe.steps.length===recipe.stepsHi.length&&recipe.amounts.length===recipe.amountsHi.length&&(recipe.image==null||typeof recipe.image==='string'&&(logicalImage.test(recipe.image)||stageKey(id,recipe.image)));
}
export async function readBounded(request,max){
 const declared=request.headers.get('Content-Length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>max))throw Error('body_limit');
 if(!request.body)throw Error('body_required');
 const reader=request.body.getReader(),parts=[];let count=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>max){await reader.cancel();throw Error('body_limit');}parts.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(count);let at=0;for(const part of parts){bytes.set(part,at);at+=part.length;}return bytes;
}
async function bodyJson(request){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))throw Error('content_type');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBounded(request,MAX_JSON)));
}
function authTime(token){const part=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part),c=>c.charCodeAt(0)))).auth_time;}
export async function authorize(request,env,verify=verifyFirebaseToken,check=checkRehearsalAccount){
 if(env.HATRI_ADMIN_ENABLED!=='1'||typeof env.HATRI_ADMIN_UID!=='string'||!env.HATRI_ADMIN_UID||!env.FIREBASE_WEB_API_KEY)return {status:503,code:'admin_disabled'};
 const match=/^Bearer ([A-Za-z0-9._-]+)$/.exec(request.headers.get('Authorization')||'');
 if(!match)return {status:401,code:'sign_in_required'};
 try{const token=match[1],identity=await verify(token);
 if(identity.provider!=='google.com'||identity.uid!==env.HATRI_ADMIN_UID)return {status:403,code:'admin_forbidden'};
 if(await check(token,identity.uid,authTime(token),env.FIREBASE_WEB_API_KEY)!==true)return {status:403,code:'account_check_failed'};
 return {uid:identity.uid};}catch{return {status:401,code:'invalid_session'};}
}
function validWebp(bytes){
 if(bytes.length<20)return false;
 const ascii=(start,n)=>String.fromCharCode(...bytes.slice(start,start+n));
 return ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(ascii(12,4))&&new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(4,true)+8===bytes.length;
}
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
function page(url){
 const keys=[...url.searchParams.keys()];
 if(keys.some(k=>!['q','after'].includes(k))||new Set(keys).size!==keys.length)return null;
 const q=(url.searchParams.get('q')||'').trim(),after=url.searchParams.get('after')||'';
 return q.length<=120&&(!after||idPattern.test(after))?{q,after}:null;
}
export function createAdmin({verify=verifyFirebaseToken,check=checkRehearsalAccount}={}){
 return {async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(request.method==='GET'&&!url.search){
   if(path==='/')return asset(HTML,'text/html; charset=utf-8');
   if(path==='/admin.css')return asset(CSS,'text/css; charset=utf-8');
   if(path==='/admin.js')return asset(JS,'text/javascript; charset=utf-8');
  }
  if(!path.startsWith('/api/'))return error('not_found',404);
  const origin=request.headers.get('Origin');
  if((origin&&origin!==url.origin)||(!['GET','HEAD'].includes(request.method)&&origin!==url.origin))return error('origin_forbidden',403);
  const auth=await authorize(request,env,verify,check);
  if(!auth.uid)return error(auth.code,auth.status);
  const db=env.DB,snapshot=env.ADMIN_CATALOGUE_SNAPSHOT;
  if(!db||!hex.test(snapshot||''))return error('catalogue_not_configured',503);
  const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
  const draft=id=>stmt('SELECT id,revision,payload,updated_at FROM hatri_admin_drafts WHERE id=?',id).first();
  const source=id=>stmt('SELECT id,payload FROM catalog_v_recipes WHERE snapshot=? AND id=?',snapshot,id).first();
  const resultRows=r=>{if(!Array.isArray(r.results))throw Error('db_result');return r.results;};
  try{
   const present=await stmt('SELECT snapshot FROM catalog_v_snapshots WHERE snapshot=?',snapshot).first();
   if(!present)return error('snapshot_missing',503);
   if(path==='/api/status'&&request.method==='GET'&&!url.search){
    const counts=await stmt('SELECT (SELECT COUNT(*) FROM catalog_v_recipes WHERE snapshot=?) AS recipes,(SELECT COUNT(*) FROM catalog_v_ingredients WHERE snapshot=?) AS ingredients,(SELECT COUNT(*) FROM hatri_admin_drafts) AS drafts',snapshot,snapshot).first();
    return json({snapshot,...counts,images:!!env.ADMIN_MEDIA,publishing:false});
   }
   if(['/api/recipes','/api/ingredients','/api/drafts'].includes(path)&&request.method==='GET'){
    const p=page(url);if(!p)return error('invalid_query',400);
    let rows;
    if(path==='/api/recipes')rows=resultRows(await stmt("SELECT id,name,name_hi,diet FROM catalog_v_recipes WHERE snapshot=? AND id>? AND (instr(lower(name),lower(?))>0 OR instr(name_hi,?)>0) ORDER BY id LIMIT 51",snapshot,p.after,p.q,p.q).all());
    else if(path==='/api/ingredients')rows=resultRows(await stmt("SELECT id,payload FROM catalog_v_ingredients WHERE snapshot=? AND id>? AND (instr(lower(json_extract(payload,'$.name')),lower(?))>0 OR instr(json_extract(payload,'$.nameHi'),?)>0) ORDER BY id LIMIT 51",snapshot,p.after,p.q,p.q).all()).map(r=>({id:r.id,...JSON.parse(r.payload)}));
    else rows=resultRows(await stmt("SELECT id,revision,json_extract(payload,'$.name') AS name,json_extract(payload,'$.nameHi') AS name_hi,updated_at FROM hatri_admin_drafts WHERE id>? AND (instr(lower(json_extract(payload,'$.name')),lower(?))>0 OR instr(json_extract(payload,'$.nameHi'),?)>0) ORDER BY id LIMIT 51",p.after,p.q,p.q).all());
    return json({items:rows.slice(0,50),next:rows.length>50?rows[49].id:null});
   }
   if(url.search)return error('invalid_query',400);
   const match=/^\/api\/(recipes|drafts)\/([A-Za-z0-9_-]{1,128})(\/image)?$/.exec(path);
   if(!match)return error('not_found',404);
   const [,kind,id,image]=match;
   if(kind==='recipes'&&!image&&request.method==='GET'){
    const row=await source(id);return row?json({id,recipe:JSON.parse(row.payload)}):error('recipe_not_found',404);
   }
   if(kind!=='drafts')return error('method_not_allowed',405);
   if(!image&&request.method==='GET'){
    const row=await draft(id);return row?json({id,revision:row.revision,recipe:JSON.parse(row.payload),updatedAt:row.updated_at}):error('draft_not_found',404);
   }
   if(!image&&request.method==='PUT'){
    let body;try{body=await bodyJson(request);}catch{return error('invalid_body',400);}
    if(!isObject(body)||Object.keys(body).sort().join(',')!=='recipe,revision'||!Number.isSafeInteger(body.revision)||body.revision<0||!validRecipe(body.recipe,id))return error('invalid_recipe',400);
    if(!newId.test(id)&&!await source(id))return error('recipe_not_found',404);
    if(stageKey(id,body.recipe.image)&&(!env.ADMIN_MEDIA||!await env.ADMIN_MEDIA.head(body.recipe.image)))return error('image_missing',400);
    const payload=JSON.stringify(body.recipe),now=Date.now();
    const sql=body.revision===0?
     'INSERT INTO hatri_admin_drafts(id,revision,payload,updated_at,updated_by) VALUES(?,1,?,?,?) ON CONFLICT(id) DO NOTHING':
     'UPDATE hatri_admin_drafts SET revision=revision+1,payload=?,updated_at=?,updated_by=? WHERE id=? AND revision=?';
    const args=body.revision===0?[id,payload,now,auth.uid]:[payload,now,auth.uid,id,body.revision];
    const write=await stmt(sql,...args).run();
    if(write.meta?.changes!==1)return error('revision_conflict',409);
    return json({id,revision:body.revision+1,updatedAt:now});
   }
   if(image&&request.method==='POST'){
    if(!env.ADMIN_MEDIA)return error('image_staging_not_configured',503);
    if(!await draft(id))return error('save_draft_first',409);
    if(request.headers.get('Content-Type')!=='image/webp')return error('webp_required',415);
    let bytes;try{bytes=await readBounded(request,MAX_IMAGE);}catch{return error('image_too_large',413);}
    if(!validWebp(bytes))return error('invalid_image',400);
    const sha=await digest(bytes),key='admin-drafts/'+id+'/'+sha+'.webp';
    const stored=await env.ADMIN_MEDIA.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'image/webp'},customMetadata:{sha256:sha}});
    const verified=stored||await env.ADMIN_MEDIA.head(key);
    if(!verified||verified.size!==bytes.length||verified.customMetadata?.sha256!==sha)return error('image_verification_failed',503);
    return json({key,bytes:bytes.length});
   }
   if(image&&request.method==='GET'){
    const row=await draft(id),key=row&&JSON.parse(row.payload).image;
    if(!stageKey(id,key)||!env.ADMIN_MEDIA)return error('image_missing',404);
    const obj=await env.ADMIN_MEDIA.get(key);
    return obj?new Response(obj.body,{headers:{...headers,'Content-Type':'image/webp'}}):error('image_missing',404);
   }
   return error('method_not_allowed',405);
  }catch{return error('admin_storage_unavailable',503);}
 }};
}
export default createAdmin();
