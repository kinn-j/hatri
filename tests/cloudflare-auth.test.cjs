const {test}=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync,sign}=require('node:crypto');
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk=publicKey.export({format:'jwk'});
const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const now=Math.floor(Date.now()/1000);
const claims={aud:'hatri-5b44d',iss:'https://securetoken.google.com/hatri-5b44d',sub:'cook-123',iat:now-10,auth_time:now-20,exp:now+3600,firebase:{sign_in_provider:'google.com'}};
function token(overrides={},headerOverrides={}){
  const input=b64({alg:'RS256',kid:'test-key',...headerOverrides})+'.'+b64({...claims,...overrides});
  return input+'.'+sign('RSA-SHA256',Buffer.from(input),privateKey).toString('base64url');
}
const lookup=async kid=>kid==='test-key'?jwk:undefined;
test('Firebase token verification checks real RSA signatures and claims',async()=>{
  const {verifyFirebaseToken}=await import('../cloudflare/worker.mjs');
  assert.deepEqual(await verifyFirebaseToken(token(),lookup,now),{uid:'cook-123',provider:'google.com'});
  for(const change of [{aud:'wrong'},{iss:'wrong'},{sub:''},{exp:now},{iat:now+1},{auth_time:now+1},{firebase:{sign_in_provider:'google.com',tenant:'other'}}]){
    await assert.rejects(verifyFirebaseToken(token(change),lookup,now));
  }
  for(const header of [{alg:'none'},{alg:'HS256'},{kid:'unknown'},{crit:['unknown']}]) await assert.rejects(verifyFirebaseToken(token({},header),lookup,now));
  const [head,body,sig]=token().split('.');
  await assert.rejects(verifyFirebaseToken(head+'.'+b64({...claims,sub:'forged'})+'.'+sig,lookup,now));
  await assert.rejects(verifyFirebaseToken('not-a-token',lookup,now));
  await assert.rejects(verifyFirebaseToken(token(),async()=>{throw Error('unavailable')},now));
});
test('auth probe denies guests and writes and never accesses D1',async()=>{
  const {createWorker}=await import('../cloudflare/worker.mjs');
  const worker=createWorker(lookup);
  const request=(value,method='GET')=>new Request('https://example.test/auth/check',{method,headers:value?{Authorization:'Bearer '+value}:{}});
  const env={get DB(){throw Error('auth probe must not access database')}};
  for(const [value,method,status] of [[null,'GET',401],['invalid','GET',401],[token({firebase:{sign_in_provider:'anonymous'}}),'GET',403],[token(),'POST',405],[token(),'GET',200]]){
    const response=await worker.fetch(request(value,method),env);
    assert.equal(response.status,status);
    assert.equal(response.headers.get('cache-control'),'no-store');
    if(status===200)assert.deepEqual(await response.json(),{ok:true});
  }
});

test('browser probe CORS permits only the Hatri origin and authorization GET',async()=>{
  const {createWorker}=await import('../cloudflare/worker.mjs');
  const worker=createWorker(lookup);
  const origin='https://kinn-j.github.io';
  const preflight=(o,m='GET',h='authorization')=>new Request('https://example.test/auth/check',{method:'OPTIONS',headers:{Origin:o,'Access-Control-Request-Method':m,'Access-Control-Request-Headers':h}});
  const good=await worker.fetch(preflight(origin),{});
  assert.equal(good.status,204);
  assert.equal(good.headers.get('access-control-allow-origin'),origin);
  assert.equal(good.headers.get('access-control-allow-headers'),'Authorization');
  for(const req of [preflight('https://evil.example'),preflight(origin,'POST'),preflight(origin,'authorization','x-other')]){
    assert.equal((await worker.fetch(req,{})).status,403);
  }
  for(const o of [origin,'https://evil.example']){
    const response=await worker.fetch(new Request('https://example.test/auth/check',{headers:{Origin:o,Authorization:'Bearer '+token()}}),{});
    assert.equal(response.status,200);
    assert.equal(response.headers.get('access-control-allow-origin'),o===origin?origin:null);
    assert.equal(response.headers.get('vary'),'Origin');
  }
});

 test('auth rejection diagnostics expose only fixed codes and preserve generic responses',async()=>{
  const {createWorker}=await import('../cloudflare/worker.mjs');
  const events=[];
  const worker=createWorker(lookup,code=>events.push(code));
  for(const [value,code] of [[null,'missing_or_malformed_bearer'],['invalid','token_format'],[token({aud:'wrong'}),'claims'],[token({}, {kid:'unknown'}),'unknown_key']]){
    const response=await worker.fetch(new Request('https://example.test/auth/check',{headers:value?{Authorization:'Bearer '+value}:{}}),{});
    assert.equal(response.status,401);
    assert.deepEqual(await response.json(),{error:'unauthorized'});
    assert.equal(events.at(-1),code);
  }
  const failed=createWorker(async()=>{throw Error('private upstream detail')},code=>events.push(code));
  assert.equal((await failed.fetch(new Request('https://example.test/auth/check',{headers:{Authorization:'Bearer '+token()}}),{})).status,401);
  assert.equal(events.at(-1),'verification_runtime');
});

 test('default Google key retrieval exercises production path and classifies runtime failures',async()=>{
  const {createWorker}=await import('../cloudflare/worker.mjs');
  const events=[];
  const worker=createWorker(undefined,code=>events.push(code));
  const request=()=>new Request('https://example.test/auth/check',{headers:{Authorization:'Bearer '+token()}});
  const original=globalThis.fetch;
  try {
    globalThis.fetch=async()=>{throw Error('private network detail')};
    assert.equal((await worker.fetch(request(),{})).status,401);
    assert.equal(events.at(-1),'key_fetch');
    globalThis.fetch=async()=>new Response('not JSON');
    assert.equal((await worker.fetch(request(),{})).status,401);
    assert.equal(events.at(-1),'key_response_parse');
    globalThis.fetch=async url=>{
      assert.equal(url,'https://www.googleapis.com/service_accounts/v1/metadata/jwk/securetoken@system.gserviceaccount.com');
      return Response.json({keys:[{...jwk,kid:'test-key',alg:'RS256',use:'sig'}]});
    };
    assert.equal((await worker.fetch(request(),{})).status,200);
    const bad=createWorker(async()=>({kty:'RSA',n:'invalid'}),code=>events.push(code));
    assert.equal((await bad.fetch(request(),{})).status,401);
    assert.equal(events.at(-1),'key_import');
  } finally { globalThis.fetch=original; }
});

