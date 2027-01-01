const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {execFileSync}=require('node:child_process');
const {chromium,webkit}=require('playwright');
const photo=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAB4AAAAoCAIAAABmcd1FAAAALklEQVR4nO3MQQEAQAQAsHNxJBFKeCl4bQEW2fV2/KVXrVar1Wq1Wq1Wq9WH9QB97wE+NKnS9QAAAABJRU5ErkJggg==','base64');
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
  await context.addInitScript(()=>{try{localStorage.setItem("hatri-welcome-v1","account")}catch{}});
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
  let reads=0;
  await context.route('https://hatri-api.kinjangid09.workers.dev/community/explore',route=>{
   reads++;
   return route.fulfill({json:{items:[
    {id:'00000000-0000-4000-8000-000000000001',recipeName:'Aloo Paratha',username:'refreshcook',width:100,height:100,likes:2,liked:false,owner:false,mapped:true,caption:'Sunday breakfast',tags:['homemade']},
    {id:'00000000-0000-4000-8000-000000000002',recipeName:'Family lunch',username:'homecook',width:100,height:140,likes:0,mapped:false},
    {id:'00000000-0000-4000-8000-000000000003',recipeName:'Kitchen special',username:'guestcook',width:140,height:100,likes:0,mapped:false}
   ],next:null},headers:{'Access-Control-Allow-Origin':'*'}});
  });
  let imageRequests=0;
  await context.route('https://hatri-api.kinjangid09.workers.dev/community/explore/*/photo',async route=>{
   imageRequests++;
   await new Promise(resolve=>setTimeout(resolve,350));
   await route.fulfill({contentType:'image/png',body:photo});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  for(let i=0;i<2;i++){
   if(i===0)await page.goto(origin+'/?reels=1',{waitUntil:'domcontentloaded'});else await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('.explore-byline').filter({hasText:'@refreshcook'}).waitFor({state:'visible'});
   assert.equal(await page.locator('#reels-title').textContent(),'Explore');
   assert.equal(await page.locator('.explore-featured .explore-like span').textContent(),'2');
   assert.equal(await page.locator('.explore-featured .explore-caption').textContent(),'Sunday breakfast');
   assert.equal(await page.locator('.explore-featured .explore-tags li').textContent(),'#homemade');
   assert.equal(await page.locator('.explore-featured .explore-avatar').textContent(),'R');
   assert.equal(await page.locator('.explore-column').count(),2);
   assert.equal(await page.locator('.explore-columns button[data-open-dish]').count(),0);
   const boxes=await page.locator('.explore-columns .explore-photo').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().toJSON()));
   assert.equal(boxes[0].top,boxes[1].top);assert.ok(boxes[0].right<boxes[1].left);
   assert.equal(await page.locator('.explore-tag').textContent(),'Aloo Paratha');
   assert.equal(await page.locator('#reels-upload-open').isEnabled(),true);
   assert.equal(await page.locator('#explore-username').count(),0);
   assert.equal(await page.locator('#explore-recipe-input').evaluate(el=>getComputedStyle(el).fontSize),'16px');
   assert.equal(await page.locator('#explore-profile-name').count(),0);
   assert.equal(await page.locator('.explore-brand .brand-wordmark').getAttribute('alt'),'Hatri');
   await page.waitForFunction(()=>document.querySelector('.explore-brand .brand-wordmark')?.naturalWidth===400);
   assert.equal(await page.locator('.explore-brand .brand-wordmark').getAttribute('src'),await page.locator('.nav .brand-wordmark').getAttribute('src'));
   assert.equal(await page.locator('#reels-explore').getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('.tabbar').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 254, 250)');
   assert.equal(await page.locator('#reels-explore').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(146, 86, 156)');
   assert.equal(await page.locator('#reels-mine').getAttribute('aria-pressed'),'false');
   assert.equal(await page.locator('#reels-upload-open').textContent(),'');
   assert.equal(await page.locator('#reels-upload-open').getAttribute('aria-label'),'Add photo');
   assert.equal(await page.locator('.explore-leaf').getAttribute('aria-hidden'),'true');
   assert.equal(await page.locator('.explore-card > h3').count(),0);
   assert.equal(await page.locator('.explore-photo > h3').count(),3);
   const layout=await page.locator('#reels-feed').evaluate(feed=>{
    const bar=document.querySelector('.tabbar').getBoundingClientRect();
    feed.scrollTop=feed.scrollHeight;
    const last=Math.max(...Array.from(feed.children,el=>el.getBoundingClientRect().bottom));
    feed.scrollTop=0;
    return {last,top:bar.top,bottom:feed.getBoundingClientRect().bottom,viewport:innerHeight};
   });
   assert.ok(Math.abs(layout.bottom-layout.viewport)<=1&&layout.last<=layout.top,JSON.stringify(layout));
   assert.equal(await page.locator('.explore-featured .explore-photo h3').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
   await page.locator('.explore-featured .explore-photo-open').evaluate(el=>el.click());
   const photoDetail=page.locator('dialog[aria-labelledby="explore-detail-title"][open]');
   await photoDetail.waitFor({state:'visible'});
   assert.match(await photoDetail.textContent(),/@refreshcook/);
   assert.match(await photoDetail.textContent(),/Sunday breakfast/);
   assert.match(await photoDetail.textContent(),/#homemade/);
   await photoDetail.getByRole('button',{name:'Close',exact:true}).click();
   await photoDetail.waitFor({state:'detached'});
   const header=await page.locator('.explore-brand,.explore-nav,#reels-upload-open').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().toJSON()));
   assert.ok(Math.abs(header[0].left-17)<2,'brand aligned to Cook header gutter');
   assert.ok(Math.abs(header[2].right-373)<2,'add photo is at the right gutter');
   assert.ok(header[0].right<header[2].left&&header[1].top>=header[2].bottom,'tabs occupy their own row');
   assert.ok(Math.abs((header[1].left+header[1].right)/2-195)<3,'tabs centered');
   const cardLayout=await page.locator('.explore-featured .explore-card').evaluate(el=>{
    const body=el.querySelector('.explore-card-body'),by=body.querySelector('.explore-byline'),caption=body.querySelector('.explore-caption');
    return {contained:body.parentElement===el&&el.firstElementChild.matches('.explore-photo'),gap:caption.getBoundingClientRect().top-by.getBoundingClientRect().bottom,border:getComputedStyle(caption).borderTopWidth};
   });
   assert.equal(cardLayout.contained,true);assert.ok(cardLayout.gap>=0&&cardLayout.gap<=2,'no empty space before divider');assert.equal(cardLayout.border,'1px');
   const img=page.locator('.explore-featured img');
   assert.equal(await img.getAttribute('fetchpriority'),'high');
   await page.waitForFunction(()=>{const im=document.querySelector('.explore-photo img');return im?.dataset.decoded==='1'&&im.naturalWidth===30&&getComputedStyle(im).opacity==='1';});
   assert.equal(await page.locator('.explore-featured .explore-photo-retry').isHidden(),true);
   assert.equal(await page.locator('.explore-featured .explore-photo').getAttribute('aria-busy'),null);
  }
  assert.ok(reads>=2,'a refreshed page reads the existing public feed again');assert.ok(imageRequests>=2);
  await page.evaluate(()=>window.setLang('hi'));
  await page.getByRole('button',{name:'आलू पराठा',exact:true}).waitFor({state:'visible'});
  await page.getByRole('button',{name:'मेरी प्रोफ़ाइल',exact:true}).waitFor({state:'visible'});
  assert.equal(await page.locator('.explore-brand .brand-wordmark').getAttribute('alt'),'Hatri');
  assert.equal(await page.locator('.explore-brand').textContent(),'','no duplicate typed brand name');
  assert.equal(await page.locator('.explore-brand').getAttribute('lang'),'en');
  await page.setViewportSize({width:320,height:720});
  const smallHeader=await page.locator('.explore-brand,.explore-nav,#reels-upload-open').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().toJSON()));
  assert.ok(Math.abs(smallHeader[0].left-17)<2&&Math.abs(smallHeader[2].right-303)<2,'narrow Hindi header aligns to both edges');
  assert.ok(smallHeader[1].left>=0&&smallHeader[1].right<=320&&smallHeader[1].top>=smallHeader[2].bottom);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('.explore-columns h3').first().textContent(),'Family lunch');
  await page.evaluate(()=>window.setLang('en'));
  await page.getByRole('button',{name:'My profile',exact:true}).waitFor({state:'visible'});
  assert.equal(await page.locator('.explore-brand .brand-wordmark').getAttribute('alt'),'Hatri');
  await page.getByRole('button',{name:'Aloo Paratha',exact:true}).click();
  await page.locator('#dtray[open]').waitFor({state:'visible'});
  await page.keyboard.press('Escape');
  await page.locator('#dtray[open]').waitFor({state:'detached'});
 }finally{await context?.close();await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});


