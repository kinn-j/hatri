import {allowsCommunityText,communityTextIssue,communityBlockingEnabled,COMMUNITY_BLOCK_SCHEMA,communityPublication,COMMUNITY_REVIEW_SCHEMA,APPLE_REVOCATION_SCHEMA,communityTermsAccepted,blockCommunityAuthor,blockFilter,isCommunityBlocked} from './community-blocks.mjs';
import {appleRevocationConfigured,revokeNativeAppleCode,APPLE_REVOCATION_ERRORS} from './apple-revocation.mjs';
import {isHatriOrigin,isHatriCommunityOrigin,communityPolicyConfigured,IOS_ORIGIN,ANDROID_ORIGIN,isNativeOrigin,iosOriginEnabled,iosCommunityEnabled,androidCommunityEnabled} from './site-origins.mjs';
import {catalogueImageResponse} from './catalogue-images.mjs';
import {MEDIA_PATH,mediaResponse,cleanupMedia} from './media.mjs';
import {EXPLORE_PATH,EXPLORE_SCHEMA_NAMES,exploreResponse,cleanupExplore} from './explore.mjs';
import {ATLAS_PATH,ingredientPhotoResponse} from './ingredient-photo.mjs';
// Phase 2: read-only health and authenticated identity probe; no user data access.
const PROJECT = "hatri-5b44d";
const KEY_ENDPOINTS = [
  "https://www.googleapis.com/service_accounts/v1/metadata/jwk/securetoken@system.gserviceaccount.com",
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
];
const algorithm = {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"};
function decode(part) {
  if (!/^[A-Za-z0-9_-]+$/.test(part) || part.length % 4 === 1) throw Error("invalid encoding");
  return Uint8Array.from(atob(part.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(part.length/4)*4,"=")), c=>c.charCodeAt(0));
}
function json(part) { return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(decode(part))); }

// Only fixed Google endpoints; never follow redirects or forward user credentials.
// "manual" works on older Workers compatibility dates, unlike "error".
export function createGoogleKeyLookup(fetcher=(...args)=>fetch(...args), clock=()=>Date.now()) {
  let cache={until:0,keys:new Map()};
  return async function lookup(kid) {
    if (clock()<cache.until) return cache.keys.get(kid);
    let failure;
    for (const endpoint of KEY_ENDPOINTS) {
      try {
        let response;
        try { response=await fetcher(endpoint,{redirect:"manual",signal:AbortSignal.timeout(3000)}); }
        catch { throw Error("key fetch failed"); }
        if (!response.ok) throw Error("key service unavailable");
        let body;
        try { body=await response.json(); }
        catch { throw Error("key response parse failed"); }
        if (!Array.isArray(body?.keys)) throw Error("invalid key set");
        const keys=new Map();
        for (const key of body.keys) {
          if (key?.kty==="RSA" && typeof key.kid==="string" && typeof key.n==="string" && typeof key.e==="string" && (!key.alg || key.alg==="RS256") && (!key.use || key.use==="sig"))
            keys.set(key.kid,key);
        }
        if (!keys.size) throw Error("invalid key set");
        const control=response.headers.get("Cache-Control")||"";
        const maxAge=/(?:^|,)\s*max-age=(\d+)/i.exec(control);
        const age=Number(response.headers.get("Age")||0);
        const seconds=maxAge && Number.isFinite(age) && age>=0 && !/(?:^|,)\s*(?:no-store|no-cache)\b/i.test(control) ? Math.max(0,Math.min(Number(maxAge[1])-age,3600)) : 0;
        cache={keys,until:clock()+seconds*1000};
        return keys.get(kid);
      } catch(error) { failure=error; }
    }
    throw failure;
  };
}
const googleKey=createGoogleKeyLookup();

export async function verifyFirebaseToken(token, lookup=googleKey, now=Math.floor(Date.now()/1000)) {
  if (typeof token!=="string" || token.length>8192) throw Error("invalid token");
  const parts=token.split(".");
  if (parts.length!==3) throw Error("invalid token");
  let header, claims;
  try { header=json(parts[0]); claims=json(parts[1]); }
  catch { throw Error("token decode failed"); }
  if (!header || !claims || typeof header!=="object" || typeof claims!=="object") throw Error("invalid token");
  if (header.alg!=="RS256" || typeof header.kid!=="string" || !header.kid || header.kid.length>128 || header.crit!==undefined) throw Error("invalid header");
  if (claims.aud!==PROJECT || claims.iss!=="https://securetoken.google.com/"+PROJECT ||
      typeof claims.sub!=="string" || !claims.sub || claims.sub.length>128 ||
      !Number.isSafeInteger(claims.exp) || claims.exp<=now ||
      !Number.isSafeInteger(claims.iat) || claims.iat>now ||
      !Number.isSafeInteger(claims.auth_time) || claims.auth_time>claims.iat ||
      claims.exp<=claims.iat ||
      typeof claims.firebase?.sign_in_provider!=="string" || !claims.firebase.sign_in_provider ||
      claims.firebase.tenant!==undefined) throw Error("invalid claims");
  const jwk=await lookup(header.kid);
  if (!jwk) throw Error("unknown signing key");
  let key, valid;
  try { key=await crypto.subtle.importKey("jwk",jwk,algorithm,false,["verify"]); }
  catch { throw Error("key import failed"); }
  try { valid=await crypto.subtle.verify(algorithm,key,decode(parts[2]),new TextEncoder().encode(parts[0]+"."+parts[1])); }
  catch { throw Error("signature operation failed"); }
  if (!valid) throw Error("invalid signature");
  return {uid:claims.sub,provider:claims.firebase.sign_in_provider};
}

// Public catalogue preview is disabled unless an operator pins a verified snapshot.
// No arbitrary snapshot access, writes, credentials or private records.
const SNAPSHOT_PATTERN=/^[a-f0-9]{64}$/;
const PAGE_SIZE=50;
async function catalogueResponse(request,env,url,headers) {
  const reply=(data,status=200,cache="no-store")=>new Response(JSON.stringify(data),{status,headers:{...headers,"Cache-Control":cache}});
  headers["Vary"]="Origin";
  const origin=request.headers.get("Origin");
  if(isHatriOrigin(origin,env))headers["Access-Control-Allow-Origin"]=origin;
  if(origin && !isHatriOrigin(origin,env))return reply({error:"forbidden"},403);
  if(request.method!=="GET")return reply({error:"method_not_allowed"},405);
  const snap=env?.CATALOGUE_PREVIEW_SNAPSHOT;
  if(typeof snap!=="string"||!SNAPSHOT_PATTERN.test(snap))return reply({error:"catalogue_unavailable"},503);
  try {
    const keys=[...url.searchParams.keys()];
    if(url.pathname==="/catalogue/manifest"){
      if(keys.length)return reply({error:"invalid_query"},400);
      const row=await env.DB.prepare("SELECT manifest FROM catalog_v_snapshots WHERE snapshot=?").bind(snap).first();
      if(!row)return reply({error:"catalogue_unavailable"},503);
      const stored=JSON.parse(row.manifest),m=stored.manifest;
      if(m.snapshot!==snap||m.published!==false||!Number.isSafeInteger(m.recipes)||m.recipes<1||m.recipes>20000||!Number.isSafeInteger(m.ingredients)||m.ingredients<1||m.ingredients>10000)return reply({error:"catalogue_unavailable"},503);
      return reply({format:1,snapshot:snap,recipes:m.recipes,ingredients:m.ingredients,pantryGroups:stored.pantryGroups,pantryCanonical:JSON.stringify(stored.pantryGroups),preview:true},200,"public, max-age=60");
    }
    if(keys.some(k=>k!=="snapshot"&&k!=="after")||url.searchParams.getAll("snapshot").length!==1||url.searchParams.getAll("after").length>1)return reply({error:"invalid_query"},400);
    if(url.searchParams.get("snapshot")!==snap)return reply({error:"snapshot_changed"},409);
    const after=url.searchParams.get("after")||"";
    const recipes=url.pathname==="/catalogue/recipes";
    if(after.length>200||after.includes("\\0"))return reply({error:"invalid_query"},400);
    const sql=recipes?"SELECT id,payload FROM catalog_v_recipes WHERE snapshot=? AND id>? ORDER BY id LIMIT 51":"SELECT id,payload FROM catalog_v_ingredients WHERE snapshot=? AND id>? ORDER BY id LIMIT 51";
    const result=await env.DB.prepare(sql).bind(snap,after).all();
    if(!Array.isArray(result.results)||result.results.length>PAGE_SIZE+1)throw Error("invalid rows");
    const rows=result.results.slice(0,PAGE_SIZE);
    const items=rows.map(row=>({id:row.id,value:JSON.parse(row.payload),canonical:row.payload}));
    return reply({snapshot:snap,items,next:result.results.length>PAGE_SIZE?rows.at(-1).id:null},200,"public, max-age=300");
  }catch{return reply({error:"catalogue_unavailable"},503);}
}

// Private migration pilot, disabled by default. Never accept an owner ID
// from the client. Existing Firebase storage remains authoritative.
const PRIVATE_PATH="/private/preferences";
const PRIVATE_MAX=262144;
function preferenceMap(v){return v!==null&&typeof v==="object"&&!Array.isArray(v);}
export function validPreferencePayload(v){
  if(!preferenceMap(v)||Object.keys(v).sort().join(",")!=="choices,core,filters,ratings")return false;
  if(!Object.values(v).every(preferenceMap))return false;
  const allowed=new Set(["have","cart","cartMeals","tableSelections","savedRecipes","cuis","hostel","nonveg","app"]);
  if(Object.keys(v.core).some(k=>!allowed.has(k)))return false;
  for(const k of ["have","cart","savedRecipes","cuis","app"])if(!preferenceMap(v.core[k]))return false;
  for(const k of ["cartMeals","tableSelections"])if(!Array.isArray(v.core[k]))return false;
  if(typeof v.core.hostel!=="boolean"||typeof v.core.nonveg!=="boolean")return false;
  // Bound complexity and reject prototype-mutating keys at every depth.
  let nodes=0;
  function walk(x,depth){
    if(++nodes>30000||depth>16)return false;
    if(x===null||typeof x==="boolean")return true;
    if(typeof x==="number")return Number.isFinite(x);
    if(typeof x==="string")return x.length<=4096;
    if(Array.isArray(x))return x.length<=5000&&x.every(y=>walk(y,depth+1));
    if(!preferenceMap(x))return false;
    return Object.entries(x).every(([k,y])=>k.length>0&&k.length<=1024&&!["__proto__","constructor","prototype"].includes(k)&&walk(y,depth+1));
  }
  return walk(v,0);
}
async function boundedJson(request){
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type")||""))throw Error("content_type");
  const length=request.headers.get("Content-Length");
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>PRIVATE_MAX))throw Error("too_large");
  if(!request.body)throw Error("invalid_body");
  const reader=request.body.getReader(),chunks=[];let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;
      if(size>PRIVATE_MAX){await reader.cancel().catch(()=>{});throw Error("too_large");}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
