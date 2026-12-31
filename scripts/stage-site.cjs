const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {buildSync} = require('esbuild');
const {Script} = require('node:vm');
const {releaseMetas,selectedRelease}=require('./launch-release.cjs');
const {loadDirectCatalogue}=require('./direct-catalogue.cjs');

const {readSource,publicPaths} = require('./frontend-sources.cjs');
const root = path.resolve(__dirname,'..');
const output = path.resolve(process.argv[2] || path.join(root,'dist'));
if (fs.existsSync(output) && fs.readdirSync(output).length) throw Error('Select an empty output directory.');
fs.mkdirSync(output,{recursive:true});

const read = name => fs.readFileSync(path.join(root,name),'utf8').replace(/\r\n?/g,'\n');
const write = (name,content) => fs.writeFileSync(path.join(output,name),content);
let html = publicPaths(read('index.html'));
const archivePath=path.join(root,'cloudflare/catalogue-archive.json');
const archive=fs.existsSync(archivePath)?JSON.parse(fs.readFileSync(archivePath,'utf8')):null;
const r2Only=!!archive&&process.env.HATRI_R2_IMAGE_DELIVERY==='1';
const r2Origin='https://hatri-catalogue-images.kinjangid09.workers.dev';
const committedRelease=JSON.parse(read('cloudflare/production-release.json'));
const release=selectedRelease(committedRelease,process.env.HATRI_RELEASE_MODE);
const nativePreview=process.env.HATRI_NATIVE_PREVIEW==='1';
const iosCandidate=process.env.HATRI_IOS_CANDIDATE==='1';
if(iosCandidate&&!nativePreview)throw Error('iOS candidate requires native build mode');
if(nativePreview&&(release.mode!=='cloudflare'||!r2Only))throw Error('Native preview requires Cloudflare R2 delivery');
const direct=process.env.HATRI_CATALOGUE_CDN_ORIGIN?loadDirectCatalogue(archive):null;
if(direct&&!r2Only)throw Error('Direct catalogue delivery requires R2-only build');
if(r2Only){
  // First visit must work even before a service worker controls the page.
  html=html.replaceAll('./images/',r2Origin+'/images/');
  html=replaceRequired(html,'HATRI_PROGRESSIVE_BROWSE=false,MEAL_BATCH=9','HATRI_PROGRESSIVE_BROWSE=true,MEAL_BATCH=9');
  html=replaceRequired(html,'DISH_BATCH=60,dishPageKey','DISH_BATCH=24,dishPageKey');
  // Browse with small individual photos instead of the large shared atlas.
  html=replaceRequired(html,'preview=mealPreview(mealPreviewInfo(bundledPhotoPath(key)))','preview=""');
  html=replaceRequired(html,'(eager?"":"loading=\'lazy\' fetchpriority=\'low\' ")','(eager?"":"loading=\'lazy\' ")');
  html=replaceRequired(html,'escapeHTML(photoSrc(id))','escapeHTML(photoSrc(id)+(!eager&&id.startsWith("images/")?"&thumb=1":""))');
  html=replaceRequired(html,'url("+photoSrc(photo)+")','url("+photoSrc(photo)+(photo.startsWith("images/")?"&thumb=1":"")+")');
  // The bounded meal window is already small. Keep meal photos in normal
  // layout to avoid interaction between skipped layout and native lazy loading.
  html=html.replace('</head>', `<style id="hatri-photographic-first-paint">
    /* The progressive window already limits DOM work; skipped flex layout can collapse card width. */
    .tgrid>.tile[data-recipe]>summary{width:100%;align-self:stretch}
    .tgrid>.tile[data-recipe]>summary>.ti{width:100%;min-width:0}
    .mos .mc,.tile .ti,.dt-photo,.meal-dish-opener .tile{background:var(--surface,#f5f5f5)!important}
    .recipe-photo-fallback,.mos .mc::before{display:none!important}
    #slides .sl.photo-backed{position:relative;overflow:hidden;isolation:isolate;background:#283630!important}
    #slides .sl.photo-backed>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;pointer-events:none}
    #slides .sl.photo-backed>b,#slides .sl.photo-backed>small,#slides .sl.photo-backed>u{z-index:2}
    #slides .sl.photo-backed::after{content:"";position:absolute;inset:auto 0 0;height:44%;background:rgba(0,0,0,.32);z-index:1;pointer-events:none}
    #slides .sl.photo-backed>img[hidden]{display:none!important}
  </style></head>`);
  html=html.replace('retry.origin===location.origin&&retry.pathname.includes("/images/")','(retry.origin===location.origin||retry.origin==='+JSON.stringify(r2Origin)+')&&retry.pathname.includes("/images/")');
  html=html.replace(/<link rel="preload" as="image" href="[^"]+" fetchpriority="high">/,match=>'<link rel="preconnect" href="'+r2Origin+'" crossorigin>'+match);

  html=html.replace('id+"?v="+(dishPhotoRevisions[id]||38)',JSON.stringify(r2Origin+'/')+'+id+"?v="+(dishPhotoRevisions[id]||38)');
  const original='return displayIngredientAtlasPhoto(display);';
  if(!html.includes(original))throw Error('Ingredient display mapping changed');
  html=html.replace(original,'display=typeof display==="string"&&display.startsWith("images/")?'+JSON.stringify(r2Origin+'/')+'+display+"?thumb=1":display;return displayIngredientAtlasPhoto(display);');
  if(!html.includes(JSON.stringify(r2Origin+'/')+'+id+"?v="'))throw Error('Recipe image mapping changed');
}
if(direct){
  // Embed only reviewed public catalogue keys; no bucket credentials or user data.
  const mapping=JSON.stringify(direct.mapping).replaceAll('<','\\u003c');
  const origin=JSON.stringify(direct.origin);
  const lookup='var HATRI_DIRECT_CATALOGUE='+mapping+';\nfunction directCataloguePhoto(id,thumb){var keys=Object.prototype.hasOwnProperty.call(HATRI_DIRECT_CATALOGUE,id)?HATRI_DIRECT_CATALOGUE[id]:null;return keys?'+origin+'+"/"+(thumb===2?(keys[2]||keys[0]):thumb&&keys[1]?keys[1]:keys[0]):"";}';
  html=replaceRequired(html,'function photoSrc(id){return id.indexOf("eggless-european/")===0?id+"?v=1":id.indexOf("images/")===0?'+JSON.stringify(r2Origin+'/')+'+id+"?v="+(dishPhotoRevisions[id]||38):"/_blob/"+id}',lookup+'\nfunction photoSrc(id,thumb){return id.indexOf("eggless-european/")===0?id+"?v=1":directCataloguePhoto(id,thumb)||(id.indexOf("images/")===0?'+JSON.stringify(r2Origin+'/')+'+id+"?v="+(dishPhotoRevisions[id]||38)+(thumb===2?"&thumb=2":thumb?"&thumb=1":""):"/_blob/"+id)}');
  html=replaceRequired(html,'escapeHTML(photoSrc(id)+(!eager&&id.startsWith("images/")?"&thumb=1":""))','escapeHTML(photoSrc(id,eager?2:true))');
  html=replaceRequired(html,'photoSrc(id)+(HATRI_PROGRESSIVE_BROWSE&&id.startsWith("images/")?"&thumb=1":"")','photoSrc(id,HATRI_PROGRESSIVE_BROWSE)');
  html=replaceRequired(html,'photoSrc(photo)+(photo.startsWith("images/")?"&thumb=1":"")','photoSrc(photo,true)');
  html=replaceRequired(html,JSON.stringify(r2Origin+'/')+'+display+"?thumb=1"','(directCataloguePhoto(display,true)||'+JSON.stringify(r2Origin+'/')+'+display+"?thumb=1")');
  html=replaceRequired(html,'(retry.origin===location.origin||retry.origin==='+JSON.stringify(r2Origin)+')&&retry.pathname.includes("/images/")','((retry.origin===location.origin||retry.origin==='+JSON.stringify(r2Origin)+')&&retry.pathname.includes("/images/"))||retry.origin==='+origin+'&&retry.pathname.startsWith("/catalogue/")');
  html=html.replace('</head>','<link rel="preconnect" href="'+direct.origin+'" crossorigin></head>');
}
if(r2Only&&!direct){
  // Version from the reviewed content inventory, not a manually maintained number.
  const revisions=JSON.stringify(Object.fromEntries(archive.images.map(row=>[row.path,row.sha256]))).replaceAll('<','\\u003c');
  const base=JSON.stringify(r2Origin+'/');
  const original='function photoSrc(id){return id.indexOf("eggless-european/")===0?id+"?v=1":id.indexOf("images/")===0?'+base+'+id+"?v="+(dishPhotoRevisions[id]||38):"/_blob/"+id}';
  html=replaceRequired(html,original,'var HATRI_IMAGE_REVISIONS='+revisions+';\nfunction catalogueRevisionQuery(id){var hash=Object.prototype.hasOwnProperty.call(HATRI_IMAGE_REVISIONS,id)?HATRI_IMAGE_REVISIONS[id]:"";return hash?"&rev="+hash+"-v1":"";}\n'+original.replace('dishPhotoRevisions[id]||38)','dishPhotoRevisions[id]||38)+catalogueRevisionQuery(id)'));
  html=replaceRequired(html,base+'+display+"?thumb=1"',base+'+display+"?thumb=1"+catalogueRevisionQuery(display)');
  html=replaceRequired(html,'escapeHTML(photoSrc(id)+(!eager&&id.startsWith("images/")?"&thumb=1":""))','escapeHTML(photoSrc(id)+(id.startsWith("images/")?(eager?"&thumb=2":"&thumb=1"):""))');
  html=html.replaceAll('cartThumbnail(photo?photoSrc(photo):','cartThumbnail(photo?photoSrc(photo)+(photo.startsWith("images/")?"&thumb=1":""):');
}
if(r2Only&&direct)html=html.replaceAll('cartThumbnail(photo?photoSrc(photo):','cartThumbnail(photo?photoSrc(photo,true):');
// The deployed app must not depend on WebKit issuing service-worker fetches
// for a nested module graph during an offline reload. Keep source modules
// separate for development, but publish one closed, same-origin boot bundle.
// Reels remains lazy: its module body is evaluated only on first opening.
function replaceRequired(source, before, after) {
  if (!source.includes(before) || source.indexOf(before) !== source.lastIndexOf(before))
    throw Error('Unexpected release entry point: ' + before);
  return source.replace(before, after);
}
html = replaceRequired(html, '<script type="module" src="./recipe-comments.js"></script>', '');
// The closed bundle has no external imports; a deferred classic entry avoids
// WebKit module-loader revalidation during disconnected document reloads.
html = replaceRequired(html, '<script type="module" id="authScript" src="./auth.js"></script>', '<script defer id="authScript" src="./auth.js"></script>');
html = replaceRequired(html, 'import("./recipe-reels.js")', 'window.HatriAccountBundleReady.then(function(){return window.HatriLoadReels()})');
// Legacy rollback builds retain the existing video experience; Cloudflare releases use Explore only.
if(release.mode!=='legacy'){
  html=replaceRequired(html,'aria-label="Reels"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="2.5" width="16" height="19" rx="4"/><path d="m10 8 6 4-6 4z"/></svg><span class="en">Reels</span>','aria-label="Explore"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m16 8-3 5-5 3 3-5z"/></svg><span class="en">Explore</span>');
  html=replaceRequired(html,'<h1 id="reels-title">Reels</h1>','<h1 id="reels-title">Explore</h1>');
  html=html.replace('</head>','<link rel="preconnect" href="https://hatri-api.kinjangid09.workers.dev" crossorigin><link rel="dns-prefetch" href="https://huggingface.co"></head>');
  html=replaceRequired(html,'return displayIngredientAtlasPhoto(display);','return displayIngredientAtlasPhoto(display,true);');
  html=replaceRequired(html,'Loading community videos…','Loading photos…');
  html=replaceRequired(html,'Could not load community videos.','Could not load Explore.');
}
// All packages expose the same four tabs; native community admission is
// determined at runtime by the exact-origin Worker, never by a build omission.
if(nativePreview){
  html=replaceRequired(html,'<head>','<head>\n<meta name="hatri-native-app" content="1">'+(iosCandidate?'\n<meta name="hatri-ios-candidate" content="1">':''));
}
const hashes = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).filter(Boolean)
  .map(body => "'sha256-" + createHash('sha256').update(body).digest('base64') + "'");
