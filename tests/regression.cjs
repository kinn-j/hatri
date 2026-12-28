/* Browser regression checks for the Hatri PWA, desktop and mobile viewports.
 * Run: node --test tests/regression.cjs
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {build} = require('esbuild');
const { chromium, webkit, devices } = require('playwright');
const {execFile, spawnSync} = require('node:child_process');
const git = require('node:util').promisify(execFile);
const previousRelease = 'fde94edb12e763c367ea64e937eb7e77f496de21';
// Product contract, not inferred from the CSS under test.
const MOBILE_RECIPE_COLUMNS = 3;
let servePreviousRelease = false;
let disconnectOrigin = false;

const root = path.resolve(__dirname, '..');
let stagedSite = process.env.HATRI_STAGED_SITE && path.resolve(root, process.env.HATRI_STAGED_SITE);
const releasePrefix = '/published/';
let server, browser, url;
let reelDurationModule;
const previousReleaseFiles = new Map();
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

test.before(async () => {
  server = http.createServer(async (req, res) => {
    if (disconnectOrigin) { req.socket.destroy(); return; }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const staged = stagedSite && pathname.startsWith(releasePrefix);
    const base = staged ? stagedSite : root;
    const asset = staged ? '/' + pathname.slice(releasePrefix.length) : pathname;
    const filename = path.resolve(base, '.' + (asset === '/' ? '/index.html' : asset));
    if (!filename.startsWith(base + path.sep)) { res.writeHead(403).end(); return; }
    try {
      let data;
      if (servePreviousRelease && !staged) {
        const relative = path.relative(root, filename).split(path.sep).join('/');
        if (!previousReleaseFiles.has(relative)) {
          previousReleaseFiles.set(relative, git('git', ['show', previousRelease + ':' + relative], {
            cwd: root, encoding: 'buffer', maxBuffer: 8 * 1024 * 1024
          }).then(result => result.stdout));
        }
        data = await previousReleaseFiles.get(relative);
      } else if (!staged && (asset === '/src/account/reel-duration.js' || asset === '/reel-duration.js')) {
        reelDurationModule ??= build({entryPoints:[path.join(root,'functions','reel-duration.mjs')],
          platform:'browser',format:'esm',bundle:true,write:false});
        data = (await reelDurationModule).outputFiles[0].contents;
      } else data = await fs.readFile(filename);
      // The staged smoke must get offline assets from the worker's cache.
      res.writeHead(200, {
        'Content-Type': mime[path.extname(filename)] || 'application/octet-stream',
        ...(staged && {'Cache-Control':'no-store'}),
      }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}/`;
  const engine = process.env.HATRI_BROWSER === 'webkit' ? webkit : chromium;
  browser = await engine.launch({headless: true, executablePath: process.env.HATRI_BROWSER_PATH || undefined});
});
test.after(async () => { await browser?.close(); await new Promise(resolve => server?.close(resolve)); });
test.afterEach(() => { disconnectOrigin = false; });

async function open(viewport = { width: 390, height: 844 }, device = {}, translationRequests) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block', ...device });
  await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
  // Deterministic offline-image fallback; external auth/provider connectivity is not under test.
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
  await mockGoogleTranslate(context, translationRequests);
  const page = await context.newPage();
  // A stalled WebKit tap must fail with a useful locator error, not consume
  // the entire 20-minute CI job without producing another test result.
  page.setDefaultTimeout(15_000);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  // The pinned v28 fixture predates the photographic pantry grid.
  await page.waitForFunction(previous => window.MFREADY === true &&
    (previous ? document.querySelector('#pantrySlides .sl') : document.querySelector('#pantrySlides .pantry-grid')),
    servePreviousRelease);
  return { page, context };
}

const translationPattern = 'https://translate.googleapis.com/translate_a/single?**';
async function mockGoogleTranslate(context, requests = []) {
  await context.route(translationPattern, async route => {
    const params = new URL(route.request().url()).searchParams;
    assert.equal(params.get('sl'), 'en');
    assert.equal(params.get('tl'), 'hi');
    const query = params.get('q');
    requests.push(query);
    const parts = query.split(/\s*(\[\d{4}\])\s*/).map((source, i) => {
      if (i % 2) return source;
      if (/Pahadi/i.test(source)) return 'पहाड़ी';
      if (source === 'Gajar Halwa') return 'गाजर और दूध से बना पारंपरिक भारतीय हलवा';
      if (/cauliflower|blanch the florets/i.test(source)) return 'फूलगोभी';
      if (/500 g carrots/i.test(source)) return '500 ग्राम गाजर';
      return 'अनुवादित पाठ';
    });
    await route.fulfill({ json: [[[parts.join('\n'), query]]], headers: {'Access-Control-Allow-Origin': '*'} });
  });
}

test('shuffle draws from the entire eligible catalog, not only the top ranked dishes', async () => {
  const {page, context} = await open();
  try {
    const result = await page.evaluate(() => {
      const ordered = score(true);
      let remaining = ordered.length - 1;
      // Select the preceding slot at every Fisher-Yates step, rotating the
      // original last recipe to the very first position deterministically.
      const assertShuffle = shuffleDishes(ordered, () => {
        const i = remaining--;
        return (i - 0.5) / (i + 1);
      });
      const includesLastAtTop = assertShuffle[0]?.n === ordered[ordered.length - 1]?.n;
      const original = new Set(ordered.map(item => item.n));
      const unchanged = ordered.every(item => original.has(item.n));
      return {count:ordered.length,includesLastAtTop,unchanged,shuffledCount:assertShuffle.length};
    });
    assert.ok(result.count > 100);
    assert.equal(result.includesLastAtTop, true);
    assert.equal(result.unchanged, true);
    assert.equal(result.shuffledCount, result.count);

    await page.locator('[data-shuffle]').click();
    assert.equal(await page.locator('.shuffled-dishes .tile').count() > 0, true);
    const before = await page.locator('.shuffled-dishes [data-recipe]').first().getAttribute('data-recipe');
    await page.evaluate(() => renderResults());
    assert.equal(await page.locator('.shuffled-dishes [data-recipe]').first().getAttribute('data-recipe'), before);
  } finally { await context.close(); }
});

test('floating dice shuffles entire meal cards and preserves their contents', async () => {
  const {page,context}=await open();
  try {
    const dice=page.locator('.shuffle-fab[data-shuffle]');
    assert.equal(await dice.count(),1);
    assert.equal(await dice.evaluate(el=>getComputedStyle(el).position),'fixed');
    await page.evaluate(()=>{if(!sel.meal)pickCrs('meal');renderResults()});
    const cards=page.locator('.meal-sets [data-mk]');
    const before=await cards.evaluateAll(els=>els.map(el=>el.dataset.mk));
    assert.ok(before.length>1);
    await dice.click();
    const shuffled=page.locator('.shuffled-meals [data-mk]');
    assert.equal(await page.locator('.meal-sets > h2, .meal-summary, .meal-sizes, .shuffled-meals > .sec').count(),0);
    const first=await shuffled.evaluateAll(els=>els.map(el=>el.dataset.mk));
    assert.deepEqual(first.slice().sort(),before.slice().sort());
    await page.evaluate(()=>renderResults());
    assert.deepEqual(await shuffled.evaluateAll(els=>els.map(el=>el.dataset.mk)),first);
    await dice.click();
    const second=await shuffled.evaluateAll(els=>els.map(el=>el.dataset.mk));
    assert.deepEqual(second.slice().sort(),before.slice().sort());
    assert.notEqual(second[0],first[0]);
  } finally {await context.close()}
});

test('slow startup displays the centered message and moving spinner until app becomes interactive', async () => {
  const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'no-preference',serviceWorkers:'block'});
  let releaseScript;
  const holdScript = new Promise(resolve => { releaseScript = resolve; });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
  await context.route('**/vrat-recipes.js', async route => {
    await holdScript;
    await route.continue();
  });
  const page = await context.newPage();
  try {
    const navigation = page.goto(url,{waitUntil:'domcontentloaded'});
    const loader = page.locator('#startupLoader');
    await loader.waitFor({state:'visible'});
    // The tab bar is already parsed before the held recipe script. Test paint
    // suppression during this exact window, including the iOS safe-area gap.
    const tabs=page.locator('.tabbar');
    await tabs.waitFor({state:'attached'});
    assert.equal(await tabs.isVisible(),false,'navigation must not paint during startup');
    assert.deepEqual(await tabs.evaluate(el=>({
      visibility:getComputedStyle(el).visibility,
      opacity:getComputedStyle(el).opacity,
      pointerEvents:getComputedStyle(el).pointerEvents,
      background:getComputedStyle(document.documentElement).backgroundColor,
      starting:document.documentElement.hasAttribute('data-hatri-starting')
    })),{visibility:'hidden',opacity:'0',pointerEvents:'none',background:'rgb(23, 23, 25)',starting:true});
    assert.equal(await loader.locator('.startup-quote').innerText(), 'the hardest part of cooking is deciding what to cook!!');
    assert.equal(await loader.locator('.startup-subtitle').innerText(), 'Let us handle that');
    await page.waitForFunction(()=>document.querySelector('.startup-brand')?.naturalWidth===400);
    assert.equal(await loader.locator('.startup-spinner').evaluate(el => getComputedStyle(el).animationName),'startup-spin');
    const position = await loader.locator('.startup-content').boundingBox();
    assert.ok(Math.abs(position.y+position.height/2-422)<30,'message and spinner are vertically centered');
    releaseScript();
    await navigation;
    await page.waitForFunction(() => window.MFREADY === true);
    await loader.waitFor({state:'hidden'});
    assert.equal(await page.locator('html').getAttribute('data-hatri-starting'),null);
    const welcome=page.locator('#hatriWelcome');
    await welcome.waitFor({state:'visible'});
    assert.equal(await welcome.locator('.welcome-logo').getAttribute('src'),'./icons/icon-512x512.png');
    await page.waitForFunction(()=>document.querySelector('.welcome-logo')?.naturalWidth===512);
    assert.equal(await welcome.locator('#hatriWelcomeGuest').isEnabled(),true);
    // Model a supported provider pair without making any OAuth calls.
    const providerStyle=await page.evaluate(()=>{
      window.HatriWelcome.authReady(false,true);
      const google=document.getElementById('hatriWelcomeGoogle');
      const apple=document.getElementById('hatriWelcomeApple');
      const measure=el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,radius:getComputedStyle(el).borderRadius,background:getComputedStyle(el).backgroundColor,logo:getComputedStyle(el,'::before').backgroundImage});
      const light={google:measure(google),apple:measure(apple)};
      const prior=document.documentElement.getAttribute('data-theme');
      document.documentElement.dataset.theme='dark';
      const dark={google:measure(google),apple:measure(apple)};
      if(prior===null)document.documentElement.removeAttribute('data-theme');else document.documentElement.dataset.theme=prior;
      return {light,dark};
    });
    for(const mode of ['light','dark']){
      assert.equal(providerStyle[mode].google.width,providerStyle[mode].apple.width);
      assert.equal(providerStyle[mode].google.height,providerStyle[mode].apple.height);
      assert.equal(providerStyle[mode].google.radius,providerStyle[mode].apple.radius);
      assert.match(providerStyle[mode].google.logo,/sign-in-google\.png/);
      assert.match(providerStyle[mode].apple.logo,/sign-in-apple-black\.png/);
      assert.equal(providerStyle[mode].google.background,'rgb(255, 255, 255)');
      assert.equal(providerStyle[mode].apple.background,'rgb(255, 255, 255)');
    }
    assert.equal(await welcome.locator('.welcome-photo').count(),0);
    assert.match(await welcome.evaluate(el=>getComputedStyle(el).backgroundImage),/hatri-welcome-sage\.webp/);
    assert.equal(await welcome.locator('#hatriWelcomeGuest').evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
    assert.equal(await page.evaluate(async()=>{
      const image=new Image();image.src='./icons/hatri-welcome-sage.webp';
      try{await image.decode();return image.naturalWidth>0}catch{return false}
    }),true);
    await welcome.locator('#hatriWelcomeGuest').click();
    await welcome.waitFor({state:'hidden'});
    await tabs.waitFor({state:'visible'});
    assert.equal(await tabs.evaluate(el=>getComputedStyle(el).opacity),'1');
    const iconWidth=await tabs.locator('button svg').first().evaluate(el=>el.getBoundingClientRect().width);
    assert.ok(iconWidth>=20&&iconWidth<=22,'navigation icon is compact after startup');
    assert.equal(await page.evaluate(()=>localStorage.getItem('hatri-welcome-v1')),'guest');
    assert.ok(await page.locator('#pantrySlides .pantry-grid').count(), 'app is interactive after guest choice');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.MFREADY===true);
    assert.equal(await welcome.isVisible(),false,'guest choice survives reload');
    await page.waitForFunction(()=>document.querySelector('.nav .brand-wordmark')?.naturalWidth===400);
    assert.equal(await page.locator('.nav .brand-wordmark').getAttribute('alt'),'Hatri');
    assert.equal(await page.locator('.nav .logo').textContent(),'');
  } finally {
    releaseScript();
    await context.close();
  }
});

test('four-tab pill navigation excludes Kitchen and keeps it available through Profile', async () => {
  for (const width of [320,390,768]) {
    const {page,context}=await open({width,height:844});
    try {
      const nav=await page.locator('.tabbar').evaluate(el => {
        const rect=el.getBoundingClientRect();
        return {
          views:Array.from(el.querySelectorAll('button'),b=>b.dataset.view),
          labels:Array.from(el.querySelectorAll('button'),b=>b.getAttribute('aria-label')),
          radius:parseFloat(getComputedStyle(el).borderTopLeftRadius),
          surface:getComputedStyle(el).backgroundColor,
          iconDirections:Array.from(el.querySelectorAll('button'),b=>getComputedStyle(b).flexDirection),
          left:rect.left,right:rect.right,viewport:document.documentElement.clientWidth,
        };
      });
      assert.deepEqual(nav.views,['recipes','reels','order','table']);
      assert.deepEqual(nav.labels,['Cook','Reels','Shopping list','Table']);
      assert.ok(nav.radius>=30,`${width}: floating pill corners`);
      assert.equal(nav.surface,'rgb(255, 254, 250)',`${width}: floating navigator has an ivory surface`);
      assert.equal(await page.locator('.tabbar button.on').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(146, 86, 156)');
      assert.ok(nav.iconDirections.every(direction=>direction==='row'),`${width}: horizontal icon and label`);
      assert.ok(nav.left>=0&&nav.right<=nav.viewport+1,`${width}: navigator fits the viewport`);
      assert.equal(await page.locator('.tabbar [aria-current="page"]').getAttribute('data-view'),'recipes');
      await page.locator('.tabbar [data-view="table"]').click();
      assert.equal(await page.locator('body').getAttribute('data-v'),'table');
      assert.equal(await page.locator('.tabbar [aria-current="page"]').getAttribute('data-view'),'table');
      await page.locator('[data-rr-profile-open]').click();
      await page.locator('#rr-profile-drawer [data-view="kitchen"]').click();
      assert.equal(await page.locator('body').getAttribute('data-v'),'kitchen','Kitchen remains reachable from Profile');
      await page.locator('.tabbar [data-view="recipes"]').click();
      await page.locator('.tabbar [data-view="order"]').click();
      assert.match(await page.locator('body').getAttribute('class'),/sh-order/);
      assert.equal(await page.locator('.tabbar [aria-current="page"]').getAttribute('data-view'),'order');
      const bar=page.locator('.tabbar'), sheet=page.locator('body.sh-order [data-vs="order"]');
      assert.equal(await bar.isVisible(),true,`${width}: Shopping keeps the navigator visible`);
      assert.equal(await sheet.getAttribute('aria-modal'),null,'navigation stays outside a non-modal shopping dialog');
      await sheet.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
      const geometry=await page.evaluate(()=>{
        const bar=document.querySelector('.tabbar'), sheet=document.querySelector('[data-vs="order"]');
        const bounds=bar.getBoundingClientRect(), panel=sheet.getBoundingClientRect();
        sheet.scrollTop=sheet.scrollHeight;
        return {height:bounds.height,top:bounds.top,bottom:panel.bottom,viewport:innerHeight,
          last:sheet.querySelector('#cartCard').getBoundingClientRect().bottom,
          taps:[...bar.querySelectorAll('button')].map(b=>b.getBoundingClientRect().height),
          canScroll:sheet.scrollHeight<=sheet.clientHeight||sheet.scrollTop>0,
          bodyFont:getComputedStyle(document.body).fontSize,
          fieldFont:getComputedStyle(document.querySelector('#rq')).fontSize,
          titleFont:getComputedStyle(sheet.querySelector('h2')).fontSize};
      });
      assert.ok(geometry.height<=56&&geometry.taps.every(h=>h>=44),JSON.stringify(geometry));
      assert.ok(Math.abs(geometry.bottom-geometry.viewport)<=1&&geometry.last<=geometry.top&&geometry.canScroll,JSON.stringify(geometry));
      assert.equal(geometry.bodyFont,'14px');
      assert.equal(geometry.fieldFont,'16px');
      assert.equal(geometry.titleFont,'15px');
      await bar.locator('[data-view="recipes"]').focus();
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.view),'reels','keyboard can traverse navigation while Shopping is open');
      await bar.locator('[data-view="table"]').click();
      assert.equal(await sheet.isVisible(),false);
      assert.equal(await bar.locator('[aria-current="page"]').getAttribute('data-view'),'table');
      await bar.locator('[data-view="order"]').click();
      await page.keyboard.press('Escape');
      assert.equal(await bar.locator('[aria-current="page"]').getAttribute('data-view'),'recipes');
    } finally {await context.close()}
  }
});

test('approved sage and orchid colours apply without replacing the logo or dark mode', async () => {
  const {page,context}=await open();
  try {
    const color=(selector,property='backgroundColor')=>page.locator(selector).first().evaluate((el,prop)=>getComputedStyle(el)[prop],property);
    assert.equal(await color('body'),'rgb(250, 248, 244)');
    assert.equal(await color('.home-pantry-card'),'rgb(229, 236, 223)');
    assert.equal(await color('.home-pantry-add'),'rgb(146, 86, 156)');
    assert.equal(await color('.header-search .voice-btn'),'rgb(240, 229, 243)');
    assert.equal(await color('.shuffle-fab'),'rgb(229, 236, 223)');
    assert.equal(await page.locator('.nav .brand-wordmark').getAttribute('alt'),'Hatri');
    await page.evaluate(()=>document.documentElement.dataset.theme='dark');
    assert.equal(await color('.tabbar'),'rgb(32, 39, 36)');
    assert.equal(await color('.tabbar button.on'),'rgb(52, 60, 54)');
    assert.equal(await color('body'),'rgb(20, 33, 27)');
  } finally {await context.close()}
});

test('app boots with bounded results and usable mobile layouts', async () => {
  for (const width of [320, 375, 390, 768, 1366]) {
    const {page, context} = await open({width, height: 844});
    assert.equal(await page.locator('#homePantryExplorer').getAttribute('open'), null, `${width}: pantry details start collapsed`);
    assert.equal(await page.locator('.home-pantry-card').isVisible(), true, `${width}: pantry summary remains visible`);
    await page.locator('#homePantryExplorer > summary').click();
    const state = await page.evaluate(() => ({
      recipes: MEALS.length,
      cards: document.querySelectorAll('#results details.tile,#results details.mtile').length,
      allImages: document.querySelectorAll('img').length,
      dom: document.querySelectorAll('*').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      tray: document.querySelector('#pantrySlides .pantry-tray').getBoundingClientRect().toJSON(),
      failedImageFallback: !!document.querySelector('.pantry-photo .pantry-fallback'),
    }));
    assert.ok(state.recipes > 700, `${width}: recipes loaded`);
    assert.ok(state.cards > 0 && state.cards <= 200, `${width}: bounded cards ${state.cards}`);
    assert.ok(state.dom < 10000, `${width}: DOM nodes ${state.dom}`);
    assert.ok(state.overflow <= 2, `${width}: horizontal overflow ${state.overflow}`);
    assert.ok(state.tray.left >= 0 && state.tray.right <= width, `${width}: pantry tray stays inside the viewport`);
    assert.ok(state.failedImageFallback, `${width}: ingredient fallback`);
    const hero = page.locator('.hero');
    assert.equal(await hero.isVisible(), true);
    assert.match(await hero.locator('.hero-slide').first().evaluate(el => getComputedStyle(el).backgroundImage), /hatri-pantry-header[.]webp/);
    await context.close();
  }
});

test('compact mobile recipe browsing uses three columns and smaller category cards', async () => {
  const {page,context}=await open({width:390,height:844},{isMobile:true,hasTouch:true});
  try {
    await page.evaluate(()=>{sel={all:1};crs='all';renderResults()});
    const grid=page.locator('#results .tgrid:not(.mealgrid)').first();
    assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),MOBILE_RECIPE_COLUMNS);
    const positions=await grid.locator(':scope > .tile').evaluateAll(cards=>cards.slice(0,3).map(el=>{
      const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,right:r.right};
    }));
    assert.equal(positions.length,3);
    assert.equal(positions[0].y,positions[2].y);
    assert.ok(positions[2].x>positions[1].x&&positions[1].x>positions[0].x);
    assert.ok(positions.every(r=>r.width<130&&r.right<=390));
    const category=page.locator('#slides .slr.cr .sl').first();
    assert.ok(await category.evaluate(el=>el.getBoundingClientRect().width<=100));
    assert.ok(await grid.locator('.tx b').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)<=13));
    assert.ok(await grid.locator('.recipe-save').first().evaluate(el=>{
      const r=el.getBoundingClientRect(),p=el.parentElement.querySelector('.ti').getBoundingClientRect();
      return r.left>=p.left&&r.top>=p.top&&r.right<=p.right&&r.bottom<=p.bottom;
    }));
  } finally {await context.close()}
});


test('mobile keyboard does not carry the bottom navigator above the keypad', async () => {
  const {page,context}=await open({width:390,height:844},{isMobile:true,hasTouch:true});
  try {
    const nav=page.locator('.tabbar'), search=page.locator('#rq');
    assert.equal(await nav.isVisible(),true);
    await search.focus();
    // Emulate a keyboard-resized viewport; native keyboard is not available in headless browsers.
    await page.setViewportSize({width:390,height:490});
    await page.waitForFunction(()=>document.body.classList.contains('keyboard-open'));
    assert.equal(await nav.isVisible(),false);
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>!document.body.classList.contains('keyboard-open'));
    assert.equal(await nav.isVisible(),true);
    assert.equal(await nav.locator('[aria-current="page"]').getAttribute('data-view'),'recipes');
  } finally {await context.close()}
});

test('individual dish cards reserve two title lines and align Table actions', async () => {
  const {page,context}=await open({width:390,height:844},{isMobile:true,hasTouch:true});
  try {
    await page.evaluate(()=>{sel={all:1};crs='all';renderResults()});
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:844});
      // Use actual rendered widths and loaded fonts. A fixed dish name can fit
      // on two lines at one width and need shrinking at another.
      const expected=await page.evaluate(async()=>{
        if(document.fonts)await document.fonts.ready;
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const grid=Array.from(document.querySelectorAll('#results .tgrid:not(.mealgrid)')).find(g=>g.children.length>=3);
        grid.id='alignment-test-grid';
        const names=grid.querySelectorAll('.dish-title-text');
        const candidates=['Dry Fruit Ladoo','Fruit Ladoo','Ladoo'];
        function measureAtBase(el,text){
          const slot=el.parentElement,probe=el.cloneNode(false);
          probe.textContent=text;
          probe.classList.remove('title-overflow');
          Object.assign(probe.style,{position:'absolute',visibility:'hidden',pointerEvents:'none',width:el.clientWidth+'px',fontSize:getComputedStyle(slot).fontSize,height:'auto',maxHeight:'none',overflow:'visible',display:'block'});
          slot.appendChild(probe);
          const lines=probe.getBoundingClientRect().height/parseFloat(getComputedStyle(probe).lineHeight);
          probe.remove();
          return lines;
        }
        const short='Kheer';
        const medium=candidates.find(name=>measureAtBase(names[1],name)<=2.01);
        const long=['Pistachio Coconut Kalakand','Pistachio Coconut Kalakand with Roasted Almonds','Pistachio Coconut Kalakand with Roasted Almonds and Saffron'].find(name=>measureAtBase(names[2],name)>2.01);
        if(!medium||!long)throw new Error('Could not construct measured title fixtures at '+innerWidth+'px');
        const texts=[short,medium,long];
        const baseline=texts.map((text,i)=>measureAtBase(names[i],text));
        texts.forEach((text,i)=>{names[i].textContent=text});
        return {texts,baseline};
      });
      // Let the production mutation/resize/font observers finish, rather than
      // waiting for a guessed specific name to shrink.
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const values=await page.locator('#alignment-test-grid > .tile').evaluateAll(cards=>cards.slice(0,3).map(card=>{
        const name=card.querySelector('.dish-title-text'),slot=name.parentElement,button=card.querySelector('.table-add');
        return {text:name.textContent,nameSize:parseFloat(getComputedStyle(name).fontSize),slotSize:parseFloat(getComputedStyle(slot).fontSize),
          slotHeight:slot.getBoundingClientRect().height,buttonBottom:button.getBoundingClientRect().bottom,
          nameHeight:name.getBoundingClientRect().height,lineHeight:parseFloat(getComputedStyle(name).lineHeight),
          scrollHeight:name.scrollHeight,clientHeight:name.clientHeight,clipped:name.classList.contains('title-overflow'),
          metaSize:getComputedStyle(card.querySelector('.dish-card-meta')).fontSize};
      }));
      const details=JSON.stringify({width,expected,values});
      assert.deepEqual(values.map(v=>v.text),expected.texts,details);
      assert.ok(expected.baseline[0]<=2.01&&expected.baseline[1]<=2.01&&expected.baseline[2]>2.01,details);
      assert.equal(values[0].nameSize,values[0].slotSize,details);
      assert.equal(values[1].nameSize,values[1].slotSize,details);
      assert.ok(values[2].nameSize<values[2].slotSize,details);
      assert.ok(values.every(v=>v.nameHeight<=2*v.lineHeight+1),details);
      assert.ok(values[2].scrollHeight<=values[2].clientHeight+1||(values[2].clipped&&values[2].nameSize===9),details);
      assert.ok(values.every(v=>Math.abs(v.slotHeight-values[0].slotHeight)<1&&Math.abs(v.buttonBottom-values[0].buttonBottom)<1&&v.metaSize===values[0].metaSize),details);
    }
  } finally {await context.close()}
});

test('expanded recipe bookmark scrolls with photo under the sticky close button', async () => {
  const {page,context}=await open({width:390,height:844},{isMobile:true,hasTouch:true});
  try {
    await page.evaluate(()=>{sel={all:1};crs='all';renderResults()});
    await page.locator('#results details.tile .tx b').first().click();
    const dialog=page.locator('#dtray');
    const result=await dialog.evaluate(el=>{
      const photo=el.querySelector('.dt-photo'),save=photo.querySelector('.recipe-save'),close=el.querySelector('.dt-x');
      const before=save.getBoundingClientRect(),p=photo.getBoundingClientRect();
      el.scrollTop=60;
      const after=save.getBoundingClientRect(),c=close.getBoundingClientRect();
      return {anchored:before.top>=p.top&&before.bottom<=p.bottom,
        moved:before.top-after.top,scroll:el.scrollTop,
        closeAccessible:document.elementFromPoint(c.x+c.width/2,c.y+c.height/2)?.closest('.dt-x')===close};
    });
    assert.equal(result.anchored,true);
    assert.ok(result.scroll>0);
    assert.ok(Math.abs(result.moved-result.scroll)<2);
    assert.equal(result.closeAccessible,true);
    await dialog.locator('.dt-x').click();
    assert.equal(await dialog.isVisible(),false);
  } finally {await context.close()}
});