async function privatePreferences(request,env,url,headers,lookup){
  const origin=request.headers.get("Origin");
  headers["Vary"]="Origin";
  if(isHatriOrigin(origin,env))headers["Access-Control-Allow-Origin"]=origin;
  const reply=(body,status)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!isHatriOrigin(origin,env))return reply({error:"forbidden"},403);
  if(env?.PRIVATE_PREFERENCES_PILOT!=="1")return reply({error:"private_pilot_disabled"},503);
  if(url.search)return reply({error:"invalid_query"},400);
  if(request.method==="OPTIONS"){
    const method=request.headers.get("Access-Control-Request-Method");
    const requested=(request.headers.get("Access-Control-Request-Headers")||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
    if(!isHatriOrigin(origin,env)||!["GET","PUT"].includes(method)||!requested.includes("authorization")||requested.some(h=>!["authorization","content-type"].includes(h)))return reply({error:"forbidden"},403);
    return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":"GET, PUT","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"300"}});
  }
  if(!["GET","PUT"].includes(request.method))return reply({error:"method_not_allowed"},405);
  const token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(request.headers.get("Authorization")||"")?.[1];
  if(!token)return reply({error:"unauthorized"},401);
  let identity;
  try{identity=await verifyFirebaseToken(token,lookup);}catch{return reply({error:"unauthorized"},401);}
  if(identity.provider==="anonymous")return reply({error:"registered_account_required"},403);
  // Limit rollout to an explicitly configured test account, not all users.
  if(typeof env.PRIVATE_PREFERENCES_TEST_UID!=="string"||identity.uid!==env.PRIVATE_PREFERENCES_TEST_UID)return reply({error:"private_pilot_forbidden"},403);
  const uid=identity.uid;
  try{
    if(request.method==="GET"){
      const row=await env.DB.prepare("SELECT revision,payload FROM hatri_private_preferences WHERE uid=?").bind(uid).first();
      if(!row)return reply({revision:0,preferences:null},200);
      const preferences=JSON.parse(row.payload);
      if(!Number.isSafeInteger(row.revision)||row.revision<1||!validPreferencePayload(preferences))return reply({error:"private_unavailable"},503);
      return reply({revision:row.revision,preferences},200);
    }
    let body;
    try{body=await boundedJson(request);}catch(e){return reply({error:e.message==="too_large"?"payload_too_large":"invalid_body"},e.message==="too_large"?413:400);}
    if(!preferenceMap(body)||Object.keys(body).sort().join(",")!=="expectedRevision,preferences"||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0||body.expectedRevision>=Number.MAX_SAFE_INTEGER||!validPreferencePayload(body.preferences))return reply({error:"invalid_preferences"},400);
    const revision=body.expectedRevision,payload=JSON.stringify(body.preferences);
    if(new TextEncoder().encode(payload).byteLength>PRIVATE_MAX)return reply({error:"payload_too_large"},413);
    // Atomic compare-and-swap. No overwrite of another device's newer state.
    // Exact retries are safe: stale revision returns 409, caller reads again.
    const sql=revision===0?
      "INSERT INTO hatri_private_preferences(uid,revision,payload,updated_at) VALUES(?,1,?,?) ON CONFLICT(uid) DO NOTHING":
      "UPDATE hatri_private_preferences SET payload=?,revision=revision+1,updated_at=? WHERE uid=? AND revision=? AND payload<>?";
    const args=revision===0?[uid,payload,Date.now()]:[payload,Date.now(),uid,revision,payload];
    const result=await env.DB.prepare(sql).bind(...args).run();
    if(result.meta?.changes===1)return reply({revision:revision+1},200);
    const row=await env.DB.prepare("SELECT revision,payload FROM hatri_private_preferences WHERE uid=?").bind(uid).first();
    if(row?.revision===revision&&row.payload===payload)return reply({revision},200);
    return reply({error:"revision_conflict"},409);
  }catch{return reply({error:"private_unavailable"},503);}
}


const REHEARSAL_PATH="/private/rehearsal";
// Firebase accounts:lookup validates current account metadata after JWT verification.
// Safe, fixed reason codes only. Never forward upstream messages or account data.
const ACCOUNT_FAILURES=new Set(["key_missing","key_format","key_restricted","key_invalid","api_disabled","lookup_denied","lookup_unavailable","lookup_response_invalid","account_missing","account_mismatch","account_disabled","revocation_metadata_missing","revocation_metadata_invalid","session_revoked","session_invalid","account_check_failed"]);
export async function checkRehearsalAccount(token,uid,authTime,apiKey,fetcher=(...args)=>fetch(...args),report=()=>{}){
  const deny=reason=>{report(reason);return false;};
  if(typeof apiKey!=="string"||!apiKey)return deny("key_missing");
  if(!/^[A-Za-z0-9_-]{20,100}$/.test(apiKey))return deny("key_format");
  if(!Number.isSafeInteger(authTime)||authTime<0)return deny("session_invalid");
  let response;
  try{
    response=await fetcher("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+encodeURIComponent(apiKey),{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:token}),redirect:"manual",signal:AbortSignal.timeout(5000)
    });
  }catch{return deny("lookup_unavailable");}
  let data;
  try{data=await response.json();}catch{return deny(response.ok?"lookup_response_invalid":"lookup_unavailable");}
  if(!response.ok){
    const details=Array.isArray(data?.error?.details)?data.error.details:[];
    const codes=new Set(details.map(d=>d?.reason).filter(x=>typeof x==="string"));
    // Exact known codes only; no upstream message is exposed or logged.
    const message=typeof data?.error?.message==="string"?data.error.message.split(" : ")[0].trim():"";
    if(codes.has("API_KEY_INVALID")||message==="API_KEY_INVALID"||message==="INVALID_API_KEY")return deny("key_invalid");
    if(["API_KEY_HTTP_REFERRER_BLOCKED","API_KEY_IP_ADDRESS_BLOCKED","API_KEY_SERVICE_BLOCKED","API_KEY_ANDROID_APP_BLOCKED","API_KEY_IOS_APP_BLOCKED"].some(x=>codes.has(x)))return deny("key_restricted");
    if(codes.has("SERVICE_DISABLED")||message==="OPERATION_NOT_ALLOWED")return deny("api_disabled");
    if(message==="USER_DISABLED")return deny("account_disabled");
    if(message==="USER_NOT_FOUND")return deny("account_missing");
    if(message==="TOKEN_EXPIRED"||message==="INVALID_ID_TOKEN")return deny("session_invalid");
    if(response.status===429||response.status>=500)return deny("lookup_unavailable");
    return deny("lookup_denied");
  }
  if(!Array.isArray(data?.users))return deny("lookup_response_invalid");
  if(data.users.length===0)return deny("account_missing");
  if(data.users.length!==1)return deny("lookup_response_invalid");
  const u=data.users[0];
  if(u?.localId!==uid)return deny("account_mismatch");
  if(u.disabled===true)return deny("account_disabled");
  if(u.disabled!==false&&u.disabled!==undefined)return deny("lookup_response_invalid");
  if(u.validSince===undefined||u.validSince===null)return deny("revocation_metadata_missing");
  if(typeof u.validSince!=="string"||!/^\d+$/.test(u.validSince)||!Number.isSafeInteger(Number(u.validSince)))return deny("revocation_metadata_invalid");
  if(Number(u.validSince)>authTime)return deny("session_revoked");
  return true;
}
function validRehearsal(v){
  if(!validPreferencePayload(v))return false;
  const core=v.core;
  return Object.keys(core).length===9&&Object.keys(core.have).every(k=>["salt","water","oil"].includes(k)&&core.have[k]===1)
    &&["cart","savedRecipes","cuis","app"].every(k=>Object.keys(core[k]).length===0)
    &&core.cartMeals.length===0&&core.tableSelections.length===0&&core.hostel===false&&core.nonveg===false
    &&["filters","choices","ratings"].every(k=>Object.keys(v[k]).length===0);
}
async function rehearsal(request,env,url,headers,lookup,accountCheck){
  const origin=request.headers.get("Origin");
  headers["Vary"]="Origin";
  if(isHatriOrigin(origin,env))headers["Access-Control-Allow-Origin"]=origin;
  const reply=(data,status)=>new Response(JSON.stringify(data),{status,headers});
  if(origin&&!isHatriOrigin(origin,env))return reply({error:"forbidden"},403);
  if(env?.PRIVATE_PREFERENCES_PILOT!=="1"||env?.PRIVATE_PRIMARY_REHEARSAL!=="1")return reply({error:"rehearsal_disabled"},503);
  if(url.search)return reply({error:"invalid_query"},400);
  if(request.method==="OPTIONS"){
    const method=request.headers.get("Access-Control-Request-Method");
    const h=(request.headers.get("Access-Control-Request-Headers")||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
    if(!isHatriOrigin(origin,env)||!["GET","PUT","DELETE"].includes(method)||!h.includes("authorization")||h.some(x=>!["authorization","content-type"].includes(x)))return reply({error:"forbidden"},403);
    return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":"GET, PUT, DELETE","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"300"}});
  }
  if(!["GET","PUT","DELETE"].includes(request.method))return reply({error:"method_not_allowed"},405);
  const token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(request.headers.get("Authorization")||"")?.[1];
  let id,authTime;
  try{if(!token)throw Error("missing");id=await verifyFirebaseToken(token,lookup);authTime=json(token.split(".")[1]).auth_time;}catch{return reply({error:"unauthorized"},401);}
  if(id.provider==="anonymous"||id.uid!==env.PRIVATE_PREFERENCES_TEST_UID)return reply({error:"forbidden"},403);
  let reason="account_check_failed";
  const report=code=>{if(ACCOUNT_FAILURES.has(code))reason=code;};
  // Diagnostics are returned ONLY after verified JWT, exact test UID and origin checks.
  // Injection for tests remains fail-closed: only literal true authorizes access.
  try{
    if(await accountCheck(token,id.uid,authTime,env.FIREBASE_WEB_API_KEY,undefined,report)!==true)
      return reply({error:"account_check_failed",reason},403);
  }catch{return reply({error:"account_check_failed",reason:"account_check_failed"},403);}
  // Synthetic data only. The verified backup table is never accessed.
  const uid=id.uid;
  try{
    if(request.method==="GET"){
      const row=await env.DB.prepare("SELECT revision,payload,deleted FROM hatri_primary_rehearsal WHERE uid=?").bind(uid).first();
      if(!row)return reply({revision:0,preferences:null},200);
      if(row.deleted===1)return reply({error:"rehearsal_deleted"},410);
      const prefs=JSON.parse(row.payload);
      if(!Number.isSafeInteger(row.revision)||row.revision<1||!validRehearsal(prefs))return reply({error:"rehearsal_unavailable"},503);
      return reply({revision:row.revision,preferences:prefs},200);
    }
    let body;
    try{body=await boundedJson(request);}catch(e){return reply({error:"invalid_body"},e.message==="too_large"?413:400);}
    if(!preferenceMap(body)||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0||body.expectedRevision>=Number.MAX_SAFE_INTEGER)return reply({error:"invalid_revision"},400);
    const rev=body.expectedRevision;
    let result;
    if(request.method==="DELETE"){
      if(Object.keys(body).join(",")!=="expectedRevision")return reply({error:"invalid_body"},400);
      if(Math.floor(Date.now()/1000)-authTime>300)return reply({error:"recent_sign_in_required"},403);
      result=rev===0?
        await env.DB.prepare("INSERT INTO hatri_primary_rehearsal(uid,revision,payload,deleted) VALUES(?,1,NULL,1) ON CONFLICT(uid) DO NOTHING").bind(uid).run():
        await env.DB.prepare("UPDATE hatri_primary_rehearsal SET payload=NULL,deleted=1,revision=revision+1 WHERE uid=? AND revision=? AND deleted=0").bind(uid,rev).run();
    }else{
      if(Object.keys(body).sort().join(",")!=="expectedRevision,preferences"||!validRehearsal(body.preferences))return reply({error:"invalid_preferences"},400);
      const payload=JSON.stringify(body.preferences);
      result=rev===0?
        await env.DB.prepare("INSERT INTO hatri_primary_rehearsal(uid,revision,payload,deleted) VALUES(?,1,?,0) ON CONFLICT(uid) DO NOTHING").bind(uid,payload).run():
        await env.DB.prepare("UPDATE hatri_primary_rehearsal SET payload=?,revision=revision+1 WHERE uid=? AND revision=? AND deleted=0 AND payload<>?").bind(payload,uid,rev,payload).run();
    }
    if(result.meta?.changes===1)return reply({revision:rev+1},200);
    const row=await env.DB.prepare("SELECT revision,payload,deleted FROM hatri_primary_rehearsal WHERE uid=?").bind(uid).first();
    if(row?.deleted===1)return reply({error:"rehearsal_deleted"},410);
    if(request.method==="PUT"&&row?.revision===rev&&row.payload===JSON.stringify(body.preferences))return reply({revision:rev},200);
    return reply({error:"revision_conflict"},409);
  }catch{return reply({error:"rehearsal_unavailable"},503);}
}

