const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function fixture(){
  const ctx=vm.createContext({TextEncoder,AbortController,setTimeout,clearTimeout});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../preferences.js'),'utf8'),ctx);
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
  const auth=fs.readFileSync(path.join(__dirname,'../auth.js'),'utf8');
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
