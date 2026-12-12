const {createHash}=require('node:crypto');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
async function verify(row,origin,run,{thumbnail=false,detail=false,fetcher=fetch}={}){
 const expected=detail?row.detail:thumbnail?row.thumbnail:row;
 const url=new URL('/'+row.path.split('/').map(encodeURIComponent).join('/'),origin);
 url.searchParams.set('catalogue-audit',String(run));
 if(detail||thumbnail)url.searchParams.set('thumb',detail?'2':'1');
 const response=await fetcher(url,{redirect:'error',headers:{'Cache-Control':'no-cache',Origin:'https://kinn-j.github.io'},signal:AbortSignal.timeout(30000)});
 const bytes=Buffer.from(await response.arrayBuffer()),actual=digest(bytes);
 if(!response.ok||response.headers.get('X-Hatri-Image-Source')!=='r2'||response.headers.get('Access-Control-Allow-Origin')!=='*'||((thumbnail||detail)&&response.headers.get('Content-Type')!=='image/webp')||bytes.length!==expected.bytes||actual!==expected.sha256||(thumbnail&&bytes.length>32768)||(detail&&bytes.length>184320)){
  throw Error((detail?'Detail':thumbnail?'Thumbnail':'Original')+' audit failed: '+row.path+' HTTP '+response.status+' reason='+response.headers.get('X-Hatri-Image-Reason')+' expected='+expected.bytes+'/'+expected.sha256+' actual='+bytes.length+'/'+actual);
 }
}
async function retry(action,{attempts=4,pause=sleep}={}){
 for(let i=0;i<attempts;i++){
  try{return await action()}catch(error){if(i===attempts-1)throw error;console.warn('Audit retry '+(i+1)+': '+error.message);await pause(1000*2**i)}
 }
}
async function main(){
 const entries=Object.values(require('../cloudflare/catalogue-image-manifest.json'));
 const origin='https://hatri-catalogue-images.kinjangid09.workers.dev',run=process.env.GITHUB_RUN_ID;
 const sample=entries.find(r=>r.thumbnail);
 if(!sample||entries.some(r=>(!r.thumbnail||!r.detail)&&!/\/meal-previews[^/]*\.webp$/.test(r.path)))throw Error('Incomplete thumbnail manifest');
 await retry(async()=>{
  const response=await fetch(origin+'/catalogue-ready?attempt='+run+'-'+Date.now(),{redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(10000)});
  if(!response.ok||(await response.json()).revision!==process.env.GITHUB_SHA)throw Error('Exact release not ready');
  await verify(sample,origin,run);
  await verify(sample,origin,run,{thumbnail:true});
  await verify(sample,origin,run,{detail:true});
 },{attempts:12,pause:()=>sleep(5000)});
 let next=0,originals=0,thumbs=0,details=0;
 const errors=[];
 async function audit(){
  while(next<entries.length){
   const row=entries[next++];
   try{await retry(()=>verify(row,origin,run));originals++;
    if(row.thumbnail){await retry(()=>verify(row,origin,run,{thumbnail:true}));thumbs++;}
    if(row.detail){await retry(()=>verify(row,origin,run,{detail:true}));details++;}
   }catch(error){errors.push(error.message);console.error(error.message);}
  }
 }
 await Promise.all(Array.from({length:4},audit));
 if(errors.length||originals!==entries.length||thumbs!==entries.filter(r=>r.thumbnail).length||details!==entries.filter(r=>r.detail).length)throw Error('Incomplete audit: '+errors.length+' failures');
 console.log('Verified all '+originals+' production R2 image paths and '+thumbs+' thumbnails and '+details+' detail variants');
}
module.exports={verify,retry};
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1});