// Primary storage is separate from backup and rehearsal. Off by default.
// An admin-created Firestore lock must exist, with its epoch matching the Worker.
// Its owner-only read permission is introduced with the rules that block ALL
// legacy preference writes/deletes. Old rules cannot authorize this lookup.
const PRIMARY_PATH="/private/primary";
const PRIMARY_RECOVERY_PATH="/private/primary/recovery";
const PRIMARY_EPOCH=/^[a-zA-Z0-9_-]{16,80}$/;
const PRIMARY_WRITE_INTERVAL=5000;
// Conservative pilot-wide admission budget, shared by all Worker instances.
// It limits admitted primary data operations, not Cloudflare's total requests
// or other endpoints. UTC rollover cannot reset the count backwards.
const PRIMARY_DAILY_BUDGET=500;
async function reservePrimaryOperation(db,now=Date.now()){
  const day=Math.floor(now/86400000);
  const result=await db.prepare("INSERT INTO hatri_primary_daily_budget(id,day,used) VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET day=excluded.day,used=CASE WHEN hatri_primary_daily_budget.day<excluded.day THEN 1 ELSE hatri_primary_daily_budget.used+1 END WHERE hatri_primary_daily_budget.day<excluded.day OR (hatri_primary_daily_budget.day=excluded.day AND hatri_primary_daily_budget.used<?)").bind(day,PRIMARY_DAILY_BUDGET).run();
  return result.meta?.changes===1;
}
function canonicalPrimary(value){
  if(Array.isArray(value))return value.map(canonicalPrimary);
  if(preferenceMap(value))return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonicalPrimary(value[k])]));
  return value;
}
async function primaryDocument(token,uid,tail,fetcher=(...args)=>fetch(...args)){
  const name="projects/"+PROJECT+"/databases/(default)/documents/users/"+encodeURIComponent(uid)+"/"+tail;
  const response=await fetcher("https://firestore.googleapis.com/v1/"+name,{
    method:"GET",headers:{Authorization:"Bearer "+token},redirect:"manual",signal:AbortSignal.timeout(5000)
  });
  if(response.status===404)return null;
  if(!response.ok)throw Error("firestore_unavailable");
  const value=await response.json();
  // The response name contains the original UID, not its URL encoding.
  if(value?.name!=="projects/"+PROJECT+"/databases/(default)/documents/users/"+uid+"/"+tail||
     !preferenceMap(value.fields))throw Error("firestore_unavailable");
  return value.fields;
}
// No coercion of unsupported Firestore types, unsafe integers or field names.
export function decodePrimarySource(fields){
  if(!preferenceMap(fields))throw Error("source_invalid");
  const expected=["choices","core","filters","ratings"];
  if(Object.keys(fields).some(k=>k!=="updatedAt"&&!expected.includes(k))||
      !expected.every(k=>Object.hasOwn(fields,k)))throw Error("source_invalid");
  let nodes=0;
  function object(map,depth){
    if(!preferenceMap(map))throw Error("source_invalid");
    return Object.fromEntries(Object.entries(map).map(([k,v])=>{
      if(!k||k.length>1024||["__proto__","constructor","prototype"].includes(k))throw Error("source_invalid");
      return [k,decode(v,depth)];
    }));
  }
  function decode(v,depth){
    if(++nodes>30000||depth>16||!preferenceMap(v)||Object.keys(v).length!==1)throw Error("source_invalid");
    const [type,x]=Object.entries(v)[0];
    if(type==="nullValue"&&(x===null||x==="NULL_VALUE"))return null;
    if(type==="booleanValue"&&typeof x==="boolean")return x;
    if(type==="stringValue"&&typeof x==="string"&&x.length<=4096)return x;
    if(type==="integerValue"&&typeof x==="string"&&/^-?\d+$/.test(x)&&Number.isSafeInteger(Number(x)))return Number(x);
    if(type==="doubleValue"&&typeof x==="number"&&Number.isFinite(x))return x;
    if(type==="arrayValue"&&preferenceMap(x)&&Object.keys(x).every(k=>k==="values")&&
        (x.values===undefined||Array.isArray(x.values)&&x.values.length<=5000))return (x.values||[]).map(y=>decode(y,depth+1));
    if(type==="mapValue"&&preferenceMap(x)&&Object.keys(x).every(k=>k==="fields")&&
        (x.fields===undefined||preferenceMap(x.fields)))return object(x.fields||{},depth+1);
    throw Error("source_invalid");
  }
  const result=object(Object.fromEntries(expected.map(k=>[k,fields[k]])),0);
  if(!validPreferencePayload(result)||new TextEncoder().encode(JSON.stringify(result)).byteLength>PRIVATE_MAX)throw Error("source_invalid");
  return result;
}
async function primaryPreferences(request,env,url,headers,lookup,accountCheck,readDocument){
  const origin=request.headers.get("Origin");
  headers["Vary"]="Origin";
  if(isHatriOrigin(origin,env))headers["Access-Control-Allow-Origin"]=origin;
  const reply=(data,status)=>new Response(JSON.stringify(data),{status,headers});
  if(origin&&!isHatriOrigin(origin,env))return reply({error:"forbidden"},403);
  const recovery=url.pathname===PRIMARY_RECOVERY_PATH;
  let mode=env?.PRIVATE_PRIMARY_MODE,epoch=env?.PRIVATE_PRIMARY_EPOCH;
  if(env?.PRIVATE_PREFERENCES_PILOT!=="1"||!["read","write"].includes(mode)||
      typeof epoch!=="string"||!PRIMARY_EPOCH.test(epoch))return reply({error:"primary_disabled"},503);
  if(url.search)return reply({error:"invalid_query"},400);
  if(request.method==="OPTIONS"){
    const method=request.headers.get("Access-Control-Request-Method");
    const requested=(request.headers.get("Access-Control-Request-Headers")||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
    if(!isHatriOrigin(origin,env)||!(recovery?["GET"]:["GET","POST","PUT"]).includes(method)||!requested.includes("authorization")||requested.some(h=>!["authorization","content-type","x-hatri-primary-epoch"].includes(h)))return reply({error:"forbidden"},403);
    return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":recovery?"GET":"GET, POST, PUT","Access-Control-Allow-Headers":"Authorization, Content-Type, X-Hatri-Primary-Epoch","Access-Control-Max-Age":"300"}});
  }
  if(!(recovery?["GET"]:["GET","POST","PUT"]).includes(request.method))return reply({error:"method_not_allowed"},405);
  const token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(request.headers.get("Authorization")||"")?.[1];
  let identity,authTime;
  try{identity=await verifyFirebaseToken(token,lookup);authTime=json(token.split(".")[1]).auth_time;}catch{return reply({error:"unauthorized"},401);}
  const uid=identity.uid;
  if(identity.provider==="anonymous")return reply({error:"forbidden"},403);
  // Existing pilot remains unchanged. Additional accounts require an explicit
  // operator enrollment and their own epoch; the master mode can still stop writes.
  let enrolled=false;
  if(env.PRIVATE_PRIMARY_COHORT==="1"){
    let enrollment;
    try{enrollment=await env.DB.prepare("SELECT epoch,mode FROM hatri_primary_enrollment WHERE uid=?").bind(uid).first();}
    catch{return reply({error:"primary_unavailable"},503);}
    if(enrollment){
      if(!["read","write"].includes(enrollment.mode)||
         typeof enrollment.epoch!=="string"||!PRIMARY_EPOCH.test(enrollment.epoch)||
         enrollment.epoch===epoch)return reply({error:"forbidden"},403);
      epoch=enrollment.epoch;enrolled=true;
      if(enrollment.mode==="read")mode="read";
    }
  }
  if(!enrolled&&uid!==env.PRIVATE_PREFERENCES_TEST_UID)return reply({error:"forbidden"},403);
  try{if(await accountCheck(token,uid,authTime,env.FIREBASE_WEB_API_KEY)!==true)return reply({error:"account_check_failed"},403);}catch{return reply({error:"account_check_failed"},403);}
  // Reject stale journals before any preference read or mutation. Legacy pilot
  // remains compatible with the published client until explicitly enrolled.
  const suppliedEpoch=request.headers.get("X-Hatri-Primary-Epoch");
  if(enrolled&&suppliedEpoch===null)return reply({error:"primary_epoch_required"},409);
  if(suppliedEpoch!==null&&suppliedEpoch!==epoch)return reply({error:"primary_epoch_mismatch"},409);
  if(mode==="read"&&request.method!=="GET")return reply({error:"primary_read_only"},503);
  if(recovery&&mode!=="read")return reply({error:"recovery_requires_read_mode"},409);
  if(recovery&&Math.floor(Date.now()/1000)-authTime>300)return reply({error:"recent_sign_in_required"},403);
  const locked=async()=>{
    const lock=await readDocument(token,uid,"storageControl/primary");
    return preferenceMap(lock)&&Object.keys(lock).sort().join(",")==="epoch,mode"&&
      lock.mode?.stringValue==="frozen"&&lock.epoch?.stringValue===epoch;
  };
  try{if(!await locked())return reply({error:"firebase_not_frozen"},409);}catch{return reply({error:"freeze_unverified"},503);}
  try{
    const gate=await env.DB.prepare("SELECT state FROM hatri_primary_write_fence WHERE epoch=?").bind(epoch).first();
    if(!gate||!["open","closed"].includes(gate.state))return reply({error:"primary_fence_missing"},503);
    if(request.method!=="GET"&&gate.state!=="open")return reply({error:"primary_fence_closed"},409);
    if(recovery&&gate.state!=="closed")return reply({error:"recovery_requires_closed_fence"},409);
    if(!await reservePrimaryOperation(env.DB))return reply({error:"primary_daily_budget"},429);
    const read=()=>env.DB.prepare("SELECT epoch,revision,payload,updated_at FROM hatri_primary_preferences WHERE uid=?").bind(uid).first();
    const valid=row=>row.epoch===epoch&&Number.isSafeInteger(row.revision)&&row.revision>=1&&
      Number.isSafeInteger(row.updated_at)&&row.updated_at>=0&&validPreferencePayload(JSON.parse(row.payload));
    if(recovery){
      const row=await read();
      if(!row||!valid(row))return reply({error:"primary_epoch_or_data_invalid"},409);
      let source;
      try{const fields=await readDocument(token,uid,"preferences/app");if(!fields)return reply({error:"source_missing"},409);source=decodePrimarySource(fields);if(!await locked())return reply({error:"firebase_not_frozen"},409);}catch{return reply({error:"source_unverified"},503);}
      const matches=JSON.stringify(canonicalPrimary(source))===JSON.stringify(canonicalPrimary(JSON.parse(row.payload)));
      return reply({epoch,revision:row.revision,fence:"closed",matches},200);
    }
    if(request.method==="GET"){
      const row=await read();
      if(!row)return reply({revision:0,preferences:null},200);
      if(!valid(row))return reply({error:"primary_epoch_or_data_invalid"},409);
      return reply({revision:row.revision,preferences:JSON.parse(row.payload)},200);
    }
    if(request.method==="POST"){
      // A proxy can represent an empty POST as a stream instead of null.
      // Inspect the stream without buffering an unexpected request body.
      if(request.body!==null){
        const reader=request.body.getReader();
        try{
          for(;;){
            const {done,value}=await reader.read();
            if(done)break;
            if(value.byteLength){
              void reader.cancel().catch(()=>{});
              return reply({error:"invalid_body"},400);
            }
          }
        }catch{return reply({error:"invalid_body"},400);}
        finally{reader.releaseLock();}
      }
      if(Math.floor(Date.now()/1000)-authTime>300)return reply({error:"recent_sign_in_required"},403);
      const existing=await read();
      if(existing)return reply({error:"already_seeded"},409);
      let source;
      try{
        const fields=await readDocument(token,uid,"preferences/app");
        if(!fields)return reply({error:"source_missing"},409);
        source=decodePrimarySource(fields);
        if(!await locked())return reply({error:"firebase_not_frozen"},409);
      }catch{return reply({error:"source_unverified"},503);}
      let result;
      try{
        result=await env.DB.prepare("INSERT INTO hatri_primary_preferences(uid,epoch,revision,payload,updated_at) VALUES(?,?,1,?,?) ON CONFLICT(uid) DO NOTHING").bind(uid,epoch,JSON.stringify(source),Date.now()).run();
      }catch(error){
        return String(error?.message||"").includes("primary_fence_closed")
          ?reply({error:"primary_fence_closed"},409)
          :reply({error:"primary_seed_storage_failed"},503);
      }
      return result.meta?.changes===1?reply({revision:1},200):reply({error:"already_seeded"},409);
    }
    let body;
    try{body=await boundedJson(request);}catch(e){return reply({error:"invalid_body"},e.message==="too_large"?413:400);}
    if(!preferenceMap(body)||Object.keys(body).sort().join(",")!=="expectedRevision,preferences"||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<1||body.expectedRevision>=Number.MAX_SAFE_INTEGER||!validPreferencePayload(body.preferences))return reply({error:"invalid_preferences"},400);
    const rev=body.expectedRevision,payload=JSON.stringify(body.preferences),now=Date.now();
    if(new TextEncoder().encode(payload).byteLength>PRIVATE_MAX)return reply({error:"payload_too_large"},413);
    // Lock stays in place throughout cutover/rollback; operator must quiesce
    // old Worker versions before releasing it. Never re-seed or overwrite on conflict.
    const result=await env.DB.prepare("UPDATE hatri_primary_preferences SET payload=?,revision=revision+1,updated_at=? WHERE uid=? AND epoch=? AND revision=? AND payload<>? AND updated_at<=?").bind(payload,now,uid,epoch,rev,payload,now-PRIMARY_WRITE_INTERVAL).run();
    if(result.meta?.changes===1)return reply({revision:rev+1},200);
    const row=await read();
    if(!row)return reply({error:"primary_not_seeded"},409);
    if(!valid(row))return reply({error:"primary_epoch_or_data_invalid"},409);
    if(row.revision!==rev)return reply({error:"revision_conflict"},409);
    if(row.payload===payload)return reply({revision:rev},200);
    if(row.updated_at>now-PRIMARY_WRITE_INTERVAL)return reply({error:"write_paced"},429);
    return reply({error:"revision_conflict"},409);
  }catch(error){return String(error?.message||"").includes("primary_fence_closed")?reply({error:"primary_fence_closed"},409):reply({error:"primary_unavailable"},503);}
}

// Fresh-launch API: no Firestore marker, legacy migration or test UID needed.
const KITCHEN_PATH="/private/kitchen";
const KITCHEN_DAILY_BUDGET=5000;
function kitchenDailyBudget(env){const n=Number(env?.PRODUCTION_KITCHEN_DAILY_BUDGET);return Number.isSafeInteger(n)&&n>=5000&&n<=100000?n:KITCHEN_DAILY_BUDGET;}

function legacyRetired(env){
  // Operator attestation, not a remote Firebase audit. Refuse erasure while
  // the old D1 pilot can still accept writes.
  return env?.PRODUCTION_LEGACY_RETIRED==="1"&&env.PRIVATE_PREFERENCES_PILOT!=="1";
}
function erasureConfigured(env){
  return env?.PRODUCTION_KITCHEN_ERASURE==="1"&&legacyRetired(env)&&env.PRODUCTION_KITCHEN_MODE==="write"&&env.PRODUCTION_DISCUSSIONS==="1"&&env.PRODUCTION_ACTIVITY==="1"&&env.PRODUCTION_MEDIA==="1";
}
async function launchCapabilities(env){
  const required={
          kitchen:["hatri_kitchens","hatri_kitchen_daily_budget","hatri_kitchen_erasure","hatri_kitchen_erase_payload","hatri_kitchen_no_recreate","hatri_kitchen_no_restore"],
          media:["hatri_media","hatri_media_reports","hatri_media_garbage","hatri_media_budget","hatri_media_reserve","hatri_media_update_guard","hatri_media_enqueue_delete","hatri_media_report_guard","hatri_media_budget_insert_guard","hatri_media_budget_update_guard","hatri_media_account_erasure"],
          activity:["hatri_activity_consent","hatri_activity_events","hatri_activity_budget","hatri_activity_owner_time","hatri_activity_expiry","hatri_activity_consent_fence_insert","hatri_activity_consent_fence_update","hatri_activity_event_guard","hatri_activity_account_erasure"],
          discussions:["hatri_discussion_messages","hatri_discussion_likes","hatri_discussion_reports","hatri_discussion_budget","hatri_discussion_parent_guard","hatri_discussion_message_update_guard","hatri_discussion_message_erased","hatri_discussion_like_erased","hatri_discussion_report_erased","hatri_discussion_account_erasure","hatri_discussion_budget_erased_insert","hatri_discussion_budget_erased_update"]
        };
  const names=[...required.kitchen,...required.discussions,...required.activity,...required.media,...EXPLORE_SCHEMA_NAMES,...(communityBlockingEnabled(env)?COMMUNITY_BLOCK_SCHEMA:[]),...(communityPolicyConfigured(env)?COMMUNITY_REVIEW_SCHEMA:[]),...(iosOriginEnabled(env)?APPLE_REVOCATION_SCHEMA:[])];
  const result=await env.DB.prepare("SELECT name FROM sqlite_master WHERE name IN ("+names.map(()=>"?").join(",")+")").bind(...names).all();
  const found=new Set((result.results||[]).map(r=>r.name));
  const schema={kitchen:required.kitchen.every(n=>found.has(n)),discussions:required.discussions.every(n=>found.has(n)),activity:required.activity.every(n=>found.has(n)),media:required.media.every(n=>found.has(n)),explore:EXPLORE_SCHEMA_NAMES.every(n=>found.has(n))&&(!communityBlockingEnabled(env)||COMMUNITY_BLOCK_SCHEMA.every(n=>found.has(n)))&&(!communityPolicyConfigured(env)||COMMUNITY_REVIEW_SCHEMA.every(n=>found.has(n)))&&(!iosOriginEnabled(env)||APPLE_REVOCATION_SCHEMA.every(n=>found.has(n)))};
  const enabled={kitchen:env.PRODUCTION_KITCHEN_MODE==="write",discussions:env.PRODUCTION_DISCUSSIONS==="1",erasure:erasureConfigured(env),activity:env.PRODUCTION_ACTIVITY==="1",media:env.PRODUCTION_MEDIA==="1"};
  const bindings={media:!!env.MEDIA&&typeof env.MEDIA.head==="function"&&typeof env.MEDIA.put==="function"&&typeof env.MEDIA.get==="function"&&typeof env.MEDIA.delete==="function"};
  return {schema,enabled,bindings,legacy:{pilotDisabled:env.PRIVATE_PREFERENCES_PILOT!=="1",retired:legacyRetired(env)}};
}
function allLaunchSchema(status,requireExplore=false){
  return status.schema.kitchen&&status.schema.discussions&&status.schema.activity&&status.schema.media&&status.bindings.media&&(!requireExplore||status.schema.explore);
}

async function productionKitchen(request,env,url,headers,lookup,accountCheck){
  const origin=request.headers.get("Origin");
  headers["Vary"]="Origin";
  if(isHatriOrigin(origin,env))headers["Access-Control-Allow-Origin"]=origin;
  const reply=(body,status)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!isHatriOrigin(origin,env))return reply({error:"forbidden"},403);
  if(env?.PRODUCTION_KITCHEN_MODE!=="write"&&env?.PRODUCTION_KITCHEN_MODE!=="read")return reply({error:"primary_disabled"},503);
  if(url.search)return reply({error:"invalid_query"},400);
  const erasureEnabled=erasureConfigured(env);
  const methods=erasureEnabled?["GET","POST","PUT","DELETE"]:["GET","POST","PUT"];
  if(request.method==="OPTIONS"){
    const method=request.headers.get("Access-Control-Request-Method");
    const requested=(request.headers.get("Access-Control-Request-Headers")||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
    if(!isHatriOrigin(origin,env)||!methods.includes(method)||!requested.includes("authorization")||requested.some(h=>!["authorization","content-type"].includes(h)))return reply({error:"forbidden"},403);
    return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":methods.join(", "),"Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"300"}});
  }
  if(!methods.includes(request.method))return reply({error:"method_not_allowed"},405);
  const token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(request.headers.get("Authorization")||"")?.[1];
  let identity,authTime;
  try{identity=await verifyFirebaseToken(token,lookup);authTime=json(token.split(".")[1]).auth_time;}catch{return reply({error:"unauthorized"},401);}
  if(identity.provider==="anonymous"&&request.method!=="DELETE")return reply({error:"forbidden"},403);
  const uid=identity.uid;
  if(env.PRODUCTION_KITCHEN_MODE==="read"&&request.method!=="GET")return reply({error:"primary_read_only"},503);
  if(request.method==="DELETE"&&identity.provider!=="anonymous"&&Math.floor(Date.now()/1000)-authTime>300)return reply({error:"recent_sign_in_required"},403);
  let body;
  if(request.method==="PUT"){
    try{body=await boundedJson(request);}catch(e){return reply({error:"invalid_body"},e.message==="too_large"?413:400);}
    if(!preferenceMap(body)||Object.keys(body).sort().join(",")!=="expectedRevision,preferences"||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<1||body.expectedRevision>=Number.MAX_SAFE_INTEGER||!validPreferencePayload(body.preferences))return reply({error:"invalid_preferences"},400);
  }
  if(["POST","DELETE"].includes(request.method)&&request.body!==null){
    // Permit proxy-provided empty streams, never arbitrary initial data.
    const reader=request.body.getReader();
    try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.byteLength){void reader.cancel().catch(()=>{});return reply({error:"invalid_body"},400);}}}
    catch{return reply({error:"invalid_body"},400);}
    finally{reader.releaseLock();}
  }
  try{
    // Admission is capped globally, before account lookup, to bound provider
    // work. This is a conservative launch limit, not a promise of free usage.
    const day=Math.floor(Date.now()/86400000);
    const admitted=await env.DB.prepare("INSERT INTO hatri_kitchen_daily_budget(id,day,used) VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET day=excluded.day,used=CASE WHEN hatri_kitchen_daily_budget.day<excluded.day THEN 1 ELSE hatri_kitchen_daily_budget.used+1 END WHERE hatri_kitchen_daily_budget.day<excluded.day OR (hatri_kitchen_daily_budget.day=excluded.day AND hatri_kitchen_daily_budget.used<?)").bind(day,kitchenDailyBudget(env)).run();
    if(admitted.meta?.changes!==1)return reply({error:"primary_daily_budget"},429);
    try{if(await accountCheck(token,uid,authTime,env.FIREBASE_WEB_API_KEY)!==true)return reply({error:"account_check_failed"},403);}catch{return reply({error:"account_check_failed"},403);}
    if(request.method==="DELETE"){
      // Never create an irreversible erasure tombstone until Explore posts,
      // likes, reports, profiles and durable garbage cleanup participate.
      if(!allLaunchSchema(await launchCapabilities(env),true))return reply({error:"primary_unavailable"},503);
      const subject=json(token.split(".")[1]).firebase?.identities?.["apple.com"]?.[0];
      if(typeof subject==="string"&&subject){
        const existing=await env.DB.prepare("SELECT 1 AS erased FROM hatri_kitchen_erasure WHERE uid=?").bind(uid).first();
        if(!existing){
          const receipt=await env.DB.prepare("SELECT revoked_at FROM hatri_apple_revocations WHERE uid=? AND subject=?").bind(uid,subject).first();
          if(!receipt||Date.now()-receipt.revoked_at>300000||receipt.revoked_at<authTime*1000)return reply({error:"apple_revocation_required"},403);
        }
      }
      // The INSERT and its erasure trigger are one atomic SQLite statement.
      // Retry after a lost response is harmless; no request body or target UID.
      await env.DB.prepare("INSERT INTO hatri_kitchen_erasure(uid,erased_at) VALUES(?,?) ON CONFLICT(uid) DO NOTHING").bind(uid,Date.now()).run();
      return reply({erased:true},200);
    }
    const erased=()=>env.DB.prepare("SELECT 1 AS erased FROM hatri_kitchen_erasure WHERE uid=?").bind(uid).first();
    if(await erased())return reply({error:"kitchen_erased"},410);
    const read=()=>env.DB.prepare("SELECT revision,payload,updated_at FROM hatri_kitchens WHERE uid=?").bind(uid).first();
    const valid=row=>Number.isSafeInteger(row.revision)&&row.revision>=1&&Number.isSafeInteger(row.updated_at)&&row.updated_at>=0&&validPreferencePayload(JSON.parse(row.payload));
    if(request.method==="GET"){
      const row=await read();
      if(!row)return await erased()?reply({error:"kitchen_erased"},410):reply({revision:0,preferences:null},200);
      if(!valid(row))return reply({error:"primary_epoch_or_data_invalid"},409);
      return reply({revision:row.revision,preferences:JSON.parse(row.payload)},200);
    }
    if(request.method==="POST"){
      const initial={core:{have:{},cart:{},cartMeals:[],tableSelections:[],savedRecipes:{},cuis:{},hostel:false,nonveg:false,app:{}},filters:{},choices:{},ratings:{}};
      // Repeated or concurrent initialization cannot overwrite a saved row.
      const result=await env.DB.prepare("INSERT INTO hatri_kitchens(uid,revision,payload,updated_at) VALUES(?,1,?,?) ON CONFLICT(uid) DO NOTHING").bind(uid,JSON.stringify(initial),Date.now()).run();
      if(result.meta?.changes===1)return reply({revision:1},200);
      const row=await read();
      if(!row||!valid(row))return await erased()?reply({error:"kitchen_erased"},410):reply({error:"primary_unavailable"},503);
      return reply({revision:row.revision},200);
    }
    const revision=body.expectedRevision,payload=JSON.stringify(body.preferences),now=Date.now();
    const result=await env.DB.prepare("UPDATE hatri_kitchens SET payload=?,revision=revision+1,updated_at=? WHERE uid=? AND revision=? AND payload<>? AND updated_at<=?").bind(payload,now,uid,revision,payload,now-PRIMARY_WRITE_INTERVAL).run();
    if(result.meta?.changes===1)return reply({revision:revision+1},200);
    const row=await read();
    if(!row)return await erased()?reply({error:"kitchen_erased"},410):reply({error:"primary_not_seeded"},409);
    if(!valid(row))return reply({error:"primary_epoch_or_data_invalid"},409);
    if(row.revision!==revision)return reply({error:"revision_conflict"},409);
    if(row.payload===payload)return reply({revision},200);
    if(row.updated_at>now-PRIMARY_WRITE_INTERVAL)return reply({error:"write_paced"},429);
    return reply({error:"revision_conflict"},409);
  }catch(error){return String(error?.message||"").includes("kitchen_erased")?reply({error:"kitchen_erased"},410):reply({error:"primary_unavailable"},503);}
}


