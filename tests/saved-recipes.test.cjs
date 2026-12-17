const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const page=read('index.html'),auth=read('src/account/auth.js');
const {HatriPreferences:preferences}=vm.runInNewContext(read('src/state/preferences.js')+'\nthis');
const plain=value=>JSON.parse(JSON.stringify(value));

test('dish tiles and expanded recipe photos have a separate top-right bookmark action',()=>{
  assert.match(page,/function saveRecipeButton\(recipe\)/);
  assert.match(page,/data-save-recipe=/);
  assert.match(page,/tableDishButton\(m\.recipe\)\+saveRecipeButton\(m\.recipe\)\+"<\/summary>"/);
  assert.match(page,/saveRecipeButton\(openDish\)\+"<\/div>"\+card\(m,true\)/);
  assert.match(page,/\.recipe-save\{[^}]*position:absolute;[^}]*right:9px;top:9px/);
  assert.match(page,/\.tile>summary\{position:relative\}/);
  assert.match(page,/\.recipe-save\{[^}]*background:#252927b8;color:#fff/);
  assert.match(page,/\.recipe-save\.is-saved\{[^}]*background:#166a49e8/);
  assert.match(page,/e\.preventDefault\(\);e\.stopPropagation\(\);\s*var toSave/);
  assert.match(page,/aria-pressed=/);
});

test('whole meals do not have a save button, but each dish inside has its own bookmark',()=>{
  const mealCard=page.match(/function mealTileHTML\(c\)\{([\s\S]*?)\n\}/)?.[1]||'';
  const mealTray=page.match(/function mealBodyHTML\(c\)\{([\s\S]*?)\n\}/)?.[1]||'';
  assert.doesNotMatch(mealCard,/saveRecipeButton|data-save-recipe/);
  assert.match(mealTray,/items\.map\(function\(dish\)\{return tileHTML\(dish\)\}\)/);
  assert.match(page,/tableDishButton\(m\.recipe\)\+saveRecipeButton\(m\.recipe\)/);
  assert.match(page,/var inMealTray=mealTray\.open&&mealTray\.contains\(t\);/);
  assert.match(page,/if\(inMealTray\)\{[\s\S]*?nextBookmark\.focus\(\{preventScroll:true\}\)/);
});

test('only actual signed-in cooks can save; personal collection is accessible from Profile',()=>{
  assert.match(page,/if\(!ME\)\{toast\(savedText\("Sign in to save recipes"/);
  assert.match(page,/id="rr-drawer-saved"[^>]*data-view="saved" hidden/);
  assert.match(auth,/if \(saved\) saved\.hidden = !currentUser/);
  assert.match(auth,/const newUser = firebaseUser\?\.isAnonymous \? null : firebaseUser/);
  assert.match(page,/function renderSavedRecipes\(\)/);
  assert.match(page,/MEALS\.filter\(function\(recipe\)\{return !!savedRecipes\[recipe\[0\]\]\}\)/);
  assert.match(page,/body\[data-v="saved"\] \[data-vs="saved"\]\{display:block\}/);
  assert.match(page,/activeTab=v==="pantry"\|\|v==="plan"\|\|v==="saved"\?"recipes":v/);
});

test('bookmarks use stable recipe names and existing private preference sync',()=>{
  assert.match(page,/function stateObj\(\)\{return \{[^}]*savedRecipes:savedRecipes/);
  assert.match(page,/savedRecipes=HatriPreferences\.values\(o\.savedRecipes,flag\)/);
  assert.match(page,/if\(wasSaved\)delete savedRecipes\[name\];else savedRecipes\[name\]=true/);
  assert.match(page,/function backupState\(\)\{return \{\.\.\.stateObj\(\)/);
  assert.match(auth,/core: window\.stateObj\(\)/);
  assert.match(auth,/doc\(database, 'users', state\.uid, 'preferences', 'app'\)/);
  assert.match(read('firestore.rules'),/match \/users\/\{userId\}\/preferences\/\{documentId\}/);
  assert.match(auth,/window\.savedRecipes = \{\}/);
  assert.match(page,/renderSavedRecipes\(\);save\(\)/);
});

test('independent account saves/removals merge alongside kitchen data',()=>{
  const base={core:{savedRecipes:{'Dal Tadka':true},have:{rice:1}}};
  const locallyEdited={core:{savedRecipes:{'Jeera Rice':true},have:{rice:1}}};
  const remotelyEdited={core:{savedRecipes:{'Dal Tadka':true,'Aloo Paratha':true},have:{rice:1,tomato:1}}};
  assert.deepEqual(plain(preferences.merge(base,locallyEdited,remotelyEdited)),{
    core:{savedRecipes:{'Aloo Paratha':true,'Jeera Rice':true},have:{rice:1,tomato:1}}
  });
});

test('the offline shell is upgraded and existing four bottom tabs remain intact',()=>{
  assert.match(read('sw.js'),/const CACHE = 'hatri-v[1-9]\d*-[a-z0-9-]+';/);
  const tabs=page.match(/<nav class="tabbar"[\s\S]*?<\/nav>/)?.[0]||'';
  assert.equal((tabs.match(/<button\b/g)||[]).length,4);
  assert.doesNotMatch(tabs,/data-view="saved"/);
});
