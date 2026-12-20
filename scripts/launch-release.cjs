// Shared deterministic release gate. Ordinary builds are offline and use
// a reviewed, committed configuration; network checks are operator-only.
const MODES=new Set(['legacy','cloudflare','cloudflare-erasure']);
const STATUS_URL='https://hatri-api.kinjangid09.workers.dev/launch/status';
function releaseMode(config){
  if(!config||Object.keys(config).join(',')!=='mode'||!MODES.has(config.mode))throw Error('Invalid production release configuration.');
  return config.mode;
}
function selectedRelease(config,override){
  releaseMode(config);
  const mode=override||config.mode;
  releaseMode({mode});
  return {mode};
}
function releaseMetas(config){
  const mode=releaseMode(config);
  if(mode==='legacy')return '';
  const flags=[['hatri-kitchen-backend','d1-v1'],['hatri-discussions-backend','d1-v1'],['hatri-activity-backend','d1-v1'],['hatri-media-backend','r2-v1']];
  if(mode==='cloudflare-erasure')flags.push(['hatri-account-deletion','d1-v1']);
  return flags.map(([name,value])=>'\n<meta name="'+name+'" content="'+value+'">').join('');
}
function verifyLaunch(status,mode){
  releaseMode({mode});
  if(mode==='legacy')throw Error('Select cloudflare or cloudflare-erasure for a live check.');
  const missing=[];
  for(const key of ['kitchen','discussions','activity','media']){
    if(status?.schema?.[key]!==true)missing.push('schema.'+key);
    if(status?.enabled?.[key]!==true)missing.push('enabled.'+key);
  }
  if(status?.bindings?.media!==true)missing.push('bindings.media');
  if(status?.legacy?.pilotDisabled!==true)missing.push('legacy.pilotDisabled');
  if(mode==='cloudflare-erasure'){
    if(status?.schema?.explore!==true)missing.push('schema.explore');
    if(status?.legacy?.retired!==true)missing.push('legacy.retired');
    if(status?.enabled?.erasure!==true)missing.push('enabled.erasure');
  }else if(status?.enabled?.erasure!==false)missing.push('enabled.erasure must be false');
  if(missing.length)throw Error('Launch prerequisites missing: '+missing.join(', '));
  return true;
}
async function checkLive(mode,fetcher=fetch){
  const response=await fetcher(STATUS_URL,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(response.status!==200)throw Error('Live readiness endpoint returned HTTP '+response.status+'.');
  return verifyLaunch(await response.json(),mode);
}

// Verify live, anonymous preflights before publishing a branded-domain-capable build.
// No credentials are sent and no private records are read or changed.
async function checkBrowserOrigins(fetcher=fetch,mode='cloudflare'){
  const routes=[['/auth/check','GET','authorization'],['/private/kitchen','PUT','authorization,content-type'],['/community/comments','POST','authorization,content-type'],['/private/activity','POST','authorization,content-type'],['/community/explore','POST','authorization,content-type'],['/community/reels','POST','authorization,content-type']];
  if(mode==='cloudflare-erasure')routes.push(['/private/kitchen','DELETE','authorization']);
  for(const Origin of ['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app']){
    for(const [path,method,headers] of routes){
      const response=await fetcher(new URL(path,STATUS_URL).href,{method:'OPTIONS',redirect:'error',cache:'no-store',headers:{Origin,'Access-Control-Request-Method':method,'Access-Control-Request-Headers':headers},signal:AbortSignal.timeout(15000)});
      if(response.status!==204||response.headers.get('access-control-allow-origin')!==Origin)throw Error('API origin readiness failed: '+Origin+' '+path+' (HTTP '+response.status+'). Deploy and verify the reviewed production Worker before publication.');
    }
  }
  return true;
}
module.exports={releaseMode,selectedRelease,releaseMetas,verifyLaunch,checkLive,checkBrowserOrigins};
if(require.main===module){
  checkLive(process.argv[2]).then(()=>checkBrowserOrigins(fetch,process.argv[2])).then(()=>console.log('Worker configuration/schema check passed. This does NOT prove browser tests, Firebase retirement or R2 cleanup. Follow docs/FRESH_LAUNCH_CUTOVER.md before changing release mode.'),error=>{console.error(error.message);process.exitCode=1;});
}
