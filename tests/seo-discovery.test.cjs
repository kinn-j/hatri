const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {generateSeo}=require('../scripts/generate-seo.cjs');
test('SEO pages have public canonical URLs and do not overwrite the app',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-seo-'));
 try {
  fs.writeFileSync(path.join(dir,'index.html'),'existing app');
  generateSeo(dir);
  assert.equal(fs.readFileSync(path.join(dir,'index.html'),'utf8'),'existing app');
  const sitemap=fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8');
  for(const slug of ['indian-meal-planner','indian-meal-planner-with-ingredients','about-hatri','what-to-cook-today','recipe-finder','hi']){
   const html=fs.readFileSync(path.join(dir,slug,'index.html'),'utf8');
   const url='https://hatri.app/'+slug+'/';
   assert.ok(sitemap.includes('<loc>'+url+'</loc>'));
   assert.ok(html.includes('rel="canonical" href="'+url+'"'));
   assert.ok(html.includes('href="/"'));
   assert.ok(!html.includes('<script'));
  }
  assert.match(fs.readFileSync(path.join(dir,'indian-meal-planner-with-ingredients','index.html'),'utf8'),/<title>Indian meal planner with ingredients \| Hatri<\/title>/);
  assert.match(fs.readFileSync(path.join(dir,'hi','index.html'),'utf8'),/<html lang="hi">/);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
