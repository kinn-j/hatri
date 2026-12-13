// Read-only catalogue review Worker. No user-data bindings or list/upload API.
const HASH=/^[0-9a-f]{64}$/;
const PATH=/^images\/(?:ingredients\/)?[a-z0-9][a-z0-9-]*\.webp$/;
const miss=(status=404)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
export default {
  async fetch(request,env){
    if(!["GET","HEAD"].includes(request.method))return miss(405);
    const url=new URL(request.url),path=url.pathname.slice(1),rev=url.searchParams.get("rev")||"";
    const digest=rev.endsWith("-v1")?rev.slice(0,-3):"";
    if(!PATH.test(path)||!HASH.test(digest)||!env.CATALOGUE)return miss();
    try{
      const receipt=await env.CATALOGUE.get("catalogue/review-v1/"+digest+"/"+path.slice(7)+".json");
      if(!receipt||receipt.size>2048)return miss();
      const row=JSON.parse(await receipt.text());
      const key="catalogue/sha256/"+digest+".webp";
      if(row.path!==path||row.sha256!==digest||row.key!==key||!Number.isInteger(row.bytes)||row.bytes<1||row.bytes>524288)return miss();
      const item=await env.CATALOGUE.get(key);
      if(!item||item.size!==row.bytes)return miss();
      const bytes=await item.arrayBuffer();
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
      if(hash!==digest||bytes.byteLength!==row.bytes)return miss(502);
      return new Response(request.method==="HEAD"?null:bytes,{headers:{"Content-Type":"image/webp","Content-Length":String(row.bytes),"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Hatri-Image-Source":"r2"}});
    }catch{return miss(503);}
  }
};
