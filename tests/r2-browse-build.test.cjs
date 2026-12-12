const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const os=require('node:os');
const path=require('node:path');
test('R2-only release uses content-versioned browse and bounded detail URLs',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-browse-'));
 try{
  execFileSync(process.execPath,['scripts/stage-site.cjs',dir],{env:{...process.env,HATRI_R2_IMAGE_DELIVERY:'1',HATRI_CATALOGUE_CDN_ORIGIN:''},stdio:'pipe'});
  const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
  const origin='https://hatri-catalogue-images.kinjangid09.workers.dev/';
  // Evaluate the complete generated image helper block, including the
  // real reviewed revision map; do not substitute a mock revision helper.
  const start=html.indexOf('var HATRI_IMAGE_REVISIONS=');
  const end=html.indexOf('\n// Most bundled photos',start);
  assert.ok(start>=0&&end>start,'generated image helper block exists');
  const code=html.slice(start,end);
  const warmURLCode=html.slice(html.indexOf('function shuffleBrowsePhotoURL('),html.indexOf('function rollSuggestions('));
  const {photoSrc,recipeImage:render,shuffleBrowsePhotoURL:warmURL}=new Function('dishPhotoRevisions','escapeHTML','HATRI_PROGRESSIVE_BROWSE',code+warmURLCode+';return {photoSrc,recipeImage,shuffleBrowsePhotoURL};')({},x=>x,true);
  const row=require('../cloudflare/catalogue-archive.json').images.find(r=>r.path==='images/aam-panna.webp');
  assert.ok(row,'real archived recipe exists');
  const base=origin+row.path+'?v=38&rev='+row.sha256+'-v1';
  assert.equal(photoSrc(row.path),base);
  assert.ok(render(row.path).includes("src='"+base+"&thumb=1'"));
  assert.ok(render(row.path,true).includes("src='"+base+"&thumb=2'"));
  assert.ok(!render(row.path,true).includes('thumb=1'));
  assert.ok(render('images/test.webp').includes(origin+'images/test.webp?v=38&thumb=1'));
  assert.ok(render('images/test.webp',true).includes(origin+'images/test.webp?v=38&thumb=2'));
  assert.ok(!render('images/test.webp').includes('rev='));
  assert.equal(photoSrc('personal-id'),'/_blob/personal-id');
  assert.ok(!render('personal-id',true).includes('thumb='));
  assert.ok(!render('personal-id').includes('thumb='));
  for(const id of [row.path,'images/test.webp','personal-id']){
    assert.ok(render(id).includes("src='"+warmURL(id)+"'"),'warm and rendered requests must use the same cache key');
  }
  assert.equal(warmURL(undefined),'');
  assert.ok(html.includes('preview=""'));
  const photoStyle=html.match(/<style id="hatri-photographic-first-paint">([\s\S]*?)<\/style>/);
  assert.ok(photoStyle,'production photographic layout rules exist');
  assert.doesNotMatch(photoStyle[1],/content-visibility\s*:\s*auto/,'no skipped flex-card layout');
  assert.match(photoStyle[1],/\.tgrid>\.tile\[data-recipe\]>summary\{width:100%;align-self:stretch\}/);
  assert.match(photoStyle[1],/\.tgrid>\.tile\[data-recipe\]>summary>\.ti\{width:100%;min-width:0\}/);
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
  const tile=renderCategory("data-crs='meal'","🍛","Meals","79 dishes",false,["#aaa","#bbb"],row.path);
  assert.match(tile,/photo-backed/);
  assert.ok(tile.includes(base+'&thumb=1'));
  assert.doesNotMatch(tile,/🍛|linear-gradient/);

  const sourceCache=fs.readFileSync('sw.js','utf8').match(/const CACHE = '(hatri-v[1-9]\d*)-catalogue-delivery';/);
  assert.ok(sourceCache,'source worker defines the release version');
  assert.ok(fs.readFileSync(path.join(dir,'sw.js'),'utf8').includes("const CACHE = '"+sourceCache[1]+"-catalogue-only';"));
  assert.deepEqual(fs.readdirSync(path.join(dir,'images')).filter(x=>/\.(webp|png|jpg|jpeg|avif)$/i.test(x)),[]);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('next roll retains all eligible dishes and meals, warms only actual first photos and consumes the prepared order',()=>{
  const vm=require('node:vm');
  const html=fs.readFileSync('index.html','utf8');
  const dishes=Array.from({length:30},(_,i)=>({n:'dish-'+i}));
  const meals=Array.from({length:10},(_,i)=>({key:'meal-'+i,items:dishes.slice(i,i+6)}));
  let snapshot={dishes,meals},renderCalls=0,scrollCalls=0,scheduled=0;
  const context=vm.createContext({
    HATRI_PROGRESSIVE_BROWSE:true,MEAL_BATCH:9,DISH_BATCH:24,
    browseSuggestions:()=>snapshot,renderResults:skip=>{assert.equal(skip,true);renderCalls++},
    $:()=>({scrollIntoView:()=>scrollCalls++}),schedulePhotoWarmup:()=>scheduled++,
  });
  vm.runInContext(html.slice(html.indexOf('function shuffleDishes('),html.indexOf('function isLong(')),context);
  context.lastShuffleFirst=dishes[0].n;
  context.lastMealShuffleFirst=meals[0].key;
  // This RNG would leave the first card unchanged without the repeat guard.
  const plan=context.prepareShufflePlan(snapshot,()=>0.999);
  assert.notEqual(plan.dishes[0].n,dishes[0].n);
  assert.notEqual(plan.meals[0].key,meals[0].key);
  assert.equal(new Set(plan.dishes).size,dishes.length);
  assert.equal(new Set(plan.meals).size,meals.length);
  assert.ok(plan.meals.every(meal=>meals.includes(meal)));
  assert.deepEqual(Array.from(context.shufflePhotoCandidates(plan,d=>d.n)),plan.meals[0].items.map(d=>d.n));
  assert.deepEqual(Array.from(context.shufflePhotoCandidates({...plan,meals:[]},d=>d.n)),Array.from(plan.dishes.slice(0,6),d=>d.n));
  assert.equal(context.shufflePhotoCandidates(plan,()=> 'shared').length,1);
  context.shuffleWarmSnapshot=snapshot;
  context.nextShufflePlan=plan;
  context.rollSuggestions();
  assert.deepEqual(Array.from(context.shuffledSuggestions(dishes),d=>d.n),Array.from(plan.dishes,d=>d.n));
  assert.deepEqual(Array.from(context.shuffledMeals(meals),m=>m.key),Array.from(plan.meals,m=>m.key));
  assert.equal(context.nextShufflePlan,null);
  assert.equal(context.dishPageLimit,24);
  assert.equal(context.mealPageLimit,9);
  assert.deepEqual([renderCalls,scrollCalls,scheduled],[1,1,1]);
  // A stale warm plan is never used after a filter/catalogue change.
  snapshot={dishes:dishes.slice(10),meals:[]};
  context.shuffleWarmSnapshot=snapshot;
  context.nextShufflePlan=plan;
  context.rollSuggestions();
  assert.equal(context.shuffleOrder.length,20);
  assert.ok(context.shuffleOrder.every(n=>snapshot.dishes.some(d=>d.n===n)));
  assert.equal(context.mealShuffleOrder.length,0);
});
test('shuffle warmup respects shared two-request budget and stops on search',()=>{
  const vm=require('node:vm');
  const html=fs.readFileSync('index.html','utf8');
  const code=html.slice(html.indexOf('var photoWarmFrame=0,'),html.indexOf('function photoPrefetchPolicy('));
  const photos=[],snapshot={dishes:[],meals:[]};
  const plan={snapshot,urls:['one','two','three'],cursor:0,images:[]};
  let searching=false,scheduled=0;
  class FakeImage{set src(url){photos.push(url)}}
  const ctx=vm.createContext({Set,Image:FakeImage,shuffleWarmSnapshot:snapshot,nextShufflePlan:plan,
    document:{body:{dataset:{v:'recipes'},classList:{contains:()=>searching}},querySelector:()=>null},
    schedulePhotoWarmup:()=>scheduled++});
  vm.runInContext(code,ctx);
  assert.equal(ctx.warmNextShuffle(2),0);
  assert.deepEqual(photos,['one','two']);
  assert.equal(ctx.shuffleWarmInFlight.size,2);
  plan.images[0].onload({currentTarget:plan.images[0]});
  assert.equal(ctx.shuffleWarmInFlight.size,1);
  assert.equal(scheduled,1);
  searching=true;
  assert.equal(ctx.warmNextShuffle(1),1);
  assert.deepEqual(photos,['one','two']);
  searching=false;
  assert.equal(ctx.warmNextShuffle(1),0);
  assert.deepEqual(photos,['one','two','three']);
  assert.equal(ctx.warmNextShuffle(1),1);
});