// Fresh-launch discussion API. No legacy data import or live route switch.
const DISCUSSION_PATH="/community/comments";
const DISCUSSION_ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const discussionRecipe=v=>typeof v==="string"&&v.length>=1&&v.length<=200&&v.trim()===v&&!/[\u0000-\u001f\u007f]/.test(v);
const discussionId=v=>typeof v==="string"&&DISCUSSION_ID.test(v);
const discussionText=v=>typeof v==="string"&&v.length>=1&&v.length<=1000&&v.trim()===v&&v.trim().length>0;
function discussionPublicIdentity(claims){
  const raw=typeof claims?.name==='string'?claims.name.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,60):'';
  const name=raw&&allowsCommunityText(raw)&&!/\S+@\S+/.test(raw)?raw:'Hatri cook';
  let photo=null;
  if(typeof claims?.picture==='string'&&claims.picture.length<=512){
    try{const u=new URL(claims.picture);if(u.protocol==='https:'&&/^lh\d+\.googleusercontent\.com$/.test(u.hostname)&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash)photo=u.href;}catch{}
  }
  return {name,photo};
}
// Older clients could publish content that the current policy rejects. Mask it
// without rewriting rows, losing thread controls or changing pagination.
function publicDiscussionRow(row){
  const item={...row,mine:!!row.mine,liked:!!row.liked,reported:!!row.reported};
  if(!allowsCommunityText(item.text)){
    item.text="Comment hidden";
    item.filtered=true;
  }
  if(item.publicName&&!allowsCommunityText(item.publicName))item.publicName="Hatri cook";
  return item;
}
async function discussionResponse(request,env,url,headers,lookup,accountCheck){
  const origin=request.headers.get("Origin");
  headers["Vary"]="Origin";
  if(isHatriCommunityOrigin(origin,env))headers["Access-Control-Allow-Origin"]=origin;
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!isHatriCommunityOrigin(origin,env))return reply({error:"forbidden"},403);
  if(env?.PRODUCTION_DISCUSSIONS!=="1")return reply({error:"discussion_disabled"},503);
  if(request.method==="OPTIONS"){
    const method=request.headers.get("Access-Control-Request-Method");
    const requested=(request.headers.get("Access-Control-Request-Headers")||"").toLowerCase().split(",").map(s=>s.trim()).filter(Boolean);
    if(!isHatriCommunityOrigin(origin,env)||!["GET","POST"].includes(method)||requested.some(h=>!["authorization","content-type","x-hatri-community-terms"].includes(h)))return reply({error:"forbidden"},403);
    return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":"GET, POST","Access-Control-Allow-Headers":"Authorization, Content-Type, X-Hatri-Community-Terms","Access-Control-Max-Age":"300"}});
  }
  if(!["GET","POST"].includes(request.method))return reply({error:"method_not_allowed"},405);
  const raw=request.headers.get("Authorization");
  const token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(raw||"")?.[1];
  let identity=null,authTime;
  if(raw!==null||request.method==="POST"){
    try{identity=await verifyFirebaseToken(token,lookup);authTime=json(token.split(".")[1]).auth_time;}catch{return reply({error:"unauthorized"},401);}
  }
  const uid=identity?.uid||"";
  const {review}=communityPublication(env,url);
  const db=env.DB;
  const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
  const erased=()=>stmt("SELECT 1 AS erased FROM hatri_kitchen_erasure WHERE uid=?",uid).first();
  try{
    if(request.method==="GET"){
      const q=url.searchParams,allowed=["recipe","parent","sort","limit","offset","id","refresh"];
      if(q.has("refresh")&&q.get("refresh")!=="1")return reply({error:"invalid_query"},400);
      if([...q.keys()].some(k=>!allowed.includes(k)||q.getAll(k).length!==1))return reply({error:"invalid_query"},400);
      const recipe=q.get("recipe"),parent=q.get("parent"),sort=q.get("sort")||"newest",id=q.get("id");
      if(id!==null&&(!discussionId(id)||[...q.keys()].some(k=>!["recipe","id"].includes(k))))return reply({error:"invalid_query"},400);
      const size=q.get("limit")??"30",offset=q.get("offset")??"0";
      if(!discussionRecipe(recipe)||(parent!==null&&!discussionId(parent))||!["newest","oldest"].includes(sort)||!/^\d{1,3}$/.test(size)||Number(size)<1||Number(size)>100||!/^\d{1,4}$/.test(offset)||Number(offset)>1000)return reply({error:"invalid_query"},400);
      if(env.readLimited&&q.get("refresh")==="1")return reply({error:"discussion_daily_budget"},429);
      if(identity&&await erased())return reply({error:"kitchen_erased"},410);
      const direction=sort==="oldest"?"ASC":"DESC";
      const blocking=!!uid&&communityBlockingEnabled(env);
      const readMessages=withProfile=>stmt("SELECT "+(review?"m.reviewed AS reviewed,":"")+(withProfile?"m.public_name AS publicName,m.public_photo AS publicPhoto,":"")+"m.id,m.parent_id AS parentId,m.body AS text,m.created_at AS createdAt,m.edited_at AS editedAt,(m.uid=?) AS mine, (SELECT count(*) FROM hatri_discussion_likes l WHERE l.message_id=m.id) AS likes, EXISTS(SELECT 1 FROM hatri_discussion_likes l WHERE l.message_id=m.id AND l.uid=?) AS liked, EXISTS(SELECT 1 FROM hatri_discussion_reports r WHERE r.message_id=m.id AND r.uid=?) AS reported, (SELECT count(*) FROM hatri_discussion_messages r WHERE r.recipe=m.recipe AND r.parent_id=m.id"+(review?" AND r.reviewed=1":"")+") AS replies FROM hatri_discussion_messages m WHERE m.recipe=? AND "+(id!==null?"m.id=?":"m.parent_id IS ?")+(review?" AND (m.reviewed=1 OR m.uid=?) AND (m.parent_id IS NULL OR EXISTS(SELECT 1 FROM hatri_discussion_messages parent WHERE parent.id=m.parent_id AND (parent.reviewed=1 OR parent.uid=m.uid)))":"")+(blocking?blockFilter("m"):"")+" ORDER BY m.created_at "+direction+",m.id "+direction+" LIMIT ? OFFSET ?",uid,uid,uid,recipe,id!==null?id:parent,...(review?[uid]:[]),...(blocking?[uid,uid]:[]),id!==null?1:Number(size)+1,Number(offset)).all();
      let result,profileSharing=true;
      try{result=await readMessages(true);}catch(error){
        if(!/no such column: m\.public_(?:name|photo)/i.test(String(error?.message||error)))throw error;
        profileSharing=false;result=await readMessages(false);
      }
      const rows=result.results||[];
      const next=id===null&&rows.length>Number(size)&&Number(offset)+Number(size)<=1000?Number(offset)+Number(size):null;
      return reply({items:rows.slice(0,Number(size)).map(publicDiscussionRow),next,...(blocking?{blocking:true}:{}),...(profileSharing?{profileSharing:true}:{})});
    }
    if(url.search)return reply({error:"invalid_query"},400);
    let body;
    try{body=await boundedJson(request);}catch(e){return reply({error:"invalid_body"},e.message==="too_large"?413:400);}
    const actions={create:"action,id,parent,recipe,text",edit:"action,id,recipe,text",delete:"action,id,recipe",like:"action,id,liked,recipe",report:"action,id,reason,recipe",block:"action,id,recipe"};
    if(!preferenceMap(body)||typeof body.action!=="string"||!Object.hasOwn(actions,body.action)||(Object.keys(body).sort().join(",")!==actions[body.action]&&!(body.action==="create"&&body.shareProfile===true&&Object.keys(body).sort().join(",")==="action,id,parent,recipe,shareProfile,text"))||!discussionRecipe(body.recipe)||!discussionId(body.id))return reply({error:"invalid_body"},400);
    const {action,id,recipe}=body;
    if(isNativeOrigin(origin)&&["create","edit"].includes(action)&&!communityTermsAccepted(request))return reply({error:"community_terms_required"},403);
    if(identity.provider==="anonymous")return reply({error:"registered_account_required"},403);
    if(action==="create"||action==="edit"){
      if(!discussionText(body.text))return reply({error:"invalid_body"},400);
      const reason=communityTextIssue(body.text);
      if(reason)return reply({error:"community_text_rejected",reason},400);
    }
    if(action==="create"&&body.parent!==null&&!discussionId(body.parent))return reply({error:"invalid_body"},400);
    if(action==="like"&&typeof body.liked!=="boolean")return reply({error:"invalid_body"},400);
    if(action==="report"&&!["spam","harassment","inappropriate","other"].includes(body.reason))return reply({error:"invalid_body"},400);
    if(await erased())return reply({error:"kitchen_erased"},410);
    if(env.writeLimited&&["create","like","edit"].includes(action))return reply({error:"discussion_daily_budget"},429);
    // Limit provider work and free-tier write consumption. Read traffic is
    // separately bounded per page; this is not an unlimited-use guarantee.
    const day=Math.floor(Date.now()/86400000);
    const budget=async(scope,cap)=>stmt("INSERT INTO hatri_discussion_budget(scope,day,used) VALUES(?,?,1) ON CONFLICT(scope) DO UPDATE SET day=excluded.day,used=CASE WHEN hatri_discussion_budget.day<excluded.day THEN 1 ELSE hatri_discussion_budget.used+1 END WHERE hatri_discussion_budget.day<excluded.day OR (hatri_discussion_budget.day=excluded.day AND hatri_discussion_budget.used<?)",scope,day,cap).run();
    if((await budget("global",2000)).meta?.changes!==1)return reply({error:"discussion_daily_budget"},429);
    try{if(await accountCheck(token,uid,authTime,env.FIREBASE_WEB_API_KEY)!==true)return reply({error:"account_check_failed"},403);}catch{return reply({error:"account_check_failed"},403);}
    if((await budget("user:"+uid,60)).meta?.changes!==1)return reply({error:"discussion_user_budget"},429);
    if(await erased())return reply({error:"kitchen_erased"},410);
    const get=()=>stmt("SELECT id,recipe,parent_id,uid,body FROM hatri_discussion_messages WHERE id=? AND recipe=?",id,recipe).first();
    if(action==="create"){
      if(body.parent&&communityBlockingEnabled(env)){const parent=await stmt("SELECT uid"+(review?",reviewed":"")+" FROM hatri_discussion_messages WHERE id=? AND recipe=?",body.parent,recipe).first();if(!parent||(review&&parent.reviewed!==1&&parent.uid!==uid)||await isCommunityBlocked(env,uid,parent.uid))return reply({error:"not_found"},404);}
      const profile=body.shareProfile===true?discussionPublicIdentity(json(token.split(".")[1])):null;
      const result=profile
        ?await stmt("INSERT INTO hatri_discussion_messages(id,recipe,parent_id,uid,body,created_at,public_name,public_photo) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",id,recipe,body.parent,uid,body.text,Date.now(),profile.name,profile.photo).run()
        :await stmt("INSERT INTO hatri_discussion_messages(id,recipe,parent_id,uid,body,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",id,recipe,body.parent,uid,body.text,Date.now()).run();
      if(result.meta?.changes===1)return reply({id,...(review?{pendingReview:true}:{})});
      const existing=await get();
      if(existing?.uid!==uid||existing.parent_id!==body.parent||existing.body!==body.text)return reply({error:"discussion_conflict"},409);
      if(profile&&!(await stmt("SELECT public_name FROM hatri_discussion_messages WHERE id=? AND uid=?",id,uid).first())?.public_name)return reply({error:"discussion_conflict"},409);
      return reply({id,...(review?{pendingReview:true}:{})});
    }
    const row=await get();
    if(row&&review&&row.uid!==uid&&!await stmt("SELECT 1 AS reviewed FROM hatri_discussion_messages WHERE id=? AND reviewed=1",id).first())return reply({error:"not_found"},404);
    if(!row)return action==="delete"?reply({deleted:true}):reply({error:"not_found"},404);
    if(action==="block"){
      if(!communityBlockingEnabled(env)||row.uid===uid)return reply({error:"forbidden"},403);
      await blockCommunityAuthor(env,uid,row.uid);return reply({blocked:true});
    }
    if(await isCommunityBlocked(env,uid,row.uid))return reply({error:"not_found"},404);
    if(action==="edit"||action==="delete"){
      if(row.uid!==uid)return reply({error:"forbidden"},403);
      if(action==="edit"){
        const result=await stmt("UPDATE hatri_discussion_messages SET body=?,edited_at=MAX(created_at,?) WHERE id=? AND recipe=? AND uid=?",body.text,Date.now(),id,recipe,uid).run();
        return result.meta?.changes===1?reply({id,...(review?{pendingReview:true}:{})}):reply({error:"not_found"},404);
      }
      await stmt("DELETE FROM hatri_discussion_messages WHERE id=? AND recipe=? AND uid=?",id,recipe,uid).run();
      return reply({deleted:true});
    }
    if(action==="like"){
      if(body.liked)await stmt("INSERT INTO hatri_discussion_likes(message_id,uid) SELECT id,? FROM hatri_discussion_messages WHERE id=? AND recipe=? ON CONFLICT(message_id,uid) DO NOTHING",uid,id,recipe).run();
      else await stmt("DELETE FROM hatri_discussion_likes WHERE message_id=? AND uid=?",id,uid).run();
      if(!await get())return reply({error:"not_found"},404);
      return reply({liked:body.liked});
    }
    if(row.uid===uid)return reply({error:"forbidden"},403);
    await stmt("INSERT INTO hatri_discussion_reports(message_id,uid,reason,created_at) SELECT id,?,?,? FROM hatri_discussion_messages WHERE id=? AND recipe=? ON CONFLICT(message_id,uid) DO NOTHING",uid,body.reason,Date.now(),id,recipe).run();
    if(!await get())return reply({error:"not_found"},404);
    return reply({reported:true});
  }catch(error){
    const message=String(error?.message||"");
    if(message.includes("kitchen_erased")||message.includes("discussion_update_invalid")&&await erased().catch(()=>false))return reply({error:"kitchen_erased"},410);
    if(message.includes("discussion_parent_invalid")||message.includes("FOREIGN KEY constraint failed"))return reply({error:"not_found"},404);
    return reply({error:"discussion_unavailable"},503);
  }
}


