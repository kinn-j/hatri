const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root,f),'utf8');
const reviewed = vm.runInNewContext(read('src/catalogue/recipe-method-reviews.js')+'\nHATRI_REVIEWED_METHODS');
test('reviewed recipes have four or more substantive English and Hindi steps',()=>{
  assert.ok(Object.keys(reviewed).length>=3);
  for(const [dish,steps] of Object.entries(reviewed)){
    assert.ok(steps.length>=4,dish);
    for(const [english,hindi] of steps){
      assert.ok(english.length>50,dish);
      assert.match(hindi,/\p{Script=Devanagari}/u,dish);
    }
  }
});
test('reviewed methods and technique guidance are wired into offline recipe panels',()=>{
  assert.match(read('index.html'),/reviewed\.map\(function\(pair\)/);
  assert.match(read('index.html'),/recipeCookingGuide\(st\)\+steps/);
  assert.match(read('src/i18n/translation.js'),/packaged\.set\(english, hindi\)/);
  assert.match(read('sw.js'),/'\.\/src\/catalogue\/recipe-method-reviews\.js'/);
});