test('a signed-in cook can bookmark a dish photo, find it under Saved recipes, and remove it', async () => {
  const {page,context}=await open();
  try {
    await page.evaluate(()=>{sel={all:1};crs='all';renderResults()});
    const bookmark=page.locator('#results details.tile summary > .recipe-save').first();
    const index=Number(await bookmark.getAttribute('data-save-recipe'));
    const name=await page.evaluate(index=>MEALS[index][0],index);
    assert.equal(await bookmark.getAttribute('aria-pressed'),'false');
    await bookmark.click();
    assert.equal(await page.locator('#rr-profile-drawer').evaluate(drawer=>drawer.open),true,
      'guests should be invited to sign in instead of storing an anonymous bookmark');
    await page.locator('.rr-drawer-close').click();
    await page.evaluate(()=>{ME='test-cook';preferenceOwner='test-cook';renderResults();renderSavedRecipes()});
    const before=await page.evaluate(()=>({cart:JSON.stringify(cart),table:JSON.stringify(tableSelections)}));
    await page.locator('#results details.tile summary > .recipe-save').first().click();
    const after=await page.evaluate(name=>({
      saved:savedRecipes[name],persisted:JSON.parse(localStorage.getItem(LS)).savedRecipes[name],
      cart:JSON.stringify(cart),table:JSON.stringify(tableSelections),dialog:dishDialog.open
    }),name);
    assert.equal(after.saved,true);
    assert.equal(after.persisted,true);
    assert.equal(after.dialog,false,'bookmarking a photo must not open the recipe tray');
    assert.equal(after.cart,before.cart);
    assert.equal(after.table,before.table);
    await page.evaluate(()=>setView('saved'));
    assert.equal(await page.locator('#saved-recipes-list .saved-recipe-grid > .tile').count(),1);
    assert.match(await page.locator('#saved-recipes-list').innerText(),new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'));
    await page.locator('#saved-recipes-list .recipe-save').click();
    assert.equal(await page.locator('#saved-recipes-list .saved-recipe-grid > .tile').count(),0);
    assert.equal(await page.evaluate(name=>!!stateObj().savedRecipes[name],name),false);
  } finally {await context.close()}
});

test('whole meal cards cannot be bookmarked; member dishes have independent photo bookmarks', async () => {
  const {page,context}=await open({width:390,height:844},{isMobile:true,hasTouch:true});
  try {
    await page.evaluate(()=>{ME='test-cook';preferenceOwner='test-cook';savedRecipes={};sel={meal:1};crs='meal';renderResults()});
    const meal=page.locator('#results details.mtile').first();
    assert.equal(await meal.locator('.recipe-save').count(),0,'no bookmark on a whole meal');
    await meal.locator('summary').click();
    const tray=page.locator('#mealTray');
    assert.equal(await tray.isVisible(),true);
    const individualDishes=tray.locator('.mbody details.tile');
    const count=await individualDishes.count();
    assert.ok(count>=4 && count<=6);
    assert.equal(await tray.locator('.recipe-save').count(),count,'one bookmark per member dish');
    const first=individualDishes.first().locator('.recipe-save');
    const id=Number(await first.getAttribute('data-save-recipe'));
    const recipeName=await page.evaluate(id=>MEALS[id][0],id);
    const geometry=await first.evaluate(button=>{
      const photo=button.closest('summary').querySelector('.ti').getBoundingClientRect();
      const bookmark=button.getBoundingClientRect();
      return {withinPhoto:bookmark.left>=photo.left && bookmark.top>=photo.top &&
        bookmark.right<=photo.right && bookmark.bottom<=photo.bottom,
        bg:getComputedStyle(button).backgroundColor};
    });
    assert.equal(geometry.withinPhoto,true,'bookmark overlays its own dish photo');
    assert.match(geometry.bg,/rgba?\(37, 41, 39/,'bookmark has the reference dark-glass appearance');
    await first.tap();
    assert.equal(await tray.isVisible(),true,'saving a member does not close the meal tray');
    assert.equal(await first.getAttribute('aria-pressed'),'true','the saved state updates immediately');
    assert.equal(await first.evaluate(button=>document.activeElement===button),true,'focus stays on the bookmark');
    const saved=await page.evaluate(()=>({...savedRecipes}));
    assert.deepEqual(saved,{[recipeName]:true},'saving a dish does not save its meal or other members');
    await first.press('Space');
    assert.equal(await first.getAttribute('aria-pressed'),'false');
    assert.equal(await first.evaluate(button=>document.activeElement===button),true,'keyboard activation keeps focus too');
    assert.deepEqual(await page.evaluate(()=>({...savedRecipes})),{});
    await tray.locator('#meal-tray-close').click();
  } finally {await context.close()}
});

test('pantry summary follows the carousel and expands the original ingredient selector in place', async () => {
  for (const width of [320,390,768]) {
    const {page,context}=await open({width,height:844});
    try {
      const pantry=page.locator('#homePantryExplorer');
      const summary=pantry.locator(':scope > summary');
      const positions=await page.evaluate(() => ({
        hero:document.querySelector('.hero').getBoundingClientRect().bottom,
        pantry:document.querySelector('#homePantryExplorer').getBoundingClientRect().top,
        categories:document.querySelector('#slides').getBoundingClientRect().top,
      }));
      assert.ok(positions.hero<=positions.pantry&&positions.pantry<positions.categories,`${width}: pantry follows carousel before categories`);
      assert.equal(await page.locator('.home-pantry-card').count(),1);
      assert.equal(await page.locator('text=Choose ingredients on this page').count(),0);
      assert.equal(await summary.locator('.pantry-add-label').isVisible(),true);
      const count=Number(await page.locator('#homePantryCount').innerText());
      const firstAvatar=page.locator('#homePantryAvatars img').first();
      if(await firstAvatar.count()){
        const fallback=await firstAvatar.evaluate(img=>{const parent=img.parentElement;img.dispatchEvent(new Event('error'));return {remaining:parent.querySelectorAll('img').length,text:parent.textContent.trim()}});
        assert.equal(fallback.remaining,0,'failed ingredient avatar disappears instead of showing a broken image');
        assert.ok(fallback.text.length>0,'a recognizable ingredient symbol remains');
      }
      await summary.click();
      assert.notEqual(await pantry.getAttribute('open'),null);
      assert.equal(await summary.locator('.pantry-done-label').isVisible(),true);
      assert.equal(await page.locator('#pantrySlides .pantry-tabs').isVisible(),true);
      const tomato=page.locator('#pantrySlides [data-i="tomato"]');
      if(await tomato.getAttribute('aria-pressed')!=='true'){
        await tomato.click();
        assert.equal(Number(await page.locator('#homePantryCount').innerText()),count+1);
      }
      assert.equal(await page.locator('body').getAttribute('data-v'),'recipes','inline pantry edit does not navigate to the old drawer');
      await summary.click();
      assert.equal(await pantry.getAttribute('open'),null);
      await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.MFREADY===true);
      await pantry.locator(':scope > summary').click();
      assert.equal(await page.locator('#pantrySlides [data-i="tomato"]').getAttribute('aria-pressed'),'true','pantry edit survives reload');
    } finally {await context.close()}
  }
});

test('every live pantry ingredient has a photo source and generated specialty photos decode', async () => {
  const {page, context} = await open();
  try {
    const audit = await page.evaluate(async () => {
      // Inspect the final runtime catalog, including all late specialty registrations.
      const ids = [...new Set(CATS.flatMap(group => group[1].map(item => item[0])))];
      const missing = ids.filter(id => !ingredientPhotoUrl(id));
      const added = ['blackrice', 'khoya', 'chhena', 'figs', 'gulkand', 'paanleaves', 'datejaggery', 'semolina'];
      const failed = await Promise.all(added.map(async id => {
        const src = ingredientPhotoUrl(id);
        if (!src || !src.startsWith('images/ingredients/')) return id;
        const image = new Image();
        image.src = src;
        try { await image.decode(); return image.naturalWidth > 0 ? '' : id; }
        catch { return id; }
      }));
      return {count: ids.length, missing, failed: failed.filter(Boolean)};
    });
    assert.ok(audit.count >= 379, `${audit.count} final pantry ingredients audited`);
    assert.deepEqual(audit.missing, [], 'every selectable ingredient has an image URL');
    assert.deepEqual(audit.failed, [], 'all eight bundled specialty photos decode successfully');
  } finally { await context.close(); }
});

test('Back to top appears from the second screen of recipe results on mobile and desktop', async () => {
  for (const width of [390, 1366]) {
    const {page, context} = await open({width, height: 844}, {
      serviceWorkers:'block',
      reducedMotion: width === 390 ? 'reduce' : 'no-preference',
    });
    try {
      const button = page.getByRole('button', {name:'Back to top', includeHidden:true});
      const scrollToSuggestionPage = delta => page.evaluate(offset => {
        const results = document.getElementById('results');
        const pageTwo = window.scrollY + results.getBoundingClientRect().top +
          document.documentElement.clientHeight;
        window.scrollTo(0, Math.ceil(pageTwo) + offset);
      }, delta);
      const waitForVisibility = visible => page.waitForFunction(expected => {
        return (document.getElementById('suggestions-up').getClientRects().length > 0) === expected;
      }, visible);

      assert.equal(await button.isVisible(), false, 'hidden on the first screen');
      await scrollToSuggestionPage(-10);
      await waitForVisibility(false);
      await scrollToSuggestionPage(10);
      await waitForVisibility(true);
      await scrollToSuggestionPage(900);
      assert.equal(await button.isVisible(), true, 'visible throughout the second screen');
      await scrollToSuggestionPage(-10);
      await waitForVisibility(false);
      await scrollToSuggestionPage(10);
      await waitForVisibility(true);

      await button.focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => window.scrollY === 0);
      await waitForVisibility(false);
      assert.equal(await page.locator('.nav .logo').evaluate(el => el === document.activeElement), true);

      await scrollToSuggestionPage(10);
      await waitForVisibility(true);
      await page.locator('.tabbar [data-view="order"]').click();
      await waitForVisibility(false);

      if (width === 390) {
        await page.keyboard.press('Escape');
        await context.route(translationPattern, route => route.abort());
        await page.evaluate(() => setLang('hi'));
        await page.waitForFunction(() => document.documentElement.lang === 'hi');
        // Language changes can shift the results while the browser anchors the scroll position.
        await scrollToSuggestionPage(300);
        await page.getByRole('button', {name:'पेज के ऊपर जाएँ'}).waitFor();
      }
    } finally { await context.close(); }
  }
});

test('all 1096+ recipes have categories, match Excel, and have no total browsing cap', async () => {
  const {page, context} = await open({width:390,height:844},{serviceWorkers:'block'});
  try {
    const audit = await page.evaluate(() => {
      const valid = new Set(Object.keys(CLX));
      const catalog = MEALS.map(m => ({name:m[0],categories:cats(m),regions:regionTags(m)}));
      return {
        catalog, count:categoryCounts().all, enabled:MEALS.filter(matchesModes).length,
        unreviewed:MEALS.filter(m=>!REVIEWED_DISH_TYPES.has(m[0])&&!Object.hasOwn(CLX,MEASURED_RECIPES[m[0]]?.browseCategory)).map(m=>m[0]),
        invalid:catalog.filter(r => r.categories.length !== 1 || !r.regions.length || r.categories.some(c => !valid.has(c))),
      };
    });
    assert.ok(audit.catalog.length >= 1096);
    assert.deepEqual(audit.invalid,[], 'each recipe is assigned to exactly one real category');
    assert.deepEqual(audit.unreviewed,[], 'all catalogue identities require a reviewed browse category');
    assert.equal(audit.count,audit.enabled,'All dishes category shows every dish allowed by Veg/Hostel Mode');
    const maheri = audit.catalog.find(recipe=>recipe.name==='Bundelkhandi Maheri');
    assert.deepEqual(maheri?.regions,['Uttar Pradesh','Madhya Pradesh','North Indian','Central Indian']);
    assert.deepEqual(audit.catalog.find(recipe=>recipe.name==='Gehun ki Bikaneri Khichdi')?.categories,
      ['Complete'],'whole-wheat khichdi belongs only in One-pot');
    assert.deepEqual(audit.catalog.find(recipe=>recipe.name==='Chana Dal aur Gur Chawal')?.categories,
      ['Rice'],'the dal and jaggery rice combination belongs only in Rice');

    const python=process.platform==='win32'?'python':'python3';
    const checker=spawnSync(python,[path.join(root,'scripts/check-catalog-workbook.py')],{
      input:JSON.stringify(await page.evaluate(rows=>rows.map(r=>({...r,groups:r.categories.map(id=>dishGroups[id](r.name,r.categories))})),audit.catalog)),encoding:'utf8',maxBuffer:8*1024*1024,
    });
    assert.ifError(checker.error);
    assert.equal(checker.status,0,(checker.stderr||'')+'\n'+(checker.stdout||''));

    // Capture the consolidated runtime catalogue, not the pre-merge source arrays.
    const snapshot = await page.evaluate(() => hatriRuntimeCatalogue());
    assert.deepEqual(snapshot.recipes.map(({name,categories,regions})=>({name,categories,regions})),audit.catalog);
    for(const ingredient of snapshot.ingredients)assert.match(ingredient.nameHi||'',/\p{Script=Devanagari}/u,ingredient.id+' needs offline Hindi');
    for(const id of ['pointedgourd','ivygourd','uradwadi','mangodi','namkeenboondi']){
      const ingredient=snapshot.ingredients.find(item=>item.id===id);
      assert.equal(ingredient?.image,`images/ingredients/hatri-${id}.webp`);
      assert.ok(snapshot.pantryGroups.some(group=>group[1].some(item=>item[0]===id)),id+' is selectable');
    }
    const panchamrit=snapshot.recipes.find(r=>r.name==='Panchamrit');
    const guava=snapshot.recipes.find(r=>r.name==='Guava Chilli Mocktail');
    assert.ok(guava.required.includes('guava'));
    assert.ok(!guava.pantry.includes('guavajuice'));
    assert.ok(guava.ingredientRows.some(row=>row.ids.includes('guava')));
    const samosaSandwich=snapshot.recipes.find(r=>r.name==='Samosa Chutney Sandwich');
    assert.ok(samosaSandwich.required.includes('maida'));
    assert.ok(!samosaSandwich.required.includes('samosa'));
    assert.match(samosaSandwich.steps.join(' '), /samosa/i);
    assert.ok(panchamrit.pantry.includes('tulsi?'));
    assert.ok(!panchamrit.pantry.includes('tulsileaves?'));
    const chaat=snapshot.recipes.find(r=>r.name==='Amritsari Chole Samosa Chaat');
    assert.ok(chaat.required.includes('maida'));
    assert.ok(!chaat.required.includes('samosa'));
    assert.match(chaat.steps.join(' '), /samosa/i);
    assert.ok(snapshot.recipes.some(r=>r.name==='Samosa'));
    assert.ok(!snapshot.ingredients.some(i=>['samosa','readymadesamosa'].includes(i.id)&&snapshot.pantryGroups.some(g=>g[1].some(item=>item[0]===i.id))));
    const parity=await page.evaluate(()=>{
      const baseline=hatriRuntimeCatalogue();
      const remote=JSON.parse(JSON.stringify(baseline));remote.recipes.reverse();
      const count=hatriActivateCatalogue(remote);
      try{
        const after=hatriRuntimeCatalogue();
        return {count,matches:JSON.stringify(after)===JSON.stringify(baseline)};
      }finally{hatriVerifiedCatalogue=null;hatriLiveRecipeDetails=null;}
    });
    assert.equal(parity.count,snapshot.recipes.length);
    assert.equal(parity.matches,true,'active catalogue preserves full runtime export');
    const exportArgs=[path.join(root,'scripts/stage-d1-catalogue.py')];
    if(process.env.HATRI_CATALOGUE_EXPORT_DIR)exportArgs.push(path.resolve(process.env.HATRI_CATALOGUE_EXPORT_DIR));
    const staging=spawnSync(python,exportArgs,{input:JSON.stringify(snapshot),encoding:'utf8',maxBuffer:16*1024*1024});
    assert.ifError(staging.error);
    assert.equal(staging.status,0,(staging.stderr||'')+'\n'+(staging.stdout||''));
    const manifest=JSON.parse(staging.stdout);
    assert.equal(manifest.recipes,audit.catalog.length);
    assert.equal(manifest.published,false);

    const filtered = await page.evaluate(() => {
      Object.keys(TS).forEach(key=>delete TS[key]);TS.t1=1;
      Object.keys(OS).forEach(key=>delete OS[key]);OS.Vrat=1;
      Object.keys(RS).forEach(key=>delete RS[key]);RS.Rajasthani=1;
      syncT();renderResults();
      return {suggestions:MEALS.filter(m=>matchesFilters(m,false)).length,badge:categoryCounts().all};
    });
    assert.ok(filtered.suggestions<audit.enabled,'the advanced filters really narrow suggestions');
    assert.equal(filtered.badge,audit.enabled,'the category counter is not reduced by advanced filters');

    const expand=page.locator('#slides [data-category-expand]');
    const selectedBefore=await page.evaluate(()=>JSON.stringify(sel));
    await expand.click();
    assert.equal(await expand.getAttribute('aria-expanded'),'true');
    assert.equal(await page.evaluate(()=>JSON.stringify(sel)),selectedBefore,'expanding is not All dishes selection');
    await page.locator('#slides .sl[data-crs="all"]').click();
    const initial=await page.evaluate(()=>({total:score(true).length,rendered:document.querySelectorAll('#results details.tile').length,batch:DISH_BATCH}));
    assert.equal(initial.total,audit.enabled,'All dishes disregards time, region and occasion filters');
    assert.ok(initial.batch>0&&initial.batch<=100,'initial batch stays within the mobile performance budget');
    assert.equal(initial.rendered,initial.batch,'progressively render the first batch to keep mobile fast');
    await page.locator('#results [data-more-sentinel]').scrollIntoViewIfNeeded();
    await page.waitForFunction(batch => document.querySelectorAll('#results details.tile').length >= batch*2,initial.batch);
    assert.ok(await page.locator('#results [data-load-more]').isVisible(),'show-all fallback remains available');
    // WebKit's scroll anchoring can keep moving this sentinel while the
    // automatic batch loader replaces it. Invoke the still-visible fallback
    // directly to verify its action without racing its viewport position.
    await page.locator('#results [data-load-more]').evaluate(button => button.click());
    assert.equal(await page.locator('#results details.tile').count(),audit.enabled,'every allowed dish can be rendered');
    assert.equal(await page.locator('#results [data-more-sentinel]').count(),0,'no hidden later page');

    await page.locator('#rq').fill('a');
    const searched=await page.evaluate(()=>({shown:document.querySelectorAll('#results details.tile').length,
      matching:MEALS.filter(m=>matchesModes(m)&&searchLabels(m).join(' ').toLowerCase().includes('a')).length}));
    // IntersectionObserver can load further configured batches before this
    // measurement, especially in WebKit. That is expected, not a cap.
    assert.ok(searched.shown>0&&searched.shown<=searched.matching&&
      (searched.shown===searched.matching||searched.shown%initial.batch===0),
      'search progressively loads complete batches without exceeding matches');
    if(searched.matching>searched.shown){
      await page.locator('#results [data-load-more]').evaluate(button => button.click());
      assert.equal(await page.locator('#results details.tile').count(),searched.matching,'search has no result cap');
    }
  } finally { await context.close(); }
});

test('dish subcategories narrow results, restore choices and preserve exclusive dish types', async () => {
  const {page,context}=await open({width:390,height:844},{serviceWorkers:'block'});
  try {
    const choose=id=>page.locator('#slides [data-crs="'+id+'"]').evaluate(el=>el.click());
    await choose('Main');
    const chips=page.locator('#suggestionChips [data-subgroup="Main"]');
    assert.deepEqual(await chips.locator('span:first-child').allTextContents(),['Curry','Dal','Dry','With Gravy']);
    const original=await page.evaluate(()=>score(true).length);
    for(const i of [0,2,3])await chips.nth(i).click();
    const dishes=await page.evaluate(()=>browseSuggestions().dishes.map(d=>dishGroups.Main(d.n)));
    assert.ok(dishes.length&&dishes.length<original&&dishes.every(g=>g==='Dal'));
    await chips.nth(0).click();
    assert.ok(await page.evaluate(()=>score(true).some(d=>dishGroups.Main(d.n)==='Curry')));
    await choose('Main');
    await choose('Main');
    assert.equal(await page.evaluate(()=>score(true).length),original);
    const categories=await page.evaluate(()=>['Kairi ki Launji','Coconut Chutney','Tomato Soup','Moroccan Harira','Peri Peri Potato Wedges'].map(catsN));
    assert.deepEqual(categories.slice(0,4),[['Chutney'],['Chutney'],['Soup'],['Soup']]);
    assert.ok(categories[4].includes('Snack'));
    assert.equal(await page.evaluate(()=>MEALS.some(m=>cats(m).includes('Side'))),false);
  } finally {await context.close()}
});

test('archived dosa batter never appears as a dish but still supplies cooked recipes', async () => {
  const {page,context}=await open();
  try {
    const result=await page.evaluate(()=>{
      resetCategories('all');
      const pantry=CATS.flatMap(g=>g[1]);
      const recipe=MEALS.find(m=>m[0]==='Masala Dosa');
      const ingredient=recipeRequiredIds(recipe).find(id=>id==='batter'||id==='fermentedricebatter');
      have=Object.fromEntries(recipeRequiredIds(recipe).map(id=>[id,1]));
      const ready=dishState(recipe).x.length===0;
      delete have[ingredient];
      return {archived:!MEALS.some(m=>m[0]==='Instant Dosa Batter')&&!score(true).some(d=>d.n==='Instant Dosa Batter'),
        pantry:pantry.some(([id,label])=>id==='batter'&&label==='Idli/dosa batter'),
        required:ingredient,ready,missing:dishState(recipe).x.includes(ingredient)};
    });
    assert.ok(result.archived&&result.pantry&&result.required&&result.ready&&result.missing,JSON.stringify(result));
  } finally {await context.close()}
});

test('each selected dish type strictly scopes suggestions across every readiness state and shuffle', async () => {
  const {page,context}=await open();
  try {
    const audit=await page.evaluate(()=>{
      nonveg=true;hostel=false;defaults();
      const types=Object.keys(CLX), failures=[];
      for(const type of types){
        resetCategories(type);
        const actual=score(true),expected=MEALS.filter(m=>matchesFilters(m,false)&&cats(m)[0]===type);
        if(actual.length!==expected.length||actual.some(d=>cats(d.recipe).join()!==type))failures.push(type);
      }
      resetCategories('Chaat');
      const sample=MEALS.find(m=>m[0]==='Pani Puri (Golgappa)');
      have=Object.fromEntries(recipeRequiredIds(sample).map(id=>[id,1]));
      renderResults();
      const ready=score(true).filter(d=>!d.x.length).length;
      const missing=score(true).filter(d=>d.x.length).length;
      const displayed=()=>Array.from(document.querySelectorAll('#results .tile > summary[data-open-dish]')).every(el=>cats(MEALS[Number(el.dataset.openDish)])[0]==='Chaat');
      const normal=displayed();rollSuggestions();const shuffled=displayed();
      return {failures,ready,missing,normal,shuffled};
    });
    assert.deepEqual(audit.failures,[]);
    assert.ok(audit.ready>0&&audit.missing>0);
    assert.ok(audit.normal&&audit.shuffled);
  } finally {await context.close()}
});

test('regional filter matches parent states and tea/coffee and curd categories are exclusive', async () => {
  const {page,context}=await open({width:390,height:844});
  try {
    const audit=await page.evaluate(() => {
      const tags=name=>regionTags(MEALS.find(m=>m[0]===name));
      const north=tags('Rajasthani Kadhi'),south=tags('Andhra Pappu Charu'),
        central=tags('Indori Poha with Jeeravan'),east=tags('Kheer Mohan');
      resetCategories('Curd');Object.keys(RS).forEach(key=>delete RS[key]);RS['North Indian']=1;
      const northCurd=score(true).map(d=>d.n);
      RS={'South Indian':1};const southCurd=score(true).map(d=>d.n);
      resetCategories('Coffee');const southCoffee=score(true).map(d=>d.n);
      return {north,south,central,east,northCurd,southCurd,southCoffee,
        countCurd:categoryCounts().Curd,countCoffee:categoryCounts().Coffee};
    });
    assert.ok(audit.north.includes('North Indian'));
    assert.ok(audit.south.includes('South Indian'));
    assert.ok(audit.central.includes('Central Indian'));
    assert.ok(audit.east.includes('East Indian'));
    assert.ok(audit.northCurd.includes('Rajasthani Kadhi'));
    assert.ok(audit.southCurd.includes('Mor Kuzhambu'));
    assert.ok(!audit.southCurd.includes('Rajasthani Kadhi'));
    assert.ok(audit.southCoffee.includes('South Indian Filter Coffee'));
    assert.ok(audit.countCurd>=60&&audit.countCoffee>=15);
  } finally {await context.close()}
});

test('the top Veg Mode switch categorizes every veg and non-veg dish without diet carousel tiles', async () => {
  const {page, context} = await open({width:390,height:844},{serviceWorkers:'block'});
  try {
    const catalog=await page.evaluate(() => {
      const veg=MEALS.filter(isVegetarianDish), nonvegRecipes=MEALS.filter(m=>!isVegetarianDish(m));
      const hostelRecipes=MEALS.filter(m=>HOSTEL[m[0]]);
      return {total:MEALS.length,veg:veg.length,nonveg:nonvegRecipes.length,
        hostel:hostelRecipes.length,hostelVeg:hostelRecipes.filter(isVegetarianDish).length,
        hostelNonVeg:hostelRecipes.filter(m=>!isVegetarianDish(m)).length,
        hostelNames:Object.keys(HOSTEL).filter(name=>!MEALS.some(m=>m[0]===name)),
        before:categoryCounts(),allCategorized:MEALS.every(recipe=>cats(recipe).some(id=>CRS.some(([key])=>key===id)))};
    });
    assert.equal(catalog.veg+catalog.nonveg,catalog.total,'every recipe belongs to exactly one diet');
    assert.deepEqual(catalog.hostelNames,[],'every Hostel recipe belongs to the full catalog');
    assert.ok(catalog.hostelVeg>0 && catalog.hostelNonVeg>0,'both diets have Hostel recipes');
    assert.ok(catalog.veg>=1036,'new additions must never remove the existing 1,036 vegetarian recipes');
    assert.equal(catalog.nonveg,66);
    assert.deepEqual(await page.evaluate(()=>MEALS.filter(m=>['Tandoori Chicken','Chilli Chicken','Crispy Chicken Popcorn'].includes(m[0])&&!isVegetarianDish(m)).map(m=>m[0]).sort()),
      ['Chilli Chicken','Crispy Chicken Popcorn','Tandoori Chicken']);
    assert.equal(catalog.before.all,catalog.veg);
    assert.equal(catalog.allCategorized,true,'no recipe is orphaned from the carousel types');
    assert.equal(await page.locator('#slides [data-crs="Veg"],#slides [data-crs="NonVeg"]').count(),0);

    await page.locator('#slides [data-crs="Main"]').click();
    const typed=await page.evaluate(()=>({selected:sel,correct:score(true).every(dish=>cats(dish.recipe).includes('Main'))}));
    assert.equal(typed.selected.meal,undefined,'dish category replaces the default Whole meal selection');
    assert.equal(typed.correct,true);
    await page.locator('#slides .sl[data-crs="all"]').click();
    assert.equal(await page.evaluate(()=>score(true).length),catalog.veg,'all veg dishes are browseable');

    await page.locator('#nvBtn').click();
    const both=await page.evaluate(()=>({count:score(true).length,veg:score(true).filter(d=>d.v).length,
      nv:score(true).filter(d=>!d.v).length,uncategorized:MEALS.filter(m=>!cats(m).some(id=>CRS.some(([key])=>key===id))).length}));
    assert.equal(both.count,catalog.total,'Veg Mode off includes the entire catalog');
    assert.equal(both.veg,catalog.veg);
    assert.equal(both.nv,catalog.nonveg);
    assert.equal(both.uncategorized,0);

    await page.evaluate(()=>{hostel=true;app={K:1,R:1,I:1,T:1,N:1};renderModes();renderResults()});
    const filtered=await page.evaluate(()=>({names:score(true).map(m=>m.n),counts:categoryCounts()}));
    assert.equal(filtered.names.length,catalog.hostel,'Hostel Mode includes every Hostel recipe with equipment');
    assert.equal(filtered.counts.all,catalog.hostel);
    await page.evaluate(()=>{hostel=false;renderModes();renderResults()});
    assert.equal(await page.evaluate(()=>score(true).length),catalog.total,'Hostel dishes remain in normal diet categories');
  } finally {await context.close();}
});

