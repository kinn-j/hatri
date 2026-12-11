const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const os=require('node:os');
const path=require('node:path');
test('R2-only release uses thumbnail browse URLs and retains detail originals',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-browse-'));
 try{
  execFileSync(process.execPath,['scripts/stage-site.cjs',dir],{env:{...process.env,HATRI_R2_IMAGE_DELIVERY:'1'},stdio:'pipe'});
  const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
  const origin='https://hatri-catalogue-images.kinjangid09.workers.dev/';
  const code=html.match(/function photoSrc\(id\)\{[^\n]+\}\nfunction recipeImage\(id,eager\)\{[^\n]+\}/)[0];
  const render=new Function('dishPhotoRevisions','escapeHTML',code+';return recipeImage;',)({},x=>x);
  assert.ok(render('images/test.webp').includes(origin+'images/test.webp?v=38&thumb=1'));
  assert.ok(render('images/test.webp',true).includes(origin+'images/test.webp?v=38'));
  assert.ok(!render('images/test.webp',true).includes('thumb=1'));
  assert.ok(!render('personal-id').includes('thumb=1'));
  assert.ok(html.includes('preview=""'));
  assert.ok(html.includes('content-visibility:auto'));
  assert.ok(html.includes('HATRI_PROGRESSIVE_BROWSE=true,MEAL_BATCH=9'));
  assert.ok(html.includes('DISH_BATCH=24,dishPageKey'));
  assert.ok(html.includes('hatri-photographic-first-paint'));
  // Exercise the real render function before the later scheduler script is
  // evaluated. Production first render must not depend on that script.
  const renderCode=html.slice(html.indexOf('var renderedHTML=new WeakMap();'),html.indexOf('function renderKey('));
  const element={},template={content:{}};
  let renders=0;
  const renderEarly=new Function('document','syncRenderedChildren',renderCode+';return renderHTML;')({createElement:()=>template},()=>renders++);
  renderEarly(element,'first');
  assert.equal(renders,1);
  assert.equal(template.innerHTML,'first');
  // Warmup should still be called once the later script is available.
  let warmed=0;
  const renderLate=new Function('document','syncRenderedChildren','schedulePhotoWarmup',renderCode+';return renderHTML;')({createElement:()=>template},()=>{},()=>warmed++);
  renderLate(element,'second');
  assert.equal(warmed,1);

  assert.ok(html.includes('.recipe-photo-fallback,.meal-preview-fallback{display:none!important}'));
  const policy=html.match(/function photoPrefetchPolicy\(connection\)\{[\s\S]*?\n\}/)[0];
  const limit=new Function(policy+';return photoPrefetchPolicy;')();
  assert.equal(limit({saveData:true,effectiveType:'4g'}),0);
  assert.equal(limit({effectiveType:'3g'}),0);
  assert.equal(limit({effectiveType:'4g'}),2);
  assert.equal(limit(undefined),2);
  const category=html.slice(html.indexOf('function slTile('),html.indexOf('function slRow('));
  const renderCategory=new Function('HATRI_PROGRESSIVE_BROWSE','recipeImage','escapeHTML',category+';return slTile;')(true,render,x=>x);
  const tile=renderCategory("data-crs='meal'","🍛","Meals","79 dishes",false,["#aaa","#bbb"],"images/test.webp");
  assert.match(tile,/photo-backed/);
  assert.ok(tile.includes(origin+'images/test.webp?v=38&thumb=1'));
  assert.doesNotMatch(tile,/🍛|linear-gradient/);

  assert.ok(fs.readFileSync(path.join(dir,'sw.js'),'utf8').includes('hatri-v156-catalogue-only'));
  assert.deepEqual(fs.readdirSync(path.join(dir,'images')).filter(x=>/\.(webp|png|jpg|jpeg|avif)$/i.test(x)),[]);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