test('Google key retrieval works on older Workers and falls back without following redirects',async()=>{
  const {createGoogleKeyLookup,createWorker}=await import('../cloudflare/worker.mjs');
  let time=1000, calls=[];
  const key={...jwk,kid:'test-key',alg:'RS256',use:'sig'};
  const lookup=createGoogleKeyLookup(async(url,options)=>{
    calls.push(url);
    assert.equal(options.redirect,'manual');
    assert.ok(options.signal);
    assert.equal(options.headers,undefined);
    if(calls.length===1)return new Response(null,{status:302,headers:{Location:'https://untrusted.example/'}});
    return Response.json({keys:[key]},{headers:{'Cache-Control':'public, max-age=60','Age':'10'}});
  },()=>time);
  const worker=createWorker(lookup);
  const request=()=>new Request('https://example.test/auth/check',{headers:{Authorization:'Bearer '+token()}});
  assert.equal((await worker.fetch(request(),{})).status,200);
  assert.equal(calls.length,2);
  assert.equal(calls[0],'https://www.googleapis.com/service_accounts/v1/metadata/jwk/securetoken@system.gserviceaccount.com');
  assert.equal(calls[1],'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  assert.equal((await worker.fetch(request(),{})).status,200);
  assert.equal(calls.length,2);
  assert.equal(await lookup('unknown'),undefined);
  time+=50000;
  assert.equal((await worker.fetch(request(),{})).status,200);
  assert.equal(calls.length,3);
});
test('expired keys fail closed during outage and recover on next request',async()=>{
  const {createGoogleKeyLookup,createWorker}=await import('../cloudflare/worker.mjs');
  let time=0, outage=false, calls=0;
  const lookup=createGoogleKeyLookup(async()=>{
    calls++;
    if(outage)throw Error('network failure');
    return Response.json({keys:[{...jwk,kid:'test-key'}]},{headers:{'Cache-Control':'max-age=1'}});
  },()=>time);
  const worker=createWorker(lookup);
  const request=()=>new Request('https://example.test/auth/check',{headers:{Authorization:'Bearer '+token()}});
  assert.equal((await worker.fetch(request(),{})).status,200);
  time=1000;outage=true;
  assert.equal((await worker.fetch(request(),{})).status,401);
  assert.equal(calls,3);
  outage=false;
  assert.equal((await worker.fetch(request(),{})).status,200);
  assert.equal(calls,4);
});

test('private preferences pilot is disabled by default and rejects foreign accounts without D1 access',async()=>{
  const {createWorker}=await import('../cloudflare/worker.mjs');
  const worker=createWorker(lookup),base='https://example.test/private/preferences';
  const req=(value,method='GET',body,origin)=>new Request(base,{method,headers:{...(value?{Authorization:'Bearer '+value}:{}),...(body?{'Content-Type':'application/json'}:{}),...(origin?{Origin:origin}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const env={PRIVATE_PREFERENCES_PILOT:'1',PRIVATE_PREFERENCES_TEST_UID:'cook-123',get DB(){throw Error('unexpected DB access')}};
  assert.equal((await worker.fetch(req(token()),{})).status,503);
  assert.equal((await worker.fetch(req(null),env)).status,401);
  assert.equal((await worker.fetch(req(token({sub:'other'})),env)).status,403);
  assert.equal((await worker.fetch(req(token({firebase:{sign_in_provider:'anonymous'}})),env)).status,403);
  assert.equal((await worker.fetch(req(token(),'GET',undefined,'https://evil.test'),env)).status,403);
  assert.equal((await worker.fetch(req(token(),'DELETE'),env)).status,405);
  assert.equal((await worker.fetch(req(token(),'PUT',{uid:'other'}),env)).status,400);
});
test('private preferences use authenticated UID and revision CAS, with bounded JSON',async()=>{
  const {createWorker}=await import('../cloudflare/worker.mjs');
  const worker=createWorker(lookup),rows=new Map(),calls=[];
  const env={PRIVATE_PREFERENCES_PILOT:'1',PRIVATE_PREFERENCES_TEST_UID:'cook-123',DB:{prepare(sql){return {bind(...args){calls.push({sql,args});return {
    first:async()=>rows.get(args[0])||null,
    run:async()=>{
      if(sql.startsWith('INSERT')){const [uid,payload]=args;if(rows.has(uid))return {meta:{changes:0}};rows.set(uid,{revision:1,payload});return {meta:{changes:1}};}
      const [payload,,uid,revision]=args;const row=rows.get(uid);
      if(!row||row.revision!==revision||row.payload===payload)return {meta:{changes:0}};
      rows.set(uid,{revision:revision+1,payload});return {meta:{changes:1}};
    }
  };}};}}};
  const prefs={core:{have:{salt:1},cart:{},cartMeals:[],tableSelections:[],savedRecipes:{},cuis:{},hostel:false,nonveg:false,app:{}},filters:{},choices:{},ratings:{}};
  const req=(method,body)=>new Request('https://example.test/private/preferences',{method,headers:{Authorization:'Bearer '+token(),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  rows.set('other',{revision:7,payload:JSON.stringify(prefs)});
  const empty=await worker.fetch(req('GET'),env);assert.deepEqual(await empty.json(),{revision:0,preferences:null});
  const create=await worker.fetch(req('PUT',{expectedRevision:0,preferences:prefs}),env);assert.equal(create.status,200);assert.deepEqual(await create.json(),{revision:1});
  const read=await worker.fetch(req('GET'),env);assert.equal(read.headers.get('cache-control'),'no-store');assert.deepEqual(await read.json(),{revision:1,preferences:prefs});
  const changed=JSON.parse(JSON.stringify(prefs));changed.core.have.oil=1;
  assert.equal((await worker.fetch(req('PUT',{expectedRevision:0,preferences:changed}),env)).status,409);
  assert.deepEqual(await (await worker.fetch(req('PUT',{expectedRevision:1,preferences:prefs}),env)).json(),{revision:1});
  assert.deepEqual(await (await worker.fetch(req('PUT',{expectedRevision:1,preferences:changed}),env)).json(),{revision:2});
  assert.equal(rows.get('other').revision,7);
  const before=calls.length;
  const oversized=await worker.fetch(req('PUT',{expectedRevision:2,preferences:{...prefs,ratings:{big:'x'.repeat(263000)}}}),env);assert.equal(oversized.status,413);
  const bad=JSON.parse(JSON.stringify(prefs));bad.ratings=JSON.parse('{"__proto__":{"polluted":true}}');
  assert.equal((await worker.fetch(req('PUT',{expectedRevision:2,preferences:bad}),env)).status,400);
  assert.equal(calls.length,before);
});
test('private schema supports isolated revisions and additive rollback rehearsal in SQLite',()=>{
  const {spawnSync}=require('node:child_process'),path=require('node:path');
  const python=process.platform==='win32'?'python':'python3';
  const script="import sqlite3,sys,pathlib\ndb=sqlite3.connect(':memory:')\ndb.execute('CREATE TABLE unrelated(id INTEGER PRIMARY KEY)')\ndb.execute('INSERT INTO unrelated VALUES(1)')\nsql=pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')\ndb.executescript(sql)\ndb.executescript(sql)\ndb.execute('INSERT INTO hatri_private_preferences VALUES(?,?,?,?)',('a',1,'{}',0))\ndb.execute('INSERT INTO hatri_private_preferences VALUES(?,?,?,?)',('b',1,'{}',0))\nassert db.execute('UPDATE hatri_private_preferences SET revision=revision+1 WHERE uid=? AND revision=?',('a',1)).rowcount==1\nassert db.execute('UPDATE hatri_private_preferences SET revision=revision+1 WHERE uid=? AND revision=?',('a',1)).rowcount==0\nassert db.execute('SELECT revision FROM hatri_private_preferences WHERE uid=?',('b',)).fetchone()==(1,)\nassert db.execute('SELECT * FROM unrelated').fetchall()==[(1,)]";
  const r=spawnSync(python,['-c',script,path.join(__dirname,'../cloudflare/migrations/0002_private_preferences.sql')],{encoding:'utf8'});
  assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
});

test('rehearsal account lookup is fail-closed on revoked, disabled, missing and mismatched account data',async()=>{
 const {checkRehearsalAccount}=await import('../cloudflare/worker.mjs');
 const key='test-key-abcdefghijklmnop',id='cook-123';
 const lookup=async data=>checkRehearsalAccount('signed-test',id,100,key,async(url,opts)=>{
   assert.equal(url,'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+key);
   assert.equal(opts.redirect,'manual');assert.deepEqual(JSON.parse(opts.body),{idToken:'signed-test'});
   return Response.json(data);
 });
 assert.equal(await lookup({users:[{localId:id,validSince:'100',disabled:false}]}),true);
 for(const data of [{users:[]},{users:[{localId:id,validSince:'101'}]},{users:[{localId:id,validSince:'99',disabled:true}]},{users:[{localId:'other',validSince:'99'}]},{users:[{localId:id}]}])assert.equal(await lookup(data),false);
 assert.equal(await checkRehearsalAccount('signed-test',id,100,key,async()=>{throw Error('offline');}),false);
});
test('rehearsal is independently gated and denies unauthorized requests before storage',async()=>{
 const {createWorker}=await import('../cloudflare/worker.mjs');
 let checks=0;
 const worker=createWorker(lookup,()=>{},async()=>{checks++;return false;});
 const req=(t,method='GET')=>new Request('https://example.test/private/rehearsal',{method,headers:t?{Authorization:'Bearer '+t}:{}});
 const env={PRIVATE_PREFERENCES_PILOT:'1',PRIVATE_PRIMARY_REHEARSAL:'1',PRIVATE_PREFERENCES_TEST_UID:'cook-123',get DB(){throw Error('must not access DB')}};
 assert.equal((await worker.fetch(req(token()),{})).status,503);
 assert.equal((await worker.fetch(req(null),env)).status,401);
 assert.equal((await worker.fetch(req(token({sub:'other'})),env)).status,403);assert.equal(checks,0);
 assert.equal((await worker.fetch(req(token()),env)).status,403);assert.equal(checks,1);
});
test('rehearsal SQL tombstone prevents stale updates and recreation without touching backup',()=>{
 const {spawnSync}=require('node:child_process'),path=require('node:path');
 const code="import sqlite3,sys,pathlib\ndb=sqlite3.connect(':memory:')\ndb.execute('CREATE TABLE hatri_private_preferences(uid TEXT PRIMARY KEY,payload TEXT)')\ndb.execute(\"INSERT INTO hatri_private_preferences VALUES('a','keep')\")\ndb.executescript(pathlib.Path(sys.argv[1]).read_text())\ndb.execute(\"INSERT INTO hatri_primary_rehearsal VALUES('a',1,'{}',0)\")\nassert db.execute(\"UPDATE hatri_primary_rehearsal SET payload=NULL,deleted=1,revision=revision+1 WHERE uid=? AND revision=? AND deleted=0\",('a',1)).rowcount==1\nassert db.execute(\"UPDATE hatri_primary_rehearsal SET payload=?,revision=revision+1 WHERE uid=? AND revision=? AND deleted=0 AND payload<>?\",('{}','a',2,'{}')).rowcount==0\nassert db.execute(\"INSERT INTO hatri_primary_rehearsal(uid,revision,payload,deleted) VALUES(?,1,?,0) ON CONFLICT(uid) DO NOTHING\",('a','{}')).rowcount==0\nassert db.execute(\"SELECT payload FROM hatri_private_preferences\").fetchone()==('keep',)\nassert db.execute(\"SELECT revision,payload,deleted FROM hatri_primary_rehearsal\").fetchone()==(2,None,1)";
 const r=spawnSync(process.platform==='win32'?'python':'python3',['-c',code,path.join(__dirname,'../cloudflare/migrations/0003_primary_rehearsal.sql')],{encoding:'utf8'});
 assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
});

test('rehearsal diagnostics distinguish safe account-lookup failures without leaking upstream contents',async()=>{
 const {checkRehearsalAccount}=await import('../cloudflare/worker.mjs');
 const key='test-key-abcdefghijklmnop',uid='cook-123';
 const cases=[
   [undefined,null,'key_missing'],
   [' bad ',null,'key_format'],
   [key,{status:403,data:{error:{message:'private detail',details:[{reason:'API_KEY_HTTP_REFERRER_BLOCKED'}]}}},'key_restricted'],
   [key,{status:400,data:{error:{details:[{reason:'API_KEY_INVALID'}]}}},'key_invalid'],
   [key,{status:403,data:{error:{details:[{reason:'SERVICE_DISABLED'}]}}},'api_disabled'],
   [key,{status:403,data:{error:{message:'private detail'}}},'lookup_denied'],
   [key,{status:429,data:{}},'lookup_unavailable'],
   [key,{status:200,data:{users:[{localId:uid}]}},'revocation_metadata_missing'],
   [key,{status:200,data:{users:[{localId:uid,validSince:100}]}},'revocation_metadata_invalid'],
   [key,{status:200,data:{users:[{localId:uid,validSince:'101'}]}},'session_revoked'],
   [key,{status:200,data:{users:[{localId:uid,disabled:true,validSince:'99'}]}},'account_disabled'],
   [key,{status:200,data:{users:[{localId:'other',validSince:'99'}]}},'account_mismatch'],
   [key,{status:200,data:{users:[]}},'account_missing'],
   [key,{status:200,data:{}},'lookup_response_invalid'],
   [key,{status:200,data:{users:[{localId:uid,validSince:'100',disabled:false}]}},null]
 ];
 for(const [configured,fixture,expected] of cases){
   const reasons=[];let calls=0;
   const result=await checkRehearsalAccount('token',uid,100,configured,async()=>{
     calls++;return Response.json(fixture.data,{status:fixture.status});
   },reason=>reasons.push(reason));
   assert.equal(result,expected===null);
   assert.deepEqual(reasons,expected===null?[]:[expected]);
   assert.equal(calls,fixture?1:0);
 }
});
test('rehearsal only exposes fixed diagnostics to the verified allowlisted account and never reads D1 after denial',async()=>{
 const {createWorker}=await import('../cloudflare/worker.mjs');
 let reads=0;
 const env={PRIVATE_PREFERENCES_PILOT:'1',PRIVATE_PRIMARY_REHEARSAL:'1',PRIVATE_PREFERENCES_TEST_UID:'cook-123',get DB(){reads++;throw Error('must not access DB')}};
 const request=t=>new Request('https://example.test/private/rehearsal',{headers:{Authorization:'Bearer '+t}});
 const worker=createWorker(lookup,()=>{},async(_token,_uid,_time,_key,_fetch,report)=>{report('private upstream data');report('key_restricted');return false;});
 const denied=await worker.fetch(request(token()),env);
 assert.equal(denied.status,403);assert.deepEqual(await denied.json(),{error:'account_check_failed',reason:'key_restricted'});
 const other=await worker.fetch(request(token({sub:'other'})),env);
 assert.equal(other.status,403);assert.deepEqual(await other.json(),{error:'forbidden'});
 const forged=createWorker(lookup,()=>{},async()=>({ok:true}));
 const invalid=await forged.fetch(request(token()),env);
 assert.equal(invalid.status,403);assert.equal(reads,0);
});

const primaryEpoch='test-epoch-123456789';
const primaryPayload={core:{have:{salt:1},cart:{},cartMeals:[],tableSelections:[],savedRecipes:{},cuis:{},hostel:false,nonveg:false,app:{}},choices:{},filters:{},ratings:{}};
function typedPrimary(value){
 if(value===null)return {nullValue:null};
 if(Array.isArray(value))return {arrayValue:{values:value.map(typedPrimary)}};
 if(typeof value==='object')return {mapValue:{fields:Object.fromEntries(Object.entries(value).map(([k,v])=>[k,typedPrimary(v)]))}};
 if(typeof value==='boolean')return {booleanValue:value};
 if(typeof value==='string')return {stringValue:value};
 return Number.isSafeInteger(value)?{integerValue:String(value)}:{doubleValue:value};
}
test('primary source decoding preserves frozen preferences and fails closed on unsupported values',async()=>{
 const {decodePrimarySource}=await import('../cloudflare/worker.mjs');
 const fields=typedPrimary(primaryPayload).mapValue.fields;
 fields.updatedAt={timestampValue:'2026-12-08T00:00:00Z'};
 assert.deepEqual(decodePrimarySource(fields),primaryPayload);
 for(const value of [{integerValue:'9007199254740992'},{timestampValue:'2026-12-08T00:00:00Z'},{doubleValue:'NaN'},JSON.parse('{"mapValue":{"fields":{"__proto__":{"booleanValue":true}}}}'),{stringValue:'a',booleanValue:true}]){
   const altered={...fields,ratings:{mapValue:{fields:{bad:value}}}};
   assert.throws(()=>decodePrimarySource(altered),/source_invalid/);
 }
 assert.throws(()=>decodePrimarySource({...fields,unknown:{stringValue:'bad'}}),/source_invalid/);
});
test('primary API is disabled by default and requires verified account and administrative Firebase freeze before D1',async()=>{
 const {createWorker}=await import('../cloudflare/worker.mjs');
 let checks=0,locks=0,reads=0;
 const env={PRIVATE_PREFERENCES_PILOT:'1',PRIVATE_PRIMARY_MODE:'write',PRIVATE_PRIMARY_EPOCH:primaryEpoch,PRIVATE_PREFERENCES_TEST_UID:'cook-123',get DB(){reads++;throw Error('unexpected storage access')}};
 const req=(t,method='GET',body)=>new Request('https://example.test/private/primary',{method,headers:{...(t?{Authorization:'Bearer '+t}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const worker=createWorker(lookup,()=>{},async()=>{checks++;return true;},async()=>{locks++;return null;});
 assert.equal((await worker.fetch(req(token()),{})).status,503);
 assert.equal((await worker.fetch(req(null),env)).status,401);
 assert.equal((await worker.fetch(req(token({sub:'other'})),env)).status,403);
 assert.equal((await worker.fetch(req(token({firebase:{sign_in_provider:'anonymous'}})),env)).status,403);
 assert.equal(checks,0);assert.equal(locks,0);
 const revoked=createWorker(lookup,()=>{},async()=>false,async()=>{throw Error('must not check lock')});
 assert.equal((await revoked.fetch(req(token()),env)).status,403);
 const noLock=await worker.fetch(req(token()),env);
 assert.equal(noLock.status,409);assert.deepEqual(await noLock.json(),{error:'firebase_not_frozen'});
 const badLock=createWorker(lookup,()=>{},async()=>true,async()=>({mode:{stringValue:'frozen'},epoch:{stringValue:'wrong-epoch'}}));
 assert.equal((await badLock.fetch(req(token()),env)).status,409);
 const unavailable=createWorker(lookup,()=>{},async()=>true,async()=>{throw Error('network')});
 assert.equal((await unavailable.fetch(req(token()),env)).status,503);
 assert.equal((await worker.fetch(req(token(),'PUT',{expectedRevision:1,preferences:primaryPayload}),{PRIVATE_PREFERENCES_PILOT:'1',PRIVATE_PRIMARY_MODE:'read',PRIVATE_PRIMARY_EPOCH:primaryEpoch,PRIVATE_PREFERENCES_TEST_UID:'cook-123'})).status,503);
 assert.equal(reads,0);
});
test('primary API seeds only from frozen Firebase and enforces revision and epoch CAS',async()=>{
 const {createWorker}=await import('../cloudflare/worker.mjs');
 let row=null,sourceReads=0,lockReads=0,gateState='open',budgetUsed=0,denyBudget=false;
 const lock={mode:{stringValue:'frozen'},epoch:{stringValue:primaryEpoch}};
 const db={prepare(sql){if(sql.includes('hatri_primary_write_fence'))return {bind:epoch=>({first:async()=>{assert.equal(epoch,primaryEpoch);return gateState?{state:gateState}:null;}})};
 if(sql.includes('hatri_primary_daily_budget'))return {bind:(day,limit)=>({run:async()=>{assert.ok(Number.isSafeInteger(day));assert.equal(limit,500);if(denyBudget)return {meta:{changes:0}};budgetUsed++;return {meta:{changes:1}};}})};
 assert.match(sql,/hatri_primary_preferences/);return {bind(...args){return {
   first:async()=>{assert.equal(args[0],'cook-123');return row;},
   run:async()=>{
     if(sql.startsWith('INSERT')){
       const [uid,epoch,payload,updated_at]=args;
       assert.equal(uid,'cook-123');assert.equal(epoch,primaryEpoch);
       if(row)return {meta:{changes:0}};
       row={epoch,revision:1,payload,updated_at};return {meta:{changes:1}};
     }
     assert.match(sql,/AND epoch=\? AND revision=\? AND payload<>\? AND updated_at<=\?/);
     const [payload,updated_at,uid,epoch,revision,duplicate,cutoff]=args;
     assert.equal(uid,'cook-123');assert.equal(payload,duplicate);
     if(!row||row.epoch!==epoch||row.revision!==revision||row.payload===payload||row.updated_at>cutoff)return {meta:{changes:0}};
     row={epoch,revision:revision+1,payload,updated_at};return {meta:{changes:1}};
   }
 };}};}};
 const env={PRIVATE_PREFERENCES_PILOT:'1',PRIVATE_PRIMARY_MODE:'write',PRIVATE_PRIMARY_EPOCH:primaryEpoch,PRIVATE_PREFERENCES_TEST_UID:'cook-123',DB:db};
 const worker=createWorker(lookup,()=>{},async()=>true,async(_token,uid,path)=>{
   assert.equal(uid,'cook-123');
   if(path==='storageControl/primary'){lockReads++;return lock;}
   assert.equal(path,'preferences/app');sourceReads++;return typedPrimary(primaryPayload).mapValue.fields;
 });
 const send=async(method='GET',body,overrides={})=>worker.fetch(new Request('https://example.test/private/primary',{method,headers:{Authorization:'Bearer '+token(overrides),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),env);
 assert.deepEqual(await (await send()).json(),{revision:0,preferences:null});
 assert.equal((await send('PUT',{expectedRevision:1,preferences:primaryPayload})).status,409);
 assert.equal((await send('POST',{preferences:primaryPayload})).status,400);
 assert.equal((await send('POST',undefined,{auth_time:now-600})).status,403);
 const emptyStream=new ReadableStream({start(controller){controller.close();}});
 const seedRequest=new Request('https://example.test/private/primary',{
   method:'POST',headers:{Authorization:'Bearer '+token()},body:emptyStream,duplex:'half'
 });
 assert.notEqual(seedRequest.body,null);
 assert.deepEqual(await (await worker.fetch(seedRequest,env)).json(),{revision:1});
 assert.equal(sourceReads,1);assert.ok(lockReads>=2);
 assert.equal((await send('POST')).status,409);assert.equal(sourceReads,1);
 assert.deepEqual(await (await send()).json(),{revision:1,preferences:primaryPayload});
 const changed=structuredClone(primaryPayload);changed.core.have.water=1;
 // No sleeping: move the stored write time back in this isolated mock.
 row.updated_at=Date.now()-6000;
 assert.deepEqual(await (await send('PUT',{expectedRevision:1,preferences:changed})).json(),{revision:2});
 assert.equal((await send('PUT',{expectedRevision:1,preferences:primaryPayload})).status,409);
 assert.equal((await send('PUT',{expectedRevision:2,preferences:primaryPayload})).status,429);
 assert.deepEqual(await (await send('PUT',{expectedRevision:2,preferences:changed})).json(),{revision:2});
 assert.deepEqual(await (await send()).json(),{revision:2,preferences:changed});
 const recoveryReq=(method='GET')=>new Request('https://example.test/private/primary/recovery',{method,headers:{Authorization:'Bearer '+token()}});
 assert.equal((await worker.fetch(recoveryReq(),env)).status,409);
 const readEnv={...env,PRIVATE_PRIMARY_MODE:'read'};
 assert.equal((await worker.fetch(recoveryReq(),readEnv)).status,409);
 assert.equal((await worker.fetch(recoveryReq('POST'),readEnv)).status,405);
 gateState='closed';
 assert.equal((await send('PUT',{expectedRevision:2,preferences:primaryPayload})).status,409);
 const parity=await worker.fetch(recoveryReq(),readEnv);
 assert.deepEqual(await parity.json(),{epoch:primaryEpoch,revision:2,fence:'closed',matches:false});
 row.payload=JSON.stringify(primaryPayload);
 assert.deepEqual(await (await worker.fetch(recoveryReq(),readEnv)).json(),{epoch:primaryEpoch,revision:2,fence:'closed',matches:true});
 assert.ok(budgetUsed>0);denyBudget=true;
 assert.equal((await send()).status,429);denyBudget=false;
 gateState=null;assert.equal((await send()).status,503);gateState='closed';
 row.epoch='different-epoch-123456';
 assert.equal((await send()).status,409);
 assert.equal((await send('PUT',{expectedRevision:2,preferences:primaryPayload})).status,409);
});
test('primary SQL enforces epoch and revision, write pacing and separate backup/rehearsal tables',()=>{
 const {spawnSync}=require('node:child_process'),path=require('node:path');
 const code=[
   "import sqlite3,sys,pathlib",
   "db=sqlite3.connect(':memory:')",
   "db.execute('CREATE TABLE hatri_private_preferences(uid TEXT PRIMARY KEY,payload TEXT)')",
   "db.execute(\"INSERT INTO hatri_private_preferences VALUES('a','keep')\")",
   "db.execute('CREATE TABLE hatri_primary_rehearsal(uid TEXT PRIMARY KEY,deleted INTEGER)')",
   "db.execute(\"INSERT INTO hatri_primary_rehearsal VALUES('a',1)\")",
   "db.executescript(pathlib.Path(sys.argv[1]).read_text())",
   "db.execute(\"INSERT INTO hatri_primary_preferences VALUES('a','test-epoch-123456789',1,'{}',10000)\")",
   "sql='UPDATE hatri_primary_preferences SET payload=?,revision=revision+1,updated_at=? WHERE uid=? AND epoch=? AND revision=? AND payload<>? AND updated_at<=?'",
   "def attempt(epoch,revision,cutoff): return db.execute(sql,('{\\\"new\\\":1}',16000,'a',epoch,revision,'{\\\"new\\\":1}',cutoff)).rowcount",
   "assert attempt('wrong-epoch-123456',1,11000)==0",
   "assert attempt('test-epoch-123456789',1,9999)==0",
   "assert attempt('test-epoch-123456789',1,11000)==1",
   "assert attempt('test-epoch-123456789',1,20000)==0",
   "assert db.execute('SELECT revision FROM hatri_primary_preferences').fetchone()==(2,)",
   "assert db.execute('SELECT payload FROM hatri_private_preferences').fetchone()==('keep',)",
   "assert db.execute('SELECT deleted FROM hatri_primary_rehearsal').fetchone()==(1,)"
 ].join('\n');
 const result=spawnSync(process.platform==='win32'?'python':'python3',['-c',code,path.join(__dirname,'../cloudflare/migrations/0004_primary_preferences.sql')],{encoding:'utf8'});
 assert.ifError(result.error);assert.equal(result.status,0,result.stderr);
});

test('primary fence and daily budget are atomic in SQLite including older Worker SQL and terminal closure',()=>{
 const {spawnSync}=require('node:child_process'),path=require('node:path');
 const code="import sqlite3,sys,pathlib\ndb=sqlite3.connect(':memory:')\nfor f in sys.argv[1:]: db.executescript(pathlib.Path(f).read_text())\nepoch='test-epoch-123456789'\ndef blocked(sql,args=()):\n try: db.execute(sql,args)\n except sqlite3.IntegrityError: return\n raise AssertionError('unexpected mutation')\nseed='INSERT INTO hatri_primary_preferences VALUES(?,?,1,?,10000)'\nblocked(seed,('a',epoch,'{}'))\ndb.execute('INSERT INTO hatri_primary_write_fence VALUES(?,?)',(epoch,'open'))\ndb.execute(seed,('a',epoch,'{}'))\nold_update='UPDATE hatri_primary_preferences SET payload=?,revision=revision+1,updated_at=? WHERE uid=? AND epoch=? AND revision=? AND payload<>? AND updated_at<=?'\nargs=('{\"x\":1}',16000,'a',epoch,1,'{\"x\":1}',11000)\nassert db.execute(old_update,args).rowcount==1\ndb.execute('UPDATE hatri_primary_write_fence SET state=? WHERE epoch=?',('closed',epoch))\nblocked(old_update,('{}',22000,'a',epoch,2,'{}',17000))\nblocked(seed,('b',epoch,'{}'))\nblocked('UPDATE hatri_primary_write_fence SET state=? WHERE epoch=?',('open',epoch))\nblocked('INSERT OR REPLACE INTO hatri_primary_write_fence VALUES(?,?)',(epoch,'open'))\nblocked('DELETE FROM hatri_primary_write_fence WHERE epoch=?',(epoch,))\nassert db.execute('SELECT revision FROM hatri_primary_preferences').fetchone()==(2,)\nbudget='INSERT INTO hatri_primary_daily_budget(id,day,used) VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET day=excluded.day,used=CASE WHEN hatri_primary_daily_budget.day<excluded.day THEN 1 ELSE hatri_primary_daily_budget.used+1 END WHERE hatri_primary_daily_budget.day<excluded.day OR (hatri_primary_daily_budget.day=excluded.day AND hatri_primary_daily_budget.used<?)'\nassert sum(db.execute(budget,(100,500)).rowcount for _ in range(501))==500\nassert db.execute(budget,(99,500)).rowcount==0\nassert db.execute(budget,(101,500)).rowcount==1\nassert db.execute('SELECT day,used FROM hatri_primary_daily_budget').fetchone()==(101,1)\nassert db.execute(budget,(100,500)).rowcount==0\nassert db.execute(budget,(101,500)).rowcount==1";
 const dir=path.join(__dirname,'../cloudflare/migrations');
 const result=spawnSync(process.platform==='win32'?'python':'python3',['-c',code,path.join(dir,'0004_primary_preferences.sql'),path.join(dir,'0005_primary_fence_budget.sql')],{encoding:'utf8'});
 assert.ifError(result.error);assert.equal(result.status,0,result.stderr);
});

test('operator recovery requires exact closed row, frozen marker and explicit confirmation digests',async()=>{
 const {recoveryPlan,parseArgs,digest}=require('../scripts/primary-recovery.cjs');
 const {validPreferencePayload:validate}=await import('../cloudflare/worker.mjs');
 const uid='cook-123',epoch=primaryEpoch,revision=3;
 const target=structuredClone(primaryPayload);target.core.have.water=1;
 const row={uid,epoch,revision,state:'closed',payload:JSON.stringify(target)};
 const marker={mode:'frozen',epoch},source={...primaryPayload,updatedAt:{ignored:true}};
 const input={row,uid,epoch,revision,source,marker,validate};
 const plan=recoveryPlan(input);
 assert.equal(plan.matches,false);assert.equal(plan.sourceDigest,digest(primaryPayload));assert.equal(plan.targetDigest,digest(target));
 assert.equal(recoveryPlan({...input,source:target}).matches,true);
 assert.throws(()=>recoveryPlan({...input,row:{...row,state:'open'}}),/closed_row_required/);
 assert.throws(()=>recoveryPlan({...input,row:{...row,revision:2}}),/closed_row_required/);
 assert.throws(()=>recoveryPlan({...input,row:{...row,uid:'other'}}),/closed_row_required/);
 assert.throws(()=>recoveryPlan({...input,marker:null}),/firebase_not_frozen/);
 assert.throws(()=>recoveryPlan({...input,marker:{...marker,epoch:'wrong-epoch-123456'}}),/firebase_not_frozen/);
 assert.throws(()=>recoveryPlan({...input,source:{...source,unknown:true}}),/invalid_preferences/);
 const args=['--row','private.json','--uid',uid,'--epoch',epoch,'--revision','3'];
 assert.equal(parseArgs(args).apply,false);
 assert.throws(()=>parseArgs([...args,'--apply']),/confirmation_digests_required/);
 assert.equal(parseArgs([...args,'--apply','--expect-source',plan.sourceDigest,'--expect-target',plan.targetDigest]).apply,true);
 assert.throws(()=>parseArgs([...args,'--uid','other']),/invalid_arguments/);
 assert.throws(()=>parseArgs([...args,'--unknown','other']),/invalid_arguments/);
});

test('primary cohort is opt-in, bound to per-account epoch and independently read-only',async()=>{
 const {createWorker}=await import('../cloudflare/worker.mjs');
 const epoch='cohort-epoch-123456789', uid='cohort-cook';
 let enrollment={epoch,mode:'write'}, lockEpoch=epoch, checks=0, locks=0, dataReads=0, enrollmentReads=0;
 const db={prepare(sql){
   if(sql.includes('hatri_primary_enrollment'))return {bind:key=>({first:async()=>{enrollmentReads++;return key===uid?enrollment:null;}})};
   if(sql.includes('hatri_primary_write_fence'))return {bind:key=>({first:async()=>{assert.equal(key,epoch);return {state:'open'};}})};
   if(sql.includes('hatri_primary_daily_budget'))return {bind:()=>({run:async()=>({meta:{changes:1}})})};
   assert.match(sql,/hatri_primary_preferences/);
   return {bind:key=>({first:async()=>{assert.equal(key,uid);dataReads++;return {epoch,revision:4,updated_at:10000,payload:JSON.stringify(primaryPayload)};}})};
 }};
 const worker=createWorker(lookup,()=>{},async()=>{checks++;return true;},async(_token,key,tail)=>{
   locks++;assert.equal(key,uid);assert.equal(tail,'storageControl/primary');
   return {mode:{stringValue:'frozen'},epoch:{stringValue:lockEpoch}};
 });
 const env={PRIVATE_PREFERENCES_PILOT:'1',PRIVATE_PRIMARY_MODE:'write',PRIVATE_PRIMARY_EPOCH:primaryEpoch,PRIVATE_PREFERENCES_TEST_UID:'cook-123',DB:db};
 const cohort={...env,PRIVATE_PRIMARY_COHORT:'1'};
 const request=(key=uid,header,method='GET')=>new Request('https://example.test/private/primary',{method,headers:{Authorization:'Bearer '+token({sub:key}),...(header?{'X-Hatri-Primary-Epoch':header}:{})}});
 assert.equal((await worker.fetch(request(),env)).status,403);
 assert.equal(enrollmentReads,0);
 assert.equal((await worker.fetch(request('unlisted',epoch),cohort)).status,403);
 assert.equal(checks,0);
 assert.deepEqual(await (await worker.fetch(request(),cohort)).json(),{error:'primary_epoch_required'});
 assert.deepEqual(await (await worker.fetch(request(uid,primaryEpoch),cohort)).json(),{error:'primary_epoch_mismatch'});
 assert.equal(locks,0);assert.equal(dataReads,0);
 assert.deepEqual(await (await worker.fetch(request(uid,epoch),cohort)).json(),{revision:4,preferences:primaryPayload});
 assert.equal(dataReads,1);
 enrollment={epoch,mode:'read'};
 assert.deepEqual(await (await worker.fetch(request(uid,epoch,'POST'),cohort)).json(),{error:'primary_read_only'});
 enrollment={epoch,mode:'write'};
 assert.deepEqual(await (await worker.fetch(request(uid,epoch,'POST'),{...cohort,PRIVATE_PRIMARY_MODE:'read'})).json(),{error:'primary_read_only'});
 lockEpoch=primaryEpoch;
 assert.deepEqual(await (await worker.fetch(request(uid,epoch),cohort)).json(),{error:'firebase_not_frozen'});
 enrollment={epoch:primaryEpoch,mode:'write'};
 assert.equal((await worker.fetch(request(uid,primaryEpoch),cohort)).status,403);
 assert.equal(dataReads,1);
 const preflight=await worker.fetch(new Request('https://example.test/private/primary',{method:'OPTIONS',headers:{Origin:'https://kinn-j.github.io','Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization,x-hatri-primary-epoch'}}),cohort);
 assert.equal(preflight.status,204);
 assert.match(preflight.headers.get('Access-Control-Allow-Headers'),/X-Hatri-Primary-Epoch/);
});
test('primary cohort SQL leaves live pilot untouched and archives terminal rows atomically',()=>{
 const {spawnSync}=require('node:child_process'),path=require('node:path');
 const code=[
 'import sqlite3,sys,pathlib',
 'db=sqlite3.connect(":memory:")',
 'for f in sys.argv[1:3]: db.executescript(pathlib.Path(f).read_text())',
 'old="legacy-epoch-123456789"; new="cohort-epoch-123456789"; other="other-epoch-123456789"; third="third-epoch-123456789"',
 'db.execute("INSERT INTO hatri_primary_write_fence VALUES(?,?)",(old,"open"))',
 'db.execute("INSERT INTO hatri_primary_preferences VALUES(?,?,?,?,?)",("pilot",old,5,"{}",12345))',
 'for _ in range(2): db.executescript(pathlib.Path(sys.argv[3]).read_text())',
 'assert db.execute("SELECT revision FROM hatri_primary_preferences").fetchone()==(5,)',
 'assert db.execute("SELECT count(*) FROM hatri_primary_enrollment").fetchone()==(0,)',
 'def blocked(sql,args):',
 ' try: db.execute(sql,args)',
 ' except sqlite3.IntegrityError: return',
 ' raise AssertionError("unexpected mutation")',
 'enroll="INSERT INTO hatri_primary_enrollment VALUES(?,?,?)"',
 'rearm="INSERT INTO hatri_primary_rearm VALUES(?,?,?,?)"',
 'blocked(enroll,("pilot",new,"read"))',
 'blocked(rearm,("pilot",old,5,new))',
 'db.execute("UPDATE hatri_primary_write_fence SET state=? WHERE epoch=?",("closed",old))',
 'blocked(rearm,("pilot",old,4,new))',
 'db.execute(rearm,("pilot",old,5,new))',
 'assert db.execute("SELECT revision,payload,updated_at FROM hatri_primary_archive WHERE uid=?",("pilot",)).fetchone()==(5,"{}",12345)',
 'assert db.execute("SELECT count(*) FROM hatri_primary_preferences").fetchone()==(0,)',
 'assert db.execute("SELECT epoch,mode FROM hatri_primary_enrollment WHERE uid=?",("pilot",)).fetchone()==(new,"read")',
 'assert db.execute("SELECT count(*) FROM hatri_primary_write_fence WHERE epoch=?",(new,)).fetchone()==(0,)',
 'blocked(enroll,("another",new,"read"))',
 'blocked("UPDATE hatri_primary_enrollment SET epoch=? WHERE uid=?",(other,"pilot"))',
 'blocked("INSERT OR REPLACE INTO hatri_primary_enrollment VALUES(?,?,?)",("pilot",other,"read"))',
 'db.execute("INSERT INTO hatri_primary_write_fence VALUES(?,?)",(new,"open"))',
 'db.execute("INSERT INTO hatri_primary_preferences VALUES(?,?,?,?,?)",("pilot",new,1,"{}",20000))',
 'blocked(rearm,("pilot",new,1,other))',
 'db.execute("UPDATE hatri_primary_write_fence SET state=? WHERE epoch=?",("closed",new))',
 'db.execute(rearm,("pilot",new,1,other))',
 'assert db.execute("SELECT count(*) FROM hatri_primary_archive").fetchone()==(2,)',
 'assert db.execute("SELECT epoch,mode FROM hatri_primary_enrollment WHERE uid=?",("pilot",)).fetchone()==(other,"read")',
 'db.execute(enroll,("another",third,"read"))',
 'assert db.execute("SELECT count(*) FROM hatri_primary_enrollment").fetchone()==(2,)',
 ].join('\n');
 const dir=path.join(__dirname,'../cloudflare/migrations');
 const result=spawnSync(process.platform==='win32'?'python':'python3',['-c',code,path.join(dir,'0004_primary_preferences.sql'),path.join(dir,'0005_primary_fence_budget.sql'),path.join(dir,'0006_primary_cohort_archive.sql')],{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr||String(result.error||''));
});


test('fresh-launch kitchen erasure is gated, authenticated, recent and account-scoped',async()=>{
 const {createWorker}=await import('../cloudflare/worker.mjs');
 const worker=createWorker(lookup,()=>{},async(_token,uid)=>uid!=='revoked');
 let missingSchema=false,missingExplore=false;
 const erased=new Set(),rows=new Map([['cook-123',{revision:1,payload:JSON.stringify(primaryPayload),updated_at:10000}],['other',{revision:1,payload:JSON.stringify(primaryPayload),updated_at:10000}]]);
 const db={prepare(sql){return {bind(...args){return {
   all:async()=>{assert.match(sql,/sqlite_master/);return {results:(missingSchema?args.slice(1):missingExplore?args.filter(name=>name!=="hatri_explore_profile_erasure"):args).map(name=>({name}))};},
   first:async()=>{if(sql.includes('hatri_kitchen_erasure'))return erased.has(args[0])?{erased:1}:null;if(sql.includes('hatri_kitchens'))return rows.get(args[0])||null;throw Error('unexpected read');},
   run:async()=>{if(sql.includes('hatri_kitchen_daily_budget'))return {meta:{changes:1}};
     if(sql.startsWith('INSERT INTO hatri_kitchen_erasure')){const changed=!erased.has(args[0]);erased.add(args[0]);rows.delete(args[0]);return {meta:{changes:changed?1:0}};}
     throw Error('unexpected mutation');
   }
 };}};}};
 const env={PRODUCTION_KITCHEN_MODE:'write',DB:db};
 const enabled={...env,PRODUCTION_KITCHEN_ERASURE:'1',PRODUCTION_LEGACY_RETIRED:'1',PRODUCTION_DISCUSSIONS:'1',PRODUCTION_ACTIVITY:'1',PRODUCTION_MEDIA:'1',MEDIA:{head(){},get(){},put(){},delete(){}}};
 const req=(method,claims={},body,origin='https://kinn-j.github.io')=>new Request('https://example.test/private/kitchen',{method,headers:{Authorization:'Bearer '+token(claims),Origin:origin,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 assert.equal((await worker.fetch(req('DELETE'),env)).status,405);
 assert.equal((await worker.fetch(req('DELETE'),{...enabled,PRODUCTION_KITCHEN_MODE:'read'})).status,405);
 assert.equal((await worker.fetch(req('DELETE'),{...enabled,PRODUCTION_LEGACY_RETIRED:'0'})).status,405);
 assert.equal((await worker.fetch(req('DELETE'),{...enabled,PRIVATE_PREFERENCES_PILOT:'1'})).status,405);
 assert.equal((await worker.fetch(req('DELETE'),{...enabled,PRODUCTION_MEDIA:'0'})).status,405);
 assert.equal((await worker.fetch(req('DELETE'),{...enabled,MEDIA:undefined})).status,503);
 missingSchema=true;assert.equal((await worker.fetch(req('DELETE'),enabled)).status,503);missingSchema=false;
 missingExplore=true;
 const unavailable=await worker.fetch(new Request('https://example.test/launch/status'),enabled);
 assert.equal(unavailable.status,503);assert.equal((await unavailable.json()).schema.explore,false);
 assert.equal((await worker.fetch(req('DELETE'),enabled)).status,503);
 assert.equal(erased.size,0,'missing Explore schema must not create a terminal erasure fence');
 missingExplore=false;
 assert.equal((await worker.fetch(new Request('https://example.test/private/kitchen',{method:'DELETE'}),enabled)).status,401);
 assert.equal((await worker.fetch(req('DELETE',{sub:'guest-only',firebase:{sign_in_provider:'anonymous'}}),enabled)).status,200);
 assert.equal(erased.has('guest-only'),true);erased.delete('guest-only');
 assert.equal((await worker.fetch(req('DELETE',{auth_time:now-600}),enabled)).status,403);
 assert.equal((await worker.fetch(req('DELETE',{sub:'revoked'}),enabled)).status,403);
 assert.equal((await worker.fetch(req('DELETE',{}, {uid:'other'}),enabled)).status,400);
 assert.equal((await worker.fetch(req('DELETE',{},undefined,'https://evil.test'),enabled)).status,403);
 assert.equal(erased.size,0);
 for(let i=0;i<2;i++){
   const response=await worker.fetch(req('DELETE'),enabled);
   assert.equal(response.status,200);assert.deepEqual(await response.json(),{erased:true});
 }
 assert.equal(rows.has('cook-123'),false);assert.equal(rows.has('other'),true);
 for(const method of ['GET','POST','PUT']){
   const response=await worker.fetch(req(method,{},method==='PUT'?{expectedRevision:1,preferences:primaryPayload}:undefined),env);
   assert.equal(response.status,410);assert.deepEqual(await response.json(),{error:'kitchen_erased'});
 }
 assert.equal((await worker.fetch(req('GET',{sub:'other'}),env)).status,200);
 const preflight=await worker.fetch(new Request('https://example.test/private/kitchen',{method:'OPTIONS',headers:{Origin:'https://kinn-j.github.io','Access-Control-Request-Method':'DELETE','Access-Control-Request-Headers':'authorization'}}),enabled);
 assert.equal(preflight.status,204);assert.match(preflight.headers.get('Access-Control-Allow-Methods'),/DELETE/);
});

test('fresh-launch kitchen erasure SQL atomically removes payload and rejects stale recreation',()=>{
 const {spawnSync}=require('node:child_process'),path=require('node:path');
 const code=[
 'import sqlite3,sys,pathlib',
 'db=sqlite3.connect(":memory:")',
 'for f in sys.argv[1:]: db.executescript(pathlib.Path(f).read_text())',
 'db.executescript(pathlib.Path(sys.argv[2]).read_text())',
 'db.execute("CREATE TABLE unrelated(uid TEXT PRIMARY KEY,payload TEXT)")',
 'db.execute("INSERT INTO unrelated VALUES(?,?)",("a","keep"))',
 'seed="INSERT INTO hatri_kitchens VALUES(?,1,?,0) ON CONFLICT(uid) DO NOTHING"',
 'db.execute(seed,("a","{}"))',
 'db.execute(seed,("b","{}"))',
 'erase="INSERT INTO hatri_kitchen_erasure VALUES(?,?) ON CONFLICT(uid) DO NOTHING"',
 'assert db.execute(erase,("a",100)).rowcount==1',
 'assert db.execute(erase,("a",200)).rowcount==0',
 'assert db.execute("SELECT uid FROM hatri_kitchens").fetchall()==[("b",)]',
 'assert db.execute("SELECT erased_at FROM hatri_kitchen_erasure WHERE uid=?",("a",)).fetchone()==(100,)',
 'assert db.execute("UPDATE hatri_kitchens SET revision=2 WHERE uid=?",("a",)).rowcount==0',
 'for sql,args in [(seed,("a","{}")),("INSERT OR REPLACE INTO hatri_kitchens VALUES(?,1,?,0)",("a","{}")),("UPDATE hatri_kitchens SET uid=? WHERE uid=?",("a","b"))]:',
 ' try: db.execute(sql,args)',
 ' except sqlite3.IntegrityError as e: assert "kitchen_erased" in str(e)',
 ' else: raise AssertionError("erasure bypass")',
 'assert db.execute("SELECT uid FROM hatri_kitchens").fetchall()==[("b",)]',
 'assert db.execute("SELECT payload FROM unrelated WHERE uid=?",("a",)).fetchone()==("keep",)',
 'db.execute(erase,("never-created",300))',
 'try: db.execute(seed,("never-created","{}"))',
 'except sqlite3.IntegrityError: pass',
 'else: raise AssertionError("recreated erased account")'
 ].join('\n');
 const dir=path.join(__dirname,'../cloudflare/migrations');
 const result=spawnSync(process.platform==='win32'?'python':'python3',['-c',code,path.join(dir,'0007_fresh_launch_kitchens.sql'),path.join(dir,'0008_kitchen_erasure.sql')],{encoding:'utf8'});
 assert.ifError(result.error);assert.equal(result.status,0,result.stderr);
});


test('D1 discussion endpoint exercises real SQLite permissions, paging, cascade and account erasure',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
 const {createWorker}=await import('../cloudflare/worker.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-discussion-'));
 const file=path.join(dir,'test.sqlite');
 const python=process.platform==='win32'?'python':'python3';
 const migrations=path.join(__dirname,'../cloudflare/migrations');
 const code=[
 'import sqlite3,sys,json,pathlib',
 'db=sqlite3.connect(sys.argv[1])',
 'db.row_factory=sqlite3.Row',
 'db.execute("PRAGMA foreign_keys=ON")',
 'd=json.load(sys.stdin)',
 'if d["mode"]=="schema":',
 ' for f in d["files"]: db.executescript(pathlib.Path(f).read_text())',
 ' result={}',
 'else:',
 ' cur=db.execute(d["sql"],d["args"])',
 ' if d["mode"]=="first":',
 '  row=cur.fetchone();result=dict(row) if row else None',
 ' elif d["mode"]=="all": result={"results":[dict(r) for r in cur.fetchall()]}',
 ' else: result={"meta":{"changes":cur.rowcount}}',
 'db.commit()',
 'print(json.dumps(result))'
 ].join('\n');
 function sql(mode,query,args=[]){
   const input=mode==='schema'?{mode,files:args}:{mode,sql:query,args};
   const result=spawnSync(python,['-c',code,file],{input:JSON.stringify(input),encoding:'utf8'});
   if(result.status!==0)throw Error(result.stderr||String(result.error||'sqlite failure'));
   return JSON.parse(result.stdout);
 }
 try{
   sql('schema','',['0007_fresh_launch_kitchens.sql','0008_kitchen_erasure.sql','0009_discussions.sql','0009_discussions.sql','0010_activity.sql','0010_activity.sql','0011_media.sql','0011_media.sql'].map(x=>path.join(migrations,x)));
   const db={prepare(query){return {bind(...args){return {first:async()=>sql('first',query,args),all:async()=>sql('all',query,args),run:async()=>sql('run',query,args)};}};}};
   const worker=createWorker(lookup,()=>{},async(_token,uid)=>uid!=='revoked');
   const env={DB:db,PRODUCTION_DISCUSSIONS:'1'};
   const base='https://example.test/community/comments';
   const root='00000000-0000-4000-8000-000000000001',reply='00000000-0000-4000-8000-000000000002',other='00000000-0000-4000-8000-000000000003',extra='00000000-0000-4000-8000-000000000004';
   const guest={sub:'guest',firebase:{sign_in_provider:'anonymous'}},second={sub:'other'};
   function request(method,who,body,query='',origin='https://kinn-j.github.io'){
     return new Request(base+query,{method,headers:{Origin:origin,...(who===null?{}:{Authorization:'Bearer '+token(who)}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
   }
   const post=async(who,body,status=200)=>{const response=await worker.fetch(request('POST',who,{recipe:'Dal',...body}),env);assert.equal(response.status,status,JSON.stringify(await response.clone().json()));return response.json();};
   const read=async(who=null,query='?recipe=Dal')=>{const response=await worker.fetch(request('GET',who,undefined,query),env);assert.equal(response.status,200);return response.json();};
   assert.equal((await worker.fetch(request('GET',null,undefined,'?recipe=Dal'),{})).status,503);
   assert.equal((await worker.fetch(request('GET',null,undefined,'?recipe=Dal&limit=101'),env)).status,400);
   assert.equal((await worker.fetch(request('GET',null,undefined,'?recipe=Dal&recipe=Rice'),env)).status,400);
   assert.equal((await worker.fetch(request('GET',null,undefined,'?recipe=Dal','https://evil.test'),env)).status,403);
   assert.deepEqual(await read(),{items:[],next:null});
   sql('schema','',[path.join(migrations,'0015_discussion_public_profiles.sql')]);
   assert.deepEqual(await read(),{items:[],next:null,profileSharing:true});
   const ready=await worker.fetch(new Request('https://example.test/launch/status'),{...env,MEDIA:{head(){},put(){},get(){},delete(){}}});
   assert.equal(ready.status,200);
   assert.deepEqual(await ready.json(),{schema:{kitchen:true,discussions:true,activity:true,media:true,explore:false},enabled:{kitchen:false,discussions:true,erasure:false,activity:false,media:false},bindings:{media:true},legacy:{pilotDisabled:true,retired:false}});
   const unavailable=await worker.fetch(new Request('https://example.test/launch/status'),{DB:{prepare(){throw Error('unavailable')}}});
   assert.equal(unavailable.status,503);
   assert.equal((await worker.fetch(new Request('https://example.test/launch/status',{method:'POST'}),env)).status,400);
   const create={action:'create',id:root,parent:null,text:'Delicious'};
   await post(null,create,401);
   await post(guest,create,403);
   await post(guest,{action:'like',id:root,liked:true},403);
   await post({sub:'revoked'},create,403);
   await post({}, {...create,uid:'other'},400);
   await post({},create);
   await post({},create); // idempotent retry
   const budget=()=>sql('all','SELECT scope,used FROM hatri_discussion_budget ORDER BY scope');
   const before=budget();
   for(const body of [{...create,id:extra},{...create,id:extra,parent:root},{action:'edit',id:root}]){
     for(const [text,reason] of [['Kill yourself!','language'],['Chutiya1','language'],['2025550147','phone'],['+91 00000-00000','phone']]){
       assert.deepEqual(await post({}, {...body,text},400),{error:'community_text_rejected',reason});
     }
   }
   assert.deepEqual(budget(),before,'rejected messages consume no discussion write quota');
   assert.deepEqual((await read()).items.map(row=>row.text),['Delicious']);
   // Pre-policy content stays editable and deletable. Neither list nor direct
   // requests should expose the message or unsafe opt-in display name.
   sql('run','UPDATE hatri_discussion_messages SET body=?,public_name=? WHERE id=?',['2025550147','Chutiya1',root]);
   for(const row of [(await read()).items[0],(await read({},'?recipe=Dal&id='+root)).items[0]]){
     assert.equal(row.filtered,true);assert.equal(row.id,root);
     assert.equal(row.text,'Comment hidden');assert.equal(row.publicName,'Hatri cook');
   }
   assert.equal(sql('first','SELECT body FROM hatri_discussion_messages WHERE id=?',[root]).body,'2025550147');
   sql('run','UPDATE hatri_discussion_messages SET public_name=NULL WHERE id=?',[root]);
   await post({}, {action:'edit',id:root,text:'Delicious'});
   await post(second,create,409);
   await post(second,{action:'create',id:reply,parent:root,text:'Agreed'});
   const publicAuthor={...second,name:'Home Cook',picture:'https://lh3.googleusercontent.com/a/test-photo',email:'private@example.com'};
   await post(publicAuthor,{action:'create',id:other,parent:null,text:'Another comment',shareProfile:true});
   await post(second,{action:'create',id:extra,parent:reply,text:'Nested'},404);
   await post(second,{action:'create',id:extra,parent:root,recipe:'Rice',text:'Wrong recipe'},404);
   await post(second,{action:'edit',id:root,text:'Not mine'},403);
   await post(second,{action:'delete',id:root},403);
   await post({}, {action:'edit',id:root,text:'Really delicious'});
   await post(second,{action:'like',id:root,liked:true});
   await post(second,{action:'like',id:root,liked:true});
   await post(second,{action:'report',id:root,reason:'other'});
   await post({}, {action:'report',id:root,reason:'spam'},403);
   const publicRows=await read();
   assert.equal(publicRows.items.length,2);
   const publicRoot=publicRows.items.find(x=>x.id===root);
   assert.equal(publicRoot.text,'Really delicious');
   assert.equal(publicRoot.likes,1);assert.equal(publicRoot.replies,1);
   assert.equal(publicRoot.mine,false);assert.equal(publicRoot.liked,false);assert.equal(publicRoot.reported,false);
   assert.equal(Object.hasOwn(publicRoot,'uid'),false);
   assert.equal(publicRoot.publicName,null);assert.equal(publicRoot.publicPhoto,null);
   const shared=publicRows.items.find(x=>x.id===other);
   assert.equal(shared.publicName,'Home Cook');assert.equal(shared.publicPhoto,'https://lh3.googleusercontent.com/a/test-photo');
   assert.equal(Object.hasOwn(shared,'uid'),false);assert.equal(Object.hasOwn(shared,'email'),false);
   assert.equal((await read(second)).items.find(x=>x.id===root).liked,true);
   const direct=await read(second,'?recipe=Dal&id='+root);
   assert.equal(direct.items.length,1);assert.equal(direct.items[0].id,root);
   assert.equal(direct.items[0].liked,true);assert.equal(direct.next,null);
   assert.deepEqual(await read(null,'?recipe=Rice&id='+root),{items:[],next:null,profileSharing:true});
   assert.equal((await worker.fetch(request('GET',null,undefined,'?recipe=Dal&id='+root+'&limit=1'),env)).status,400);
   assert.equal((await read(second)).items.find(x=>x.id===root).reported,true);
   assert.equal((await read({})).items.find(x=>x.id===root).mine,true);
   assert.equal((await read(null,'?recipe=Dal&parent='+root)).items[0].id,reply);
   const page=await read(null,'?recipe=Dal&limit=1&sort=oldest');
   assert.equal(page.items.length,1);assert.equal(page.next,1);
   const next=await read(null,'?recipe=Dal&limit=1&sort=oldest&offset=1');
   assert.notEqual(next.items[0].id,page.items[0].id);assert.equal(next.next,null);
   await post(second,{action:'like',id:root,liked:false});
   assert.equal((await read()).items.find(x=>x.id===root).likes,0);
   await post(second,{action:'like',id:root,liked:true});
   sql('schema','',['0012_explore.sql','0016_community_blocks.sql','0017_ios_community_review.sql'].map(x=>path.join(migrations,x)));
   Object.assign(env,{PRODUCTION_COMMUNITY_REVIEW:'1',PRODUCTION_COMMUNITY_BLOCKING:'1',EXPLORE_INSTANT_PHOTOS:'1'});
   assert.equal((await read()).items.find(x=>x.id===root).replies,1);
   const live={...create,id:extra,parent:root,text:'Live reply'};
   assert.deepEqual(await post(second,live),{id:extra});
   for(const text of ['C.H.U.T.1.Y.A.123','202.555.0147']){
     assert.equal((await post(second,{action:'edit',id:extra,text},400)).error,'community_text_rejected');
   }
   assert.equal((await read(null,'?recipe=Dal&parent='+root)).items.find(x=>x.id===extra).text,live.text);
   assert.deepEqual(await post(second,{action:'edit',id:extra,text:'Updated reply'}),{id:extra});
   assert.equal((await read(null,'?recipe=Dal&parent='+root)).items.find(x=>x.id===extra).text,'Updated reply');
   assert.deepEqual(await post({}, {action:'edit',id:root,text:'Updated comment'}),{id:root});
   assert.equal((await read(second,'?recipe=Dal&id='+root)).items[0].text,'Updated comment');
   assert.equal((await read()).items.find(x=>x.id===root).replies,2);
   const viewer={sub:'moderation-test'};
   assert.equal((await read(viewer)).blocking,true);
   assert.deepEqual(await post(viewer,{action:'block',id:root}),{blocked:true});
   assert.equal((await read(viewer)).items.some(x=>x.id===root),false);
   assert.equal((await read(second)).items.some(x=>x.id===root),true);
   await post({}, {action:'delete',id:root});
   assert.equal((await read(null,'?recipe=Dal&parent='+root)).items.length,0);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_discussion_likes').n,0);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_discussion_reports').n,0);
   assert.deepEqual(await post({}, {...create,id:extra}),{id:extra});
   assert.equal((await read(null,'?recipe=Dal&id='+extra)).items[0].text,create.text);
   await post({}, {action:'like',id:other,liked:true});
   await post({}, {action:'report',id:other,reason:'spam'});
   sql('run','INSERT INTO hatri_kitchen_erasure(uid,erased_at) VALUES(?,?)',['cook-123',Date.now()]);
   assert.deepEqual((await read()).items.map(x=>x.id),[other]);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_discussion_likes').n,0);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_discussion_reports').n,0);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_discussion_budget WHERE scope=?',['user:cook-123']).n,0);
   await post({},create,410);
   assert.throws(()=>sql('run','INSERT INTO hatri_discussion_messages(id,recipe,parent_id,uid,body,created_at) VALUES(?,?,?,?,?,?)',[root,'Dal',null,'cook-123','Stale',1]),/kitchen_erased/);
   sql('run','UPDATE hatri_discussion_budget SET used=60 WHERE scope=?',['user:other']);
   await post(second,{action:'like',id:other,liked:true},429);
   const activityEnv={...env,PRODUCTION_ACTIVITY:'1'};
   const device='00000000-0000-4000-8000-000000000011',session='00000000-0000-4000-8000-000000000012';
   const consent={action:'consent',clientId:device,enabled:true};
   const event={action:'event',clientId:device,sessionId:session,sequence:1,event:'recipe_open',surface:'recipes',detail:'dal'};
   const person={sub:'activity-cook'};
   const send=async(who,body,status=200,e=activityEnv)=>{
     const response=await worker.fetch(new Request('https://example.test/private/activity',{method:'POST',headers:{Origin:'https://kinn-j.github.io','Content-Type':'application/json',...(who===null?{}:{Authorization:'Bearer '+token(who)})},body:JSON.stringify(body)}),e);
     assert.equal(response.status,status,JSON.stringify(await response.clone().json()));return response.json();
   };
   await send(person,consent,503,env);
   await send(null,consent,401);
   await send(guest,consent,403);
   await send({sub:'revoked'},consent,403);
   await send(person,{...event,detail:'arbitrary user search'},400);
   await send(person,{...consent,uid:'other'},400);
   assert.deepEqual(await send(person,event),{accepted:false});
   assert.deepEqual(await send(person,consent),{enabled:true});
   assert.deepEqual(await send(person,event),{accepted:true});
   assert.deepEqual(await send(person,event),{accepted:false});
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_activity_events').n,1);
   // Consent is per device, not transferable to a different device/account.
   assert.deepEqual(await send(second,event),{accepted:false});
   assert.deepEqual(await send(person,{...event,clientId:'00000000-0000-4000-8000-000000000099',sequence:2}),{accepted:false});
   assert.deepEqual(await send(person,{...consent,enabled:false}),{enabled:false});
   assert.deepEqual(await send(person,{...event,sequence:2}),{accepted:false});
   sql('run','UPDATE hatri_activity_budget SET used=1000');
   await send(person,consent,429);
   assert.deepEqual(await send(person,{...consent,enabled:false}),{enabled:false});
   // Retention job removes old events but leaves recent events/consent alone.
   sql('run','UPDATE hatri_activity_events SET created_at=?',[Date.now()-91*86400000]);
   const cleanup=[];await worker.scheduled({},activityEnv,{waitUntil(p){cleanup.push(p);}});await Promise.all(cleanup);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_activity_events').n,0);
   sql('run','UPDATE hatri_activity_budget SET used=1');
   await send(person,consent);assert.deepEqual(await send(person,event),{accepted:true});
   sql('run','INSERT INTO hatri_kitchen_erasure(uid,erased_at) VALUES(?,?)',['activity-cook',Date.now()]);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_activity_events').n,0);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_activity_consent WHERE uid=?',['activity-cook']).n,0);
   await send(person,consent,410);
   // The R2 API is tested against the same real SQLite schema, with an
   // immutable in-memory R2 fixture and an injected bounded duration reader.
   const {mediaResponse,mediaRange,videoHeader,cleanupMedia}=await import('../cloudflare/media.mjs');
   const objects=new Map();
   const bucket={
     async put(key,stream,opts){if(objects.has(key))return null;const bytes=new Uint8Array(await new Response(stream).arrayBuffer());const obj={bytes,size:bytes.length,etag:'fixed-etag',httpMetadata:opts.httpMetadata};objects.set(key,obj);return obj;},
     async head(key){return objects.get(key)||null;},
     async get(key,opts){const obj=objects.get(key);if(!obj||opts.onlyIf.etagMatches!==obj.etag)return null;const data=opts.range?obj.bytes.slice(opts.range.offset,opts.range.offset+opts.range.length):obj.bytes;return {...obj,body:new Response(data).body,arrayBuffer:async()=>data.buffer};},
     async delete(key){objects.delete(key);}
   };
   const mediaEnv={...env,MEDIA:bucket,PRODUCTION_MEDIA:'1'};
   const mediaBase='https://example.test/community/reels';
   const mediaUser={sub:'media-cook'},reporter={sub:'reporter'};
   const deps={verifyToken:async t=>{const {verifyFirebaseToken}=await import('../cloudflare/worker.mjs');return verifyFirebaseToken(t,lookup);},claimsFor:t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url')),accountCheck:async(_t,uid)=>uid!=='revoked',boundedJson:r=>r.json(),validateDuration:async(size,read)=>{assert.equal(size,32);assert.equal((await read(0,16)).length,16);return 10;}};
   const mediaReq=async(method,who,body,suffix='',expected=200,override=mediaEnv,extra={})=>{
     const request=new Request(mediaBase+suffix,{method,headers:{Origin:'https://kinn-j.github.io',...(who===null?{}:{Authorization:'Bearer '+token(who)}),...(body&&method==='POST'?{'Content-Type':'application/json'}:{}),...extra},...(body?{body:method==='POST'?JSON.stringify(body):body}:{})});
     const response=await mediaResponse(request,override,new URL(request.url),{'Content-Type':'application/json','Cache-Control':'no-store'},deps);
     assert.equal(response.status,expected,await response.clone().text());return response;
   };
   const draft={action:'start',title:'Dal',recipeName:'Dal',caption:'Lunch',credit:'Cook',subtitles:'',subtitleLanguage:'en',contentType:'video/mp4',sizeBytes:32};
   await mediaReq('POST',mediaUser,draft,'',503,env);
   await mediaReq('POST',mediaUser,{...draft,caption:'chutiya'},'',400);
   const timecode='WEBVTT\n\n00:00:00.000 --> 00:00:03.000\n';
   await mediaReq('POST',mediaUser,{...draft,subtitles:timecode+'202 555 0147'},'',400);
   await mediaReq('POST',mediaUser,{...draft,credit:'2025550147'},'',400);
   await mediaReq('POST',guest,draft,'',403);
   await mediaReq('POST',mediaUser,{...draft,uid:'other'},'',400);
   const {id}=await (await mediaReq('POST',mediaUser,{...draft,subtitles:timecode+'Add 1/2 tsp salt'})).json();
   await mediaReq('POST',mediaUser,draft,'',429);
   await mediaReq('GET',null,null,'/'+id+'/media',404);
   await mediaReq('POST',reporter,{action:'publish',id},'',403);
   await mediaReq('POST',mediaUser,{action:'publish',id},'',409);
   const video=new Uint8Array(32);new DataView(video.buffer).setUint32(0,16);video.set(Buffer.from('ftypisom'),4);
   assert.equal(videoHeader(video,'video/mp4'),true);
   assert.deepEqual(mediaRange('bytes=-5',32),{offset:27,length:5});
   assert.throws(()=>mediaRange('bytes=32-',32));
   await mediaReq('PUT',reporter,video,'/'+id+'/upload',404,mediaEnv,{'Content-Type':'video/mp4','Content-Length':'32'});
   await mediaReq('PUT',mediaUser,video,'/'+id+'/upload',400,mediaEnv,{'Content-Type':'video/mp4','Content-Length':'31'});
   await mediaReq('PUT',mediaUser,video,'/'+id+'/upload',200,mediaEnv,{'Content-Type':'video/mp4','Content-Length':'32'});
   await mediaReq('POST',mediaUser,{action:'publish',id});
   const list=await (await mediaReq('GET',null,null)).json();assert.equal(list.items.length,1);assert.equal(list.items[0].owner,false);assert.equal(Object.hasOwn(list.items[0],'uid'),false);
   assert.equal((await (await mediaReq('GET',mediaUser,null,'?mine=1')).json()).items[0].owner,true);
   const ranged=await mediaReq('GET',null,null,'/'+id+'/media',206,mediaEnv,{Range:'bytes=4-7'});assert.equal(ranged.headers.get('Content-Range'),'bytes 4-7/32');assert.equal(await ranged.text(),'ftyp');
   await mediaReq('GET',null,null,'/'+id+'/media',416,mediaEnv,{Range:'bytes=32-'});
   await mediaReq('POST',reporter,{action:'report',id,reason:'spam'});
   await mediaReq('POST',reporter,{action:'delete',id},'',403);
   await mediaReq('POST',mediaUser,{action:'edit',id,title:'Dal',recipeName:'Dal',caption:'Dinner',credit:'Cook'});
   sql('run','INSERT INTO hatri_kitchen_erasure(uid,erased_at) VALUES(?,?)',['media-cook',Date.now()]);
   assert.equal((await (await mediaReq('GET',null,null)).json()).items.length,0);
   await mediaReq('GET',null,null,'/'+id+'/media',404);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_media_reports').n,0);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_media_garbage').n,1);
   await mediaReq('POST',mediaUser,draft,'',410);
   // A failed physical deletion must leave the queue and reserved bytes intact.
   const later=Date.now()+2*3600000;
   await cleanupMedia({...mediaEnv,MEDIA:{...bucket,delete:async()=>{throw Error('temporary R2 failure');}}},later);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_media_garbage').n,1);
   await cleanupMedia(mediaEnv,later);
   assert.equal(sql('first','SELECT count(*) AS n FROM hatri_media_garbage').n,0);
   assert.equal(objects.size,0);


 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('new branded origins preserve the exact CORS boundary for every browser API',async()=>{
  const {createWorker}=await import('../cloudflare/worker.mjs');
  const worker=createWorker(lookup);
  const env={PRIVATE_PREFERENCES_PILOT:'1',PRIVATE_PRIMARY_REHEARSAL:'1',PRIVATE_PRIMARY_MODE:'write',PRIVATE_PRIMARY_EPOCH:'test-primary-epoch-12345',PRODUCTION_KITCHEN_MODE:'write',PRODUCTION_DISCUSSIONS:'1',PRODUCTION_ACTIVITY:'1',PRODUCTION_MEDIA:'1',MEDIA:{},DB:{}};
  const routes=[
    ['/auth/check','GET','authorization'],
    ['/private/preferences','PUT','authorization,content-type'],
    ['/private/rehearsal','PUT','authorization,content-type'],
    ['/private/primary','PUT','authorization,content-type,x-hatri-primary-epoch'],
    ['/private/primary/recovery','GET','authorization,x-hatri-primary-epoch'],
    ['/private/kitchen','PUT','authorization,content-type'],
    ['/community/comments','POST','authorization,content-type'],
    ['/private/activity','POST','authorization,content-type'],
    ['/community/reels','POST','authorization,content-type'],
    ['/community/explore','POST','authorization,content-type']
  ];
  for(const [path,method,headers] of routes){
    for(const origin of ['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app','https://hatri.app.evil.test','https://evil.test','http://hatri.app','null']){
      const r=await worker.fetch(new Request('https://example.test'+path,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':method,'Access-Control-Request-Headers':headers}}),env);
      const allowed=['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(origin);
      assert.equal(r.status,allowed?204:403,path+' '+origin);
      assert.equal(r.headers.get('Access-Control-Allow-Origin'),allowed?origin:null);
      assert.equal(r.headers.get('Vary'),'Origin');
    }
  }
  for(const [path,method,headers] of routes){
    for(const flag of [undefined,'0','1']){
      for(const origin of ['https://android.hatri.app','https://android.hatri.app.evil.test','https://localhost','capacitor://android.hatri.app']){
        const r=await worker.fetch(new Request('https://example.test'+path,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':method,'Access-Control-Request-Headers':headers}}),{...env,ANDROID_NATIVE_ENABLED:flag,ANDROID_NATIVE_COMMUNITY_ENABLED:'1'});
        const allowed=flag==='1'&&origin==='https://android.hatri.app'&&!path.startsWith('/community/');
        assert.equal(r.status,allowed?204:403,path+' '+origin+' '+flag);
        assert.equal(r.headers.get('Access-Control-Allow-Origin'),allowed?origin:null);
      }
    }
  }
  const nativeCommunityEnv={...env,PRIVATE_PREFERENCES_PILOT:'0',ANDROID_NATIVE_ENABLED:'1',ANDROID_NATIVE_COMMUNITY_ENABLED:'1',PRODUCTION_COMMUNITY_BLOCKING:'1',PRODUCTION_COMMUNITY_REVIEW:'1',PRODUCTION_KITCHEN_ERASURE:'1',PRODUCTION_LEGACY_RETIRED:'1'};
  for(const path of ['/community/comments','/community/explore','/community/reels']){
    const response=await worker.fetch(new Request('https://example.test'+path,{method:'OPTIONS',headers:{Origin:'https://android.hatri.app','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,x-hatri-community-terms'}}),nativeCommunityEnv);
    assert.equal(response.status,path.endsWith('/reels')?403:204,path);
  }
  for(const path of ['/community/comments','/community/reels','/community/explore']){
    const preview=await worker.fetch(new Request('https://example.test'+path,{headers:{Origin:'https://android.hatri.app'}}),{...env,ANDROID_NATIVE_ENABLED:'1'});
    assert.equal(preview.status,403,'native community remains gated independently: '+path);
    assert.equal(preview.headers.get('Access-Control-Allow-Origin'),null);
  }
  const nativeGuest=await worker.fetch(new Request('https://example.test/private/kitchen',{headers:{Origin:'https://android.hatri.app'}}),{...env,ANDROID_NATIVE_ENABLED:'1'});
  assert.equal(nativeGuest.status,401,'native origin does not grant user credentials');
  for(const path of ['/catalogue/manifest','/launch/status','/kitchen/status']){
    const denied=await worker.fetch(new Request('https://example.test'+path,{headers:{Origin:'https://hatri.app.evil.test'}}),env);
    assert.equal(denied.status,403);
    const allowed=await worker.fetch(new Request('https://example.test'+path,{headers:{Origin:'https://hatri.app'}}),env);
    assert.equal(allowed.headers.get('Access-Control-Allow-Origin'),'https://hatri.app');
  }
  const unauthenticated=await worker.fetch(new Request('https://example.test/private/kitchen',{headers:{Origin:'https://hatri.app'}}),env);
  assert.equal(unauthenticated.status,401);
});

test('live origin publication gate fails closed when a branded origin is not ready',async()=>{
  const {checkBrowserOrigins}=require('../scripts/launch-release.cjs');
  const calls=[];
  const fetcher=async(url,opts)=>{
    calls.push([url,opts.headers.Origin,opts.headers['Access-Control-Request-Method']]);
    assert.equal(opts.method,'OPTIONS');assert.equal(opts.redirect,'error');
    return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':opts.headers.Origin}});
  };
  assert.equal(await checkBrowserOrigins(fetcher,'cloudflare'),true);
  assert.equal(calls.length,18);
  assert.equal(await checkBrowserOrigins(fetcher,'cloudflare-erasure'),true);
  assert.equal(calls.filter(c=>c[2]==='DELETE').length,3);
  await assert.rejects(checkBrowserOrigins(async(_url,opts)=>new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':'https://kinn-j.github.io'}})),/API origin readiness failed: https:\/\/hatri\.app/);
});

test('shared API usage batches metadata, limits optional work and rolls over at midnight UTC',async()=>{
 const {DatabaseSync}=require('node:sqlite');
 const {approvedMigrations}=require('../scripts/production-backend.cjs');
 const {measureUsage,createWorker}=await import('../cloudflare/worker.mjs');
 const ddl=approvedMigrations(require('../scripts/production-migrations.json')).get('cloudflare/migrations/0018_daily_usage.sql');
 const day=Math.floor(Date.now()/86400000);
 for(const [tier,reads,writes] of [[{},3300000,60000],[{HATRI_STAGING_BUDGET:'1'},250000,4000],[{HATRI_REHEARSAL_DEPLOYMENT:'test'},250000,4000]]){
  const db=new DatabaseSync(':memory:');
  db.exec(ddl);
  const pending=[],ctx={waitUntil:job=>pending.push(job)};
  const env={...tier,PRODUCTION_DISCUSSIONS:'1',DB:{prepare(sql){
    if(sql==='operation')return {bind:(r,w)=>({run:async()=>({meta:{rows_read:r,rows_written:w}})})};
    if(sql.includes('hatri_daily_usage'))return {bind:(...args)=>({first:async()=>db.prepare(sql).get(...args)})};
    if(sql.includes('FROM hatri_discussion_messages m'))return {bind:()=>({all:async()=>({results:[]})})};
    throw Error('unexpected SQL');
  }}};
  const meter=measureUsage(env,ctx);
  const charge=async(m,r,w)=>{await m.DB.prepare('operation').bind(r,w).run();await Promise.all(pending.splice(0));};
  await charge(meter,1,1);
  assert.equal(db.prepare('SELECT * FROM hatri_daily_usage').get(),undefined);
  await charge(meter,510,15);
  assert.deepEqual({...db.prepare('SELECT * FROM hatri_daily_usage').get()},{id:1,day,reads:512,writes:17});
  assert.equal(meter.limited,false);
  await charge(meter,reads-513,0);
  assert.equal(meter.limited,true);
  assert.equal(meter.writeLimited,false);
  const comments=query=>createWorker().fetch(new Request('https://example.test/community/comments?recipe=Dal'+query),env,ctx);
  assert.equal((await comments('&refresh=1')).status,429);
  assert.equal((await comments('')).status,200);
  const tomorrow=measureUsage(env,ctx,(day+1)*86400000);
  assert.equal(tomorrow.limited,false);
  await charge(tomorrow,1,writes-1);
  assert.equal(tomorrow.limited,true);
  assert.equal(tomorrow.readLimited,false);
  await charge(meter,5000,1);
  assert.deepEqual({...db.prepare('SELECT * FROM hatri_daily_usage').get()},{id:1,day:day+1,reads:2,writes});
  db.close();
 }
});

test('instant native sharing requires explicit production policy and all safety gates',async()=>{
  const {IOS_ORIGIN,ANDROID_ORIGIN,isHatriCommunityOrigin}=await import('../cloudflare/site-origins.mjs');
  const {communityPublication}=await import('../cloudflare/community-blocks.mjs');
  const env={IOS_NATIVE_ENABLED:'1',IOS_NATIVE_RELEASE_VERIFIED:'1',IOS_NATIVE_COMMUNITY_ENABLED:'1',
    ANDROID_NATIVE_ENABLED:'1',ANDROID_NATIVE_COMMUNITY_ENABLED:'1',PRODUCTION_COMMUNITY_BLOCKING:'1',
    EXPLORE_INSTANT_PHOTOS:'1',PRODUCTION_KITCHEN_ERASURE:'1',PRODUCTION_LEGACY_RETIRED:'1',PRIVATE_PREFERENCES_PILOT:'0'};
  assert.equal(communityPublication(env,new URL('https://example.test')).review,false);
  for(const origin of [IOS_ORIGIN,ANDROID_ORIGIN]){
    assert.equal(isHatriCommunityOrigin(origin,env),true);
    assert.equal(isHatriCommunityOrigin(origin+'.invalid',env),false);
    for(const key of ['EXPLORE_INSTANT_PHOTOS','PRODUCTION_COMMUNITY_BLOCKING','PRODUCTION_KITCHEN_ERASURE','PRODUCTION_LEGACY_RETIRED',
      ...(origin===IOS_ORIGIN?['IOS_NATIVE_ENABLED','IOS_NATIVE_COMMUNITY_ENABLED','IOS_NATIVE_RELEASE_VERIFIED']:['ANDROID_NATIVE_ENABLED','ANDROID_NATIVE_COMMUNITY_ENABLED'])]){
      assert.equal(isHatriCommunityOrigin(origin,{...env,[key]:undefined}),false,key);
    }
    assert.equal(isHatriCommunityOrigin(origin,{...env,PRIVATE_PREFERENCES_PILOT:'1'}),false);
    assert.equal(isHatriCommunityOrigin(origin,{...env,HATRI_REHEARSAL_DEPLOYMENT:'test'}),false);
  }
});

test('community text rules keep cooking vocabulary intact and reject common disguised abuse',async()=>{
 const {allowsCommunityText}=await import('../cloudflare/community-blocks.mjs');
 for(const text of ['','🍛🔥','Shiitake and passion fruit','कढ़ी पकोड़ा','बहुत अच्छा!','1/4 tsp salt','Classy masala','Butter chicken','खाना अच्छा है']){
  assert.equal(allowsCommunityText(text),true,text);
 }
 for(const text of ['ＦＵＣＫ','f.u.c.k!','chut1ya','बहन चोद','मादरचोद','You a$$hole!','kill\u200b yourself','bhenchod','\u200b']){
  assert.equal(allowsCommunityText(text),false,text);
 }
});

test('shared text rules reject disguised profanity and threats with numeric padding',async()=>{
 const {communityTextIssue}=await import('../src/account/community-text.js');
 for(const term of ['Chutiya','FUCK','bitch','bhenchod','मादरचोद','चूतिया','kill yourself']){
  for(const text of [term+'1','123'+term,term+'१२३','foo #'+term+'2026!',Array.from(term).join('.'),Array.from(term).join('\u200b')]){
   assert.equal(communityTextIssue(text),'language',text);
  }
 }
 for(const text of ['chut1ya1','chuuutiiiyaaaa','ＣＨＵＴＩＹＡ１２','chu ti ya','chu-t!y@',
   'cһutіуа','chútīyá','f u..ck','Ｆｕ\u2060ＣＫ','fu🍛ck','f**k','fu*k','f*ck','b!tch!',
   'ch**iya','🖕','s.h.i.t','mother f u c k e r','sh1t','a$$hole!','bhench0d7','भोसड़ी के','चू.ति.या',
   'go..die1','I will k1ll you','ब ह न चो द','jaan se maar dunga','\u200e\u200b\ufe0f']){
  assert.equal(communityTextIssue(text),'language',text);
 }
});

test('phone detection counts Unicode and spoken digits across separators, without pooling recipe quantities',async()=>{
 const {communityTextIssue}=await import('../src/account/community-text.js');
 const phone='2025550147'; // Fictional 555-01xx subscriber.
 for(const separator of ['',' ','.','_','-','\n','\u200d','\u202e','🍲','/',' • ']){
  assert.equal(communityTextIssue('Call '+[...phone].join(separator)+' please'),'phone',separator);
 }
 for(const text of ['+91 00000 00000','(202) 555-0147','555 0147','call2025550147now','２Ｏ２５５５０１４７',
   '२०२ ५५५ ०१४७','٢٠٢٥٥٥٠١٤٧','2️⃣0️⃣2️⃣5️⃣5️⃣5️⃣0️⃣1️⃣4️⃣7️⃣','2O2-555-OI47','two zero two triple five oh one four seven',
   'twozerotwo fivefivefive zeroonefourseven','दो शून्य दो पाँच पाँच पाँच शून्य एक चार सात','do zero do paanch paanch paanch zero ek chaar saat','202 five 55 0147']){
  assert.equal(communityTextIssue(text),'phone',text);
 }
 for(const text of ['Nice dish','घर का खाना 🥘','Chutney, chutneys, shiitake, passion fruit & Assam tea',
   'I used 250 g paneer, 1/2 tsp salt, 1.5 tsp chilli, 2 tomatoes & 100 ml water.',
   'Bake at 180–200°C (350–400°F) for 20–25 min. 10/10!','2 tbsp oil. Cook 3–5 min per side.',
   '१/२ कप पानी और २ चम्मच घी। १८० डिग्री पर २० मिनट पकाएँ।','Add one or two chillies and 5 curry leaves.',
   'Cut into 1 cm rounds, rest 5 min.','Butter chicken','Classy masala','Aloo Bukhara','Kuttu ki puri','1:2:3','🍛🔥']){
  assert.equal(communityTextIssue(text),null,text);
 }
});
