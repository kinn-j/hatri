// Fail closed before Pages publishes the new Cloudflare-only feature.
async function check(fetcher=fetch,origin='https://hatri-api.kinjangid09.workers.dev'){
 const response=await fetcher(origin+'/community/explore/status',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Explore Worker or D1 catalogue/schema is not ready (HTTP '+response.status+'). See docs/EXPLORE_RELEASE.md.');
 const result=await response.json();
 if(result.ready!==true||result.format!==3)throw Error('Explore backend is not ready. See docs/EXPLORE_RELEASE.md.');
}
module.exports={check};
if(require.main===module)check().then(()=>console.log('Explore release gate passed.'),error=>{console.error(error.message);process.exitCode=1;});
