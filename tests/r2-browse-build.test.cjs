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
  assert.ok(html.includes('MEAL_BATCH=6'));
  assert.ok(html.includes('DISH_BATCH=18'));
  assert.ok(html.includes('"images/kheer-kadam.webp":"images/kheer-kadam.png"'));
  assert.ok(html.includes('"images/kesar-rajbhog.webp":"images/kesar-rajbhog.png"'));
  assert.ok(!fs.readFileSync(path.join(dir,'sw.js'),'utf8').includes(', MEAL_PREVIEW, NORTH_INDIA_MEAL_PREVIEW];'));
  assert.ok(html.includes('content-visibility:auto'));
  assert.ok(fs.readFileSync(path.join(dir,'sw.js'),'utf8').includes('hatri-v155-catalogue-only'));
  assert.deepEqual(fs.readdirSync(path.join(dir,'images')).filter(x=>/\.(webp|png|jpg|jpeg|avif)$/i.test(x)),[]);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