test('Add to Table selects recipes without changing the cart, persists, and can be removed', async () => {
  const {page, context} = await open({width: 375, height: 844}, {serviceWorkers:'block'});
  try {
    await page.locator('#rq').fill('aloo jeera');
    const tile = page.locator('#results details.tile').first();
    assert.ok(await tile.count(), 'an individual recipe is visible');
    // innerText can include layout-dependent trailing newlines in WebKit.
    // Verify the stable recipe identity as well as the normalized visible title.
    const selectedIndex = Number(await tile.locator('summary[data-open-dish]').getAttribute('data-open-dish'));
    assert.ok(Number.isInteger(selectedIndex) && selectedIndex >= 0);
    const selectedName = (await tile.locator('.dish-title-text').textContent()).trim();
    assert.ok(selectedName.length > 0);
    await tile.locator('summary .table-add').click();
    assert.equal(await page.locator('#dtray').evaluate(dialog => dialog.open), false, 'the Table action must not open recipe details');
    assert.equal(await tile.evaluate(details => details.open), false, 'the Table action must not expand its tile');
    assert.equal(await page.locator('#tbadge').innerText(), '1');
    assert.equal(await tile.locator('summary .table-add').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await page.evaluate(() => ({cart:cart,cartMeals:cartMeals})), {cart:{},cartMeals:[]}, 'Table does not modify shopping list');
    await page.locator('.tabbar [data-view="table"]').click();
    assert.equal(await page.locator('[data-vs="table"]').isVisible(), true);
    const preview = page.locator('#table-list .table-preview');
    assert.equal(Number(await preview.getAttribute('data-open-dish')), selectedIndex, 'Table must link to the same recipe');
    assert.equal((await preview.locator('strong').textContent()).trim(), selectedName, 'Table title matches the selected recipe');
    await preview.locator('strong').click();
    assert.equal(await page.locator('#dtray').evaluate(dialog=>dialog.open),true,'tapping the name opens the normal recipe tray');
    assert.equal(await page.evaluate(() => MEALS.indexOf(openDish)), selectedIndex, 'the full tray opens the exact selected recipe');
    assert.equal((await page.locator('#dtray h2').textContent()).trim(), selectedName, 'recipe title matches without browser layout whitespace');
    await page.locator('#dish-detail-close').click();
    assert.equal(await page.locator('#dtray').evaluate(dialog=>dialog.open),false);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.MFREADY === true);
    await page.locator('.tabbar [data-view="table"]').click();
    assert.equal(await page.locator('#table-list .table-selection').count(), 1, 'selection survives reload');
    await page.locator('[data-table-remove="0"]').click();
    assert.equal(await page.locator('#table-list .table-selection').count(), 0);
    assert.equal(await page.locator('#tbadge').innerText(), '');
  } finally { await context.close(); }
});

test('a six-dish meal is one saved Table selection and individual recipes stay independent', async () => {
  const {page, context} = await open({width: 390, height: 844}, {serviceWorkers:'block'});
  try {
    const meal = page.locator('#results details.mtile').first();
    assert.ok(await meal.count(), 'a complete meal suggestion exists');
    const mealNames = await page.evaluate(() => {
      const key = decodeURIComponent(document.querySelector('#results details.mtile').dataset.mk);
      return MEALK[key].items.map(item => item.n);
    });
    assert.equal(mealNames.length, 6);
    assert.equal(new Set(mealNames).size, 6);
    await meal.locator('summary .table-add').click();
    assert.equal(await meal.evaluate(details => details.open), false, 'adding a meal must not expand it');
    await page.evaluate(() => { changeTableSelection({kind:'dish',name:tableSelections[0].names[0]}); });
    assert.equal(await page.locator('#tbadge').innerText(), '2');
    await page.locator('.tabbar [data-view="table"]').click();
    assert.equal(await page.locator('#table-list .table-selection').count(), 2);
    assert.equal(await page.locator('#table-list .table-meal .table-dish').count(), 6);
    await page.locator('#table-list [data-table-remove="0"]').click();
    assert.equal(await page.locator('#table-list .table-selection').count(), 1);
    assert.equal(await page.locator('#table-list .table-meal').count(), 0);
    assert.equal(await page.locator('#table-list .table-preview').count(),1,'individual dish remains after removing the meal');
    assert.deepEqual(await page.evaluate(() => ({cart:cart,cartMeals:cartMeals})), {cart:{},cartMeals:[]});
  } finally { await context.close(); }
});

test('five- and four-dish meals can both be saved to Table and survive reload', async () => {
  const {page,context}=await open({width:390,height:844},{serviceWorkers:'block'});
  try {
    for(const size of [5,4]) {
      const meal=page.locator(`#results details.mtile:has(.mos.n${size})`).first();
      assert.ok(await meal.count(),`${size}-dish fallback suggestions are available`);
      await meal.locator('summary .table-add').click();
    }
    await page.locator('.tabbar [data-view="table"]').click();
    assert.equal(await page.locator('#table-list .table-meal').count(),2);
    assert.deepEqual(await page.locator('#table-list .table-meal').evaluateAll(cards =>
      cards.map(card => card.querySelectorAll('.table-dish').length).sort()),[4,5]);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.MFREADY===true);
    await page.locator('.tabbar [data-view="table"]').click();
    assert.equal(await page.locator('#table-list .table-meal').count(),2);
    assert.deepEqual(await page.locator('#table-list .table-meal').evaluateAll(cards =>
      cards.map(card => card.querySelectorAll('.table-dish').length).sort()),[4,5]);
  } finally {await context.close()}
});

test('a cart change in another open tab preserves a saved Table selection', async () => {
  const {page,context}=await open(undefined,{serviceWorkers:'block'});
  try {
    const other=await context.newPage();
    await other.goto(url,{waitUntil:'domcontentloaded'});
    await other.waitForFunction(()=>window.MFREADY===true);
    await page.locator('#rq').fill('Gajar Halwa');
    await page.locator('#results summary [data-table-dish]').first().click();
    await other.locator('#rq').fill('Gajar Halwa');
    await other.locator('#results summary[data-open-dish]').first().click();
    await other.locator('#dtray .recipe-ingredient-mark.shop-item').first().click();
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('.tabbar [data-view="table"]').click();
    assert.match(await page.locator('.table-selection').textContent(),/Gajar Halwa/);
  } finally { await context.close(); }
});

test('a pantry and filter backup restores valid filters and rejects malformed maps', async () => {
  const {page,context}=await open();
  const region=async name=>{
    await page.locator('.suggestions-actions [data-mf-open]').click();
    await page.locator('[data-mf-option="r|'+name+'"]').click();
    await page.locator('[data-mf-apply]').click();
  };
  try {
    await region('Punjabi');
    await page.locator('[data-rr-profile-open]').click();
    await page.locator('#rr-profile-drawer [data-view="kitchen"]').click();
    await page.locator('[data-bk="copy"]').click();
    const backup=await page.locator('#bkText').inputValue();
    await page.locator('.tabbar [data-view="recipes"]').click();
    await region('Bengali');
    await page.locator('[data-rr-profile-open]').click();
    await page.locator('#rr-profile-drawer [data-view="kitchen"]').click();
    await page.locator('#bkText').fill(backup);
    await page.locator('[data-bk="restore"]').click();
    assert.deepEqual(await page.evaluate(()=>Object.keys(RS)),['Punjabi']);
    const invalid=Buffer.from(JSON.stringify({have:[],cart:{}})).toString('base64');
    await page.locator('#bkText').fill(invalid);
    await page.locator('[data-bk="restore"]').click();
    assert.match(await page.locator('#toast').textContent(),/isn’t valid/);
    assert.deepEqual(await page.evaluate(()=>Object.keys(RS)),['Punjabi']);
  } finally { await context.close(); }
});

test('Hindi translation does not corrupt late CSS or leave account button visible', async () => {
  const {page, context} = await open();
  await page.locator('#langBtn').click();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.MFREADY === true);
  const state = await page.evaluate(() => ({
    lang: LANG,
    badCss: [...document.querySelectorAll('style')].some(s => /display:\s*कोई नहीं|minut-width|मिनट-width/.test(s.textContent)),
    accountDisplay: getComputedStyle(document.querySelector('#acctBtn')).display,
  }));
  assert.equal(state.lang, 'hi');
  assert.equal(state.badCss, false);
  assert.equal(state.accountDisplay, 'none');
  await page.locator('#langBtn').click();
  assert.equal(await page.evaluate(() => LANG), 'en');
  await context.close();
});

test('Hindi localizes Pahadi, new UI text and accessibility labels, and restores English', async () => {
  const requests = [];
  const {page, context} = await open(undefined, {serviceWorkers: 'block'}, requests);
  try {
    await page.locator('#langBtn').click();
    await page.locator('[data-mf-open]').click();
    const pahadi = page.locator('[data-mf-option="r|Pahadi"]');
    await page.waitForFunction(() => document.querySelector('[data-mf-option="r|Pahadi"]').textContent.includes('पहाड़ी'));
    assert.doesNotMatch(await pahadi.innerText(), /Pahadi/);
    await pahadi.click();
    assert.equal(await pahadi.getAttribute('aria-pressed'), 'true');
    await page.locator('[data-mf-apply]').click();
    await page.locator('#rq').fill('mandua cheela');
    await page.locator('#results [data-recipe="Uttarakhand%20Mandua%20Cheela"] > summary').click();
    await page.waitForFunction(() => document.querySelector('#dtray .meta')?.textContent.includes('पहाड़ी'));
    await page.locator('#dish-detail-close').click();
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.id = 'late-style';
      style.textContent = '.late-translation { display: block; }';
      document.body.append(style);
      const label = document.createElement('button');
      label.id = 'late-translation';
      label.textContent = 'Pahadi';
      label.setAttribute('aria-label', 'Pahadi');
      document.body.append(label);
    });
    await page.waitForFunction(() => document.querySelector('#late-translation').getAttribute('aria-label') === 'पहाड़ी');
    assert.equal(await page.locator('#late-style').textContent(), '.late-translation { display: block; }');
    await page.locator('#langBtn').click();
    assert.equal(await page.locator('#late-translation').textContent(), 'Pahadi');
    assert.equal(await page.locator('#late-translation').getAttribute('aria-label'), 'Pahadi');
    assert.equal(await page.evaluate(() => HatriTranslation.lookup('Pahadi')), 'पहाड़ी');
  } finally { await context.close(); }
});

test('Hindi searches use built-in catalog translations and keep entered queries local', async () => {
  const requests = [];
  const {page, context} = await open(undefined, {serviceWorkers: 'block'}, requests);
  try {
    await page.locator('#langBtn').click();
    const query = 'गाजर हलवा';
    await page.locator('#rq').fill(query);
    const recipe = page.locator('#results [data-recipe="Gajar%20Halwa"] summary');
    await recipe.first().waitFor();
    await page.waitForFunction(() => document.querySelector('#results [data-recipe="Gajar%20Halwa"] summary').textContent.includes('हलवा'));
    assert.equal(await page.evaluate(() => HatriTranslation.lookup('Gajar Halwa')), 'गाजर का हलवा');
    assert.ok(requests.every(request => !request.includes(query)), 'search terms stay on the device');
    assert.ok(requests.every(request => !request.includes(query)));
    await context.route(translationPattern, route => route.abort());
    await page.reload({waitUntil: 'domcontentloaded'});
    await page.locator('#rq').fill(query);
    await page.waitForFunction(() => document.querySelector('#results [data-recipe="Gajar%20Halwa"] summary')?.textContent.includes('हलवा'));
  } finally { await context.close(); }
});

test('Hindi essentials work offline and survive reload; English restores cleanly', async () => {
  const {page, context} = await open(undefined, {serviceWorkers: 'block'});
  try {
    await context.route(translationPattern, route => route.abort());
    const brand=page.locator('.nav .brand-wordmark');
    await page.waitForFunction(()=>document.querySelector('.nav .brand-wordmark')?.naturalWidth===400);
    const initialBrand=await brand.boundingBox();
    assert.equal(await brand.getAttribute('alt'),'Hatri');
    await page.locator('#langBtn').click();
    await page.waitForFunction(() => document.querySelector('#rq')?.getAttribute('placeholder')?.includes('व्यंजन'));
    assert.equal(await page.locator('#rq').getAttribute('placeholder'), 'व्यंजन या सामग्री खोजें');
    assert.equal(await page.locator('#nvBtn').getAttribute('aria-label'), 'शाकाहारी मोड');
    assert.equal(await brand.getAttribute('alt'),'Hatri');
    assert.equal(await brand.getAttribute('src'),'./icons/hatri-wordmark.png');
    assert.equal(await page.locator('.nav .logo').textContent(),'');
    const hindiBrand=await brand.boundingBox();
    assert.deepEqual(hindiBrand,initialBrand,'changing language must not move or resize the wordmark');
    assert.equal(await page.locator('#hostelBtn').getAttribute('aria-label'), 'हॉस्टल मोड');
    await page.locator('#rq').fill('गाजर');
    await page.locator('#results [data-recipe="Gajar%20Halwa"] summary').first().waitFor();
    await page.waitForFunction(() => document.querySelector('#results [data-recipe="Gajar%20Halwa"] summary')?.textContent.includes('गाजर का हलवा'));
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.MFREADY === true && document.querySelector('#nvBtn')?.getAttribute('aria-label') === 'शाकाहारी मोड');
    assert.equal(await brand.getAttribute('alt'),'Hatri','English brand survives Hindi reload');
    await page.locator('#langBtn').click();
    assert.equal(await brand.getAttribute('alt'),'Hatri');
    assert.equal(await page.locator('#nvBtn').getAttribute('aria-label'), 'Veg mode');
    assert.equal(await page.locator('#rq').getAttribute('placeholder'), 'Search recipes or ingredients');
  } finally { await context.close(); }
});

test('Hindi recipe amounts and every cooking step render with Google Translate blocked', async () => {
  const requests = [];
  const {page, context} = await open(undefined, {serviceWorkers: 'block'}, requests);
  try {
    await context.route(translationPattern, route => route.abort());
    await page.locator('#langBtn').click();
    await page.locator('#rq').fill('gajar halwa');
    await page.locator('#results [data-recipe="Gajar%20Halwa"] summary').first().click();
    await page.waitForFunction(() => {
      const steps = [...document.querySelectorAll('#dtray .steps ol li')];
      const amounts = [...document.querySelectorAll('#dtray .steps ul li')];
      return steps.length >= 3 && amounts.length >= 3 && [...steps, ...amounts]
        .every(item => /\p{Script=Devanagari}/u.test(item.textContent));
    });
    assert.match(await page.locator('#dtray .steps ul').innerText(), /गाजर/);
    assert.doesNotMatch(await page.locator('#dtray .steps ol').innerText(), /Peel and grate the carrots/);
    assert.equal(await page.locator('#dtray .steps ol').locator('..').getAttribute('lang'), 'hi');
    assert.equal(await page.locator('#dtray [data-translation-fallback]').isVisible(), false);
    assert.ok(requests.every(request => !request.includes('Gajar Halwa')));
    await page.locator('#dtray [data-recipe-language="en"]').click();
    await page.waitForFunction(() => document.querySelector('#dtray .steps ol')?.textContent.includes('Peel and grate the carrots'));
  } finally { await context.close(); }
});

test('a missing Hindi method stays labeled in English and is kept off the translation network', async () => {
  const requests = [];
  const {page,context} = await open(undefined,{serviceWorkers:'block'},requests);
  try {
    await context.route('**/hindi-catalog.js',async route => {
      const content = await fs.readFile(path.join(root,'src/i18n/hindi-catalog.js'),'utf8');
      await route.fulfill({contentType:'text/javascript',body:content+'\nHATRI_HINDI_CATALOG.steps = {};' });
    });
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#langBtn').click();
    await page.locator('#rq').fill('gajar halwa');
    await page.locator('#results [data-recipe="Gajar%20Halwa"] summary').first().click();
    await page.locator('#dtray [data-translation-fallback]').waitFor({state:'visible'});
    const method = page.locator('#dtray .steps ol');
    assert.match(await method.textContent(),/Peel and grate the carrots/);
    assert.equal(await method.locator('li').first().getAttribute('lang'),'en');
    assert.ok(requests.every(request => !request.includes('Peel and grate the carrots')));
  } finally { await context.close(); }
});

test('large green chillies keep their own pantry and cart identity in English and offline Hindi', async () => {
  const {page, context} = await open();
  try {
    await context.route(translationPattern, route => route.abort());
    await page.evaluate(() => {
      have.gchilli = 1;
      delete have.bigchilli;
    });
    await page.locator('#rq').fill('Mirchi Vada');
    await page.locator('#results [data-recipe="Mirchi%20Vada"] > summary').click();
    const ingredient = page.locator('#dtray .recipe-ingredient-list li').filter({
      has: page.locator('[data-oi="bigchilli"]'),
    });
    await ingredient.waitFor();
    assert.match(await ingredient.textContent(), /4 large mild green chillies/);
    assert.equal(await page.evaluate(() => {
      const recipe = MEALS.find(dish => dish[0] === 'Mirchi Vada');
      return dishState(recipe).x.includes('bigchilli') && !recipeRequiredIds(recipe).includes('gchilli');
    }), true);
    await page.locator('#dish-detail-close').click();
    await page.locator('#langBtn').click();
    await page.locator('#results [data-recipe="Mirchi%20Vada"] > summary').click();
    await page.waitForFunction(() => document.querySelector('#dtray [data-oi="bigchilli"]')
      ?.closest('li').textContent.includes('4 बड़ी कम तीखी हरी मिर्च'));
    await ingredient.locator("[data-oi=bigchilli]").click();
    assert.equal(await ingredient.locator("[data-oi=bigchilli]").getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => {
      delete have.gchilli;
      have.bigchilli = 1;
      renderDishDetails();
    });
    assert.equal(await page.locator('#dtray .recipe-ingredient-list li').first()
      .locator('.recipe-ingredient-mark.available').count(), 1);
  } finally { await context.close(); }
});

test('live pantry labels and elapsed soak time agree with recipe suggestions', async () => {
  const {page,context}=await open();
  try {
    await page.locator('#rq').fill('Paan Kulfi');
    await page.locator('#results summary[data-open-dish]').first().click();
    assert.match(await page.locator('#dtray .recipe-ingredient-list li').allTextContents().then(labels=>labels.join(' ')),/paan leaves.*gulkand/i);
    assert.equal(await page.locator('#dtray .recipe-ingredient-list .shop-item').count(),4,
      'individual missing pantry ingredients can be added through their orange cart icons');
    await page.locator('#dish-detail-close').click();
    await page.locator('#rq').fill('Moong Dal Chilla');
    // Compact search cards render their elapsed time in the visible metadata row.
    // The former photo-overlay .tm badge is intentionally absent on these cards.
    const chilla=page.locator('#results [data-recipe="Moong%20Dal%20Chilla"]');
    const elapsed=chilla.locator('summary .dish-card-meta > span').first();
    await elapsed.waitFor({state:'visible'});
    assert.match(await elapsed.textContent(),/142 min/);
    assert.equal(await chilla.locator('summary .ti .tm').count(),0,
      'compact search cards avoid duplicate time overlays');
    await page.locator('#rq').fill('');
    await page.locator('.suggestions-actions [data-mf-open]').click();
    await page.locator('#moreFiltersDialog [data-mf-option="t|t2"]').click();
    await page.locator('#moreFiltersDialog [data-mf-apply]').click();
    await page.locator('#rq').fill('Moong Dal Chilla');
    assert.equal(await page.locator('#results [data-recipe="Moong%20Dal%20Chilla"]').count(),0);
  } finally { await context.close(); }
});

// The shared open() helper always seeds a completed account choice. Start
// without that helper so storage denial applies before the very first paint.
async function openWithoutLocalStorage(initialChoice=null){
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
    await mockGoogleTranslate(context);
    await context.addInitScript(choice=>{
      Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Unavailable','SecurityError');}});
      const key='hatri-welcome-v1';
      if(choice && !sessionStorage.getItem(key))sessionStorage.setItem(key,choice);
      window.__initialWelcomeChoice=sessionStorage.getItem(key);
    },initialChoice);
    const page=await context.newPage();
    page.setDefaultTimeout(15_000);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.MFREADY===true && !!document.querySelector('#results .meal-sets'));
    await page.locator('#startupLoader').waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>{try{void window.localStorage;return false}catch(e){return e.name==='SecurityError'}}),true);
    assert.equal(await page.evaluate(()=>window.__initialWelcomeChoice),initialChoice);
    return {page,context};
  } catch(error){await context.close();throw error}
}

test('a returning session keeps the planner accessible when local storage is denied',async()=>{
  const {page,context}=await openWithoutLocalStorage('account');
  try {
    assert.equal(await page.locator('#hatriWelcome').isVisible(),false);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('hatri-welcome-v1')),'account');
    await page.locator('.tabbar [data-view="table"]').click();
    await page.locator('#table-list .table-empty').waitFor({state:'visible'});
  } finally {await context.close();}
});

test('the planner starts when browser storage is denied', async () => {
  const {page,context}=await openWithoutLocalStorage();
  try {
    const welcome=page.locator('#hatriWelcome');
    await welcome.waitFor({state:'visible'});
    const guest=welcome.locator('#hatriWelcomeGuest');
    assert.equal(await guest.isEnabled(),true,'guest remains available without localStorage or Firebase');
    await guest.click();
    await welcome.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('hatri-welcome-v1')),'guest');
    await page.locator('.tabbar [data-view="table"]').click();
    await page.locator('#table-list .table-empty').waitFor({state:'visible'});
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.MFREADY===true);
    assert.equal(await page.evaluate(()=>window.__initialWelcomeChoice),'guest','reload starts with the real guest choice');
    await page.locator('#startupLoader').waitFor({state:'hidden'});
    await page.locator('.tabbar [data-view="table"]').click();
    await page.locator('#table-list .table-empty').waitFor({state:'visible'});
    assert.equal(await welcome.isVisible(),false,'session fallback preserves guest entry on reload');
  } finally { await context.close(); }
});

test('Google login package shares the runtime translator', async () => {
  const {page, context} = await open({width: 1366, height: 844});
  try {
    await page.goto(url + 'tests/fixtures/legacy-app/index.html', {waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => !!globalThis.HatriTranslation && window.MFREADY === true);
    await page.evaluate(() => {
      setLang('hi');
      const mark = document.createElement('p');
      mark.id = 'region-probe';
      mark.textContent = 'Pahadi';
      document.body.append(mark);
    });
    await page.waitForFunction(() => document.querySelector('#region-probe').textContent === 'पहाड़ी');
  } finally { await context.close(); }
});

test('search appears immediately and respects active region, time and diet', async () => {
  const {page, context} = await open();
  await page.locator('#rq').fill('gajar halwa');
  assert.equal(await page.locator('body').evaluate(el => el.classList.contains('searching')), true);
  assert.equal(await page.locator('#pantrySlides').evaluate(el => getComputedStyle(el).display), 'none');
  assert.equal(await page.locator('.hero').isVisible(), false);
  assert.ok(await page.locator('#results').innerText().then(t => t.includes('Gajar Halwa')));
  await page.evaluate(() => {
    Object.keys(TS).forEach(k => delete TS[k]); TS.t1 = 1;
    renderResults();
  });
  assert.ok(!(await page.locator('#results').innerText()).includes('Gajar Halwa'));
  await page.evaluate(() => {
    Object.keys(TS).forEach(k => delete TS[k]);
    Object.keys(RS).forEach(k => delete RS[k]); RS.Punjabi = 1;
    document.querySelector('#rq').value = 'pesto'; renderResults();
  });
  assert.equal(await page.locator('#results details.tile').count(), 0);
  await page.evaluate(() => { Object.keys(RS).forEach(k => delete RS[k]); renderResults(); });
  assert.ok(await page.locator('#results details.tile').count() >= 1);
  await context.close();
});

test('an unrestricted time filter remains unrestricted across reload; individual suggestions render in batches', async () => {
  const {page, context} = await open();
  await page.evaluate(() => { Object.keys(TS).forEach(key => delete TS[key]); syncT(); saveF(); });
  assert.equal(await page.evaluate(() => Object.keys(TS).length), 0);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.MFREADY === true);
  assert.equal(await page.evaluate(() => Object.keys(TS).length), 0);
  await page.evaluate(() => { sel = {all:1}; renderResults(); });
  const batch=await page.evaluate(()=>DISH_BATCH);
  assert.equal(await page.locator('#results .suggestion-block > .tgrid > details.tile').count(),batch);
  await page.locator('#rq').fill('a');
  assert.equal(await page.locator('#results details.tile').count(),batch);
  await context.close();
});

test('saved heaviness selections do not restrict recipes or appear in filters or recipe cards', async () => {
  const {page, context} = await open();
  try {
    const filters = {
      r: { 'North Indian': 1 }, o: { Festive: 1 }, t: { t3: 1 },
      seasonal: true, winter: true,
    };
    await page.evaluate(filters => {
      localStorage.setItem('rr-filters-v2', JSON.stringify({ ...filters, h: { Light: 1 } }));
    }, filters);
    await page.reload({waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => window.MFREADY === true);

    const more = page.locator('[data-mf-open]');
    assert.equal(await more.locator('.mf-count').innerText(), '3');
    await more.click();
    const dialog = page.locator('#moreFiltersDialog');
    assert.deepEqual(await dialog.locator('h3').allTextContents(), ['Sort by', 'Time I have (prep + cook)', 'Region', 'Occasion']);
    assert.equal(await dialog.locator('[data-mf-option="t|t3"]').getAttribute('aria-pressed'), 'true');
    await dialog.locator('[data-mf-apply]').click();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('rr-filters-v2'))), filters);

    await page.locator('#rq').fill('shahi paneer');
    const recipe = page.locator('#results details.tile').filter({ hasText: 'Shahi Paneer' }).first();
    assert.equal(await recipe.isVisible(), true);
    assert.doesNotMatch(await recipe.textContent(), /🪶 Light|⚖️ Medium|🔥 Heavy/);
  } finally {
    await context.close();
  }
});

test('veg pantry excludes chicken stock; recipe guidance is corrected', async () => {
  const {page, context} = await open();
  await page.evaluate(() => {
    pantryTab = CATS.findIndex(c => c[0] === 'Oil, Ghee & Masala'); renderPantrySlides();
  });
  assert.equal(await page.locator('#pantrySlides [data-i="chickenstock"]').count(), 0);
  await page.locator('#rq').fill('gajar halwa');
  const text = await page.locator('#results').textContent();
  assert.ok(text.includes('Sugar'));
  assert.ok(text.includes('Simmer the grated carrots in milk'));
  assert.ok(!text.includes('Roast carrot, milk, sugar'));
  await context.close();
});

