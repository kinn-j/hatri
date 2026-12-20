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
 const now=1000;let subject='different',revokeOk=true;const events=[];
 const fetcher=async(url,request)=>{
  assert.equal(request.redirect,'error');
  const fields=request.body; assert.equal(fields.get('client_id'),'app.hatri.mobile');
  assert.equal(fields.get('client_secret').split('.').length,3);
  events.push(url);
  if(url.endsWith('/token')){
   assert.equal(fields.get('code'),'code');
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
