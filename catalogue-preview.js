/* Opt-in shadow sync only. Never replace runtime recipes or user state. */
(function(root){
  "use strict";
  const BASE="https://hatri-api.kinjangid09.workers.dev/catalogue/";
  const hex=/^[a-f0-9]{64}$/;
  const canonical=v=>v===null||typeof v!=="object"?JSON.stringify(v):Array.isArray(v)?"["+v.map(canonical).join(",")+"]":"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
  async function digest(text){return Array.from(new Uint8Array(await root.crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,"0")).join("");}
  function create(fetcher=root.fetch.bind(root)){
    let verified=null,pending=null;
    async function get(path){
      const response=await fetcher(BASE+path,{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw Error("catalogue unavailable");
      const text=await response.text();
      if(text.length>4000000)throw Error("oversized response");
      return JSON.parse(text);
    }
    async function readPages(kind,m){
      const values=[],seen=new Set(),identities=new Set();let after="";
      const count=m[kind],limit=Math.ceil(count/50)+1;
      for(let page=0;page<limit;page++){
        const data=await get(kind+"?snapshot="+m.snapshot+"&after="+encodeURIComponent(after));
        if(data.snapshot!==m.snapshot||!Array.isArray(data.items)||data.items.length>50)throw Error("invalid page");
        for(const item of data.items){
          const value=item.value,identity=kind==="recipes"?value?.name:value?.id;
          if(typeof item.id!=="string"||item.id<=after||seen.has(item.id)||typeof identity!=="string"||!identity||identities.has(identity))throw Error("invalid identity");
          if(kind==="recipes"&&item.id!==await digest(identity)||kind==="ingredients"&&item.id!==identity)throw Error("invalid key");
          seen.add(item.id);identities.add(identity);values.push(value);after=item.id;
          if(values.length>count)throw Error("too many rows");
        }
        if(data.next===null){if(values.length!==count)throw Error("incomplete catalogue");return values;}
        if(!data.items.length||data.next!==after)throw Error("invalid cursor");
      }
      throw Error("page budget exceeded");
    }
    async function sync(){
      try{
        const m=await get("manifest");
        if(m.format!==1||m.preview!==true||!hex.test(m.snapshot)||!Number.isSafeInteger(m.recipes)||m.recipes<1||m.recipes>20000||!Number.isSafeInteger(m.ingredients)||m.ingredients<1||m.ingredients>10000||!Array.isArray(m.pantryGroups))throw Error("invalid manifest");
        if(verified?.snapshot===m.snapshot)return {status:"verified",snapshot:m.snapshot,recipes:m.recipes,ingredients:m.ingredients};
        const [recipes,ingredients]=await Promise.all([readPages("recipes",m),readPages("ingredients",m)]);
        // Match the Python staging digest exactly, including pantry metadata.
        const records=[...recipes.map(r=>["recipe",r.name,canonical(r)]),...ingredients.map(i=>["ingredient",i.id,canonical(i)]),["metadata","pantryGroups",canonical(m.pantryGroups)]];
        records.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1]<b[1]?-1:a[1]>b[1]?1:0);
        if(await digest(canonical(records))!==m.snapshot)throw Error("snapshot integrity mismatch");
        verified={snapshot:m.snapshot};
        return {status:"verified",snapshot:m.snapshot,recipes:recipes.length,ingredients:ingredients.length};
      }catch{return {status:"bundled_fallback"};}
    }
    return {sync(){if(!pending)pending=sync().finally(()=>{pending=null});return pending;}};
  }
  root.HatriCataloguePreview={create};
})(globalThis);