test('recipe details cover the entire live catalog and render measured methods in search', async () => {
  const {page, context} = await open(undefined, {serviceWorkers: 'block'});
  try {
    const audit = await page.evaluate(() => {
      const dishes = new Set(MEALS.map(recipe => recipe[0]));
      const overrides = Object.entries(HATRI_RECIPE_DETAILS);
      const missing = [], invalid = [];
      const panel = document.createElement("div");
      for (const language of ["en", "hi"]) {
        LANG = language;
        for (const recipe of MEALS) {
          const [n, v, , c, , ing, , , oc] = recipe;
          panel.innerHTML = recipePanel({n, v, c, ing, oc});
          if (![...panel.querySelectorAll(".steps ol li")].some(li => li.textContent.trim())) missing.push([n, language]);
          if (!panel.querySelector(".steps ul li")) invalid.push([n, language, "ingredients"]);
          if (panel.innerHTML.includes("undefined")) invalid.push([n, language, "undefined"]);
        }
      }
      LANG = "en";
      return {
        total: dishes.size,
        measured: [...dishes].filter(name => HATRI_RECIPE_DETAILS[name] || MEASURED_RECIPES[name]).length,
        missing,
        invalid,
        orphaned: overrides.filter(([name, data]) => !dishes.has(name) || data.serves < 1 ||
          data.amounts.en.length < 2 || (data.steps && data.steps.en.length < 3)).map(([name]) => name),
      };
    });
    assert.ok(audit.total >= 887);
    assert.equal(audit.measured, audit.total);
    assert.deepEqual(audit.missing, []);
    assert.deepEqual(audit.invalid, []);
    assert.deepEqual(audit.orphaned, []);

    await page.locator('#rq').fill('gobi pakora');
    const recipe = page.locator('#results .steps').first();
    await expectRecipe(recipe, false);
    await page.locator('#results details.tile > summary').first().click();
    await page.locator('#dtray [data-recipe-language="hi"]').click();
    await page.waitForFunction(() => document.querySelector('#dtray .steps ul').textContent.includes('फूलगोभी') &&
      /\p{Script=Devanagari}/u.test(document.querySelector('#dtray .steps ol').textContent));
    await expectRecipe(page.locator('#dtray .steps'), true);
    assert.equal(await page.locator('#dtray .steps ol').locator('..').getAttribute('lang'), 'hi');
    await page.locator('#dish-detail-close').click();
    await page.locator('#rq').fill('gajar halwa');
    await page.locator('#results details.tile > summary').first().click();
    await page.waitForFunction(() => document.querySelector('#dtray .steps ul').textContent.includes('500 ग्राम गाजर'));

    async function expectRecipe(recipe, hindi) {
      if (hindi) {
        assert.match(await recipe.textContent(), /फूलगोभी/);
        assert.doesNotMatch(await recipe.textContent(), /Blanch the florets/);
      } else {
        assert.match(await recipe.textContent(), /250 g small cauliflower florets/);
        assert.match(await recipe.textContent(), /170–175°C/);
      }
      assert.equal(await recipe.locator("ol li").count(), 3);
    }
  } finally {
    await context.close();
  }
});

test('whole meals show themed six-, five- and four-dish sets and clearly separate the ready subset', {timeout:90_000}, async () => {
  for (const width of [320, 1024]) {
    const {page, context} = await open({width, height: 844});
    try {
      await page.evaluate(() => setView('recipes'));
      const section = page.locator('#results .meal-sets');
      const cards = section.locator('details.mtile');
      await section.locator('summary img').first().waitFor();
      const total = await page.evaluate(() => Object.keys(MEALK).length);
      assert.ok(total >= 25);
      assert.equal(await cards.count(), total,'do not cap the rendered complete meal list');
      assert.equal(await section.getAttribute('data-total-meals'),String(total));
      assert.equal(await section.locator(':scope > h2, .meal-sizes, .meal-summary, .meal-size-group > h3, .meal-size-group > p').count(),0,'no introductory meal summary or size headings');
      const sizes=await page.evaluate(() => [6,5,4].map(n=>Object.values(MEALK).filter(m=>m.items.length===n).length));
      assert.equal(sizes.reduce((sum,n)=>sum+n,0),total);
      assert.ok(sizes[0]>=25,'six-dish suggestions remain available first');
      assert.ok(sizes[1]>0&&sizes[2]>0,'exhausted rice and curd courses fall back to five and four dishes');
      assert.deepEqual(await section.locator('.meal-size-group').evaluateAll(groups=>groups.map(group=>Number(group.dataset.mealSize))),[6,5,4]);
      for (const [i,n] of [6,5,4].entries()) {
        assert.equal(await section.locator(`[data-meal-size="${n}"] details.mtile`).count(),sizes[i]);
      }
      const ready=await page.evaluate(() => Object.values(MEALK).filter(meal=>meal.miss.length===0).length);
      assert.equal(await section.locator('.meal-ready').count(),ready);
      assert.equal(await section.locator('.meal-size-group [id="group-meal-meals-you-can-cook-right-now"] details.mtile').count(),ready);
      const audit = await page.evaluate(() => Object.values(MEALK).every(({items,theme}) =>
        items.length >= 4 && items.length <= 6 && new Set(items.map(d => d.n)).size === items.length &&
        items.slice(0, 2).every(d => mealTheme(d) === theme && course(d.n) === 'Main') &&
        course(items[2].n) === 'Bread' && course(items[items.length-1].n) === 'Sweet' &&
        (items.length === 6 ? mealRole(items[3]) === 'Rice' && mealRole(items[4]) === 'Curd' :
         items.length === 5 ? mealRole(items[3]) === 'Curd' : true)));
      assert.equal(audit, true);
      const allDishKeys = await page.evaluate(() => Object.values(MEALK).flatMap(meal =>
        meal.items.concat(meal.salad || []).map(dish => mealDishKey(dish.n))));
      assert.equal(new Set(allDishKeys).size, allDishKeys.length);
      const grid = cards.first().locator('summary .mos');
      const photos = grid.locator('.mc img');
      assert.equal(await photos.count(), 6);
      await grid.scrollIntoViewIfNeeded();
      await photos.evaluateAll(images => Promise.all(images.map(image => image.decode())));
      assert.equal(new Set(await grid.locator('.meal-caption').allTextContents()).size, 6);
      assert.equal(await grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 3);
      await cards.first().locator('summary').first().click();
      const tray = page.locator('#mealTray');
      assert.equal(await tray.isVisible(),true);
      assert.equal(await cards.first().evaluate(card => card.open),false,'meal stays collapsed in Suggestions');
      const dishes = tray.locator('.mbody details.tile');
      await dishes.first().waitFor();
      assert.equal(await dishes.count(), 6);
      assert.equal(await tray.locator('#meal-tray-close').evaluate(button => {
        const rect = button.getBoundingClientRect();
        const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return target === button || button.contains(target);
      }), true, 'recipe bookmark buttons must not overlap the meal tray close button');
      await tray.locator('#meal-tray-close').click();
      assert.equal(await tray.isVisible(),false);
      await page.locator('#results [data-mf-open]').click();
      await page.locator('[data-mf-option="r|Punjabi"]').click();
      await page.locator('[data-mf-apply]').click();
      assert.equal(await section.locator(':scope > h2, .meal-sizes, .meal-summary, .meal-size-group > h3, .meal-size-group > p').count(),0);
      assert.equal(await page.locator('#results [data-mf-open]').count(),1);
    } finally {
      await context.close();
    }
  }
});

test('meal tray closes without moving Suggestions and does not turn Table into an opener', async () => {
  const {page, context} = await open({width:390,height:844},{isMobile:true,hasTouch:true});
  try {
    assert.equal(await page.locator('[data-decide],[data-closepick],#pick,.fab:not(.shuffle-fab)').count(),0,'Decide for me has no visible entry point');
    assert.equal(await page.locator('.shuffle-fab[data-shuffle]').count(),1,'the floating shuffle dice is a separate control');
    const meal=page.locator('#results details.mtile').first();
    await meal.locator('summary').scrollIntoViewIfNeeded();
    const before=await page.evaluate(()=>window.scrollY);
    const summary=meal.locator('summary').first();
    await summary.tap();
    const tray=page.locator('#mealTray');
    assert.equal(await tray.isVisible(),true);
    assert.equal(await meal.evaluate(el=>el.open),false);
    assert.equal(await tray.locator('.mbody details.tile').count(),6);
    await page.keyboard.press('Escape');
    assert.equal(await tray.isVisible(),false);
    assert.equal(await page.evaluate(()=>window.scrollY),before);
    assert.equal(await summary.evaluate(el=>document.activeElement===el),true,'close restores card focus');
    await summary.tap();
    const addMeal=tray.locator('[data-addm]');
    if(await addMeal.count()){
      await addMeal.tap();
      assert.equal(await tray.isVisible(),true,'cart actions keep the meal tray open');
      assert.match(await tray.locator('[data-addm]').innerText(),/Added|Add meal to cart/);
    }
    await tray.locator('#meal-tray-close').tap();
    assert.equal(await tray.isVisible(),false);
    await meal.locator('summary .table-add').tap();
    assert.equal(await tray.isVisible(),false,'Table selection must not open the tray');
    assert.equal(await meal.evaluate(el=>el.open),false);
    assert.equal(await page.locator('#tbadge').innerText(),'1');
  } finally {await context.close()}
});

test('meal photos and expanded dishes work without a photo index on mobile', async () => {
  const context = await browser.newContext({viewport:{width:390,height:844}});
  await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
    await context.route('**/images/photos.json', route => route.fulfill({status:503,body:'Unavailable'}));
    const page = await context.newPage();
    await page.goto(url, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.MFREADY === true);
    await page.evaluate(() => setView('recipes'));
    const meal = page.locator('#results .mtile').first();
    const photos = meal.locator('summary .mc img');
    assert.equal(await photos.count(), 6);
    await photos.evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await meal.locator('summary').first().click();
    const firstDish = page.locator('#mealTray .mbody details.tile > summary').first();
    await firstDish.click();
    await page.locator('#dtray[open] .dt-photo img').evaluate(image => image.decode());
    assert.ok(await page.locator('#dtray .steps ol li').count() > 0);
    await page.locator('#dish-detail-close').click();
    assert.equal(await page.locator('#mealTray').isVisible(),true,'closing recipe returns to its meal tray');
  } finally { await context.close(); }
});

test('meal photos are visible on first render with all full-size photos blocked', async () => {
  const context = await browser.newContext({viewport:{width:390,height:844}, serviceWorkers:'block'});
  await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
    const isPreviewAtlas = url =>
      /\/images\/meal-previews(?:-north-india)?\.webp$/.test(url.pathname);
    await context.route(url => /\.(webp|png)$/i.test(url.pathname) &&
      !isPreviewAtlas(url), route => route.abort());
    const page = await context.newPage();
    const previewResponse = page.waitForResponse(response => isPreviewAtlas(new URL(response.url())));
    await page.goto(url, {waitUntil:'domcontentloaded'});
    const cells = page.locator('#results .mtile').first().locator('summary .mc');
    await cells.first().waitFor();
    assert.equal(await cells.count(), 6);
    assert.equal((await previewResponse).ok(), true);
    const previews = await cells.evaluateAll(async elements => {
      const svgCells = elements.filter(el => el.querySelector('.meal-preview image'));
      if (svgCells.length!==elements.length) return false;
      return (await Promise.all(svgCells.map(async el => {
        const filename = new URL(el.querySelector('img').src).pathname.split('/').pop();
        const info=mealPreviewInfo('images/'+filename);
        if(!info)return false;
        const source=new Image();
        const href=el.querySelector('.meal-preview image').getAttribute('href');
        if(href!==info.asset)return false;
        source.src=href;await source.decode();
        const box=el.querySelector('.meal-preview').viewBox.baseVal;
        return box.width===72&&box.height===72&&box.x===(info.index%info.columns)*72&&
          box.y===Math.floor(info.index/info.columns)*72&&box.x+box.width<=source.naturalWidth&&box.y+box.height<=source.naturalHeight;
      }))).every(Boolean);
    });
    assert.equal(previews, true);
    assert.ok(await cells.evaluateAll(elements => elements.every(cell =>
      getComputedStyle(cell,'::before').content.includes(cell.dataset.mealFallback))));
  } finally { await context.close(); }
});

test('a visible meal photo recovers from an interrupted request while still online', async () => {
  const context = await browser.newContext({viewport:{width:390,height:844}, serviceWorkers:'block'});
  await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
    const page = await context.newPage();
    await page.goto(url, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.MFREADY === true);
    const photo = page.locator('#results .mtile summary .mc img').first();
    const target = new URL(await photo.getAttribute('src'), url);
    target.searchParams.set('recovery-test', '1');
    let requests = 0;
    await page.route(url => url.pathname === target.pathname && url.searchParams.has('recovery-test'), route => ++requests === 1 ? route.abort() : route.continue());
    await photo.scrollIntoViewIfNeeded();
    await photo.evaluate((img, src) => { img.src = src; }, target.href);
    await page.waitForFunction(src => {
      const img = document.querySelector('#results .mtile summary .mc img');
      const retry = new URL(src);
      retry.searchParams.set('photo-retry', '1');
      return img.src === retry.href && img.complete && img.naturalWidth > 0 && !img.hidden;
    }, target.href);
    assert.equal(requests, 2);
  } finally { await context.close(); }
});

test('every live recipe has a decodable full-size dish photo', {timeout: 60_000}, async () => {
  const {page, context} = await open();
  try {
    await page.waitForFunction(() => Object.keys(IMG).length > 0);
    const audit = await page.evaluate(async () => {
      const missing = [];
      const invalid = [];
      const files = new Map();
      for (const [name] of MEALS) {
        const photo = IMG[pslug(name)];
        if (photo) files.set(photoSrc(photo), name);
        else missing.push(name);
      }
      const entries = [...files];
      for (let batch = 0; batch < entries.length; batch += 24) {
        await Promise.all(entries.slice(batch, batch + 24).map(async ([src, name]) => {
          const photo = new Image();
          photo.src = src;
          try {
            await photo.decode();
            if (Math.min(photo.naturalWidth, photo.naturalHeight) < 300) {
              invalid.push([name, src, `${photo.naturalWidth}×${photo.naturalHeight}`]);
            }
          } catch {
            invalid.push([name, src, 'could not decode']);
          }
        }));
      }
      return {missing: [...new Set(missing)], invalid, photoCount: files.size};
    });
    assert.deepEqual(audit.missing, []);
    assert.deepEqual(audit.invalid, []);
    assert.ok(audit.photoCount > 0);
  } finally {
    await context.close();
  }
});

test('Dahi ke Kebab uses its updated full-resolution photo in search and recipe details', async () => {
  const {page, context} = await open();
  try {
    await page.waitForFunction(() => IMG['dahi-ke-kebab']);
    await page.locator('#rq').fill('dahi ke kebab');
    const photo = page.locator('#results [data-recipe="Dahi%20ke%20Kebab"] > summary img');
    await photo.evaluate(img => img.decode());
    const source = await photo.getAttribute('src');
    assert.match(source, /^images\/dahi-ke-kebab[.]webp[?]v=\d+$/);
    await photo.click();
    const detail = page.locator('#dtray[open] .dt-photo img');
    const displayed = await detail.evaluate(async img => {
      await img.decode();
      return {width: img.naturalWidth, height: img.naturalHeight, fit: getComputedStyle(img).objectFit};
    });
    assert.equal(await detail.getAttribute('src'), source);
    assert.ok(displayed.width >= 800);
    assert.equal(displayed.height, displayed.width);
    assert.equal(displayed.fit, 'contain');
  } finally {
    await context.close();
  }
});

test('a failed recipe photo falls back on the recipe card and in the detail dialog', async () => {
  const {page, context} = await open();
  try {
    await page.waitForFunction(() => IMG['bhindi-masala']);
    await page.evaluate(() => { IMG['bhindi-masala'] = 'images/audit-missing-bhindi-masala.webp'; });
    await page.locator('#rq').fill('bhindi masala');
    const card = page.locator('#results [data-recipe="Bhindi%20Masala"] > summary');
    const thumbnail = card.locator('img');
    await card.scrollIntoViewIfNeeded();
    await card.locator('.recipe-photo-fallback').waitFor();
    assert.equal(await thumbnail.getAttribute('hidden'), '');
    await card.click();
    const dialog = page.locator('#dtray[open]');
    await dialog.locator('.dt-photo .recipe-photo-fallback').waitFor();
    assert.equal(await dialog.locator('.dt-photo img').getAttribute('hidden'), '');
    assert.equal(await dialog.locator('#dish-title').innerText(), 'Bhindi Masala');
  } finally {
    await context.close();
  }
});

test('dish photo and text open the same full recipe on mobile and desktop', async () => {
  for (const width of [390, 1366]) {
    const {page, context} = await open({width, height: 844});
    try {
      await page.locator('#rq').fill('gobi pakora');
      const summary = page.locator('#results details.tile[data-recipe="Gobi%20Pakora"] > summary');
      const thumbnail = summary.locator('img');
      await thumbnail.scrollIntoViewIfNeeded();
      await thumbnail.evaluate(img => img.decode());
      const thumbWidth = (await thumbnail.boundingBox()).width;
      const modal = page.getByRole('dialog', {name: 'Gobi Pakora'});

      async function details() {
        assert.equal(await page.locator('dialog[open]').count(), 1);
        assert.equal(await modal.isVisible(), true);
        const image = modal.locator('.dt-photo img');
        await image.evaluate(img => img.decode());
        assert.equal(await image.getAttribute('src'), await thumbnail.getAttribute('src'));
        assert.ok((await image.boundingBox()).width > thumbWidth);
        assert.match(await modal.locator('.meta').textContent(), /Prep \d+ min.*Cook \d+ min/);
        assert.equal(await modal.locator('details.steps').getAttribute('open'), '');
        assert.match(await modal.locator('.steps ul').innerText(), /250 g small cauliflower florets/);
        assert.match(await modal.locator('.steps ol').innerText(), /170–175°C/);
        return modal.locator('.dt-b').textContent();
      }

      await thumbnail.click();
      const fromPhoto = await details();
      await modal.getByRole('button', {name: 'Close recipe'}).click();
      await modal.waitFor({state: 'hidden'});
      await summary.locator('.tx b').click();
      assert.equal(await details(), fromPhoto);
      const ingredient = modal.locator('.recipe-ingredient-list .shop-item').first();
      await ingredient.click();
      assert.equal(await ingredient.getAttribute('aria-pressed'), 'true');
      assert.equal(await modal.isVisible(), true);
      await page.keyboard.press('Escape');
      await modal.waitFor({state: 'hidden'});
      assert.equal(await summary.evaluate(el => el === document.activeElement), true);
      await summary.press('Enter');
      await details();
    } finally {
      await context.close();
    }
  }
});

