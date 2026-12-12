// Isolated public image-only Worker. No auth, user data or D1 bindings.
import {catalogueImageResponse} from './catalogue-images.mjs';
import manifest from './catalogue-image-manifest.json' with {type:'json'};
// Only audited, content-versioned catalogue bytes can receive a long TTL.
export function publicImageCacheControl(request,response,entries=manifest){
  const url=new URL(request.url);
  if(response.status!==200||response.headers.get('X-Hatri-Image-Source')!=='r2'||url.searchParams.has('catalogue-audit')||url.searchParams.has('photo-retry'))return 'no-store';
  let path;
  try{path=decodeURIComponent(url.pathname.slice(1));}catch{return 'no-store';}
  const row=Object.hasOwn(entries,path)?entries[path]:null;
  const rev=url.searchParams.get('rev');
  if(rev&&row&&/^[a-f0-9]{64}$/.test(row.sha256)&&rev===row.sha256+'-v1')return 'public, max-age=2592000, immutable';
  return 'public, max-age=86400';
}
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{'Cache-Control':'no-store'}});
    if(url.pathname==='/catalogue-ready'&&request.method==='GET'){
      const revision=env?.CATALOGUE_RELEASE;
      if(env?.CATALOGUE_IMAGES!=='1'||!env.CATALOGUE||!(/^[a-f0-9]{40}$/).test(revision||''))return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
      return Response.json({revision},{headers:{'Cache-Control':'no-store'}});
    }
    const response=await catalogueImageResponse(request,env,undefined,undefined,ctx);
    if(!response)return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
    const headers=new Headers(response.headers);
    headers.set('Access-Control-Allow-Origin','*');
    headers.set('Access-Control-Expose-Headers','X-Hatri-Image-Source, X-Hatri-Image-Reason, ETag');
    headers.set('Cross-Origin-Resource-Policy','cross-origin');
    headers.set('Cache-Control',publicImageCacheControl(request,response));
    return new Response(response.body,{status:response.status,headers});
  }
};