const ACTIVITY_PATH="/private/activity";
const ACTIVITY_DAY=86400000;
const activityEvents=new Set(["page_view","recipe_search","profile_open","filters_open","filters_apply","category_select","pantry_browse","pantry_edit","cart_add","cart_edit","decide","mode_change","recipe_open"]);
const activitySurfaces=new Set(["recipes","pantry","plan","order","kitchen","winter","christmas"]);
async function expireActivity(env,now=Date.now()){
  // Bounded indexed cleanup; schedule daily on the Worker. No user data returned.
  if(env?.PRODUCTION_ACTIVITY!=="1")return;
  await env.DB.prepare("DELETE FROM hatri_activity_events WHERE rowid IN (SELECT rowid FROM hatri_activity_events WHERE created_at<? ORDER BY created_at LIMIT 5000)").bind(now-90*ACTIVITY_DAY).run();
}
async function activityResponse(request,env,url,headers,lookup,accountCheck){
  const origin=request.headers.get("Origin");
  headers["Vary"]="Origin";
  if(isHatriOrigin(origin,env))headers["Access-Control-Allow-Origin"]=origin;
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!isHatriOrigin(origin,env))return reply({error:"forbidden"},403);
  if(env?.PRODUCTION_ACTIVITY!=="1")return reply({error:"activity_disabled"},503);
  if(url.search)return reply({error:"invalid_query"},400);
  if(request.method==="OPTIONS"){
    const requested=(request.headers.get("Access-Control-Request-Headers")||"").toLowerCase().split(",").map(s=>s.trim()).filter(Boolean);
    if(!isHatriOrigin(origin,env)||request.headers.get("Access-Control-Request-Method")!=="POST"||!requested.includes("authorization")||requested.some(h=>!["authorization","content-type"].includes(h)))return reply({error:"forbidden"},403);
    return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":"POST","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"300"}});
  }
  if(request.method!=="POST")return reply({error:"method_not_allowed"},405);
  const token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(request.headers.get("Authorization")||"")?.[1];
  let identity,authTime;
  try{identity=await verifyFirebaseToken(token,lookup);authTime=json(token.split(".")[1]).auth_time;}catch{return reply({error:"unauthorized"},401);}
  if(identity.provider==="anonymous")return reply({error:"registered_account_required"},403);
  let body;
  try{body=await boundedJson(request);}catch(e){return reply({error:"invalid_body"},e.message==="too_large"?413:400);}
  if(!preferenceMap(body)||!discussionId(body.clientId))return reply({error:"invalid_body"},400);
  const keys=Object.keys(body).sort().join(",");
  const isConsent=body.action==="consent"&&keys==="action,clientId,enabled"&&typeof body.enabled==="boolean";
  const isEvent=body.action==="event"&&keys==="action,clientId,detail,event,sequence,sessionId,surface"&&discussionId(body.sessionId)&&Number.isInteger(body.sequence)&&body.sequence>=1&&body.sequence<=150&&activityEvents.has(body.event)&&activitySurfaces.has(body.surface)&&(body.event==="recipe_open"?typeof body.detail==="string"&&/^[a-z0-9-]{1,110}$/.test(body.detail):body.detail==="");
  if(!isConsent&&!isEvent)return reply({error:"invalid_body"},400);
  const uid=identity.uid,now=Date.now(),day=Math.floor(now/ACTIVITY_DAY);
  const stmt=(sql,...args)=>env.DB.prepare(sql).bind(...args);
  try{
    if(await stmt("SELECT 1 AS erased FROM hatri_kitchen_erasure WHERE uid=?",uid).first())return reply({error:"kitchen_erased"},410);
    // Never prevent a user from revoking consent due to the event budget.
    if(isEvent&&env.usageLimited)return reply({error:"activity_daily_budget"},429);
    if(!isConsent||body.enabled){
      const admitted=await stmt("INSERT INTO hatri_activity_budget(id,day,used) VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET day=excluded.day,used=CASE WHEN hatri_activity_budget.day<excluded.day THEN 1 ELSE hatri_activity_budget.used+1 END WHERE hatri_activity_budget.day<excluded.day OR (hatri_activity_budget.day=excluded.day AND hatri_activity_budget.used<1000)",day).run();
      if(admitted.meta?.changes!==1)return reply({error:"activity_daily_budget"},429);
    }
    try{if(await accountCheck(token,uid,authTime,env.FIREBASE_WEB_API_KEY)!==true)return reply({error:"account_check_failed"},403);}catch{return reply({error:"account_check_failed"},403);}
    if(isConsent){
      await stmt("INSERT INTO hatri_activity_consent(uid,client_id,enabled,updated_at) VALUES(?,?,?,?) ON CONFLICT(uid,client_id) DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at WHERE enabled<>excluded.enabled",uid,body.clientId,Number(body.enabled),now).run();
      return reply({enabled:body.enabled});
    }
    // The INSERT itself checks consent and daily/pacing limits atomically.
    // No search text, pantry contents, or arbitrary event fields are stored.
    const result=await stmt("INSERT INTO hatri_activity_events(uid,session_id,sequence,client_id,event,surface,detail,created_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM hatri_activity_consent WHERE uid=? AND client_id=? AND enabled=1) AND NOT EXISTS(SELECT 1 FROM hatri_activity_events WHERE uid=? AND created_at>?) AND NOT EXISTS(SELECT 1 FROM hatri_activity_events WHERE uid=? AND created_at>=? LIMIT 1 OFFSET 149) ON CONFLICT(uid,session_id,sequence) DO NOTHING",uid,body.sessionId,body.sequence,body.clientId,body.event,body.surface,body.detail,now,uid,body.clientId,uid,now-150,uid,day*ACTIVITY_DAY).run();
    return reply({accepted:result.meta?.changes===1});
  }catch(error){
    const message=String(error?.message||"");
    if(message.includes("kitchen_erased")||message.includes("activity_forbidden"))return reply({error:"activity_forbidden"},403);
    return reply({error:"activity_unavailable"},503);
  }
}