test('offline service worker installs and controls subsequent navigation', async () => {
  // Source installation is still checked online. The production offline
  // contract belongs to the deployable build: its closed account bundle is
  // deliberately different from the development-only remote ESM graph.
  const source=await open(undefined,{serviceWorkers:'allow'});
  try {
    await source.page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated',null,{timeout:20_000});
    const installed=await source.page.evaluate(async()=>{
      const keys=await caches.keys(),name=keys.find(k=>k.startsWith('hatri-v'));
      if(!name)return false;
      const cache=await caches.open(name);
      return !!(await cache.match(new URL('index.html',location.href).href,{ignoreVary:true}))?.ok;
    });
    assert.equal(installed,true,'source worker installs its own HTML');
  }finally{await source.context.close();}
  // Use a fresh origin and disk-backed profile for the published offline
  // state test, with the same build used in the Pages deployment.
  const engine=process.env.HATRI_BROWSER==='webkit'?webkit:chromium;
  const device=process.env.HATRI_BROWSER==='webkit'?devices['iPhone 13']:devices['Pixel 7'];
  const originalStage=stagedSite;
  let profile,tempStage,context,page,releaseServer,shutdown;
  const stopOrigin=()=>shutdown??=new Promise((resolve,reject)=>{
    if(!releaseServer?.listening){resolve();return;}
    releaseServer.close(error=>error?reject(error):resolve());
    releaseServer.closeAllConnections();
  });
  try {
    if(!stagedSite){
      tempStage=await fs.mkdtemp(path.join(os.tmpdir(),'hatri-offline-stage-'));
      const result=spawnSync(process.execPath,[path.join(root,'scripts/stage-site.cjs'),tempStage],{cwd:root,encoding:'utf8'});
      assert.ifError(result.error);assert.equal(result.status,0,result.stderr);
      stagedSite=tempStage;
    }
    profile=await fs.mkdtemp(path.join(os.tmpdir(),'hatri-offline-state-'));
    const serve=server.listeners('request')[0];
    // Match Cloudflare's canonical HTML redirect, which the previous local
    // test server did not reproduce. Exercise real browser CacheStorage.
    releaseServer=http.createServer((req,res)=>{
      if(new URL(req.url,'http://localhost').pathname===releasePrefix+'index.html'){
        res.writeHead(302,{Location:releasePrefix,'Cache-Control':'no-store'});res.end();return;
      }
      return serve(req,res);
    });
    await new Promise((resolve,reject)=>{releaseServer.once('error',reject);releaseServer.listen(0,'127.0.0.1',resolve);});
    const releaseOrigin='http://127.0.0.1:'+releaseServer.address().port;
    context=await engine.launchPersistentContext(profile,{...device,reducedMotion:'reduce',headless:true,serviceWorkers:'allow',executablePath:process.env.HATRI_BROWSER_PATH||undefined});
    await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
    page=context.pages()[0]||await context.newPage();
    page.setDefaultTimeout(15_000);
    await page.goto(new URL(releasePrefix,releaseOrigin).href,{waitUntil:'load'});
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated'&&window.MFREADY===true&&typeof window.HatriLoadReels==='function',null,{timeout:20_000,polling:100});
    const cachedRedirect=await page.evaluate(async()=>{
      const name=(await caches.keys()).find(k=>k.startsWith('hatri-v'));
      const saved=await (await caches.open(name)).match(new URL('index.html',location.href).href,{ignoreVary:true});
      return saved?.redirected===true;
    });
    assert.equal(cachedRedirect,true,'test must reproduce the cached followed redirect');
    await page.goto(new URL(releasePrefix+'index.html',releaseOrigin).href,{waitUntil:'load',timeout:20_000});
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated'&&window.MFREADY===true,null,{timeout:20_000,polling:100});
    await page.goto(new URL(releasePrefix,releaseOrigin).href,{waitUntil:'load',timeout:20_000});
    await page.reload({waitUntil:'load',timeout:20_000});
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated'&&window.MFREADY===true&&typeof window.HatriPreferences==='object'&&typeof window.HatriLoadReels==='function',null,{timeout:20_000,polling:100});
    assert.equal(await page.locator('script[type="module"][src]').count(),0,'offline test uses closed published boot bundle');
    await page.evaluate(() => {
      have={carrot:1};cart={milk:2};tableSelections=normalizeTableSelections([{kind:'dish',name:'Gajar Halwa'}]);
      save();
    });
    const savedBeforeOffline = await page.evaluate(() => JSON.parse(localStorage.getItem(LS)));
    assert.equal(savedBeforeOffline.have.carrot,1,'pantry saved before disconnect');
    assert.equal(savedBeforeOffline.cart.milk,2,'cart saved before disconnect');
    assert.equal(savedBeforeOffline.tableSelections[0].name,'Gajar Halwa');
    assert.ok(savedBeforeOffline.tableSelections[0].tableEntryId);
    const spriteURL = await page.locator('#results .meal-preview image').first().getAttribute('href');
    const onlineImage = await page.evaluate(async source => {
      const img = new Image();
      img.src = source;
      await img.decode();
      return img.naturalWidth;
    }, spriteURL);
    assert.ok(onlineImage > 0, 'preview image decodes while online');
    const failedScripts = [],pageErrors=[];
    page.on('requestfailed',request=>{
      if (/\.(?:js|webmanifest)(?:\?|$)/.test(request.url())) failedScripts.push(request.url() + ': ' + request.failure()?.errorText);
    });
    page.on('pageerror',error=>pageErrors.push(error.message));
    // Finish the online navigation before disconnecting. An app-ready flag
    // alone does not mean WebKit's module/resource loader has settled.
    await page.waitForLoadState('load',{timeout:20_000});
    await stopOrigin();
    const probe=new URL('/offline-state-origin-probe-'+Date.now(),releaseOrigin).href;
    await assert.rejects(fetch(probe,{cache:'no-store'}),'published origin listener is closed');
    const unreachable=await page.evaluate(async source=>{try{await fetch(source,{cache:'no-store'});return false;}catch{return true;}},probe);
    assert.equal(unreachable,true,'browser confirms published origin outage');
    for (let reload=1;reload<=3;reload++) {
      failedScripts.length=0;
      pageErrors.length=0;
      let phase='navigation';
      try {
        const previousDocument = await page.evaluate(() => performance.timeOrigin);
        await page.reload({waitUntil:'commit', timeout:20_000});
        phase='service worker control';
        await page.waitForFunction(previous => performance.timeOrigin !== previous &&
          navigator.serviceWorker.controller?.state === 'activated', previousDocument, {timeout:10_000,polling:100});
        phase='application boot';
        // Timer polling is independent of WebKit's animation-frame scheduling.
        await page.waitForFunction(() => window.MFREADY === true && typeof window.HatriPreferences === 'object' && typeof window.HatriLoadReels === 'function', null, {timeout:20_000,polling:100});
        phase='state restoration';
        await page.waitForFunction(() => localStorage.getItem(LS) !== null, null, {timeout:10_000,polling:100});
        const restored = await page.evaluate(() => ({
          pantry:have.carrot,cart:cart.milk,table:tableSelections,
          saved:JSON.parse(localStorage.getItem(LS)),
        }));
        assert.equal(restored.pantry,1,'saved pantry is restored');
        assert.equal(restored.cart,2,'saved cart is restored');
        assert.deepEqual(restored.table,savedBeforeOffline.tableSelections,'Table selection is restored');
        assert.equal(restored.saved.have.carrot,savedBeforeOffline.have.carrot,'saved pantry remains intact');
        assert.equal(restored.saved.cart.milk,savedBeforeOffline.cart.milk,'saved cart remains intact');
        assert.deepEqual(restored.saved.tableSelections,savedBeforeOffline.tableSelections,'saved Table remains intact');
        // Do not cancel the preceding navigation's external modules/images
        // by starting another reload while its load event is still pending.
        phase='navigation settled';
        await page.waitForLoadState('load',{timeout:20_000});
        phase='offline photo fallback';
        const miss=await page.evaluate(async()=>{
          const source=new URL('images/hatri-offline-missing-probe.webp?v=1',location.href);
          const response=await fetch(source,{cache:'no-store'});
          return {status:response.status,cache:response.headers.get('cache-control'),size:(await response.arrayBuffer()).byteLength};
        });
        assert.deepEqual(miss,{status:503,cache:'no-store',size:0},'uncached photo returns a normal non-cacheable response');
        assert.deepEqual(pageErrors,[],'no uncaught application errors during offline reload');
        assert.deepEqual(failedScripts,[],'all published startup scripts remain available offline');
      } catch (error) {
        throw new Error(`Offline reload ${reload}/3 failed at ${phase}: ${error.message}; scripts: ${failedScripts.join('; ') || 'none'}; errors: ${pageErrors.join('; ') || 'none'}`,{cause:error});
      }
    }
    if (process.env.HATRI_BROWSER !== 'webkit') {
      // WebKit does not expose the installed preview sprite through page-level
      // CacheStorage matching after a forced origin outage, even when the
      // offline shell boots. Keep the cache-byte/decode assertion in Chromium;
      // WebKit still checks online decode and functioning offline navigation.
      const cached = await page.evaluate(async source => {
        const response = await caches.match(new URL(source, location.href).href);
        return {ok:!!response?.ok, type:response?.headers.get('content-type') || '', size:response ? (await response.arrayBuffer()).byteLength : 0};
      }, spriteURL);
      assert.equal(cached.ok, true, 'offline preview image is in service worker storage');
      assert.match(cached.type, /image\//);
      assert.ok(cached.size > 1000, 'offline preview image cache contains image data');
      await page.evaluate(source => {
        const preview = new Image();
        preview.id = 'offline-preview-probe';
        preview.src = source;
        document.body.append(preview);
      }, spriteURL);
      await page.waitForFunction(() => document.getElementById('offline-preview-probe').naturalWidth ===
        mealPreviewSize * mealPreviewColumns, null, {timeout:15_000});
    }
    await page.locator('#rq').fill('gobi pakora');
    assert.match(await page.locator('#results .steps').first().textContent(), /250 g small cauliflower florets/);
  } finally {
    try { await context?.close(); }
    finally {
      try{await stopOrigin();}
      finally{
        stagedSite=originalStage;
        if(profile)await fs.rm(profile,{recursive:true,force:true});
        if(tempStage)await fs.rm(tempStage,{recursive:true,force:true});
      }
    }
  }
});

test('the published mobile build loads its stylesheet and self-contained account bundle and boots offline', {
  skip: !stagedSite && 'Set HATRI_STAGED_SITE to the output of npm run build',
}, async () => {
  const device = process.env.HATRI_BROWSER === 'webkit' ? devices['iPhone 13'] : devices['Pixel 7'];
  // An installed PWA uses a persistent storage partition. Give the staged
  // release its own fresh, disk-backed profile AND origin; do not share an
  // ephemeral WebKit data store or the source-suite server's outage flag.
  const engine = process.env.HATRI_BROWSER === 'webkit' ? webkit : chromium;
  const profile = await fs.mkdtemp(path.join(os.tmpdir(),'hatri-release-'));
  const serveRelease = server.listeners('request')[0];
  const releaseServer = http.createServer((req,res) => {
    // Independent, app-free CacheStorage capability check, outside SW scope.
    if (req.url === '/browser-cache-probe') {
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});
      res.end('<!doctype html><title>Browser storage probe</title>');
      return;
    }
    return serveRelease(req,res);
  });
  let context, shutdown, offline = false;
  const stopOrigin = () => shutdown ??= new Promise((resolve,reject) => {
    if (!releaseServer.listening) { resolve(); return; }
    releaseServer.close(error => error ? reject(error) : resolve());
    releaseServer.closeAllConnections();
  });
  try {
    await new Promise((resolve,reject) => {
      releaseServer.once('error',reject);
      releaseServer.listen(0,'127.0.0.1',resolve);
    });
    const releaseOrigin = `http://127.0.0.1:${releaseServer.address().port}`;
    context = await engine.launchPersistentContext(profile,{
      ...device, headless:true, serviceWorkers:'allow',
      executablePath:process.env.HATRI_BROWSER_PATH || undefined,
    });
    await context.addInitScript(() => { try { localStorage.setItem('hatri-welcome-v1','account'); } catch {} });
    // Keep interception unchanged during both navigations. The font fixture
    // stops responding when offline, without changing browser routing state.
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
    await context.route('https://fonts.googleapis.com/css2?**', route => offline
      ? route.abort()
      : route.fulfill({contentType:'text/css',body:':root { --hatri-font-stylesheet: loaded; }'}));
    const page = context.pages()[0] || await context.newPage();
    // Playwright #41618: persistent WebKit CacheStorage could lose entries
    // on reload without any app code. Detect the engine defect separately.
    await page.goto(releaseOrigin + '/browser-cache-probe');
    await page.evaluate(async () => {
      const cache = await caches.open('hatri-browser-capability-probe');
      await cache.put('/browser-cache-value',new Response('persisted'));
    });
    await page.reload({waitUntil:'load'});
    const retained = await page.evaluate(async () => {
      const cache = await caches.open('hatri-browser-capability-probe');
      const entry = await cache.match('/browser-cache-value');
      const value = entry ? await entry.text() : null;
      await caches.delete('hatri-browser-capability-probe');
      return value;
    });
    assert.equal(retained,'persisted','browser CacheStorage must survive reload without Hatri code (Playwright #41618)');
    const failedScripts = [];
    const eagerGoogleScripts = [];
    page.on('request', request => {
      if (request.resourceType() === 'script' && new URL(request.url()).hostname === 'apis.google.com') eagerGoogleScripts.push(request.url());
    });
    page.on('requestfailed', request => {
      if (request.resourceType() === 'script') failedScripts.push(`${request.url()}: ${request.failure()?.errorText}`);
    });
    // The published account entry must finish evaluating without relying on
    // separate Firebase, activity, comments or Reels module requests.
    const accountPanel = page.locator('#rr-auth-panel');
    const waitForRelease = previousDocument => page.waitForFunction(
      previous => performance.timeOrigin !== previous && window.MFREADY === true &&
        navigator.serviceWorker.controller?.state === 'activated' &&
        typeof window.HatriLoadReels === 'function',
      previousDocument, {timeout:20_000, polling:100},
    );

    await page.goto(new URL(releasePrefix, releaseOrigin).href, {waitUntil:'load'});
    try {
      await waitForRelease(null);
    } catch (error) {
      const startup = await page.evaluate(async () => ({
        url:location.href, ready:window.MFREADY === true,
        accountBundle:typeof window.HatriLoadReels,
        controller:navigator.serviceWorker.controller?.state || null,
        registrations:(await navigator.serviceWorker.getRegistrations()).map(r=>({
          scope:r.scope, installing:r.installing?.state, waiting:r.waiting?.state, active:r.active?.state,
        })),
        caches:await caches.keys(),
      })).catch(() => ({unavailable:true}));
      throw new Error('Published ONLINE boot failed: ' + JSON.stringify(startup) +
        '; scripts: ' + (failedScripts.join('; ') || 'none') + '; ' + error.message,{cause:error});
    }
    await accountPanel.waitFor({state:'attached', timeout:15_000});
    assert.deepEqual(await page.locator('script#authScript[src]').evaluateAll(elements=>elements.map(el=>({src:el.getAttribute('src'),defer:el.defer,type:el.type}))), [{src:'./auth.js',defer:true,type:''}], 'published shell has one deferred classic account entry point');
    assert.equal(await page.locator('script[type="module"][src]').count(),0,'published shell must not invoke the external module loader');
    assert.equal(await page.locator('script[src="./auth.js"]').count(),1,'account bundle is loaded exactly once');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement)
      .getPropertyValue('--hatri-font-stylesheet').trim()), 'loaded', 'release policy permits the configured font stylesheet');
    assert.deepEqual(eagerGoogleScripts, [], 'guest startup must not initiate Google popup scripts');
    // Inspect the installed storage before the outage so a missing shell
    // cannot be mistaken for a navigation-only issue. Do not use the HTTP
    // cache as a substitute: the staged server still sends no-store.
    const installed = await page.evaluate(async () => {
      const keys = await caches.keys();
      const shell = keys.find(name => name.startsWith('hatri-v'));
      if (!shell) return {keys, missing:['versioned shell cache']};
      const cache = await caches.open(shell);
      const urls = [new URL('index.html',location.href).href,
        new URL('icons/hatri-wordmark.png',location.href).href,
        ...Array.from(document.querySelectorAll('script[src]'), script => script.src)
          .filter(src => new URL(src).origin === location.origin)];
      const missing = [];
      for (const asset of urls) {
        if (!(await cache.match(asset,{ignoreVary:true}))?.ok) missing.push(asset);
      }
      return {keys,missing};
    });
    assert.deepEqual(installed.missing, [], 'all startup scripts and HTML must be installed: ' + JSON.stringify(installed));
    // Exercise real persisted kitchen data in the exact published build,
    // not merely an empty guest boot. Record the normalized Table identity.
    const releaseState=await page.evaluate(()=>{
      have={carrot:1};cart={milk:2};
      tableSelections=normalizeTableSelections([{kind:'dish',name:'Gajar Halwa'}]);
      save();
      return JSON.parse(localStorage.getItem(LS));
    });
    assert.equal(releaseState.have.carrot,1);
    assert.equal(releaseState.cart.milk,2);
    assert.equal(releaseState.tableSelections[0].name,'Gajar Halwa');
    assert.ok(releaseState.tableSelections[0].tableEntryId);
    // Shut down the independent TCP listener and existing connections, not
    // just individual requests. Both browser and Node must prove the origin
    // is inaccessible. No Playwright offline toggle or test retries.
    offline = true;
    await stopOrigin();
    const probe = new URL('/offline-origin-probe-' + Date.now(),releaseOrigin).href;
    await assert.rejects(fetch(probe,{cache:'no-store'}), 'origin listener must be closed');
    const offlineProbe = await page.evaluate(async source => {
      try {
        await fetch(source, {cache:'no-store'});
        return false;
      } catch { return true; }
    },probe);
    assert.equal(offlineProbe,true,'origin must be unreachable before reload');
    for (let reload = 1; reload <= 3; reload++) {
      const previousDocument = await page.evaluate(() => performance.timeOrigin);
      failedScripts.length = 0;
      try {
        await page.reload({waitUntil:'commit', timeout:20_000});
        await waitForRelease(previousDocument);
        await page.waitForFunction(()=>document.querySelector('.nav .brand-wordmark')?.naturalWidth===400);
        await accountPanel.waitFor({state:'attached', timeout:15_000});
        // Let this navigation finish before initiating the next reload.
        // The origin stays disconnected; no retry or online recovery occurs.
        await page.waitForLoadState('load', {timeout:20_000});
        assert.deepEqual(failedScripts, [], 'no startup script may fail on offline reload');
        assert.deepEqual(eagerGoogleScripts, [], 'offline guest startup must not initiate Google popup scripts');
        const restored=await page.evaluate(()=>({pantry:have.carrot,cart:cart.milk,table:tableSelections,saved:JSON.parse(localStorage.getItem(LS))}));
        assert.equal(restored.pantry,1,'published offline pantry restored');
        assert.equal(restored.cart,2,'published offline cart restored');
        assert.deepEqual(restored.table,releaseState.tableSelections,'published offline Table restored');
        assert.equal(restored.saved.have.carrot,1);
        assert.equal(restored.saved.cart.milk,2);
        assert.deepEqual(restored.saved.tableSelections,releaseState.tableSelections);
        const miss=await page.evaluate(async()=>{
          const response=await fetch(new URL('images/hatri-offline-missing-probe.webp?v=1',location.href),{cache:'no-store'});
          return {status:response.status,cache:response.headers.get('cache-control'),size:(await response.arrayBuffer()).byteLength};
        });
        assert.deepEqual(miss,{status:503,cache:'no-store',size:0},'published worker handles missing offline photos without rejecting');
      } catch (error) {
        const state = await page.evaluate(async () => ({
          online:navigator.onLine, url:location.href,
          controller:navigator.serviceWorker.controller?.state,
          ready:window.MFREADY === true,
          accountBundle:typeof window.HatriLoadReels,
          caches:await caches.keys(),
        })).catch(() => ({unavailable:true}));
        console.error('Staged offline navigation diagnostics:', JSON.stringify({installed,state}));
        throw new Error(`Staged offline reload ${reload}/3 failed: ${error.message}; failed scripts: ${failedScripts.join('; ') || 'none reported'}`, {cause:error});
      }
    }
    assert.ok(await page.evaluate(async () => {
      const recipes = document.getElementById('reels-recipe-options');
      if (recipes.options.length) return false;
      await window.HatriLoadReels();
      return recipes.options.length > 0;
    }), 'Reels initializes lazily from the disconnected account bundle');
    assert.deepEqual(failedScripts, [], 'initializing Reels offline must not request an uncached module');
    await page.locator('#rq').fill('gajar halwa');
    assert.equal(await page.locator('#results details.tile[data-recipe="Gajar%20Halwa"]').count(), 1);
  } finally {
    try { await context?.close(); } finally {
      try { await stopOrigin(); } finally { await fs.rm(profile,{recursive:true,force:true}); }
    }
  }
});

test('closed browse cards render full recipe content only when opened', async () => {
  const {page, context} = await open();
  try {
    const recipe = page.locator('#results details.tile').first();
    assert.equal(await recipe.getAttribute('data-lazy-card'), '');
    assert.equal(await recipe.locator('.steps').count(), 0);
    await recipe.locator('summary').click();
    const dialog = page.locator('#dtray[open]');
    assert.ok(await dialog.locator('.steps ol li').count() > 0);
    await page.locator('#dish-detail-close').click();
    await recipe.evaluate(el => { el.open = true; });
    await page.waitForFunction(() => document.querySelector('#results details.tile[open] .steps ol li'));
    await page.evaluate(() => renderResults());
    assert.ok(await recipe.locator('.steps ol li').count() > 0);
  } finally { await context.close(); }
});

test('recipe tray has live pantry markers and no Google photo, reference or duplicate ingredient chips', async () => {
  const {page,context} = await open();
  try {
    await page.evaluate(() => {
      have = {cabbage:1,mustardseeds:1,turmeric:1};
      const recipe = MEALS.find(item => item[0] === 'Cabbage Sabzi');
      showDishDetails(document.body,recipe);
    });
    const tray = page.locator('#dtray[open]');
    const rows = tray.locator('.recipe-ingredient-list li');
    assert.equal(await rows.count(),7);
    for (const [index,available] of [[0,true],[1,false],[2,false],[3,true],[4,true],[5,true],[6,false]]) {
      assert.match(await rows.nth(index).locator('.recipe-ingredient-mark').getAttribute('aria-label'),
        available?/^Available in pantry$/:/^Not in pantry/);
    }
    assert.equal(await tray.locator('.recipe-ingredient-mark:not(.available) svg').count(),3);
    assert.equal(await tray.locator('.dt-description, .meal > .chips, .meal > .bar').count(),0);
    assert.equal(await tray.locator('a[href*="google.com/search"], a:has-text("Recipe reference")').count(),0);
    await page.evaluate(() => { have.carrot=1; have.gchilli=1; renderResults(); });
    assert.equal(await rows.nth(1).locator('.recipe-ingredient-mark').getAttribute('aria-label'),'Available in pantry');
    assert.equal(await rows.nth(6).locator('.recipe-ingredient-mark').getAttribute('aria-label'),'Available in pantry');
    assert.equal(await rows.count(),7,'pantry changes must not duplicate the measured list');
  } finally { await context.close(); }
});

test('mobile recipe shows a compact comment section without profile details or recipe credits', async () => {
  const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
  const modules = {
    'firebase-app.js':'export const getApp=()=>({});',
    'firebase-auth.js':`
      const cook={uid:'cook',displayName:'Signed-in Test Cook',photoURL:'https://lh3.googleusercontent.com/viewer'};
      export const getAuth=()=>({currentUser:cook}), signInAnonymously=async()=>{};
      export const OAuthProvider=class {addScope(){}};
      export const onAuthStateChanged=(_,callback)=>callback(cook);
    `,
    'firebase-firestore.js':`
      export const getFirestore=()=>({}), collection=()=>({}), doc=()=>({}), query=()=>({});
      export const limit=()=>{},orderBy=()=>{},serverTimestamp=()=>0;
      export const addDoc=async (_,data)=>{window.commentWrite=data;};
      export const setDoc=async()=>{},deleteDoc=async()=>{},updateDoc=async()=>{};
      export const getDoc=async()=>({exists:()=>false}),getCountFromServer=async()=>({data:()=>({count:0})});
      export const onSnapshot=(_,callback)=>{
        const showEntries=entries=>callback({size:entries.length,forEach:fn=>entries.forEach(fn)});
        window.showLegacyComment=()=>{
          const data={uid:'old-cook',name:'Legacy Test Cook',photo:'https://lh3.googleusercontent.com/legacy',text:'My cooking note'};
          showEntries([{id:'old',ref:{path:'old'},data:()=>data}]);
        };
        queueMicrotask(()=>showEntries([]));
        return ()=>{};
      };
    
      export const getDocFromServer = getDoc;
    `,
  };
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
    await context.route('**/auth.js',route=>route.fulfill({contentType:'text/javascript',body:''}));
    await context.route('https://www.gstatic.com/firebasejs/**',route=>{
      const file=new URL(route.request().url()).pathname.split('/').at(-1);
      return route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:modules[file]});
    });
    const page=await context.newPage();
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.MFREADY===true);
    const openRecipe=name=>page.evaluate(recipeName=>showDishDetails(document.body,MEALS.find(recipe=>recipe[0]===recipeName)),name);

    await openRecipe('Stuffed Tomato');
    const tray=page.locator('#dtray[open]');
    const comments=tray.locator('.dish-comments');
    const empty=comments.locator('.dish-comment-list > .dish-comment-hint');
    await empty.waitFor();
    assert.match(await empty.textContent(),/^No comments yet/);
    const gap=await empty.evaluate(node=>node.getBoundingClientRect().top-
      node.closest('.dish-comments').querySelector('.dish-comment-heading').getBoundingClientRect().bottom);
    assert.ok(gap>=0 && gap<=8,'comments empty state should sit directly below the sort row');
    assert.doesNotMatch(await tray.textContent(),/Before you begin|AI.generated dish image/i);
    assert.match(await tray.locator('.recipe-guidance').textContent(),/While cooking/);
    assert.ok(await tray.locator('.steps ol li').count()>0);
    assert.equal(await comments.getByText('Your message will be public.',{exact:true}).count(),0,'signed-in composer must omit the redundant public warning');
    const composer=comments.getByRole('textbox',{name:'Join the conversation…'});
    assert.equal(await comments.locator('.dish-comment-compose textarea').count(),1);
    assert.equal(await comments.locator('.dish-comment-compose input[type=checkbox]').count(),0,'public identity checkbox is removed');
    assert.ok(await composer.evaluate(el=>el.getBoundingClientRect().height<=40),'compact one-line composer');
    assert.equal(await comments.locator('.dish-comment-heading h3').evaluate(el=>getComputedStyle(el).textTransform),'none');
    assert.ok(await comments.locator('.dish-comment-compose .dish-comment-avatar').isVisible());
    await composer.fill('This turned out well.');
    await comments.getByRole('button',{name:'Post',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>window.commentWrite),
      {uid:'cook',name:'',photo:'',text:'This turned out well.',createdAt:0});
    await page.evaluate(()=>window.showLegacyComment());
    const legacy=comments.locator('article').filter({hasText:'My cooking note'});
    await legacy.waitFor();
    assert.equal(await legacy.locator('img').count(),0,'legacy identity stays anonymous');
    const geometry=await legacy.evaluate(el=>{const a=el.querySelector('.dish-comment-avatar').getBoundingClientRect(),b=el.querySelector('.dish-comment-body').getBoundingClientRect(),m=el.querySelector('.dish-comment-meta').getBoundingClientRect(),p=el.querySelector('.dish-comment-text').getBoundingClientRect();return {avatar:a.width,gap:b.left-a.right,textGap:p.top-m.bottom,height:el.getBoundingClientRect().height};});
    assert.ok(geometry.avatar>=30&&geometry.avatar<=34&&geometry.gap>=6&&geometry.gap<=10&&geometry.textGap>=0&&geometry.textGap<=5&&geometry.height<=84,JSON.stringify(geometry));
    assert.equal(await legacy.locator('.dish-comment-options').count(),1);
    assert.ok(await legacy.locator('.dish-comment-like svg').isVisible());
    assert.doesNotMatch(await legacy.ariaSnapshot(),/Legacy Test Cook/);
    assert.doesNotMatch(await legacy.textContent(),/Legacy Test Cook/);

    await tray.locator('#dish-detail-close').click();
    await openRecipe('Kala Chana Chaat');
    await tray.getByRole('link',{name:'Watch on Instagram'}).waitFor();
    assert.doesNotMatch(await tray.textContent(),/Kunal Kapur|Written recipe|AI.generated dish image/i);
    assert.equal(await tray.locator('a[href*="chefkunalkapur.com"]').count(),0);
  } finally { await context.close(); }
});

test('grouped Tom Kha Tofu ingredients display as ten independently tracked rows in both languages', async () => {
  const {page,context}=await open();
  try {
    await page.evaluate(() => {
      have={coconutmilk:1,tofu:1};cart={};
      showDishDetails(document.body,MEALS.find(recipe=>recipe[0]==='Tom Kha Tofu'));
    });
    const tray=page.locator('#dtray[open]');
    const rows=tray.locator('.recipe-ingredient-list li');
    assert.equal(await rows.count(),10,'two grouped source sentences become ten ingredient rows');
    assert.match(await rows.nth(0).innerText(),/400 ml coconut milk/);
    assert.match(await rows.nth(1).innerText(),/400 ml vegetable stock/);
    assert.match(await rows.nth(9).innerText(),/optional red chilli/);
    for(const index of [0,5])
      assert.equal(await rows.nth(index).locator('.recipe-ingredient-mark').getAttribute('aria-label'),'Available in pantry');
    for(const index of [1,2,3,4,6,7,8,9])
      assert.match(await rows.nth(index).locator('.recipe-ingredient-mark').getAttribute('aria-label'),/^Not in pantry/);
    const stock=rows.nth(1).locator('button.shop-item');
    await stock.click();
    assert.equal(await stock.getAttribute('aria-pressed'),'true','only vegetable stock is marked in the cart');
    assert.equal(await rows.nth(2).locator('button.shop-item').getAttribute('aria-pressed'),'false');
    assert.equal(await page.locator('#cart .cart-group').filter({hasText:'Tom Kha Tofu'})
      .locator('[data-cart-item="vegstock"]').count(),1);
    await tray.locator('[data-recipe-language="hi"]').click();
    assert.equal(await rows.count(),10,'the Hindi view keeps one row per ingredient');
    await page.waitForFunction(() => /नारियल/.test(document.querySelector('#dtray .recipe-ingredient-list li')?.textContent||''));
  } finally { await context.close(); }
});

test('selected tomato covers three tomatoes and unavailable recipe carts toggle orange plus and green check', async () => {
  const {page,context} = await open();
  try {
    await page.evaluate(() => {
      have={rawbanana:1,singhara:1,tomato:1,ghee:1,gchilli:1};cart={};
      showDishDetails(document.body,MEALS.find(recipe=>recipe[0]==='Kele Ka Kofta'));
    });
    const tray=page.locator('#dtray[open]');
    const rows=tray.locator('.recipe-ingredient-list li');
    assert.equal(await rows.count(),7);
    for(const index of [0,1,2,3,6]){
      assert.equal(await rows.nth(index).locator('.recipe-ingredient-mark').getAttribute('aria-label'),'Available in pantry',
        'a selected pantry item must cover any measured amount, including three tomatoes');
    }
    const water=rows.nth(5).locator('.recipe-ingredient-mark');
    assert.equal(await water.getAttribute('aria-label'),'Available in pantry',
      'water is always available without pantry selection');
    assert.equal(await rows.nth(5).locator('.shop-item').count(),0,
      'water cannot be added to the shopping list');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.MFREADY===true);
    await page.evaluate(()=>showDishDetails(document.body,MEALS.find(recipe=>recipe[0]==='Kele Ka Kofta')));
    assert.equal(await page.locator('#dtray[open] .recipe-ingredient-list li').nth(5)
      .locator('.recipe-ingredient-mark').getAttribute('aria-label'),'Available in pantry');
    await page.evaluate(()=>{delete have.tomato;renderResults()});
    const tomato=page.locator('#dtray[open] .recipe-ingredient-list li').nth(2).locator('.shop-item');
    assert.equal(await tomato.getAttribute('aria-pressed'),'false');
    await tomato.click();
    assert.equal(await tomato.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#cart [data-cart-item="tomato"]').count(),1);
    assert.equal(await page.locator('#cart .cart-group').filter({hasText:'Kele Ka Kofta'})
      .locator('[data-cart-item="tomato"]').count(),1,
      'known pantry ingredients also remain grouped under the recipe name');
    await page.evaluate(()=>{have.tomato=1;delete cart.tomato;all()});
    assert.equal(await page.locator('#dtray[open] .recipe-ingredient-list li').nth(2).locator('.recipe-ingredient-mark').getAttribute('aria-label'),'Available in pantry');
  } finally {await context.close()}
});

test('community video code loads once when opening Reels', async () => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
    let loads = 0;
    await context.route('**/recipe-reels.js', route => {
      loads++;
      return route.fulfill({
        contentType: 'text/javascript',
        body: 'document.getElementById("reels-feed").textContent = "Community videos ready";',
      });
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    assert.equal(loads, 0);
    await page.locator('.tabbar [data-view="reels"]').click();
    await page.getByText('Community videos ready').waitFor();
    assert.equal(await page.locator('.tabbar').isVisible(),true,'Reels retains the shared bottom navigation');
    await page.evaluate(() => setView('recipes'));
    await page.locator('.tabbar [data-view="reels"]').click();
    assert.equal(loads, 1);
    assert.equal(await page.locator('#reels-upload-open').isEnabled(), true);
  } finally { await context.close(); }
});

