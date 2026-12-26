// Operator-only live readiness gate; anonymous requests, no private data.
// The server owns admission and the signed candidate still needs TestFlight.
const {createPrivateKey}=require('node:crypto');

// Never include credential values or crypto error details in diagnostics.
function verifyIOSConfiguration(env=process.env){
 const missing=[],invalid=[];
 const check=(name,valid)=>{
  const value=env[name];
  if(typeof value!=='string'||!value.trim())missing.push(name);
  else if(!valid(value))invalid.push(name);
 };
 const base64=value=>{
  const compact=value.replace(/\s/g,'');
  return compact.length>0&&Buffer.from(compact,'base64').toString('base64')===compact;
 };
 check('HATRI_IOS_TEAM',v=>/^[A-Z0-9]{10}$/.test(v));
 check('HATRI_GOOGLE_IOS_CLIENT_ID',v=>/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(v));
 check('HATRI_IOS_CERTIFICATE',base64);
 check('HATRI_IOS_CERTIFICATE_PASSWORD',()=>true);
 check('HATRI_IOS_PROFILE',base64);
 check('HATRI_IOS_VERSION',v=>/^[0-9]+\.[0-9]+(\.[0-9]+)?$/.test(v));
 check('HATRI_IOS_BUILD',v=>/^[1-9][0-9]{0,8}$/.test(v));
 check('HATRI_ASC_KEY_ID',v=>/^[A-Z0-9]{10}$/.test(v));
 check('HATRI_ASC_ISSUER_ID',v=>/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v));
 check('HATRI_ASC_PRIVATE_KEY',v=>{
  try{
   const key=createPrivateKey(v);
   return key.asymmetricKeyType==='ec'&&key.asymmetricKeyDetails?.namedCurve==='prime256v1';
  }catch{return false;}
 });
 if(missing.length||invalid.length)throw Error([
  missing.length?'Missing: '+missing.join(', '):'',
  invalid.length?'Invalid format: '+invalid.join(', '):''
 ].filter(Boolean).join('; '));
 return true;
}
const LIVE_ORIGIN='capacitor://android.hatri.app';
const LIVE_API='https://hatri-api.kinjangid09.workers.dev';
async function verifyIOSRelease(fetcher=fetch,{rehearsal=false}={}){
 const {API,ORIGIN}=rehearsal?require("./ios-rehearsal.cjs"):{API:LIVE_API,ORIGIN:LIVE_ORIGIN};
 const request=(path,options={})=>fetcher(API+path,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),...options,headers:{Origin:ORIGIN,...options.headers}});
 const status=await request('/launch/status');
 if(!status.ok||status.headers.get('access-control-allow-origin')!==ORIGIN)throw Error('iOS launch origin unavailable: HTTP '+status.status+'; expected exact origin '+ORIGIN);
 const value=await status.json();
 if(value?.enabled?.iosAuth!==true||value?.enabled?.iosCommunity!==true||value?.enabled?.erasure!==true||value?.legacy?.retired!==true)throw Error('Native authentication, erasure or community release gate is not ready');
 for(const [path,method,headers] of [
  ['/private/kitchen','GET','authorization'],['/private/kitchen','POST','authorization'],
  ['/community/comments','GET','authorization'],['/community/explore','GET','authorization'],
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
module.exports={verifyIOSRelease,verifyIOSConfiguration};
if(require.main===module&&process.argv[2]==='--configuration'){
 try{verifyIOSConfiguration();console.log('iOS credential inputs present and format-checked; not proof of Apple authorization.');}
 catch(err){console.error(err.message);process.exitCode=1;}
}else if(require.main===module)verifyIOSRelease(fetch,{rehearsal:process.argv[2]==='--rehearsal'}).then(()=>console.log('iOS live release gates verified. Signed-device acceptance still required.'),err=>{console.error(err.message);process.exitCode=1;});
