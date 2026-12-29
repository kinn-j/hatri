const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('each expanded dish has public comments below its recipe on every platform',()=>{
  const page=read('index.html');
  assert.match(page,/rateRow\(m\)\+report\+"<\/details>"\+\(expanded\?"<section class='dish-comments'/);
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
test('visitors can read and must sign in to like, comment or reply',()=>{
  const code=read('src/account/recipe-comments.js'),auth=read('src/account/auth.js');
  const reels=read('src/account/recipe-reels.js'),functions=read('functions/index.cjs');
  assert.doesNotMatch(code,/signInAnonymously/);
  assert.match(code,/if\(!user\|\|user\.isAnonymous\)\{showNotice\(state,'needSignIn'\);return;\}/);
  assert.match(code,/const uid=auth\.currentUser\?\.uid/);
  assert.match(code,/viewer=user\?\.isAnonymous\?null:user/);
  assert.match(auth,/const newUser = firebaseUser\?\.isAnonymous \? null : firebaseUser/);
  assert.match(reels,/const cook = user\?\.isAnonymous \? null : user/);
  assert.match(functions,/request\.auth\.token\?\.firebase\?\.sign_in_provider === 'anonymous'/);
  assert.match(code,/Anyone can read/);
  assert.match(code,/कोई भी पढ़ सकता है/);
});
test('comments, replies and per-user likes are durable and available to anonymous viewers',()=>{
  const code=read('src/account/recipe-comments.js');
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
  const code=read('src/account/recipe-comments.js'),rules=read('firestore.rules');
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
test('comments use safe text and localized controls without redundant signed-in warnings',()=>{
  const code=read('src/account/recipe-comments.js');
  assert.match(code,/node\.textContent=content/);
  assert.match(code,/document\.documentElement\.lang==='hi'/);
  assert.doesNotMatch(code,/Your message will be public|आपका संदेश सभी को दिखाई देगा/);
  assert.match(code,/hint\.textContent=viewer\?'':t\('signInHint'\)/);
  assert.match(code,/Sign in to comment, reply or like/);
  assert.match(code,/new MutationObserver\(\(\)=>\{for\(const state of active\.values\(\)\)state\.applyLocale\(\);/);
  assert.match(code,/input\.maxLength=1000/);
  assert.match(code,/uid:user\.uid,name:'',photo:''/);
  assert.doesNotMatch(code,/data\.(name|photo)\b|user\.(displayName|photoURL)\b/);
  assert.match(code,/useD1\?safeName\(data\.publicName\)/);
  assert.doesNotMatch(code,/shareProfile|canShareProfile|dish-comment-profile-choice|Show my name & photo publicly/);
});
test('new script participates in versioned offline shell',()=>{
  assert.match(read('sw.js'),/'\.\/src\/account\/recipe-comments\.js'/);
  assert.match(read('sw.js'),/const CACHE = 'hatri-v\d+-[a-z-]+'/);
  const build=read('scripts/stage-site.cjs');
  assert.match(build,/html\.matchAll\(\/<script\\b/);
  const modules=[...read('index.html').matchAll(/<script\b[^>]*\bsrc="\.\/(src\/[a-z]+\/[a-z-]+\.js)"/g)]
    .map(match=>match[1]);
  assert.ok(modules.includes('src/account/recipe-comments.js'),'GitHub Pages stage includes type=module comments');
  // The closed account bundle no longer exports a separate SDK shim. Check
  // actual named imports and the real bundle entry; esbuild validates the
  // imports against the pinned Firebase SDK when npm run build runs.
  const imports=[...read('src/account/recipe-comments.js').matchAll(/import\s*\{([^}]+)\}\s*from\s*'https:\/\/www\.gstatic\.com\/firebasejs\/[^']+\/firebase-(?:auth|firestore)\.js'/g)]
    .flatMap(match=>match[1].split(',').map(name=>name.trim()));
  for(const symbol of ['addDoc','deleteDoc','updateDoc','getCountFromServer'])
    assert.ok(imports.includes(symbol),'comments imports Firebase API '+symbol);
  assert.ok(build.includes("import './recipe-comments.js';"),'comments are compiled into the account entry');
  assert.match(build,/bundle:true,splitting:false/);
  assert.match(build,/outputs\[0\]\.imports\.length/);
});

test('comment controls keep likes compact and prevent iOS focus and double-tap zoom',()=>{
  const code=read('src/account/recipe-comments.js');
  assert.match(code,/\.dish-comment-actions \.dish-comment-like\{[^}]*font-size:12px/);
  assert.match(code,/\.dish-comment-like span\{font-size:11px/);
  assert.match(code,/\.dish-comment-avatar\{[^}]*width:32px;height:32px/);
  assert.match(code,/\.dish-comment-compose-pill textarea\{[^}]*height:36px/);
  assert.equal((code.match(/createComposer\(state,entries,'write'\)/g)||[]).length,1);
  assert.doesNotMatch(code,/createComposer\(state,replies/);
  assert.match(code,/\.dish-comments\{touch-action:manipulation\}/);
  assert.match(code,/\.dish-comments textarea,\.dish-comments select\{font-size:16px\}/);
});
test('reply listener includes newest posts and retries failed loads without increasing the page size',()=>{
  const code=read('src/account/recipe-comments.js');
  assert.match(code,/onSnapshot\(query\(replies,orderBy\('createdAt','desc'\),limit\(thread.pageSize\)\)/);
  assert.match(code,/\[\.\.\.snapshot\.docs\]\.reverse\(\)/);
  assert.match(code,/if\(!failed\)thread\.pageSize\+=20;subscribe\(\)/);
  assert.match(code,/error\.code==='permission-denied'\?'replyPermission':'replyError'/);
  assert.match(code,/error\.code==='permission-denied'\?'replyPostPermission':'actionError'/);
  assert.match(code,/state\.edits\.delete\(key\);showNotice\(state,'saved'\);state\.render\(\)/);
});

test('Google popup resolver is supplied only by explicit sign-in, never guest boot',()=>{
  const code=read('src/account/auth.js');
  assert.match(code,/auth = initializeAuth\(app, \{persistence: browserLocalPersistence\}\);/);
  assert.doesNotMatch(code,/\bgetAuth\(app\)|popupRedirectResolver\s*:/);
  assert.match(code,/if \(action === 'google'\) \{\s*if \(nativeApp\) \{[\s\S]*?await nativeGoogleSignIn\(\);[\s\S]*?else await signInWithPopup\(auth, new GoogleAuthProvider\(\), browserPopupRedirectResolver\);/);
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
  const auth=read('src/account/auth.js'),build=read('scripts/stage-site.cjs'),translations=read('src/i18n/translation.js');
  assert.ok(auth.includes("currentUser && ['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(location.origin)"));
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
  const auth=read('src/account/auth.js'),html=read('index.html');
  const drawer=auth.slice(auth.indexOf('function renderProfileDrawer()'),auth.indexOf('function status(message)'));
  assert.match(drawer,/document\.getElementById\('rr-drawer-auth-diagnostic'\)\?\.remove\(\)/);
  assert.match(drawer,/document\.getElementById\('rr-drawer-status'\)\.after\(container\)/);
  assert.match(drawer,/container\.append\(button, result\)/);
  assert.match(html,/id="rr-drawer-status"/);
  assert.doesNotMatch(auth.slice(auth.indexOf('function renderAccount()'),auth.indexOf('function localSnapshot()')), /Test backend connection/);
});


test('D1 adapter preserves guest privacy, pagination, ownership, retry IDs and foreground refresh',async()=>{
 const vm=require('node:vm');
 const source=read('src/account/recipe-comments.js'),start=source.indexOf('function createD1DiscussionAdapter('),end=source.indexOf('\nconst useD1=',start);
 assert.ok(start>=0&&end>start);
 const context=vm.createContext({URLSearchParams,AbortController,setTimeout,clearTimeout});
 const create=vm.runInContext(source.slice(start,end)+'\ncreateD1DiscussionAdapter',context);
 let now=0,visible=false,seq=0,serial=0,failCreate=true;
 const jobs=new Map(),calls=[],snapshots=[],errors=[];
 const user={uid:'cook',getIdToken:async()=> 'cook-token'};
 const auth={currentUser:null};
 const root='00000000-0000-4000-8000-000000000001';
 const make=(id=root,mine=false)=>({id,parentId:null,text:'A comment',createdAt:100,editedAt:null,mine,liked:false,reported:false,likes:2,replies:1});
 const adapter=create(auth,{clock:()=>now,pageVisible:()=>visible,schedule:(fn,ms)=>{jobs.set(++serial,{fn,due:now+ms});return serial;},cancel:id=>jobs.delete(id),uuid:()=> 'id-'+(++seq),fetcher:async(url,opts)=>{
   const parsed=new URL(url),body=opts.body?JSON.parse(opts.body):null;
   calls.push({url:parsed,method:opts.method,body,headers:opts.headers});
   assert.equal(parsed.origin,'https://hatri-api.kinjangid09.workers.dev');assert.equal(opts.credentials,'omit');
   if(body){
     if(body.action==='create'&&failCreate){failCreate=false;throw Error('lost response');}
     return {ok:true,json:async()=>body.action==='like'?{liked:body.liked}:body.action==='report'?{reported:true}:body.action==='delete'?{deleted:true}:{id:body.id}};
   }
   const offset=Number(parsed.searchParams.get('offset')||0),size=Number(parsed.searchParams.get('limit')||1);
   const items=parsed.searchParams.has('id')?[make(root,!!auth.currentUser)]:Array.from({length:Math.min(size,105-offset)},(_,i)=>make('row-'+(offset+i),!!auth.currentUser));
   return {ok:true,json:async()=>({items,next:parsed.searchParams.has('id')||offset+size>=105?null:offset+size,profileSharing:true})};
 }});
 async function advance(ms){
   now+=ms;
   for(const [id,job] of [...jobs])if(job.due<=now){jobs.delete(id);job.fn();}
   for(let i=0;i<30;i++)await Promise.resolve();
 }
 const entries=adapter.collection({},'recipeComments',encodeURIComponent('Dal & Rice'),'entries');
 let stop=adapter.onSnapshot(adapter.query(entries,'desc',105),x=>snapshots.push(x),e=>errors.push(e));
 await advance(250);assert.equal(calls.length,0,'hidden pages do not poll');
 visible=true;await advance(1000);
 assert.equal(calls.length,2);assert.equal(snapshots.length,1);assert.equal(snapshots[0].size,105);
 assert.equal(snapshots[0].docs[0].data().uid,null,'guest cannot be an owner');
 assert.equal(calls[0].url.searchParams.get('recipe'),'Dal & Rice');assert.equal(calls[0].headers.Authorization,undefined);
 const ref=snapshots[0].docs[0].ref;
 assert.equal((await adapter.getCountFromServer(adapter.collection(ref,'likes'))).data().count,2);
 assert.equal(calls.length,2,'counts use the page response');
 await assert.rejects(adapter.updateDoc(ref,{text:'not mine'}),/account-changed/);
 await advance(15000);
 assert.equal(calls.length,4);
 assert.equal(calls.at(-1).url.searchParams.get('refresh'),'1');
 await advance(15000);assert.equal(calls.length,4,'unchanged discussion backs off');
 await advance(15000);assert.equal(calls.length,6);
 auth.currentUser=user;adapter.reset();await advance(1000);
 assert.equal(snapshots.at(-1).docs[0].data().uid,'cook');
 const mine=snapshots.at(-1).docs[0].ref,like=adapter.doc(adapter.collection(mine,'likes'),'cook');
 assert.equal((await adapter.getDoc(like)).exists(),false);
 await adapter.setDoc(like,{});
 assert.equal((await adapter.getDoc(like)).exists(),true);
 assert.equal((await adapter.getCountFromServer(adapter.collection(mine,'likes'))).data().count,3);
 await adapter.deleteDoc(like);
 assert.equal((await adapter.getDoc(like)).exists(),false);
 await assert.rejects(adapter.addDoc(entries,{uid:'cook',text:'A post'}),/lost response/);
 await adapter.addDoc(entries,{uid:'cook',text:'A post',shareProfile:true,name:'Private Name',photo:'private-photo'});
 const creates=calls.filter(x=>x.body?.action==='create');
 assert.equal(creates.length,2);assert.equal(creates[0].body.id,creates[1].body.id);
 assert.equal(Object.hasOwn(creates[0].body,'uid'),false);
 for(const request of creates)assert.deepEqual(Object.keys(request.body).sort(),['action','id','parent','recipe','text']);
 await adapter.addDoc(adapter.collection(mine,'replies'),{uid:'cook',text:'A reply',shareProfile:true});
 const reply=calls.at(-1).body;
 assert.equal(reply.parent,mine.id);
 assert.deepEqual(Object.keys(reply).sort(),['action','id','parent','recipe','text']);
 await adapter.updateDoc(mine,{text:'Edited'});
 await adapter.deleteDoc(mine);
 auth.currentUser={uid:'other',getIdToken:async()=> 'other-token'};
 await assert.rejects(adapter.deleteDoc(mine),/account-changed/);
 stop();const count=calls.length;await advance(60000);assert.equal(calls.length,count);
 assert.equal(errors.length,0);
 assert.match(source,/meta\[name="hatri-discussions-backend"\]/);
 assert.doesNotMatch(read('index.html'),/<meta[^>]+name=["']hatri-discussions-backend["'][^>]+content=["']d1-v1["']/i);
});


test('R2 Reels adapter uses fixed endpoints, strict request shapes and account isolation',async()=>{
 const vm=require('node:vm'),source=read('src/account/recipe-reels.js');
 const start=source.indexOf('const MEDIA_API='),end=source.indexOf('function action(label, handler)',start);
 assert.ok(start>=0&&end>start);
 const id='00000000-0000-4000-8000-000000000001',base='https://hatri-api.kinjangid09.workers.dev/community/reels';
 const user={uid:'cook',getIdToken:async()=> 'cook-token'},auth={currentUser:user},calls=[];
 let response={id,upload:'/community/reels/'+id+'/upload'},switchAccount=false;
 const ctx=vm.createContext({signedInUser:user,auth,location:{origin:'https://hatri.app'},document:{querySelector:()=>({content:'r2-v1'})},AbortController,setTimeout,clearTimeout,fetch:async(url,options)=>{
   calls.push({url,options,body:options.body&&JSON.parse(options.body)});
   if(switchAccount)auth.currentUser={uid:'other'};
   return {ok:true,json:async()=>response};
 },httpsCallable(){throw Error('Legacy fallback forbidden');}});
 const api=vm.runInContext(source.slice(start,end)+'\n({call,mediaURL,mediaRequest,productionMedia})',ctx);
 assert.equal(api.productionMedia,true);
 const job=await api.call('startReel',{title:' Dal ',recipeName:'Dal',caption:' Lunch ',credit:' Cook ',subtitles:'',subtitleLanguage:'hi',contentType:'video/mp4',sizeBytes:32,uid:'forged'});
 assert.equal(job.policy.url,base+'/'+id+'/upload');
 assert.equal(job.policy.production,true);
 assert.equal(calls[0].body.caption,'Lunch');assert.equal(calls[0].body.action,'start');assert.equal(Object.hasOwn(calls[0].body,'uid'),false);
 assert.equal(calls[0].options.headers.Authorization,'Bearer cook-token');
 assert.equal(calls[0].options.redirect,'error');assert.equal(calls[0].options.credentials,'omit');
 assert.throws(()=>api.mediaURL('https://evil.test/'+id,id,'media'),/Video host/);
 response={items:[{id,url:'/community/reels/'+id+'/media',owner:true}]};
 assert.equal((await api.call('playReel',{id})).url,base+'/'+id+'/media');
 response={items:[{id,url:'https://evil.test/video'}]};
 await assert.rejects(api.call('playReel',{id}),/Video host/);
 response={id};switchAccount=true;
 await assert.rejects(api.call('publishReel',{id}),/Account changed/);
 assert.match(source,/if\(productionMedia\)\{[\s\S]*?xhr\.open\('PUT',policy\.url\)/);
 assert.match(source,/xhr\.send\(file\)/);
 assert.match(source,/!document\.hidden&&navigator\.onLine!==false/);
 assert.doesNotMatch(read('index.html'),/<meta[^>]+name=["']hatri-media-backend["'][^>]+content=["']r2-v1["']/i);
 assert.ok(read('scripts/stage-site.cjs').includes("media-src 'self' blob: https://storage.googleapis.com https://hatri-api.kinjangid09.workers.dev"));
});
