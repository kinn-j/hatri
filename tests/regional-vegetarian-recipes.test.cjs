const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const context={};
vm.runInNewContext(fs.readFileSync(path.join(root,'src/catalogue/regional-vegetarian-recipes.js'),'utf8')+';this.recipes=REGIONAL_VEGETARIAN_RECIPES;',context);

test('regional vegetarian batch has 50 distinct complete eggless recipes',()=>{
  const {recipes}=context;
  assert.equal(recipes.length,50);
  assert.equal(new Set(recipes.map(recipe=>recipe.name)).size,50);
  for(const recipe of recipes){
    assert.equal(recipe.nonveg,undefined,recipe.name);
    assert.ok(recipe.region&&recipe.course&&recipe.serves>0,recipe.name);
    assert.equal(recipe.pantry.length,recipe.amounts.en.length,recipe.name);
    assert.equal(recipe.steps.en.length,4,recipe.name);
    assert.ok(recipe.steps.en.every(step=>step.length>35),recipe.name);
    assert.ok(recipe.photo.endsWith('.webp'),recipe.name);
  }
});

test('regional vegetarian batch has packaged photos and Hindi labels',()=>{
  const hindi={REGIONAL_VEGETARIAN_RECIPES:context.recipes};
  vm.runInNewContext(fs.readFileSync(path.join(root,'src/i18n/hindi-catalog.js'),'utf8'),hindi);
  vm.runInNewContext(fs.readFileSync(path.join(root,'src/i18n/regional-vegetarian-hindi.js'),'utf8'),hindi);
  const archive=JSON.parse(fs.readFileSync(path.join(root,'cloudflare/catalogue-archive.json'),'utf8'));
  const archived=new Set(archive.images.map(row=>row.path));
  for(const recipe of context.recipes){
    const file=path.join(root,'images',recipe.photo);
    if(fs.existsSync(file)){
      const data=fs.readFileSync(file);
      assert.equal(data.toString('ascii',0,4),'RIFF',recipe.name);
      assert.equal(data.toString('ascii',8,12),'WEBP',recipe.name);
    }else assert.ok(archived.has(`images/${recipe.photo}`),recipe.name);
    assert.match(hindi.HATRI_HINDI_CATALOG.titles[recipe.name]||'',/\p{Script=Devanagari}/u,recipe.name);
  }
});

test('regional vegetarian module is wired into the live and offline shells',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  assert.match(html,/regional-vegetarian-recipes\.js/);
  assert.match(html,/regional-vegetarian-hindi\.js/);
  assert.match(sw,/'\.\/src\/catalogue\/regional-vegetarian-recipes\.js'/);
  assert.match(sw,/'\.\/src\/i18n\/regional-vegetarian-hindi\.js'/);
});
