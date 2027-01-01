// Generate public discovery from the exact regression-verified runtime export.
const fs=require('node:fs'),path=require('node:path');
const origin='https://hatri.app', imageOrigin='https://hatri-catalogue-images.kinjangid09.workers.dev';
const slug=n=>n.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validId=id=>typeof id==='string'&&/^[a-z0-9-]{1,110}$/.test(id);
const nonempty=a=>Array.isArray(a)&&a.length&&a.every(x=>typeof x==='string'&&x.trim());
const popular=['Paneer Bhurji','Dal Tadka','Aloo Paratha','Poha','Veg Pulao','Moong Dal Khichdi','Aloo Jeera','Bhindi Masala','Curd Rice','Lemon Rice','Besan Chilla','Upma','Rajma','Chole','Paneer Butter Masala','Dal Makhani','Palak Paneer','Masala Dosa','Idli','Sambar','Methi Thepla','Kadhi Pakora','Sabudana Khichdi','Vegetable Biryani','Pav Bhaji','Aloo Chaat','Cucumber Raita','Sev Tamatar','Suji Halwa','Kaju Barfi','Matar Paneer','Tomato Rasam','Gobi Paratha','Mooli Paratha','Dhokla','Khandvi','Rava Idli','Chana Masala','Veg Sandwich','Masala Oats','Veg Maggi (Noodles)','Makhana Kheer','Kheer','Aloo Gobi','Aloo Tamatar','Methi Paratha','Moong Dal Chilla','Dal Fry','Jeera Rice','Vegetable Pulao'];
const ingredients=['potato','onion','tomato','paneer','rice','atta','besan','spinach','peas','cauliflower','okra','cabbage','carrot','capsicum','brinjal','mushroom','cucumber','lauki','methi','sweetpotato','corn','curd','moongdal','chana','rajma','sooji','poha'];
const combos=[['potato','onion','tomato'],['paneer','onion','tomato'],['rice','peas'],['potato','peas']];
function mins(r){const row=r.legacyRow||[],s=Array.isArray(row[4])?row[4][0]:0;return Number.isFinite(row[2])&&Number.isFinite(row[3])?Math.max(row[2],s>0&&s<=30?s:0)+row[3]+(s>30?s:0):null;}
function image(r,archive){const p=r.image;if(typeof p!=='string'||!/^(?:images|eggless-european)\/[a-z0-9/_-]+\.(?:webp|png|jpg|jpeg)$/i.test(p)||p.includes('..'))return null;
 if(p.startsWith('eggless-european/'))return origin+'/'+p;
 const row=archive.get(p);return row&&/^[a-f0-9]{64}$/.test(row.sha256)?imageOrigin+'/'+p+'?v=38&rev='+row.sha256+'-v1':null;}
