const fs=require('node:fs');
const {createHash}=require('node:crypto');
function directCatalogue(archive,manifest,rawOrigin){
  const url=new URL(rawOrigin);
  if(url.protocol!=='https:'||url.origin!==rawOrigin||url.port||url.username||url.password||
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(url.hostname)||
    /(?:^|\.)(?:workers\.dev|r2\.dev|r2\.cloudflarestorage\.com)$/.test(url.hostname))
    throw Error('Use the HTTPS custom public catalogue domain, without a trailing slash');
  if(!archive?.images?.length||!manifest||Array.isArray(manifest)||typeof manifest!=='object')throw Error('Missing catalogue manifest');
  const mapping=Object.create(null),samples=[];
  function validate(row,prefix,ext){
    if(!row||!/^[a-f0-9]{64}$/.test(row.sha256)||!Number.isSafeInteger(row.bytes)||row.bytes<=0||
      row.key!==prefix+row.sha256+'.'+ext)throw Error('Invalid public catalogue object');
    return row.key;
  }
  for(const original of archive.images){
    const name=original.path,ext=name.split('.').at(-1).toLowerCase(),row=manifest[name];
    if(!/^images\/[a-zA-Z0-9_.\/-]+$/.test(name)||name.split('/').some(s=>s==='..'||s==='.')||
       !/^(webp|png|jpe?g|avif|ico)$/.test(ext)||Object.hasOwn(mapping,name)||
       !row||row.path!==name||row.sha256!==original.sha256||row.bytes!==original.bytes||row.key!==original.key)
      throw Error('Catalogue manifest mismatch: '+name);
    const key=validate(row,'catalogue/sha256/',ext);
    const thumb=row.thumbnail;
    if(!thumb&&!/\/meal-previews[^/]*\.webp$/.test(name))throw Error('Missing thumbnail: '+name);
    if(thumb&&thumb.bytes>32768)throw Error('Thumbnail too large: '+name);
    mapping[name]=[key,thumb?validate(thumb,'catalogue/thumb-v1/','webp'):null];
    if(row.detail){
      if(!thumb||row.detail.bytes>184320)throw Error('Invalid detail variant: '+name);
      mapping[name].push(validate(row.detail,'catalogue/thumb-v1/','webp'));
    }
    if(thumb&&!samples.length)samples.push(row,thumb,...(row.detail?[row.detail]:[]));
  }
  if(Object.keys(mapping).length!==Object.keys(manifest).length||samples.length<2)throw Error('Incomplete verified catalogue manifest');
  return {origin:url.origin,mapping,samples};
}
function loadDirectCatalogue(archive,env=process.env){
  if(!env.HATRI_CATALOGUE_CDN_ORIGIN||!env.HATRI_CATALOGUE_CDN_MANIFEST)throw Error('Missing direct catalogue configuration');
  return directCatalogue(archive,JSON.parse(fs.readFileSync(env.HATRI_CATALOGUE_CDN_MANIFEST,'utf8')),env.HATRI_CATALOGUE_CDN_ORIGIN);
}
async function verifyDirectCatalogue(config,fetcher=fetch){
  for(const row of config.samples){
    const response=await fetcher(config.origin+'/'+row.key,{redirect:'error',credentials:'omit',headers:{Origin:'https://kinn-j.github.io'},signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('Public catalogue CDN returned HTTP '+response.status);
    const cors=response.headers.get('Access-Control-Allow-Origin');
    const bytes=Buffer.from(await response.arrayBuffer());
    if(!['*','https://kinn-j.github.io'].includes(cors)||!/^image\//i.test(response.headers.get('Content-Type')||'')||
      bytes.length!==row.bytes||createHash('sha256').update(bytes).digest('hex')!==row.sha256)
      throw Error('Public CDN byte/CORS verification failed: '+row.key);
  }
}
module.exports={directCatalogue,loadDirectCatalogue,verifyDirectCatalogue};
if(require.main===module){
  Promise.resolve().then(()=>verifyDirectCatalogue(loadDirectCatalogue(require('../cloudflare/catalogue-archive.json'))))
    .then(()=>console.log('Direct public catalogue byte and CORS probes passed'))
    .catch(error=>{console.error(error.message);process.exitCode=1;});
}