const policy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "script-src 'self' https://apis.google.com https://www.google.com/recaptcha/ https://www.gstatic.com " + hashes.join(' ') + (nativePreview?'':' https://www.googletagmanager.com'),
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://appleid.cdn-apple.com https://*.googleusercontent.com https://huggingface.co https://*.huggingface.co https://*.hf.co https://hatri-catalogue-images.kinjangid09.workers.dev https://hatri-api.kinjangid09.workers.dev" + (nativePreview?'':' https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com'),
  "media-src 'self' blob: https://storage.googleapis.com https://hatri-api.kinjangid09.workers.dev",
  "frame-src https://*.firebaseapp.com https://accounts.google.com https://www.google.com/recaptcha/ https://recaptcha.google.com",
  "connect-src 'self' https://hatri-api.kinjangid09.workers.dev https://*.googleapis.com https://*.firebaseapp.com https://*.cloudfunctions.net https://*.run.app https://www.google.com/recaptcha/ https://www.gstatic.com https://huggingface.co https://hatri-catalogue-images.kinjangid09.workers.dev http://localhost:9099 http://localhost:8080 http://localhost:5001 http://127.0.0.1:9099 http://127.0.0.1:8080 http://127.0.0.1:5001" + (nativePreview?'':' https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://www.googletagmanager.com'),
  "form-action 'self' https://storage.googleapis.com"
].map(rule=>direct&&/^(img-src|connect-src) /.test(rule)?rule+' '+direct.origin:rule).join('; ');
const siteKey = process.env.HATRI_APP_CHECK_SITE_KEY;
if (siteKey && !/^[A-Za-z0-9_-]{12,160}$/.test(siteKey)) throw Error('Invalid App Check site key.');
html = html.replace('<head>', '<head>\n<meta http-equiv="Content-Security-Policy" content="' + policy + '">' +
  (siteKey ? '\n<meta name="hatri-app-check" content="' + siteKey + '">' : '') +
  releaseMetas(release));
