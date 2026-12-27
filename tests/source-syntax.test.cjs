// Cheap syntax gate, before browser installation and every npm test.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test'),assert=require('node:assert/strict');
test('all inline app scripts and catalogue/service worker scripts compile',()=>{
  const root=path.resolve(__dirname,'..');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  let count=0;
  for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){
    const line=html.slice(0,match.index).split('\n').length;
    new vm.Script(match[1],{filename:'index.html',lineOffset:line-1});count++;
  }
  assert.ok(count>=10);
  for(const name of ['sw.js','src/ui/catalogue-preview.js'])new vm.Script(fs.readFileSync(path.join(root,name),'utf8'),{filename:name});
});

test('organized frontend sources match HTML, shell and published asset registry',()=>{
  const root=path.resolve(__dirname,'..');
  const {sourcePaths,publicPaths}=require('../scripts/frontend-sources.cjs');
  const files=fs.readdirSync(path.join(root,'src'),{recursive:true}).filter(name=>name.endsWith('.js'))
    .map(name=>'src/'+name.split(path.sep).join('/')).sort();
  assert.deepEqual(Object.values(sourcePaths).sort(),files,'every source has exactly one registered published name');
  assert.deepEqual(fs.readdirSync(root).filter(name=>name.endsWith('.js')),['sw.js'],'no misplaced frontend entry files');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  const expected=new Set(Object.values(sourcePaths));
  const sourceRefs=[...html.matchAll(/<script\b[^>]*\bsrc="\.\/([^"]+\.js)"/g)].map(match=>match[1]);
  assert.ok(sourceRefs.length>=30);
  for (const relative of sourceRefs) {
    assert.ok(expected.has(relative), 'unregistered source: '+relative);
    assert.ok(sw.includes("'./"+relative+"'"), 'source not cached: '+relative);
  }
  for (const [name,relative] of Object.entries(sourcePaths)) {
    assert.ok(sw.includes("'./"+relative+"'"), 'missing offline entry '+relative);
    assert.ok(publicPaths(sw).includes("'./"+name+"'"), 'published URL missing '+name);
  }
  assert.ok(!publicPaths(html).includes('./src/')&&!publicPaths(sw).includes('./src/'),'published shell has no source-only paths');
});

test('full browser Firebase auth fixtures expose every account module import', async()=>{
  const root=path.resolve(__dirname,'..');
  const auth=fs.readFileSync(path.join(root,'src/account/auth.js'),'utf8');
  const declaration=auth.match(/import\s*\{([^}]+)\}\s*from\s*['"][^'"]+\/firebase-auth\.js['"]/);
  assert.ok(declaration,'account Firebase auth import must be found');
  const required=declaration[1].split(',').map(name=>name.trim().split(/\s+as\s+/)[0]).filter(Boolean);
  const browser=fs.readFileSync(path.join(root,'tests/regression.cjs'),'utf8');
  const fixtures=[...browser.matchAll(/'firebase-auth\.js':\s*`([\s\S]*?)`/g)]
    .filter(match=>match[1].includes('initializeAuth'));
  assert.ok(fixtures.length>=3,'full account fixtures must be checked');
  for(const fixture of fixtures){
    const line=browser.slice(0,fixture.index).split('\n').length;
    const module=await import('data:text/javascript;base64,'+Buffer.from(fixture[1]).toString('base64'));
    const missing=required.filter(name=>!Object.hasOwn(module,name));
    assert.deepEqual(missing,[], 'Firebase fixture at tests/regression.cjs:'+line+' must match account imports');
  }
});

