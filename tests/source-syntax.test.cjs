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
  for(const name of ['sw.js','catalogue-preview.js'])new vm.Script(fs.readFileSync(path.join(root,name),'utf8'),{filename:name});
});
