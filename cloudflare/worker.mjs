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
  if(origin==="https://kinn-j.github.io")headers["Access-Control-Allow-Origin"]=origin;
  if(origin && origin!=="https://kinn-j.github.io")return reply({error:"forbidden"},403);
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

export function createWorker(lookup=googleKey, report=reason=>console.warn("hatri_auth_rejected",reason)) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const headers = {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"};
      // Only the published GitHub Pages origin may read the browser auth probe.
      // CORS is not authentication; non-browser clients still require a token.
      const origin=request.headers.get("Origin");
      if(["/catalogue/manifest","/catalogue/recipes","/catalogue/ingredients"].includes(url.pathname))return catalogueResponse(request,env,url,headers);
      const probe=url.pathname==="/auth/check";
      if (probe) {
        headers["Vary"]="Origin";
        if (origin==="https://kinn-j.github.io") headers["Access-Control-Allow-Origin"]=origin;
      }
      const reply = (data,status)=>new Response(JSON.stringify(data),{status,headers});
      if (probe && request.method==="OPTIONS") {
        if (origin!=="https://kinn-j.github.io" ||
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
