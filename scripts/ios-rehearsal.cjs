// Ephemeral checkout only. Never mutate the production deployment configuration.
const fs = require('node:fs');
const path = require('node:path');
const {createHash,createPrivateKey,randomUUID} = require('node:crypto');
const API = 'https://hatri-ios-rehearsal.kinjangid09.workers.dev';
const ORIGIN = 'capacitor://ios-rehearsal.hatri.app';
const BUNDLE = 'app.hatri.mobile.rehearsal';
const LIVE_API = 'https://hatri-api.kinjangid09.workers.dev';
const LIVE_PROJECT = 'hatri-5b44d';
const LIVE_SENDER = '253486795611';
const LIVE_KEY = 'AIzaSyAWl1eHaT9tbHqGWvfve4OkoVYJFEo2Se4';
const WORKER = 'hatri-ios-rehearsal';
const MEDIA = WORKER + '-media';
function requireThat(value, message) { if (!value) throw Error(message); }
function firebaseConfig(raw) {
  let config;
  try { config = JSON.parse(raw); } catch { throw Error('Provide the rehearsal Firebase web app JSON configuration'); }
  const {apiKey, authDomain, projectId, appId, messagingSenderId, storageBucket} = config || {};
  requireThat(typeof projectId === 'string' && /^[a-z][a-z0-9-]{5,29}$/.test(projectId) && projectId !== LIVE_PROJECT, 'Separate Firebase project required');
  requireThat(typeof messagingSenderId === 'string' && /^\d+$/.test(messagingSenderId) && messagingSenderId !== LIVE_SENDER, 'Separate Firebase project number required');
  requireThat(typeof apiKey === 'string' && /^AIza[A-Za-z0-9_-]{35}$/.test(apiKey) && apiKey !== LIVE_KEY, 'Separate Firebase API key required');
  requireThat(authDomain === projectId + '.firebaseapp.com' && typeof appId === 'string' && new RegExp('^1:'+messagingSenderId+':web:[a-f0-9]+$').test(appId), 'Firebase web app must belong to rehearsal project');
  requireThat([projectId+'.firebasestorage.app',projectId+'.appspot.com',undefined].includes(storageBucket), 'Firebase storage bucket must be isolated');
  return {apiKey,authDomain,projectId,appId,messagingSenderId,...(storageBucket?{storageBucket}:{})};
}
function requireInputs(env, names) {
  const missing = names.filter(name => typeof env[name] !== 'string' || !env[name].trim());
  requireThat(missing.length === 0, 'Missing protected rehearsal configuration: '+missing.join(', '));
}
// Consume only the successful exact-main regression artifact, never a live
// production DB export. All imported tables contain public recipe data.
function catalogueSnapshot(directory, commit) {
  requireThat(/^[a-f0-9]{40}$/.test(commit||''), 'Exact regression commit required');
  const read = name => fs.readFileSync(path.join(directory,name));
  const audit = JSON.parse(read('validation-report.json'));
  const report = JSON.parse(read('normalized-verification.json'));
  const manifest = JSON.parse(read('manifest.json'));
  requireThat(audit.commit===commit && audit.packageIntegrity===true && report.sqliteVerified===true &&
    /^[a-f0-9]{64}$/.test(manifest.snapshot||'') && audit.snapshot===manifest.snapshot && report.snapshot===manifest.snapshot &&
    Number.isSafeInteger(manifest.recipes) && manifest.recipes>0 && report.counts?.catalog_v_recipes===manifest.recipes &&
    report.counts?.catalog_v_snapshots===1, 'Verified exact-main catalogue artifact required');
  for (const name of ['catalogue.json','manifest.json','catalogue-stage.sql']) {
    requireThat(createHash('sha256').update(read(name)).digest('hex')===audit.sha256?.[name], 'Catalogue artifact checksum mismatch: '+name);
  }
  requireThat(read('catalogue-normalized.sql').length>0, 'Missing normalized catalogue SQL');
  return manifest.snapshot;
}
function prepare(root, mode, env) {
  requireThat(['backend','native'].includes(mode), 'Choose backend or native rehearsal');
  requireInputs(env, ['HATRI_IOS_REHEARSAL_ISOLATED','HATRI_IOS_REHEARSAL_FIREBASE_CONFIG',
    ...(mode === 'backend' ? ['HATRI_IOS_REHEARSAL_DB_ID','APPLE_TEAM_ID','APPLE_KEY_ID','HATRI_IOS_REHEARSAL_CATALOGUE_SNAPSHOT'] : ['HATRI_GOOGLE_IOS_CLIENT_ID'])]);
  requireThat(env.HATRI_IOS_REHEARSAL_ISOLATED === '1', 'Confirm dedicated empty rehearsal resources and test identities first');
  const firebase = firebaseConfig(env.HATRI_IOS_REHEARSAL_FIREBASE_CONFIG);
  const read = file => fs.readFileSync(path.join(root,file),'utf8');
  const write = (file,source) => fs.writeFileSync(path.join(root,file),source);
  function replace(file, from, to) {
    const source = read(file);
    requireThat(source.includes(from), 'Missing expected rehearsal source: '+file);
    write(file, source.replaceAll(from,to));
  }
  if (mode === 'backend') {
    const db = env.HATRI_IOS_REHEARSAL_DB_ID;
    requireThat(typeof db === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(db) && db !== '349f65a0-9e80-49aa-979d-8ebbb2b309a9', 'Dedicated rehearsal database UUID required');
    const snapshot=env.HATRI_IOS_REHEARSAL_CATALOGUE_SNAPSHOT;
    requireThat(/^[a-f0-9]{64}$/.test(snapshot), 'Verified rehearsal catalogue snapshot required');
    for(const name of ['APPLE_TEAM_ID','APPLE_KEY_ID']) requireThat(/^[A-Z0-9]{10}$/.test(env[name]||''), 'Missing or invalid '+name);
    replace('cloudflare/worker.mjs', 'const PROJECT = "'+LIVE_PROJECT+'";', 'const PROJECT = "'+firebase.projectId+'";');
    replace('cloudflare/apple-revocation.mjs', "'app.hatri.mobile'", "'"+BUNDLE+"'");
    replace('cloudflare/site-origins.mjs','capacitor://android.hatri.app',ORIGIN);
    replace('cloudflare/site-origins.mjs', "['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app']", '[]');
    replace('cloudflare/site-origins.mjs','https://android.hatri.app','https://disabled-native.invalid');
    // A public per-package marker distinguishes this deployment from the previous healthy Worker.
    replace('cloudflare/worker.mjs','const status=await launchCapabilities(env);',
      'const status=await launchCapabilities(env); headers["X-Hatri-Rehearsal"]=env.HATRI_REHEARSAL_DEPLOYMENT;');
    const reviewer=(env.HATRI_REHEARSAL_REVIEWER_UID||'').trim();
    requireThat(!reviewer||/^[a-zA-Z0-9_-]{1,128}$/.test(reviewer),'Invalid rehearsal reviewer UID');
    const config = {
      name:WORKER, main:'dist-worker/worker.mjs', compatibility_date:'2026-12-10',
      workers_dev:true, preview_urls:false,
      d1_databases:[{binding:'DB',database_name:WORKER,database_id:db,migrations_dir:'cloudflare/migrations'}],
      r2_buckets:[{binding:'MEDIA',bucket_name:MEDIA},{binding:'CATALOGUE',bucket_name:'hatri-catalogue'}],
      vars:{HATRI_REHEARSAL_DEPLOYMENT:randomUUID(),
        REHEARSAL_REVIEWER_SHA256:reviewer?createHash('sha256').update(reviewer).digest('hex'):'disabled',
        EXPLORE_CATALOGUE_SNAPSHOT:snapshot,FIREBASE_WEB_API_KEY:firebase.apiKey,APPLE_CLIENT_ID:BUNDLE,APPLE_TEAM_ID:env.APPLE_TEAM_ID,APPLE_KEY_ID:env.APPLE_KEY_ID,
        PRIVATE_PREFERENCES_PILOT:'0',ANDROID_NATIVE_ENABLED:'0',IOS_NATIVE_ENABLED:'1',IOS_NATIVE_RELEASE_VERIFIED:'1',IOS_NATIVE_COMMUNITY_ENABLED:'1',
        PRODUCTION_KITCHEN_MODE:'write',PRODUCTION_DISCUSSIONS:'1',PRODUCTION_ACTIVITY:'1',PRODUCTION_MEDIA:'1',
        PRODUCTION_LEGACY_RETIRED:'1',PRODUCTION_KITCHEN_ERASURE:'1',PRODUCTION_COMMUNITY_BLOCKING:'1',PRODUCTION_COMMUNITY_REVIEW:'1',CATALOGUE_IMAGES:'1'}
    };
    write('wrangler.ios-rehearsal.json',JSON.stringify(config,null,2)+'\n');
  } else {
    requireThat(typeof env.HATRI_GOOGLE_IOS_CLIENT_ID === 'string' && env.HATRI_GOOGLE_IOS_CLIENT_ID.startsWith(firebase.messagingSenderId+'-') && /^[\w-]+\.apps\.googleusercontent\.com$/.test(env.HATRI_GOOGLE_IOS_CLIENT_ID), 'Google iOS client must belong to the rehearsal Firebase project');
    const auth = 'src/account/auth.js';
    const source = read(auth);
    requireThat(source.includes(LIVE_KEY) && source.includes(LIVE_PROJECT) && /const FIREBASE_CONFIG = \{[\s\S]*?\n\};/.test(source),'Production Firebase template changed');
    write(auth,source.replace(/const FIREBASE_CONFIG = \{[\s\S]*?\n\};/,'const FIREBASE_CONFIG = '+JSON.stringify(firebase)+';'));
    for(const file of [auth,'src/state/preferences.js','src/ui/catalogue-preview.js','src/account/recipe-reels.js','src/account/recipe-explore.js','src/account/recipe-comments.js','scripts/stage-site.cjs','index.html']) replace(file,LIVE_API,API);
    // Explain why a successful, empty test feed differs from the public app.
    replace('src/account/recipe-explore.js','No photos to show yet. New photos appear publicly after review.',
      'No test photos yet. This test version uses a separate feed. You can see public photos on hatri.app.');
    replace('src/account/recipe-explore.js','अभी कोई फोटो नहीं है। समीक्षा के बाद नई फोटो सभी को दिखेंगी।',
      'अभी कोई टेस्ट फ़ोटो नहीं है। इस टेस्ट संस्करण की फ़ीड अलग है। सार्वजनिक फ़ोटो hatri.app पर देखें।');
    for(const file of [auth,'src/account/recipe-comments.js']) {
      replace(file,'https://android.hatri.app','https://disabled-native.invalid');
      replace(file,"'android.hatri.app'","'ios-rehearsal.hatri.app'");
    }
    replace(auth,'https://hatri.app/',API+'/');
    const config = JSON.parse(read('capacitor.config.json'));
    requireThat(config.appId==='app.hatri.mobile' && config.server.hostname==='android.hatri.app','Native identity template changed');
    config.appId=BUNDLE; config.appName='Hatri Rehearsal'; config.server.hostname='ios-rehearsal.hatri.app';
    write('capacitor.config.json',JSON.stringify(config,null,2)+'\n');
    replace('ios/App/App.xcodeproj/project.pbxproj','PRODUCT_BUNDLE_IDENTIFIER = app.hatri.mobile;','PRODUCT_BUNDLE_IDENTIFIER = '+BUNDLE+';');
  }
}
function verifyPackage(root, env) {
  const firebase = firebaseConfig(env.HATRI_IOS_REHEARSAL_FIREBASE_CONFIG);
  const dist=path.join(root,'.native-dist');
  requireThat(['index.html','auth.js'].every(file=>fs.existsSync(path.join(dist,file))),'Missing rehearsal package entry files');
  for(const file of fs.readdirSync(dist,{recursive:true}).filter(file=>/\.(?:js|html|json)$/.test(file))) {
    const source = fs.readFileSync(path.join(dist,file),'utf8');
    requireThat(![LIVE_API,LIVE_PROJECT,LIVE_KEY,LIVE_SENDER].some(value=>source.includes(value)), 'Production backend or Firebase identifier retained in '+file);
    if(['index.html','auth.js'].includes(file)) requireThat(source.includes(API),'Missing rehearsal backend in '+file);
    if(file==='auth.js') requireThat(source.includes(firebase.projectId)&&source.includes(firebase.apiKey),'Missing rehearsal Firebase identity');
  }
}
async function verifyResources(env,fetcher=fetch) {
  requireInputs(env, ['HATRI_IOS_REHEARSAL_DB_ID']);
  const account=env.CLOUDFLARE_ACCOUNT_ID, token=env.CLOUDFLARE_API_TOKEN;
  requireThat(/^[0-9a-f]{32}$/.test(account||'') && token,'Missing Cloudflare rehearsal credential');
  const query=async endpoint=>{
    const response=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+endpoint,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(15000)});
    requireThat(response.ok,'Cloudflare rehearsal resource check failed: HTTP '+response.status);
    const value=await response.json();
    requireThat(value.success===true,'Cloudflare rehearsal resource check failed');
    return value.result;
  };
  const db=await query('/d1/database/'+encodeURIComponent(env.HATRI_IOS_REHEARSAL_DB_ID||''));
  requireThat(db?.name===WORKER && db.uuid===env.HATRI_IOS_REHEARSAL_DB_ID,'Rehearsal DB name/ID mismatch; refusing writes');
  const bucket=await query('/r2/buckets/'+MEDIA);
  requireThat(bucket?.name===MEDIA,'Rehearsal media bucket mismatch');
}
function writeSecrets(filename, env) {
  let key;
  try { key=createPrivateKey(env.APPLE_PRIVATE_KEY); } catch { throw Error('Invalid rehearsal Apple private key'); }
  requireThat(key.asymmetricKeyType==='ec' && key.asymmetricKeyDetails?.namedCurve==='prime256v1','Invalid rehearsal Apple private key');
  fs.writeFileSync(filename,JSON.stringify({APPLE_PRIVATE_KEY:env.APPLE_PRIVATE_KEY}),{mode:0o600});
}
module.exports={API,ORIGIN,BUNDLE,WORKER,MEDIA,prepare,firebaseConfig,verifyPackage,verifyResources,writeSecrets,catalogueSnapshot};
if(require.main===module) {
  (async()=>{
    const mode=process.argv[2];
    if(mode==='catalogue-snapshot') {console.log(catalogueSnapshot(process.argv[3],process.argv[4]));return;}
    if(mode==='resources') await verifyResources(process.env);
    else if(mode==='verify-package') verifyPackage(process.cwd(),process.env);
    else if(mode==='write-secrets') writeSecrets(process.argv[3],process.env);
    else prepare(process.cwd(),mode,process.env);
    console.log('Isolated iOS rehearsal '+mode+' verified.');
  })().catch(error=>{console.error(error.message);process.exitCode=1;});
}
