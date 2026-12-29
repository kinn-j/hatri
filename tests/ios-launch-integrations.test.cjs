const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('iOS exact origin is separately operator-gated, null and native community are denied',async()=>{
 const {isHatriOrigin,isHatriCommunityOrigin,IOS_ORIGIN}=await import('../cloudflare/site-origins.mjs');
 const env={IOS_NATIVE_ENABLED:'1',IOS_NATIVE_RELEASE_VERIFIED:'1'};
 assert.equal(isHatriOrigin(IOS_ORIGIN,{}),false);
 assert.equal(isHatriOrigin(IOS_ORIGIN,{IOS_NATIVE_ENABLED:'1'}),false);
 assert.equal(isHatriOrigin(IOS_ORIGIN,env),true);
 for(const origin of ['null','capacitor://evil.example','http://android.hatri.app'])assert.equal(isHatriOrigin(origin,env),false);
 assert.equal(isHatriCommunityOrigin(IOS_ORIGIN,env),false);
 assert.equal(isHatriCommunityOrigin('https://hatri.app',env),true);
});

test('iOS auth waits for both native providers and verified live admission; exchanges only native credentials',async()=>{
 const source=read('src/account/auth.js');
 const code=source.slice(source.indexOf('async function iosAccountAdmission'),source.indexOf('// Android uses the platform share sheet, not'));
 let configured=false,ready=false;
 const events=[];
 const plugin={appleStatus:async()=>({configured}),googleStatus:async()=>({configured}),appleSignIn:async()=>{events.push('apple');return {idToken:'apple-token',rawNonce:'raw',authorizationCode:'code'}},googleSignIn:async()=>{events.push('google');return {idToken:'google-token'}}};
 const context=vm.createContext({iosAccountReady:false,iosAuthBridge:()=>plugin,AbortSignal,Error,Object,auth:{},GoogleAuthProvider:{credential:id=>({id})},OAuthProvider:class {credential(value){return value}},fetch:async()=>{events.push('admission');return {ok:ready,json:async()=>({enabled:{iosAuth:ready}})}},signInWithCredential:async(_auth,cred)=>events.push(cred)});
 vm.runInContext(code,context);
 await assert.rejects(vm.runInContext("iosNativeSignIn('apple')",context),/not configured/);
 assert.deepEqual(events,[]);
 configured=true;
 await assert.rejects(vm.runInContext("iosNativeSignIn('google')",context),/not available/);
 assert.deepEqual(events,['admission']);
 ready=true;
 await vm.runInContext("iosNativeSignIn('apple')",context);
 assert.equal(events.at(-1).idToken,'apple-token');
 assert.equal(events.at(-1).rawNonce,'raw');
 assert.equal(events.at(-1).authorizationCode,undefined);
 await vm.runInContext("iosNativeSignIn('google')",context);
 assert.equal(events.at(-1).id,'google-token');
});

