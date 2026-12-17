const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const context={};
vm.runInNewContext(fs.readFileSync(path.join(root,'src/catalogue/south-indian-recipes.js'),'utf8')+';this.recipes=SOUTH_INDIAN_RECIPES;this.pantry=SOUTH_INDIAN_PANTRY;',context);

test('new South Indian catalogue has 27 distinct vegetarian recipes',()=>{
  const {recipes}=context;
  assert.equal(recipes.length,27);
  assert.equal(new Set(recipes.map(recipe=>recipe.name)).size,27);
  for(const recipe of recipes){
    assert.equal(recipe.nonveg,undefined,recipe.name);
    assert.ok(recipe.pantry.length>=3,recipe.name);
    assert.equal(recipe.pantry.length,recipe.amounts.en.length,recipe.name);
    assert.equal(recipe.steps.en.length,4,recipe.name);
    assert.ok(recipe.steps.en.every(step=>step.length>35),recipe.name);
    assert.ok(recipe.photo.endsWith('.webp'),recipe.name);
  }
});

test('new South Indian recipes have real WebP photos and pantry mappings',()=>{
  const source=fs.readFileSync(path.join(root,'src/ui/ingredient-images.js'),'utf8');
  for(const recipe of context.recipes){
    const file=path.join(root,'images',recipe.photo);
    assert.ok(fs.existsSync(file),recipe.name);
    const data=fs.readFileSync(file);
    assert.equal(data.toString('ascii',0,4),'RIFF',recipe.name);
    assert.equal(data.toString('ascii',8,12),'WEBP',recipe.name);
  }
  for(const [id] of context.pantry)assert.match(source,new RegExp('\\b'+id+'\\s*:'),id);
});

test('South Indian module and Hindi pack are part of the offline shell',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  assert.match(html,/south-indian-recipes\.js/);
  assert.match(html,/south-indian-hindi\.js/);
  assert.match(sw,/south-indian-recipes\.js/);
  assert.match(sw,/south-indian-hindi\.js/);
});