test('each Reel links to a complete recipe tray and remains navigable after closing', {timeout:45_000}, async () => {
  const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
  const modules = {
    'firebase-app.js':'export const initializeApp=()=>({}),getApp=()=>({});',
    'firebase-auth.js':`
      const auth={currentUser:{uid:'cook'}};
      export const getAuth=()=>auth,initializeAuth=()=>auth,browserPopupRedirectResolver={},browserLocalPersistence={},setPersistence=async()=>{};
      export const GoogleAuthProvider=class {},OAuthProvider=class {addScope(){}},signInWithPopup=async()=>{},signInWithCredential=async()=>{},updateProfile=async()=>{},reauthenticateWithCredential=async()=>{throw Error("Unexpected native reauthentication in web Reel fixture");},signOut=async()=>{},connectAuthEmulator=()=>{};
      export const onAuthStateChanged=(_,callback)=>{queueMicrotask(()=>callback(auth.currentUser));return ()=>{};};
    `,
    'firebase-firestore.js':`
      export const getFirestore=()=>({}),doc=(_,collection,id)=>({collection,id});
      export const getDoc=async ref=>ref.collection==='publicRecipeVideos'
        ? {exists:()=>true,data:()=>({title:'My lunch today',recipeName:'Aloo Paratha',caption:''})}
        : {exists:()=>false};
      export const setDoc=async()=>{},serverTimestamp=()=>0,connectFirestoreEmulator=()=>{};
      export const runTransaction=async (_,action)=>action({get:getDoc,set:()=>{}});
      export const collection=()=>({}),limit=()=>({}),orderBy=()=>({}),query=()=>({}),where=()=>({});
      export const onSnapshot=(_,callback)=>{
        const data=[{id:'sample-reel-1234567',title:'My lunch today',recipeName:'Aloo Paratha',caption:'Fresh from the tawa'},
          {id:'sample-reel-2345678',title:'Gajar Halwa',caption:'Slow cooked'},
          {id:'sample-reel-3456789',title:'Lunch inspiration',caption:'Unlinked older post'}];
        queueMicrotask(()=>callback({empty:false,docs:data.map(item=>({id:item.id,data:()=>item}))}));
        return ()=>{};
      };
    
      export const getDocFromServer = getDoc;
    `,
    'firebase-functions.js':`
      export const getFunctions=()=>({}),connectFunctionsEmulator=()=>{};
      export const httpsCallable=(_,name)=>async()=>({data:name==='playReel'
        ? {url:'https://storage.googleapis.com/hatri-test/clip.webm',expires:Date.now()+300000,owner:false} : {}});
    `,
  };
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
    await context.route('https://www.gstatic.com/firebasejs/**',route=>{
      const name=new URL(route.request().url()).pathname.split('/').at(-1);
      return route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:modules[name]});
    });
    const page=await context.newPage();
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('.tabbar [data-view="reels"]').click();
    const tile=page.locator('.reel-card').first().locator('.reel-recipe-tile');
    await tile.waitFor();
    assert.match(await tile.innerText(),/Aloo Paratha/);
    assert.equal(await page.locator('.tabbar').isVisible(),true);
    assert.equal(await page.locator('.reel-card').count(),3);
    assert.equal(await page.locator('.reel-card').nth(2).locator('.reel-recipe-tile').count(),0,
      'an unmatched legacy video must not open an unrelated recipe');
    assert.match(await page.locator('.reel-card').nth(2).locator('.reel-recipe-missing').innerText(),/not linked/);
    await tile.click();
    await page.locator('#dtray[open]').waitFor();
    assert.match(await page.locator('#dish-title').innerText(),/Aloo Paratha/);
    assert.ok(await page.locator('#dish-detail-body .steps li').count()>0,'the existing full recipe appears');
    await page.locator('#dish-detail-close').click();
    assert.equal(await page.locator('#dtray').isVisible(),false);
    const before=await page.locator('#reels-feed').evaluate(el=>{el.scrollTop=el.clientHeight;return el.scrollTop});
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.reel-card').nth(1).locator('.reel-recipe-tile').count(),1,
      'older clips with exact catalog titles retain their recipe link');
    await page.locator('.reel-card').nth(1).locator('.reel-recipe-tile').click();
    await page.locator('#dish-detail-close').click();
    const after=await page.locator('#reels-feed').evaluate(el=>el.scrollTop);
    assert.ok(Math.abs(after-before)<3,'closing the tray preserves the current reel');
    await page.locator('.tabbar [data-view="order"]').click();
    assert.match(await page.locator('body').getAttribute('class'),/sh-order/);
    await page.evaluate(()=>setView('recipes'));
    await page.locator('.tabbar [data-view="reels"]').click();
    await page.locator('#reels-back').click();
    assert.equal(await page.locator('body').getAttribute('data-v'),'recipes');
    await page.locator('.tabbar [data-view="table"]').click();
    assert.equal(await page.locator('body').getAttribute('data-v'),'table');
    await page.locator('[data-rr-profile-open]').click();
    await page.locator('#rr-profile-drawer [data-view="kitchen"]').click();
    assert.equal(await page.locator('body').getAttribute('data-v'),'kitchen');
    await page.goto(url+'?reel=sample-reel-1234567',{waitUntil:'domcontentloaded'});
    await page.locator('.reel-recipe-tile').waitFor();
    assert.equal(await page.locator('.reel-card').count(),1,'direct links start on their shared video');
    await page.locator('#reels-explore').click();
    await page.waitForFunction(()=>document.querySelectorAll('.reel-card').length===3);
    assert.equal(new URL(page.url()).searchParams.has('reel'),false);
    assert.equal(new URL(page.url()).searchParams.has('reels'),true);
  } finally { await context.close(); }
});

// A fresh browser context per scenario; no fake page clock in the real XHR test.
async function openReelUploadFixture({camera=false}={}){
  const context = await browser.newContext({viewport:{width:320,height:700},serviceWorkers:'block'});
  await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
  let releaseTransfer, transferStarted, transferSettled;
  const pending = new Promise(resolve => { releaseTransfer=resolve; });
  const started = new Promise(resolve => { transferStarted=resolve; });
  const settled = new Promise(resolve => { transferSettled=resolve; });
  const modules = {
    'firebase-app.js':'export const initializeApp=()=>({}),getApp=()=>({});',
    'firebase-auth.js':`
      const auth={currentUser:{uid:'cook'}};
      export const getAuth=()=>auth,initializeAuth=()=>auth,browserPopupRedirectResolver={},browserLocalPersistence={},setPersistence=async()=>{};
      export const GoogleAuthProvider=class {},OAuthProvider=class {addScope(){}},signInWithPopup=async()=>{},signInWithCredential=async()=>{},updateProfile=async()=>{},reauthenticateWithCredential=async()=>{throw Error("Unexpected native reauthentication in web Reel fixture");},signOut=async()=>{},connectAuthEmulator=()=>{};
      export const onAuthStateChanged=(value,callback)=>queueMicrotask(()=>callback(value.currentUser));
    `,
    'firebase-firestore.js':`
      export const getFirestore=()=>({}),doc=()=>({}),getDoc=async()=>({exists:()=>false});
      export const setDoc=async()=>{},serverTimestamp=()=>0,connectFirestoreEmulator=()=>{};
      export const runTransaction=async (_,action)=>action({get:getDoc,set:()=>{}});
      export const collection=()=>({}),limit=()=>({}),orderBy=()=>({}),query=()=>({}),where=()=>({});
      export const onSnapshot=(_,callback)=>{callback({empty:true});return ()=>{};};
    
      export const getDocFromServer = getDoc;
    `,
    'firebase-functions.js':`
      window.uploadCalls=[];
      export const getFunctions=()=>({}),connectFunctionsEmulator=()=>{};
      export const httpsCallable=(_,name)=>async()=>{
        window.uploadCalls.push(name);
        return {data:{id:'test-video-id-123456',policy:{url:'https://storage.googleapis.com/hatri-test/',fields:{key:'clip'}}}};
      };
    `,
  };
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
    await context.route('https://www.gstatic.com/firebasejs/**',route=>{
      const name=new URL(route.request().url()).pathname.split('/').at(-1);
      return route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:modules[name]});
    });
    await context.route('https://storage.googleapis.com/hatri-test/',async route=>{
      const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
      transferStarted();
      try {
        await pending;
        await route.fulfill({status:204,headers}).catch(()=>{});
      } finally { transferSettled(); }
    });
    const shortClip = await fs.readFile(path.join(__dirname,'fixtures/test-reel.webm'));
    const longClip = await fs.readFile(path.join(__dirname,'fixtures/long-reel.webm'));
    const shortVideo = shortClip.toString('base64');
    if(camera)await context.addInitScript(encoded => {
      window.cameraTracksStopped = 0;
      // Control only the recorder's stop timer, not the page clock or
      // animation frames used by Playwright and WebKit's media pipeline.
      const nativeTimeout=window.setTimeout.bind(window),nativeClear=window.clearTimeout.bind(window);
      let stopCallback=null;
      window.setTimeout=(callback,delay,...args)=>{
        if(delay===14800&&typeof callback==='function'){
          window.reelStopDelay=delay;stopCallback=()=>callback(...args);return -14800;
        }
        return nativeTimeout(callback,delay,...args);
      };
      window.clearTimeout=id=>{if(id===-14800){stopCallback=null;return;}nativeClear(id);};
      window.fireReelStopTimer=()=>{if(!stopCallback)throw Error('Recorder stop timer not armed');const fire=stopCallback;stopCallback=null;fire();};
      const stream = {getTracks:() => [{stop:() => window.cameraTracksStopped++}]};
      Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async () => stream}});
      const simulatedStreams = new WeakMap();
      Object.defineProperty(HTMLMediaElement.prototype,'srcObject',{
        configurable:true,get() { return simulatedStreams.get(this) ?? null; },
        set(value) { simulatedStreams.set(this,value); },
      });
      // This fixture already supplies a simulated camera stream and recorder.
      // Do not send that stream or its rapid blob replacements to WebKit's
      // native decoder: the scenario tests creation controls, not playback.
      // Keep real File/Blob bytes and the unmocked duration parser. Exercise
      // both visible preview and decoder-error UI below.
      const media = HTMLMediaElement.prototype;
      const srcDescriptor = Object.getOwnPropertyDescriptor(media,'src');
      const errorDescriptor = Object.getOwnPropertyDescriptor(media,'error');
      const nativeGetAttribute = Element.prototype.getAttribute;
      const nativeRemoveAttribute = Element.prototype.removeAttribute;
      const nativePlay = media.play, nativePause = media.pause, nativeLoad = media.load;
      const simulatedSources = new WeakMap(), simulatedErrors = new WeakMap();
      const isPreview = element => element.id === 'reels-preview-video';
      Object.defineProperty(media,'src',{
        configurable:true, enumerable:srcDescriptor.enumerable,
        get(){return isPreview(this)?(simulatedSources.get(this)||''):srcDescriptor.get.call(this);},
        set(value){if(isPreview(this)){simulatedSources.set(this,String(value));simulatedErrors.delete(this);}
          else srcDescriptor.set.call(this,value);}
      });
      Object.defineProperty(media,'error',{
        configurable:true, enumerable:errorDescriptor.enumerable,
        get(){return isPreview(this)?(simulatedErrors.get(this)||null):errorDescriptor.get.call(this);}
      });
      Element.prototype.getAttribute=function(name){
        return isPreview(this)&&name==='src'?(simulatedSources.get(this)||null):nativeGetAttribute.call(this,name);
      };
      Element.prototype.removeAttribute=function(name){
        if(isPreview(this)&&name==='src'){simulatedSources.delete(this);simulatedErrors.delete(this);return;}
        return nativeRemoveAttribute.call(this,name);
      };
      media.play=function(){return isPreview(this)?Promise.resolve():nativePlay.call(this);};
      media.pause=function(){if(!isPreview(this))return nativePause.call(this);};
      media.load=function(){if(!isPreview(this))return nativeLoad.call(this);};
      window.fireReelPreviewError=()=>{
        const video=document.getElementById('reels-preview-video');
        if(!simulatedSources.has(video))throw Error('No selected preview source');
        simulatedErrors.set(video,{code:4});
        video.dispatchEvent(new Event('error'));
      };
      window.MediaRecorder = class extends EventTarget {
        static isTypeSupported(type) { return type.startsWith('video/webm'); }
        state = 'inactive';
        mimeType = 'video/webm';
        start() { this.state = 'recording'; }
        stop() {
          this.state = 'inactive';
          const bytes = Uint8Array.from(atob(encoded),character => character.charCodeAt(0));
          this.dispatchEvent(Object.assign(new Event('dataavailable'),{data:new Blob([bytes],{type:this.mimeType})}));
          this.dispatchEvent(new Event('stop'));
        }
      };
    },shortVideo);
    const page=await context.newPage();
    page.setDefaultTimeout(12_000);
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:15_000});
    return {page,context,shortClip,longClip,started,settled,releaseTransfer};
  }catch(error){releaseTransfer();await context.close();throw error;}

}
async function reelTestDeadline(promise,label,ms=12_000){
  let timer;
  try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label)),ms);})]);}
  finally{clearTimeout(timer);}
}
    // Supply the actual fixture bytes with an explicit MIME type rather than
    // relying on the browser container's file-path/MIME transfer. This still
    // dispatches a real input change and runs the unmocked media parser.
async function selectReelFixture(page,name,buffer,expected) {
      await page.locator('#reels-video-input').setInputFiles({name,mimeType:'video/webm',buffer});
      const label = page.locator('#reels-video-name');
      try {
        await page.waitForFunction(({expected}) =>
          document.getElementById('reels-video-name').textContent === expected,
          {expected},{timeout:12_000,polling:100});
        assert.equal(await label.isVisible(),true);
      } catch (error) {
        const state = await page.evaluate(() => {
          const input=document.getElementById('reels-video-input');
          const status=document.getElementById('reels-video-name');
          const video=document.getElementById('reels-preview-video');
          return {status:status.textContent,error:status.hasAttribute('data-error'),
            files:Array.from(input.files,f=>({name:f.name,size:f.size,type:f.type})),
            nextDisabled:document.getElementById('reels-upload-next').disabled,
            mediaError:video.error?.code ?? null};
        }).catch(()=>({unavailable:true}));
        throw new Error('Gallery fixture '+name+' ('+buffer.length+' bytes) expected '+expected+
          '; actual '+JSON.stringify(state)+'; '+error.message,{cause:error});
      }
}

async function openReelComposer(page){
    await page.locator('.tabbar [data-view="reels"]').click();
    await page.locator('#reels-upload-open:not([disabled])').waitFor(); // Wait for the lazy-loaded composer, not a feed-specific empty-state message.
    await page.locator('#reels-upload-open').click();
}
async function reelScenarioError(page,phase,error){
  const state=await page.evaluate(()=>({
    view:document.body.dataset.v,
    status:document.getElementById('reels-upload-status')?.textContent,
    video:document.getElementById('reels-video-name')?.textContent,
    dialog:document.getElementById('reels-upload-dialog')?.open,
    nextDisabled:document.getElementById('reels-upload-next')?.disabled,
    calls:window.uploadCalls||[],
  })).catch(()=>({unavailable:true}));
  return new Error('Reel scenario failed at '+phase+'; '+JSON.stringify(state)+'; '+error.message,{cause:error});
}
test('Reel camera timed stop and gallery validation preserve creation controls', {timeout:60_000}, async()=>{
  const {page,context,shortClip,longClip,releaseTransfer}=await openReelUploadFixture({camera:true});
  let phase='open creation';
  try{
    await page.locator('.tabbar [data-view="reels"]').click();
    await page.locator('#reels-upload-open:not([disabled])').waitFor(); // Wait for the lazy-loaded composer, not a feed-specific empty-state message.
    assert.equal(await page.locator('#reels-back').innerText(),'','Reels uses an arrow-only back control');
    assert.equal(await page.locator('#reels-back').getAttribute('aria-label'),'Back to suggestions');
    assert.equal(await page.locator('.tabbar').evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(26, 33, 29)');
    assert.deepEqual(await page.evaluate(()=>[document.documentElement,document.body].map(node=>getComputedStyle(node).backgroundColor)),
      ['rgb(11, 16, 14)','rgb(11, 16, 14)'],'the safe area behind the floating tabs stays dark');
    assert.equal(await page.locator('#reels-mine').textContent().then(text=>text.trim()),'','My videos stays icon-only in the toolbar');
    await page.locator('#reels-upload-open').click();
    assert.equal(await page.locator('#reels-title-input').count(),0,'creation has no video-title field');
    assert.equal(await page.locator('#reel-edit-title').count(),0,'editing has no video-title field');
    assert.equal(await page.locator('#reels-upload-next').isDisabled(),true);

    phase='reject long gallery clip';
    await selectReelFixture(page,'long-reel.webm',longClip,'Choose a video that is 15 seconds or shorter.');
    assert.equal(await page.locator('#reels-upload-next').isDisabled(),true);
    assert.deepEqual(await page.evaluate(()=>window.uploadCalls),[],'long videos are rejected before starting an upload');
    phase='start simulated camera';
    await page.getByRole('button',{name:'Record video'}).click();
    await page.getByRole('button',{name:'Stop recording'}).waitFor();
    assert.equal(await page.evaluate(()=>window.reelStopDelay),14_800,'camera automatically stops before the 15-second boundary');
    phase='stop timer and validate recorded bytes';
    await page.evaluate(()=>window.fireReelStopTimer());
    await page.getByText('Recording ready').waitFor();
    assert.equal(await page.evaluate(()=>window.cameraTracksStopped),1,'the timed stop releases camera tracks');
    assert.equal(await page.locator('#reels-upload-next').isEnabled(),true);
    phase='validate short gallery clip and visible preview';
    await selectReelFixture(page,'test-reel.webm',shortClip,'test-reel.webm');
    assert.equal(await page.locator('#reels-preview-video').isVisible(),true,'selected gallery video has a preview');
    assert.equal(await page.locator('#reels-upload-next').isEnabled(),true);
    phase='handle decoder error without invalidating the selected video';
    await page.evaluate(()=>window.fireReelPreviewError());
    await page.getByText('Preview unavailable on this device').waitFor();
    assert.equal(await page.locator('#reels-preview-video').isVisible(),false);
    assert.equal(await page.locator('#reels-upload-next').isEnabled(),true,'a decoder error must not reject a duration-validated clip');
    assert.deepEqual(await page.evaluate(()=>window.uploadCalls),[],'preview failures must not publish a video');

  }catch(error){throw await reelScenarioError(page,phase,error);}
  finally{releaseTransfer();await context.close();}
});

test('cancelling an in-flight Reel upload never invokes publication and Back returns to Cook', {timeout:60_000}, async()=>{
  const {page,context,shortClip,started,settled,releaseTransfer}=await openReelUploadFixture();
  let phase='open creation';
  try{
    await openReelComposer(page);
    phase='select short gallery video';
    await selectReelFixture(page,'test-reel.webm',shortClip,'test-reel.webm');
    phase='validate recipe selection';
    await page.locator('#reels-upload-next').click();
    assert.equal(await page.locator('#reels-create-details').isVisible(),true);
    await page.locator('#reels-caption-input').fill('Fresh from the tawa');
    await page.locator('#reels-map-recipe-open').click();
    await page.locator('#reels-recipe-input').fill('Not a listed recipe');
    await page.locator('#reels-upload-submit').click();
    assert.deepEqual(await page.evaluate(()=>window.uploadCalls),[],'unmatched recipes cannot be published');
    await page.locator('[data-clear-for="reels-recipe-input"]').click();
    assert.equal(await page.locator('#reels-recipe-input').inputValue(),'','recipe search clears with one click');
    await page.locator('#reels-recipe-input').fill('Aloo Paratha');
    phase='storage transfer starts';
    await page.locator('#reels-upload-submit').click();
    await reelTestDeadline(started,'storage POST did not reach the intercepted route');
    assert.equal(await page.locator('#reels-upload-next').isDisabled(),true,'preview navigation is locked while uploading');
    phase='abort and server cleanup';
    await page.locator('#reels-upload-cancel').click();
    // Let the intercepted POST finish only after cancellation. The real
    // XMLHttpRequest abort and application cleanup must still win the race.
    releaseTransfer();
    await reelTestDeadline(settled,'intercepted storage route did not settle');
    await page.waitForFunction(()=>window.uploadCalls.includes('cancelReel'),null,{timeout:12_000,polling:100});
    await page.waitForFunction(()=>!document.getElementById('reels-upload-open').disabled,null,{timeout:12_000,polling:100});
    assert.deepEqual(await page.evaluate(()=>window.uploadCalls),['startReel','cancelReel']);
    assert.equal(await page.locator('#reels-upload-dialog').isVisible(),false);
    phase='return to Cook';
    await page.locator('#reels-back').click();
    await page.locator('.tabbar [data-view="recipes"]').waitFor();
    assert.equal(new URL(page.url()).searchParams.has('reels'),false);
    assert.deepEqual(await page.evaluate(()=>window.uploadCalls),['startReel','cancelReel'],'no late publication after cancellation and navigation');

  }catch(error){throw await reelScenarioError(page,phase,error);}
  finally{releaseTransfer();await context.close();}
});

test('ingredient photo failures preserve the fallback and selection badge', async () => {
  const {page, context} = await open();
  await page.locator('#homePantryExplorer > summary').click();
  await page.waitForFunction(() => document.querySelector('.pantry-photo-image')?.hidden === true);
  const first = page.locator('#pantrySlides .pantry-photo').first();
  const check = first.locator('.pantry-check');
  assert.ok((await first.locator('.pantry-fallback').innerText()).length > 0);
  assert.equal(await first.getAttribute('aria-pressed'), 'false');
  assert.equal(await check.count(), 0);
  assert.equal(await check.isVisible(), false);
  await first.click();
  assert.equal(await first.getAttribute('aria-pressed'), 'true');
  assert.ok(await check.isVisible());
  await first.click();
  assert.equal(await first.getAttribute('aria-pressed'), 'false');
  assert.equal(await check.isVisible(), false);
  await context.close();
});

test('mobile pantry taps keep other ingredient photos and scroll position stable', async () => {
  const {page, context} = await open({width: 390, height: 844}, {isMobile: true, hasTouch: true});
  try {
    await page.locator('#homePantryExplorer > summary').tap();
    const grid = page.locator('#pantrySlides .pantry-grid');
    const lauki = grid.locator('[data-i="lauki"]');
    const beans = grid.locator('[data-i="beans"]');
    const photo = await lauki.locator('img').elementHandle();
    await lauki.scrollIntoViewIfNeeded();
    await photo.evaluate(img => img.decode());
    const scrollLeft = await grid.evaluate(el => {
      el.scrollLeft = 120;
      return el.scrollLeft;
    });
    assert.ok(scrollLeft > 0);

    for (const [button, selected] of [[beans, true], [lauki, true], [beans, false], [lauki, false]]) {
      // The gesture may intentionally scroll to a distant vegetable family.
      // Verify that the pantry rerender itself does not change that position.
      await button.scrollIntoViewIfNeeded();
      const before = await grid.evaluate(el => el.scrollLeft);
      await button.tap();
      assert.equal(await button.getAttribute('aria-pressed'), String(selected));
      assert.equal(await button.locator('.pantry-check').isVisible(), selected);
      assert.equal(await photo.evaluate(img => img.isConnected && img.complete && img.naturalWidth > 0), true);
      assert.equal(await grid.evaluate(el => el.scrollLeft), before);
    }

    const panel = page.locator('#pantrySlides .pantry-panel');
    const bulkScrollLeft = await grid.evaluate(el => el.scrollLeft);
    for (const action of ['all', 'none']) {
      await panel.locator(`[data-pantry-bulk="${action}"]`).tap();
      const selected = action === 'all' ? await grid.locator('.pantry-photo').count() : 0;
      assert.equal(await grid.locator('[aria-pressed="true"]').count(), selected);
      assert.match(await panel.locator('h3').innerText(), new RegExp(`\\(${selected}\\)$`));
      assert.equal(await photo.evaluate(img => img.isConnected), true);
      assert.equal(await grid.evaluate(el => el.scrollLeft), bulkScrollLeft);
    }
  } finally {
    await context.close();
  }
});

test('category expansion is presentation-only, responsive, and filters live with suggested dishes', async () => {
  const {page,context}=await open({width:390,height:844},{serviceWorkers:'block'});
  try {
    const slides=page.locator('#slides'),rail=slides.locator('.sls'),toggle=slides.locator('[data-category-expand]');
    const main=slides.locator('[data-crs="Main"]');
    await main.click();
    const selection=await page.evaluate(()=>JSON.stringify(sel));
    const node=await main.elementHandle();
    const strip=await rail.elementHandle();
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).display),'flex');
    assert.equal(await slides.locator('[data-mf-open]').count(),0);
    assert.equal(await page.locator('#results [data-mf-open]').count(),1);
    assert.equal(await page.locator('#suggestions-title, .suggestions-heading').count(),0,'redundant Suggestions heading is absent');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).display),'grid');
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3);
    assert.equal(await rail.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    assert.equal(await page.evaluate(()=>JSON.stringify(sel)),selection);
    assert.equal(await node.evaluate(el=>el.isConnected),true);
    await page.setViewportSize({width:1366,height:900});
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),5);
    await page.locator('#results [data-mf-open]').click();
    await page.locator('[data-mf-option="r|Punjabi"]').click();
    await page.locator('[data-mf-apply]').click();
    const consistent=await page.evaluate(()=>{
      const available=matchingCategoryIds();
      return [...document.querySelectorAll('#slides .sl[data-crs]')].every(tile=>{
        const id=tile.dataset.crs;
        return tile.hidden===(!available.has(id)&&id!=="all"&&!sel[id]);
      });
    });
    assert.equal(consistent,true);
    assert.equal(await main.getAttribute('aria-pressed'),'true');
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).display),'flex');
    assert.equal(await strip.evaluate(el=>el.isConnected),true);
    assert.equal(await page.evaluate(()=>JSON.stringify(sel)),selection);
    await page.locator('#results [data-mf-open]').click();
    await page.locator('[data-mf-reset]').click();
    await page.locator('[data-mf-apply]').click();
    assert.equal(await slides.locator('.sl[hidden]').count(),0);
  } finally {await context.close();}
});

test('mobile dish cards and More filters time, region and occasion preserve selections', async () => {
  const {page, context} = await open({width: 390, height: 844}, {isMobile: true, hasTouch: true});
  try {
    const slides = page.locator('#slides');
    const dishes = slides.locator('.cr .sls');
    const main = slides.locator('[data-crs="Main"]');
    const bread = slides.locator('[data-crs="Bread"]');
    const more = page.locator('.suggestions-actions [data-mf-open]');
    assert.equal(await slides.locator('.slr.sm, [data-sf^="t|"]').count(), 0, 'time is no longer on the Cook page');
    await page.waitForFunction(() => document.querySelector('#slides [data-crs="Bread"]').classList.contains('cp'));
    const breadTile = await bread.elementHandle();
    const background = await breadTile.evaluate(tile => getComputedStyle(tile).backgroundImage);
    const left = await dishes.evaluate(strip => {
      strip.scrollLeft = strip.children[1].offsetLeft - strip.children[0].offsetLeft;
      return strip.scrollLeft;
    });
    assert.ok(left > 0);

    // A real tap on an offscreen tile first scrolls that tile into view.
    // Dispatch the same click without that browser-driven movement so this
    // assertion measures the app's rerender, not Playwright auto-scrolling.
    await main.evaluate(button => button.click());
    assert.equal(await main.getAttribute('aria-pressed'), 'true');
    assert.equal(await breadTile.evaluate(tile => tile.isConnected && getComputedStyle(tile).backgroundImage), background);
    assert.equal(await dishes.evaluate(strip => strip.scrollLeft), left);
    await bread.tap();
    assert.equal(await bread.getAttribute('aria-pressed'), 'true');
    await page.locator('#suggestionChips [data-remove-category="Main"]').tap();
    assert.equal(await main.getAttribute('aria-pressed'), 'false');

    await more.tap();
    const dialog = page.locator('#moreFiltersDialog');
    const time = dialog.locator('[data-mf-option="t|t2"]');
    assert.equal(await dialog.locator('[data-mf-option^="t|"]').count(), 6);
    await time.focus();
    await page.keyboard.press('Space');
    assert.equal(await time.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => restr(TS,tIds())), false, 'time edits are draft-only');
    await dialog.locator('[data-mf-close]').tap();
    await more.tap();
    assert.equal(await dialog.locator('[data-mf-option="t|t2"]').getAttribute('aria-pressed'), 'false', 'cancel preserves committed unrestricted selection');
    await time.tap();
    assert.equal(await time.getAttribute('aria-pressed'), 'true');
    const regionChoices = dialog.locator('.mf-region-choices .mf-choice');
    const positions = buttons => buttons.map(button => [button.offsetLeft, button.offsetTop]);
    const before = await regionChoices.evaluateAll(positions);
    for (const option of ['r|Punjabi', 'o|Daily']) {
      const choice = dialog.locator(`[data-mf-option="${option}"]`);
      await choice.tap();
      assert.equal(await choice.getAttribute('aria-pressed'), 'true');
    }
    assert.deepEqual(await regionChoices.evaluateAll(positions), before);
    await dialog.locator('[data-mf-apply]').tap();
    assert.equal(await dialog.isVisible(), false);
    assert.equal(await more.locator('.mf-count').innerText(), '3');
    assert.deepEqual(await page.evaluate(() => Object.keys(TS)), ['t2']);
    assert.equal(await page.locator('#results [data-mf-open]').count(),1);
    await page.waitForFunction(()=>document.activeElement===document.querySelector('#results [data-mf-open]')); // Focus returns to the action even when the first readiness group changes.
    assert.equal(await breadTile.evaluate(tile => tile.isConnected && getComputedStyle(tile).backgroundImage), background);
    await page.locator('#nvBtn').tap();
    assert.equal(await page.locator('#nvBtn').getAttribute('aria-checked'), 'false');
    await page.locator('#hostelBtn').tap();
    assert.equal(await page.locator('#hostelBtn').getAttribute('aria-checked'), 'true');
    const kettle = page.locator('#hostelSettings [data-app="K"]');
    await kettle.tap();
    assert.equal(await kettle.getAttribute('aria-pressed'), 'true');
    assert.equal(await breadTile.evaluate(tile => tile.isConnected), true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.MFREADY === true);
    assert.deepEqual(await page.evaluate(() => Object.keys(TS)), ['t2'], 'time filter persists across reload');
    await more.tap();
    await dialog.locator('[data-mf-reset]').tap();
    await dialog.locator('[data-mf-apply]').tap();
    assert.equal(await more.locator('.mf-count').isVisible(), false);
    assert.equal(await page.evaluate(() => restr(TS,tIds())), false, 'reset removes the time restriction');
  } finally {
    await context.close();
  }
});