test('Apple revocation exchanges only a fresh code and refuses a mismatched Apple subject',async()=>{
 const {revokeNativeAppleCode}=await import('../cloudflare/apple-revocation.mjs');
 const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const pkcs8=Buffer.from(await crypto.subtle.exportKey('pkcs8',keys.privateKey)).toString('base64');
 const env={APPLE_CLIENT_ID:'app.hatri.mobile',APPLE_TEAM_ID:'A123456789',APPLE_KEY_ID:'B123456789',APPLE_PRIVATE_KEY:'-----BEGIN PRIVATE KEY-----\n'+pkcs8+'\n-----END PRIVATE KEY-----'};
 const now=1000;let subject='different',revokeOk=true,exchangeError;const events=[];
 const fetcher=async(url,request)=>{
  assert.equal(request.redirect,'manual');
  const fields=request.body; assert.equal(fields.get('client_id'),'app.hatri.mobile');
  assert.equal(fields.get('client_secret').split('.').length,3);
  events.push(url);
  if(url.endsWith('/token')){
   assert.equal(fields.get('code'),'code');
   if(exchangeError)return Response.json({error:exchangeError,error_description:'Never expose this'}, {status:400});
   return Response.json({id_token:'x.'+Buffer.from(JSON.stringify({iss:'https://appleid.apple.com',aud:'app.hatri.mobile',sub:subject,exp:now+60})).toString('base64url')+'.x',refresh_token:'refresh'});
  }
  assert.equal(fields.get('token'),'refresh');return new Response(null,{status:revokeOk?200:500});
 };
 await assert.rejects(revokeNativeAppleCode(env,'code','owner',{fetcher,now}),/identity_mismatch/);
 assert.equal(events.length,1);
 subject='owner';revokeOk=false;
 await assert.rejects(revokeNativeAppleCode(env,'code','owner',{fetcher,now}),/unavailable/);
 revokeOk=true;assert.equal(await revokeNativeAppleCode(env,'code','owner',{fetcher,now}),true);
 assert.deepEqual(events.slice(-2),['https://appleid.apple.com/auth/token','https://appleid.apple.com/auth/revoke']);
 for(const endpoint of ['token','revoke']){
  const calls=[];
  await assert.rejects(revokeNativeAppleCode(env,'code','owner',{now,fetcher:(url,options)=>{
   assert.equal(options.redirect,'manual');
   calls.push(url);
   return url.endsWith('/'+endpoint)?Response.redirect('https://example.invalid/',307):fetcher(url,options);
  }}),/revocation_unavailable/);
  assert.deepEqual(calls,['https://appleid.apple.com/auth/token','https://appleid.apple.com/auth/revoke'].slice(0,endpoint==='token'?1:2));
 }
 for(const [error,expected] of [['invalid_client','apple_client_configuration'],['invalid_grant','apple_code_invalid'],['unexpected','revocation_unavailable']]){
  exchangeError=error;await assert.rejects(revokeNativeAppleCode(env,'code','owner',{fetcher,now}),e=>e.message===expected);
  assert.equal(events.at(-1),'https://appleid.apple.com/auth/token');
 }
});

test('community blocks are private, bidirectional and erased with either account',async()=>{
 const {blockFilter,communityBlockingEnabled}=await import('../cloudflare/community-blocks.mjs');
 assert.equal(communityBlockingEnabled({}),false);
 const migration=read('cloudflare/migrations/0016_community_blocks.sql');
 const sql=blockFilter('p');
 const result=execFileSync('python3',['-c',`import sqlite3,sys
db=sqlite3.connect(':memory:')
db.execute('CREATE TABLE hatri_kitchen_erasure(uid TEXT PRIMARY KEY)')
db.executescript(sys.argv[1])
db.execute("CREATE TABLE posts(uid TEXT)")
db.executemany("INSERT INTO posts VALUES(?)",[('alice',),('bob',),('charlie',)])
db.execute("INSERT INTO hatri_community_blocks VALUES('alice','bob',1)")
for viewer,expected in [('alice',['alice','charlie']),('bob',['bob','charlie']),('charlie',['alice','bob','charlie'])]:
 rows=[r[0] for r in db.execute('SELECT uid FROM posts p WHERE 1=1'+sys.argv[2]+' ORDER BY uid',(viewer,viewer))]
 assert rows==expected,(viewer,rows)
db.execute("INSERT INTO hatri_kitchen_erasure VALUES('bob')")
assert db.execute("SELECT count(*) FROM hatri_community_blocks").fetchone()[0]==0
try:
 db.execute("INSERT INTO hatri_community_blocks VALUES('alice','bob',2)")
 raise AssertionError('erased user accepted')
except sqlite3.IntegrityError: pass
print('ok')`,migration,sql],{encoding:'utf8'});
 assert.equal(result.trim(),'ok');
});

