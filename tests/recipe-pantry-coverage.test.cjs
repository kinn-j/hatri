const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {audit}=require('../scripts/audit-recipe-pantry.cjs');
const root=path.resolve(__dirname,'..');

test('all regional recipe pantry IDs are selectable, including ordinary cooking oil',()=>{
  assert.ok(audit.catalogRecipes>=450);
  assert.deepEqual(Array.from(audit.missingPantryIds),[],
    'each registered recipe ingredient needs a real pantry selector entry');
});

test('every measured recipe ingredient resolves to a pantry product, not a cooking instruction',()=>{
  assert.ok(audit.measuredRecipes>=1200,
    'audit the full measured corpus, not a few example recipes');
  assert.deepEqual(audit.unmatchedMeasuredLines,[],
    'new ingredients need a canonical pantry item or reviewed synonym');
});

test('new recipe-only pantry products have image sources and offline Hindi names',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const snippet=html.slice(html.indexOf('var RECIPE_PANTRY_EXTRAS='),
    html.indexOf('RECIPE_PANTRY_EXTRAS.forEach'));
  const context=vm.createContext({});
  vm.runInContext(snippet+';this.additions=RECIPE_PANTRY_EXTRAS;',context);
  vm.runInContext(fs.readFileSync(path.join(root,'src/ui/ingredient-images.js'),'utf8')+
    ';this.images=INGREDIENT_IMAGES;this.local=INGREDIENT_LOCAL_IMAGES;',context);
  vm.runInContext('var HATRI_HINDI_CATALOG={ingredients:{}};'+
    fs.readFileSync(path.join(root,'src/i18n/recipe-pantry-hindi.js'),'utf8')+
    ';this.hindi=HATRI_HINDI_CATALOG.ingredients;',context);
  const ids=new Set();
  for(const [id,label] of context.additions){
    assert.ok(!ids.has(id),`duplicate ingredient ID ${id}`);ids.add(id);
    const image=context.images[id]||context.local[id];
    assert.ok(image,`${label} lacks an image`);
    if(context.local[id])assert.ok(fs.existsSync(path.join(root,context.local[id])),image);
    assert.match(context.hindi[label]||'',/[\u0900-\u097F]/,`${label} lacks packaged Hindi`);
  }
});