test('Explore photo composer exports edits and posts mapped or custom dishes in Hindi',{timeout:60000},async()=>{
 const browser=await (process.env.HATRI_BROWSER==='webkit'?webkit:chromium).launch({headless:true,executablePath:process.env.HATRI_BROWSER_PATH||undefined});
 let server;
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const posted=[];let rejectFirst=true,releaseUpload,approval;
  const uploadGate=new Promise(resolve=>{releaseUpload=resolve;});
  const index=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const source=fs.readFileSync(path.join(__dirname,'../src/account/recipe-explore.js'),'utf8');
  const markup=index.match(/<main id="reels-page"[\s\S]*?<\/main>/)[0];
  server=http.createServer(async(req,res)=>{
   if(req.url==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(
     '<html lang="hi"><body data-v="reels">'+markup+
     '<script>window.MEALS=[["Aloo Paratha"]];window.HatriTranslation={lookup:()=>"आलू पराठा"}</script>'+
     '<script type="module" src="/explore.js"></script>');
   }else if(req.url==='/community-text.js'){
    res.writeHead(200,{'Content-Type':'text/javascript'}).end(fs.readFileSync(path.join(__dirname,'../src/account/community-text.js')));
   }else if(req.url==='/explore.js'){
    res.writeHead(200,{'Content-Type':'text/javascript'}).end(source.replace('https://hatri-api.kinjangid09.workers.dev/community/explore','/community/explore'));
   }else if(req.url.split('?')[0]==='/community/explore'){
    res.setHeader('Content-Type','application/json');
    if(req.method!=='POST'){
     const query=new URL(req.url,'http://localhost').searchParams;
     const mine=query.has('mine');
     if(query.has('review')){
      const id='00000000-0000-4000-8000-000000000007';
      if(req.headers.authorization!=='Bearer registered'){res.writeHead(403).end();return;}
      if(query.has('id')){
       if(query.get('id')!==id||query.get('revision')!=='4'){res.writeHead(409).end();return;}
       res.writeHead(200,{'Content-Type':'image/jpeg'}).end(photo);return;
      }
      res.end(JSON.stringify({item:approval?.id===id?null:{id,revision:4,recipeName:'Other dish',username:'second tester',caption:'Another account',tags:['rice']},next:null}));return;
     }
     const items=mine?[{id:'00000000-0000-4000-8000-000000000004',recipeName:'My dish',username:'cook',width:30,height:40,likes:0,liked:false,owner:true,mapped:false}]:[{id:'00000000-0000-4000-8000-000000000005',recipeName:'Community dish',username:'other',width:30,height:40,likes:0,liked:false,owner:false,mapped:false}];
     if(mine&&posted.length===2&&!approval)Object.assign(items[0],{reviewed:0,rehearsalRevision:3});
     res.end(JSON.stringify({items,next:null,canReview:mine&&!!approval}));return;
    }
    try{
     const chunks=[];
     for await(const chunk of req)chunks.push(chunk);
     if(req.headers['content-type']==='application/json'){
      approval=JSON.parse(Buffer.concat(chunks));res.end(JSON.stringify({reviewed:true}));return;
     }
     const form=await new Response(Buffer.concat(chunks),{headers:{'Content-Type':req.headers['content-type']}}).formData();
     const {cleanJPEG}=await import('../cloudflare/explore.mjs');
     if(rejectFirst){rejectFirst=false;await uploadGate;res.writeHead(503).end(JSON.stringify({error:'request_failed'}));return;}
     posted.push({details:JSON.parse(form.get('details')),photo:cleanJPEG(new Uint8Array(await form.get('photo').arrayBuffer()))});
     res.writeHead(201).end(JSON.stringify({id:'new-photo',pendingReview:posted.length===2}));
    }catch(error){res.writeHead(400).end(JSON.stringify({error:error.message}));}
   }else if(/^\/community\/explore\/[^/]+\/photo$/.test(req.url))res.writeHead(200,{'Content-Type':req.headers.authorization?'image/jpeg':'image/png'}).end(photo);
   else res.writeHead(404).end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  await page.route('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js',route=>route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:'export const getApp=()=>({});'}));
  await page.route('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js',route=>route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:
   'const account={isAnonymous:false,getIdToken:async()=>"registered"};export const getAuth=()=>({currentUser:account}),onAuthStateChanged=(auth,callback)=>callback(account);'}));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const open=page.locator('#reels-upload-open'),dialog=page.locator('.explore-dialog');
  const fixture={name:'food.png',mimeType:'image/png',buffer:photo};
  await page.locator('.explore-featured h3').filter({hasText:'Community dish'}).waitFor();
  await page.locator('#reels-mine').click();
  await page.locator('.explore-columns h3').filter({hasText:'My dish'}).waitFor();
  assert.equal(await page.locator('#reels-mine').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#reels-explore').getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('.explore-intro').isHidden(),true);
  assert.equal(await page.locator('.explore-featured .explore-card').count(),0);
  assert.equal(await page.getByRole('button',{name:'फ़ोटो की समीक्षा करें'}).count(),0);
  assert.equal(await page.locator('#explore-profile-name').count(),0);
  assert.equal(await page.locator('.explore-card').count(),1);
  await page.locator('#reels-explore').click();
  await page.locator('.explore-featured h3').filter({hasText:'Community dish'}).waitFor();
  assert.equal(await page.locator('.explore-columns h3').count(),0);
  assert.equal(await page.locator('.explore-intro').isVisible(),true);
  await open.click();
  assert.equal(await page.locator('#explore-camera-input').getAttribute('capture'),'environment');
  await page.locator('#explore-photo-input').setInputFiles(fixture);
  const canvas=dialog.locator('canvas');
  await canvas.waitFor();
  const recipe=dialog.locator('#explore-recipe-input');
  const initial=await canvas.evaluate(el=>el.toDataURL());
  await dialog.locator('#explore-crop').selectOption('1');
  await dialog.locator('#explore-filter').selectOption('mono');
  await dialog.getByRole('button',{name:'आगे',exact:true}).click();
  assert.equal(await dialog.getByRole('heading').textContent(),'हटरी पर पोस्ट करें');
  assert.notEqual(await canvas.evaluate(el=>el.toDataURL()),initial);
  await recipe.fill('आलू');
  await dialog.getByRole('button',{name:'आलू पराठा',exact:true}).click();
  await page.evaluate(()=>{
   window.termsCalls=0;
   window.HatriCommunityTermsHeader=()=>{window.termsCalls++;return {};};
  });
  await dialog.locator('#explore-caption').fill('20255');
  await dialog.locator('#explore-tags').fill('50147');
  await dialog.locator('.explore-submit').click();
  await dialog.locator('.explore-dialog-status').filter({hasText:'फ़ोन नंबर'}).waitFor();
  assert.equal(await dialog.locator('#explore-caption').inputValue(),'20255');
  await dialog.locator('#explore-caption').fill('घर का खाना');
  await dialog.locator('#explore-tags').fill('Chutiya1');
  await dialog.locator('.explore-submit').click();
  await dialog.locator('.explore-dialog-status').filter({hasText:'अनुचित भाषा'}).waitFor();
  assert.equal(await page.evaluate(()=>window.termsCalls),0);
  assert.equal(rejectFirst,true,'blocked metadata must not start an upload');
  await dialog.locator('#explore-tags').fill('#घर, Sunday');
  await dialog.getByRole('button',{name:'पोस्ट करें',exact:true}).click();
  const posting=dialog.locator('.explore-submit');
  try{
   await dialog.locator('.explore-submit-spinner').waitFor({state:'visible'});
   assert.equal(await posting.isDisabled(),true);
   assert.equal(await posting.getAttribute('aria-busy'),'true');
   assert.equal(await posting.textContent(),'पोस्ट हो रही है…');
  }finally{releaseUpload();}
  await dialog.locator('.explore-dialog-status').filter({hasText:'अनुरोध पूरा नहीं हुआ। फिर प्रयास करें।'}).waitFor();
  assert.equal(await posting.isEnabled(),true);
  assert.equal(await dialog.locator('.explore-submit-spinner').isHidden(),true);
  assert.equal(await dialog.locator('#explore-caption').inputValue(),'घर का खाना');
  assert.equal(await posted.length,0);
  await posting.click();
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual(posted[0].details,{dishName:'Aloo Paratha',mapped:true,caption:'घर का खाना',tags:['घर','Sunday']});
  assert.equal(posted[0].photo.width,30);assert.equal(posted[0].photo.height,30);
  await open.click();
  await page.locator('#explore-camera-input').setInputFiles(fixture);
  await dialog.getByRole('button',{name:'आगे',exact:true}).click();
  await recipe.fill('नई थाली');
  assert.equal(await dialog.locator('.explore-matches').getAttribute('translate'),'no');
  await dialog.getByRole('button',{name:/नई डिश इस्तेमाल करें/}).click();
  await dialog.getByRole('button',{name:'पोस्ट करें',exact:true}).click();
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual(posted[1].details,{dishName:'नई थाली',mapped:false,caption:'',tags:[]});
  assert.equal(posted[1].photo.width,30);assert.equal(posted[1].photo.height,40);
  await page.getByText('समीक्षा बाकी है',{exact:true}).waitFor();
  assert.equal(await page.locator('#reels-mine').getAttribute('aria-pressed'),'true');
  const approve=page.getByRole('button',{name:'टेस्ट फ़ीड के लिए मंज़ूर करें'});
  page.once('dialog',d=>d.dismiss());await approve.click();assert.equal(approval,undefined);
  page.once('dialog',d=>d.accept());await approve.click();
  await page.locator('.explore-featured h3').filter({hasText:'Community dish'}).waitFor();
  assert.deepEqual(approval,{action:'approveRehearsal',id:'00000000-0000-4000-8000-000000000004',revision:3});
  await page.locator('#reels-mine').click();
  await page.getByRole('button',{name:'फ़ोटो की समीक्षा करें'}).click();
  const review=page.getByRole('dialog',{name:'फ़ोटो की समीक्षा करें'});
  await review.getByText('Other dish').waitFor();
  await review.getByText('@second tester').waitFor();
  await review.getByText('Another account').waitFor();
  await review.getByText('#rice').waitFor();
  const publish=review.getByRole('button',{name:'टेस्ट फ़ीड के लिए मंज़ूर करें'});
  page.once('dialog',d=>d.dismiss());await publish.click();assert.equal(approval.revision,3);
  page.once('dialog',d=>d.accept());await publish.click();
  await review.getByText('कोई फ़ोटो समीक्षा के लिए बाकी नहीं है।').waitFor();
  assert.deepEqual(approval,{action:'approveRehearsal',id:'00000000-0000-4000-8000-000000000007',revision:4});
  await review.getByRole('button',{name:'बंद करें'}).click();
 }finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
});