test('iOS community requires independent activation, review, blocking, and retired legacy erasure',async()=>{
 const {isHatriCommunityOrigin,IOS_ORIGIN}=await import('../cloudflare/site-origins.mjs');
 const {communityTermsAccepted,COMMUNITY_TERMS_VERSION}=await import('../cloudflare/community-blocks.mjs');
 const env={IOS_NATIVE_ENABLED:'1',IOS_NATIVE_RELEASE_VERIFIED:'1',IOS_NATIVE_COMMUNITY_ENABLED:'1',PRODUCTION_COMMUNITY_BLOCKING:'1',PRODUCTION_COMMUNITY_REVIEW:'1',PRODUCTION_KITCHEN_ERASURE:'1',PRODUCTION_LEGACY_RETIRED:'1'};
 assert.equal(isHatriCommunityOrigin(IOS_ORIGIN,env),true);
 for(const flag of Object.keys(env))assert.equal(isHatriCommunityOrigin(IOS_ORIGIN,{...env,[flag]:'0'}),false,flag);
 assert.equal(isHatriCommunityOrigin(IOS_ORIGIN,{...env,PRIVATE_PREFERENCES_PILOT:'1'}),false);
 assert.equal(isHatriCommunityOrigin('null',env),false);
 assert.equal(isHatriCommunityOrigin('https://hatri.app',{}),true);
 assert.equal(communityTermsAccepted(new Request('https://example.test')),false);
 assert.equal(communityTermsAccepted(new Request('https://example.test',{headers:{'X-Hatri-Community-Terms':COMMUNITY_TERMS_VERSION}})),true);
});

test('moderation migration preserves existing records, invalidates approvals on edits, erases revocation receipts',()=>{
 const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(':memory:');
 try{
  const migration=name=>read('cloudflare/migrations/'+name);
  db.exec('CREATE TABLE hatri_kitchen_erasure(uid TEXT PRIMARY KEY,erased_at INTEGER);');
  for(const name of ['0009_discussions.sql','0011_media.sql','0012_explore.sql','0013_explore_profiles.sql','0014_explore_post_details.sql','0015_discussion_public_profiles.sql','0016_community_blocks.sql'])db.exec(migration(name));
  const c='10000000-0000-4000-8000-000000000001',p='10000000-0000-4000-8000-000000000002';
  db.prepare('INSERT INTO hatri_discussion_messages(id,recipe,uid,body,created_at) VALUES(?,?,?,?,?)').run(c,'Dal','cook','safe text',1);
  db.prepare('INSERT INTO hatri_explore_posts(id,uid,recipe_name,username,width,height,size_bytes,created_at,published_at,etag) VALUES(?,?,?,?,?,?,?,?,?,?)').run(p,'cook','Dal','Cook',30,20,50,1,2,'etag');
  db.exec(migration('0017_ios_community_review.sql'));
  for(const [table,id,column,newValue] of [['hatri_discussion_messages',c,'body','edited'],['hatri_explore_posts',p,'caption','new caption']]){
   assert.deepEqual({...db.prepare('SELECT reviewed,review_version FROM '+table+' WHERE id=?').get(id)},{reviewed:0,review_version:1});
   db.prepare('UPDATE '+table+' SET reviewed=1 WHERE id=? AND review_version=1').run(id);
   db.prepare('UPDATE '+table+' SET '+column+'=? WHERE id=?').run(newValue,id);
   assert.deepEqual({...db.prepare('SELECT reviewed,review_version FROM '+table+' WHERE id=?').get(id)},{reviewed:0,review_version:2});
   assert.equal(Number(db.prepare('UPDATE '+table+' SET reviewed=1 WHERE id=? AND review_version=1').run(id).changes),0);
  }
  db.prepare('INSERT INTO hatri_apple_revocations VALUES(?,?,?)').run('cook','apple-subject',3);
  db.prepare('INSERT INTO hatri_kitchen_erasure VALUES(?,?)').run('cook',4);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hatri_apple_revocations').get().n,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hatri_discussion_messages').get().n,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hatri_explore_posts').get().n,0);
  assert.throws(()=>db.prepare('INSERT INTO hatri_apple_revocations VALUES(?,?,?)').run('cook','apple-subject',5),/kitchen_erased/);
 }finally{db.close();}
});

