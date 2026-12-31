/* Hatri website shell. Increase cache version when shipping changes. */
const CACHE = 'hatri-v243-catalogue-delivery';
// Only the explicitly verified production Pages build enables this origin.
const CATALOGUE_IMAGE_ORIGIN = '';
const DIRECT_CDN_ORIGIN = '';
const DIRECT_PHOTO_LIMIT = 500;
const R2_ONLY = false;
const MEAL_PREVIEW = './images/meal-previews.webp?v=4e6819dc5ba3';
const NORTH_INDIA_MEAL_PREVIEW = './images/meal-previews-north-india.webp?v=739de7a91bda';
// Recipe photos retain their versioned URLs across app-shell releases.
const PHOTO_CACHE = 'hatri-recipe-photos';
const PHOTO_LIMIT = R2_ONLY ? 600 : 240;
const INGREDIENT_CACHE = 'hatri-ingredient-photos-v1';
const REMOTE_PHOTO_LIMIT = 224;
const scope = new URL(self.registration.scope);
const shellURL = new URL('index.html', scope);
const isShellNavigation = url => url.pathname === scope.pathname || url.pathname === shellURL.pathname;
let photoWrites = Promise.resolve(),ingredientWrites=Promise.resolve();
const photoOrder = new Map();
async function trimPhotos(cache, limit, include, refreshed) {
  let order = photoOrder.get(limit);
  if (!order) {
    order = new Set((await cache.keys()).map(request => request.url).filter(url => include(new URL(url))));
    photoOrder.set(limit, order);
  }
  if (refreshed) {
    const url = typeof refreshed === 'string' ? refreshed : refreshed.url;
    order.delete(url);
    order.add(url);
  }
  while (order.size > limit) {
    const oldest = order.values().next().value;
    await cache.delete(oldest);
    order.delete(oldest);
  }
}
function storePhoto(cache, key, response, limit, include) {
  const ingredient=include===isRemoteIngredient;
  const write = (ingredient?ingredientWrites:photoWrites).then(async () => {
    await cache.put(key, response);
    await trimPhotos(cache,limit,include,key);
  });
  if(ingredient)ingredientWrites=write.catch(()=>{});else photoWrites = write.catch(() => {});
  return write;
}
function isRemoteIngredient(url) {
  return url.hostname==='huggingface.co' && url.pathname.startsWith('/datasets/ionicam/ingredient-atlas/resolve/main/images/');
}
function isBundledPhoto(url) {
  return url.href.startsWith(new URL('images/', self.registration.scope).href) &&
    /[.](webp|png|jpe?g|avif)$/i.test(url.pathname);
}
async function fetchCataloguePhoto(request, options) {
  if (CATALOGUE_IMAGE_ORIGIN) {
    const url = new URL(request.url || request);
    if (isBundledPhoto(url)) {
      const relative = url.pathname.slice(new URL('images/', scope).pathname.length);
      const remote = new URL('/images/' + relative, CATALOGUE_IMAGE_ORIGIN);
      remote.search = url.search;
      try {
        const response = await fetch(remote.href, {mode:'cors', credentials:'omit', redirect:'error', cache:options?.cache || 'default', signal:AbortSignal.timeout(45000)});
        if (response.ok && response.headers.get('X-Hatri-Image-Source') === 'r2' &&
            /^image\//i.test(response.headers.get('Content-Type') || '')) return response;
      } catch { /* Retain the original static fallback until cleanup is approved. */ }
    }
  }
  if(R2_ONLY&&isBundledPhoto(new URL(request.url || request)))return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
  return fetch(request, options);
}
// Coalesce simultaneous requests for the same bounded public variant. Do not
// retain large originals or account/community media in this in-flight map.
const catalogueVariantRequests = new Map();
async function fetchSharedCataloguePhoto(request,options){
  const url=new URL(request.url),variant=url.searchParams.get('thumb');
  if(!R2_ONLY||!isBundledPhoto(url)||!['1','2'].includes(variant)||options?.cache==='reload')
    return fetchCataloguePhoto(request,options);
  const key=url.href;
  let pending=catalogueVariantRequests.get(key);
  if(!pending){
    pending=(async()=>{
      const response=await fetchCataloguePhoto(request,options);
      const headers=new Headers(response.headers);
      for(const name of ['content-encoding','content-length','transfer-encoding'])headers.delete(name);
      if(!response.ok)return {bytes:null,headers,status:response.status};
      const bytes=await response.arrayBuffer();
      const limit=variant==='1'?32768:184320;
      if(bytes.byteLength>limit||!bytes.byteLength)return {bytes:null,headers:{'Cache-Control':'no-store'},status:503};
      return {bytes,headers,status:response.status};
    })();
    catalogueVariantRequests.set(key,pending);
    const clear=()=>{if(catalogueVariantRequests.get(key)===pending)catalogueVariantRequests.delete(key);};
    pending.then(clear,clear);
  }
  const {bytes,headers,status}=await pending;
  return new Response(bytes,{headers,status});
}
const SHELL = ['./', './index.html', './src/state/preferences.js', './src/account/auth.js', './src/account/community-text.js', './src/account/recipe-comments.js', './src/account/recipe-reels.js', './src/account/recipe-explore.js', './src/catalogue/vrat-recipes.js', './src/catalogue/instagram-recipes.js', './src/catalogue/quick-north-recipes.js', './src/catalogue/desi-recipes.js', './src/catalogue/additional-recipes.js', './src/catalogue/street-food-recipes.js', './src/catalogue/north-chaat-recipes.js', './src/i18n/north-chaat-hindi.js', './src/catalogue/no-cook-recipes.js', './src/i18n/no-cook-hindi.js', './src/catalogue/indian-flatbreads.js', './src/i18n/indian-flatbreads-hindi.js', './src/catalogue/cafe-recipes.js', './src/catalogue/eggless-european-recipes.js', './src/catalogue/regional-vegetarian-recipes.js', './src/i18n/cafe-recipes-hindi.js', './src/i18n/eggless-european-hindi.js', './src/i18n/regional-vegetarian-hindi.js', './src/catalogue/north-india-recipes.js', './src/i18n/north-india-hindi.js', './src/catalogue/rajasthani-recipes.js', './src/catalogue/seasonal-recipes.js', './src/catalogue/winter-recipes.js', './src/account/activity.js', './src/catalogue/international-recipes.js', './src/ui/hero-carousel.js', './src/ui/analytics.js', './src/ui/discovery.js', './src/ui/ingredient-images.js', './src/catalogue/recipe-details.js', './src/catalogue/recipe-method-reviews.js', './manifest.webmanifest',
  './src/i18n/hindi-catalog.js', './src/i18n/recipe-pantry-hindi.js', './src/i18n/translation.js', './src/ui/catalogue-preview.js', './icons/icon-192x192.png', './icons/icon-512x512.png',
  './icons/apple-touch-icon.png', './icons/favicon.png', './icons/hatri-wordmark.png', './icons/sign-in-google.png', './icons/sign-in-apple-white.png', './icons/sign-in-apple-black.png', './icons/hatri-welcome-sage.webp', './images/hatri-pantry-header.webp', './images/hatri-dinner-header.webp', './images/hatri-christmas-header.webp', './images/mushroom-barley-soup.webp', MEAL_PREVIEW, NORTH_INDIA_MEAL_PREVIEW];
// Keep one coherent, versioned app shell. These core assets are served from the
// installed cache even when the network is unstable (notably on iOS/WebKit).
// New versions arrive through an atomic service-worker installation.
const SHELL_ASSETS = new Set(SHELL.filter(path => /\.(?:js|webmanifest)$/.test(path) || path.startsWith("./icons/"))
  .map(path => new URL(path,scope).href));
// Match the installed release by canonical URL, not a browser's reload or
// module request metadata. Rebuild textual responses from cached bytes so
// WebKit never has to stream an old network-backed response while disconnected.
async function navigationShellResponse(saved) {
  if (!saved?.ok) return undefined;
  // Cloudflare static hosting canonicalizes /index.html to /. A cached
  // followed redirect is a valid 200 but cannot be used to satisfy Safari's
  // navigation request (redirect mode manual). Only normalize our own shell.
  if (!saved.redirected) return saved;
  const finalURL=new URL(saved.url);
  if(finalURL.origin!==scope.origin||!isShellNavigation(finalURL))return undefined;
  const headers=new Headers(saved.headers);
  for(const name of ['content-encoding','content-length','transfer-encoding'])headers.delete(name);
  // Keep the decoded stream and all security headers; remove redirect metadata.
  return new Response(saved.body,{status:saved.status,statusText:saved.statusText,headers});
}
async function cachedShellResponse(url) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(url, {ignoreVary:true});
  if (!saved || !saved.ok) return undefined;
  const bytes = await saved.arrayBuffer();
  if (!bytes.byteLength) return undefined;
  const headers = new Headers(saved.headers);
  // CacheStorage exposes decoded body bytes; old transfer headers no longer apply.
  for (const name of ['content-encoding','content-length','transfer-encoding']) headers.delete(name);
  return new Response(bytes, {status:saved.status,statusText:saved.statusText,headers});
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Bypass the browser HTTP cache when installing a new version so one shell
    // never combines newly deployed HTML with stale local scripts.
    if (!CATALOGUE_IMAGE_ORIGIN) {
      await cache.addAll(SHELL.map(path => new Request(new URL(path,scope), {cache:'reload'})));
    } else {
      const photos = SHELL.filter(path => isBundledPhoto(new URL(path,scope)));
      await cache.addAll(SHELL.filter(path => !photos.includes(path)).map(path => new Request(new URL(path,scope), {cache:'reload'})));
      for (const path of photos) {
        // Browse thumbnails are fetched on demand; the large legacy atlases are unused in R2-only mode.
        if (R2_ONLY && (path === MEAL_PREVIEW || path === NORTH_INDIA_MEAL_PREVIEW)) continue;
        const url = new URL(path,scope);
        // Remote decorative photos must not prevent an otherwise complete app update.
        if (R2_ONLY) continue;
        const response = await fetchCataloguePhoto(new Request(url,{cache:'reload'}),{cache:'reload'});
        if (!response.ok || !/^image\//i.test(response.headers.get('Content-Type') || '')) throw Error('Invalid shell photo: '+path);
        await cache.put(url.href,response);
      }
    }
    for (const path of SHELL) {
      if (R2_ONLY && isBundledPhoto(new URL(path,scope))) continue;
      const url = new URL(path,scope).href;
      const saved = await cache.match(url, {ignoreVary:true});
      if (!saved || !saved.ok) throw Error('Incomplete Hatri offline shell: ' + path);
      if ((path === './' || path === './index.html' || SHELL_ASSETS.has(url)) &&
          !(await saved.arrayBuffer()).byteLength) throw Error('Empty Hatri offline shell: ' + path);
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const photos = await caches.open(PHOTO_CACHE);
    for (const name of await caches.keys()) {
      if (!name.startsWith('hatri-v') || name === CACHE) continue;
      const old = await caches.open(name);
      for (const request of await old.keys()) {
        if (!isBundledPhoto(new URL(request.url)) || await photos.match(request)) continue;
        const response = await old.match(request);
        if (response && response.ok && /^image\//i.test(response.headers.get('content-type') || '')) await storePhoto(photos, request, response, PHOTO_LIMIT, isBundledPhoto);
      }
      await caches.delete(name);
    }
    await trimPhotos(photos,PHOTO_LIMIT,isBundledPhoto);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req=event.request;
  if(req.method!=='GET') return;
  const url=new URL(req.url);
  // Keep already-viewed ingredient photos available when the device is offline.
  if(isRemoteIngredient(url)) {
    event.respondWith((async () => {
      // Independent persistent cache survives app-shell upgrades. Use the
      // exact source URL so multiple ingredient aliases share one download.
      let cache;
      try {
        cache=await caches.open(INGREDIENT_CACHE);
        const saved=await cache.match(req);
        if(saved && (saved.ok || saved.type==='opaque'))return saved;
      } catch { /* Storage denial must not prevent online image delivery. */ }
      try {
        const res=await fetch(req);
        if(cache && (res.ok || res.type==='opaque')){
          event.waitUntil(storePhoto(cache,req,res.clone(),REMOTE_PHOTO_LIMIT,isRemoteIngredient).catch(() => {}));
        }
        return res;
      }catch{return Response.error();}
    })());
    return;
  }
  if(DIRECT_CDN_ORIGIN&&url.origin===DIRECT_CDN_ORIGIN&&/^\/catalogue\/(?:sha256|thumb-v1)\/[a-f0-9]{64}\.(?:webp|png|jpe?g|avif|ico)$/.test(url.pathname)){
    event.respondWith((async()=>{
      const key=new URL(url.pathname,DIRECT_CDN_ORIGIN).href;
      const retry=url.searchParams.get('photo-retry')==='1';
      const include=u=>u.origin===DIRECT_CDN_ORIGIN&&u.pathname.startsWith('/catalogue/');
      let cache;
      try{
        cache=await caches.open(PHOTO_CACHE);
        const saved=retry?null:await cache.match(key);
        if(saved?.ok)return new Response(saved.body,{status:saved.status,headers:saved.headers});
      }catch{}
      try{
        const res=await fetch(key,{mode:'cors',credentials:'omit',redirect:'error',cache:retry?'reload':'default',signal:AbortSignal.timeout(45000)});
        if(!res.ok||!/^image\//i.test(res.headers.get('Content-Type')||''))return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
        if(cache)event.waitUntil(storePhoto(cache,key,res.clone(),DIRECT_PHOTO_LIMIT,include).catch(()=>{}));
        return new Response(res.body,{status:res.status,headers:res.headers});
      }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});}
    })());
    return;
  }
  if(R2_ONLY&&url.origin===CATALOGUE_IMAGE_ORIGIN&&url.pathname.startsWith('/images/')){
    event.respondWith((async()=>{
      const canonical=new URL(url.pathname.slice(1),scope);
      canonical.search=url.search;
      const retry=canonical.searchParams.get('photo-retry')==='1';
      canonical.searchParams.delete('photo-retry');
      let cache,saved;
      try{
        cache=await caches.open(PHOTO_CACHE);
        if(!retry)saved=await cache.match(canonical.href)||await caches.match(canonical.href,{cacheName:CACHE});
      }catch{}
      const imageResponse=async response=>{
        // Fetch exposes decoded bytes; transfer encodings from the upstream
        // response must not be applied to the synthetic image a second time.
        const headers=new Headers(response.headers);
        for(const name of ['content-encoding','content-length','transfer-encoding'])headers.delete(name);
        return new Response(response.body,{status:response.status,headers});
      };
      if(saved?.ok&&/^image\//i.test(saved.headers.get('Content-Type')||''))return imageResponse(saved);
      try{
        const res=await fetchSharedCataloguePhoto(new Request(canonical.href),retry?{cache:'reload'}:undefined);
        if(res.ok&&cache){
          const write=storePhoto(cache,canonical.href,res.clone(),PHOTO_LIMIT,isBundledPhoto).catch(()=>{});
          // Do not make visible photos wait behind serial disk-cache writes.
          event.waitUntil(write);
        }
        return imageResponse(res);
      }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});}
    })());
    return;
  }
  if(url.origin !== self.location.origin) return;
  if (isBundledPhoto(url)) {
    event.respondWith((async () => {
      const retry = url.searchParams.get('photo-retry') === '1';
      url.searchParams.delete('photo-retry');
      const cacheKey = url.href;
      let cache, saved;
      try {
        cache = await caches.open(PHOTO_CACHE);
        if (!retry) saved = await cache.match(cacheKey) || await caches.match(cacheKey, {cacheName: CACHE});
      } catch { /* Photos can still load when device storage is unavailable. */ }
      if (saved && url.searchParams.has('v')) return saved;
      try {
        const response = await fetchCataloguePhoto(req, retry ? {cache: 'reload'} : undefined);
        if (!response.ok || !/^image\//i.test(response.headers.get('content-type') || '')) {
          return saved || response;
        }
        if (cache) {
          try { await storePhoto(cache, cacheKey, response.clone(), PHOTO_LIMIT, isBundledPhoto); } catch { /* Storage may be full. */ }
        }
        return response;
      } catch {
        if (saved) return saved;
        // An unavailable optional photo is not a rejected service-worker
        // fetch promise. WebKit can surface rejected respondWith promises
        // as uncaught page errors. An explicit empty HTTP response triggers
        // the existing image fallback without caching a failed image.
        return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
      }
    })());
    return;
  }
  // Keep HTML and scripts on the same installed release, online or offline.
  if(req.mode==='navigate') {
    if(!isShellNavigation(url)) return;
    event.respondWith((async () => {
      // Use the HTML installed alongside the scripts. A network-first HTML
      // update could otherwise mix two app versions inside one offline cache.
      // Prefer the canonical root; index.html may be an HTTP redirect on
      // Cloudflare. Preserve ordinary cached responses without copying.
      const cache = await caches.open(CACHE).catch(() => undefined);
      const entries=url.pathname===scope.pathname?[scope.href,shellURL.href]:[shellURL.href,scope.href];
      for (const entry of entries) {
        try{
          const saved = await navigationShellResponse(await cache?.match(entry,{ignoreVary:true}));
          if(saved)return saved;
        }catch{}
      }
      try {
        const response=await fetch(req);
        // A live manual redirect must be handled by the browser itself.
        if(response.type==='opaqueredirect')return response;
        const safe=await navigationShellResponse(response);
        if(safe)return safe;
      }catch{}
      return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hatri offline</title><h1>Hatri is temporarily unavailable</h1><p>Reconnect to the internet and reload this page. Your saved kitchen has not been cleared.</p><p><a href="./">Try again</a></p></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});

    })());
    return;
  }
  if(SHELL_ASSETS.has(url.href)) {
    event.respondWith((async () => {
      try {
        const saved = await cachedShellResponse(url.href);
        if(saved) return saved;
      } catch { /* Continue online when cache storage is unavailable. */ }
      const response = await fetch(req).catch(()=>Response.error());
      // Do not populate a partially missing versioned shell from a later
      // deployment; the next service-worker installation owns upgrades.
      return response;
    })());
    return;
  }
  // Never resolve respondWith to undefined on an offline cache miss.
  // Only media is written to the shell cache.
  event.respondWith((async () => {
    try {
      const res=await fetch(req);
      if(res.ok && (url.pathname.startsWith(new URL('icons/',scope).pathname) || url.pathname.startsWith(new URL('images/',scope).pathname))) {
        try {const cache=await caches.open(CACHE);await cache.put(req,res.clone());}
        catch { /* A storage failure must not discard a network response. */ }
      }
      return res;
    } catch {
      try {const saved=await caches.match(req);if(saved)return saved;}catch {}
      return Response.error();
    }
  })());
});


