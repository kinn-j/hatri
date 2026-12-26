/* Optional public-web analytics. No Google request before explicit consent. */
(() => {
  'use strict';
  const id = 'G-V7HGBRD5DH', key = 'hatri-web-analytics-v1', disable = 'ga-disable-' + id;
  const origins = new Set(['https://hatri.app', 'https://www.hatri.app']);
  const paths = new Set(['/', '/indian-meal-planner/', '/indian-meal-planner-with-ingredients/', '/about-hatri/', '/what-to-cook-today/', '/recipe-finder/', '/hi/']);
  if (!origins.has(location.origin) || document.querySelector('meta[name="hatri-native-app"]') || window.HatriWebAnalytics) return;
  const path = location.pathname === '/index.html' ? '/' : location.pathname.replace(/\/index\.html$/, '/');
  const settings = path === '/analytics-settings/';
  const discovery = document.querySelector('meta[name="hatri-discovery"]')?.content;
  const aggregate = discovery === 'recipe' && /^\/(?:hi\/)?recipes\/[a-z0-9-]+\/$/.test(path) ? 'recipe'
    : discovery === 'ingredient' && /^\/ingredients\/[a-z0-9-]+\/$/.test(path) ? 'ingredient'
    : discovery === 'idea' && (path === '/discover/' || /^\/ideas\/[a-z0-9-]+\/$/.test(path)) ? 'idea' : null;
  if (!settings && !paths.has(path) && !aggregate) return;
  window.HatriWebAnalytics = true;
  const origin = 'https://hatri.app';
  const page = origin + (aggregate ? '/discover/' : path);
  const title = aggregate ? 'Hatri – '+aggregate+' discovery' : path === '/' ? 'Hatri – Indian Meal Planner' : 'Hatri – ' + path.slice(1, -1);
  const data = document.currentScript?.dataset || {};
  if (settings && new URLSearchParams(location.search).get('lang') === 'hi') document.documentElement.lang = 'hi';
  const label = (text, name) => document.documentElement.lang === 'hi'
    ? (window.HatriTranslation?.lookup(text) || data[name] || text) : text;
  function choice() {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function referrer() {
    try {
      const url = new URL(document.referrer);
      if (!['https:', 'http:'].includes(url.protocol)) return '';
      // Never transmit referrer queries, fragments or arbitrary private paths.
      if (origins.has(url.origin)) return origin + (paths.has(url.pathname) ? url.pathname : '/');
      return url.origin + '/';
    } catch { return ''; }
  }
  let started = false, count = 0, lastView = '';
  window[disable] = true;
  function gtag() { window.dataLayer.push(arguments); }
  function allowed() { return choice() === 'yes' && !window[disable] && navigator.onLine !== false; }
  function event(name, params = {}) {
    if (!started || !allowed() || count >= 150) return;
    count++;
    gtag('event', name, { ...params, send_to: id, page_location: page, page_referrer: referrer(), page_title: title });
  }
  function start() {
    if (settings || choice() !== 'yes' || navigator.onLine === false) return;
    if (started) { window[disable] = false; return; }
    // Do not install a second tag if the site is configured separately.
    if (window.gtag || document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) return;
    window[disable] = false;
    started = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = gtag;
    gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    gtag('js', new Date());
    gtag('config', id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: page, page_referrer: referrer(), page_title: title, cookie_flags: 'SameSite=Lax;Secure' });
    event('page_view');
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    tag.referrerPolicy = 'no-referrer';
    document.head.append(tag);
  }
  function stop() {
    window[disable] = true;
    // Remove only GA cookies, not account, ingredient or planner storage.
    try { for (const c of document.cookie.split(';')) {
      const name = c.split('=')[0].trim();
      if (!/^_ga(?:_[A-Z0-9]+)?$/.test(name)) continue;
      document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
      document.cookie = name + '=; Max-Age=0; Path=/; Domain=hatri.app; Secure; SameSite=Lax';
    } } catch { /* Storage may be unavailable. Tracking remains disabled. */ }
  }
  function sync() {
    if (choice() === 'yes') start(); else if (choice() === 'no') stop(); else window[disable] = true;
  }
  const panel = document.createElement('aside');
  panel.id = 'hatri-web-analytics';
  panel.setAttribute('aria-label', 'Optional website analytics');
  panel.style.cssText = 'background:#faf8f4;color:#3e3441;border:1px solid #c8b8cd;border-radius:12px;padding:12px;font:14px/1.45 system-ui,sans-serif;box-sizing:border-box';
  if (!settings) panel.style.cssText += ';position:fixed;right:12px;left:12px;bottom:calc(' + (path === '/' ? '88px' : '12px') + ' + env(safe-area-inset-bottom,0px));max-width:420px;margin-left:auto;z-index:1000;box-shadow:0 2px 14px #0002';
  const message = document.createElement('p');
  message.style.margin = '0 0 8px';
  const allow = document.createElement('button'), decline = document.createElement('button'), link = document.createElement('a');
  for (const b of [allow, decline]) {
    b.type = 'button';
    b.style.cssText = 'min-height:44px;margin:0 8px 4px 0;padding:6px 12px;border:1px solid #92569c;border-radius:8px;background:#fff;color:#3e3441;cursor:pointer;font:inherit';
  }
  link.href = settings ? '/privacy.html#website-analytics' : '/analytics-settings/' + (document.documentElement.lang === 'hi' ? '?lang=hi' : '');
  link.style.cssText = 'color:#720b7f;text-decoration:underline';
  panel.append(message, allow, decline, link);
  function render() {
    const selected = choice();
    message.textContent = label('Allow optional Google Analytics to help improve Hatri? You can change this choice in Privacy.', 'message');
    allow.textContent = label('Allow analytics', 'allow');
    decline.textContent = label('Decline analytics', 'decline');
    link.textContent = settings ? label('Privacy policy', 'privacy') : label('Analytics preferences', 'preferences');
    if (!settings) link.href = '/analytics-settings/' + (document.documentElement.lang === 'hi' ? '?lang=hi' : '');
    allow.setAttribute('aria-pressed', String(selected === 'yes'));
    decline.setAttribute('aria-pressed', String(selected === 'no'));
    panel.hidden = !settings && selected !== null;
  }
  function setChoice(value) {
    try { localStorage.setItem(key, value); } catch { return; }
    sync();
    render();
  }
  allow.addEventListener('click', () => setChoice('yes'));
  decline.addEventListener('click', () => setChoice('no'));
  (document.getElementById('website-analytics') || document.body).append(panel);
  if (path === '/') {
    new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    document.addEventListener('hatri:recipe-open', () => event('recipe_open'));
    document.addEventListener('hatri:view-change', () => queueMicrotask(() => {
      const view = document.body.dataset.v;
      const names = { recipes: 'cook', reels: 'explore', order: 'shopping', table: 'table' };
      if (!Object.hasOwn(names, view) || view === lastView) return;
      lastView = view;
      event('hatri_screen_view', { screen_name: names[view] });
    }));
    document.addEventListener('click', e => {
      if (e.target.closest?.('#pantrySlides [data-i],[data-pantry-bulk],#ings [data-i],#starter,#clear')) event('ingredient_selection');
    }, true);
  }
  window.addEventListener('storage', e => { if (e.key === key || e.key === null) { sync(); render(); } });
  window.addEventListener('online', sync);
  sync();
  render();
})();