// Public web discovery only; native packages retain their existing entry point.
if (!nativePreview) {
  html = replaceRequired(html, '<title>Hatri — Pantry-first meal planner</title>', [
    '<title>Hatri – Indian Meal Planner with Your Ingredients</title>',
    '<meta name="description" content="Plan Indian meals using ingredients you already have at home. Find recipes and breakfast, lunch and dinner ideas based on your available ingredients.">',
    '<link rel="canonical" href="https://hatri.app/">',
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="Hatri – Indian Meal Planner with Your Ingredients">',
    '<meta property="og:description" content="Your ingredients. Your meals. Discover Indian meal ideas based on ingredients you already have.">',
    '<meta property="og:url" content="https://hatri.app/">',
    '<meta property="og:image" content="https://hatri.app/icons/apple-touch-icon.png">',
    '<meta name="twitter:card" content="summary">'
  ].join('\n'));
  write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: https://hatri.app/sitemap.xml\n');
  require('./generate-seo.cjs').generateSeo(output);
}
write('index.html',html);

const bundledModules = ['auth.js','activity.js','community-text.js','recipe-comments.js','recipe-reels.js','recipe-explore.js'];
const modules = ['hero-carousel.js','preferences.js',
  ...[...html.matchAll(/<script\b[^>]*\bsrc="\.\/([a-z-]+\.js)"/g)].map(match => match[1])];
