const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {execFileSync}=require('node:child_process');
const {chromium,webkit}=require('playwright');
test('Cloudflare Explore opens directly and survives a reload of the exact published bundle',{timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-explore-browser-'));
 let server,browser,context;
 try{
  const dest=path.join(dir,'site');
  const env={...process.env,HATRI_RELEASE_MODE:'cloudflare',HATRI_R2_IMAGE_DELIVERY:'0',HATRI_CATALOGUE_CDN_ORIGIN:'',HATRI_APP_CHECK_SITE_KEY:''};
  execFileSync(process.execPath,['scripts/stage-site.cjs',dest],{env,stdio:'pipe'});
  const html=fs.readFileSync(path.join(dest,'index.html'),'utf8');
  assert.match(html,/HatriAccountBundleReady\.then/);
  server=http.createServer((req,res)=>{
   const url=new URL(req.url,'http://localhost'),name=url.pathname==='/'?'index.html':url.pathname.slice(1);
   const file=path.resolve(dest,name);
   if(!file.startsWith(dest+path.sep)){res.writeHead(403).end();return;}
   fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json'}[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
   });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await (process.env.HATRI_BROWSER==='webkit'?webkit:chromium).launch({headless:true,executablePath:process.env.HATRI_BROWSER_PATH||undefined});
  context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
  let reads=0;
  await context.route('https://hatri-api.kinjangid09.workers.dev/community/explore',route=>{
   reads++;
   return route.fulfill({json:{items:[{id:'00000000-0000-4000-8000-000000000001',recipeName:'Aloo Paratha',username:'refreshcook',width:100,height:100,likes:2,liked:false,owner:false}],next:null},headers:{'Access-Control-Allow-Origin':'*'}});
  });
  let imageRequests=0;
  await context.route('https://hatri-api.kinjangid09.workers.dev/community/explore/*/photo',async route=>{
   imageRequests++;
   await new Promise(resolve=>setTimeout(resolve,350));
   await route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAB4AAAAoCAIAAABmcd1FAAAALklEQVR4nO3MQQEAQAQAsHNxJBFKeCl4bQEW2fV2/KVXrVar1Wq1Wq1Wq9WH9QB97wE+NKnS9QAAAABJRU5ErkJggg==','base64')});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  for(let i=0;i<2;i++){
   if(i===0)await page.goto(origin+'/?reels=1',{waitUntil:'domcontentloaded'});else await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('.explore-byline').filter({hasText:'@refreshcook'}).waitFor({state:'visible'});
   assert.equal(await page.locator('#reels-title').textContent(),'Explore');
   assert.equal(await page.locator('.explore-like span').textContent(),'2');
   assert.equal(await page.locator('.explore-tag').textContent(),'Aloo Paratha');
   assert.equal(await page.locator('#reels-upload-open').isEnabled(),true);
   assert.equal(await page.locator('#explore-username').count(),0);
   assert.equal(await page.locator('#explore-recipe-input').evaluate(el=>getComputedStyle(el).fontSize),'16px');
   assert.equal(await page.locator('#explore-profile-name').evaluate(el=>getComputedStyle(el).fontSize),'16px');
   const img=page.locator('.explore-photo img');
   assert.equal(await img.getAttribute('fetchpriority'),'high');
   await page.waitForFunction(()=>{const im=document.querySelector('.explore-photo img');return im?.dataset.decoded==='1'&&im.naturalWidth===30&&getComputedStyle(im).opacity==='1';});
   assert.equal(await page.locator('.explore-photo-retry').isHidden(),true);
   assert.equal(await page.locator('.explore-photo').getAttribute('aria-busy'),null);
  }
  assert.ok(reads>=2,'a refreshed page reads the existing public feed again');assert.ok(imageRequests>=2);
 }finally{await context?.close();await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
