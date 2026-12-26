const fs = require('node:fs');
const path = require('node:path');
const origin = 'https://hatri.app';
const pages = [
 ['indian-meal-planner','Indian meal planner','Your ingredients. Your meals. Plan Indian meals using ingredients you already have at home. Select available ingredients to discover breakfast, lunch and dinner ideas and identify missing ingredients before shopping.','en'],
 ['indian-meal-planner-with-ingredients','Indian meal planner with ingredients','Choose the ingredients you have at home, such as rice, dal, potatoes or vegetables. Hatri suggests Indian dishes you can make with your available ingredients and shows which additional ingredients are needed for other dishes. Use these suggestions to plan breakfast, lunch and dinner.','en'],
 ['about-hatri','About Hatri – ingredient-first Indian meal planner','Hatri (hatri.app) is an ingredient-first Indian meal planning and recipe discovery app. Your ingredients. Your meals. Hatri helps home cooks decide what to cook using ingredients already available at home.','en'],
 ['what-to-cook-today','What to cook today?','Start with the food you already have. Select your available vegetables, grains and pulses, then use Hatri to discover dishes you can make or plan around missing ingredients.','en'],
 ['recipe-finder','Recipe finder by ingredients','Choose ingredients already in your kitchen to discover matching recipes. Use ingredient-based suggestions to distinguish dishes you can make now from those that need additional ingredients.','en'],
 ['hi','आज खाने में क्या बनाएं?','घर में उपलब्ध सामग्री से खाना बनाने के विचार खोजें। हटरी में अपनी रसोई की सामग्री चुनें और देखें कि आप आज क्या बना सकते हैं।','hi']
];
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function generateSeo(output) {
 const urls = [origin+'/'];
 for (const [slug,title,description,lang] of pages) {
  const url = origin+'/'+slug+'/';
  const dir = path.join(output,slug);
  fs.mkdirSync(dir,{recursive:true});
  const links = pages.filter(p=>p[0]!==slug && p[3]===lang).map(p=>'<li><a href="/'+p[0]+'/">'+esc(p[1])+'</a></li>').join('');
  fs.writeFileSync(path.join(dir,'index.html'), '<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' | Hatri</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+url+'"><meta property="og:title" content="'+esc(title)+' | Hatri"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+url+'"><meta property="og:type" content="website"><link rel="icon" type="image/png" sizes="48x48" href="/icons/favicon.png"><style>body{font:1.1rem/1.65 system-ui,sans-serif;max-width:42rem;margin:3rem auto;padding:0 1.25rem;color:#292330;background:#faf9f5}a{color:#720b7f}h1{line-height:1.2}</style></head><body><header><a href="/">Hatri</a></header><main><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p><p><a href="/">'+(lang==='hi'?'हटरी खोलें':'Open Hatri recipe finder')+'</a></p>'+(links?'<ul>'+links+'</ul>':'')+'</main><footer><a href="/privacy.html#website-analytics">'+(lang==='hi'?'गोपनीयता और एनालिटिक्स':'Privacy and analytics')+'</a></footer><script defer src="/analytics.js"'+(lang==='hi'?' data-message="हटरी में सुधार के लिए वैकल्पिक Google Analytics की अनुमति दें? गोपनीयता पेज पर विकल्प बदल सकते हैं।" data-allow="एनालिटिक्स की अनुमति दें" data-decline="एनालिटिक्स अस्वीकार करें" data-privacy="गोपनीयता नीति" data-preferences="एनालिटिक्स की प्राथमिकताएँ"':'')+'></script></body></html>');
  urls.push(url);
 }
 // This settings-only page is excluded from indexing and never starts a tag.
 const settingsDir = path.join(output,'analytics-settings');
 fs.mkdirSync(settingsDir,{recursive:true});
 fs.writeFileSync(path.join(settingsDir,'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>Analytics preferences | Hatri</title><style>body{font:1rem/1.6 system-ui,sans-serif;max-width:42rem;margin:2rem auto;padding:0 1.25rem;color:#292330;background:#faf9f5}a{color:#720b7f}</style></head><body><header><a href="/">Hatri</a></header><main><h1>Analytics preferences / एनालिटिक्स की प्राथमिकताएँ</h1><p>Choose whether to allow optional website analytics. / वेबसाइट एनालिटिक्स की अनुमति चुनें।</p><section id="website-analytics"></section><noscript>Enable JavaScript to change analytics preferences. / विकल्प बदलने के लिए JavaScript चालू करें।</noscript><p><a href="/privacy.html#website-analytics">Privacy policy / गोपनीयता नीति</a></p></main><script defer src="/analytics.js" data-message="हटरी में सुधार के लिए वैकल्पिक Google Analytics की अनुमति दें? यहाँ विकल्प बदल सकते हैं।" data-allow="एनालिटिक्स की अनुमति दें" data-decline="एनालिटिक्स अस्वीकार करें" data-privacy="गोपनीयता नीति"></script></body></html>');
 fs.writeFileSync(path.join(output,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(url=>'<url><loc>'+esc(url)+'</loc></url>').join('')+'</urlset>\n');
}
module.exports = {generateSeo};
