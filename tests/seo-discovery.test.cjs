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
   // Static discovery content must not require JavaScript. The only allowed
   // executable entry is the exact same-origin, deferred consent controller.
   const scripts=[...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi)].map(m=>m[0]);
   assert.equal(scripts.length,1,'only the consent-gated analytics asset is allowed');
   assert.match(scripts[0],/^<script defer src="\/analytics\.js"(?: data-(?:message|allow|decline|privacy|preferences)="[^"]*")*><\/script>$/);
   const staticHtml=html.replace(scripts[0],'');
   assert.doesNotMatch(staticHtml,/<script\b|\son[a-z]+\s*=|javascript:/i);
   assert.match(staticHtml,/<main><h1>[^<]+<\/h1><p>[^<]+<\/p>/);
   assert.match(staticHtml,/<meta name="description" content="[^"]+">/);
   assert.ok(staticHtml.includes('href="/"'));
   assert.doesNotMatch(staticHtml,/googletagmanager\.com|google-analytics\.com|analytics\.google\.com/i);
  }
  assert.match(fs.readFileSync(path.join(dir,'indian-meal-planner-with-ingredients','index.html'),'utf8'),/<title>Indian meal planner with ingredients \| Hatri<\/title>/);
  assert.match(fs.readFileSync(path.join(dir,'hi','index.html'),'utf8'),/<html lang="hi">/);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
