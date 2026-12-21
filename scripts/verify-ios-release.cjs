// Operator-only live readiness gate; anonymous requests, no private data.
// The server owns admission and the signed candidate still needs TestFlight.
const ORIGIN='capacitor://android.hatri.app';
const API='https://hatri-api.kinjangid09.workers.dev';
async function verifyIOSRelease(fetcher=fetch){
 const request=(path,options={})=>fetcher(API+path,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),...options,headers:{Origin:ORIGIN,...options.headers}});
 const status=await request('/launch/status');
 if(!status.ok||status.headers.get('access-control-allow-origin')!==ORIGIN)throw Error('iOS launch origin unavailable');
 const value=await status.json();
 if(value?.enabled?.iosAuth!==true||value?.enabled?.iosCommunity!==true||value?.enabled?.erasure!==true||value?.legacy?.retired!==true)throw Error('Native authentication, erasure or community release gate is not ready');
 for(const [path,method,headers] of [
  ['/private/kitchen','PUT','authorization,content-type'],['/private/kitchen','DELETE','authorization'],
  ['/private/apple/revoke','POST','authorization,content-type'],['/private/activity','POST','authorization,content-type'],
  ['/community/comments','POST','authorization,content-type,x-hatri-community-terms'],['/community/explore','POST','authorization,content-type,x-hatri-community-terms']
 ]){
  const result=await request(path,{method:'OPTIONS',headers:{'Access-Control-Request-Method':method,'Access-Control-Request-Headers':headers}});
  const allowed=result.headers.get('access-control-allow-headers')?.toLowerCase().split(',').map(x=>x.trim())||[];
  const methods=result.headers.get('access-control-allow-methods')?.toUpperCase().split(',').map(x=>x.trim())||[];
  if(!methods.includes(method)||result.status!==204||result.headers.get('access-control-allow-origin')!==ORIGIN||headers.split(',').some(h=>!allowed.includes(h)))throw Error('iOS preflight failed: '+path);
 }
 return true;
}
module.exports={verifyIOSRelease};
if(require.main===module)verifyIOSRelease().then(()=>console.log('iOS live release gates verified. Signed-device acceptance still required.'),err=>{console.error(err.message);process.exitCode=1;});