// Soft UTC budgets for the shared API. Keep the remaining 200k reads and 12k
// writes for imports, administration and cleanup outside the request handler.
// Accumulate metadata locally to avoid a counter write on every read. Isolate
// turnover can discard a partial batch. Cloudflare remains the hard limit.
const usageBatches=new Map();
export function measureUsage(env,ctx,now=Date.now()){
  const db=env.DB,day=Math.floor(now/86400000);
  // One DB per deployed Worker. A binding object may change across requests.
  const tier=env.HATRI_REHEARSAL_DEPLOYMENT?'rehearsal':env.HATRI_STAGING_BUDGET==='1'?'staging':'production';
  const [readLimit,writeLimit]=tier==='production'?[3300000,60000]:[250000,4000];
  let batch=usageBatches.get(tier);
  if(batch?.day!==day){
    batch={day,reads:0,writes:0,readLimited:false,writeLimited:false};
    usageBatches.set(tier,batch);
  }
  function check(total){
    if(total?.reads>=readLimit)batch.readLimited=true;
    if(total?.writes>=writeLimit)batch.writeLimited=true;
  }
  const record=meta=>{
    if(!meta||!Number.isSafeInteger(meta.rows_read)||!Number.isSafeInteger(meta.rows_written))return;
    // A newly started isolate learns about a prior threshold crossing only
    // after a legitimate database operation, never from a rejected auth probe.
    if(!batch.checked){
      batch.checked=true;
      ctx.waitUntil((async()=>{
        try{check(await db.prepare("SELECT reads,writes FROM hatri_daily_usage WHERE id=1 AND day=?").bind(day).first());}
        catch{console.warn('hatri_usage_check_failed');}
      })());
    }
    batch.reads+=meta.rows_read;
    batch.writes+=meta.rows_written;
    if(batch.reads<512&&batch.writes<16)return;
    const reads=batch.reads+1,writes=batch.writes+1;
    batch.reads=batch.writes=0;
    // Atomically combine reports from different regions, ignoring stale days.
    ctx.waitUntil((async()=>{
      try{
        const total=await db.prepare(`INSERT INTO hatri_daily_usage(id,day,reads,writes) VALUES(1,?,?,?)
          ON CONFLICT(id) DO UPDATE SET day=excluded.day,
          reads=excluded.reads+CASE WHEN day=excluded.day THEN reads ELSE 0 END,
          writes=excluded.writes+CASE WHEN day=excluded.day THEN writes ELSE 0 END
          WHERE day<=excluded.day RETURNING reads,writes`).bind(day,reads,writes).first();
        check(total);
      }catch{
        // Do not replay a successful user mutation if accounting fails.
        console.warn('hatri_usage_report_failed');
      }
    })());
  };
  function statement(s){
    const query=async method=>{
      const result=await s[method]();
      record(result.meta);
      return result;
    };
    return {
      bind:(...values)=>statement(s.bind(...values)),
      all:()=>query('all'),run:()=>query('run'),
      // Worker first() calls are key lookups or LIMIT 1. all() preserves
      // the D1 scan metadata even for an empty result.
      first:async()=>(await query('all')).results[0]??null
    };
  }
  return {
    DB:{prepare:sql=>statement(db.prepare(sql))},
    get limited(){return batch.readLimited||batch.writeLimited;},
    get readLimited(){return batch.readLimited;},
    get writeLimited(){return batch.writeLimited;}
  };
}

