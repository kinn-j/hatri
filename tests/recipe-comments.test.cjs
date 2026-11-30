const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('each expanded dish has public comments below its recipe',()=>{
  const page=read('index.html');
  assert.match(page,/rateRow\(m\)\+"<\/details>"\+\(expanded\?"<section class='dish-comments'/);
  assert.match(page,/recipe-comments\.js/);
});
test('public reads and per-user authenticated writes are enforced',()=>{
  const rules=read('firestore.rules');
  assert.match(rules,/match \/recipeComments\/\{recipeId\}\/entries\/\{commentId\}/);
  assert.match(rules,/allow read: if true/);
  assert.match(rules,/request\.resource\.data\.uid == request\.auth\.uid/);
  assert.match(rules,/request\.auth\.uid == userId/);
});
test('comments page and like counts are durable and available to anonymous viewers',()=>{
  const code=read('recipe-comments.js');
  assert.match(code,/getCountFromServer\(likes\)/);
  assert.match(code,/doc\(likes,viewer\.uid\)/);
  assert.match(code,/onSnapshot\(query\(entries/);
  assert.match(code,/state\.pageSize\+=30/);
});
test('new script participates in versioned offline shell',()=>{
  assert.match(read('sw.js'),/'\.\/recipe-comments\.js'/);
  assert.match(read('sw.js'),/hatri-v86-recipe-detail-review-shell/);
});
