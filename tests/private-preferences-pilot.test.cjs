const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function fixture(){
  const ctx=vm.createContext({TextEncoder,AbortController,setTimeout,clearTimeout});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
  const source=vm.runInContext('({core:{have:{salt:1},cart:{},cartMeals:[],tableSelections:[],savedRecipes:{},cuis:{},hostel:false,nonveg:false,app:{}},filters:{},choices:{},ratings:{},updatedAt:123})',ctx);
  let remote={revision:0,preferences:null},current=true,fail=null,reads=0,sourceReads=0;
  const methods=[];
  const options={getToken:async()=> 'test-token',stillCurrent:()=>current,readSource:async()=>{sourceReads++;return source;},fetcher:async(url,opts)=>{
    assert.equal(url,'https://hatri-api.kinjangid09.workers.dev/private/preferences');
    assert.equal(opts.headers.Authorization,'Bearer test-token');assert.equal(opts.credentials,'omit');assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');
    methods.push(opts.method);
    if(fail)return Response.json({error:'test'},{status:fail});
    if(opts.method==='GET'){reads++;return Response.json(remote);}
    const body=JSON.parse(opts.body);
    assert.equal(body.expectedRevision,remote.revision);
    assert.equal(Object.hasOwn(body.preferences,'updatedAt'),false);
    remote={revision:remote.revision+1,preferences:body.preferences};return Response.json({revision:remote.revision});
  }};
  return {source,options,methods,run:write=>ctx.HatriPreferences.runPrivatePilot({...options,write}),setCurrent:v=>current=v,setFail:v=>fail=v,getRemote:()=>remote,reads:()=>reads,sourceReads:()=>sourceReads};
}
test('pilot checks read-only, copies explicitly, verifies readback and skips duplicate writes',async()=>{
  const f=fixture();
  assert.equal((await f.run(false)).status,'empty');assert.deepEqual(f.methods,['GET']);
  const copied=await f.run(true);assert.equal(copied.status,'matched');assert.equal(copied.revision,1);assert.equal(copied.changed,true);
  assert.deepEqual(f.methods,['GET','GET','PUT','GET']);
  assert.equal((await f.run(true)).changed,false);assert.deepEqual(f.methods,['GET','GET','PUT','GET','GET']);
  f.source.core.have.oil=1;
  assert.equal((await f.run(false)).status,'different');
  assert.equal(f.getRemote().preferences.core.have.oil,undefined);
  assert.equal((await f.run(true)).revision,2);
  assert.equal(f.getRemote().preferences.core.have.oil,1);
});
test('pilot stops on missing source, account switch, forbidden account and conflict without retry',async()=>{
  const f=fixture();f.options.readSource=async()=>null;
  await assert.rejects(f.run(true),/source_missing/);assert.deepEqual(f.methods,['GET']);
  const g=fixture();g.setCurrent(false);await assert.rejects(g.run(true),/account_changed/);assert.deepEqual(g.methods,[]);
  const h=fixture();h.setFail(403);await assert.rejects(h.run(true),/pilot_forbidden/);assert.deepEqual(h.methods,['GET']);assert.equal(h.sourceReads(),0);
  const i=fixture(),original=i.options.fetcher;i.options.fetcher=(url,opts)=>opts.method==='PUT'?(i.methods.push('PUT'),Promise.resolve(Response.json({},{status:409}))):original(url,opts);
  await assert.rejects(i.run(true),/revision_conflict/);assert.deepEqual(i.methods,['GET','PUT']);
});
test('pilot flags source change during copy and refuses unsafe or unsupported source values',async()=>{
  const f=fixture(),read=f.options.readSource;let n=0;
  f.options.readSource=async()=>{if(++n===2)f.source.core.have.oil=1;return read();};
  assert.equal((await f.run(true)).status,'source_changed');
  const g=fixture();g.source.ratings.bad=Infinity;await assert.rejects(g.run(true),/source_invalid/);assert.deepEqual(g.methods,['GET']);
  const h=fixture();h.source.core.have.large='x'.repeat(263000);await assert.rejects(h.run(true),/source_invalid/);assert.deepEqual(h.methods,['GET']);
});


test('every Firebase auth browser fixture supplies the real Firestore named imports before browser startup',async()=>{
  const {build}=require('esbuild');
  const auth=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
  const regression=fs.readFileSync(path.join(__dirname,'regression.cjs'),'utf8');
  const imports=auth.match(/import\s*\{([^{}]+)\}\s*from\s*['"][^'"]*\/firebase-firestore\.js['"]/);
  assert.ok(imports,'auth.js Firestore named import contract exists');
  const names=imports[1].split(',').map(name=>name.trim()).filter(Boolean);
  assert.ok(names.includes('getDocFromServer'));
  const fixtures=[...regression.matchAll(/'firebase-firestore\.js':\s*\x60([\s\S]*?)\x60/g)]
    .map(match=>match[1]).filter(body=>/\brunTransaction\b/.test(body));
  assert.ok(fixtures.length>=3,'all auth-enabled Firestore fixtures must be covered');
  for(const [index,body] of fixtures.entries()){
    // Bundle the actual fixture against the current auth import list. A missing
    // named export now fails mandatory preflight without launching a browser.
    await build({stdin:{contents:'import { '+names.join(', ')+' } from "fixture"; console.log('+names.join(', ')+');',resolveDir:__dirname},
      bundle:true,write:false,logLevel:'silent',plugins:[{name:'firebase-fixture-contract',setup(b){
        b.onResolve({filter:/^fixture$/},()=>({path:'fixture-'+index,namespace:'fixture'}));
        b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:body,loader:'js'}));
      }}]});
  }
});

