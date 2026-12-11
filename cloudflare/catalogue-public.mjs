// Isolated public image-only Worker. No auth, user data or D1 bindings.
import {catalogueImageResponse} from './catalogue-images.mjs';
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
    if(url.pathname==='/catalogue-ready'&&request.method==='GET'){
      const revision=env?.CATALOGUE_RELEASE;
      if(env?.CATALOGUE_IMAGES!=='1'||!env.CATALOGUE||!(/^[a-f0-9]{40}$/).test(revision||''))return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
      return Response.json({revision},{headers:{'Cache-Control':'no-store'}});
    }
    const response=await catalogueImageResponse(request,env,undefined,undefined,ctx);
    if(!response)return new Response(null,{status:404});
    const headers=new Headers(response.headers);
    headers.set('Access-Control-Allow-Origin','*');
    headers.set('Access-Control-Expose-Headers','X-Hatri-Image-Source, X-Hatri-Image-Reason, ETag');
    headers.set('Cross-Origin-Resource-Policy','cross-origin');
    return new Response(response.body,{status:response.status,headers});
  }
};
