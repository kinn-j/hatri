import {verifyFirebaseToken,checkRehearsalAccount} from '../worker.mjs';
import {HTML,CSS,JS} from './ui.mjs';

const hex=/^[a-f0-9]{64}$/;
const idPattern=/^[A-Za-z0-9_-]{1,128}$/;
const logicalImage=/^(?:images|eggless-european)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g|avif)$/i;
const newId=/^draft-[a-f0-9-]{36}$/;
const MAX_JSON=65536,MAX_IMAGE=524288,MAX_INDEX=24*1024*1024;
const INDEX_KEY='published-catalogue/current.json';
let cachedIndex=null;
async function publishedIndex(env){
 if(!env.ADMIN_MEDIA)return null;
 const head=await env.ADMIN_MEDIA.head(INDEX_KEY);
 if(!head)return null;
 if(cachedIndex?.etag===head.etag&&cachedIndex?.bucket===env.ADMIN_MEDIA)return cachedIndex.value;
 if(!Number.isSafeInteger(head.size)||head.size<1||head.size>MAX_INDEX)throw Error('catalogue_index_size');
 const obj=await env.ADMIN_MEDIA.get(INDEX_KEY);
 if(!obj||obj.etag!==head.etag)throw Error('catalogue_index_changed');
 const data=JSON.parse(await new Response(obj.body).text());
 if(data.format!==1||!hex.test(data.snapshot)||!(/^[a-f0-9]{40}$/.test(data.commit))||!Array.isArray(data.recipes)||!Array.isArray(data.ingredients)||!data.recipes.length||data.recipes.some(r=>!hex.test(r.id)||!isObject(r.recipe)))throw Error('catalogue_index_invalid');
 const value={...data,byId:new Map(data.recipes.map(r=>[r.id,r.recipe]))};
 if(value.byId.size!==data.recipes.length)throw Error('catalogue_index_duplicate');
 cachedIndex={etag:head.etag,bucket:env.ADMIN_MEDIA,value};return value;
}
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const error=(code,status)=>json({error:code},status);
const shellHeaders={...headers,'Content-Security-Policy':"default-src 'none'; script-src 'self' https://apis.google.com https://www.gstatic.com https://hatri-5b44d.firebaseapp.com; style-src 'self'; img-src 'self' blob: https://hatri-catalogue-images.kinjangid09.workers.dev https://hatri-api.kinjangid09.workers.dev; connect-src 'self' https://*.googleapis.com https://hatri-5b44d.firebaseapp.com https://www.gstatic.com; frame-src https://hatri-5b44d.firebaseapp.com https://accounts.google.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",'Cross-Origin-Opener-Policy':'same-origin-allow-popups'};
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
 return isObject(recipe)&&safeJson(recipe)&&nameOk(recipe.name)&&nameOk(recipe.nameHi)&&['vegetarian','nonvegetarian'].includes(recipe.diet)&&strings(recipe.categories,30)&&recipe.categories.length===1&&strings(recipe.regions,30)&&recipe.regions.length>0&&strings(recipe.pantry)&&strings(recipe.required)&&strings(recipe.amounts)&&strings(recipe.amountsHi)&&strings(recipe.steps)&&strings(recipe.stepsHi)&&recipe.steps.length>0&&recipe.steps.length===recipe.stepsHi.length&&recipe.amounts.length===recipe.amountsHi.length&&(recipe.image==null||typeof recipe.image==='string'&&(logicalImage.test(recipe.image)||stageKey(id,recipe.image)));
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
const releaseSlug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const releaseName=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const authored=s=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=1000&&!/[<>\x00-\x1f\x7f]/.test(s);
// Equality ignores object property order, never array order or field values.
function sameJSON(a,b){
 if(a===b)return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameJSON(v,b[i]));
 return isObject(a)&&isObject(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&sameJSON(a[k],b[k]));
}
const editableLists=['categories','regions','pantry','required','amounts','amountsHi','steps','stepsHi'];
const editorLines=v=>(Array.isArray(v)?v.join('\n'):'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
function editorMetadata(original){
 const m=original.adminMeta||{},legacy=original.legacyRow||[];
 const number=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v);
 const str=v=>String(v||'').trim();
 return {
  course:str(m.course||original.categories?.[0]),region:str(m.region||legacy[6]),
  groups:editorLines(m.groups),aliases:editorLines(m.aliases||original.measured?.keywords),
  source:str(m.source||original.measured?.source),review:str(m.review||original.measured?.review),
  prep:number(m.prep??legacy[2]),cook:number(m.cook??legacy[3]),
  soak:number(m.soak??(Array.isArray(legacy[4])?legacy[4][0]:legacy[4])),
  serves:number(m.serves??original.measured?.serves),occasions:editorLines(m.occasions||legacy[8]),
  amountIds:editorLines((m.amountIds||original.ingredientRows?.map(x=>x.ids)||[]).map(x=>x.join(', '))).map(x=>x.split(',').map(y=>y.trim()).filter(Boolean)),
 };
}
function sameEditorRecipe(recipe,original){
 if(!original||recipe.adminOperation!==undefined)return false;
 // The existing editor adds releaseMeta and normalizes text inputs on save.
 // Match those exact projections, not simply the presence of a new image.
 const {image:oldImage,releaseMeta:oldMeta,...expected}=original;
 const {image,releaseMeta,...submitted}=recipe;
 for(const key of editableLists)expected[key]=editorLines(expected[key]);
 for(const key of ['name','nameHi'])expected[key]=String(expected[key]||'').trim();
 return sameJSON(expected,submitted)&&(releaseMeta===undefined||sameJSON(releaseMeta,oldMeta||editorMetadata(original)));
}
export function isPhotoReplacement(recipe,original,id){
 return !!original&&stageKey(id,recipe.image)&&recipe.image!==original.image&&sameEditorRecipe(recipe,original);
}
const distinct=a=>new Set(a).size===a.length;
const boundedInt=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function dimensions(bytes){
 if(!validWebp(bytes))return null;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),kind=String.fromCharCode(...bytes.slice(12,16));
 if(kind==='VP8 '&&bytes.length>=30&&bytes[23]===157&&bytes[24]===1&&bytes[25]===42)return [view.getUint16(26,true)&16383,view.getUint16(28,true)&16383];
 if(kind==='VP8L'&&bytes.length>=25&&bytes[20]===47){const bits=view.getUint32(21,true);return [(bits&16383)+1,((bits>>>14)&16383)+1];}
 if(kind==='VP8X'&&bytes.length>=30&&!(bytes[20]&2))return [1+bytes[24]+(bytes[25]<<8)+(bytes[26]<<16),1+bytes[27]+(bytes[28]<<8)+(bytes[29]<<16)];
 return null;
}
async function verifiedPhoto(env,id,key){
 if(!stageKey(id,key)||!env.ADMIN_MEDIA)throw Error('release_photo_required');
 const object=await env.ADMIN_MEDIA.get(key);
 if(!object||!Number.isSafeInteger(object.size)||object.size<20||object.size>MAX_IMAGE)throw Error('release_photo_missing');
 const bytes=new Uint8Array(await new Response(object.body).arrayBuffer());
 const sha=await digest(bytes),size=dimensions(bytes);
 if(bytes.length!==object.size||key!=='admin-drafts/'+id+'/'+sha+'.webp'||object.customMetadata?.sha256!==sha||!size||Math.min(...size)<300||Math.max(...size)>1200)throw Error('release_photo_invalid');
 return {sha256:sha,bytes:bytes.length,width:size[0],height:size[1],data:bytes};
}
export function prepareNewRecipe(recipe,id,allowed){
 if(!newId.test(id)||!validRecipe(recipe,id))throw Error('release_new_recipe_required');
 const m=recipe.releaseMeta;
 if(!isObject(m)||!boundedInt(m.prep,0,720)||!boundedInt(m.cook,0,720)||!boundedInt(m.soak,0,2880)||!boundedInt(m.serves,1,50)||!Array.isArray(m.amountIds)||m.amountIds.length!==recipe.amounts.length||!Array.isArray(m.occasions)||!m.occasions.length||!distinct(m.occasions)||m.occasions.some(x=>!['Daily','Festive','Vrat','Sweets'].includes(x)))throw Error('release_metadata_required');
 if(m.prep+m.cook===0&&m.soak===0)throw Error('release_time_required');
 const slug=releaseSlug(recipe.name);
 if(!authored(recipe.name)||!authored(recipe.nameHi)||!slug||!/\p{Script=Devanagari}/u.test(recipe.nameHi)||!recipe.amounts.length||!recipe.pantry.length||!recipe.required.length)throw Error('release_incomplete_recipe');
 if([...recipe.amounts,...recipe.amountsHi,...recipe.steps,...recipe.stepsHi].some(x=>!authored(x))||[...recipe.amountsHi,...recipe.stepsHi].some(x=>!/\p{Script=Devanagari}/u.test(x)))throw Error('release_translation_required');
 if(!distinct(recipe.categories)||!distinct(recipe.regions)||recipe.categories.some(x=>!allowed.categories.has(x))||recipe.regions.some(x=>!allowed.regions.has(x)))throw Error('release_unknown_tag');
 const clean=recipe.pantry.map(x=>x.replace(/\?$/,''));
 if(!distinct(clean)||clean.some(x=>!allowed.ingredients.has(x)))throw Error('release_unknown_ingredient');
 const required=recipe.pantry.filter(x=>!x.endsWith('?'));
 if(!distinct(recipe.required)||recipe.required.length!==required.length||recipe.required.some(x=>!required.includes(x)))throw Error('release_required_mismatch');
 const mapped=new Set();
 const ingredientRows=m.amountIds.map((ids,i)=>{
  if(!Array.isArray(ids)||!ids.length||!distinct(ids)||ids.some(x=>!clean.includes(x)))throw Error('release_ingredient_mapping');
  ids.forEach(x=>mapped.add(x));
  return {line:recipe.amounts[i],ids:[...ids],componentRecipes:[]};
 });
 if(clean.some(x=>!mapped.has(x)))throw Error('release_ingredient_mapping');
 if(recipe.diet==='vegetarian'&&clean.some(x=>/^(eggs?|eggwhite|eggyolk|beef|chicken|fish|mutton|prawn|fishballs|chickenstock|gelatin)$/.test(x)))throw Error('release_diet_mismatch');
 const region=recipe.regions[0],measured={serves:m.serves,amounts:{en:recipe.amounts.slice()},steps:{en:recipe.steps.slice()}};
 return {name:recipe.name,nameHi:recipe.nameHi,diet:recipe.diet,categories:recipe.categories.slice(),regions:recipe.regions.slice(),labels:[region],legacyRow:[recipe.name,recipe.diet==='vegetarian'?1:0,m.prep,m.cook,m.soak?[m.soak,'Soak']:0,recipe.pantry.slice(),region,0,m.occasions.slice(),''],pantry:recipe.pantry.slice(),required:recipe.required.slice(),hostel:[],amounts:recipe.amounts.slice(),amountsHi:recipe.amountsHi.slice(),steps:recipe.steps.slice(),stepsHi:recipe.stepsHi.slice(),measured,reviewed:null,image:'images/'+slug+'.webp',ingredientRows};
}
function page(url){
 const keys=[...url.searchParams.keys()];
 if(keys.some(k=>!['q','after','category','region','diet','group','review'].includes(k))||new Set(keys).size!==keys.length)return null;
 const q=(url.searchParams.get('q')||'').trim(),after=url.searchParams.get('after')||'';
 const filters=Object.fromEntries(['category','region','diet','group','review'].map(k=>[k,url.searchParams.get(k)||'']));
 return q.length<=120&&(!after||idPattern.test(after))&&Object.values(filters).every(x=>x.length<=120)&&['','vegetarian','nonvegetarian'].includes(filters.diet)&&['','draft','no-draft'].includes(filters.review)?{q,after,...filters}:null;
}
const automaticReady=env=>env.HATRI_STUDIO_AUTOPUBLISH==='1'&&typeof env.HATRI_STUDIO_DISPATCH_TOKEN==='string'&&!!env.HATRI_STUDIO_DISPATCH_TOKEN;
// On the deployed Workers compatibility date, redirect:'error' throws before
// sending the request. Manual redirects never follow a Location or forward the
// credential; the existing response.ok checks reject every non-2xx response.
const githubRedirect='manual';
const publicationFields='id,label,state,message,pr,merge_sha,created_at,updated_at';
export function createAdmin({verify=verifyFirebaseToken,check=checkRehearsalAccount,dispatch=fetch}={}){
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
  // The existing verified owner can review already reported content, even
  // if the editorial catalogue index is temporarily unavailable. Never return
  // author or reporter account identifiers to the review UI.
  // Independent owner-only prepublication queue. Approvals are revision-bound;
  // a concurrent edit invalidates stale moderator decisions.
  if(path==='/api/community/review'||path.startsWith('/api/community/review/')){
   if(!env.DB||!env.COMMUNITY_MEDIA)return error('review_unavailable',503);
   const stmt=(query,...args)=>env.DB.prepare(query).bind(...args);
   try{
    if(path==='/api/community/review'&&request.method==='GET'&&!url.search){
     const comments=await stmt('SELECT id,recipe AS title,body AS text,public_name AS author,public_photo AS avatar,review_version AS revision FROM hatri_discussion_messages WHERE reviewed=0 ORDER BY created_at,id LIMIT 30').all();
     const photos=await stmt('SELECT p.id,p.recipe_name AS title,p.caption AS text,p.tags,p.username AS author,p.review_version AS revision FROM hatri_explore_posts p WHERE p.reviewed=0 AND p.published_at IS NOT NULL ORDER BY p.published_at,p.id LIMIT 30').all();
     return json({items:[...comments.results.map(row=>({...row,kind:'comment'})),...photos.results.map(row=>({...row,kind:'photo'}))]});
    }
    const match=/^\/api\/community\/review\/(comment|photo)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\/image)?$/.exec(path);
    if(!match||[...url.searchParams.keys()].join(',')!=='revision'||!/^\d{1,15}$/.test(url.searchParams.get('revision')||''))return error('invalid_request',400);
    const [,kind,id,image]=match,revision=Number(url.searchParams.get('revision'));
    const table=kind==='comment'?'hatri_discussion_messages':'hatri_explore_posts';
    if(image&&kind==='photo'&&request.method==='GET'){
     const row=await stmt('SELECT etag,size_bytes FROM hatri_explore_posts WHERE id=? AND review_version=? AND reviewed=0 AND published_at IS NOT NULL',id,revision).first();
     if(!row)return error('review_changed',409);
     const obj=await env.COMMUNITY_MEDIA.get('explore/'+id+'.jpg',{onlyIf:{etagMatches:row.etag}});
     if(!obj?.body||obj.etag!==row.etag||obj.size!==row.size_bytes||obj.size>MAX_IMAGE)return error('photo_unavailable',503);
     const bytes=await new Response(obj.body).arrayBuffer();
     if(bytes.byteLength!==row.size_bytes)return error('photo_unavailable',503);
     return new Response(bytes,{headers:{...headers,'Content-Type':'image/jpeg'}});
    }
    if(image||!['POST','DELETE'].includes(request.method))return error('invalid_request',400);
    const result=await stmt((request.method==='POST'?'UPDATE '+table+' SET reviewed=1':'DELETE FROM '+table)+' WHERE id=? AND reviewed=0 AND review_version=?'+(kind==='photo'?' AND published_at IS NOT NULL':''),id,revision).run();
    return result.meta?.changes===1?json({reviewed:true}):error('review_changed',409);
   }catch{return error('review_unavailable',503);}
  }
  if(path==='/api/community/reports' || path.startsWith('/api/community/reports/')){
   if(!env.DB)return error('moderation_unavailable',503);
   const stmt=(query,...args)=>env.DB.prepare(query).bind(...args);
   try{
    if(path==='/api/community/reports'&&request.method==='GET'&&!url.search){
     const comments=await stmt('SELECT m.id,m.recipe AS title,m.body AS text,COUNT(*) AS reports,GROUP_CONCAT(DISTINCT r.reason) AS reasons FROM hatri_discussion_reports r JOIN hatri_discussion_messages m ON m.id=r.message_id GROUP BY m.id ORDER BY reports DESC,m.created_at DESC LIMIT 30').all();
     const photos=await stmt('SELECT p.id,p.recipe_name AS title,p.caption AS text,COUNT(*) AS reports,GROUP_CONCAT(DISTINCT r.reason) AS reasons FROM hatri_explore_reports r JOIN hatri_explore_posts p ON p.id=r.id WHERE p.published_at IS NOT NULL GROUP BY p.id ORDER BY reports DESC,p.published_at DESC LIMIT 30').all();
     return json({items:[...comments.results.map(row=>({...row,kind:'comment'})),...photos.results.map(row=>({...row,kind:'photo'}))]});
    }
    const match=/^\/api\/community\/reports\/(comment|photo)\/([0-9a-f-]{36})$/.exec(path);
    if(!match||request.method!=='DELETE'||url.search)return error('invalid_request',400);
    const [,kind,id]=match;
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))return error('invalid_request',400);
    // Only reported content may be removed here; existing triggers handle
    // reply cascades and deferred R2 garbage. No direct object deletion.
    const query=kind==='comment'?'DELETE FROM hatri_discussion_messages WHERE id=? AND EXISTS(SELECT 1 FROM hatri_discussion_reports WHERE message_id=?)':'DELETE FROM hatri_explore_posts WHERE id=? AND EXISTS(SELECT 1 FROM hatri_explore_reports WHERE id=?)';
    const result=await stmt(query,id,id).run();
    return result.meta?.changes===1?json({removed:true}):error('reported_content_not_found',404);
   }catch{return error('moderation_unavailable',503);}
  }
  if(path==='/api/publications'&&request.method==='GET'&&!url.search){
   if(!env.DB)return error('publication_unavailable',503);
   try{
    const result=await env.DB.prepare('SELECT '+publicationFields+' FROM hatri_admin_publications ORDER BY created_at DESC LIMIT 8').bind().all();
    const merged=result.results.find(j=>j.state==='merged'&&/^[a-f0-9]{40}$/.test(j.merge_sha||''));
    // While the owner is looking at a merged job, distinguish an exact-main
    // failed deployment from a release still awaiting Pages/index refresh.
    if(merged&&automaticReady(env)){
     try{
      const response=await dispatch('https://api.github.com/repos/kinn-j/hatri/actions/runs?head_sha='+merged.merge_sha+'&per_page=30',{redirect:githubRedirect,headers:{Authorization:'Bearer '+env.HATRI_STUDIO_DISPATCH_TOKEN,Accept:'application/vnd.github+json','User-Agent':'Hatri-Admin-Studio','X-GitHub-Api-Version':'2022-11-28'}});
      if(response.ok){
       const data=await response.json();
       for(const name of ['Regression tests','Publish Hatri Pages']){
        const run=(data.workflow_runs||[]).filter(r=>r.name===name&&r.head_sha===merged.merge_sha&&['push','workflow_run'].includes(r.event)).sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0];
        if(run?.status==='completed'&&run.conclusion==='failure'){
         const message='The recipe merge succeeded but '+name+' failed. The previous published version remains available; deployment must be retried.';
         const changed=await env.DB.prepare("UPDATE hatri_admin_publications SET state='failed',message=?,updated_at=? WHERE id=? AND state='merged'").bind(message,Date.now(),merged.id).run();
         if(changed.meta?.changes===1){merged.state='failed';merged.message=message;}
         break;
        }
       }
      }
     }catch{/* Status endpoint is best-effort; never claim live based on an unavailable GitHub response. */}
    }
    return json({items:result.results,automatic:automaticReady(env)});
   }catch{return error('publication_unavailable',503);}
  }
  const db=env.DB,pin=env.ADMIN_CATALOGUE_SNAPSHOT;
  if(!db||!hex.test(pin||''))return error('catalogue_not_configured',503);
  let index;try{index=await publishedIndex(env);}catch{return error('published_catalogue_unavailable',503);}
  const snapshot=index?.snapshot||pin;
  const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
  const draft=id=>stmt('SELECT id,revision,payload,updated_at FROM hatri_admin_drafts WHERE id=?',id).first();
  const source=async id=>index?(index.byId.has(id)?{id,payload:JSON.stringify(index.byId.get(id))}:null):stmt('SELECT id,payload FROM catalog_v_recipes WHERE snapshot=? AND id=?',snapshot,id).first();
  const resultRows=r=>{if(!Array.isArray(r.results))throw Error('db_result');return r.results;};
  try{
   if(!index&&!await stmt('SELECT snapshot FROM catalog_v_snapshots WHERE snapshot=?',snapshot).first())return error('snapshot_missing',503);
   if(path==='/api/status'&&request.method==='GET'&&!url.search){
    const counts=await stmt('SELECT (SELECT COUNT(*) FROM catalog_v_recipes WHERE snapshot=?) AS recipes,(SELECT COUNT(*) FROM catalog_v_ingredients WHERE snapshot=?) AS ingredients,(SELECT COUNT(*) FROM hatri_admin_drafts) AS drafts',snapshot,snapshot).first();
    const ready=await stmt("SELECT name FROM sqlite_master WHERE type='table' AND name='hatri_admin_release_packages'").first();
    const tags=index?{categories:[...new Set(index.recipes.flatMap(x=>x.recipe.categories))].sort(),regions:[...new Set(index.recipes.flatMap(x=>x.recipe.regions))].sort(),groups:[...new Set(index.recipes.flatMap(x=>x.recipe.adminMeta?.groups||[]))].sort()}:{};
    if(!index){const rows=resultRows(await stmt('SELECT kind,id FROM catalog_v_tags WHERE snapshot=? ORDER BY id',snapshot).all());tags.categories=rows.filter(r=>r.kind==='category').map(r=>r.id);tags.regions=rows.filter(r=>r.kind==='region').map(r=>r.id);tags.groups=[];}
    return json({snapshot,...counts,...(index?{recipes:index.recipes.length,ingredients:index.ingredients.length}:{}),tags,source:index?'published':'pinned-d1',commit:index?.commit||null,images:!!env.ADMIN_MEDIA,publishing:false,automaticPublication:automaticReady(env),releasePreparation:!!ready});
   }
   if(['/api/recipes','/api/ingredients','/api/drafts'].includes(path)&&request.method==='GET'){
    const p=page(url);if(!p)return error('invalid_query',400);
    let rows;
    if(path==='/api/recipes'&&index){const drafts=new Set(resultRows(await stmt('SELECT id FROM hatri_admin_drafts').all()).map(x=>x.id));const matches=index.recipes.filter(({id,recipe:r})=>(!p.q||[r.name,r.nameHi,...(r.measured?.keywords||[])].some(t=>typeof t==='string'&&t.toLowerCase().includes(p.q.toLowerCase())))&&(!p.category||r.categories.includes(p.category))&&(!p.region||r.regions.includes(p.region))&&(!p.group||(r.adminMeta?.groups||[]).includes(p.group))&&(!p.diet||r.diet===p.diet)&&(!p.review||(p.review==='draft')===drafts.has(id))).sort((a,b)=>a.recipe.name.localeCompare(b.recipe.name)||a.id.localeCompare(b.id));const offset=p.after?matches.findIndex(r=>r.id===p.after)+1:0;if(p.after&&!offset)return error('invalid_cursor',400);rows=matches.slice(offset,offset+51).map(({id,recipe:r})=>({id,name:r.name,name_hi:r.nameHi,diet:r.diet,image:r.image,categories:r.categories,groups:r.adminMeta?.groups||[],regions:r.regions,hasDraft:drafts.has(id)}));}
    else if(path==='/api/recipes')rows=resultRows(await stmt("SELECT r.id,r.name,r.name_hi,r.diet,json_extract(r.payload,'$.image') AS image,EXISTS(SELECT 1 FROM hatri_admin_drafts d WHERE d.id=r.id) AS hasDraft FROM catalog_v_recipes r WHERE r.snapshot=? AND r.id>? AND (instr(lower(r.name),lower(?))>0 OR instr(r.name_hi,?)>0) AND (?='' OR r.diet=?) AND (?='' OR EXISTS(SELECT 1 FROM json_each(r.payload,'$.categories') WHERE value=?)) AND (?='' OR EXISTS(SELECT 1 FROM json_each(r.payload,'$.regions') WHERE value=?)) AND (?='' OR (?='draft')=EXISTS(SELECT 1 FROM hatri_admin_drafts d WHERE d.id=r.id)) ORDER BY r.id LIMIT 51",snapshot,p.after,p.q,p.q,p.diet,p.diet,p.category,p.category,p.region,p.region,p.review,p.review).all());
    else if(path==='/api/ingredients'&&index)rows=index.ingredients.filter(r=>r.id>p.after&&[r.name,r.nameHi].some(t=>typeof t==='string'&&t.toLowerCase().includes(p.q.toLowerCase()))).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,51);
    else if(path==='/api/ingredients')rows=resultRows(await stmt("SELECT id,payload FROM catalog_v_ingredients WHERE snapshot=? AND id>? AND (instr(lower(json_extract(payload,'$.name')),lower(?))>0 OR instr(json_extract(payload,'$.nameHi'),?)>0) ORDER BY id LIMIT 51",snapshot,p.after,p.q,p.q).all()).map(r=>({id:r.id,...JSON.parse(r.payload)}));
    else rows=resultRows(await stmt("SELECT id,revision,json_extract(payload,'$.name') AS name,json_extract(payload,'$.nameHi') AS name_hi,json_extract(payload,'$.image') AS image,json_extract(payload,'$.diet') AS diet,json_extract(payload,'$.adminOperation') AS operation,updated_at FROM hatri_admin_drafts WHERE id>? AND (instr(lower(json_extract(payload,'$.name')),lower(?))>0 OR instr(json_extract(payload,'$.nameHi'),?)>0) ORDER BY id LIMIT 51",p.after,p.q,p.q).all());
    return json({items:rows.slice(0,50),next:rows.length>50?rows[49].id:null});
   }
   if(url.search)return error('invalid_query',400);
   // Publication requests freeze exact reviewed revisions for the existing privileged
   // GitHub workflow. No GitHub or production R2 credential is given to this Worker.
   if((path==='/api/publish-requests'||path==='/api/publish-now')&&request.method==='POST'){
    const auto=path==='/api/publish-now';
    if(auto&&!automaticReady(env))return error('publication_setup_required',503);
    if(!index)return error('current_published_catalogue_required',503);
    let body;try{body=await bodyJson(request);}catch{return error('invalid_body',400);}
    if(!isObject(body)||Object.keys(body).sort().join(',')!=='drafts,snapshot'||body.snapshot!==snapshot||!Array.isArray(body.drafts)||!body.drafts.length||body.drafts.length>100||body.drafts.some(x=>!isObject(x)||Object.keys(x).sort().join(',')!=='id,revision'||!idPattern.test(x.id)||!boundedInt(x.revision,1,Number.MAX_SAFE_INTEGER))||!distinct(body.drafts.map(x=>x.id)))return error('invalid_release_selection',400);
    const entries=[],names=new Set(),photos=new Set();
    for(const pick of body.drafts.slice().sort((a,b)=>a.id.localeCompare(b.id))){
     const row=await draft(pick.id);
     if(!row||row.revision!==pick.revision)return error('revision_conflict',409);
     try{
      let recipe=JSON.parse(row.payload);const original=index.byId.get(row.id)||null;
      let operation=recipe.adminOperation==='archive'?'archive':newId.test(row.id)?'add':'edit';
      if(operation==='add'&&original||operation!=='add'&&!original)throw Error('release_identity_mismatch');
      if(operation!=='add'&&recipe.name!==original.name)throw Error('release_stable_name_required');
      if(names.has(recipe.name))throw Error('release_duplicate_name');names.add(recipe.name);
      let photo=null;
      if(operation!=='archive'){
       if(!validRecipe(recipe,row.id))throw Error('release_metadata_required');
       if(auto&&operation==='edit'&&recipe.image===original.image&&sameEditorRecipe(recipe,original))throw Error('release_no_changes');
       if(operation==='edit'&&isPhotoReplacement(recipe,original,row.id)){
        operation='photo';
        // Freeze the original exactly; only the independently verified image may change.
        recipe={...original,image:recipe.image};
       }else if(!isObject(recipe.releaseMeta)||!authored(recipe.releaseMeta.source)||!authored(recipe.releaseMeta.review))throw Error('release_metadata_required');
       if(stageKey(row.id,recipe.image)){
        const verified=await verifiedPhoto(env,row.id,recipe.image);
        if(photos.has(verified.sha256))throw Error('release_duplicate_photo');photos.add(verified.sha256);
        photo={key:recipe.image,sha256:verified.sha256,bytes:verified.bytes,width:verified.width,height:verified.height};
       }else if(operation==='add'||recipe.image!==original.image)throw Error('release_photo_required');
      }
      entries.push({id:row.id,revision:row.revision,operation,recipe,original,photo});
     }catch(e){return json({error:String(e.message).startsWith('release_')?e.message:'release_validation_failed',draft:pick.id},400);}
    }
    const payload=JSON.stringify({format:2,snapshot,commit:index.commit,entries});
    if(new TextEncoder().encode(payload).length>1500*1024)return error('release_package_too_large',413);
    const id=await digest(new TextEncoder().encode(payload));
    await stmt('INSERT INTO hatri_admin_release_packages(id,snapshot,payload,created_at) VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING',id,snapshot,payload,Date.now()).run();
    if(auto){
     const now=Date.now(),label=entries.length===1?entries[0].recipe.name:entries.length+' recipes';
     // A hosted job has a bounded 90-minute timeout. Reclaim only abandoned
     // leases older than three hours; otherwise preserve the in-flight work.
     await stmt("UPDATE hatri_admin_publications SET state='failed',message='Publication timed out. Save again to retry.',updated_at=? WHERE state IN ('queued','preparing','checking') AND updated_at<?",now,now-3*60*60*1000).run();
     const lock=await stmt("INSERT INTO hatri_admin_publications(id,label,state,message,created_at,updated_at) VALUES(?,?,'queued','Queued for secure publication.',?,?) ON CONFLICT DO NOTHING",id,label,now,now).run();
     if(lock.meta?.changes!==1){
      const existing=await stmt('SELECT '+publicationFields+' FROM hatri_admin_publications WHERE id=?',id).first();
      return existing?json({id,recipes:entries.length,...existing,published:existing.state==='published'},200):error('publication_in_progress',409);
     }
     try{
      const sent=await dispatch('https://api.github.com/repos/kinn-j/hatri/actions/workflows/deploy-hatri-admin.yml/dispatches',{
       method:'POST',redirect:githubRedirect,headers:{Authorization:'Bearer '+env.HATRI_STUDIO_DISPATCH_TOKEN,'Content-Type':'application/json',Accept:'application/vnd.github+json','User-Agent':'Hatri-Admin-Studio','X-GitHub-Api-Version':'2022-11-28'},
       body:JSON.stringify({ref:'main',inputs:{action:'prepare_release',release_id:id,auto_publish:'true'}})
      });
      if(!sent.ok)throw Error('dispatch_failed');
     }catch{
      // Never expose GitHub's credential or raw error. If the dispatch
      // reached GitHub and has already been claimed, don't overwrite it.
      const failed=await stmt("UPDATE hatri_admin_publications SET state='failed',message='Could not start publication. Save again to retry.',updated_at=? WHERE id=? AND state='queued'",Date.now(),id).run();
      if(failed.meta?.changes===1)return error('publication_dispatch_failed',502);
     }
     const job=await stmt('SELECT '+publicationFields+' FROM hatri_admin_publications WHERE id=?',id).first();
     return json({...job,recipes:entries.length,published:false},202);
    }
    return json({id,recipes:entries.length,state:'prepared',published:false,dispatch:'https://github.com/kinn-j/hatri/actions/workflows/deploy-hatri-admin.yml'},201);
   }
   if(path==='/api/release-packages'&&request.method==='POST'){
    if(index)return error('use_publish_requests',409);
    let body;try{body=await bodyJson(request);}catch{return error('invalid_body',400);}
    if(!isObject(body)||Object.keys(body).sort().join(',')!=='drafts,snapshot'||body.snapshot!==snapshot||!Array.isArray(body.drafts)||body.drafts.length<1||body.drafts.length>20||body.drafts.some(x=>!isObject(x)||Object.keys(x).sort().join(',')!=='id,revision'||!newId.test(x.id)||!boundedInt(x.revision,1,Number.MAX_SAFE_INTEGER))||!distinct(body.drafts.map(x=>x.id)))return error('invalid_release_selection',400);
    const tags=resultRows(await stmt('SELECT kind,id FROM catalog_v_tags WHERE snapshot=?',snapshot).all());
    const ingredients=resultRows(await stmt('SELECT id FROM catalog_v_ingredients WHERE snapshot=?',snapshot).all());
    const allowed={categories:new Set(tags.filter(x=>x.kind==='category').map(x=>x.id)),regions:new Set(tags.filter(x=>x.kind==='region').map(x=>x.id)),ingredients:new Set(ingredients.map(x=>x.id))};
    // Scan the pinned snapshot by stable cursor; never rely on a truncated D1 result.
    const names=new Set(),slugs=new Set();let after='';
    for(let page=0;page<401;page++){
     const rows=resultRows(await stmt('SELECT id,name,name_hi FROM catalog_v_recipes WHERE snapshot=? AND id>? ORDER BY id LIMIT 50',snapshot,after).all());
     for(const row of rows){names.add(releaseName(row.name));slugs.add(releaseSlug(row.name));}
     if(rows.length<50)break;
     if(page===400)return error('release_catalogue_limit',503);
     after=rows.at(-1).id;
    }
    const entries=[],photos=new Set();
    for(const selected of body.drafts.slice().sort((a,b)=>a.id.localeCompare(b.id))){
     const row=await draft(selected.id);
     if(!row||row.revision!==selected.revision)return error('revision_conflict',409);
     try{
      const original=JSON.parse(row.payload),recipe=prepareNewRecipe(original,row.id,allowed),name=releaseName(recipe.name),slug=releaseSlug(recipe.name);
      if(names.has(name)||slugs.has(slug))throw Error('release_duplicate_name');
      const photo=await verifiedPhoto(env,row.id,original.image);
      if(photos.has(photo.sha256))throw Error('release_duplicate_photo');
      names.add(name);slugs.add(slug);photos.add(photo.sha256);
      entries.push({id:row.id,revision:row.revision,recipe,photo:{key:original.image,sha256:photo.sha256,bytes:photo.bytes,width:photo.width,height:photo.height,path:recipe.image}});
     }catch(e){return json({error:String(e.message).startsWith('release_')?e.message:'release_validation_failed',draft:selected.id},400);}
    }
    const payload=JSON.stringify({format:1,snapshot,entries});
    if(new TextEncoder().encode(payload).length>524288)return error('release_package_too_large',413);
    const id=await digest(new TextEncoder().encode(payload));
    await stmt('INSERT INTO hatri_admin_release_packages(id,snapshot,payload,created_at) VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING',id,snapshot,payload,Date.now()).run();
    return json({id,recipes:entries.length,state:'prepared',published:false},201);
   }
   const release=/^\/api\/release-packages\/([a-f0-9]{64})(?:\/image\/(draft-[a-f0-9-]{36}))?$/.exec(path);
   if(release&&request.method==='GET'){
    const row=await stmt('SELECT payload FROM hatri_admin_release_packages WHERE id=?',release[1]).first();
    if(!row)return error('release_not_found',404);
    if(await digest(new TextEncoder().encode(row.payload))!==release[1])return error('release_integrity_failed',503);
    if(!release[2])return json({id:release[1],payload:row.payload});
    const entry=JSON.parse(row.payload).entries.find(x=>x.id===release[2]);
    if(!entry)return error('image_missing',404);
    try{const photo=await verifiedPhoto(env,entry.id,entry.photo.key);if(photo.sha256!==entry.photo.sha256||photo.bytes!==entry.photo.bytes)throw Error('release_image_changed');return new Response(photo.data,{headers:{...headers,'Content-Type':'image/webp'}});}
    catch{return error('release_image_changed',503);}
   }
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
   if(!image&&request.method==='DELETE'){
    let body;try{body=await bodyJson(request);}catch{return error('invalid_body',400);}
    if(!isObject(body)||Object.keys(body).join(',')!=='revision'||!boundedInt(body.revision,1,Number.MAX_SAFE_INTEGER))return error('invalid_revision',400);
    const deleted=await stmt('DELETE FROM hatri_admin_drafts WHERE id=? AND revision=?',id,body.revision).run();
    if(deleted.meta?.changes!==1)return error('revision_conflict',409);
    return json({id,discarded:true});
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
