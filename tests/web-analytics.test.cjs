const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),os=require('node:os');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'src/ui/analytics.js'),'utf8');
const key='hatri-web-analytics-v1', id='G-V7HGBRD5DH';
function boot({origin='https://hatri.app',pathname='/',search='?email=secret@example.com',stored=null,native=false,offline=false,blocked=false,existing=false,discoveryKind=null}={}){
 const scripts=[], controls=[], events={}, winEvents={}, cookies=[];
 let value=stored;
 function node(tag){return {tag,style:{},children:[],dataset:{},setAttribute(){},addEventListener(name,fn){this[name]=fn},append(...children){this.children.push(...children);if(tag==='body')controls.push(...children);if(tag==='head')scripts.push(...children)}}}
 const document={body:node('body'),head:node('head'),documentElement:{lang:'en'},currentScript:{dataset:{}},referrer:'https://www.google.com/search?q=private-secret',querySelector(s){return native&&s.includes('native-app')?{}:discoveryKind&&s.includes('hatri-discovery')?{content:discoveryKind}:null},createElement:node,getElementById(){return null},addEventListener(n,fn){events[n]=fn},get cookie(){return '_ga=123; unrelated=ok'},set cookie(v){cookies.push(v)}};
 const window={addEventListener(n,fn){winEvents[n]=fn}};
 if(existing)window.gtag=()=>{};
 const context={document,window,location:{origin,pathname,search,hash:'#private'},navigator:{onLine:!offline},localStorage:{getItem(){if(blocked)throw Error('blocked');return value},setItem(k,v){if(blocked)throw Error('blocked');assert.equal(k,key);value=v}},MutationObserver:class{observe(){}},URL,URLSearchParams,queueMicrotask};
 vm.runInNewContext(source,context);
 const records=()=>Array.from(window.dataLayer||[],v=>Array.from(v));
 return {window,document,scripts,controls,events,winEvents,cookies,records,allow:()=>controls[0].children[1].click(),decline:()=>controls[0].children[2].click(),change:v=>{value=v;winEvents.storage({key})}};
}
test('no tag or event before affirmative consent; reject and withdraw stop collection',()=>{
 const a=boot();
 assert.equal(a.scripts.length,0);assert.equal(a.records().length,0);
 a.decline();assert.equal(a.scripts.length,0);
 a.allow();assert.equal(a.scripts.length,1);
 assert.match(a.scripts[0].src,/G-V7HGBRD5DH$/);
 assert.equal(a.records().filter(r=>r[0]==='event'&&r[1]==='page_view').length,1);
 a.events['hatri:recipe-open']({detail:'secret-recipe'});
 a.events.click({target:{closest:()=>true}});
 assert.equal(a.records().filter(r=>r[0]==='event').length,3);
 assert.doesNotMatch(JSON.stringify(a.records()),/private-secret|secret@example|secret-recipe/);
 a.decline();const count=a.records().length;
 a.events['hatri:recipe-open']({detail:'secret-recipe'});
 assert.equal(a.records().length,count);assert.equal(a.window['ga-disable-'+id],true);
 assert.ok(a.cookies.every(c=>!c.includes('unrelated')));
 a.allow();assert.equal(a.scripts.length,1);
});
test('production public path and consent required; native, offline and preview remain untouched',()=>{
 for(const options of [{origin:'http://localhost:8080'},{origin:'https://android.hatri.app'},{native:true},{pathname:'/private'},{offline:true},{blocked:true},{existing:true},{pathname:'/privacy.html'}]){
   const a=boot({...options,stored:'yes'});assert.equal(a.scripts.length,0,JSON.stringify(options));
 }
 const a=boot({stored:'yes',pathname:'/recipe-finder/'});
 assert.equal(a.scripts.length,1);assert.equal(a.records().find(r=>r[1]==='page_view')[2].page_location,'https://hatri.app/recipe-finder/');
 a.change('no');assert.equal(a.window['ga-disable-'+id],true);
});
test('every generated SEO landing page uses the same consent-gated local asset; public sitemap remains intact',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-seo-'));
 try{
   require('../scripts/generate-seo.cjs').generateSeo(dir);
   const sitemap=fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8');
   const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
   assert.equal(urls.length,7);
   for(const url of urls.slice(1)){
     const route=new URL(url).pathname;
     const html=fs.readFileSync(path.join(dir,route,'index.html'),'utf8');
     assert.ok(html.includes('src="/analytics.js"'));assert.ok(html.includes('href="'+url+'"'));
     assert.equal(boot({pathname:route,stored:'yes'}).scripts.length,1);
     assert.doesNotMatch(html,/googletagmanager\.com/);
   }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('privacy remains script-free and separate settings allow withdrawal without tracking',()=>{
 const policy=fs.readFileSync(path.join(root,'privacy.html'),'utf8');
 assert.doesNotMatch(policy,/<script\b|<form\b/i);
 assert.match(policy,/href="\.\/analytics-settings\/"/);
 const a=boot({pathname:'/analytics-settings/',stored:'yes',search:'?lang=hi'});
 assert.equal(a.document.documentElement.lang,'hi');
 assert.equal(a.controls[0].hidden,false);
 a.decline();assert.equal(a.records().length,0);assert.equal(a.scripts.length,0);
 a.allow();assert.equal(a.records().length,0);assert.equal(a.scripts.length,0);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-ga-settings-'));
 try {
  require('../scripts/generate-seo.cjs').generateSeo(dir);
  const html=fs.readFileSync(path.join(dir,'analytics-settings/index.html'),'utf8');
  assert.match(html,/name="robots" content="noindex,follow"/);
  assert.match(html,/src="\/analytics\.js"/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8'),/analytics-settings/);
 } finally {fs.rmSync(dir,{recursive:true,force:true})}
});
test('GA domains extend web CSP only, leaving existing authentication origin and all native rules intact',()=>{
 const stage=fs.readFileSync(path.join(root,'scripts/stage-site.cjs'),'utf8');
 const expression=stage.match(/const policy = (\[[\s\S]*?\]\.map\(rule=>direct[\s\S]*?\.join\('; '\));/)[1];
 const native=vm.runInNewContext(expression,{nativePreview:true,hashes:[],direct:null});
 const web=vm.runInNewContext(expression,{nativePreview:false,hashes:[],direct:null});
 for(const policy of [native,web])assert.match(policy,/connect-src 'self' https:\/\/hatri-api\.kinjangid09\.workers\.dev/);
 assert.doesNotMatch(native,/googletagmanager|google-analytics|analytics\.google\.com/);
 assert.match(web,/script-src[^;]*https:\/\/www\.googletagmanager\.com/);
 assert.match(web,/connect-src[^;]*https:\/\/www\.google-analytics\.com/);
});

test('discovery analytics are opt-in and aggregate recipe and ingredient locations',()=>{
 for(const [pathname,discoveryKind] of [['/recipes/private-recipe/','recipe'],['/hi/recipes/private-recipe/','recipe'],['/ingredients/private-ingredient/','ingredient'],['/ingredients/private-ingredient--other-ingredient/','ingredient'],['/ideas/private-idea/','idea'],['/discover/','idea']]){
  const a=boot({pathname,discoveryKind});
  assert.equal(a.scripts.length,0);a.allow();assert.equal(a.scripts.length,1);
  const records=a.records();
  assert.equal(records.find(r=>r[1]==='page_view')[2].page_location,'https://hatri.app/discover/');
  assert.doesNotMatch(JSON.stringify(records),/private-recipe|private-ingredient|other-ingredient|private-idea|secret@example/);
 }
 assert.equal(boot({pathname:'/recipes/secret/',stored:'yes'}).scripts.length,0);
});