function jsonLd(x){return JSON.stringify(x).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');}
function href(s){return '/recipes/'+s+'/';}
function generateDiscovery(output,data,inventory,{indexLimit=50,pairLimit=120}={}){
 if(!Array.isArray(data?.recipes)||!Array.isArray(data?.ingredients)||!Array.isArray(inventory?.images))throw Error('Missing verified catalogue or image inventory');
 if(!Number.isSafeInteger(pairLimit)||pairLimit<0||pairLimit>120)throw Error('Invalid ingredient pair index budget');
 const archive=new Map(inventory.images.map(r=>[r.path,r])), byId=new Map(data.ingredients.map(i=>[i.id,i])), seen=new Set(), urls=[];
 const rows=data.recipes.map(r=>{const s=slug(r.name);if(!validId(s)||seen.has(s))throw Error('Duplicate or invalid recipe route: '+r.name);seen.add(s);return {...r,slug:s,photo:image(r,archive),minutes:mins(r)}});
 const qualified=rows.filter(r=>r.photo&&nonempty(r.amounts)&&nonempty(r.steps));
 const rich=qualified.filter(r=>r.steps.length>=2&&r.amounts.length>=2&&r.steps.join(' ').length>=100&&r.diet==='vegetarian');
 const chosen=new Set([...rich].sort((a,b)=>(popular.includes(a.name)?popular.indexOf(a.name):1000)-(popular.includes(b.name)?popular.indexOf(b.name):1000)||b.steps.length-a.steps.length||a.name.localeCompare(b.name,'en')).slice(0,indexLimit).map(r=>r.slug));
 const style=':root{color-scheme:light;font:1rem/1.65 system-ui,sans-serif;color:#3e3441;background:#faf8f4}body{margin:0}header,main,footer{max-width:46rem;margin:auto;padding:1rem 1.25rem}header{display:flex;gap:1rem;align-items:center}a{color:#720b7f}h1,h2{line-height:1.25}img{max-width:100%;height:auto;border-radius:12px} .cta{display:inline-block;color:white;background:#92569c;padding:.75rem 1rem;border-radius:10px;text-decoration:none;border:0;font:inherit;cursor:pointer} .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;list-style:none;padding:0} .grid li{background:white;border:1px solid #e4dce6;border-radius:12px;padding:8px} .grid img{width:100%;aspect-ratio:4/3;object-fit:cover} .tags{color:#514957} .choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:.5rem} label{padding:.5rem;border:1px solid #ddd;border-radius:8px}';
 function make(route,title,desc,body,{index=true,lang='en',alternate,photo,schema,kind='idea'}={}){
  const url=origin+route,dir=path.join(output,route.slice(1));fs.mkdirSync(dir,{recursive:true});
  const head='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' | Hatri</title><meta name="description" content="'+esc(desc)+'"><link rel="canonical" href="'+url+'"><meta name="hatri-discovery" content="'+kind+'">'+(!index?'<meta name="robots" content="noindex,follow">':'')+(alternate?'<link rel="alternate" hreflang="en" href="'+origin+alternate.en+'"><link rel="alternate" hreflang="hi" href="'+origin+alternate.hi+'">':'')+'<meta property="og:title" content="'+esc(title)+' | Hatri"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:url" content="'+url+'">'+(photo?'<meta property="og:image" content="'+esc(photo)+'">':'')+'<meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/icons/favicon.png"><style>'+style+'</style>'+(schema?'<script type="application/ld+json">'+jsonLd(schema)+'</script>':'');
  fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="'+lang+'"><head>'+head+'</head><body><header><a href="/"><img src="/icons/hatri-wordmark.png" width="100" alt="Hatri"></a><a href="/discover/">'+(lang==='hi'?'खोजें':'Discover')+'</a></header><main><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p>'+body+'</main><footer><a href="/privacy.html#website-analytics">'+(lang==='hi'?'गोपनीयता':'Privacy and analytics')+'</a></footer><script defer src="/analytics.js"'+(lang==='hi'?' data-message="हटरी में सुधार के लिए वैकल्पिक Google Analytics की अनुमति दें?" data-allow="एनालिटिक्स की अनुमति दें" data-decline="एनालिटिक्स अस्वीकार करें" data-privacy="गोपनीयता नीति" data-preferences="एनालिटिक्स की प्राथमिकताएँ"':'')+'></script></body></html>');
  if(index)urls.push(url);
 }
 function additional(r,ids){return [...new Set(r.required)].filter(id=>!ids.includes(id)&&!['salt','water'].includes(id));}
 function cards(list,ids){return '<ul class="grid">'+list.slice(0,18).map(r=>'<li><a href="'+href(r.slug)+'"><img loading="lazy" width="320" height="240" src="'+esc(r.photo)+'" alt="'+esc(r.name)+'"><span>'+esc(r.name)+'</span></a>'+(ids?'<p class="tags">'+(additional(r,ids).length?'Also needs: '+additional(r,ids).map(id=>esc(byId.get(id)?.name||id)).join(', '):'No other required ingredients except default salt and water, if used.')+'</p>':'')+'</li>').join('')+'</ul>';}
 function matching(ids){return qualified.filter(r=>r.diet==='vegetarian'&&ids.every(id=>r.required.includes(id))).sort((a,b)=>additional(a,ids).length-additional(b,ids).length||a.name.localeCompare(b.name,'en'));}
 for(const r of qualified){
  const en=href(r.slug), hi='/hi/recipes/'+r.slug+'/', bilingual=typeof r.nameHi==='string'&&r.nameHi&&nonempty(r.amountsHi)&&r.amountsHi.length===r.amounts.length&&nonempty(r.stepsHi)&&r.stepsHi.length===r.steps.length;
  const alternate=bilingual?{en,hi}:null;
  for(const lang of bilingual?['en','hi']:['en']){
   const hindi=lang==='hi', name=hindi?r.nameHi:r.name, amounts=hindi?r.amountsHi:r.amounts,steps=hindi?r.stepsHi:r.steps;
   const route=hindi?hi:en,url=origin+route,title=name+(hindi?' रेसिपी':' Recipe');
   const desc=hindi?name+' बनाने की सामग्री और विधि। हटरी में अपने घर की सामग्री से व्यंजन खोजें।':'Ingredients and cooking instructions for '+r.name+'. Check what you can cook with the ingredients you already have.';
   const schema={'@context':'https://schema.org','@type':'Recipe',name,description:desc,image:[r.photo],recipeIngredient:amounts,recipeInstructions:steps.map(text=>({'@type':'HowToStep',text})),inLanguage:lang,mainEntityOfPage:url};
   if(r.minutes>0)schema.totalTime='PT'+r.minutes+'M';
   if(r.regions?.length&&!hindi)schema.recipeCuisine=r.regions.join(', ');
   if(r.diet==='vegetarian'&&!hindi)schema.suitableForDiet='https://schema.org/VegetarianDiet';
   const pin='https://www.pinterest.com/pin/create/button/?url='+encodeURIComponent(url)+'&media='+encodeURIComponent(r.photo)+'&description='+encodeURIComponent(title+' | Hatri');
   const related=qualified.filter(x=>x.slug!==r.slug&&x.diet===r.diet&&x.categories.some(c=>r.categories.includes(c))).slice(0,6);
   const body='<img width="640" height="480" src="'+esc(r.photo)+'" alt="'+esc(name)+'">'+(r.minutes>0?'<p class="tags">'+r.minutes+' '+(hindi?'मिनट':'minutes')+'</p>':'')+'<h2>'+(hindi?'सामग्री':'Ingredients')+'</h2><ul>'+amounts.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><h2>'+(hindi?'विधि':'Method')+'</h2><ol>'+steps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol><p><a class="cta" href="/?recipe='+r.slug+'">'+(hindi?'हटरी में रेसिपी खोलें':'Open recipe in Hatri')+'</a></p><p><a href="'+esc(pin)+'" rel="noopener noreferrer">'+(hindi?'Pinterest पर सहेजें':'Save on Pinterest')+'</a>'+(bilingual?' · <a href="'+(hindi?en:hi)+'" hreflang="'+(hindi?'en':'hi')+'">'+(hindi?'English':'हिंदी')+'</a>':'')+'</p>'+(hindi?'':'<h2>Related recipes</h2>'+cards(related));
   make(route,title,desc,body,{index:chosen.has(r.slug),lang,alternate,photo:r.photo,schema,kind:'recipe'});
  }
 }
 const links=[];
 // Expand only the reviewed everyday ingredients, not every possible tuple of
 // spices, optional ingredients or arbitrary search queries. Preserve the old
 // URLs, and give new pairs a stable unambiguous separator and canonical order.
 const approved=ingredients.filter(id=>byId.has(id)), pairKey=ids=>[...ids].sort().join('--');
 const legacyPairs=new Set(combos.filter(ids=>ids.length===2).map(pairKey));
 const candidates=[];
 for(let i=0;i<approved.length;i++)for(let j=i+1;j<approved.length;j++){
  const ids=[approved[i],approved[j]].sort(), key=pairKey(ids);
  if(legacyPairs.has(key))continue;
  const list=matching(ids);
  if(list.length>=3)candidates.push({ids,key,list});
 }
 candidates.sort((a,b)=>b.list.length-a.list.length||a.key.localeCompare(b.key,'en'));
 const pairs=[], fingerprints=new Set();
 for(const candidate of candidates){
  if(pairs.length>=pairLimit)break;
  const fingerprint=candidate.list.map(r=>r.slug).sort().join('|');
  if(fingerprints.has(fingerprint))continue;
  fingerprints.add(fingerprint);pairs.push(candidate);
 }
 const selections=[...approved.map(id=>({ids:[id],key:id})),...combos.map(ids=>({ids,key:ids.join('-')})),...pairs]
  .filter(({ids})=>ids.every(id=>byId.has(id))).map(entry=>({...entry,list:entry.list||matching(entry.ids)})).filter(entry=>entry.list.length>=3);
 for(const {ids,key,list} of selections){
  const route='/ingredients/'+key+'/',names=ids.map(id=>byId.get(id).name).join(' and '),title='What to cook with '+names;
  links.push({route,title});
  const query=ids.map(id=>'ingredient='+encodeURIComponent(id)).join('&');
  const hindi=ids.map(id=>byId.get(id).nameHi);
  const hindiPrompt=hindi.every(name=>typeof name==='string'&&/\p{Script=Devanagari}/u.test(name))?'<p lang="hi">'+esc(hindi.join(' और '))+' से क्या बनाएं? हटरी में अपनी सामग्री चुनें।</p>':'';
  const related=selections.filter(entry=>entry.key!==key&&entry.ids.length>=2&&entry.ids.some(id=>ids.includes(id))).slice(0,8);
  const relatedLinks=related.length?'<h2>More ingredient combinations</h2><ul>'+related.map(entry=>'<li><a href="/ingredients/'+entry.key+'/">What to cook with '+esc(entry.ids.map(id=>byId.get(id).name).join(' and '))+'</a></li>').join('')+'</ul>':'';
  make(route,title,list.length+' Indian vegetarian recipe ideas using '+names+'. Other ingredients may be needed; Hatri checks what you have before recommending ready-to-cook dishes.',hindiPrompt+'<p><a class="cta" href="/?'+esc(query)+'">Select these ingredients in Hatri</a></p><h2>Matching recipes</h2><p>Showing '+Math.min(18,list.length)+' of '+list.length+' matching recipes. Open Hatri to check all dishes against your kitchen. The additional ingredients shown below exclude default salt and water.</p>'+cards(list,ids)+relatedLinks,{kind:'ingredient'});
 }
 const ideas=[
  ['quick','Quick Indian recipes','Recipes with an estimated preparation and cooking time of 20 minutes or less.',r=>r.minutes!==null&&r.minutes<=20,'quick'],
  ['hostel','Hostel-friendly Indian recipes','Recipes with an equipment option recorded in the catalogue. Check your actual appliances in Hatri.',r=>r.hostel?.length,'hostel'],
  ['no-cook','Indian no-cook recipes','Dishes from Hatri’s no-cook category.',r=>r.categories.includes('NoCook'),'no-cook'],
  ['lunch','Indian lunch ideas','Main dishes, breads, rice and one-pot meal ideas.',r=>r.categories.some(c=>['Main','Bread','Rice','Complete'].includes(c)),'whole-meal'],
  ['dinner','Indian dinner ideas','Main and one-pot dishes to combine with your ingredients.',r=>r.categories.some(c=>['Main','Complete'].includes(c)),'whole-meal'],
  ['breakfast','Indian breakfast ideas','Snack and breakfast-recipe ideas from Hatri.',r=>r.categories.includes('Snack'),null],
  ['leftovers','What to cook with leftover ingredients','Recipes using rice, bread or vegetables; confirm the actual ingredient and preparation required. Never assume raw ingredients and leftovers are interchangeable.',r=>r.required.some(i=>['rice','bread','potato'].includes(i)),null],
  ['whole-meal','Plan a complete Indian meal','Use Hatri to assemble complete meals based on your available ingredients.',r=>r.categories.some(c=>['Main','Bread','Rice','Curd','Sweet'].includes(c)),'whole-meal'],
  ['vrat','Indian vrat recipes','Recipes tagged Vrat in Hatri. Check your individual fasting restrictions.',r=>r.legacyRow?.[8]?.includes('Vrat'),'vrat'],
  ['north-indian','North Indian recipes','Recipes tagged North Indian in Hatri.',r=>r.regions.includes('North Indian'),null],
  ['south-indian','South Indian recipes','Recipes tagged South Indian in Hatri.',r=>r.regions.includes('South Indian'),null],
  ['gujarati','Gujarati recipes','Recipes tagged Gujarati in Hatri.',r=>r.regions.includes('Gujarati'),null],
  ['rajasthani','Rajasthani recipes','Recipes tagged Rajasthani in Hatri.',r=>r.regions.includes('Rajasthani'),null]
 ];
 for(const [s,title,desc,match,preset] of ideas){const list=qualified.filter(r=>r.diet==='vegetarian'&&match(r));if(list.length<3)continue;const route='/ideas/'+s+'/';links.push({route,title});make(route,title,desc,'<p><a class="cta" href="/'+(preset?'?discover='+preset:'')+'">Open Hatri meal planner</a></p>'+cards(list));}
 const indexList=qualified.filter(r=>chosen.has(r.slug));
 const choices=ingredients.filter(id=>byId.has(id)).map(id=>'<label><input type="checkbox" name="ingredient" value="'+id+'"> '+esc(byId.get(id).name)+'</label>').join('');
 make('/discover/','Indian recipe discovery','What ingredients do you have? Find Indian meals using ingredients you already have at home.','<form action="/" method="get"><div class="choices">'+choices+'</div><p><button class="cta" type="submit">Find matching recipes in Hatri</button></p></form><h2>Cooking ideas and ingredients</h2><ul>'+links.map(x=>'<li><a href="'+x.route+'">'+esc(x.title)+'</a></li>').join('')+'</ul><h2>Explore recipes</h2><ul>'+indexList.map(r=>'<li><a href="'+href(r.slug)+'">'+esc(r.name)+'</a></li>').join('')+'</ul>');
 // Existing SEO pages retain all metadata and their consent-only script contract.
 for(const name of ['indian-meal-planner','indian-meal-planner-with-ingredients','about-hatri','what-to-cook-today','recipe-finder','hi']){const file=path.join(output,name,'index.html');if(fs.existsSync(file)){const html=fs.readFileSync(file,'utf8');fs.writeFileSync(file,html.replace('</main>','<p><a href="/discover/">'+(name==='hi'?'रेसिपी और सामग्री खोजें':'Explore recipes and ingredients')+'</a></p></main>'));}}
 const sitemapFile=path.join(output,'sitemap.xml');
 const current=fs.readFileSync(sitemapFile,'utf8');
 if(!current.includes('</urlset>')||new Set(urls).size!==urls.length)throw Error('Invalid discovery sitemap');
 fs.writeFileSync(sitemapFile,current.replace('</urlset>',urls.map(url=>'<url><loc>'+esc(url)+'</loc></url>').join('')+'</urlset>'));
 if(!qualified.length||!chosen.size)throw Error('No qualified discovery recipes');
 return {recipes:qualified.length,eligible:rich.length,indexedRecipes:chosen.size,discoveryPages:links.length,indexedIngredientPairs:pairs.length,indexedUrls:urls.length};
}
function generateAssociations(output,{android='',ios=''}={}){
 const dir=path.join(output,'.well-known');
 if(android){
  const fingerprints=android.split(',').map(s=>s.trim().toUpperCase());
  if(!fingerprints.every(s=>/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s)))throw Error('Invalid Play app signing SHA-256 fingerprint');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'assetlinks.json'),JSON.stringify([{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:'app.hatri.mobile',sha256_cert_fingerprints:[...new Set(fingerprints)]}}]));
 }
 if(ios){
  if(!/^[A-Z0-9]{10}$/.test(ios))throw Error('Invalid Apple Team ID');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'apple-app-site-association'),JSON.stringify({applinks:{apps:[],details:[{appID:ios+'.app.hatri.mobile',paths:['/recipes/*','/hi/recipes/*','/ingredients/*', ...['quick','hostel','no-cook','whole-meal','vrat','lunch','dinner'].map(x=>'/ideas/'+x+'/')]}]}}));
 }
}
module.exports={generateDiscovery,generateAssociations};
if(require.main===module){const [output,catalogue,archive]=process.argv.slice(2);if(!output||!catalogue||!archive)throw Error('Usage: generate-discovery.cjs <staged-site> <verified catalogue.json> <image archive.json>');console.log(JSON.stringify(generateDiscovery(output,JSON.parse(fs.readFileSync(catalogue)),JSON.parse(fs.readFileSync(archive)))));generateAssociations(output,{android:process.env.HATRI_ANDROID_APP_LINK_SHA256,ios:process.env.HATRI_IOS_APP_LINK_TEAM});}

