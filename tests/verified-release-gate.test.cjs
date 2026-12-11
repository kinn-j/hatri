const {test}=require('node:test');
const assert=require('node:assert/strict');
const {verifiedRun}=require('../scripts/verified-release-gate.cjs');
const {checkLiveRelease}=require('../scripts/verify-live-image-release.cjs');
const sha='a'.repeat(40);
const run=(id,conclusion,overrides={})=>({id,head_sha:sha,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion,created_at:'2026-12-11T12:00:00Z',...overrides});
const pages=(...runs)=>[{workflow_runs:runs}];
test('cancelled duplicate cannot invalidate a successful exact release',()=>{
 assert.equal(verifiedRun(pages(run(1,'success'),run(2,'cancelled')),sha,'workflow_dispatch'),1);
 assert.equal(verifiedRun([...pages(run(3,null,{status:'in_progress'})),...pages(run(1,'success'))],sha,'workflow_dispatch'),1);
});
test('newer completed failure or absent verification blocks publication',()=>{
 assert.throws(()=>verifiedRun(pages(run(1,'success'),run(2,'failure')),sha,'workflow_dispatch'),/failure/);
 assert.throws(()=>verifiedRun(pages(run(1,'cancelled')),sha,'workflow_dispatch'),/missing/);
 assert.throws(()=>verifiedRun(pages(run(1,'success',{head_sha:'b'.repeat(40)})),sha,'workflow_dispatch'),/missing/);
 assert.throws(()=>verifiedRun(pages(run(1,'success',{head_branch:'feature'})),sha,'workflow_dispatch'),/missing/);
 assert.throws(()=>verifiedRun(pages(run(1,'success',{event:'pull_request'})),sha,'workflow_dispatch'),/missing/);
 assert.equal(verifiedRun(pages(run(4,'success',{event:'push'})),sha,'push'),4);
});
test('current image Worker must match the exact audited release',async()=>{
 assert.equal(await checkLiveRelease(sha,{fetcher:async()=>Response.json({revision:sha})}),sha);
 await assert.rejects(checkLiveRelease(sha,{fetcher:async()=>Response.json({revision:'b'.repeat(40)})}),/revision mismatch/);
 await assert.rejects(checkLiveRelease(sha,{fetcher:async()=>new Response(null,{status:503})}),/503/);
});
