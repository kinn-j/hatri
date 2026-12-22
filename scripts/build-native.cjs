// Build a locally bundled mobile preview. Never use the committed legacy
// fallback, the live web URL as a remote shell, or production credentials.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const iosCandidate=process.argv.includes('--ios-candidate');
const target = path.join(root, '.native-dist');
const temp = fs.mkdtempSync(path.join(root, '.hatri-bundle-native-'));
try {
  const env = {...process.env, HATRI_RELEASE_MODE: 'cloudflare', HATRI_R2_IMAGE_DELIVERY: '1', HATRI_NATIVE_PREVIEW: '1', HATRI_IOS_CANDIDATE: iosCandidate?'1':'0'};
  for (const key of ['HATRI_CATALOGUE_CDN_ORIGIN','HATRI_CATALOGUE_CDN_MANIFEST','HATRI_APP_CHECK_SITE_KEY']) delete env[key];
  const result = spawnSync(process.execPath, [path.join(root,'scripts/stage-site.cjs'), temp],
    {cwd: root, env, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('Native web package failed');
  const html = fs.readFileSync(path.join(temp,'index.html'),'utf8');
  // A packaged app must never fall through to the embedded web OAuth popup.
  if (!html.includes('name="hatri-native-app" content="1"') || !html.includes('data-view="reels"')) throw Error('Unsafe native preview shell');
  for (const flag of ['hatri-kitchen-backend','hatri-discussions-backend','hatri-activity-backend','hatri-media-backend']) {
    if (!html.includes('name="'+flag+'"')) throw Error('Native package missing '+flag);
  }
  if (html.includes('name="hatri-account-deletion"')) throw Error('Unverified erasure flag in native package');
  // Pages-only marker is ignored by Android's AAPT asset filter. Keep the
  // native package byte-for-byte check focused on actual app files.
  fs.rmSync(path.join(temp,'.nojekyll'),{force:true});
  fs.rmSync(target, {recursive:true,force:true});
  fs.renameSync(temp,target);
  console.log(iosCandidate?'iOS candidate bundled. Live community remains gated; signing and acceptance still required.':'Native preview bundled locally with full shared UI. Live account and community access require verified backend admission.');
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
