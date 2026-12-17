const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const ctx={HATRI_HINDI_CATALOG:{titles:{},amounts:{},steps:{},ingredients:{},interfaceText:{}}};
ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(read('src/catalogue/cafe-recipes.js'),ctx);
vm.runInContext(read('src/i18n/recipe-pantry-hindi.js'),ctx);
vm.runInContext(read('src/i18n/cafe-recipes-hindi.js'),ctx);
const recipes=vm.runInContext('CAFE_RECIPES',ctx);
const hindi=vm.runInContext('CAFE_HINDI_ROWS',ctx);
const pantry=vm.runInContext('CAFE_PANTRY',ctx);
const sandwiches=vm.runInContext('CAFE_SANDWICHES',ctx);
const pack=ctx.HATRI_HINDI_CATALOG;

test('exactly 50 distinct, measured vegetarian café recipes have complete methods',()=>{
 assert.equal(recipes.length,50);
 assert.equal(new Set(recipes.map(r=>r.name)).size,50);
 const groups=recipes.reduce((acc,r)=>(acc[r.course]=(acc[r.course]||0)+1,acc),{});
 assert.deepEqual(groups,{Snack:18,Side:8,Drink:16,Baked:8});
 for(const recipe of recipes){
  assert.ok(recipe.prep>=0&&recipe.cook>=0&&recipe.serves>0,recipe.name);
  assert.ok(recipe.pantry.length>=3,recipe.name);
  assert.equal(recipe.pantry.length,recipe.amounts.en.length,recipe.name);
  assert.equal(recipe.steps.en.length,4,recipe.name);
  assert.ok(recipe.steps.en.every(step=>step.length>35),recipe.name);
  assert.ok(!recipe.pantry.some(id=>id.endsWith('?')),recipe.name);
  if(recipe.course==='Baked')assert.equal(recipe.appliances,undefined,
    `${recipe.name} needs an oven and must not appear in Hostel Mode`);
 }
});

test('all café dishes and new ingredients have unique dedicated WebP files',()=>{
 const seen=new Set();
 for(const recipe of recipes){
  assert.ok(!seen.has(recipe.photo),recipe.name);seen.add(recipe.photo);
  const file=path.join(root,'images',recipe.photo);
  assert.ok(fs.existsSync(file),file);
  const data=fs.readFileSync(file);
  assert.equal(data.toString('ascii',0,4),'RIFF',recipe.name);
  assert.equal(data.toString('ascii',8,12),'WEBP',recipe.name);
  assert.ok(data.length>12000,recipe.name);
 }
 for(const [,name,photo] of pantry)assert.ok(fs.existsSync(path.join(root,photo)),name);
});

test('every recipe has packaged Hindi name, ingredient measures and all four method steps',()=>{
 assert.equal(hindi.length,recipes.length);
 assert.doesNotMatch(read('src/catalogue/cafe-recipes.js'),/\p{Script=Devanagari}/u);
 for(const recipe of recipes){
  assert.match(pack.titles[recipe.name]||'',/\p{Script=Devanagari}/u,recipe.name);
  for(const amount of recipe.amounts.en)assert.match(pack.amounts[amount]||'',/\p{Script=Devanagari}/u,recipe.name+' '+amount);
  for(const step of recipe.steps.en)assert.match(pack.steps[step]||'',/\p{Script=Devanagari}/u,recipe.name+' '+step);
 }
 for(const [,label] of pantry)assert.match(pack.ingredients[label]||'',/\p{Script=Devanagari}/u,label);
});

test('the Indian café sandwiches have dedicated photos and measured bilingual recipes',()=>{
 const seen=new Set(recipes.map(recipe=>recipe.name));
 assert.equal(sandwiches.length,19);
 assert.equal(sandwiches.filter(recipe=>recipe.nonveg).length,3);
 const photos=JSON.parse(read('images/photos.json'));
 for(const recipe of sandwiches){
  assert.ok(!seen.has(recipe.name),recipe.name);
  seen.add(recipe.name);
  assert.equal(recipe.course,'Snack');
  assert.equal(recipe.pantry.length,recipe.amounts.en.length,recipe.name);
  assert.ok(recipe.steps.en.length>=3,recipe.name);
  assert.match(pack.titles[recipe.name],/\p{Script=Devanagari}/u);
  for(const amount of recipe.amounts.en) assert.match(pack.amounts[amount],/\p{Script=Devanagari}/u);
  for(const step of recipe.steps.en) assert.match(pack.steps[step],/\p{Script=Devanagari}/u);
  assert.equal(photos[recipe.photo.slice(0,-5)],recipe.photo);
  const data=fs.readFileSync(path.join(root,'images',recipe.photo));
  assert.equal(data.toString('ascii',0,4),'RIFF');
  assert.equal(data.toString('ascii',8,12),'WEBP');
 }
});

test('app, offline shell and deployment stage all include café recipes and photos',()=>{
 assert.match(read('index.html'),/<script src="\.\/src\/catalogue\/cafe-recipes\.js"><\/script>/);
 assert.match(read('index.html'),/regionalFlatbreads,cafeRecipes/);
 assert.match(read('sw.js'),/'\.\/src\/catalogue\/cafe-recipes\.js'/);
 assert.match(read('sw.js'),/'\.\/src\/i18n\/cafe-recipes-hindi\.js'/);
 assert.match(read('scripts/stage-site.cjs'),/copyMedia\(directory\)/);
});