test('welcome controller keeps guest access independent of authentication and remembers choices',()=>{
  const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
  const source=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes('window.HatriWelcome={'));
  assert.ok(source);
  function open({stored={},blocked=false,sessionStored={}}={}){
    const nodes=new Map(),events=new Map(),session=new Map(Object.entries(sessionStored));
    const node=id=>{
      if(!nodes.has(id)){
        const listeners=new Map();
        nodes.set(id,{open:false,hidden:false,disabled:false,textContent:'',showModal(){this.open=true},close(){this.open=false},
          addEventListener(name,callback){listeners.set(name,callback)},emit(name){listeners.get(name)?.({preventDefault(){}})}});
      }
      return nodes.get(id);
    };
    const localStorage={getItem(k){if(blocked)throw Error('storage');return stored[k]||null},setItem(k,v){if(blocked)throw Error('storage');stored[k]=v}};
    const sessionStorage={getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v)};
    const window={};
    vm.runInNewContext(source,{window,localStorage,sessionStorage,document:{getElementById:node,addEventListener:(name,callback)=>events.set(name,callback)},setTimeout(){},requestAnimationFrame:callback=>callback()});
    return {window,node,ready:()=>events.get('hatri:ready')(),stored,session,setBlocked:value=>{blocked=value}};
  }
  const first=open();first.ready();
  assert.equal(first.node('hatriWelcome').open,true);
  // Initially the provider controls are disabled by markup; a working auth
  // session enables only the providers appropriate for the platform.
  first.window.HatriWelcome.authReady(false,false);
  assert.equal(first.node('hatriWelcomeApple').hidden,true);
  first.window.HatriWelcome.pending(true);
  assert.equal(first.node('hatriWelcomeGoogle').disabled,true);
  first.window.HatriWelcome.error('Sign-in cancelled.');
  first.window.HatriWelcome.pending(false);
  assert.equal(first.node('hatriWelcomeStatus').textContent,'Sign-in cancelled.');
  assert.equal(first.node('hatriWelcome').open,true);
  first.window.HatriWelcome.authUnavailable();
  assert.equal(first.node('hatriWelcomeGuest').disabled,false);
  first.node('hatriWelcomeGuest').emit('click');
  assert.equal(first.node('hatriWelcome').open,false);
  assert.equal(first.stored['hatri-welcome-v1'],'guest');
  assert.equal(first.window.HatriWelcome.wasGuest(),true);
  const returning=open({stored:first.stored});returning.ready();
  assert.equal(returning.node('hatriWelcome').open,false);
  assert.equal(returning.session.get('hatri-welcome-v1'),'guest','known choices are mirrored for offline reloads');
  const upgrading=open({stored:{'hatri-welcome-v1':'account','pantry-proto-v1':'{}'},blocked:true});
  assert.equal(upgrading.session.get('hatri-welcome-v1'),'pending');
  upgrading.setBlocked(false);
  upgrading.ready();
  assert.equal(upgrading.node('hatriWelcome').open,false,'late persistent choice suppresses welcome at paint');
  assert.equal(upgrading.stored['hatri-welcome-v1'],'account');
  assert.equal(upgrading.session.get('hatri-welcome-v1'),'account');
  const offlineReturning=open({stored:{'hatri-welcome-v1':'pending'},sessionStored:{'hatri-welcome-v1':'guest'}});
  offlineReturning.ready();
  assert.equal(offlineReturning.node('hatriWelcome').open,false,'completed session choice outranks pending persistent marker');
  assert.equal(offlineReturning.stored['hatri-welcome-v1'],'guest');
  const offlineDenied=open({blocked:true,sessionStored:{'hatri-welcome-v1':'account'}});
  offlineDenied.ready();
  assert.equal(offlineDenied.node('hatriWelcome').open,false,'session choice survives inaccessible persistent storage');
  const interrupted=open({stored:{'hatri-welcome-v1':'pending','pantry-proto-v1':'{}'}});interrupted.ready();
  assert.equal(interrupted.node('hatriWelcome').open,true,'unanswered first launch remains pending');
  const existing=open({stored:{'pantry-proto-v1':'{}'}});existing.ready();
  assert.equal(existing.node('hatriWelcome').open,false);
  const signed=open();signed.window.HatriWelcome.authReady(true,true);signed.ready();
  assert.equal(signed.node('hatriWelcome').open,false);
  assert.equal(signed.stored['hatri-welcome-v1'],'account');
  const apple=open();apple.ready();apple.window.HatriWelcome.authReady(false,true);
  assert.equal(apple.node('hatriWelcomeApple').hidden,false);
  assert.equal(apple.node('hatriWelcomeApple').disabled,false);
  const storageDenied=open({blocked:true});storageDenied.ready();
  storageDenied.node('hatriWelcomeGuest').emit('click');
  assert.equal(storageDenied.node('hatriWelcome').open,false);
  assert.equal(storageDenied.session.get('hatri-welcome-v1'),'guest');
});

test('guest kitchen import preserves existing account preferences and deduplicates shopping quantities',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../src/state/preferences.js'),'utf8'),context);
  const account={core:{have:{onion:1},cart:{milk:3,rice:1},cartMeals:[{name:'Lunch',ingredients:['rice']}],savedRecipes:{Dal:true}},filters:{veg:true}};
  const guest={have:{tomato:1},cart:{milk:1,atta:2},cartMeals:[{name:'Lunch',ingredients:['rice']},{name:'Dinner',ingredients:['atta']}],savedRecipes:{Other:true}};
  const imported=JSON.parse(JSON.stringify(context.HatriPreferences.importGuestKitchen(account,guest)));
  assert.deepEqual(imported.core.have,{onion:1,tomato:1});
  assert.deepEqual(imported.core.cart,{milk:3,rice:1,atta:2});
  assert.equal(imported.core.cartMeals.length,2);
  assert.deepEqual(imported.core.savedRecipes,{Dal:true});
  assert.deepEqual(imported.filters,{veg:true});
  assert.deepEqual(account.core.have,{onion:1});
});

test('provider sign-in actions use matching shapes and locally bundled official artwork',()=>{
  const root=path.resolve(__dirname,'..');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const worker=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  const crypto=require('node:crypto');
  const logos={
    'sign-in-google.png':'d1ce9c2af0b10a7333abc99bc706f9a6a199e5b65bf3e3009624f076b8638e6a',
    'sign-in-apple-white.png':'b547faae457d5513d740cf31f677029e9dc01d4e98fa71b8131954b10b9cdd95',
    'sign-in-apple-black.png':'2e188ce3061c80cdb829918b17f523bd0ac1082de67901159b4ff6f574b5f77a'
  };
  for(const [name,digest] of Object.entries(logos)){
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'icons',name))).digest('hex'),digest);
    assert.ok(html.includes('./icons/'+name),'logo is used: '+name);
    assert.ok(worker.includes("'./icons/"+name+"'"),'logo is cached: '+name);
  }
  assert.match(html,/button\[data-rr-auth="google"\],button\[data-rr-auth="apple"\]\{[^}]*min-height:48px;border-radius:8px/);
  assert.match(html,/id="hatriWelcomeGuest">Continue as guest<\/button>/);
  assert.match(html,/id="hatriWelcomeTitle" tabindex="-1" autofocus>/);
  assert.doesNotMatch(html,/class="welcome-photo"/);
  assert.match(html,/#hatriWelcome\{[^}]*hatri-welcome-sage\.webp/);
  assert.ok(worker.includes("'./icons/hatri-welcome-sage.webp'"));
  assert.equal(fs.readFileSync(path.join(root,'icons','hatri-welcome-sage.webp')).subarray(8,12).toString(),'WEBP');
  assert.doesNotMatch(fs.readFileSync(path.join(root,'src/account/auth.js'),'utf8'),/appleid\.cdn-apple\.com\/appleid\/button/);
});