test('More filters sorts suggested dishes on Apply only and restores Recommended on reset', async () => {
  const {page, context} = await open({width: 390, height: 844}, {isMobile: true, hasTouch: true});
  try {
    await page.waitForFunction(() => window.MFREADY === true);
    const trigger=page.locator('[data-mf-open]');
    const dialog=page.locator('#moreFiltersDialog');
    const choice=mode=>dialog.locator('[data-mf-sort="'+mode+'"]');
    await page.evaluate(()=>{MEALS.forEach(m=>recipeRequiredIds(m).forEach(id=>have[id]=1));renderResults()});
    assert.equal(await page.locator('#results h2').filter({hasText:/^Browse recipes$/}).count(),0,'ordinary suggestions omit the redundant Browse recipes row');
    const ready=page.locator('#group-dish-ready-to-cook .dish-filter-row');
    assert.equal(await ready.locator('[data-mf-open]').count(),1);
    const geometry=await ready.evaluate(row=>{
      const heading=row.querySelector('h2').getBoundingClientRect(),button=row.querySelector('[data-mf-open]').getBoundingClientRect(),r=row.getBoundingClientRect();
      return {right:Math.abs(r.right-button.right),sameRow:heading.top<button.bottom&&heading.bottom>button.top};
    });
    assert.ok(geometry.right<=2&&geometry.sameRow,'filter is at the far right of the Ready to cook heading');
    assert.equal(await page.locator('#slides [data-mf-open]').count(),0);
    await trigger.tap();
    assert.equal(await choice('recommended').getAttribute('aria-pressed'),'true');
    assert.equal(await dialog.locator('[data-mf-option^="t|"]').count(),6);
    await choice('quickest').tap();
    assert.equal(await choice('quickest').getAttribute('aria-pressed'),'true');
    assert.equal(await page.evaluate(()=>dishSortMode),'recommended');
    await dialog.locator('[data-mf-close]').tap();
    await trigger.tap();
    assert.equal(await choice('recommended').getAttribute('aria-pressed'),'true');
    await choice('quickest').tap();
    await dialog.locator('[data-mf-apply]').tap();
    assert.equal(await page.evaluate(()=>dishSortMode),'quickest');
    await trigger.tap();
    assert.equal(await choice('quickest').getAttribute('aria-pressed'),'true');
    await dialog.locator('[data-mf-reset]').tap();
    assert.equal(await choice('recommended').getAttribute('aria-pressed'),'true');
    await dialog.locator('[data-mf-apply]').tap();
    assert.equal(await page.evaluate(()=>dishSortMode),'recommended');
  } finally {
    await context.close();
  }
});

test('mobile pantry category and drawer selections keep neighboring controls and photos mounted', async () => {
  const {page, context} = await open({width: 390, height: 844}, {isMobile: true, hasTouch: true});
  try {
    await page.locator('#homePantryExplorer > summary').tap();
    const tabs = page.locator('#pantrySlides .pantry-tabs');
    const vegetables = tabs.locator('[data-pantry-cat="0"]');
    const vegetableTab = await vegetables.elementHandle();
    const grains = tabs.locator('[data-pantry-cat="1"]');
    await grains.tap();
    assert.equal(await grains.getAttribute('aria-pressed'), 'true');
    assert.equal(await vegetableTab.evaluate(tab => tab.isConnected), true);
    await vegetables.tap();
    assert.equal(await vegetables.getAttribute('aria-pressed'), 'true');

    await page.evaluate(() => setView('pantry'));
    const drawer = page.locator('[data-vs="pantry"]');
    const grid = drawer.locator('.pgrid');
    const lauki = grid.locator('[data-i="lauki"]');
    await lauki.scrollIntoViewIfNeeded();
    const photo = await lauki.locator('img').elementHandle();
    await photo.evaluate(img => { img.loading = 'eager'; return img.decode(); });
    const tomato = grid.locator('[data-i="tomato"]');
    await tomato.tap();
    assert.equal(await tomato.getAttribute('aria-pressed'), 'true');
    assert.equal(await photo.evaluate(img => img.isConnected && img.naturalWidth > 0), true);
    await tomato.tap();
    assert.equal(await tomato.getAttribute('aria-pressed'), 'false');
    assert.equal(await photo.evaluate(img => img.isConnected), true);
  } finally {
    await context.close();
  }
});

test('existing pantry tabs group similar produce, grocery staples and dairy without revealing non-veg items', async () => {
  const {page, context} = await open({width:390,height:844}, {isMobile:true,hasTouch:true});
  try {
    await page.evaluate(()=>{
      localStorage.setItem(LS,JSON.stringify({have:{sugar:1,panchphoron:1,bread:1,tofu:1}}));
    });
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.MFREADY===true&&!!document.querySelector('#pantrySlides .pantry-grid'));
    await page.locator('#homePantryExplorer > summary').tap();
    const picker=page.locator('#pantrySlides');
    const subtabs=picker.locator('.pantry-subtabs [data-pantry-sub]');
    const category=(name)=>picker.locator('.pantry-tabs button').filter({hasText:name});
    const ids=()=>picker.locator('.pantry-grid [data-i]').evaluateAll(tiles=>tiles.map(tile=>tile.dataset.i));
    const categoryLabels=await picker.locator('.pantry-tabs .fl').allTextContents();
    assert.ok(categoryLabels.includes('Vegetables & Fruits'));
    for (const name of ['Atta, Rice & Dal','Oil, Ghee & Masala','Dairy & Bread','Sauces & Spreads'])
      assert.ok(categoryLabels.includes(name),name);
    assert.ok(!categoryLabels.includes('Meat & Fish'));
    assert.equal(await picker.locator('[data-i="eggs"]').count(),0);
    assert.deepEqual(await subtabs.allTextContents(),[
      'Fresh Vegetables','Fresh Fruits','Coriander & Others','Exotics'
    ]);
    const vegetables=await ids();
    const onions=['onion','pearlonion','springonion'];
    assert.deepEqual(vegetables.slice(0,3),onions,'onion varieties must be consecutive');
    for(const seasonal of ['cauliflower','peas','methi','pumpkin'])assert.ok(vegetables.includes(seasonal),seasonal);
    for (const [sub,id] of [[0,'potato'],[1,'mango'],[2,'garlic'],[3,'mushroom']]) {
      await subtabs.nth(sub).click();
      assert.equal(await picker.locator(`.pantry-grid [data-i="${id}"]`).count(),1,`${id} in subcategory ${sub}`);
    }

    await category('Atta, Rice & Dal').click();
    assert.deepEqual(await subtabs.allTextContents(),['Rice & Poha','Dal & Pulses','Atta & Flours','Grains & Staples','Noodles & Batters']);
    for (const [sub,id] of [[0,'rice'],[1,'toor'],[2,'bajra'],[3,'millet'],[4,'vermicelli']]){
      await subtabs.nth(sub).click();
      assert.ok((await ids()).includes(id),`${id} in grain subcategory ${sub}`);
    }
    await subtabs.nth(1).click();
    await picker.locator('[data-pantry-bulk="all"]').click();
    assert.equal(await picker.locator('.pantry-grid [aria-pressed="true"]').count(),(await ids()).length);
    await subtabs.nth(0).click();
    assert.equal(await picker.locator('.pantry-grid [data-i="rice"]').getAttribute('aria-pressed'),'false',
      'select all affects only the visible dal subcategory');
    await category('Oil, Ghee & Masala').click();
    assert.deepEqual(await subtabs.allTextContents(),['Salt/Sugar/Oil/Ghee','Ground Masala','Khada Masala']);
    const masalaItems=[
      ['salt','blacksalt','rocksalt','sugar','brownsugar','icingsugar','jaggery','datejaggery','mishri','ghee','oil'],
      ['redchillipowder','biryanimasala','paprika'],
      ['cuminseeds','panchphoron','oregano','sabjaseeds']
    ];
    const visibleMasala=[];
    for (const [sub,expected] of masalaItems.entries()){
      await subtabs.nth(sub).click();
      const visible=await ids();
      visibleMasala.push(...visible);
      for(const id of expected)assert.ok(visible.includes(id),`${id} in masala subcategory ${sub}`);
    }
    assert.deepEqual(visibleMasala.sort(),await page.evaluate(()=>
      CATS.find(([group])=>group==='Oil, Ghee & Masala')[1].map(([id])=>id).sort()));
    assert.equal(await picker.locator('.pantry-grid [data-i="panchphoron"]').getAttribute('aria-pressed'),'true');
    await subtabs.nth(0).click();
    assert.equal(await picker.locator('.pantry-grid [data-i="sugar"]').getAttribute('aria-pressed'),'true');
    await picker.locator('[data-pantry-bulk="none"]').click();
    assert.equal(await picker.locator('.pantry-grid [data-i="salt"]').getAttribute('aria-pressed'),'true');
    assert.equal(await picker.locator('.pantry-grid [data-i="sugar"]').getAttribute('aria-pressed'),'false');
    await subtabs.nth(2).click();
    assert.equal(await picker.locator('.pantry-grid [data-i="panchphoron"]').getAttribute('aria-pressed'),'true');

    await category('Dairy & Bread').click();
    assert.deepEqual(await subtabs.allTextContents(),['Milk and Bread','Paneer & Cheese']);
    const milkAndBread=await ids();
    for(const id of ['milk','bread','pav','kulcha','tortillas','preparedrotis','tofu','soyachaap']){
      assert.ok(milkAndBread.includes(id),`${id} in Milk and Bread`);
    }
    for(const id of ['bread','tofu']){
      assert.equal(await picker.locator(`.pantry-grid [data-i="${id}"]`).getAttribute('aria-pressed'),'true');
    }
    await subtabs.nth(1).click();
    assert.ok((await ids()).includes('paneer'));
    await page.evaluate(()=>{ nonveg=true;renderPantrySlides(); });
    const nonvegLabels=await picker.locator('.pantry-tabs .fl').allTextContents();
    assert.ok(nonvegLabels.includes('Dairy, Bread & Eggs'));
    assert.ok(nonvegLabels.includes('Meat & Fish'));
    await category('Dairy, Bread & Eggs').click();
    assert.deepEqual(await subtabs.allTextContents(),['Milk and Bread','Paneer & Cheese','Eggs']);
    await subtabs.filter({hasText:'Eggs'}).click();
    assert.equal(await picker.locator('.pantry-grid [data-i="eggs"]').count(),1);
  } finally { await context.close(); }
});

test('the cart rotates 1–2 missing-ingredient dishes in a three-column mobile grid', async () => {
  const {page, context} = await open({width: 390, height: 844}, {isMobile: true, hasTouch: true});
  try {
    await page.evaluate(() => {
      have = {carrot: 1};
      cart = {milk: 1, ghee: 1, sugar: 1};
      cartMeals = [];
      all();
      setView('order');
    });
    const suggestion = page.locator('.cart-suggestion');
    const dishes = suggestion.locator('.cart-dish-card');
    assert.equal(await dishes.count(), await page.evaluate(() => cartDishes(Infinity).length));
    const firstThree = await dishes.evaluateAll(cards => cards.slice(0, 3).map(el => ({
      x: Math.round(el.getBoundingClientRect().left),
      y: Math.round(el.getBoundingClientRect().top),
    })));
    assert.equal(firstThree.length,3);
    assert.equal(firstThree[0].y, firstThree[1].y, 'first two dishes share a row');
    assert.equal(firstThree[1].y, firstThree[2].y, 'third dish shares the row');
    assert.ok(firstThree[2].x > firstThree[1].x && firstThree[1].x > firstThree[0].x, 'three distinct columns');
    assert.equal(await suggestion.locator('.cart-dishes').evaluate(el =>
      getComputedStyle(el).gridTemplateColumns.split(' ').length), 3);
    assert.equal(await dishes.evaluateAll(cards => cards.every(card => {
      const rows = [...card.querySelectorAll('[data-cart-add-ingredient]')];
      return rows.length >= 1 && rows.length <= 2 &&
        rows.every(button => !have[button.dataset.cartAddIngredient] && !cartQuantity(button.dataset.cartAddIngredient));
    })), true);

    const opener = dishes.locator('button.dish-opener:has(img)').first();
    const name = await opener.locator('.cart-dish-name').textContent();
    const modal = page.locator('#dtray');
    await opener.locator('img').tap();
    assert.equal(await modal.locator('h2').textContent(), name);
    const fromPhoto = await modal.locator('.dt-b').textContent();
    assert.equal(await modal.locator('.steps').getAttribute('open'), '');
    await modal.getByRole('button', {name: 'Close recipe'}).tap();
    await opener.locator('.cart-dish-name').tap();
    assert.equal(await modal.locator('.dt-b').textContent(), fromPhoto);
    await page.keyboard.press('Escape');
    await modal.waitFor({state:'hidden'});

    const before = await dishes.locator('.cart-dish-name').allTextContents();
    const firstNeeded = await dishes.first().locator('[data-cart-add-ingredient]').evaluateAll(buttons =>
      buttons.map(button => button.dataset.cartAddIngredient));
    await dishes.first().locator('.cart-add-dish').tap();
    const after = await dishes.locator('.cart-dish-name').allTextContents();
    assert.equal(after.includes(before[0]), false, 'selected dish disappears');
    assert.equal(new Set(after).size, await page.evaluate(() => cartDishes(Infinity).length));
    assert.ok(after.every(name => name !== before[0]), 'selected dish is removed without trimming the remaining suggestions');
    assert.equal(await page.locator('.cart-group').filter({hasText: before[0]}).count(), 1);
    assert.deepEqual(await page.evaluate(ids => ids.map(id => cartQuantity(id)), firstNeeded),
      firstNeeded.map(() => 1));
    assert.deepEqual(await page.evaluate(() => ['milk', 'ghee', 'sugar'].map(cartQuantity)), [1, 1, 1]);

    const partialName = await dishes.evaluateAll(cards => cards.find(card =>
      card.querySelectorAll('[data-cart-add-ingredient]').length === 2)?.querySelector('.cart-dish-name')?.textContent || '');
    assert.ok(partialName, 'a dish requiring two more items remains available');
    await dishes.filter({hasText: partialName}).locator('[data-cart-add-ingredient]').first().tap();
    assert.equal((await dishes.locator('.cart-dish-name').allTextContents()).includes(partialName), false);
    const partialGroup = page.locator('.cart-group').filter({hasText: partialName});
    assert.equal(await partialGroup.count(), 1);
    assert.equal(await partialGroup.locator('[data-cart-add-listed]').count(), 1,
      'the unadded ingredient stays accessible in the selected dish');

    const milkRow = page.locator('.cart-items [data-cart-item="milk"]').first();
    await milkRow.getByRole('button', {name: 'Increase quantity for Milk'}).tap();
    assert.equal(await milkRow.locator('output').textContent(), '2');

    const snapshot = () => page.locator('.cart-group').evaluateAll(groups => groups.map(group => ({
      name: group.querySelector('.cart-dish-name').textContent,
      rows: [...group.querySelectorAll('li')].map(row => [
        row.dataset.cartItem || row.querySelector('[data-cart-add-listed]').dataset.cartAddListed,
        Number(row.querySelector('output')?.textContent || 0)
      ])
    })));
    const saved = await snapshot();
    const pending = await partialGroup.locator('[data-cart-add-listed]').getAttribute('data-cart-add-listed');
    await page.reload({waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => window.MFREADY === true);
    await page.locator('.tabbar [data-view="order"]').tap();
    assert.deepEqual(await snapshot(), saved);
    const total = Number(await page.locator('#cbadge').textContent());
    await partialGroup.locator('[data-cart-add-listed]').tap();
    assert.equal(await partialGroup.locator('[data-cart-item="' + pending + '"] output').textContent(), '1');
    const rowCount = await partialGroup.locator('li').count();
    assert.equal(await partialGroup.locator('.cart-group-heading small').textContent(), rowCount+' of '+rowCount+' ingredients in cart');
    assert.equal(Number(await page.locator('#cbadge').textContent()), total + 1);
    assert.equal(await page.locator('.cart-items [data-cart-item="milk"]').first().locator('output').textContent(), '2');

    const order = page.getByRole('link', {name: 'Order from Blinkit'});
    assert.equal(await order.isVisible(), true);
    assert.equal(await order.getAttribute('href'), 'https://blinkit.com/');
    assert.equal(await page.locator('#cart > :last-child').textContent(), 'Order from Blinkit');
    assert.equal(await page.locator('#cartCard input, #cartCard li a').count(), 0);

    while (await page.locator('[data-cart-remove-dish]').count())
      await page.locator('[data-cart-remove-dish]').first().tap();
    const decrease = page.locator('[data-cart-quantity="-1"]');
    while (await decrease.count()) await decrease.first().tap();
    assert.equal(await page.locator('#cbadge').textContent(), '');
    assert.equal(await page.locator('#cartCount').textContent(), '');
    assert.equal(await order.count(), 0);
    assert.equal(await dishes.count(), await page.evaluate(() => cartDishes(Infinity).length), 'an empty cart offers all eligible shopping suggestions');
  } finally {
    await context.close();
  }
});

test('the home carousel rotates, supports manual navigation and opens Christmas recipes', async () => {
  const {page, context} = await open({width: 390, height: 844}, {reducedMotion: 'no-preference', hasTouch: true, serviceWorkers: 'block'});
  try {
    const dots = page.locator('.hero-dot');
    assert.equal(await dots.count(), 4);
    await page.waitForFunction(() => document.querySelectorAll('.hero-dot')[1].ariaCurrent === 'true');
    await page.waitForFunction(() => document.querySelectorAll('.hero-dot')[2].ariaCurrent === 'true');
    await dots.nth(0).tap();
    assert.equal(await dots.nth(0).getAttribute('aria-current'), 'true');

    await page.emulateMedia({reducedMotion: 'reduce'});
    await dots.nth(3).tap();
    await page.locator('#winter-link').tap();
    await page.locator('#winter-recipes article').first().waitFor();
    await page.locator('#winter-back').tap();
    await page.locator('#winter-page').waitFor({state:'hidden'});
    assert.deepEqual(await page.evaluate(() => MEALS.filter(m => m[0] === 'Oats Idli').map(recipeLabels)), [['South Indian', 'Kids Lunchbox']]);
    await dots.nth(2).tap();
    assert.equal(await dots.nth(2).getAttribute('aria-current'), 'true');
    await page.locator('.hero-christmas').tap({position:{x:340,y:40}});
    const collection = page.locator('#christmas-page');
    await collection.waitFor();
    assert.equal(new URL(page.url()).hash, '#christmas');
    const cards = collection.locator('article');
    assert.deepEqual((await cards.locator('h3').allTextContents()).sort(),
      await page.evaluate(() => MEALS.filter(m => m[8].includes('Christmas')).map(m => m[0]).sort()));
    assert.equal(await cards.count(), 12);
    const boxes = await cards.evaluateAll((nodes,cols) => nodes.slice(0,cols+1).map(n => ({x:n.offsetLeft,y:n.offsetTop})),MOBILE_RECIPE_COLUMNS);
    assert.equal(boxes.length,MOBILE_RECIPE_COLUMNS+1);
    for(let i=1;i<MOBILE_RECIPE_COLUMNS;i++){
      assert.equal(boxes[i].y,boxes[0].y,'all three seasonal cards share a row');
      assert.ok(boxes[i].x>boxes[i-1].x,'seasonal cards progress horizontally');
    }
    assert.ok(boxes[MOBILE_RECIPE_COLUMNS].y>boxes[0].y,'fourth card wraps onto the next row');
    assert.equal(boxes[MOBILE_RECIPE_COLUMNS].x,boxes[0].x);
    await page.waitForFunction(() => document.querySelectorAll('#christmas-recipes .recipe-photo').length === 12);
    await cards.first().locator('img').evaluate(img => img.decode());
    assert.equal(await page.locator('#planner').isVisible(), false);

    const cooler = cards.filter({hasText:'Christmas Orange Mint Cooler'});
    await page.evaluate(() => { have.orange = 1; delete have.mint; delete cart.mint; all(); });
    assert.match(await cooler.locator('p').first().innerText(), /Orange/i);
    await cooler.getByRole('button', {name:'Add missing ingredients'}).tap();
    assert.deepEqual(await page.evaluate(() => [cartQuantity('mint'), cartQuantity('orange')]), [1,0]);
    await cooler.getByRole('button', {name:'View recipe'}).tap();
    assert.equal(await page.locator('#dish-title').innerText(), 'Christmas Orange Mint Cooler');
    const modal = page.locator('#dtray');
    await modal.locator('[data-recipe-language="hi"]').tap();
    await page.waitForFunction(() => /\p{Script=Devanagari}/u.test(document.querySelector('#dtray .steps ol').textContent));
    assert.match(await modal.locator('.steps ol').innerText(), /[अ-ह]/);
    await modal.getByRole('button', {name:'English', exact:true}).tap();
    assert.equal(await modal.locator('.steps ol').locator('..').getAttribute('lang'), 'en');
    await page.locator('#dish-detail-close').tap();
    await collection.getByRole('button', {name:'Shopping list'}).tap();
    await page.locator('[data-vs="order"][role="dialog"]').waitFor();
    assert.equal(await page.locator('.tabbar').isVisible(), true, 'seasonal shopping also exposes the navigator');
    await page.keyboard.press('Escape');
    await page.reload();
    await collection.waitFor();
    assert.equal(await cooler.getByRole('button', {name:'Added ✓'}).isDisabled(), true);
    await collection.getByRole('link', {name:'Back to home'}).tap();
    await collection.waitFor({state:'hidden'});
    assert.equal(await page.locator('#rq').inputValue(), '');
    await page.goForward();
    await collection.waitFor();
    await page.goBack();
    await collection.waitFor({state:'hidden'});

    const audit = await page.evaluate(() => ({
      missing: SEASONAL_RECIPES.flatMap(recipe => recipe.pantry.filter(id => !NAME[id.replace(/\?$/, '')])),
      sindhi: MEALS.filter(recipe => regionOf(recipe) === 'Sindhi').map(recipe => recipe[0]),
    }));
    assert.deepEqual(audit.missing, []);
    assert.ok(audit.sindhi.includes('Dal Pakwan'));
    assert.ok(audit.sindhi.includes('Sai Bhaji'));
  } finally {
    await context.close();
  }
});

test('recipe selection preserves shared milk and decrementing to zero survives reload', async () => {
  const {page, context} = await open();
  try {
    await page.evaluate(() => {
      const halwa = MEALS.find(m => m[0] === 'Gajar Halwa');
      have = Object.fromEntries(recipeRequiredIds(halwa).filter(id => id !== 'milk').map(id => [id, 1]));
      cart = {milk: 3};
      cartMeals = [{name: 'Milk for breakfast', ingredients: ['milk'], added: ['milk']}];
      all();
    });
    await page.locator('#rq').fill('gajar halwa');
    await page.locator('#results [data-recipe="Gajar%20Halwa"] > summary').first().click();
    // The recipe tray deliberately has no bulk Add to Order button. Exercise
    // the same shared-cart grouping through the underlying dish action.
    await page.evaluate(() => {
      const recipe = MEALS.find(m => m[0] === 'Gajar Halwa');
      toggleRecipeIngredients(dishState(recipe).x,recipe[0],recipe[5]);
    });
    assert.equal(await page.locator('#cart .cart-group').filter({hasText:'Gajar Halwa'}).count(),1);
    await page.evaluate(() => {
      const recipe = MEALS.find(m => m[0] === 'Gajar Halwa');
      toggleRecipeIngredients(dishState(recipe).x,recipe[0],recipe[5]);
    });
    await page.reload();
    await page.locator('.tabbar [data-view="order"]').click();
    const group = page.locator('.cart-group');
    assert.equal(await group.locator('.cart-dish-name').textContent(), 'Milk for breakfast');
    const decrease = group.locator('[data-cart-quantity="-1"]');
    for (const n of [3, 2, 1]) {
      assert.equal(await group.locator('output').textContent(), String(n));
      assert.equal(await page.locator('#cbadge').textContent(), String(n));
      await decrease.click();
    }
    await page.reload();
    await page.locator('.tabbar [data-view="order"]').click();
    assert.equal(await group.locator('[data-cart-add-listed]').getAttribute('data-cart-add-listed'), 'milk');
    assert.equal(await page.locator('#cartCount').textContent(), '');
    assert.equal(await page.locator('#cbadge').textContent(), '');
    assert.equal(await page.locator('.order-blinkit').count(), 0);
  } finally { await context.close(); }
});

test('cart recomputes exact alternatives under vegetarian and Christmas filters', async () => {
  const {page, context} = await open();
  try {
    await page.evaluate(() => {
      const dish = (name, ids, occasion = 'Christmas') => [name, 1, 5, 0, 0, ids, 'Everyday', 0, [occasion], ''];
      MEALS = [
        dish('Carrot dish', ['carrot', 'milk']), dish('Milk dish', ['milk']),
        dish('Holiday rice', ['milk', 'rice', 'peas']), dish('Egg curry', ['eggs']),
        dish('Daily oats', ['oats'], 'Daily')
      ];
      nonveg = false; OS = {Christmas: 1}; TS = {}; RS = {};
      have = {carrot: 1}; cart = {}; cartMeals = [];
      setView('order');
    });
    const cards = page.locator('.cart-dish-card');
    const choices = () => cards.evaluateAll(nodes => nodes.map(card => [
      card.querySelector('.cart-dish-name').textContent,
      [...card.querySelectorAll('[data-cart-add-ingredient]')].map(button => button.dataset.cartAddIngredient)
    ]));
    assert.deepEqual(await choices(), [['Carrot dish', ['milk']], ['Milk dish', ['milk']]]);
    await cards.first().locator('.cart-add-dish').click();
    assert.deepEqual(await choices(), [['Holiday rice', ['rice', 'peas']]]);
    await cards.first().locator('.cart-add-dish').click();
    assert.deepEqual(await choices(), []);
    assert.equal(await page.locator('.cart-group').count(), 2);
  } finally { await context.close(); }
});

test('v28 installed cart upgrades and can finish a saved dish offline', {timeout:45_000}, async () => {
  servePreviousRelease = true;
  let context;
  try {
    const opened = await open(undefined,{serviceWorkers:'allow'}); context = opened.context;
    const page = opened.page;
    await page.evaluate(() => navigator.serviceWorker.register('./sw.js'));
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => caches.open('other-app-cache').then(() => true));
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert.ok((await page.evaluate(() => caches.keys())).includes('hatri-v28-dynamic-cart-dishes'));
    await page.evaluate(() => {
      have = {carrot: 1}; cart = {milk: 2, ghee: 1};
      const recipe = MEALS.find(m => m[0] === 'Gajar Halwa');
      cartMeals = [{name: recipe[0], ingredients: requiredCartIngredients(recipe[5]), added: ['milk','ghee']}];
      all();
    });
    const savedBeforeUpgrade = await page.evaluate(() => JSON.parse(localStorage.getItem(LS) || 'null'));
    assert.equal(savedBeforeUpgrade?.have?.carrot, 1, 'old release persisted pantry before upgrade');
    assert.equal(savedBeforeUpgrade?.cart?.milk, 2, 'old release persisted shopping cart before upgrade');
    assert.equal(savedBeforeUpgrade?.cartMeals?.[0]?.name, 'Gajar Halwa', 'old release persisted selected dish before upgrade');
    // Prior releases stored viewed recipe photos alongside the app shell.
    await page.evaluate(async () => {
      const photo = 'images/gajar-halwa.webp?v=38';
      const oldShell = await caches.open('hatri-v28-dynamic-cart-dishes');
      await oldShell.put(photo, await fetch(photo));
    });
    servePreviousRelease = false;
    await page.evaluate(async () => {
      const changed = new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, {once:true}));
      await (await navigator.serviceWorker.ready).update();
      await changed;
      const worker = navigator.serviceWorker.controller;
      await new Promise(resolve => {
        const activated = () => { if (worker.state === 'activated') resolve(); };
        worker.addEventListener('statechange', activated);
        activated();
      });
    });
    const upgraded = await page.evaluate(() => caches.keys());
    assert.ok(upgraded.includes('other-app-cache'));
    assert.equal(upgraded.includes('hatri-v28-dynamic-cart-dishes'), false);
    const savedAfterUpgrade = await page.evaluate(() => JSON.parse(localStorage.getItem(LS) || 'null'));
    assert.equal(savedAfterUpgrade?.cartMeals?.[0]?.name, 'Gajar Halwa', 'service-worker activation retained locally saved dish');
    await context.addInitScript(() => {
      window.__cartStorageAtOfflineStartup = localStorage.getItem('pantry-proto-v1');
    });
    // Complete the old-to-new app migration while online, as an ordinary PWA
    // update does. Then test that its fully loaded new shell works offline.
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.MFREADY === true);
    await page.locator('#startupLoader').waitFor({state:'hidden'});
    assert.equal(await page.locator('#hatriWelcome').isVisible(),false,'existing user must not see onboarding after online upgrade');
    const completedWelcome=await page.evaluate(()=>sessionStorage.getItem('hatri-welcome-v1'));
    assert.ok(['account','returning','guest'].includes(completedWelcome),'completed choice is mirrored before offline reload');
    const savedAfterOnlineReload = await page.evaluate(() => JSON.parse(localStorage.getItem(LS) || 'null'));
    assert.equal(savedAfterOnlineReload?.cartMeals?.[0]?.name, 'Gajar Halwa',
      'new app restored the old cart before going offline');
    disconnectOrigin = true;
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.MFREADY === true);
    await page.locator('#startupLoader').waitFor({state:'hidden'});
    assert.equal(await page.locator('#hatriWelcome').isVisible(),false,'welcome must not reopen over a returning user on offline reload');
    await page.locator('.tabbar [data-view="order"]').click();
    const group = page.locator('.cart-group');
    const offlineState = await page.evaluate(() => ({
      saved: JSON.parse(localStorage.getItem(LS)||'null'),
      loaded: cartMeals, version: typeof tableSelections,
      group: document.querySelector('.cart-group')?.outerHTML.slice(0,600)||null,
      worker: navigator.serviceWorker.controller?.scriptURL||null,
      storedAtStartup: window.__cartStorageAtOfflineStartup,
    }));
    offlineState.savedBeforeUpgrade = savedBeforeUpgrade.cartMeals;
    offlineState.savedAfterUpgrade = savedAfterUpgrade.cartMeals;
    assert.equal(await group.count(),1,'offline cart after upgrade: '+JSON.stringify(offlineState));
    assert.equal(await group.locator('.cart-dish-name').textContent(), 'Gajar Halwa');
    await group.locator('[data-cart-add-listed="sugar"]').click();
    assert.equal(await group.locator('[data-cart-item="milk"] output').textContent(), '2');
    assert.equal(await group.locator('[data-cart-item="sugar"] output').textContent(), '1');
    await group.locator('.dish-opener').click();
    assert.equal(await page.locator('#dtray h2').textContent(), 'Gajar Halwa');
    // WebKit can fail decoding a recipe photo after migrating a very old
    // service-worker cache. A missing image must show Hatri's visible fallback;
    // the recipe and saved shopping actions still work fully offline.
    const photoDecoded = await page.locator('#dtray[open] .dt-photo img').evaluate(async image => {
      try { await image.decode(); return true; } catch { return false; }
    });
    if (!photoDecoded) {
      await page.locator('#dtray[open] .dt-photo img[hidden]').waitFor({state:'attached'});
      assert.equal(await page.locator('#dtray[open] .recipe-photo-fallback').isVisible(),true,
        'a failed offline photo decode shows a visible recipe fallback');
    }
    assert.ok(await page.locator('#dtray .steps ol li').count() > 0);
  } finally { servePreviousRelease = false; disconnectOrigin = false; await context?.close(); }
});

