const fs=require('node:fs');
function verifiedRun(pages,sha,event){
 if(!/^[a-f0-9]{40}$/.test(sha)||!['push','workflow_dispatch'].includes(event))throw Error('Invalid release identity');
 if(!Array.isArray(pages)||pages.some(page=>!Array.isArray(page.workflow_runs)))throw Error('Invalid workflow response');
 const runs=pages.flatMap(page=>page.workflow_runs).filter(run=>
  run.head_sha===sha&&run.head_branch==='main'&&run.event===event&&run.status==='completed'&&run.conclusion!=='cancelled');
 runs.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))||Number(b.id)-Number(a.id));
 const latest=runs[0];
 if(!latest||latest.conclusion!=='success')throw Error('No current successful '+event+' verification for '+sha+'; latest completed non-cancelled run: '+(latest?.id||'missing')+' ('+(latest?.conclusion||'missing')+')');
 return latest.id;
}
if(require.main===module){
 try{const id=verifiedRun(JSON.parse(fs.readFileSync(0,'utf8')),process.argv[2],process.argv[3]);console.log(process.argv[4]==='--id'?id:'Verified exact commit using workflow run '+id);}
 catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={verifiedRun};
