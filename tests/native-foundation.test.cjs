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
  assert.equal(config.server.hostname,'localhost');
  assert.equal(config.server.androidScheme,'https');
  assert.equal(config.server.iosScheme,'capacitor');
  assert.equal(config.server.url,undefined);
  assert.equal(config.server.allowNavigation,undefined);
  assert.equal(config.android.allowMixedContent,false);
  assert.match(read('android/app/build.gradle'),/applicationId "app\.hatri\.mobile"/);
  assert.match(read('android/variables.gradle'),/targetSdkVersion = 36/);
  assert.match(read('ios/App/App.xcodeproj/project.pbxproj'),/PRODUCT_BUNDLE_IDENTIFIER = app\.hatri\.mobile;/);
});
test('native preview has no camera, microphone, storage, or backup permission',()=>{
  const manifest=read('android/app/src/main/AndroidManifest.xml');
  assert.deepEqual([...manifest.matchAll(/<uses-permission android:name="([^"]+)"/g)].map(m=>m[1]),['android.permission.INTERNET']);
  assert.match(manifest,/android:allowBackup="false"/);
  assert.match(manifest,/android:usesCleartextTraffic="false"/);
  assert.doesNotMatch(read('ios/App/App/Info.plist'),/NS(Camera|Microphone|PhotoLibrary)UsageDescription/);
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
  assert.match(workflow,/options: \[android, ios, both\]/);
  assert.match(workflow,/default: android/);
  assert.match(workflow,/:app:assembleDebug :app:bundleRelease/);
  assert.match(workflow,/verify-android-preview\.py/);
  assert.match(workflow,/hatri-android-UNSIGNED-not-for-play-upload/);
  assert.doesNotMatch(read('android/app/build.gradle'),/signingConfig\s+signingConfigs\.debug/);
});
