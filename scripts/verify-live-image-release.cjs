const {retry}=require('./audit-catalogue.cjs');
async function checkLiveRelease(sha,{fetcher=fetch}={}){
 if(!/^[a-f0-9]{40}$/.test(sha||''))throw Error('Missing exact release SHA');
 const url=new URL('https://hatri-catalogue-images.kinjangid09.workers.dev/catalogue-ready');
 url.searchParams.set('publish-check',String(Date.now()));
 const response=await fetcher(url,{redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Live image Worker returned HTTP '+response.status);
 const actual=(await response.json()).revision;
 if(actual!==sha)throw Error('Live image Worker revision mismatch: expected '+sha+', got '+actual);
 return actual;
}
if(require.main===module)retry(()=>checkLiveRelease(process.env.GITHUB_SHA),{attempts:6}).then(sha=>console.log('Live image release verified: '+sha)).catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={checkLiveRelease};
