const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const ctx={HATRI_HINDI_CATALOG:{titles:{},amounts:{},steps:{},interfaceText:{}}};
ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(read('src/catalogue/indian-flatbreads.js'),ctx);
vm.runInContext(read('src/i18n/indian-flatbreads-hindi.js'),ctx);
const rows=vm.runInContext('INDIAN_FLATBREAD_ROWS',ctx);
const recipes=vm.runInContext('INDIAN_FLATBREAD_RECIPES',ctx);
const pack=ctx.HATRI_HINDI_CATALOG;

test('fifty distinct vegetarian Indian flatbreads have separate measured ingredient lines and cooking methods',()=>{
 assert.equal(rows.length,50);assert.equal(recipes.length,50);
 assert.equal(new Set(recipes.map(r=>r.name)).size,50);
 for(const r of recipes){assert.equal(r.course,'Bread');assert.ok(r.pantry.length>=2);
  assert.equal(r.amounts.en.length,r.pantry.length,r.name);assert.ok(r.steps.en.length>=3,r.name);
  assert.ok(r.steps.en.every(x=>x.length>20),r.name);
 }
});
test('each new dish has a dedicated bundled WebP image',()=>{
 const photoNames=new Set();
 for(const r of recipes){assert.ok(!photoNames.has(r.photo));photoNames.add(r.photo);
  const file=path.join(root,'images',r.photo);assert.ok(fs.existsSync(file),r.name);
  const data=fs.readFileSync(file);assert.equal(data.toString('ascii',0,4),'RIFF',r.name);
  assert.equal(data.toString('ascii',8,12),'WEBP',r.name);assert.ok(data.length>12000,r.name);
 }
});
test('all Hindi names, ingredient quantities, directions and PWA script references exist',()=>{
 for(const r of recipes){assert.match(pack.titles[r.name]||'',/[\u0900-\u097F]/u,r.name);
  for(const line of r.amounts.en)assert.match(pack.amounts[line]||'',/[\u0900-\u097F]/u,`${r.name} ${line}`);
  for(const line of r.steps.en)assert.match(pack.steps[line]||'',/[\u0900-\u097F]/u,`${r.name} ${line}`);
 }
 assert.match(read('index.html'),/regionalNoCook,regionalFlatbreads/);
 assert.match(read('sw.js'),/'\.\/src\/i18n\/indian-flatbreads-hindi\.js'/);
});
