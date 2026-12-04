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
  assert.match(rules,/function isSignedInCook\(\)/);
  assert.match(rules,/request\.auth\.token\.firebase\.sign_in_provider != 'anonymous'/);
  assert.match(rules,/allow create: if isSignedInCook\(\) && validNewMessage\(\)/);
  assert.match(rules,/allow delete: if isSignedInCook\(\) && resource\.data\.uid == request\.auth\.uid/);
  assert.match(rules,/request\.resource\.data\.uid == request\.auth\.uid/);
  assert.match(rules,/request\.auth\.uid == userId/);
});
test('visitors may like without Google login, but cannot comment or use signed-in features',()=>{
  const code=read('recipe-comments.js'),auth=read('auth.js');
  const reels=read('recipe-reels.js'),functions=read('functions/index.cjs');
  assert.match(code,/signInAnonymously\(auth\)/);
  assert.match(code,/const uid=auth\.currentUser\?\.uid/);
  assert.match(code,/viewer=user\?\.isAnonymous\?null:user/);
  assert.match(auth,/const newUser = firebaseUser\?\.isAnonymous \? null : firebaseUser/);
  assert.match(reels,/const cook = user\?\.isAnonymous \? null : user/);
  assert.match(functions,/request\.auth\.token\?\.firebase\?\.sign_in_provider === 'anonymous'/);
  assert.match(code,/Anyone can read and like/);
  assert.match(code,/कोई भी पढ़ और लाइक कर सकता है/);
});
test('comments, replies and per-user likes are durable and available to anonymous viewers',()=>{
  const code=read('recipe-comments.js');
  assert.match(code,/getCountFromServer\(likes\)/);
  assert.match(code,/doc\(likes,user\.uid\)/);
  assert.match(code,/onSnapshot\(query\(entries/);
  assert.match(code,/onSnapshot\(query\(replies/);
  assert.match(code,/collection\(parent\.ref,'replies'\)/);
  assert.match(code,/state\.pageSize\+=30/);
  assert.match(code,/thread\.pageSize\+=20/);
  assert.match(code,/sort\.onchange=/);
});
test('owners can edit or delete, other users can report privately',()=>{
  const code=read('recipe-comments.js'),rules=read('firestore.rules');
  assert.match(code,/viewer\?\.uid===data\.uid/);
  assert.match(code,/updateDoc\(ref,\{text,editedAt:serverTimestamp\(\)\}\)/);
  assert.match(code,/await deleteDoc\(ref\)/);
  assert.match(code,/confirmDelete:'Delete this comment and all its replies/);
  assert.match(code,/confirmDeleteReply:'Delete your reply/);
  assert.match(code,/state\.edits\.delete\(key\)/);
  assert.match(code,/collection\(ref,'reports'\)/);
  assert.match(code,/reportThanks/);
  assert.match(rules,/function validMessageUpdate\(\)/);
  assert.match(rules,/resource\.data\.uid == request\.auth\.uid/);
  assert.match(rules,/affectedKeys\(\)\.hasOnly\(\['text','editedAt'\]\)/);
  assert.doesNotMatch(rules,/request\.resource\.data\.deletedAt == request\.time/);
  assert.match(rules,/match \/reports\/\{userId\}/);
  assert.match(rules,/allow get: if request\.auth != null && request\.auth\.uid == userId/);
  assert.match(rules,/request\.resource\.data\.reason in \['spam','harassment','inappropriate','other'\]/);
});
test('deleting a comment removes its full reply branch, likes and reports',()=>{
  const functions=read('functions/index.cjs'),cascade=read('functions/comment-cascade.cjs'),rules=read('firestore.rules');
  assert.match(functions,/removeDeletedCommentThread = onDocumentDeleted/);
  assert.match(functions,/document:'recipeComments\/\{recipeId\}\/entries\/\{commentId\}',retry:true/);
  assert.match(functions,/removeDeletedCommentReply = onDocumentDeleted/);
  assert.match(functions,/document:'recipeComments\/\{recipeId\}\/entries\/\{commentId\}\/replies\/\{replyId\}',retry:true/);
  assert.match(functions,/await removeDeletedMessageBranch\(db,event\.data\.ref\)/);
  assert.match(cascade,/await database\.recursiveDelete\(reference\)/);
  assert.match(rules,/match \/replies\/\{replyId\} \{\s*allow read: if exists/);
  assert.match(rules,/match \/likes\/\{userId\} \{\s*allow read: if exists/);
});
test('nested replies have read, write, edit, like and report rules',()=>{
  const rules=read('firestore.rules');
  assert.match(rules,/match \/replies\/\{replyId\} \{[\s\S]*?allow read: if exists/);
  assert.match(rules,/match \/replies\/\{replyId\} \{[\s\S]*?allow create: if isSignedInCook\(\) && validNewMessage\(\)/);
  assert.match(rules,/match \/replies\/\{replyId\} \{[\s\S]*?allow update: if validMessageUpdate\(\)/);
  assert.match(rules,/match \/replies\/\{replyId\} \{[\s\S]*?match \/likes\/\{userId\}/);
  assert.match(rules,/match \/replies\/\{replyId\} \{[\s\S]*?match \/reports\/\{userId\}/);
});
test('comments use safe text, localized controls and explicit public-data notices',()=>{
  const code=read('recipe-comments.js');
  assert.match(code,/node\.textContent=content/);
  assert.match(code,/document\.documentElement\.lang==='hi'/);
  assert.match(code,/Your message will be public/);
  assert.match(code,/आपका संदेश सभी को दिखाई देगा/);
  assert.match(code,/new MutationObserver\(\(\)=>\{for\(const state of active\.values\(\)\)state\.applyLocale\(\);/);
  assert.match(code,/input\.maxLength=1000/);
  assert.match(code,/uid:user\.uid,name:'',photo:''/);
  assert.doesNotMatch(code,/data\.(name|photo)\b|user\.(displayName|photoURL)\b/);
});
test('new script participates in versioned offline shell',()=>{
  assert.match(read('sw.js'),/'\.\/recipe-comments\.js'/);
  assert.match(read('sw.js'),/const CACHE = 'hatri-v\d+-[a-z-]+'/);
  const build=read('scripts/stage-site.cjs');
  assert.match(build,/html\.matchAll\(\/<script\\b/);
  const modules=[...read('index.html').matchAll(/<script\b[^>]*\bsrc="\.\/([a-z-]+\.js)"/g)]
    .map(match=>match[1]);
  assert.ok(modules.includes('recipe-comments.js'),'GitHub Pages stage includes type=module comments');
  // The closed account bundle no longer exports a separate SDK shim. Check
  // actual named imports and the real bundle entry; esbuild validates the
  // imports against the pinned Firebase SDK when npm run build runs.
  const imports=[...read('recipe-comments.js').matchAll(/import\s*\{([^}]+)\}\s*from\s*'https:\/\/www\.gstatic\.com\/firebasejs\/[^']+\/firebase-(?:auth|firestore)\.js'/g)]
    .flatMap(match=>match[1].split(',').map(name=>name.trim()));
  for(const symbol of ['addDoc','deleteDoc','updateDoc','getCountFromServer','signInAnonymously'])
    assert.ok(imports.includes(symbol),'comments imports Firebase API '+symbol);
  assert.ok(build.includes("import './recipe-comments.js';"),'comments are compiled into the account entry');
  assert.match(build,/bundle:true,splitting:false/);
  assert.match(build,/outputs\[0\]\.imports\.length/);
});

test('comment controls keep likes compact and prevent iOS focus and double-tap zoom',()=>{
  const code=read('recipe-comments.js');
  assert.match(code,/\.dish-comment-actions \.dish-comment-like\{[^}]*font-size:12px/);
  assert.match(code,/\.dish-comment-like span\{font-size:inherit/);
  assert.match(code,/\.dish-comments\{touch-action:manipulation\}/);
  assert.match(code,/\.dish-comments textarea,\.dish-comments select\{font-size:16px\}/);
});
test('reply listener includes newest posts and retries failed loads without increasing the page size',()=>{
  const code=read('recipe-comments.js');
  assert.match(code,/onSnapshot\(query\(replies,orderBy\('createdAt','desc'\),limit\(thread.pageSize\)\)/);
  assert.match(code,/\[\.\.\.snapshot\.docs\]\.reverse\(\)/);
  assert.match(code,/if\(!failed\)thread\.pageSize\+=20;subscribe\(\)/);
  assert.match(code,/error\.code==='permission-denied'\?'replyPermission':'replyError'/);
  assert.match(code,/error\.code==='permission-denied'\?'replyPostPermission':'actionError'/);
  assert.match(code,/state\.edits\.delete\(key\);showNotice\(state,'saved'\);state\.render\(\)/);
});

test('Google popup resolver is supplied only by explicit sign-in, never guest boot',()=>{
  const code=read('auth.js');
  assert.match(code,/auth = initializeAuth\(app, \{persistence: browserLocalPersistence\}\);/);
  assert.doesNotMatch(code,/\bgetAuth\(app\)|popupRedirectResolver\s*:/);
  assert.match(code,/if \(action === 'google'\) \{\s*await signInWithPopup\(auth, new GoogleAuthProvider\(\), browserPopupRedirectResolver\);/);
});


test('production account bundle builds and parses as a classic script during preflight',()=>{
  const os=require('node:os');
  const {execFileSync}=require('node:child_process');
  const {Script}=require('node:vm');
  const root=path.resolve(__dirname,'..');
  const destination=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-release-preflight-'));
  try {
    execFileSync(process.execPath,[path.join(root,'scripts/stage-site.cjs'),destination],{
      cwd:root,timeout:120000,stdio:'pipe',
    });
    const html=fs.readFileSync(path.join(destination,'index.html'),'utf8');
    const bundle=fs.readFileSync(path.join(destination,'auth.js'),'utf8');
    assert.equal((html.match(/<script defer id="authScript" src="\.\/auth\.js"><\/script>/g)||[]).length,1);
    assert.doesNotMatch(html,/<script\b[^>]*type="module"[^>]*src=/);
    assert.ok(bundle.length>0);
    assert.doesNotThrow(()=>new Script(bundle,{filename:'auth.js'}));
  } finally {
    fs.rmSync(destination,{recursive:true,force:true});
  }
});

test('live auth diagnostic is opt-in, uses a fixed endpoint and no credential output',()=>{
  const auth=read('auth.js'),build=read('scripts/stage-site.cjs'),translations=read('translation.js');
  assert.match(auth,/currentUser && location\.origin === 'https:\/\/kinn-j\.github\.io'/);
  assert.match(auth,/new URLSearchParams\(location\.search\)\.get\('authDiagnostic'\) === '1'/);
  assert.match(auth,/button\.addEventListener\('click', async \(\) => \{/);
  assert.match(auth,/user\.isAnonymous \|\| user\.uid !== currentUser\?\.uid/);
  assert.match(auth,/const token = await user\.getIdToken\(\)/);
  assert.match(auth,/fetch\('https:\/\/hatri-api\.kinjangid09\.workers\.dev\/auth\/check'/);
  assert.match(auth,/credentials: 'omit', cache: 'no-store', redirect: 'error'/);
  assert.match(build,/connect-src 'self' https:\/\/hatri-api\.kinjangid09\.workers\.dev/);
  for(const label of ['Test backend connection','Testing connection…','Backend authentication passed.','Backend authentication failed.']) assert.ok(translations.includes('"'+label+'":'));
});


test('diagnostic is attached to visible profile drawer rather than legacy account panel',()=>{
  const auth=read('auth.js'),html=read('index.html');
  const drawer=auth.slice(auth.indexOf('function renderProfileDrawer()'),auth.indexOf('function status(message)'));
  assert.match(drawer,/document\.getElementById\('rr-drawer-auth-diagnostic'\)\?\.remove\(\)/);
  assert.match(drawer,/document\.getElementById\('rr-drawer-status'\)\.after\(container\)/);
  assert.match(drawer,/container\.append\(button, result\)/);
  assert.match(html,/id="rr-drawer-status"/);
  assert.doesNotMatch(auth.slice(auth.indexOf('function renderAccount()'),auth.indexOf('function localSnapshot()')), /Test backend connection/);
});
