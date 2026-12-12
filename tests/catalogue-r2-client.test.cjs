const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('R2-first photo delivery keeps local fallback and excludes unrelated routes',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
 const origin='https://hatri-catalogue-images.kinjangid09.workers.dev';
 let remoteOK=true,calls=[];
 const ctx={URL,Request,Response,Headers,AbortSignal,self:{registration:{scope:'https://kinn-j.github.io/hatri/'},addEventListener(){}},fetch:async(req,options)=>{
   const url=typeof req==='string'?req:req.url;
   calls.push({url,options});
   if(url.startsWith(origin))return new Response('remote',{status:remoteOK?200:503,headers:{'X-Hatri-Image-Source':'r2','Content-Type':'image/webp'}});
   return new Response('local',{headers:{'Content-Type':'image/webp'}});
 }};
 vm.createContext(ctx);
 vm.runInContext(source.replace("const CATALOGUE_IMAGE_ORIGIN = '';","const CATALOGUE_IMAGE_ORIGIN = '"+origin+"';"),ctx);
 const photo=new Request('https://kinn-j.github.io/hatri/images/aam-panna.webp?v=123');
 assert.equal(await (await ctx.fetchCataloguePhoto(photo)).text(),'remote');
 assert.equal(calls[0].url,origin+'/images/aam-panna.webp?v=123');
 assert.equal(calls[0].options.credentials,'omit');
 remoteOK=false;calls=[];
 assert.equal(await (await ctx.fetchCataloguePhoto(photo)).text(),'local');
 assert.equal(calls.length,2);
 calls=[];
 await ctx.fetchCataloguePhoto(new Request('https://kinn-j.github.io/hatri/images/photos.json'));
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://kinn-j.github.io/hatri/images/photos.json');
});

test('concurrent bounded R2 catalogue photo requests share one download and independent bodies',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
 const origin='https://hatri-catalogue-images.kinjangid09.workers.dev';
 let calls=0,release;
 const gate=new Promise(resolve=>{release=resolve;});
 const ctx={URL,Request,Response,Headers,AbortSignal,self:{registration:{scope:'https://kinn-j.github.io/hatri/'},addEventListener(){}},fetch:async()=>{
   calls++;await gate;
   return new Response('photo',{headers:{'X-Hatri-Image-Source':'r2','Content-Type':'image/webp'}});
 }};
 vm.createContext(ctx);
 vm.runInContext(source.replace("const CATALOGUE_IMAGE_ORIGIN = '';","const CATALOGUE_IMAGE_ORIGIN = '"+origin+"';").replace('const R2_ONLY = false;','const R2_ONLY = true;'),ctx);
 const photo=new Request('https://kinn-j.github.io/hatri/images/a.webp?v=38&thumb=1');
 const a=ctx.fetchSharedCataloguePhoto(photo),b=ctx.fetchSharedCataloguePhoto(photo);
 assert.equal(calls,1);
 release();
 assert.deepEqual(await Promise.all([a,b].map(async response=>(await response).text())),['photo','photo']);
 assert.equal(calls,1);
 await ctx.fetchSharedCataloguePhoto(photo);
 assert.equal(calls,2,'no permanent in-memory retention');
});
