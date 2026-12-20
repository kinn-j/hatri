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
