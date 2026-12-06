/* Verified catalogue delivery; bundled data remains the compatibility baseline and fallback. */
(function(root){
  "use strict";
  const BASE="https://hatri-api.kinjangid09.workers.dev/catalogue/";
  const CACHE="hatri-catalogue-preview-v1";
  const KEY=BASE+"verified-local-snapshot";
  const hex=/^[a-f0-9]{64}$/;
  const canonical=v=>v===null||typeof v!=="object"?JSON.stringify(v):Array.isArray(v)?"["+v.map(canonical).join(",")+"]":"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
  async function digest(text){return Array.from(new Uint8Array(await root.crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,"0")).join("");}
  // Python sorts Unicode code points, not UTF-16 code units.
  function compare(a,b){const x=Array.from(a,c=>c.codePointAt(0)),y=Array.from(b,c=>c.codePointAt(0));for(let i=0;i<Math.min(x.length,y.length);i++)if(x[i]!==y[i])return x[i]-y[i];return x.length-y.length;}
  function manifest(m){
    if(m?.format!==1||m.preview!==true||typeof m.snapshot!=="string"||!hex.test(m.snapshot)||!Number.isSafeInteger(m.recipes)||m.recipes<1||m.recipes>20000||!Number.isSafeInteger(m.ingredients)||m.ingredients<1||m.ingredients>10000||!Array.isArray(m.pantryGroups))throw Error("invalid manifest");
    return m;
  }
  function exact(value,raw){if(raw===undefined)return canonical(value);if(typeof raw!=="string"||canonical(JSON.parse(raw))!==canonical(value))throw Error("inconsistent payload");return raw;}
  async function validate(m,recipes,ingredients){
    manifest(m);
    if(!Array.isArray(recipes)||!Array.isArray(ingredients)||recipes.length!==m.recipes||ingredients.length!==m.ingredients)throw Error("invalid count");
    const records=[];
    for(const [kind,items] of [["recipe",recipes],["ingredient",ingredients]]){
      const ids=new Set();
      for(const item of items){
        const value=item.value,identity=kind==="recipe"?value?.name:value?.id;
        if(typeof identity!=="string"||!identity||ids.has(identity)||item.id!==(kind==="recipe"?await digest(identity):identity))throw Error("invalid identity");
        ids.add(identity);records.push([kind,identity,exact(value,item.canonical)]);
      }
    }
    records.push(["metadata","pantryGroups",exact(m.pantryGroups,m.pantryCanonical)]);
    records.sort((a,b)=>compare(a[0],b[0])||compare(a[1],b[1]));
    if(await digest(JSON.stringify(records))!==m.snapshot)throw Error("snapshot integrity mismatch");
    return {manifest:m,recipes,ingredients};
  }
  function browserStore(){
    return {async read(){const cache=await root.caches.open(CACHE);const response=await cache.match(KEY);return response?response.json():null;},
      async write(value){const cache=await root.caches.open(CACHE);await cache.put(KEY,new Response(JSON.stringify(value),{headers:{"Content-Type":"application/json"}}));}};
  }
  function create(fetcher=root.fetch.bind(root),store=null){
    let verified=null,pending=null,loadPromise=null;
    async function get(path){
      const response=await fetcher(BASE+path,{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw Error("catalogue unavailable");
      const text=await response.text();
      if(text.length>4000000)throw Error("oversized response");
      return JSON.parse(text);
    }
    async function readPages(kind,m){
      const items=[];let after="";
      const count=m[kind],limit=Math.ceil(count/50)+1;
      for(let page=0;page<limit;page++){
        const data=await get(kind+"?snapshot="+m.snapshot+"&after="+encodeURIComponent(after));
        if(data.snapshot!==m.snapshot||!Array.isArray(data.items)||data.items.length>50)throw Error("invalid page");
        for(const item of data.items){
          if(typeof item.id!=="string"||compare(item.id,after)<=0)throw Error("invalid cursor");
          items.push(item);after=item.id;
          if(items.length>count)throw Error("too many rows");
        }
        if(data.next===null){if(items.length!==count)throw Error("incomplete catalogue");return items;}
        if(!data.items.length||data.next!==after)throw Error("invalid cursor");
      }
      throw Error("page budget exceeded");
    }
    const status=(name,v)=>({status:name,snapshot:v.manifest.snapshot,recipes:v.recipes.length,ingredients:v.ingredients.length});
    function loadCache(){
      if(!loadPromise)loadPromise=(async()=>{
        if(store){try{const old=await store.read();if(old)verified=await validate(old.manifest,old.recipes,old.ingredients);}catch{verified=null;}}
        return verified?status("cached_preview",verified):{status:"bundled_fallback"};
      })();
      return loadPromise;
    }
    async function sync(){
      await loadCache();
      try{
        const m=manifest(await get("manifest"));
        if(verified?.manifest.snapshot===m.snapshot){
          if(verified.recipes.length!==m.recipes||verified.ingredients.length!==m.ingredients)throw Error("changed counts");
          return status("verified",verified);
        }
        const [recipes,ingredients]=await Promise.all([readPages("recipes",m),readPages("ingredients",m)]);
        const next=await validate(m,recipes,ingredients);
        // One cache entry replaces only a completely verified snapshot.
        verified=next;
        if(store)try{await store.write(next);}catch{/* storage denial does not block the app */}
        return status("verified",verified);
      }catch{return verified?status("cached_preview",verified):{status:"bundled_fallback"};}
    }
    return {loadCache,sync(){if(!pending)pending=sync().finally(()=>{pending=null});return pending;},
      // Consumers receive a detached copy; diagnostic data cannot mutate the cache.
      getVerifiedRecipes(){return verified?JSON.parse(JSON.stringify(verified.recipes.map(item=>item.value))):null;},
      getVerifiedCatalogue(){return verified?JSON.parse(JSON.stringify({recipes:verified.recipes.map(i=>i.value),ingredients:verified.ingredients.map(i=>i.value),pantryGroups:verified.manifest.pantryGroups})):null;}
    };
  }
  // A deliberately narrow first live consumer: methods and measured ingredients.
  // Reject catalogue/version drift rather than mixing incompatible releases.
  function matchesDetails(record,measured,steps){
    return !!record && Array.isArray(record.steps) &&
      canonical(record.measured??null)===canonical(measured??null) &&
      canonical(record.steps)===canonical(steps);
  }
  function prepareCatalogue(remote,local){
    if(!remote||!local||!Array.isArray(remote.recipes)||!Array.isArray(remote.ingredients)||
       remote.recipes.length!==local.recipes.length||remote.ingredients.length!==local.ingredients.length||
       canonical(remote.pantryGroups)!==canonical(local.pantryGroups))throw Error("catalogue shape mismatch");
    function match(rows,baseline,key){
      const map=new Map(rows.map(row=>[row[key],row]));
      if(map.size!==rows.length)throw Error("duplicate catalogue identity");
      for(const row of baseline)if(!map.has(row[key])||canonical(map.get(row[key]))!==canonical(row))throw Error("catalogue parity mismatch: "+row[key]);
      return map;
    }
    return {recipes:match(remote.recipes,local.recipes,"name"),ingredients:match(remote.ingredients,local.ingredients,"id"),pantryGroups:remote.pantryGroups};
  }
  // Per-device throttling, including unsuccessful attempts. Explicit diagnostics
  // may bypass it; storage denial leaves ordinary startup bundled/cache-only.
  const CHECK_KEY="hatri-catalogue-check-v1";
  const CHECK_INTERVAL=6*60*60*1000;
  function claimCheck(storage,now=Date.now()){
    try{
      const previous=Number(storage.getItem(CHECK_KEY)||0);
      if(previous>0&&previous<=now&&now-previous<CHECK_INTERVAL)return false;
      storage.setItem(CHECK_KEY,String(now));
      return true;
    }catch{return false;}
  }
  async function rollout(client,activate,options={}){
    const start=options.now||Date.now;
    const began=start();
    let active=null;
    function tryActivate(result){
      if(active||!["verified","cached_preview"].includes(result.status))return;
      try{
        const count=activate(client.getVerifiedCatalogue());
        active={status:"active",recipes:count,source:result.status,scope:"catalogue_parity",syncMs:Math.round(start()-began)};
        options.onActive?.(active);
      }catch{/* bundled runtime remains authoritative */}
    }
    const cached=await client.loadCache();
    tryActivate(cached);
    if(options.force||options.shouldCheck?.()){
      const result=await client.sync();
      options.onDiagnostic?.(result);
      // The active view is pinned for the session. A compatible new cache
      // becomes eligible on the next navigation, never midway through cooking.
      tryActivate(result);
      if(active&&active.source==="cached_preview"&&result.status==="verified"&&cached.snapshot===result.snapshot){
        active={...active,source:"verified"};
        options.onActive?.(active);
      }
    }
    return active||{status:"bundled_fallback"};
  }
  root.HatriCataloguePreview={create,browserStore,matchesDetails,prepareCatalogue,claimCheck,rollout};
})(globalThis);
