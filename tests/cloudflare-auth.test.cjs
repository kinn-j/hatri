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
