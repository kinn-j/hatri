// Staging-only same-origin catalogue delivery. No user-media access.
import manifest from './catalogue-image-manifest.json' with {type:'json'};
const TYPES={webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',avif:'image/avif',ico:'image/x-icon'};
export async function catalogueImageResponse(request,env,entries=manifest,edge=globalThis.caches?.default,ctx){
  const url=new URL(request.url);
  if(!url.pathname.startsWith('/images/')||env?.CATALOGUE_IMAGES!=='1')return null;
  const fallback=()=>env.ASSETS?env.ASSETS.fetch(request):new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
  let path;
  try{path=decodeURIComponent(url.pathname.slice(1));}catch{return new Response(null,{status:400});}
  if(!Object.hasOwn(entries,path))return fallback();
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD','Cache-Control':'no-store'}});
  const row=entries[path], ext=path.split('.').at(-1).toLowerCase();
  if(!Object.hasOwn(TYPES,ext)||!(/^[a-f0-9]{64}$/).test(row.sha256)||!Number.isSafeInteger(row.bytes)||row.bytes<=0)return fallback();
  const key='catalogue/sha256/'+row.sha256+'.'+ext;
  const cacheURL=new URL('/__catalogue_cache/'+row.sha256+'.'+ext,url.origin);
  const cacheKey=new Request(cacheURL,{method:'GET'});
  const audit=request.headers.get('Cache-Control')==='no-cache';
  try{
    if(!audit&&edge){
      const saved=await edge.match(cacheKey).catch(()=>undefined);
      if(saved?.ok){
        if(request.method==='HEAD')return new Response(null,{headers:saved.headers});
        return saved;
      }
    }
    const object=await env.CATALOGUE.get(key);
    if(!object||object.size!==row.bytes)return fallback();
    const headers={'Content-Type':TYPES[ext],'Content-Length':String(row.bytes),'Cache-Control':'public, max-age=86400','ETag':'"'+row.sha256+'"','X-Content-Type-Options':'nosniff','X-Hatri-Image-Source':'r2'};
    if(request.method==='HEAD'){await object.body.cancel();return new Response(null,{headers});}
    const response=new Response(object.body,{headers});
    if(edge&&!audit&&ctx)ctx.waitUntil(edge.put(cacheKey,response.clone()).catch(()=>{}));
    return response;
  }catch{return fallback();}
}