test('candidate includes complete community UI without an embedded production gate',()=>{
 const os=require('node:os'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-ios-candidate-'));
 try{
  execFileSync(process.execPath,['scripts/stage-site.cjs',dir],{cwd:root,stdio:'pipe',timeout:120000,env:{...process.env,HATRI_RELEASE_MODE:'cloudflare',HATRI_R2_IMAGE_DELIVERY:'1',HATRI_NATIVE_PREVIEW:'1',HATRI_IOS_CANDIDATE:'1',HATRI_CATALOGUE_CDN_ORIGIN:'',HATRI_APP_CHECK_SITE_KEY:''}});
  const html=fs.readFileSync(path.join(dir,'index.html'),'utf8'),bundle=fs.readFileSync(path.join(dir,'auth.js'),'utf8');
  assert.match(html,/name="hatri-ios-candidate" content="1"/);
  assert.match(html,/<button type="button" data-view="reels" aria-label="Explore"/);
  assert.doesNotMatch(html,/name="hatri-account-deletion"/);
  for(const endpoint of ['/community/comments','/community/explore','/launch/status','/private/apple/revoke'])assert.ok(bundle.includes(endpoint),endpoint);
  const workflow=read('.github/workflows/native-preview.yml');
  assert.match(workflow,/environment: ios-release/);
  assert.match(workflow,/github.event_name == 'workflow_dispatch' && \(inputs.platform == 'ios-preflight' \|\| inputs.platform == 'ios-release' \|\| inputs.platform == 'ios-internal'\) && github.ref == 'refs\/heads\/main'/);
  assert.match(workflow,/verified-release-gate\.cjs/);
  assert.match(workflow,/altool --validate-app/);
  assert.match(workflow,/altool --upload-app/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('live iOS release check requires every exact-origin CORS contract',async()=>{
 const {verifyIOSRelease}=require('../scripts/verify-ios-release.cjs');
 const origin='capacitor://android.hatri.app';
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push(url);assert.equal(options.headers.Origin,origin);
  if(options.method==='GET')return Response.json({enabled:{iosAuth:true,iosCommunity:true,erasure:true},legacy:{retired:true}},{headers:{'Access-Control-Allow-Origin':origin}});
  return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':options.headers['Access-Control-Request-Headers'],'Access-Control-Allow-Methods':options.headers['Access-Control-Request-Method']}});
 };
 assert.equal(await verifyIOSRelease(fetcher),true);assert.equal(calls.length,11);
 await assert.rejects(verifyIOSRelease(async(url,options)=>options.method==='GET'?fetcher(url,options):new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':options.headers['Access-Control-Request-Headers'],'Access-Control-Allow-Methods':'GET'}})),/preflight/);
 await assert.rejects(verifyIOSRelease(async()=>Response.json({enabled:{iosAuth:true}},{headers:{'Access-Control-Allow-Origin':origin}})),/release gate/);
 await assert.rejects(verifyIOSRelease(async(url,options)=>options.method==='GET'?fetcher(url,options):new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':'*'}})),/preflight/);
});

test('iOS candidate plist and distribution signing settings are isolated to the App target',()=>{
 const project=read('ios/App/App.xcodeproj/project.pbxproj');
 for(const [setting,hatri] of [['INFOPLIST_FILE','HATRI_INFOPLIST_FILE'],['CODE_SIGN_ENTITLEMENTS','HATRI_SIGN_ENTITLEMENTS'],['CODE_SIGN_STYLE','HATRI_SIGN_STYLE'],['DEVELOPMENT_TEAM','HATRI_SIGN_TEAM'],['PROVISIONING_PROFILE_SPECIFIER','HATRI_SIGN_PROFILE']]){
  assert.equal(project.split(setting+' = "$('+hatri+')"').length-1,2,setting);
 }
 const archive=read('scripts/archive-ios-candidate.sh'),workflow=read('.github/workflows/native-preview.yml');
 assert.match(workflow,/ HATRI_INFOPLIST_FILE=App\/Info.Candidate.plist/);
 assert.doesNotMatch(workflow,/ INFOPLIST_FILE=/);
 for(const key of ['INFOPLIST_FILE','CODE_SIGN_STYLE','CODE_SIGN_IDENTITY','CODE_SIGN_ENTITLEMENTS','DEVELOPMENT_TEAM','PROVISIONING_PROFILE_SPECIFIER'])assert.ok(!archive.includes(' '+key+'='),key);
 assert.match(archive,/ HATRI_SIGN_ENTITLEMENTS=App\/Hatri.entitlements/);
});

test('Apple sign-in is iOS-only; Google and native Apple failures preserve guest fallback',async()=>{
 const source=read('src/account/auth.js');
 const fn=source.slice(source.indexOf('function humanError('),source.indexOf("document.addEventListener('click', async event",source.indexOf('function humanError(')));
 const context=vm.createContext({safeText:String});
 vm.runInContext(fn,context);
 assert.match(vm.runInContext("humanError({code:'auth/operation-not-allowed'},'apple')",context),/Apple sign-in is not enabled yet/);
 assert.match(vm.runInContext("humanError({code:'auth/operation-not-allowed'},'google')",context),/This sign-in method/);
 assert.doesNotMatch(vm.runInContext("humanError({code:'auth/account-exists-with-different-credential'},'apple')",context),/Google/);
 // Run the actual delegated sign-in handler instead of binding this test to
 // the spelling of its error-reporting expression. Both account surfaces
 // must receive the same actionable error; a failed sign-in cannot import
 // guest data or leave the provider buttons busy.
 const handlerStart=source.indexOf("document.addEventListener('click', async event",source.indexOf('function humanError('));
 const handlerEnd=source.indexOf('if (!isClaude && configured)',handlerStart);
 assert.ok(handlerStart>=0&&handlerEnd>handlerStart);
 const calls=[],statuses=[],welcomeErrors=[],pending=[];
 let handler,confirmations=0,popupError='auth/operation-not-allowed';
 const sandbox=vm.createContext({
   safeText:String,auth:{currentUser:null},currentUser:null,nativeApp:false,iosNative:false,nativeSignInPending:false,
   guestUpgradePending:false,browserPopupRedirectResolver:{},
   document:{addEventListener:(name,callback)=>{assert.equal(name,'click');handler=callback}},
   window:{confirm:()=>{confirmations++;throw Error('Unexpected sign-in confirmation')},HatriWelcome:{wasGuest:()=>true,pending:value=>pending.push(value),error:value=>welcomeErrors.push(value)}},
   GoogleAuthProvider:class {constructor(){this.id='google.com'}},
   signInWithPopup:async(_auth,provider,resolver)=>{calls.push(provider.id);assert.equal(resolver,sandbox.browserPopupRedirectResolver);if(popupError)throw Object.assign(Error('Provider error'),{code:popupError});},
   iosNativeSignIn:async provider=>{calls.push('ios:'+provider);if(popupError)throw Object.assign(Error('Provider error'),{code:popupError});},
   status:message=>statuses.push(message)
 });
 vm.runInContext(fn+source.slice(handlerStart,handlerEnd),sandbox);
 const click=(id,provider)=>handler({target:{closest:()=>({id,dataset:{rrAuth:provider},disabled:false})},preventDefault(){}});
 for(const nativeApp of [false,true]){
   sandbox.nativeApp=nativeApp;
   await click('hatriWelcomeApple','apple');
   await click('rr-drawer-apple','apple');
   assert.deepEqual(calls,[],'web and Android cannot initiate Apple OAuth');
   assert.equal(sandbox.guestUpgradePending,false);
 }
 sandbox.nativeApp=false;
 const attempt=click('hatriWelcomeGoogle','google');
 assert.deepEqual(calls,['google.com'],'web Google popup begins directly from click');
 await attempt;
 assert.equal(sandbox.guestUpgradePending,false);
 assert.equal(welcomeErrors.at(-1),statuses.at(-1));
 sandbox.nativeApp=true;sandbox.iosNative=true;
 await click('hatriWelcomeApple','apple');
 assert.deepEqual(calls,['google.com','ios:apple']);
 assert.match(welcomeErrors.at(-1),/Apple sign-in is not enabled yet/i);
 assert.deepEqual(pending.slice(-2),[true,false]);
 assert.equal(sandbox.nativeSignInPending,false);
 assert.equal(sandbox.guestUpgradePending,false);
 popupError=null;
 await click('hatriWelcomeApple','apple');
 assert.equal(calls.at(-1),'ios:apple');
 assert.equal(sandbox.guestUpgradePending,true);
 assert.equal(confirmations,0);
 assert.match(read('privacy.html'),/For accounts linked to Apple, in-app deletion currently requires Hatri on iOS/);
});

test('signed candidate validates exact version, provider callback and release entitlements',()=>{
 const result=execFileSync('python3',['-c',`
import runpy
check=runpy.run_path('scripts/verify-ios-preview.py')['verify_signed_configuration']
team='A123456789'; client='123-test.apps.googleusercontent.com'
info={'CFBundleShortVersionString':'1.0.0','CFBundleVersion':'7','HatriAppleAuthEnabled':'YES','GIDClientID':client,'CFBundleURLTypes':[{'CFBundleURLSchemes':['com.googleusercontent.apps.123-test']}]}
ent={'application-identifier':team+'.app.hatri.mobile','com.apple.developer.team-identifier':team,'com.apple.developer.applesignin':['Default'],'get-task-allow':False}
check(info,ent,team,client,'1.0.0','7')
for key,value in [('CFBundleShortVersionString','2.0'),('CFBundleVersion','8'),('HatriAppleAuthEnabled','NO'),('GIDClientID','wrong'),('CFBundleURLTypes',[])]:
 try: check(dict(info,**{key:value}),ent,team,client,'1.0.0','7')
 except SystemExit: pass
 else: raise AssertionError(key)
for key,value in [('application-identifier','wrong'),('com.apple.developer.team-identifier','wrong'),('com.apple.developer.applesignin',[]),('get-task-allow',True)]:
 try: check(info,dict(ent,**{key:value}),team,client,'1.0.0','7')
 except SystemExit: pass
 else: raise AssertionError(key)
print('ok')
`],{cwd:root,encoding:'utf8'});
 assert.equal(result.trim(),'ok');
 const script=read('scripts/archive-ios-candidate.sh');
 assert.ok(script.indexOf('verify_signed_app "${apps[0]}"')>script.indexOf('xcodebuild -exportArchive'));
});

test('protected iOS preflight validates all release settings without logging secret values',()=>{
 const {verifyIOSConfiguration}=require('../scripts/verify-ios-release.cjs');
 const {generateKeyPairSync}=require('node:crypto');
 const p8=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({type:'pkcs8',format:'pem'});
 const env={HATRI_IOS_TEAM:'A123456789',HATRI_GOOGLE_IOS_CLIENT_ID:'123-test.apps.googleusercontent.com',
  HATRI_IOS_CERTIFICATE:'YWJj',HATRI_IOS_CERTIFICATE_PASSWORD:'private-test-value',HATRI_IOS_PROFILE:'YWJj',
  HATRI_IOS_VERSION:'1.0.0',HATRI_IOS_BUILD:'7',HATRI_ASC_KEY_ID:'B123456789',
  HATRI_ASC_ISSUER_ID:'12345678-1234-1234-1234-123456789012',HATRI_ASC_PRIVATE_KEY:p8};
 assert.equal(verifyIOSConfiguration(env),true);
 for(const name of Object.keys(env)){
  assert.throws(()=>verifyIOSConfiguration({...env,[name]:''}),new RegExp('Missing: '+name));
 }
 for(const name of Object.keys(env).filter(key=>key!=='HATRI_IOS_CERTIFICATE_PASSWORD')){
  assert.throws(()=>verifyIOSConfiguration({...env,[name]:'!do-not-print-this!'}),error=>{
   assert.match(error.message,new RegExp('Invalid format: '+name));
   assert.doesNotMatch(error.message,/do-not-print-this/);
   return true;
  });
 }
 const w=read('.github/workflows/native-preview.yml');
 const job=w.slice(w.indexOf('  ios-release:'));
 assert.match(job,/environment: ios-release/);
 assert.match(job,/node scripts\/verify-ios-release.cjs --configuration/);
 for(const name of ['Prepare the exact main candidate','Sign and export App Store distribution candidate','Validate and upload to App Store Connect for TestFlight']){
  assert.ok(job.includes('- name: '+name+"\n        if: inputs.platform == 'ios-release' || inputs.platform == 'ios-internal'"),name);
 }
 assert.ok(job.indexOf('--configuration')<job.indexOf('Sign and export App Store distribution candidate'));
});

test('internal TestFlight export cannot be submitted to public App Store review; public admission remains required',()=>{
 const workflow=read('.github/workflows/native-preview.yml'),archive=read('scripts/archive-ios-candidate.sh');
 assert.match(workflow,/Verify production native and community admission\n        if: inputs.platform != 'ios-internal'/);
 assert.match(workflow,/grep -q testFlightInternalTestingOnly/);
 assert.match(archive,/python3 scripts\/prepare-ios-signing\.py/);
 assert.match(workflow,/HATRI_IOS_INTERNAL: .*inputs.platform == 'ios-internal'/);
});

test('archive profile preparation executes through bash and rejects invalid signing profiles before export',()=>{
 const result=execFileSync('python3',['-c',`
import copy, datetime, os, pathlib, plistlib, subprocess, tempfile
team='A123456789'
uuid='12345678-1234-1234-1234-123456789abc'
with tempfile.TemporaryDirectory() as tmp:
 profile=pathlib.Path(tmp)/'profile.plist'
 export=pathlib.Path(tmp)/'export.plist'
 def run(p, rehearsal, internal, valid):
  if export.exists(): export.unlink()
  profile.write_bytes(plistlib.dumps(p))
  env=dict(os.environ,HATRI_IOS_TEAM=team,HATRI_IOS_REHEARSAL=rehearsal,HATRI_IOS_INTERNAL=internal)
  result=subprocess.run(['bash','-e','-c','uuid="$(python3 scripts/prepare-ios-signing.py "$1" "$2")"; printf "%s" "$uuid"','bash',str(profile),str(export)],env=env,capture_output=True,text=True)
  if not valid:
   assert result.returncode and not export.exists() and not result.stdout, result
   assert 'iOS signing profile:' in result.stderr, result
   return
  assert result.returncode==0 and result.stdout==uuid, result
  options=plistlib.loads(export.read_bytes())
  bundle='app.hatri.mobile'+('.rehearsal' if rehearsal=='1' else '')
  assert options==dict(method='app-store-connect',signingStyle='manual',teamID=team,signingCertificate='Apple Distribution',provisioningProfiles={bundle:uuid},manageAppVersionAndBuildNumber=False,**({'testFlightInternalTestingOnly':True} if internal=='1' else {})),options
 def candidate(rehearsal):
  return dict(TeamIdentifier=[team],UUID=uuid,ExpirationDate=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)+datetime.timedelta(days=1),Entitlements={'application-identifier':team+'.app.hatri.mobile'+('.rehearsal' if rehearsal else ''),'com.apple.developer.applesignin':['Default'],'get-task-allow':False})
 for rehearsal,internal in [('0','0'),('0','1'),('1','1')]:
  run(candidate(rehearsal=='1'),rehearsal,internal,True)
 base=candidate(True)
 run(base,'1','0',False)
 run(base,'0','1',False)
 run(base,'2','1',False)
 run(base,'1','2',False)
 for key,value in [('TeamIdentifier',['B123456789']),('UUID','bad'),('ExpirationDate',datetime.datetime(2000,1,1)),('ProvisionedDevices',[]),('ProvisionsAllDevices',True)]:
  run(dict(base,**{key:value}),'1','1',False)
 for key,value in [('application-identifier',team+'.app.hatri.mobile'),('get-task-allow',True),('com.apple.developer.applesignin',[])]:
  p=copy.deepcopy(base); p['Entitlements'][key]=value
  run(p,'1','1',False)
print('ok')
`],{cwd:root,encoding:'utf8'});
 assert.equal(result.trim(),'ok');
 const archive=read('scripts/archive-ios-candidate.sh');
 assert.match(archive,/uuid="\$\(python3 scripts\/prepare-ios-signing\.py "\$work\/profile\.plist" "\$work\/export\.plist"\)"/);
 assert.doesNotMatch(archive,/read -r uuid < <\(/);
 execFileSync('bash',['-n','scripts/archive-ios-candidate.sh'],{cwd:root});
});

test('Apple deletion preserves confirmed Firebase token and never skips fresh revocation on retry',async()=>{
 const source=read('src/account/auth.js');
 const code=source.slice(source.indexOf('async function iosPrepareDeletion'),source.indexOf('// Android uses the platform share sheet, not'));
 const user={providerData:[{providerId:'apple.com'}],uid:'cook',getIdToken:async fresh=>{assert.equal(fresh,undefined);return 'fresh-firebase-token'}};
 let error=null,requests=0;const events=[];
 const context=vm.createContext({user,iosAccountAdmission:async()=>events.push('admit'),iosProviderCredential:async provider=>{assert.equal(provider,'apple');return {credential:'credential',authorizationCode:'fresh-code'}},reauthenticateWithCredential:async(u,c)=>{assert.equal(u,user);assert.equal(c,'credential');events.push('reauth');return {user}},AbortSignal,Error,fetch:async(url,options)=>{requests++;assert.ok(url.endsWith('/private/apple/revoke'));assert.equal(options.headers.Authorization,'Bearer fresh-firebase-token');assert.equal(JSON.parse(options.body).authorizationCode,'fresh-code');return Response.json(error?{error}:{revoked:true},{status:error?503:200})}});
 vm.runInContext(code,context);
 assert.equal(await vm.runInContext('iosPrepareDeletion(user,()=>true,true)',context),'fresh-firebase-token');
 assert.equal(requests,1);
 error='apple_client_configuration';
 await assert.rejects(vm.runInContext('iosPrepareDeletion(user,()=>true)',context),/apple_client_configuration/);
 assert.equal(requests,2);
 assert.deepEqual(events,['admit','reauth','admit','reauth']);
 const worker=read('cloudflare/worker.mjs');
 assert.doesNotMatch(worker,/if\(alreadyErased\)return respond\(\{revoked:true\}/);
 assert.match(worker,/await revokeNativeAppleCode\(env,body.authorizationCode,subject\);\s+if\(!alreadyErased\)/);
});

test('iOS deletion continues after Apple confirmation and reports revocation failures before erasure',async()=>{
 const source=read('src/account/auth.js'),events=[],messages=[];
 const state={productionKitchen:true};
 const user={uid:'cook',providerData:[{providerId:'apple.com'}],getIdToken:async()=> 'verified-token',delete:async()=>events.push('identity')};
 let denied=true;
 const ctx=vm.createContext({state,auth:{currentUser:user},iosNative:true,AbortSignal,AbortController,setTimeout,clearTimeout,
  primaryCurrent:s=>s===state,accountDeletionReleased:()=>true,saveTimer:null,renderAccount(){},status(){},
  window:{confirm:()=>true,alert:m=>messages.push(m),toast:m=>messages.push(m)},
  iosAccountAdmission:async()=>{},iosProviderCredential:async()=>({credential:{},authorizationCode:'one-use'}),
  reauthenticateWithCredential:async()=>{events.push('reauth');return {user}},
  markProductionErased:()=>events.push('local'),
  fetch:async(url,options)=>{
   assert.equal(options.headers.Authorization,'Bearer verified-token');
   if(url.endsWith('/private/apple/revoke')){
    events.push('revoke');
    return denied?Response.json({error:'apple_code_invalid'},{status:409}):Response.json({revoked:true});
   }
   assert.ok(url.endsWith('/private/kitchen'));assert.equal(options.method,'DELETE');
   events.push('erase');return Response.json({erased:true});
  }});
 vm.runInContext(read('src/state/preferences.js'),ctx);
 vm.runInContext(source.slice(source.indexOf('async function iosPrepareDeletion'),source.indexOf('// Android uses the platform share sheet, not'))+
  source.slice(source.indexOf('async function deleteProductionAccount'),source.indexOf('function humanError(')),ctx);
 await vm.runInContext('deleteProductionAccount(state)',ctx);
 assert.deepEqual(events,['reauth','revoke']);assert.match(messages.pop(),/fresh code/);
 denied=false;events.length=0;
 await vm.runInContext('deleteProductionAccount(state)',ctx);
 assert.deepEqual(events,['reauth','revoke','erase','local','identity']);assert.match(messages.pop(),/was deleted/);
 assert.equal(state.deletionRunning,false);
});

test('protected preflight uses Linux and signed exports stay on Mac runners',()=>{
 const workflow=read('.github/workflows/native-preview.yml');
 const job=workflow.split('  ios-release:\n')[1].split('  ios-rehearsal:\n')[0];
 assert.ok(job.includes("    runs-on: ${{ inputs.platform == 'ios-preflight' && 'ubuntu-24.04' || (github.run_attempt == '1' && 'macos-26-intel' || 'macos-26') }}"));
 assert.match(job,/environment: ios-release/);
 assert.match(job,/run: node scripts\/verify-ios-release\.cjs --configuration/);
 assert.match(job,/run: node scripts\/verify-ios-release\.cjs\n/);
 assert.match(job,/Verify separate internal-only export support\n        if: inputs.platform == 'ios-internal'/);
});
