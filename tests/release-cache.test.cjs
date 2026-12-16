const test=require('node:test');
const assert=require('node:assert/strict');
const {evaluate}=require('../scripts/release-cache.cjs');
const worker=(v,suffix='catalogue-delivery')=>"const CACHE = 'hatri-v"+v+"-"+suffix+"';\nconst SHELL = ['./index.html','./recipe-comments.js'];\n";
const run=(sw,changed=[],fix=false,dependencyChanged=false)=>evaluate({oldSW:worker(182),sw,changed:new Set(changed),fix,dependencyChanged});
test('cache repair increments the base and preserves the required production suffix',()=>{
  assert.throws(()=>run(worker(182),['recipe-comments.js']),/at least v183/);
  assert.equal(run(worker(182),['recipe-comments.js'],true),worker(183));
  assert.throws(()=>run(worker(183,'community-polish'),['sw.js']),/Invalid Hatri cache declaration/);
  assert.equal(run(worker(183,'community-polish'),['sw.js'],true),worker(183));
  assert.equal(run(worker(183),['recipe-comments.js'],true),worker(183));
});
test('cache repair handles stale versions, unchanged shell and bundled dependency updates',()=>{
  assert.equal(run(worker(181),['sw.js'],true),worker(183));
  assert.equal(run(worker(182),['AGENTS.md'],true),worker(182));
  assert.equal(run(worker(182),[],true,true),worker(183));
  assert.equal(run(worker(185),['index.html'],true),worker(185));
  assert.throws(()=>run(worker(181),[]),/at least v182/);
  assert.throws(()=>run("const CACHE = 'unversioned';",[],true),/Invalid Hatri cache declaration/);
});