test('native packaged preview exposes community deep links but denies unsupported-origin API access and retains guest cooking',{timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-native-browser-'));
 let server,browser;
 try{
  const dest=path.join(dir,'site');
  execFileSync(process.execPath,['scripts/stage-site.cjs',dest],{env:{...process.env,HATRI_RELEASE_MODE:'cloudflare',HATRI_R2_IMAGE_DELIVERY:'1',HATRI_NATIVE_PREVIEW:'1',HATRI_CATALOGUE_CDN_ORIGIN:'',HATRI_APP_CHECK_SITE_KEY:''},stdio:'pipe'});
  server=http.createServer((req,res)=>{
   const pathname=new URL(req.url,'http://localhost').pathname;
   const file=path.resolve(dest,pathname==='/'?'index.html':pathname.slice(1));
   if(!file.startsWith(dest+path.sep)){res.writeHead(403).end();return;}
   fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json'}[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
   });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await (process.env.HATRI_BROWSER==='webkit'?webkit:chromium).launch({headless:true,executablePath:process.env.HATRI_BROWSER_PATH||undefined});
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  await context.addInitScript(()=>{try{localStorage.setItem("hatri-welcome-v1","guest")}catch{}});
  let communityRequests=0,admissionRequests=0;
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>{
   if(route.request().url().includes('/community/'))communityRequests++;
   if(route.request().url().includes('/launch/status'))admissionRequests++;
   return route.abort();
  });
  const page=await context.newPage();
  await page.goto(origin+'/?reels=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.MFREADY===true&&typeof window.HatriLoadReels==='function'&&typeof window.HatriRefreshCommunity==='function');
  await page.locator('#startupLoader').waitFor({state:'hidden'});
  assert.equal(new URL(page.url()).searchParams.get('reels'),'1');
  assert.equal(await page.locator('body').getAttribute('data-v'),'reels');
  assert.deepEqual(await page.locator('.tabbar button').evaluateAll(els=>els.map(el=>el.dataset.view)),['recipes','reels','order','table']);
  assert.equal(await page.locator('#reels-title').textContent(),'Explore');
  const unavailable=page.getByText('Explore is temporarily unavailable. Please retry.',{exact:true});
  await unavailable.waitFor({state:'visible'});
  assert.equal(await page.locator('#reels-upload-open').isDisabled(),true);
  assert.equal(await page.evaluate(()=>window.HatriNativeCommunityReady),false);
  await page.locator('#reels-feed').getByRole('button',{name:'Retry',exact:true}).click();
  await unavailable.waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.HatriRefreshCommunity()),false,'a localhost package cannot gain native admission');
  assert.equal(await page.locator('#reels-upload-open').isDisabled(),true);
  // The guest may continue using ordinary cooking and see the comments section,
  // but the unsupported origin cannot fall back to legacy community storage.
  await page.locator('.tabbar button[data-view="recipes"]').click();
  assert.equal(new URL(page.url()).searchParams.has('reels'),false);
  assert.equal(await page.locator('body').getAttribute('data-v'),'recipes');
  await page.evaluate(()=>showDishDetails(document.body,MEALS.find(recipe=>recipe[0]==='Aloo Paratha')));
  await page.locator('#dtray[open]').waitFor();
  assert.ok(await page.locator('#dish-detail-body .steps li').count()>0);
  const comments=page.locator('#dtray[open] [data-recipe-comments]');
  await comments.waitFor({state:'attached'});
  const retry=comments.locator('[data-community-retry]');
  await retry.waitFor({state:'visible'});
  await retry.click();
  await retry.waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.HatriNativeCommunityReady),false);
  assert.equal(admissionRequests,0,'an unsupported origin cannot request native admission');
  assert.equal(communityRequests,0,'unadmitted guests cannot read or write community data');
 }finally{
  if(browser)await browser.close();
  if(server)await new Promise(resolve=>server.close(resolve));
  fs.rmSync(dir,{recursive:true,force:true});
 }
});