for (const name of new Set(modules)) {
  if (!bundledModules.includes(name)) write(name,readSource(name));
}

// Use temporary, local source copies so esbuild can resolve all Firebase
// imports through the pinned npm package, including optional App Check.
const bundleInputs = fs.mkdtempSync(path.join(root,'.hatri-bundle-'));
try {
  for (const name of bundledModules) {
    const content = readSource(name).replace(/https:\/\/www\.gstatic\.com\/firebasejs\/13\.4\.0\/firebase-([a-z-]+)\.js/g,'firebase/$1');
    fs.writeFileSync(path.join(bundleInputs,name),content);
  }
  // Compile the same duration reader used by the publishing function into the lazy Reels code.
  fs.copyFileSync(path.join(root,'functions','reel-duration.mjs'),path.join(bundleInputs,'reel-duration.js'));
  const result = buildSync({
    stdin:{contents:[
      "import './auth.js';",
      "import './recipe-comments.js';",
      release.mode==='legacy'?"window.HatriLoadReels = () => import('./recipe-reels.js');":"window.HatriLoadReels = () => import('./recipe-explore.js');"
    ].join('\n'),resolveDir:bundleInputs,sourcefile:'hatri-account-entry.js'},
    absWorkingDir:root,platform:'browser',format:'esm',target:['es2022'],
    bundle:true,splitting:false,minify:true,write:false,metafile:true,
    outfile:path.join(output,'auth.js')
  });
  if(nativePreview&&(!Object.keys(result.metafile.inputs).some(name=>/\/recipe-explore\.js$/.test(name))||!Object.keys(result.metafile.inputs).some(name=>/\/recipe-comments\.js$/.test(name))))
    throw Error('Native package is missing shared community modules');
  const outputs = Object.values(result.metafile.outputs);
  if (result.outputFiles.length !== 1 || outputs.length !== 1 || outputs[0].imports.length || outputs[0].exports.length)
    throw Error('Offline account entry must be one self-contained JavaScript bundle with no external imports.');
  // esbuild's ESM output preserves top-level await and dependency evaluation
  // order. With zero external imports/exports it can run inside a strict
  // async function as a classic script, without WebKit's module loader.
  const classicEntry = 'window.HatriAccountBundleReady = (async function () {\n"use strict";\n' + result.outputFiles[0].text + '\n})();\n';
  // Fail the build if the emitted bundle still contains module-only syntax.
  new Script(classicEntry, {filename:'auth.js'});
  write('auth.js',classicEntry + '\nwindow.HatriAccountBundleReady.catch(function(error){console.warn("Hatri account bundle failed",error?.message);});\n');
} finally {
  fs.rmSync(bundleInputs,{recursive:true,force:true});
}
// Only the staged worker drops the now-bundled dependencies. The source app
// still uses and precaches its original separate modules for development.
let stagedWorker = publicPaths(read('sw.js'));
// The source service worker owns the release version. Derive staged variants
// from it rather than requiring another manual version bump in this script.
const sourceCache = stagedWorker.match(/const CACHE = '(hatri-v[1-9]\d*)-catalogue-delivery';/);
if(!sourceCache)throw Error('Unexpected source service worker cache name');
const stagedCache = variant => "const CACHE = '"+sourceCache[1]+"-catalogue-"+variant+"';";
if (process.env.HATRI_R2_IMAGE_DELIVERY === '1') {
  stagedWorker = replaceRequired(stagedWorker, "const CATALOGUE_IMAGE_ORIGIN = '';", "const CATALOGUE_IMAGE_ORIGIN = 'https://hatri-catalogue-images.kinjangid09.workers.dev';");
  stagedWorker = replaceRequired(stagedWorker, stagedCache('delivery'), stagedCache('r2'));
}
if(r2Only){
  stagedWorker=replaceRequired(stagedWorker,'const R2_ONLY = false;','const R2_ONLY = true;');
  stagedWorker=replaceRequired(stagedWorker,stagedCache('r2'),stagedCache('only'));
}
if(direct)stagedWorker=replaceRequired(stagedWorker,"const DIRECT_CDN_ORIGIN = '';",'const DIRECT_CDN_ORIGIN = '+JSON.stringify(direct.origin)+';');
if(direct||release.mode!==committedRelease.mode){
  const revision=createHash('sha256').update(JSON.stringify([release,direct?.origin,direct?.mapping])).digest('hex').slice(0,12);
  stagedWorker=stagedWorker.replace(/const CACHE = '([^']+)';/,(_,name)=>"const CACHE = '"+name+"-"+revision+"';");
}
new Script(stagedWorker, {filename:'sw.js'});
for (const name of bundledModules.filter(name => name !== 'auth.js')) {
  stagedWorker = replaceRequired(stagedWorker, "'./" + name + "', ", '');
}
write('sw.js',stagedWorker);
write('manifest.webmanifest',read('manifest.webmanifest'));
write('privacy.html',read('privacy.html'));
// The native privacy document remains script-free; its web-only settings link opens the canonical site.
if(nativePreview) write('privacy.html',read('privacy.html').replaceAll('href="./analytics-settings/', 'href="https://hatri.app/analytics-settings/'));
write('.nojekyll','');
for (const directory of ['images','icons','eggless-european']) {
  // Ingredient photographs are nested under images/ingredients and must be
  // deployed alongside top-level dish photos.
  function copyMedia(relative) {
    for (const entry of fs.readdirSync(path.join(root,relative),{withFileTypes:true})) {
      const name=path.join(relative,entry.name);
      if(entry.isDirectory()) { copyMedia(name); continue; }
      if(!entry.isFile())continue;
      if(r2Only&&directory==='images'&&entry.name!=='photos.json')continue;
      if(!/\.(?:webp|png|avif|jpe?g|ico)$/i.test(entry.name)
        && !(relative===directory&&directory==='images'&&entry.name==='photos.json'))continue;
      fs.mkdirSync(path.dirname(path.join(output,name)),{recursive:true});
      fs.copyFileSync(path.join(root,name),path.join(output,name));
    }
  }
  copyMedia(directory);
}
// Optional reviewed static atlas bundle. Keep canonical catalogue URLs unchanged.
const atlasManifest=path.join(root,'ingredient-atlas-static.json');
if(fs.existsSync(atlasManifest)){
  const atlas=JSON.parse(fs.readFileSync(atlasManifest,'utf8'));
  if(atlas.license!=='CC0-1.0'||!/^[a-f0-9]{40}$/.test(atlas.upstreamRevision)||!atlas.urls||typeof atlas.urls!=='object')throw Error('Invalid static atlas manifest');
  const unique=new Set(Object.values(atlas.urls));let bytes=0;
  for(const [source,target] of Object.entries(atlas.urls)){
    if(!/^https:\/\/huggingface\.co\/datasets\/ionicam\/ingredient-atlas\/resolve\/main\/images\/webp\/512\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(source)||!/^images\/ingredient-atlas\/[a-f0-9]{64}\.webp$/.test(target))throw Error('Invalid atlas mapping');
    if(!/^[a-f0-9]{64}$/.test(atlas.sourceHashes?.[source]||''))throw Error('Missing reviewed source hash');
  }
  for(const target of unique){
    if(r2Only){
      const row=archive.images.find(r=>r.path===target);
      if(!row||row.sha256!==path.basename(target,'.webp'))throw Error('Static atlas checksum mismatch');
      bytes+=row.bytes;
    }else{
      const content=fs.readFileSync(path.join(output,target));bytes+=content.length;
      if(createHash('sha256').update(content).digest('hex')!==path.basename(target,'.webp'))throw Error('Static atlas checksum mismatch');
    }
  }
  if(bytes>32*1024*1024||bytes!==atlas.bytes||unique.size!==atlas.uniqueFiles)throw Error('Static atlas budget or inventory mismatch');
  fs.appendFileSync(path.join(output,'ingredient-images.js'),'\nvar HATRI_STATIC_ATLAS='+JSON.stringify(atlas.urls)+';\n');
}
if(r2Only){
  const expected=new Set(archive.images.map(row=>row.path));
  for(const name of expected)fs.rmSync(path.join(output,name),{force:true});
  function check(dir){
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      const file=path.join(dir,entry.name);
      if(entry.isDirectory())check(file);
      else if(/\.(webp|png|avif|jpe?g|ico)$/i.test(entry.name))throw Error('Unexpected local catalogue image: '+file);
    }
  }
  check(path.join(output,'images'));
}
console.log('Hatri site staged at',output);
