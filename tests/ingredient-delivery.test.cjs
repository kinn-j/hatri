const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('atlas proxy allows only mapped public photos, validates bytes and caches successful responses',async()=>{
 const {ATLAS_FILES,ATLAS_SOURCE,ingredientPhotoResponse}=await import('../cloudflare/ingredient-photo.mjs');
 const src=fs.readFileSync(require.resolve('../src/ui/ingredient-images.js'),'utf8');
 const mapped=new Set([...src.matchAll(/"images\/webp\/512\/([a-z0-9-]+\/[a-z0-9-]+\.webp)"/g)].map(x=>x[1]));
 assert.deepEqual([...ATLAS_FILES].sort(),[...mapped].sort());
 const path=[...ATLAS_FILES][0],base='https://example.test/ingredient-photo/',cache=new Map(),writes=[];
 let calls=0,invalid=false;
 const bytes=Uint8Array.from([82,73,70,70,12,0,0,0,87,69,66,80,86,80,56,32,0,0,0,0]);
 const edge={match:async k=>cache.get(k.url)?.clone(),put:async(k,v)=>cache.set(k.url,v.clone())};
 const deps={edge,fetcher:async(url,opts)=>{calls++;assert.equal(url,ATLAS_SOURCE+path);assert.equal(opts.credentials,'omit');return new Response(invalid?'bad':bytes,{headers:{'Content-Type':'image/webp'}});}};
 const ctx={waitUntil:p=>writes.push(p)},req=(name,init)=>ingredientPhotoResponse(new Request(base+name,init),ctx,deps);
 assert.equal((await req('unmapped/test.webp')).status,404);
 assert.equal((await req(path+'?url=evil')).status,404);
 assert.equal((await req(path,{method:'POST'})).status,405);assert.equal(calls,0);
 const first=await req(path);assert.equal(first.status,200);assert.equal(first.headers.get('Access-Control-Allow-Origin'),'*');await Promise.all(writes);
 assert.deepEqual(new Uint8Array(await first.arrayBuffer()),bytes);assert.equal((await req(path)).status,200);assert.equal(calls,1);
 cache.clear();invalid=true;assert.equal((await req(path)).status,502);assert.equal(cache.size,0);
});
test('ingredient image helpers keep canonical sources and prioritize only the first visible group',()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const from=html.indexOf('function displayIngredientAtlasPhoto('),to=html.indexOf('function retryVisibleRecipePhotos()',from);
 const context={ingredientPhotoUrl:()=> 'https://huggingface.co/datasets/ionicam/ingredient-atlas/resolve/main/images/webp/512/produce/onion.webp',escapeHTML:x=>x,ICO:{}};
 vm.createContext(context);vm.runInContext(html.slice(from,to),context);
 const original=context.ingredientPhotoUrl();
 assert.equal(context.ingredientDisplayPhotoUrl('onion'),original);
 assert.equal(context.displayIngredientAtlasPhoto(original,true),'https://hatri-api.kinjangid09.workers.dev/ingredient-photo/produce/onion.webp');
 assert.match(context.ingredientTileHTML('onion','Onion',false,0),/loading='eager' fetchpriority='high'/);
 assert.match(context.ingredientTileHTML('onion','Onion',false,15),/loading='lazy' fetchpriority='low'/);
});

test('summary avatar removes failed photo but tries the original atlas once if edge delivery fails',()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const start=html.indexOf('document.addEventListener("error",function(e){',html.indexOf('function retryVisibleRecipePhotos()'));
 const end=html.indexOf('/* ===== Smart pantry groups ===== */',start);
 assert.ok(start>=0&&end>start);
 let onError;
 vm.runInNewContext(html.slice(start,end),{document:{addEventListener:(type,handler)=>{assert.equal(type,'error');onError=handler;}}});
 const avatar=src=>({src,dataset:{},hidden:false,removed:false,matches:selector=>selector.includes('.home-pantry-avatar img'),getAttribute(name){return name==='src'?this.src:null;},remove(){this.removed=true;}});
 const direct=avatar('https://example.test/salt.webp');
 onError({target:direct});assert.equal(direct.removed,true);
 const proxy=avatar('https://hatri-api.kinjangid09.workers.dev/ingredient-photo/produce/onion.webp');
 onError({target:proxy});assert.equal(proxy.removed,false);assert.equal(proxy.dataset.atlasProxyFallback,'1');
 assert.equal(proxy.src,'https://huggingface.co/datasets/ionicam/ingredient-atlas/resolve/main/images/webp/512/produce/onion.webp');
 onError({target:proxy});assert.equal(proxy.removed,true);
});