test('automatic backup queue coalesces saves, respects offline and throttles network attempts',async()=>{
  const ctx=vm.createContext({setTimeout,clearTimeout});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
  let now=0,online=false,calls=0,next=0;
  const timers=new Map();
  const advance=async ms=>{now+=ms;for(const [id,t] of [...timers])if(t.at<=now){timers.delete(id);t.fn();}await Promise.resolve();await Promise.resolve();};
  const q=ctx.HatriPreferences.createPrivateBackupQueue({run:async()=>{calls++;return {status:'matched'};},online:()=>online,now:()=>now,schedule:(fn,delay)=>{const id=++next;timers.set(id,{fn,at:now+delay});return id;},cancel:id=>timers.delete(id)});
  q.request();q.request();assert.equal(calls,0);assert.equal(q.status,'offline');assert.equal(timers.size,0);
  online=true;q.wake();await advance(0);assert.equal(calls,1);assert.equal(q.status,'matched');
  q.request();q.request();assert.equal(timers.size,1);await advance(59999);assert.equal(calls,1);await advance(1);assert.equal(calls,2);
  q.request();q.stop();await advance(60000);assert.equal(calls,2);assert.equal(q.status,'stopped');
});
test('automatic backup stops after bounded retries and authorization failures',async()=>{
  const ctx=vm.createContext({setTimeout,clearTimeout});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
  let now=0,timer=null,calls=0,reason='revision_conflict';
  const q=ctx.HatriPreferences.createPrivateBackupQueue({run:async()=>{calls++;throw Error(reason);},now:()=>now,schedule:(fn,delay)=>{timer={fn,delay};return 1;},cancel:()=>{timer=null;}});
  async function tick(){const t=timer;assert.ok(t);timer=null;now+=t.delay;t.fn();await Promise.resolve();await Promise.resolve();}
  q.request();await tick();await tick();await tick();assert.equal(calls,3);assert.equal(q.status,'paused');assert.equal(timer,null);
  reason='pilot_forbidden';q.request();await tick();assert.equal(q.status,'blocked');assert.equal(q.stopped,true);q.request();assert.equal(timer,null);
});
test('automatic backup integration stays behind explicit UI consent and successful Firebase commits',()=>{
  const auth=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
  assert.match(auth,/privatePreferencesPilot'\) === '1'/);
  assert.match(auth,/if\(!window\.confirm\('Automatically copy/);
  assert.match(auth,/status\('✓ Saved to your account'\);[\s\S]*?notifyPrivateBackup\(state\)/);
  assert.match(auth,/syncState\?\.privateQueue\?\.stop\(\);\s*syncState = null/);
  assert.match(auth,/user\.getIdToken\(true\)/);
});

test('retry diagnostics retain reason, next attempt and last verified revision; foreground recovery respects pacing',async()=>{
  const ctx=vm.createContext({setTimeout,clearTimeout});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
  let now=1000,timer=null,calls=0,fail=false;
  const q=ctx.HatriPreferences.createPrivateBackupQueue({run:async()=>{calls++;if(fail)throw Error('source_timeout');return {status:'matched',revision:3};},now:()=>now,schedule:(fn,delay)=>{timer={fn,delay};return 1;},cancel:()=>{timer=null;},onStatus:()=>{throw Error('UI unavailable');}});
  async function tick(){const t=timer;assert.ok(t);timer=null;now+=t.delay;t.fn();await Promise.resolve();await Promise.resolve();}
  q.request();assert.equal(timer.delay,5000);await tick();assert.equal(q.diagnostics.revision,3);assert.equal(q.diagnostics.verifiedAt,6000);
  fail=true;q.request();assert.equal(timer.delay,60000);q.resume();assert.equal(timer.delay,60000);await tick();
  assert.equal(q.status,'retry');assert.equal(q.diagnostics.reason,'source_timeout');assert.equal(q.diagnostics.nextAt,126000);assert.equal(q.diagnostics.revision,3);
  now=126000;q.resume();assert.equal(timer.delay,0);fail=false;await tick();assert.equal(q.status,'matched');assert.equal(q.diagnostics.reason,null);assert.equal(calls,3);
});
test('timed out Firebase source or token never reaches a D1 write; disabled token stops pilot',async()=>{
  const f=fixture();
  f.options.readSource=()=>new Promise(()=>{});
  f.options.deadline=async(operation,reason)=>{if(reason==='source_timeout')throw Error(reason);return operation();};
  await assert.rejects(f.run(true),/source_timeout/);assert.deepEqual(f.methods,['GET']);
  const g=fixture();g.options.getToken=async()=>{throw Object.assign(Error('disabled'),{code:'auth/user-disabled'});};
  await assert.rejects(g.run(true),/unauthorized/);assert.deepEqual(g.methods,[]);
  const h=fixture();h.options.deadline=async(operation,reason)=>{if(reason==='token_timeout')throw Error(reason);return operation();};
  await assert.rejects(h.run(true),/token_timeout/);assert.deepEqual(h.methods,[]);
});
test('sign-out stops the private queue before waiting on Firebase and visibility resumes only pending work',()=>{
  const auth=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
  assert.match(auth,/action === 'logout'\) \{[\s\S]*?privateQueue\?\.stop\(\);[\s\S]*?await signOut\(auth\)/);
  assert.match(auth,/visibilityState==='visible'\)syncState\?\.privateQueue\?\.resume\(\)/);
});

test('isolated rehearsal verifies write and erase without touching app or Firebase and fails on conflicts',async()=>{
 const ctx=vm.createContext({AbortController,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
 let row={revision:0,preferences:null},deleted=false,conflict=false;
 const methods=[];
 const opts={getToken:async()=> 'test',stillCurrent:()=>true,deadline:async fn=>fn(),fetcher:async(url,req)=>{
   assert.equal(url,'https://hatri-api.kinjangid09.workers.dev/private/rehearsal');
   methods.push(req.method);
   if(deleted)return Response.json({},{status:410});
   if(req.method==='GET')return Response.json(row);
   const body=JSON.parse(req.body);
   assert.equal(body.expectedRevision,row.revision);
   if(conflict)return Response.json({},{status:409});
   if(req.method==='DELETE'){deleted=true;return Response.json({revision:row.revision+1});}
   row={revision:row.revision+1,preferences:body.preferences};return Response.json({revision:row.revision});
 }};
 const run=erase=>ctx.HatriPreferences.runPrimaryRehearsal({...opts,erase});
 assert.equal((await run(false)).revision,1);assert.deepEqual(methods,['GET','PUT','GET']);
 assert.equal(row.preferences.core.have.water,1);
 conflict=true;await assert.rejects(run(false),/revision_conflict/);assert.equal(row.revision,1);
 conflict=false;assert.equal((await run(false)).revision,2);assert.equal(row.preferences.core.have.water,undefined);
 assert.equal((await run(true)).status,'deleted');await assert.rejects(run(false),/rehearsal_deleted/);
});

test('rehearsal client displays only allowlisted denial reasons and never writes after denial',async()=>{
 const ctx=vm.createContext({AbortController,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
 for(const [status,data,expected] of [
   [403,{error:'account_check_failed',reason:'key_restricted'},'key_restricted'],
   [403,{error:'account_check_failed',reason:'revocation_metadata_missing'},'revocation_metadata_missing'],
   [403,{error:'account_check_failed',reason:'private upstream content'},'account_check_failed'],
   [403,{error:'forbidden',reason:'key_invalid'},'pilot_forbidden'],
   [403,{error:'recent_sign_in_required'},'recent_sign_in_required'],
   [401,{error:'unauthorized'},'unauthorized']
 ]){
   const methods=[];
   await assert.rejects(ctx.HatriPreferences.runPrimaryRehearsal({getToken:async()=> 'test',stillCurrent:()=>true,deadline:async fn=>fn(),fetcher:async(_url,req)=>{
     methods.push(req.method);return Response.json(data,{status});
   }}),new RegExp('^Error: '+expected+'$'));
   assert.deepEqual(methods,['GET']);
 }
});

test('read-only rehearsal verifies empty and populated storage with exactly one GET and no mutations',async()=>{
 const ctx=vm.createContext({AbortController,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
 const data={core:{have:{salt:1},cart:{},cartMeals:[],tableSelections:[],savedRecipes:{},cuis:{},hostel:false,nonveg:false,app:{}},filters:{},choices:{},ratings:{}};
 for(const [row,expected] of [[{revision:0,preferences:null},'empty'],[{revision:3,preferences:data},'ready']]){
   const calls=[];
   const result=await ctx.HatriPreferences.runPrimaryRehearsal({checkOnly:true,getToken:async()=> 'test',stillCurrent:()=>true,deadline:async fn=>fn(),fetcher:async(url,req)=>{
     calls.push(req.method);assert.equal(req.body,undefined);assert.equal(req.headers.Authorization,'Bearer test');
     return Response.json(row);
   }});
   assert.equal(result.status,expected);assert.equal(result.revision,row.revision);assert.deepEqual(calls,['GET']);
 }
 let calls=0;
 await assert.rejects(ctx.HatriPreferences.runPrimaryRehearsal({checkOnly:true,erase:true,getToken:async()=>{calls++;return 'test';},stillCurrent:()=>true,fetcher:async()=>{calls++;}}),/invalid_rehearsal_mode/);
 assert.equal(calls,0);
});
test('read-only rehearsal never mutates after disabled endpoint, malformed response or account switch',async()=>{
 const ctx=vm.createContext({AbortController,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
 for(const [status,row,expected,switchAccount] of [
   [503,{error:'rehearsal_disabled'},'rehearsal_disabled',false],
   [503,{error:'private detail'},'rehearsal_unavailable',false],
   [200,{revision:-1,preferences:null},'invalid_reply',false],
   [200,{revision:0,preferences:null},'account_changed',true],
   [410,{error:'rehearsal_deleted'},'rehearsal_deleted',false],
   [403,{error:'account_check_failed',reason:'key_restricted'},'key_restricted',false]
 ]){
   const methods=[];let current=true;
   await assert.rejects(ctx.HatriPreferences.runPrimaryRehearsal({checkOnly:true,getToken:async()=> 'test',stillCurrent:()=>current,deadline:async fn=>fn(),fetcher:async(_url,req)=>{
     methods.push(req.method);if(switchAccount)current=false;return Response.json(row,{status});
   }}),new RegExp('^Error: '+expected+'$'));
   assert.deepEqual(methods,['GET']);
 }
});
test('read-only rehearsal control is behind existing pilot flags and separate from write and deletion',()=>{
 const auth=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
 assert.match(auth,/privatePrimaryRehearsal'\)==='1'/);
 assert.match(auth,/verifyButton\.addEventListener\('click',\(\)=>exercise\(false,true\)\)/);
 assert.match(auth,/verifyButton\.disabled=testButton\.disabled=eraseButton\.disabled=true/);
});

function primaryFixture(){
  const ctx=vm.createContext({TextEncoder,AbortController,setTimeout,clearTimeout});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
  const H=ctx.HatriPreferences;
  const snapshot=vm.runInContext('({core:{app:{},cart:{},cartMeals:[],cuis:{},have:{salt:1},hostel:false,nonveg:false,savedRecipes:{},tableSelections:[]},choices:{},filters:{},ratings:{}})',ctx);
  const epoch='test-primary-epoch-12345';
  let row={revision:1,preferences:H.copy(snapshot)},active=true,fail=null;
  const methods=[];
  const client=H.createPrimaryClient({getToken:async()=> 'test',stillCurrent:()=>active,deadline:async fn=>fn(),fetcher:async(url,req)=>{
    assert.equal(url,'https://hatri-api.kinjangid09.workers.dev/private/primary');
    assert.equal(req.headers.Authorization,'Bearer test');assert.equal(req.cache,'no-store');assert.equal(req.credentials,'omit');
    methods.push(req.method);
    if(fail&&req.method===fail.method)return {ok:false,status:fail.status,json:async()=>({error:fail.error})};
    if(req.method==='GET')return {ok:true,json:async()=>H.copy(row)};
    if(req.method==='POST'){assert.equal(req.body,undefined);row={revision:1,preferences:H.copy(snapshot)};return {ok:true,json:async()=>({revision:1})};}
    const body=JSON.parse(req.body);
    assert.equal(body.expectedRevision,row.revision);
    row={revision:row.revision+1,preferences:vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(body.preferences))+')',ctx)};
    return {ok:true,json:async()=>({revision:row.revision})};
  }});
  return {H,snapshot,epoch,client,methods,get row(){return row;},set row(value){row=value;},setActive(v){active=v;},setFail(v){fail=v;}};
}
test('primary routing is server-selected, known primary never falls back, and cached offline route retains epoch',async()=>{
 const {H,epoch,snapshot}=primaryFixture();
 const cached={epoch,revision:1,base:snapshot,target:snapshot};
 const route=(readControl,journal=null)=>H.primaryRoute({readControl,cached:journal,deadline:async fn=>fn()});
 assert.equal((await route(async()=>null)).backend,'firebase');
 assert.equal((await route(async()=>({mode:'frozen',epoch}))).backend,'primary');
 await assert.rejects(route(async()=>null,cached),/primary_route_review/);
 await assert.rejects(route(async()=>({mode:'frozen',epoch:'different-epoch-123456'}),cached),/primary_route_review/);
 await assert.rejects(route(async()=>({mode:'unknown',epoch})),/primary_route_review/);
 const denied=async()=>{throw Object.assign(Error('denied'),{code:'permission-denied'});};
 assert.equal((await route(denied)).backend,'firebase');
 await assert.rejects(route(denied,cached),/primary_route_review/);
 const offline=async()=>{throw Object.assign(Error('offline'),{code:'unavailable'});};
 assert.equal((await route(offline,cached)).offline,true);
 await assert.rejects(route(offline),/offline/);
});
test('primary durable journal validates epoch and snapshot, recovers edits, refuses corrupt records',()=>{
 const {H,epoch,snapshot}=primaryFixture();
 const target=H.copy(snapshot);target.core.have.water=1;
 const journal=H.parsePrimaryJournal(JSON.stringify({epoch,revision:1,base:snapshot,target}));
 assert.equal(journal.target.core.have.water,1);
 assert.equal(journal.base.core.have.water,undefined);
 for(const raw of ['{',JSON.stringify({epoch,revision:0,base:snapshot,target}),JSON.stringify({epoch,revision:1,base:{},target})])
   assert.throws(()=>H.parsePrimaryJournal(raw),/primary_journal_invalid/);
 assert.equal(H.parsePrimaryJournal(null),null);
});
test('primary sync preserves independent device changes and skips duplicate writes after recovery',async()=>{
 const f=primaryFixture(),{H,snapshot,client}=f;
 const target=H.copy(snapshot);target.core.have.water=1;
 f.row.preferences.core.savedRecipes['test-dish']=1;f.row.revision=2;
 const result=await client.sync({base:snapshot,target,revision:1});
 assert.equal(result.revision,3);assert.equal(result.preferences.core.have.water,1);assert.equal(result.preferences.core.savedRecipes['test-dish'],1);
 assert.deepEqual(f.methods,['GET','PUT']);
 const again=await client.sync({base:snapshot,target,revision:1});
 assert.equal(again.revision,3);assert.deepEqual(f.methods,['GET','PUT','GET']);
});
test('primary sync fails closed on conflicts, pacing, revoked account, stale revision and account switch',async()=>{
 for(const failure of [{method:'PUT',status:409,error:'revision_conflict'},{method:'PUT',status:429,error:'write_paced'},{method:'GET',status:403,error:'account_check_failed'}]){
   const f=primaryFixture(),target=f.H.copy(f.snapshot);target.core.have.water=1;f.setFail(failure);
   await assert.rejects(f.client.sync({base:f.snapshot,target,revision:1}),new RegExp(failure.error));
   assert.equal(f.row.revision,1);assert.equal(f.row.preferences.core.have.water,undefined);
   assert.deepEqual(f.methods,failure.method==='GET'?['GET']:['GET','PUT']);
 }
 const f=primaryFixture();
 await assert.rejects(f.client.read(2),/invalid_reply/);
 f.setActive(false);await assert.rejects(f.client.read(),/account_changed/);
 assert.deepEqual(f.methods,['GET']);
});
test('primary seed is explicit, sends no client data and verifies server read',async()=>{
 const f=primaryFixture();f.row={revision:0,preferences:null};
 assert.equal((await f.client.read()).revision,0);assert.deepEqual(f.methods,['GET']);
 assert.equal((await f.client.seed()).revision,1);assert.deepEqual(f.methods,['GET','POST','GET']);
});
test('primary journal lease denies another tab and releases after explicit close',async()=>{
 const {H}=primaryFixture();
 let busy=false,finishRelease;
 const locks={request:async(name,opts,fn)=>{
   assert.equal(name,'hatri-primary:cook');assert.equal(opts.ifAvailable,true);
   if(busy)return fn(null);
   busy=true;
   try{
     const value=await fn({name});
     // Model the manager's asynchronous handoff independently of callback
     // completion. A microtask tick alone must not be treated as release.
     await new Promise(resolve=>{finishRelease=resolve;});
     return value;
   }finally{busy=false;}
 }};
 for(let i=0;i<3;i++){
   const release=await H.acquirePrimaryLease(locks,'cook');
   await assert.rejects(H.acquirePrimaryLease(locks,'cook'),/primary_tab_busy/);
   const completion=release();
   assert.equal(typeof completion?.then,'function');
   assert.equal(release(),completion,'release is idempotent');
   await assert.rejects(H.acquirePrimaryLease(locks,'cook'),/primary_tab_busy/);
   assert.equal(typeof finishRelease,'function');
   finishRelease();
   await completion;
   assert.equal(busy,false);
 }
 await assert.rejects(H.acquirePrimaryLease(null,'cook'),/primary_lock_unsupported/);
 await assert.rejects(H.acquirePrimaryLease({request(){throw Error('lock unavailable');}},'cook'),/lock unavailable/);
 await assert.rejects(H.acquirePrimaryLease({request:async()=>{throw Error('lock denied');}},'cook'),/lock denied/);
});
test('primary auth lease release waits for an active save and manager completion',async()=>{
 const auth=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
 const start=auth.indexOf('function releasePrimary('),end=auth.indexOf('function resumePrimary(',start);
 assert.ok(start>=0&&end>start);
 const releasePrimary=new Function(auth.slice(start,end)+';return releasePrimary;')();
 let finishSave,finishLock,released=0;
 const save=new Promise(resolve=>{finishSave=resolve;});
 const lock=new Promise(resolve=>{finishLock=resolve;});
 const state={writing:save,primaryRelease:()=>{released++;return lock;}};
 let done=false;
 const completion=releasePrimary(state).then(()=>{done=true;});
 assert.equal(state.primaryRelease,null);
 assert.equal(released,0);
 await releasePrimary(state);
 finishSave();
 await save;await Promise.resolve();
 assert.equal(released,1);assert.equal(done,false);
 finishLock();await completion;
 assert.equal(done,true);
 // A failed save still relinquishes the lock, without starting another write.
 const failed={writing:Promise.reject(Error('save failed')),primaryRelease:async()=>{released++;}};
 await releasePrimary(failed);assert.equal(released,2);
});
test('primary auth integration keeps journal durable before PUT and preserves Firebase routing and rollback fence',()=>{
 const auth=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
 assert.match(auth,/getDocFromServer\(doc\(database,'users',state.uid,'storageControl','primary'\)\)/);
 assert.match(auth,/state.backend==='primary'&&route.backend!=='primary'\)throw Error\('primary_route_review'\)/);
 assert.match(auth,/if\(state.backend==='primary'\)return flushPrimary\(state\)/);
 assert.match(auth,/if\(!persistPrimary\(state,payload\)\)return Promise.resolve\(\)/);
 assert.match(auth,/if\(!persistPrimary\(state\)\)throw Error\('primary_journal_unavailable'\);[\s\S]*?\(state.primaryStore\|\|localStorage\).removeItem\(state.key\)/);
 assert.match(auth,/new URLSearchParams\(location.search\).get\('privatePrimaryPilot'\)==='1'/);
 assert.match(auth,/releasePrimary\(syncState\)/);
});

test('actual account sync functions recover offline primary journal, merge on reconnect, and never fall back or write without durable storage',async()=>{
 const preferences=fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8');
 const authSource=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
 const start=authSource.indexOf('function schedulePrimarySave('),end=authSource.indexOf("window.addEventListener('online'",start);
 assert.ok(start>=0&&end>start);
 const baseline={core:{app:{},cart:{},cartMeals:[],cuis:{},have:{salt:1},hostel:false,nonveg:false,savedRecipes:{},tableSelections:[]},choices:{},filters:{},ratings:{}};
 const shared={storage:new Map(),row:{revision:1,preferences:baseline},calls:[],control:{mode:'frozen',epoch:'test-primary-epoch-12345'},failStorage:false,legacyCalls:0};
 function open(online){
   const ctx=vm.createContext({TextEncoder,AbortController,setTimeout:()=>1,clearTimeout:()=>{},shared,online,nativeApp:false,androidNative:false,iosNative:false,console:{warn(){}}});
   vm.runInContext(preferences,ctx);
   return vm.runInContext(`
     const location={origin:'https://kinn-j.github.io'};
     const navigator={onLine:online,locks:{request:async(name,opts,callback)=>callback({name})}};
     const localStorage={getItem:key=>shared.storage.get(key)??null,setItem(key,value){if(shared.failStorage)throw Error('quota');shared.storage.set(key,value);},removeItem:key=>shared.storage.delete(key)};
     const window={kitchen:JSON.parse(JSON.stringify(shared.row.preferences)),renderResults(){},renderKitchen(){},renderSavedRecipes(){}};
     const auth={currentUser:{uid:'cook',getIdToken:async()=> 'test'}},database={};
     let syncState={uid:'cook',start:JSON.parse(JSON.stringify(window.kitchen)),base:null,ready:false,key:'hatri-pending-preferences:cook'};
     let applyingCloud=false,syncReady=false,saveTimer=null,message='';
     const localSnapshot=()=>JSON.parse(JSON.stringify(window.kitchen));
     const applyCloud=value=>{window.kitchen=JSON.parse(JSON.stringify(value));};
     const status=value=>{message=value;},renderAccount=()=>{},notifyPrivateBackup=()=>{};
     const doc=(_db,...parts)=>parts.join('/');
     const getDocFromServer=async()=>{if(!navigator.onLine)throw Object.assign(Error('offline'),{code:'unavailable'});return {exists:()=>shared.control!==null,data:()=>JSON.parse(JSON.stringify(shared.control))};};
     const getDoc=async()=>{shared.legacyCalls++;throw Error('unexpected Firebase data read');};
     const runTransaction=async()=>{shared.legacyCalls++;throw Error('unexpected Firebase write');};
     const fetch=async(url,req)=>{
       if(!navigator.onLine)throw Error('unexpected offline request');
       shared.calls.push(req.method);
       if(req.method==='GET')return {ok:true,json:async()=>JSON.parse(JSON.stringify(shared.row))};
       if(req.method!=='PUT')throw Error('unexpected method');
       const body=JSON.parse(req.body);
       if(body.expectedRevision!==shared.row.revision)throw Error('stale revision');
       shared.row={revision:shared.row.revision+1,preferences:body.preferences};
       return {ok:true,json:async()=>({revision:shared.row.revision})};
     };
     `+authSource.slice(start,end)+`
     ({load:()=>loadPreferences(syncState),edit:key=>{window.kitchen.core.have[key]=1;queueSave();},
       current:localSnapshot,flush:()=>{syncState.primaryNextAt=0;return flushPreferences(syncState);},
       online:value=>{navigator.onLine=value;},close:()=>releasePrimary(syncState),
       ready:()=>syncState.ready,message:()=>message,isolated:()=>window.hatriPrimaryIsolation})
   `,ctx);
 }
 const first=open(true);await first.load();assert.equal(first.ready(),true);assert.equal(first.isolated(),true);
 first.online(false);first.edit('water');await first.flush();
 assert.deepEqual(shared.calls,['GET']);
 assert.equal(JSON.parse(shared.storage.get('hatri-primary-preferences:cook')).target.core.have.water,1);
 await first.close();
 const restarted=open(false);await restarted.load();assert.equal(restarted.ready(),true);assert.equal(restarted.current().core.have.water,1);
 assert.deepEqual(shared.calls,['GET']);
 // A second device updated the account while this one was offline.
 shared.row={revision:2,preferences:JSON.parse(JSON.stringify(baseline))};
 shared.row.preferences.core.savedRecipes['another-dish']=1;
 restarted.online(true);await restarted.flush();
 assert.equal(shared.row.revision,3);assert.equal(shared.row.preferences.core.have.water,1);
 assert.equal(shared.row.preferences.core.savedRecipes['another-dish'],1);
 assert.deepEqual(shared.calls,['GET','GET','PUT']);
 assert.equal(shared.legacyCalls,0);
 shared.failStorage=true;restarted.edit('oil');await restarted.flush();
 assert.deepEqual(shared.calls,['GET','GET','PUT']);assert.match(restarted.message(),/Could not save changes on this device/);
 shared.failStorage=false;await restarted.flush();assert.equal(shared.row.preferences.core.have.oil,1);
 await restarted.close();
 shared.control=null;
 const rollback=open(true);await rollback.load();assert.equal(rollback.ready(),false);
 assert.match(rollback.message(),/Sync paused. Contact Hatri support/);assert.equal(shared.legacyCalls,0);
 await rollback.close();
});
test('primary tabs do not merge or publish legacy shared browser state',()=>{
 const index=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 assert.match(index,/function save\(\)\{[\s\S]*?if\(globalThis.hatriPrimaryIsolation\)return;/);
 assert.match(index,/function saveF\(\)\{\s*if\(globalThis.hatriPrimaryIsolation\)return;/);
 assert.match(index,/if\(globalThis.hatriPrimaryIsolation\|\|event.key!==LS/);
 assert.match(index,/if\(globalThis.hatriPrimaryIsolation\|\|event.key!=="rr-filters-v2"/);
});

test('primary rollback parity uses only GET, validates epoch and never hydrates or writes',async()=>{
 const ctx=vm.createContext({TextEncoder,AbortController,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
 const epoch='test-primary-epoch-12345',methods=[];let result={epoch,revision:3,fence:'closed',matches:true};
 const client=ctx.HatriPreferences.createPrimaryClient({getToken:async()=> 'test',stillCurrent:()=>true,deadline:async fn=>fn(),fetcher:async(url,req)=>{
   assert.equal(url,'https://hatri-api.kinjangid09.workers.dev/private/primary/recovery');
   methods.push(req.method);assert.equal(req.body,undefined);return {ok:true,json:async()=>result};
 }});
 const checked=await client.recoveryCheck(epoch);assert.equal(checked.matches,true);assert.equal(checked.revision,3);
 result={...result,matches:false};assert.equal((await client.recoveryCheck(epoch)).matches,false);
 result={...result,epoch:'wrong-epoch-123456'};await assert.rejects(client.recoveryCheck(epoch),/invalid_reply/);
 assert.deepEqual(methods,['GET','GET','GET']);
});

test('primary client negotiates an explicit epoch once, rejects stale epoch and never retries ambiguous writes',async()=>{
 const ctx=vm.createContext({TextEncoder,AbortController,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
 const epoch='cohort-epoch-123456789',calls=[];let bound=0,challenge=true,stale=false,networkFailure=false;
 const options={epoch,getToken:async()=> 'test',stillCurrent:()=>true,deadline:async fn=>fn(),onEpochBound:()=>bound++,fetcher:async(_url,req)=>{
   const header=req.headers['X-Hatri-Primary-Epoch'];calls.push([req.method,header]);
   if(networkFailure)throw Error('ambiguous network failure');
   if(challenge&&!header)return {ok:false,status:409,json:async()=>({error:'primary_epoch_required'})};
   if(stale)return {ok:false,status:409,json:async()=>({error:'primary_epoch_mismatch'})};
   return {ok:true,json:async()=>({revision:0,preferences:null})};
 }};
 const client=ctx.HatriPreferences.createPrimaryClient(options);
 assert.equal((await client.read()).revision,0);
 assert.deepEqual(calls,[['GET',undefined],['GET',epoch]]);
 assert.equal(bound,1);
 await client.read();assert.deepEqual(calls.at(-1),['GET',epoch]);assert.equal(calls.length,3);
 const next=ctx.HatriPreferences.createPrimaryClient({...options,epochBound:true});
 stale=true;await assert.rejects(next.read(),/primary_epoch_mismatch/);assert.equal(calls.length,4);
 stale=false;networkFailure=true;
 await assert.rejects(next.seed(),/ambiguous network failure/);assert.equal(calls.length,5);
 assert.deepEqual(calls.at(-1),['POST',epoch]);
 // Legacy Worker remains compatible, with no unfamiliar preflight header.
 networkFailure=false;challenge=false;
 await ctx.HatriPreferences.createPrimaryClient(options).read();
 assert.deepEqual(calls.at(-1),['GET',undefined]);assert.equal(calls.length,6);
});

test('production kitchen uses a separate endpoint and accepts concurrent initialization without overwriting',async()=>{
 const ctx=vm.createContext({TextEncoder,AbortController,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
 const baseline={core:{app:{},cart:{},cartMeals:[],cuis:{},have:{salt:1},hostel:false,nonveg:false,savedRecipes:{},tableSelections:[]},choices:{},filters:{},ratings:{}};
 let row={revision:0,preferences:null};const calls=[];
 const client=ctx.HatriPreferences.createPrimaryClient({production:true,epoch:'hatri-production-v1',getToken:async()=> 'test',stillCurrent:()=>true,deadline:async fn=>fn(),fetcher:async(url,req)=>{
   assert.equal(url,'https://hatri-api.kinjangid09.workers.dev/private/kitchen');
   assert.equal(req.headers['X-Hatri-Primary-Epoch'],undefined);
   calls.push(req.method);
   if(req.method==='POST'){assert.equal(req.body,undefined);row={revision:3,preferences:baseline};return {ok:true,json:async()=>({revision:3})};}
   // Model browser Response.json(): the decoded object belongs to the client realm.
   return {ok:true,json:async()=>ctx.HatriPreferences.copy(row)};
 }});
 assert.equal((await client.read()).revision,0);
 assert.equal((await client.seed()).revision,3);
 assert.deepEqual(calls,['GET','POST','GET']);
 await assert.rejects(client.recoveryCheck('hatri-production-v1'),/primary_unavailable/);
 assert.equal(calls.length,3);
});


test('production erasure uses only a token, never a caller-supplied UID, and requires confirmed success',async()=>{
 const ctx=vm.createContext({TextEncoder,AbortController,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8'),ctx);
 const H=ctx.HatriPreferences;let current=true,answer={erased:true},calls=0;
 const opts={production:true,getToken:async()=> 'test',stillCurrent:()=>current,deadline:async fn=>fn(),fetcher:async(url,req)=>{
   calls++;assert.equal(url,'https://hatri-api.kinjangid09.workers.dev/private/kitchen');
   assert.equal(req.method,'DELETE');assert.equal(req.body,undefined);
   assert.equal(req.headers.Authorization,'Bearer test');assert.equal(req.credentials,'omit');
   return {ok:true,json:async()=>H.copy(answer)};
 }};
 assert.equal(await H.createPrimaryClient(opts).erase(),true);
 answer={erased:false};await assert.rejects(H.createPrimaryClient(opts).erase(),/invalid_reply/);
 await assert.rejects(H.createPrimaryClient({...opts,production:false}).erase(),/primary_unavailable/);
 current=false;await assert.rejects(H.createPrimaryClient(opts).erase(),/account_changed/);
 assert.equal(calls,2);
});

test('terminal kitchen erasure clears only the intended account journals and prevents offline resurrection',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
 const start=source.indexOf('function markProductionErased(state)'),end=source.indexOf('async function deleteProductionAccount(state)',start);
 assert.ok(start>=0&&end>start);
 const uid='cook',key='hatri-production-kitchen:'+uid;
 const store=new Map([[key,'private'],['hatri-production-pending:cook','pending'],['hatri-primary-preferences:cook','old'],['hatri-pending-preferences:cook','old pending'],['hatri-activity-sharing:cook','yes'],['hatri-production-kitchen:other','keep']]);
 const state={uid,productionKitchen:true,key:'hatri-production-pending:cook',ready:true,base:{private:true},start:{private:true},primaryCached:{private:true}};
 let cleared=0;
 const ctx=vm.createContext({state,primaryCurrent:s=>s===state,syncReady:true,saveTimer:null,clearTimeout(){},localStorage:{setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},clearPreviousAccount:()=>cleared++,status(){},renderAccount(){},window:{}});
 vm.runInContext(source.slice(start,end)+'\nmarkProductionErased(state);',ctx);
 assert.equal(cleared,1);assert.equal(state.ready,false);assert.equal(state.primaryBlocked,true);
 assert.equal(state.primaryErased,true);assert.equal(state.base,null);assert.equal(state.start,null);assert.equal(state.primaryCached,null);
 assert.equal(ctx.syncReady,false);
 assert.deepEqual([...store.entries()].sort(),[[key+':erased','1'],[key+':route','1'],['hatri-production-kitchen:other','keep']].sort());
 assert.match(source,/if\(localStorage\.getItem\(productionKey\+':erased'\)==='1'\)throw Error\('kitchen_erased'\)/);
 assert.match(source,/if \(applyingCloud \|\| !state \|\| state\.primaryErased \|\| state\.deletionRunning/);
});

test('account deletion is release gated and never deletes identity before a verified storage response',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
 const start=source.indexOf('async function deleteProductionAccount(state)'),end=source.indexOf('function humanError(',start);
 assert.ok(start>=0&&end>start);
 const state={productionKitchen:true},events=[];
 let release=false,fail=true,confirmation=true;
 const user={isAnonymous:false,delete:async()=>events.push('identity')};
 const ctx=vm.createContext({state,auth:{currentUser:user},primaryCurrent:s=>s===state,accountDeletionReleased:()=>release,window:{confirm:()=>confirmation},saveTimer:null,clearTimeout(){},renderAccount(){},status(){},markProductionErased:()=>events.push('local'),HatriPreferences:{createPrimaryClient:()=>({erase:async()=>{events.push('remote');if(fail)throw Error('invalid_reply');return true;}})}});
 const run=()=>vm.runInContext(source.slice(start,end)+'\ndeleteProductionAccount(state)',ctx);
 await run();assert.deepEqual(events,[]);
 release=true;confirmation=false;await run();assert.deepEqual(events,[]);
 confirmation=true;await run();assert.deepEqual(events,['remote']);
 fail=false;await run();assert.deepEqual(events,['remote','remote','local','identity']);
 assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),/<meta[^>]+name=["']hatri-account-deletion["'][^>]+content=["']d1-v1["']/i);
});

test('production kitchen saves despite repeated renders and recovers pending edits in private tab without Web Locks',async()=>{
 const preferences=fs.readFileSync(path.join(__dirname,'../src/state/preferences.js'),'utf8');
 const source=fs.readFileSync(path.join(__dirname,'../src/account/auth.js'),'utf8');
 const start=source.indexOf('function schedulePrimarySave('),end=source.indexOf("window.addEventListener('online'",start);
 const baseline={core:{app:{},cart:{},cartMeals:[],cuis:{},have:{salt:1},hostel:false,nonveg:false,savedRecipes:{},tableSelections:[]},choices:{},filters:{},ratings:{}};
 const shared={session:new Map(),local:new Map(),row:{revision:2,preferences:baseline},calls:[],now:100000,legacy:0};
 function open(lockMode='missing'){
   const ctx=vm.createContext({TextEncoder,AbortController,shared,lockMode,nativeApp:false,androidNative:false,iosNative:false,console:{warn(){}}});
   vm.runInContext(preferences,ctx);
   return vm.runInContext(`
     const location={origin:'https://hatri.app'};
     const document={querySelector:()=>({content:'d1-v1'})};
     const navigator={onLine:true,locks:lockMode==='busy'?{request:async(name,opts,cb)=>cb(null)}:undefined};
     const store=map=>({getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)});
     const localStorage=store(shared.local),sessionStorage=store(shared.session);
     const Date={now:()=>shared.now};
     let serial=0;const timers=new Map();
     const setTimeout=(fn,delay)=>{timers.set(++serial,{fn,delay});return serial;};
     const clearTimeout=id=>timers.delete(id);
     const window={kitchen:JSON.parse(JSON.stringify(shared.row.preferences)),renderResults(){},renderKitchen(){},renderSavedRecipes(){}};
     const auth={currentUser:{uid:'cook',getIdToken:async()=> 'test'}},database={};
     let syncState={uid:'cook',start:JSON.parse(JSON.stringify(window.kitchen)),base:null,ready:false,key:'hatri-pending-preferences:cook'};
     let applyingCloud=false,syncReady=false,saveTimer=null,message='';
     const localSnapshot=()=>JSON.parse(JSON.stringify(window.kitchen));
     const applyCloud=value=>{window.kitchen=JSON.parse(JSON.stringify(value));};
     const status=value=>{message=value;},renderAccount=()=>{},notifyPrivateBackup=()=>{};
     const doc=(_db,...parts)=>parts.join('/');
     const getDocFromServer=async()=>{shared.legacy++;throw Error('unexpected Firebase read');};
     const getDoc=getDocFromServer,runTransaction=getDocFromServer;
     const fetch=async(url,req)=>{
       if(url!=='https://hatri-api.kinjangid09.workers.dev/private/kitchen')throw Error('unexpected route');
       shared.calls.push(req.method);
       if(req.method==='GET')return {ok:true,json:async()=>JSON.parse(JSON.stringify(shared.row))};
       if(req.method!=='PUT')throw Error('unexpected method');
       const body=JSON.parse(req.body);
       if(body.expectedRevision!==shared.row.revision)throw Error('stale revision');
       shared.row={revision:shared.row.revision+1,preferences:body.preferences};
       return {ok:true,json:async()=>({revision:shared.row.revision})};
     };
     `+source.slice(start,end)+`
     ({load:()=>loadPreferences(syncState),edit:key=>{window.kitchen.core.have[key]=1;queueSave();},
       bookmark:key=>{window.kitchen.core.savedRecipes[key]=1;queueSave();},
       render:queueSave,deadline:()=>syncState.primaryScheduledAt,
       flush:()=>{syncState.primaryNextAt=0;return flushPrimary(syncState);},
       ready:()=>syncState.ready,message:()=>message,current:localSnapshot,close:()=>releasePrimary(syncState),
       resume:()=>resumePrimary(),cooldown:ms=>{syncState.primaryNextAt=Date.now()+ms;},
       undo:key=>{delete window.kitchen.core.have[key];queueSave();},
       runDue:async()=>{for(const [id,timer] of [...timers]){timers.delete(id);timer.fn();}await syncState.writing;}})
   `,ctx);
 }
 const first=open();await first.load();assert.equal(first.ready(),true);
 first.edit('carrot');const deadline=first.deadline();assert.equal(deadline,100500);
 shared.now+=200;first.render();first.bookmark('dal');first.render();
 assert.equal(first.deadline(),deadline,'render and further edits must not postpone the original save');
 const key='hatri-production-kitchen:cook';
 assert.equal(JSON.parse(shared.session.get(key)).target.core.have.carrot,1);
 assert.equal(shared.local.has(key),false,'no shared journal writes without a lock');
 await first.close();
 const refreshed=open();await refreshed.load();assert.equal(refreshed.ready(),true);
 assert.equal(refreshed.current().core.have.carrot,1);
 assert.equal(refreshed.current().core.savedRecipes.dal,1);
 await refreshed.flush();
 assert.equal(shared.row.revision,3);
 assert.equal(shared.row.preferences.core.have.carrot,1);
 assert.equal(shared.row.preferences.core.savedRecipes.dal,1);
 assert.match(refreshed.message(),/Changes saved/);
 assert.equal(shared.legacy,0);
 await refreshed.close();
 // A new browser session must recover the confirmed cloud record, not rely on local cache.
 shared.session.clear();const clean=open();await clean.load();
 assert.equal(clean.current().core.have.carrot,1);assert.equal(clean.current().core.savedRecipes.dal,1);
 // Simulate an independent browser saving a new revision while this browser
 // is in its local write cooldown. Focus must schedule exactly one refresh.
 clean.cooldown(4000);
 shared.row={revision:4,preferences:JSON.parse(JSON.stringify(shared.row.preferences))};
 shared.row.preferences.core.have.onion=1;
 delete shared.row.preferences.core.have.carrot;
 const beforeCalls=shared.calls.length;
 clean.resume();clean.resume();
 assert.equal(clean.deadline(),shared.now+4000);
 assert.equal(shared.calls.length,beforeCalls);
 shared.now+=4000;await clean.runDue();
 assert.equal(clean.current().core.have.onion,1);
 assert.equal(clean.current().core.have.carrot,undefined);
 assert.deepEqual(shared.calls.slice(beforeCalls),['GET'],'foreground refresh must not overwrite remote changes');
 // A local change, then undo, cannot cancel the queued foreground refresh.
 clean.cooldown(3000);clean.edit('potato');clean.resume();clean.undo('potato');
 shared.row={revision:5,preferences:JSON.parse(JSON.stringify(shared.row.preferences))};
 shared.row.preferences.core.have.tomato=1;
 const nextCalls=shared.calls.length;
 shared.now+=3000;await clean.runDue();
 assert.equal(clean.current().core.have.tomato,1);
 assert.equal(clean.current().core.have.potato,undefined);
 assert.deepEqual(shared.calls.slice(nextCalls),['GET']);
 await clean.close();shared.session.clear();
 const busy=open('busy');await busy.load();assert.equal(busy.ready(),false);
 assert.match(busy.message(),/active in another tab/);
 assert.equal(shared.session.has(key),false,'a busy shared lock cannot be bypassed');
 assert.equal(shared.legacy,0);
});

test('confirmed production edits use a single conditional save and merge on a stale revision',async()=>{
 const {H,snapshot}=primaryFixture(),calls=[];
 let row={revision:1,preferences:H.copy(snapshot)};
 const client=H.createPrimaryClient({production:true,getToken:async()=>'test',stillCurrent:()=>true,deadline:async fn=>fn(),fetcher:async(url,req)=>{
   assert.ok(url.endsWith('/private/kitchen'));
   calls.push(req.method);
   if(req.method==='GET')return {ok:true,json:async()=>H.copy(row)};
   const body=JSON.parse(req.body);
   if(body.expectedRevision!==row.revision)return {ok:false,status:409,json:async()=>({error:'revision_conflict'})};
   row={revision:row.revision+1,preferences:H.copy(body.preferences)};
   return {ok:true,json:async()=>({revision:row.revision})};
 }});
 const target=H.copy(snapshot);target.core.have.water=1;
 await client.sync({base:snapshot,target,revision:1,confirmed:true});
 assert.deepEqual(calls,['PUT']);
 row.revision++;row.preferences.core.savedRecipes.dal=1;
 const next=H.copy(target);next.core.have.onion=1;
 const result=await client.sync({base:target,target:next,revision:2,confirmed:true});
 assert.deepEqual(calls,['PUT','PUT','GET','PUT']);
 assert.equal(result.preferences.core.savedRecipes.dal,1);
 assert.equal(result.preferences.core.have.onion,1);
 assert.equal(result.revision,4);
 await client.sync({base:target,target:next,revision:2});
 assert.deepEqual(calls.slice(4),['GET']);
});