export function createWorker(lookup=googleKey, report=reason=>console.warn("hatri_auth_rejected",reason), accountCheck=checkRehearsalAccount, readDocument=primaryDocument) {
  return {
    async scheduled(_event,env,ctx){ctx.waitUntil(expireActivity(env));ctx.waitUntil(cleanupMedia(env));ctx.waitUntil(cleanupExplore(env));},
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      if(url.pathname.startsWith(ATLAS_PATH))return ingredientPhotoResponse(request,ctx);
      const image=await catalogueImageResponse(request,env,undefined,undefined,ctx);
      if(image)return image;
      if(env&&ctx?.waitUntil&&request.method!=="OPTIONS"){
        const original=env;
        let meter;
        const usage=()=>meter??=measureUsage(original,ctx);
        env=Object.create(original,{
          DB:{get:()=>original.DB?usage().DB:undefined},
          usageLimited:{get:()=>usage().limited},
          readLimited:{get:()=>usage().readLimited},
          writeLimited:{get:()=>usage().writeLimited}
        });
      }
      const headers = {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"};
      // Only the exact published Hatri origins may read the browser auth probe.
      // CORS is not authentication; non-browser clients still require a token.
      const origin=request.headers.get("Origin");
      if(["/catalogue/manifest","/catalogue/recipes","/catalogue/ingredients"].includes(url.pathname))return catalogueResponse(request,env,url,headers);
      // Public capability check exposes only booleans, never account records.
      // Run against the actual deployed binding before enabling the client flags.
      if(url.pathname==="/launch/status"){
        headers["Vary"]="Origin";
        if(isHatriOrigin(origin,env))headers["Access-Control-Allow-Origin"]=origin;
        const respond=(body,status)=>new Response(JSON.stringify(body),{status,headers});
        if(origin&&!isHatriOrigin(origin,env))return respond({error:"forbidden"},403);
        if(request.method!=="GET"||url.search)return respond({error:"invalid_request"},400);
        try{
          const status=await launchCapabilities(env);
          if(origin===IOS_ORIGIN){
            status.enabled.iosAuth=iosOriginEnabled(env)&&appleRevocationConfigured(env)&&erasureConfigured(env)&&allLaunchSchema(status,true);
            status.enabled.iosCommunity=status.enabled.iosAuth&&iosCommunityEnabled(env);
          }
          if(origin===ANDROID_ORIGIN)status.enabled.androidCommunity=androidCommunityEnabled(env)&&erasureConfigured(env)&&allLaunchSchema(status,true);
          return respond(status,allLaunchSchema(status,erasureConfigured(env))?200:503);
        }catch{return respond({error:"launch_schema_unavailable"},503);}
      }
      if(url.pathname==="/private/apple/revoke"){
        headers.Vary="Origin";
        const respond=(body,status)=>new Response(JSON.stringify(body),{status,headers});
        if(origin!==IOS_ORIGIN||!iosOriginEnabled(env)||!appleRevocationConfigured(env)||!erasureConfigured(env))return respond({error:"forbidden"},403);
        headers["Access-Control-Allow-Origin"]=origin;
        if(request.method==="OPTIONS"){
          if(request.headers.get("Access-Control-Request-Method")!=="POST")return respond({error:"forbidden"},403);
          return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":"POST","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"300"}});
        }
        if(request.method!=="POST"||url.search)return respond({error:"invalid_request"},400);
        try{
          const token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(request.headers.get("Authorization")||"")?.[1];
          const identity=await verifyFirebaseToken(token,lookup);
          const claims=json(token.split(".")[1]),subject=claims.firebase?.identities?.["apple.com"]?.[0];
          if(identity.provider!=="apple.com"||typeof subject!=="string"||Math.floor(Date.now()/1000)-claims.auth_time>300)return respond({error:"recent_sign_in_required"},403);
          if(await accountCheck(token,identity.uid,claims.auth_time,env.FIREBASE_WEB_API_KEY)!==true)return respond({error:"account_check_failed"},403);
          const body=await boundedJson(request);
          if(Object.keys(body||{}).join(",")!=="authorizationCode"||typeof body.authorizationCode!=="string"||body.authorizationCode.length>2048||!body.authorizationCode)return respond({error:"invalid_request"},400);
          if(!allLaunchSchema(await launchCapabilities(env),true))return respond({error:"revocation_unavailable"},503);
          const alreadyErased=await env.DB.prepare("SELECT 1 AS erased FROM hatri_kitchen_erasure WHERE uid=?").bind(identity.uid).first();
          // A new Apple authorization after partial deletion must also be
          // revoked. An erasure tombstone is not a receipt for a fresh code.
          if(!alreadyErased){
            const receipt=await env.DB.prepare("SELECT revoked_at FROM hatri_apple_revocations WHERE uid=? AND subject=?").bind(identity.uid,subject).first();
            if(receipt&&Date.now()-receipt.revoked_at<=300000&&receipt.revoked_at>=claims.auth_time*1000)return respond({revoked:true},200);
          }
          await revokeNativeAppleCode(env,body.authorizationCode,subject);
          if(!alreadyErased)await env.DB.prepare("INSERT INTO hatri_apple_revocations(uid,subject,revoked_at) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET subject=excluded.subject,revoked_at=excluded.revoked_at").bind(identity.uid,subject,Date.now()).run();
          return respond({revoked:true},200);
        }catch(error){
          const reason=APPLE_REVOCATION_ERRORS.includes(error?.message)?error.message:"revocation_unavailable";
          return respond({error:reason},reason==="apple_code_invalid"?409:503);
        }
      }
      if(url.pathname==="/kitchen/status"){
        headers["Vary"]="Origin";
        if(isHatriOrigin(origin,env))headers["Access-Control-Allow-Origin"]=origin;
        const respond=(body,status)=>new Response(JSON.stringify(body),{status,headers});
        if(origin&&!isHatriOrigin(origin,env))return respond({error:"forbidden"},403);
        if(request.method!=="GET"||url.search)return respond({error:"invalid_request"},400);
        return respond({storage:"d1-kitchen-v1",enabled:["read","write"].includes(env?.PRODUCTION_KITCHEN_MODE)},200);
      }
      if(url.pathname===EXPLORE_PATH||url.pathname.startsWith(EXPLORE_PATH+'/'))return exploreResponse(request,env,url,headers,{verifyToken:token=>verifyFirebaseToken(token,lookup),accountCheck,boundedJson,claimsFor:token=>json(token.split('.')[1]),ctx});
      if((url.pathname===MEDIA_PATH||url.pathname.startsWith(MEDIA_PATH+'/'))&&isNativeOrigin(origin))return new Response(JSON.stringify({error:"forbidden"}),{status:403,headers});
      if(url.pathname===MEDIA_PATH||url.pathname.startsWith(MEDIA_PATH+'/'))return mediaResponse(request,env,url,headers,{verifyToken:token=>verifyFirebaseToken(token,lookup),accountCheck,boundedJson,claimsFor:token=>json(token.split('.')[1])});
      if(url.pathname===ACTIVITY_PATH)return activityResponse(request,env,url,headers,lookup,accountCheck);
      if(url.pathname===DISCUSSION_PATH)return discussionResponse(request,env,url,headers,lookup,accountCheck);
      if(url.pathname===KITCHEN_PATH)return productionKitchen(request,env,url,headers,lookup,accountCheck);
      if(url.pathname===PRIVATE_PATH)return privatePreferences(request,env,url,headers,lookup);
      if(url.pathname===REHEARSAL_PATH)return rehearsal(request,env,url,headers,lookup,accountCheck);
      if([PRIMARY_PATH,PRIMARY_RECOVERY_PATH].includes(url.pathname))return primaryPreferences(request,env,url,headers,lookup,accountCheck,readDocument);
      const probe=url.pathname==="/auth/check";
      if (probe) {
        headers["Vary"]="Origin";
        if (isHatriOrigin(origin,env)) headers["Access-Control-Allow-Origin"]=origin;
      }
      const reply = (data,status)=>new Response(JSON.stringify(data),{status,headers});
      if (probe && request.method==="OPTIONS") {
        if (!isHatriOrigin(origin,env) ||
            request.headers.get("Access-Control-Request-Method")!=="GET" ||
            (request.headers.get("Access-Control-Request-Headers")||"").trim().toLowerCase()!=="authorization")
          return reply({error:"forbidden"},403);
        return new Response(null,{status:204,headers:{...headers,
          "Access-Control-Allow-Methods":"GET","Access-Control-Allow-Headers":"Authorization",
          "Access-Control-Max-Age":"300"}});
      }
      if (url.pathname!=="/health" && url.pathname!=="/auth/check") return reply({error:"not_found"},404);
      if (request.method!=="GET") return reply({error:"method_not_allowed"},405);
      if (url.pathname==="/auth/check") {
        const token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(request.headers.get("Authorization")||"")?.[1];
        if (!token) { report("missing_or_malformed_bearer"); return reply({error:"unauthorized"},401); }
        try {
          const identity=await verifyFirebaseToken(token,lookup);
          if (identity.provider==="anonymous") return reply({error:"registered_account_required"},403);
          return reply({ok:true},200);
        } catch (error) {
          // Only fixed, allowlisted reason codes; never log credentials or claims.
          const reasons = {"invalid encoding":"encoding","invalid token":"token_format","invalid header":"header","invalid claims":"claims","unknown signing key":"unknown_key","invalid signature":"signature","key service unavailable":"key_service","invalid key set":"key_set","key fetch failed":"key_fetch","key response parse failed":"key_response_parse","token decode failed":"token_decode","key import failed":"key_import","signature operation failed":"signature_operation"};
          const message = error instanceof Error ? error.message : "";
          report(Object.hasOwn(reasons,message) ? reasons[message] : "verification_runtime");
          return reply({error:"unauthorized"},401);
        }
      }
      try {
        const row=await env.DB.prepare("SELECT 1 AS ok FROM catalogue_versions LIMIT 1").first();
        return reply({ok:true,catalogueInitialized:row!==null},200);
      } catch { return reply({ok:false},503); }
    }
  };
}
export default createWorker();