test('Android packaged guest UI keeps Explore, retries admission, and uses the native voice bridge',{timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-native-parity-'));
 let browser,context;
 try{
  execFileSync(process.execPath,['scripts/stage-site.cjs',dir],{env:{...process.env,HATRI_RELEASE_MODE:'cloudflare',HATRI_NATIVE_PREVIEW:'1',HATRI_R2_IMAGE_DELIVERY:'1',HATRI_CATALOGUE_CDN_ORIGIN:'',HATRI_APP_CHECK_SITE_KEY:''},stdio:'pipe'});
  browser=await (process.env.HATRI_BROWSER==='webkit'?webkit:chromium).launch({headless:true,executablePath:process.env.HATRI_BROWSER_PATH||undefined});
  context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  await context.addInitScript(()=>{
   window.Capacitor={isNativePlatform:()=>true,getPlatform:()=> 'android',Plugins:{HatriNative:{recognizeSpeech:async({language})=>{window.testSpeechLanguage=language;return {transcript:'Aloo Paratha'};}}}};
   localStorage.setItem('hatri-welcome-v1','guest');
  });
  await context.route('**/*',route=>route.abort());
  await context.route('https://android.hatri.app/**',async route=>{
   const u=new URL(route.request().url()),file=path.resolve(dir,u.pathname==='/'?'index.html':u.pathname.slice(1));
   if(!file.startsWith(dir+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
   return route.fulfill({path:file,contentType:{'.html':'text/html','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json'}[path.extname(file)]||'application/octet-stream'});
  });
  let ready=false,admissions=0,reads=0;
  const cors={'Access-Control-Allow-Origin':'https://android.hatri.app','Access-Control-Allow-Headers':'authorization, content-type, x-hatri-community-terms'};
  await context.route('https://hatri-api.kinjangid09.workers.dev/launch/status',route=>{
   admissions++;return route.fulfill({json:{enabled:{androidCommunity:ready}},headers:cors});
  });
  await context.route('https://hatri-api.kinjangid09.workers.dev/community/explore',route=>{
   reads++;return route.fulfill({json:{items:[],next:null},headers:cors});
  });
  const page=await context.newPage();page.setDefaultTimeout(20000);
  await page.goto('https://android.hatri.app/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.MFREADY===true&&typeof window.HatriRefreshCommunity==='function');
  await page.locator('#startupLoader').waitFor({state:'hidden'});
  assert.deepEqual(await page.locator('.tabbar button').evaluateAll(els=>els.map(el=>el.dataset.view)),['recipes','reels','order','table']);
  assert.equal(await page.locator('#hatriWelcomeApple').isVisible(),false);
  await page.locator('[data-rr-profile-open]').click();
  assert.equal(await page.locator('#rr-drawer-apple').isVisible(),false);
  await page.locator('.rr-drawer-close').click();
  await page.locator('#rrVoiceBtn').click();
  await page.waitForFunction(()=>document.getElementById('rq').value==='Aloo Paratha');
  assert.equal(await page.evaluate(()=>window.testSpeechLanguage),'en-IN');
  await page.locator("#rq").evaluate(el=>el.blur());
  await page.locator('.tabbar [data-view="reels"]').click();
  await page.getByText('Explore is temporarily unavailable. Please retry.',{exact:true}).waitFor();
  assert.equal(reads,0,'no Explore request before live admission');
  assert.equal(await page.locator('#reels-upload-open').isEnabled(),false);
  ready=true;
  await page.locator('#reels-feed button').filter({hasText:'Retry'}).click();
  const empty=page.getByText('No photos to show yet.',{exact:true});
  await empty.waitFor();
  assert.ok(admissions>=2&&reads>=1);
  const beforeRefresh=reads;
  await Promise.all([
   page.waitForResponse(r=>r.url().endsWith('/community/explore')&&r.request().method()==='GET'&&r.ok()),
   page.locator('#reels-feed button').filter({hasText:'Refresh'}).click()
  ]);
  await empty.waitFor();
  assert.ok(reads>beforeRefresh,'refresh must request the feed again');
  assert.equal(await page.locator('#reels-upload-open').isEnabled(),true);
 }finally{await context?.close();await browser?.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('phone reporting stays inside safe areas and rejected discussion drafts remain editable',{timeout:60000},async()=>{
 const browser=await (process.env.HATRI_BROWSER==='webkit'?webkit:chromium).launch({headless:true,executablePath:process.env.HATRI_BROWSER_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:393,height:852}});
  page.setDefaultTimeout(7000);
  const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  const markup=read('index.html').match(/<main id="reels-page"[\s\S]*?<\/main>/)[0];
  const id='00000000-0000-4000-8000-000000000005',reports=[],writes=[];
  const modules={
   '/auth.js':'',
   '/firebase-app.js':'export const getApp=()=>({});',
   '/firebase-auth.js':'const account={uid:"cook",getIdToken:async()=>"test"};export const getAuth=()=>({currentUser:account}),onAuthStateChanged=(auth,callback)=>callback(account);',
   '/firebase-firestore.js':'export const getFirestore=()=>({}),collection=0,doc=0,addDoc=0,setDoc=0,deleteDoc=0,getDoc=0,updateDoc=0,getCountFromServer=0,onSnapshot=0,query=0,orderBy=0,limit=0,serverTimestamp=0;',
   '/community-text.js':read('src/account/community-text.js'),
   '/explore.js':read('src/account/recipe-explore.js'),
   '/comments.js':read('src/account/recipe-comments.js')
  };
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),file=url.pathname.replace('/firebasejs/13.4.0/','/');
   const headers={'Access-Control-Allow-Origin':'https://hatri.app','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
   if(Object.hasOwn(modules,file))return route.fulfill({headers,contentType:'text/javascript',body:modules[file]});
   if(file==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><meta name="hatri-discussions-backend" content="d1-v1"><style>:root{--safe-top:59px}</style><body data-v="reels">'+markup+'<script type="module" src="/explore.js"></script>'});
   if(file==='/discussion')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><meta name="hatri-discussions-backend" content="d1-v1"><body><section data-recipe-comments="Dal"></section><script type="module" src="/comments.js"></script>'});
   if(file==='/community/explore'){
    if(req.method()==='POST'){reports.push(req.postDataJSON());return route.fulfill({headers,json:{reported:true}});}
    return route.fulfill({headers,json:{items:[{id,recipeName:'Dal',username:'Other',width:30,height:40,likes:0,liked:false,owner:false,mapped:false}],next:null}});
   }
   if(file==='/community/comments'){
    if(req.method()==='POST'){
     const body=req.postDataJSON();writes.push(body);
     if(body.text==='Nice dish')return route.fulfill({headers,json:{id:body.id}});
     if(body.text==='server phone')return route.fulfill({headers,status:400,json:{error:'community_text_rejected',reason:'phone'}});
     if(body.text==='offline')return route.abort('failed');
     if(body.text==='service unavailable')return route.fulfill({headers,status:503,json:{error:'discussion_unavailable'}});
     return route.fulfill({headers,status:400,json:{error:'community_text_rejected'}});
    }
    const item={id,parentId:null,text:'Dal',createdAt:100,editedAt:null,mine:true,liked:false,reported:false,likes:0,replies:0};
    return route.fulfill({headers,json:{items:url.searchParams.has('parent')?[]:[item],next:null}});
   }
   return route.abort();
  });
  await page.goto('https://hatri.app/');
  const picker=page.getByRole('dialog',{name:'Why are you reporting this?'});
  for(const height of [852,320]){
   await page.setViewportSize({width:393,height});
   await page.locator('.explore-options summary').first().click();
   await page.getByRole('button',{name:'Report',exact:true}).click();
   await picker.waitFor();
   const box=await picker.boundingBox();
   assert.ok(box.y>=59&&box.y+box.height<=height-15);
   assert.ok(Math.abs(box.x+box.width/2-393/2)<2);
   if(height===852)assert.ok(Math.abs(box.y+box.height/2-(height+59)/2)<2);
   assert.equal(await picker.getByRole('button').count(),6);
   const sent=height===320?page.waitForResponse(r=>r.url().endsWith('/community/explore')&&r.request().method()==='POST'):null;
   await picker.getByRole('button',{name:height===852?'Cancel':'Other',exact:true}).click();
   if(sent)await sent;
   await picker.waitFor({state:'hidden'});
   if(height===852)assert.equal(reports.length,0);
  }
  assert.deepEqual(reports,[{action:'report',id,reason:'other'}]);
  // The short viewport above is only for the report-picker geometry check.
  await page.setViewportSize({width:393,height:852});
  await page.goto('https://hatri.app/discussion');
  const notice=page.locator('.dish-comment-notice');
  async function submit(form,text,expected){
   const input=page.locator(form+' textarea');
   await input.fill(text);
   await notice.evaluate(node=>{window.hatriNoticeUpdated=false;const observer=new MutationObserver(()=>{window.hatriNoticeUpdated=true;observer.disconnect();});observer.observe(node,{childList:true,characterData:true,subtree:true});});
   await page.locator(form+' button[type=submit]').click();
   // A previous submission can leave the same notice visible. Wait for the
   // current submission to finish, including the adapter's 10s abort deadline.
   await page.waitForFunction(()=>window.hatriNoticeUpdated===true,undefined,{timeout:15000});
   await notice.filter({hasText:expected}).waitFor({timeout:15000});
   await page.waitForFunction(selector=>{const form=document.querySelector(selector);return form&&!form.dataset.busy&&!form.querySelector('button[type=submit]').disabled;},form,{timeout:15000});
   assert.equal(await input.inputValue(),text);
   assert.ok(await input.isEditable());
  }
  await page.evaluate(()=>{
   window.termsCalls=0;
   window.HatriCommunityTermsHeader=()=>{
    if(++window.termsCalls===1)throw Error('community_terms_required');
    return {};
   };
  });
  const terms=()=>page.evaluate(()=>window.termsCalls);
  await submit('.dish-comment-compose','Chutiya1','inappropriate language');
  await submit('.dish-comment-compose','2025550147','phone number');
  await submit('.dish-comment-compose','Fuck','inappropriate language');
  assert.equal(await terms(),0);
  assert.equal(writes.length,0);
  await submit('.dish-comment-compose','Nice dish','Accept the community rules');
  assert.equal(await terms(),1);assert.equal(writes.length,0);
  await page.locator('.dish-comment-compose button[type=submit]').click();
  await page.waitForFunction(()=>document.querySelector('.dish-comment-compose textarea').value==='');
  assert.equal(writes.length,1);assert.equal(writes[0].text,'Nice dish');
  await submit('.dish-comment-compose','server phone','phone number');
  await submit('.dish-comment-compose','test draft','inappropriate language');
  await submit('.dish-comment-compose','service unavailable','Check your connection');
  assert.equal(writes.at(-1).text,'service unavailable');
  await submit('.dish-comment-compose','offline','Check your connection');
  assert.equal(writes.at(-1).text,'offline');
  await page.locator('.dish-comment-reply-action').first().click();
  const beforeReply=await terms();
  await submit('.dish-comment-compose','+91 00000 00000','phone number');
  assert.equal(await terms(),beforeReply);
  assert.equal(writes.at(-1).text,'offline');
  await submit('.dish-comment-compose','test reply','inappropriate language');
  assert.equal(writes.at(-1).parent,id);
  await page.locator('.dish-comment-options summary').first().click();
  await page.locator('.dish-comment-edit-action').first().click();
  await submit('.dish-comment-edit','offline','Check your connection');
  await page.evaluate(()=>document.documentElement.lang='hi');
  const beforeEdit=await terms();
  await submit('.dish-comment-edit','चू.ति.या','अनुचित भाषा');
  await submit('.dish-comment-edit','२०२-५५५-०१४७','फ़ोन नंबर');
  assert.equal(await terms(),beforeEdit);
  assert.equal(writes.at(-1).text,'offline');
  await submit('.dish-comment-edit','test edit','अनुचित भाषा');
  assert.equal(writes.at(-1).action,'edit');
 }finally{await browser.close();}
});
