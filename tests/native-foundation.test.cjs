const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
test('native projects bundle Hatri, not a remote URL or cleartext shell',()=>{
  const config=JSON.parse(read('capacitor.config.json'));
  assert.equal(config.appId,'app.hatri.mobile');
  assert.equal(config.appName,'Hatri');
  assert.equal(config.webDir,'.native-dist');
  assert.equal(config.server.hostname,'android.hatri.app');
  assert.equal(config.server.androidScheme,'https');
  assert.equal(config.server.iosScheme,'capacitor');
  assert.equal(config.server.url,undefined);
  assert.equal(config.server.allowNavigation,undefined);
  assert.equal(config.android.allowMixedContent,false);
  assert.match(read('android/app/build.gradle'),/applicationId "app\.hatri\.mobile"/);
  assert.match(read('android/variables.gradle'),/targetSdkVersion = 36/);
  assert.match(read('ios/App/App.xcodeproj/project.pbxproj'),/PRODUCT_BUNDLE_IDENTIFIER = app\.hatri\.mobile;/);
});
test('native voice permission is minimal and camera/gallery remain system-mediated',()=>{
  const manifest=read('android/app/src/main/AndroidManifest.xml');
  assert.deepEqual([...manifest.matchAll(/<uses-permission android:name="([^"]+)"/g)].map(m=>m[1]),['android.permission.INTERNET','android.permission.RECORD_AUDIO']);
  assert.match(manifest,/android:allowBackup="false"/);
  assert.match(manifest,/android:usesCleartextTraffic="false"/);
  for(const key of ['NSCameraUsageDescription','NSPhotoLibraryUsageDescription','NSMicrophoneUsageDescription','NSSpeechRecognitionUsageDescription'])assert.ok(read('ios/App/App/Info.plist').includes(key));
  const android=read('android/app/src/main/java/app/hatri/mobile/HatriNativePlugin.java'),ios=read('ios/App/App/SceneDelegate.swift');
  assert.match(android,/SpeechRecognizer.createOnDeviceSpeechRecognizer/);
  assert.doesNotMatch(android,/SpeechRecognizer.createSpeechRecognizer\(/);
  assert.match(ios,/requiresOnDeviceRecognition = true/);
  assert.match(ios,/supportsOnDeviceRecognition/);
});
test('mobile dependency versions are exact and locked',()=>{
  const pkg=JSON.parse(read('package.json')), lock=JSON.parse(read('package-lock.json'));
  const versions=['@capacitor/core','@capacitor/android','@capacitor/ios','@capacitor/cli'].map(name=>{
    const version=pkg.dependencies?.[name]||pkg.devDependencies[name];
    assert.match(version,/^8\.\d+\.\d+$/);
    assert.equal(lock.packages['node_modules/'+name].version,version);
    return version;
  });
  assert.equal(new Set(versions).size,1);
});
test('Android workflow builds and verifies both package formats without store signing',()=>{
  const workflow=read('.github/workflows/native-preview.yml');
  assert.match(workflow,/options: \[android, ios, both, ios-preflight, ios-release, ios-internal, ios-rehearsal\]/);
  assert.match(workflow,/default: android/);
  assert.match(workflow,/:app:assembleDebug :app:bundleRelease/);
  assert.match(workflow,/verify-android-preview\.py/);
  assert.match(workflow,/hatri-android-UNSIGNED-not-for-play-upload/);
  assert.doesNotMatch(read('android/app/build.gradle'),/signingConfig\s+signingConfigs\.debug/);
});
test('native Google sign-in waits for native configuration, live D1 and complete erasure before opening the system chooser',async()=>{
  const {createContext,runInContext}=require('node:vm');
  const source=read('src/account/auth.js');
  const code=source.slice(source.indexOf('async function androidAccountAdmission()'),source.indexOf('// Android uses the platform share sheet'));
  let configured=false,ready=false,erasure=false,retired=false,credential={idToken:'test-google-token'};
  const events=[];
  const context={androidDeletionReady:false,auth:{},AbortSignal,Error,Object,nativeBridge:()=>({googleStatus:async()=>({configured}),googleSignIn:async()=>{events.push('chooser');return credential;}}),
    fetch:async(url,options)=>{events.push('readiness');assert.match(url,/\/launch\/status$/);assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');return {ok:ready,json:async()=>({enabled:{kitchen:ready,erasure},legacy:{retired}})};},
    GoogleAuthProvider:{credential:id=>({id})},signInWithCredential:async(_auth,value)=>{assert.equal(value.id,'test-google-token');events.push('firebase');}};
  createContext(context);runInContext(code,context);
  const run=()=>runInContext('nativeGoogleSignIn()',context);
  await assert.rejects(run(),{code:'native/not-configured'});assert.deepEqual(events,[]);
  configured=true;await assert.rejects(run(),{code:'native/not-ready'});assert.deepEqual(events,['readiness']);
  ready=true;await assert.rejects(run(),{code:'native/not-ready'});assert.equal(context.androidDeletionReady,false);
  erasure=true;await assert.rejects(run(),{code:'native/not-ready'});assert.equal(context.androidDeletionReady,false);
  retired=true;credential={};await assert.rejects(run(),{code:'native/credential'});assert.deepEqual(events.slice(-2),['readiness','chooser']);
  credential={idToken:'test-google-token'};await run();assert.deepEqual(events.slice(-3),['readiness','chooser','firebase']);assert.equal(context.androidDeletionReady,true);
  erasure=false;await assert.rejects(run(),{code:'native/not-ready'});assert.equal(context.androidDeletionReady,false);
  assert.match(read('android/app/src/main/java/app/hatri/mobile/HatriNativePlugin.java'),/GetSignInWithGoogleOption\.Builder\(clientId\)/);
  assert.match(read('android/app/src/main/java/app/hatri/mobile/MainActivity.java'),/registerPlugin\(HatriNativePlugin\.class\)/);
  assert.equal(JSON.parse(read('capacitor.config.json')).loggingBehavior,'none');
});

test('approved Android store art, rounded legacy launcher and adaptive splash remain distinct',()=>{
  const icon=fs.readFileSync(path.join(root,'android/app/src/main/res/drawable-nodpi/hatri_brand.png'));
  assert.equal(icon.readUInt32BE(16),512);assert.equal(icon.readUInt32BE(20),512);
  assert.equal(require('node:crypto').createHash('sha256').update(icon).digest('hex'),'b9c9d5ea089abb9f762aa8a5fbcfee4cfd9eb5943eadb64cead2c3eefa57df7e');
  const rounded=fs.readFileSync(path.join(root,'android/app/src/main/res/drawable-nodpi/hatri_brand_rounded.png'));
  assert.deepEqual(rounded,fs.readFileSync(path.join(root,'icons/icon-512x512.png')));
  assert.equal(rounded.readUInt32BE(16),512);assert.equal(rounded.readUInt32BE(20),512);
  assert.equal(rounded[25],6,'rounded launcher must retain RGBA transparency');
  assert.match(read('android/app/src/main/res/drawable/hatri_launcher_foreground.xml'),/@drawable\/hatri_brand"/);
  for(const suffix of ['','_round']){
    assert.match(read('android/app/src/main/res/mipmap-anydpi/ic_launcher'+suffix+'.xml'),/@drawable\/hatri_brand_rounded"/);
    assert.match(read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher'+suffix+'.xml'),/@drawable\/hatri_launcher_foreground/);
  }
  assert.match(read('android/app/src/main/res/values/styles.xml'),/windowSplashScreenAnimatedIcon/);
  assert.match(read('android/app/src/main/java/app/hatri/mobile/MainActivity.java'),/SplashScreen.installSplashScreen/);
  assert.match(read('android/app/src/main/res/values-hi/strings.xml'),/<string name="app_name">Hatri<\/string>/);
  assert.match(read('android/app/src/main/res/values-hi/strings.xml'),/<string name="title_activity_main">Hatri<\/string>/);
  const listing=read('mobile/android/PLAY_STORE_LISTING.md');
  assert.match(listing,/Find recipes you can cook with ingredients already in your kitchen\./);
  assert.match(listing,/https:\/\/hatri\.app\/privacy\.html#delete-account/);
});

test('iOS launcher and centered splash preserve the approved final artwork',()=>{
  const hashes = {
    'AppIcon.appiconset/AppIcon-512@2x.png':[1024,'0764a7c204a1246d6610240567c6d305eee0b820f8fb9e4811c9051f8f6d9bae'],
    'Splash.imageset/HatriSplash.png':[400,'d9e536586bc0b1acd6c5f6c419a25e4faa5b18fc45c9646b88496113d06b6f1d',160]
  };
  for(const [file,[size,digest,height=size]] of Object.entries(hashes)){
    const bytes=fs.readFileSync(path.join(root,'ios/App/App/Assets.xcassets',file));
    assert.equal(bytes.readUInt32BE(16),size);
    assert.equal(bytes.readUInt32BE(20),height);
    assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),digest);
  }
  const splash=JSON.parse(read('ios/App/App/Assets.xcassets/Splash.imageset/Contents.json'));
  assert.equal(splash.images[0].filename,'HatriSplash.png');
  const story=read('ios/App/App/Base.lproj/LaunchScreen.storyboard');
  assert.match(story,/contentMode="scaleAspectFit" image="Splash"/);
  assert.match(story,/firstAttribute="centerX"/);
  assert.match(story,/firstAttribute="centerY"/);
});

test('native and web packages include identical community navigation and modules',()=>{
  const os=require('node:os'),{execFileSync}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-native-gates-'));
  try{
    for(const native of [false,true]){
      const dest=path.join(dir,native?'native':'web');
      execFileSync(process.execPath,['scripts/stage-site.cjs',dest],{cwd:root,stdio:'pipe',timeout:120000,env:{...process.env,HATRI_RELEASE_MODE:'cloudflare',HATRI_R2_IMAGE_DELIVERY:'1',HATRI_CATALOGUE_CDN_ORIGIN:'',HATRI_APP_CHECK_SITE_KEY:'',HATRI_NATIVE_PREVIEW:native?'1':'0'}});
      const html=fs.readFileSync(path.join(dest,'index.html'),'utf8'),bundle=fs.readFileSync(path.join(dest,'auth.js'),'utf8');
      assert.equal(html.includes('name="hatri-native-app" content="1"'),native);
      assert.deepEqual(fs.readFileSync(path.join(dest,'icons/hatri-wordmark.png')),fs.readFileSync(path.join(root,'icons/hatri-wordmark.png')));
      assert.ok(html.includes('data-view="reels"'));
      for(const endpoint of ['/community/comments','/community/explore'])assert.ok(bundle.includes(endpoint),endpoint);
      for(const name of ['recipes','order','table'])assert.ok(html.includes('data-view="'+name+'"'),name);
      assert.match(html,/href="\.\/privacy\.html#delete-account"/);
      assert.doesNotMatch(html,/name="hatri-account-deletion"/);
    }
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('unsupported native platform cannot fall back to legacy Firestore routing',async()=>{
  const {runInNewContext}=require('node:vm'),source=read('src/account/auth.js');
  const code=source.slice(source.indexOf('async function primaryDiscovery('),source.indexOf('function hydratePrimary('));
  const run=(nativeApp,androidNative)=>runInNewContext(code+'\nprimaryDiscovery({})',{nativeApp,androidNative,iosNative:false,location:{origin:'capacitor://android.hatri.app'}});
  await assert.rejects(run(true,false),/native_backend_not_ready/);
  assert.equal((await run(false,false)).backend,'firebase');
});

test('iOS exact native sharing bridge does not enable unsupported authentication or Android back behavior',()=>{
  const {runInNewContext}=require('node:vm');
  const source=read('src/account/auth.js');
  const code=source.slice(source.indexOf('const nativeApp ='),source.indexOf('let nativeSignInPending'));
  for(const [platform,protocol,hostname,origin,expected] of [
    ['ios','capacitor:','android.hatri.app','null',true],
    ['ios','https:','android.hatri.app','https://android.hatri.app',false],
    ['ios','capacitor:','other.hatri.app','null',false],
    ['android','https:','android.hatri.app','https://android.hatri.app',true]
  ]){
    const plugin={shareHatri(){}}, result=runInNewContext(code+';({share:nativeShareBridge(),auth:nativeBridge()})',{
      document:{querySelector:()=>({content:'1'})},
      location:{protocol,hostname,origin},
      window:{Capacitor:{getPlatform:()=>platform,Plugins:{HatriNative:plugin}}}
    });
    assert.equal(result.share,expected?plugin:null);
    assert.equal(result.auth,platform==='android'?plugin:null);
  }
  const swift=read('ios/App/App/SceneDelegate.swift');
  assert.match(swift,/registerPluginInstance\(HatriNativePlugin\(\)\)/);
  assert.match(swift,/UIActivityViewController/);
  assert.match(swift,/popover\.sourceRect/);
  assert.match(swift,/googleSignIn/);
  assert.match(swift,/appleSignIn/);
  assert.match(swift,/SecRandomCopyBytes/);
  assert.match(swift,/SHA256.hash/);
  assert.match(source,/if \(androidNative \|\| iosNative \|\| !nativeApp\)/);
  assert.match(source,/if \(androidNative\) \{\s*window\.HatriNativeBack/);
});

test('the iOS build embeds and verifies the guest privacy manifest and device package',()=>{
  const project=read('ios/App/App.xcodeproj/project.pbxproj');
  assert.match(project,/PrivacyInfo\.xcprivacy in Resources/);
  assert.match(project,/path = PrivacyInfo\.xcprivacy;/);
  assert.equal(read('ios/App/App/PrivacyInfo.xcprivacy'),read('mobile/ios/PrivacyInfo.xcprivacy'));
  const workflow=read('.github/workflows/native-preview.yml');
  assert.match(workflow,/generic\/platform=iOS' .*CODE_SIGNING_ALLOWED=NO build/);
  assert.match(workflow,/verify-ios-preview\.py .*iPhoneSimulator/);
  assert.match(workflow,/verify-ios-preview\.py .*iPhoneOS/);
  assert.match(read('mobile/ios/APP_STORE_LISTING.md'),/NOT FOR SUBMISSION/);
});


test('Android deletion uses live capability not a packaged flag and freshly reauthenticates before erase',async()=>{
  const {createContext,runInContext}=require('node:vm'),source=read('src/account/auth.js');
  const start=source.indexOf('async function androidAccountAdmission()'),end=source.indexOf('// Android uses the platform share sheet',start);
  const gate=source.slice(source.indexOf('function accountDeletionReleased()'),source.indexOf('function markProductionErased('));
  let ready=true,current=true,credential=true;
  const calls=[],user={};
  const context=createContext({androidNative:true,iosNative:false,androidDeletionReady:false,AbortSignal,location:{origin:'https://android.hatri.app'},document:{querySelector:()=>null},nativeBridge:()=>({googleStatus:async()=>({configured:true}),googleSignIn:async()=>{calls.push('chooser');return credential?{idToken:'token'}:{}}}),fetch:async()=>({ok:ready,json:async()=>({enabled:{kitchen:true,erasure:true},legacy:{retired:true}})}),GoogleAuthProvider:{credential:id=>id},reauthenticateWithCredential:async(u,c)=>{assert.equal(u,user);assert.equal(c,'token');calls.push('reauth')},user,stillCurrent:()=>current});
  runInContext(source.slice(start,end)+gate,context);
  assert.equal(runInContext('accountDeletionReleased()',context),false);
  await runInContext('androidPrepareDeletion(user,stillCurrent)',context);
  assert.deepEqual(calls,['chooser','reauth']);assert.equal(runInContext('accountDeletionReleased()',context),true);
  ready=false;await assert.rejects(runInContext('androidPrepareDeletion(user,stillCurrent)',context),{code:'native/not-ready'});assert.equal(runInContext('accountDeletionReleased()',context),false);
  ready=true;current=false;await assert.rejects(runInContext('androidPrepareDeletion(user,stillCurrent)',context),/account_changed/);assert.deepEqual(calls,['chooser','reauth']);
  current=true;credential=false;await assert.rejects(runInContext('androidPrepareDeletion(user,stillCurrent)',context),{code:'native/credential'});assert.deepEqual(calls,['chooser','reauth','chooser']);
  context.androidNative=false;assert.equal(runInContext('accountDeletionReleased()',context),false,'ordinary web at the reserved hostname cannot claim native admission');
});

test('both exact native clients retry live community admission and require registered terms acceptance',async()=>{
  const {createContext,runInContext}=require('node:vm');
  const source=read('src/account/auth.js');
  const code=source.slice(source.indexOf('// Both native packages include Explore.'),source.indexOf('// The packaged Android shell'));
  for(const iosNative of [false,true]){
    let ready=false,confirmed=false,confirmations=0;
    const events=[],calls=[];
    const user={isAnonymous:false};
    const window={addEventListener(){},confirm(){confirmations++;return confirmed;}};
    const context=createContext({nativeApp:true,androidNative:!iosNative,iosNative,window,Event,AbortSignal,auth:{currentUser:user},
      document:{hidden:false,documentElement:{lang:'en'},addEventListener(){},dispatchEvent:e=>events.push(e.type),getElementById:()=>null},
      fetch:async(_url,options)=>{calls.push(options);return {ok:true,json:async()=>({enabled:{[iosNative?'iosCommunity':'androidCommunity']:ready,[iosNative?'androidCommunity':'iosCommunity']:true}})};}
    });
    runInContext(code,context);
    await window.HatriRefreshCommunity();
    assert.equal(window.HatriNativeCommunityReady,false,'other platform readiness is not sufficient');
    assert.throws(()=>window.HatriCommunityTermsHeader(),/community_unavailable/);
    ready=true;assert.equal(await window.HatriRefreshCommunity(),true);
    assert.deepEqual(events,['hatri:community-readiness']);
    assert.throws(()=>window.HatriCommunityTermsHeader(),/community_terms_required/);
    confirmed=true;
    assert.equal(window.HatriCommunityTermsHeader()['X-Hatri-Community-Terms'],'2026-12-20');
    assert.equal(window.HatriCommunityTermsHeader()['X-Hatri-Community-Terms'],'2026-12-20');
    assert.equal(confirmations,2,'terms are remembered for the current account only');
    context.auth.currentUser={isAnonymous:true};
    assert.throws(()=>window.HatriCommunityTermsHeader(),/community_unavailable/);
    ready=false;await window.HatriRefreshCommunity();
    assert.equal(window.HatriNativeCommunityReady,false);
    assert.equal(events.length,2);
    assert.ok(calls.every(options=>options.credentials==='omit'&&options.cache==='no-store'&&options.redirect==='error'));
  }
});

test('Android live community requires the same review/blocking/erasure controls as iOS',async()=>{
  const {isHatriCommunityOrigin,ANDROID_ORIGIN,IOS_ORIGIN}=await import('../cloudflare/site-origins.mjs');
  const flags={ANDROID_NATIVE_ENABLED:'1',ANDROID_NATIVE_COMMUNITY_ENABLED:'1',PRODUCTION_COMMUNITY_BLOCKING:'1',PRODUCTION_COMMUNITY_REVIEW:'1',PRODUCTION_KITCHEN_ERASURE:'1',PRODUCTION_LEGACY_RETIRED:'1'};
  assert.equal(isHatriCommunityOrigin(ANDROID_ORIGIN,flags),true);
  for(const flag of Object.keys(flags))assert.equal(isHatriCommunityOrigin(ANDROID_ORIGIN,{...flags,[flag]:'0'}),false,flag);
  assert.equal(isHatriCommunityOrigin(ANDROID_ORIGIN,{...flags,PRIVATE_PREFERENCES_PILOT:'1'}),false);
  assert.equal(isHatriCommunityOrigin(IOS_ORIGIN,flags),false);
  assert.equal(isHatriCommunityOrigin('https://android.hatri.app.evil.test',flags),false);
  assert.equal(isHatriCommunityOrigin('https://hatri.app',flags),true);
  assert.match(read('cloudflare/worker.mjs'),/isNativeOrigin\(origin\)&&\["create","edit"\].includes\(action\)&&!communityTermsAccepted\(request\)/);
  assert.equal((read('cloudflare/explore.mjs').match(/isNativeOrigin\(origin\)&&!communityTermsAccepted\(request\)/g)||[]).length,2);
});

test('Android CI uses the documented Central mirror and a reusable cache without skipping package checks',()=>{
  const workflow=read('.github/workflows/native-preview.yml');
  const job=workflow.slice(workflow.indexOf('  android:'),workflow.indexOf('  ios:'));
  const init=read('android/ci-maven-central.init.gradle');
  assert.match(init,/https:\/\/maven-central\.storage-download\.googleapis\.com\/maven2\//);
  assert.match(init,/repo\.url/);
  assert.match(init,/url\.host in \['repo\.maven\.apache\.org', 'repo1\.maven\.org'\]/);
  assert.match(init,/project\.buildscript\.repositories/);
  assert.match(init,/project\.repositories/);
  assert.match(init,/settings\.pluginManagement\.repositories/);
  assert.match(init,/settings\.dependencyResolutionManagement\.repositories/);
  assert.match(job,/restore-keys:\s*\|\s*gradle-central-mirror-v1-/);
  assert.match(workflow,/push:\s*branches: \[main\]/);
  assert.match(job,/github\.event_name == 'push'/);
  assert.match(job,/--offline --init-script "\$init_script".*verifyCentralMirror/);
  assert.match(job,/--max-workers=2 --init-script "\$init_script" :app:assembleDebug :app:bundleRelease/);
  assert.match(job,/grep -q 'Received status code 429 from server'/);
  assert.match(job,/grep -Eq 'Received status code \(502\|503\|504\) from server'/);
  assert.match(job,/test -s "\$apk"/);
  assert.match(job,/test -s "\$aab"/);
  assert.match(job,/python3 \.\.\/scripts\/verify-android-preview\.py/);
  assert.doesNotMatch(job,/continue-on-error/);
  assert.doesNotMatch(read('android/build.gradle'),/maven-central\.storage-download/,'local/signing builds retain the normal repositories');
});