test('Hindi cart controls remain tappable at 320 and 390 pixels with a failed photo', async () => {
  for (const width of [320, 390]) {
    const {page, context} = await open({width, height: 844}, {isMobile: true, hasTouch: true, serviceWorkers: 'block'});
    try {
      await page.evaluate(() => {
        const recipe = MEALS.find(m => m[0] === 'Gajar Halwa');
        MEALS = [recipe];
        TS = {}; OS = {}; RS = {};
        have = {carrot: 1, sugar: 1, cardamom: 1}; cart = {}; cartMeals = [];
        IMG[pslug(recipe[0])] = 'missing-cart-regression.webp';
        setLang('hi'); setView('order');
      });
      const card = page.locator('.cart-dish-card');
      const photo = card.locator('.cart-thumbnail img');
      await card.scrollIntoViewIfNeeded();
      assert.equal(await photo.count(), 1);
      await photo.waitFor({state:'hidden'});
      assert.equal(await card.locator('.cart-thumbnail').isVisible(), true);
      await page.waitForFunction(() => document.querySelector('.cart-dish-name').textContent.includes('हलवा'));
      assert.match(await card.locator('.cart-dish-name').textContent(), /हलवा/);
      const buttons = card.locator('button');
      assert.equal(await buttons.count(), 5);
      for (const button of await buttons.all()) {
        await button.tap({trial:true});
        const rect = await button.boundingBox(), outer = await card.boundingBox();
        assert.ok(rect.x >= outer.x - 1 && rect.x + rect.width <= Math.min(width, outer.x + outer.width) + 1);
      }
      await card.locator('[data-cart-add-ingredient]').first().tap();
      await page.locator('.cart-group [data-cart-add-listed]').tap();
      assert.equal(await page.locator('.cart-group output').count(), 2);
    } finally { await context.close(); }
  }
});

async function openWinterCollection(page) {
  await page.getByRole('button', {name: 'Show winter recipes slide'}).click();
  await page.getByRole('link', {name: 'Winter recipes & soups'}).click();
}

test('winter collection registers 64 unique recipes with working images and pantry ingredients', async () => {
  const {page, context} = await open();
  try {
    await openWinterCollection(page);
    const winter = page.locator('#winter-page');
    await winter.waitFor();
    assert.equal(new URL(page.url()).hash, '#winter');
    assert.equal(await winter.locator('article').count(), 59);
    assert.equal(await winter.getByRole('heading', {name: 'Soups', exact: true}).count(), 1);
    await winter.getByLabel('Include meat and egg recipes').check();
    assert.equal(await winter.locator('article').count(), 64);

    await page.waitForFunction(() => WINTER_RECIPES.every(recipe => IMG[pslug(recipe.name)]));
    const audit = await page.evaluate(async () => {
      const recipes = WINTER_RECIPES.concat(NORTH_INDIA_RECIPES.filter(recipe => recipe.season === 'Winter'));
      const groups = recipes.map(recipe => MEALS.filter(m => m[0] === recipe.name));
      const missing = recipes.flatMap(recipe => recipe.pantry.filter(id => !NAME[id.replace(/\?$/, '')]));
      const filenames = recipes.map(recipe => photoSrc(IMG[pslug(recipe.name)]));
      const pictures = await Promise.all(filenames.map(async filename => {
        const photo = new Image();
        photo.src = filename;
        await photo.decode();
        return [photo.naturalWidth, photo.naturalHeight];
      }));
      return {
        counts: groups.map(group => group.length),
        missing,
        tagged: groups.every(group => group[0]?.[8].includes('Winter')),
        soups: WINTER_RECIPES.filter(recipe => recipe.soup).length,
        images: new Set(filenames).size,
        dimensions: pictures.every(([width, height]) => width >= 500 && height >= 500)
      };
    });
    assert.deepEqual(audit, {counts: Array(64).fill(1), missing: [], tagged: true,
      soups: 24, images: 64, dimensions: true});
    const soup = winter.locator('article').filter({has: page.getByRole('heading', {name: 'Carrot Ginger Soup', exact: true})});
    await soup.getByRole('button', {name: 'View recipe'}).click();
    await page.locator('#dtray[open]').waitFor();
    assert.match(await page.locator('#dish-detail-body').innerText(), /500 g carrots/);
    assert.match(await page.locator('#dish-detail-body').innerText(), /Simmer covered/);
    await page.locator('#dish-detail-close').click();
    await soup.getByRole('button', {name: 'Add missing ingredients'}).click();
    assert.equal(await soup.getByRole('button', {name: 'Added ✓'}).isDisabled(), true);
    await winter.getByRole('link', {name: 'Back to home'}).click();
    await winter.waitFor({state: 'hidden'});
    await page.goForward();
    await winter.waitFor();
  } finally {
    await context.close();
  }
});

test('activity writes are opt-in, scoped to the signed-in account and omit search text', async () => {
  const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
    // Exercise auth.js and activity.js together with a local Firebase transport.
    const modules = {
      'firebase-app.js': 'export const initializeApp = () => ({});',
      'firebase-auth.js': `
        const auth = { currentUser: { uid: "test-one" } };
        export const getAuth = () => auth, initializeAuth = () => auth, browserPopupRedirectResolver = {}, browserLocalPersistence = {}, setPersistence = async () => {};
        export const GoogleAuthProvider = class {}, OAuthProvider = class { addScope() {} }, signInWithPopup = async () => {}, signInWithCredential = async () => {}, updateProfile = async () => {}, reauthenticateWithCredential = async () => { throw Error("Unexpected native reauthentication in web activity fixture"); }, connectAuthEmulator = () => {};
        export function onAuthStateChanged(auth, callback) {
          window.testAuth = uid => { auth.currentUser = uid ? { uid } : null; return callback(auth.currentUser); };
          window.testAuth(auth.currentUser.uid);
        }
        export const signOut = () => window.testAuth(null);
      `,
      'firebase-firestore.js': `
        window.activityWrites = [];
        export const getFirestore = () => ({}), doc = (db, ...path) => path;
        export const getDoc = async () => ({exists: () => false});
        export const serverTimestamp = () => "server-time", Timestamp = { fromMillis: millis => millis };
        export const collection = () => ({}), addDoc = async () => ({id: "test-video"});
        export const limit = value => value, onSnapshot = () => () => {}, orderBy = value => value;
        export const query = (...values) => values, connectFirestoreEmulator = () => {};
        export const runTransaction = async (db, update) => update({get:getDoc,set:() => {}});
        export const setDoc = async (path, data) => {
          if (path[2] === "activityConsent") window.testConsent = {path,data};
        };
      
      export const getDocFromServer = getDoc;
    `,
      'firebase-functions.js': `
        export const getFunctions = () => ({}), connectFunctionsEmulator = () => {};
        export const httpsCallable = (_, name) => async data => {
          window.activityWrites.push({name,data,consent:window.testConsent});
        };
      `,
    };
    await context.route('https://www.gstatic.com/firebasejs/**', route => {
      const filename = new URL(route.request().url()).pathname.split('/').at(-1);
      return route.fulfill({contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin': '*'}, body: modules[filename]});
    });
    const page = await context.newPage();
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => typeof window.testAuth === 'function');

    const profile = page.locator('[data-rr-profile-open]');
    const consent = page.getByLabel('Share activity to help improve Hatri');
    await profile.click();
    assert.equal(await consent.isChecked(), false);
    assert.deepEqual(await page.evaluate(() => activityWrites), []);
    await consent.check();
    await page.getByRole('button', {name: 'Close profile'}).click();
    await page.locator('#rq').fill('test-only search text');
    await page.waitForFunction(() => activityWrites.some(({data}) => data.event === 'recipe_search'));
    await page.locator('#rq').fill('');
    await openWinterCollection(page);
    await page.locator('#winter-recipes').getByRole('button', {name: 'View recipe'}).first().click();
    const records = await page.evaluate(() => activityWrites);
    assert.deepEqual(records.map(({data}) => [data.event, data.surface, data.detail]), [
      ['page_view', 'recipes', ''], ['recipe_search', 'recipes', ''],
      ['page_view', 'winter', ''], ['recipe_open', 'winter', 'roasted-cauliflower-soup']
    ]);
    assert.ok(records.every(({name, data, consent}, index) =>
      name === 'recordActivity' && data.sessionId === records[0].data.sessionId && data.sequence === index + 1 &&
      consent.path.join('/') === `users/test-one/activityConsent/${data.clientId}` &&
      consent.data.enabled === true && consent.data.updatedAt === 'server-time'
    ));
    await page.locator('#dish-detail-close').click();
    await page.locator('#winter-back').click();
    await profile.click();
    await consent.uncheck();
    const beforeOptOut = await page.evaluate(() => activityWrites.length);
    await page.getByRole('button', {name: 'Close profile'}).click();
    await openWinterCollection(page);
    await page.evaluate(() => testAuth('test-two'));
    await page.locator('#winter-back').click();
    await profile.click();
    assert.equal(await consent.isChecked(), false);
    assert.equal(await page.evaluate(() => activityWrites.length), beforeOptOut);
  } finally {
    await context.close();
  }
});


test('minimal Table separates Earlier, confirms only earlier dishes, and leaves Tomorrow blank', async () => {
  const {page,context}=await open({width:390,height:844},{serviceWorkers:'block'});
  try {
    await page.evaluate(()=>{
      const now=new Date(),old=normalizeTableSelections([{kind:'dish',name:'Jeera Rice'}],now)[0];
      const previous=tableNew({kind:'dish',name:'Gajar Halwa'},new Date(now.getFullYear(),now.getMonth(),now.getDate()-1,12));
      tableSelections=[old,previous,tableNew({kind:'dish',name:'Aloo Jeera'},now)];save();renderTable();
    });
    await page.locator('.tabbar [data-view="table"]').click();
    const current=page.locator('[data-table-group="current"]'),earlier=page.locator('[data-table-group="earlier"]');
    assert.equal(await current.locator('.table-preview').count(),1);
    assert.equal(await current.locator('input[type="radio"]').count(),0);
    assert.equal(await earlier.locator('input[type="radio"]').count(),2);
    assert.equal(await page.locator('#table-list .table-progress,#table-list .table-date-row,#table-list .table-move').count(),0);
    await earlier.locator('input[data-table-choice$=":cooked"]').check();
    assert.equal(await page.evaluate(()=>tableSelections[0].outcomes[0].status),'cooked');
    await earlier.locator('input[data-table-choice$=":skipped"]').check();
    assert.equal(await page.evaluate(()=>tableSelections[0].outcomes[0].status),'skipped');
    await page.locator('[data-table-day="yesterday"]').click();
    assert.match(await page.locator('#table-list').innerText(),/Gajar Halwa/);
    assert.equal(await page.locator('#table-list .table-selection').count(),1);
    await page.locator('[data-table-day="tomorrow"]').click();
    assert.equal(await page.locator('#table-list .table-selection').count(),0);
    await page.locator('[data-table-day="today"]').click();
    assert.equal(await page.locator('#table-list .table-selection').count(),2);
  } finally {await context.close()}
});


test('unified Cook search scopes and compact pantry retain selection', async () => {
  const {page,context}=await open({width:390,height:844},{isMobile:true,hasTouch:true});
  try{
    const pantry=page.locator('#homePantryExplorer');
    await pantry.locator('summary').tap();
    await pantry.locator('.pantry-tabs button').filter({hasText:'Dairy & Bread'}).tap();
    const grid=pantry.locator('.pantry-grid');
    assert.ok(await grid.evaluate(el=>el.getBoundingClientRect().height<232),'pantry should not reserve 232px');
    assert.equal(await grid.locator('[data-i="khoya"]').count(),0);
    assert.equal(await pantry.locator('.pantry-search-shortcut').count(),0,'no redundant pantry search shortcut');
    const search=page.locator('#rq');
    await search.fill('paneer');
    assert.equal(await page.locator('[data-smart-scope="ingredients"]').getAttribute('aria-pressed'),'true');
    const paneer=page.locator('.smart-ingredients [data-i="paneer"]');
    if(await paneer.getAttribute('aria-pressed')==='false')await paneer.tap();
    assert.equal(await paneer.getAttribute('aria-pressed'),'true');
    await page.locator('[data-smart-scope="all"]').tap();
    assert.ok(await page.locator('.smart-ingredients').isVisible());
    assert.ok(await page.locator('#results .tgrid [data-recipe]').count());
    await page.locator('[data-smart-scope="recipes"]').tap();
    assert.equal(await page.locator('.smart-ingredients').count(),0);
    await search.fill('');
    assert.equal(await page.locator('.smart-search-scopes').count(),0);
    assert.ok(await pantry.isVisible());
  }finally{await context.close()}
});


test('R2-only production browse renders a bounded first page and expands without recomputing meals', {timeout:90_000}, async()=>{
  const originalStage=stagedSite;
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'hatri-r2-browse-'));
  let context,phase='build production package';
  const bounded=(promise,label)=>reelTestDeadline(promise,label,12_000);
  try{
    const build=spawnSync(process.execPath,['scripts/stage-site.cjs',dir],{
      cwd:root,env:{...process.env,HATRI_R2_IMAGE_DELIVERY:'1'},encoding:'utf8',timeout:30_000
    });
    assert.equal(build.status,0,build.stderr||build.stdout);
    stagedSite=dir;
    phase='create isolated browser context';
    context=await browser.newContext({viewport:{width:390,height:700},serviceWorkers:'block',reducedMotion:'reduce'});
    await context.addInitScript(() => { try { localStorage.setItem("hatri-welcome-v1","account"); } catch {} });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
    // Serve verified catalogue fixtures through the production cross-origin
    // URLs; the actual published package contains no photo binaries.
    await context.route('https://hatri-catalogue-images.kinjangid09.workers.dev/images/**',async route=>{
      const name=decodeURIComponent(new URL(route.request().url()).pathname);
      const file=path.resolve(root,'.'+name);
      if(!file.startsWith(path.join(root,'images')+path.sep))return route.abort();
      try{
        const data=await fs.readFile(file);
        return await route.fulfill({body:data,contentType:mime[path.extname(file)]||'image/webp',headers:{'Access-Control-Allow-Origin':'*','X-Hatri-Image-Source':'r2'}});
      }catch{return route.abort().catch(()=>{});}
    });
    await context.addInitScript(()=>{
      // Record the exact synchronous first render before scrolling or
      // intersection callbacks can expand the initial recommendation window.
      document.addEventListener('hatri:ready',()=>{
        window.initialBrowse={count:document.querySelectorAll('#results .mtile').length,
          dishes:document.querySelectorAll('#results details.tile').length,
          total:Number(document.querySelector('.meal-sets')?.dataset.totalMeals||0)};
      });
    });
    const page=await context.newPage();
    page.setDefaultTimeout(15_000);
    phase='load generated production page';
    await page.goto(new URL(releasePrefix,url).href,{waitUntil:'domcontentloaded',timeout:15_000});
    await page.waitForFunction(()=>window.initialBrowse&&window.MFREADY===true,null,{timeout:12_000,polling:100});
    phase='inspect initial render';
    const initial=await bounded(page.evaluate(()=>window.initialBrowse),phase);
    assert.ok(initial.total>9,'all eligible meals still counted');
    assert.equal(initial.count,9,'only nine initial meal cards');
    assert.ok(initial.dishes<=24,'bounded initial individual dish cards');
    phase='expand meal page and inspect cached calculations';
    const result=await bounded(page.evaluate(()=>{
      const before=browseSnapshot,old=mealPageLimit;
      mealPageLimit+=MEAL_BATCH;renderResults();
      return {reused:before===browseSnapshot,count:document.querySelectorAll('#results .mtile').length,
        expected:Math.min(old+MEAL_BATCH,browseSnapshot.meals.length),
        thumb:[...document.querySelectorAll('#results .mtile img.recipe-photo')].every(img=>new URL(img.src).searchParams.get('thumb')==='1')};
    }),phase);
    assert.equal(result.reused,true,'paging reuses computed recommendations');
    assert.equal(result.count,result.expected);
    assert.equal(result.thumb,true,'meal images use thumbnail routes');
    phase='check photographic placeholders and adaptive loading policy';
    const appearance=await bounded(page.evaluate(()=>{
      const category=document.querySelector('#slides .sl.photo-backed img.recipe-photo');
      const cell=document.querySelector('#results .mos .mc');
      return {category:!!category&&new URL(category.src).searchParams.get('thumb')==='1',
        hiddenFallback:!!cell&&getComputedStyle(cell,'::before').display==='none',
        neutral:!!cell&&getComputedStyle(cell).backgroundImage==='none',
        saveData:photoPrefetchPolicy({saveData:true}),slow:photoPrefetchPolicy({effectiveType:'3g'}),fast:photoPrefetchPolicy({effectiveType:'4g'})};
    }),phase);
    assert.deepEqual(appearance,{category:true,hiddenFallback:true,neutral:true,saveData:0,slow:0,fast:2});

    phase='check full-width dish image containers on desktop and mobile';
    for(const width of [1280,390]){
      await page.setViewportSize({width,height:700});
      const geometry=await bounded(page.evaluate(()=>{
        const tiles=[...document.querySelectorAll('#results .tgrid>details.tile[data-recipe]')].slice(0,6);
        return tiles.map(tile=>{
          const summary=tile.querySelector('summary'),photo=summary.querySelector('.ti');
          const t=tile.getBoundingClientRect(),s=summary.getBoundingClientRect(),p=photo.getBoundingClientRect();
          return {tile:t.width,summary:s.width,photo:p.width};
        });
      }),phase);
      assert.ok(geometry.length>0,'individual dish cards rendered');
      for(const g of geometry){assert.ok(g.photo>0&&Math.abs(g.tile-g.summary)<=3&&Math.abs(g.summary-g.photo)<=2,JSON.stringify(g));}
    }
    phase='verify eager thumbnail loads and has decoded pixels';
    const imageSelector='#results .mtile img.recipe-photo';
    const first=page.locator(imageSelector).first();
    assert.equal(await first.getAttribute('loading'),'eager');
    await page.waitForFunction(selector=>{const image=document.querySelector(selector);return !!image&&image.complete&&image.naturalWidth>0&&image.naturalHeight>0;},imageSelector,{timeout:12_000,polling:100});
  } catch(error){throw new Error('R2 production browser regression at '+phase+': '+error.message,{cause:error});}
  finally {
    stagedSite=originalStage;
    try{if(context)await bounded(context.close(),'close R2 browser context');}
    finally{await fs.rm(dir,{recursive:true,force:true});}
  }
});

test('recipe requirement quality: raw components, shortcuts, availability and recipe-only controls', async () => {
  const {page, context} = await open();
  try {
    const before=await page.evaluate(() => {
      have={};cart={};cartMeals=[];
      const wrap=MEALS.find(m=>m[0]==='Paneer Wrap');
      const ids=recipeRequiredIds(wrap);
      for(const id of ids)if(id!=='atta')have[id]=1;
      const trigger=document.createElement('button');document.body.append(trigger);
      showDishDetails(trigger,wrap);
      return {missing:dishState(wrap).x,ids, timing:recipeTiming(wrap),groups:CATS.length};
    });
    assert.deepEqual(before.missing,['atta']);
    assert.ok(!before.ids.includes('preparedrotis'));
    const area=page.locator('#dtray');
    assert.match(await area.locator('.recipe-ingredient-list').innerText(),/atta for 2 rotis/i);
    assert.match(await area.locator('ol').innerText(),/knead the atta.*hot tawa/is);
    assert.match(await area.locator('.recipe-availability').innerText(),/Ingredients to get/);
    await area.locator('[data-oi="atta"]').click();
    assert.deepEqual(await page.evaluate(()=>dishState(openDish).x),['atta']);
    await area.locator('[data-recipe-prepared]').click();
    assert.equal(await area.locator('[data-recipe-prepared]').getAttribute('aria-pressed'),'true');
    assert.equal(await area.locator('.recipe-ingredient-list').getByText(/atta for 2 rotis/).count(),0);
    assert.deepEqual(await page.evaluate(()=>dishState(openDish).x),[]);
    assert.ok(await page.evaluate(()=>recipeTiming(openDish).p+recipeTiming(openDish).c)<before.timing.p+before.timing.c);
    await area.locator('[data-recipe-prepared]').click();
    assert.deepEqual(await page.evaluate(()=>dishState(openDish).x),['atta']);
    await area.locator('[data-recipe-have="atta"]').click();
    assert.deepEqual(await page.evaluate(()=>dishState(openDish).x),[]);
    assert.equal(await page.evaluate(()=>cartQuantity('atta')),0);
    assert.match(await area.locator('.recipe-availability').innerText(),/Ready to cook/);
    const servings=Number(await area.locator('.recipe-servings strong').innerText());
    await area.locator('[data-recipe-serves="1"]').click();
    assert.equal(Number(await area.locator('.recipe-servings strong').innerText()),servings+1);
    assert.match(await area.locator('.recipe-ingredient-list').innerText(),/0\.75 cup atta/);
    const method = area.locator('ol li');
    const fullMethod = await method.allTextContents();
    assert.ok(fullMethod.length > 1, 'all cooking steps are visible together');
    assert.equal(await area.locator('[data-recipe-cook], .recipe-stepper, [data-recipe-use-first], .recipe-use-first').count(), 0);
    assert.match(await area.locator('.recipe-report').getAttribute('href'),/^mailto:.*Paneer%20Wrap/);
    assert.equal(await page.evaluate(()=>CATS.length),before.groups);
    const audit=await page.evaluate(()=>{
      const results={};
      for(const name of ['Paneer Pulao','Kaju Barfi','Chickpea Cucumber Salad','Samosa Chutney Sandwich','Amritsari Chole Samosa Chaat']){
        const recipe=MEALS.find(m=>m[0]===name);
        results[name]=recipeRequiredIds(recipe);
      }
      return results;
    });
    assert.ok(audit['Paneer Pulao'].includes('basmatirice')&&!audit['Paneer Pulao'].includes('rice'));
    assert.ok(audit['Kaju Barfi'].includes('cashews')&&!audit['Kaju Barfi'].includes('dryfruits'));
    assert.ok(audit['Chickpea Cucumber Salad'].includes('cookedchickpeas')&&!audit['Chickpea Cucumber Salad'].includes('chana'));
    for(const name of ['Samosa Chutney Sandwich','Amritsari Chole Samosa Chaat']){
      assert.ok(audit[name].includes('maida')&&!audit[name].includes('samosa'));
    }
    await area.locator('[data-recipe-serves="-1"]').click();
    assert.deepEqual(await method.allTextContents(), fullMethod, 'serving adjustments retain the complete method');
    await page.locator('#dish-detail-close').click();
    await area.waitFor({state:'hidden'});
    await page.evaluate(() => showDishDetails(document.body, MEALS.find(m=>m[0]==='Paneer Wrap')));
    assert.deepEqual(await method.allTextContents(), fullMethod, 'reopening preserves the full method');
    await area.locator('[data-recipe-language="hi"]').click();
    await page.waitForFunction(() => /\p{Script=Devanagari}/u.test(document.querySelector('#dtray .steps ol')?.textContent||''));
    assert.equal(await method.count(), fullMethod.length, 'Hindi retains every method step');
    assert.equal(await area.locator('[data-recipe-cook], [data-recipe-use-first]').count(), 0);
  } finally { await context.close(); }
});
