// Trusted operator only. Dry-run by default; never removes the Firebase fence.
// No credentials in source or arguments. Use your own local ADC environment.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createRequire}=require('node:module');
const PROJECT='hatri-5b44d';
const epochPattern=/^[a-zA-Z0-9_-]{16,80}$/;
const uidPattern=/^[A-Za-z0-9_-]{1,128}$/;
function canonical(value){
  if(value===null||typeof value==='boolean'||typeof value==='string')return value;
  if(typeof value==='number'&&Number.isFinite(value))return value;
  if(Array.isArray(value))return value.map(canonical);
  if(!value||typeof value!=='object'||(Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null))throw Error('unsupported_data');
  return Object.fromEntries(Object.keys(value).sort().map(key=>{
    if(['__proto__','constructor','prototype'].includes(key))throw Error('unsupported_data');
    return [key,canonical(value[key])];
  }));
}
function digest(value){return crypto.createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');}
function recoveryPlan({row,uid,epoch,revision,source,marker,validate}){
  if(!uidPattern.test(uid)||!epochPattern.test(epoch)||!Number.isSafeInteger(revision)||revision<1)throw Error('invalid_target');
  if(!row||row.uid!==uid||row.epoch!==epoch||row.revision!==revision||row.state!=='closed'||typeof row.payload!=='string'||Buffer.byteLength(row.payload)>262144)throw Error('closed_row_required');
  if(!marker||Object.keys(marker).sort().join(',')!=='epoch,mode'||marker.epoch!==epoch||marker.mode!=='frozen')throw Error('firebase_not_frozen');
  if(!source||typeof source!=='object')throw Error('source_missing');
  const {updatedAt,...before}=source;
  const target=JSON.parse(row.payload);
  if(!validate(before)||!validate(target))throw Error('invalid_preferences');
  const sourceDigest=digest(before),targetDigest=digest(target);
  return {sourceDigest,targetDigest,matches:sourceDigest===targetDigest,target};
}
function parseArgs(argv){
  const allowed=new Set(['--row','--uid','--epoch','--revision','--expect-source','--expect-target']);
  const opts={apply:false};
  for(let i=0;i<argv.length;i++){
    const key=argv[i];
    if(key==='--apply'){if(opts.apply)throw Error('invalid_arguments');opts.apply=true;continue;}
    if(!allowed.has(key)||Object.hasOwn(opts,key)||!argv[i+1]||argv[i+1].startsWith('--'))throw Error('invalid_arguments');
    opts[key]=argv[++i];
  }
  if(!opts['--row']||!uidPattern.test(opts['--uid']||'')||!epochPattern.test(opts['--epoch']||'')||!/^\d+$/.test(opts['--revision']||'')||!Number.isSafeInteger(Number(opts['--revision']))||Number(opts['--revision'])<1)throw Error('invalid_arguments');
  if(opts.apply&&!['--expect-source','--expect-target'].every(k=>/^[a-f0-9]{64}$/.test(opts[k]||'')))throw Error('confirmation_digests_required');
  return opts;
}
async function main(){
  const opts=parseArgs(process.argv.slice(2));
  if(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('emulator_not_allowed');
  if(fs.statSync(opts['--row']).size>600000)throw Error('row_too_large');
  const row=JSON.parse(fs.readFileSync(opts['--row'],'utf8'));
  const uid=opts['--uid'],epoch=opts['--epoch'],revision=Number(opts['--revision']);
  // Never infer the project from the ADC default.
  const {validPreferencePayload:validate}=await import('../cloudflare/worker.mjs');
  const fromFunctions=createRequire(path.join(__dirname,'../functions/package.json'));
  const {initializeApp,applicationDefault,deleteApp}=fromFunctions('firebase-admin/app');
  const {getFirestore,FieldValue}=fromFunctions('firebase-admin/firestore');
  const app=initializeApp({credential:applicationDefault(),projectId:PROJECT},'hatri-primary-recovery');
  try{
    const db=getFirestore(app),sourceRef=db.doc('users/'+uid+'/preferences/app'),markerRef=db.doc('users/'+uid+'/storageControl/primary');
    const output=await db.runTransaction(async tx=>{
      const marker=await tx.get(markerRef),source=await tx.get(sourceRef);
      const plan=recoveryPlan({row,uid,epoch,revision,source:source.data(),marker:marker.data(),validate});
      if(opts.apply){
        if(plan.sourceDigest!==opts['--expect-source']||plan.targetDigest!==opts['--expect-target'])throw Error('confirmation_digest_mismatch');
        if(!plan.matches)tx.set(sourceRef,{...plan.target,updatedAt:FieldValue.serverTimestamp()});
      }
      return {project:PROJECT,revision,sourceDigest:plan.sourceDigest,targetDigest:plan.targetDigest,matchesBefore:plan.matches,applied:opts.apply&&!plan.matches,markerRetained:true};
    });
    // Never print the payload, UID, token, or raw SDK exception.
    console.log(JSON.stringify(output,null,2));
  }finally{await deleteApp(app);}
}
module.exports={recoveryPlan,parseArgs,digest};
if(require.main===module)main().catch(error=>{
 const known=new Set(['invalid_target','closed_row_required','firebase_not_frozen','source_missing','invalid_preferences','unsupported_data','invalid_arguments','confirmation_digests_required','confirmation_digest_mismatch','emulator_not_allowed','row_too_large']);
 console.error('Recovery stopped: '+(known.has(error.message)?error.message:'operator_or_service_error')+'. Keep the Firebase marker in place.');
 process.exitCode=1;
});
