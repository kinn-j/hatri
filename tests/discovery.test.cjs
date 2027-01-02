const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {generateSeo}=require('../scripts/generate-seo.cjs');
const {generateDiscovery,generateAssociations}=require('../scripts/generate-discovery.cjs');
const {parse,recipeUrl,ingredientUrl}=require('../src/ui/discovery.js');
test('public discovery URLs admit only bounded, branded routes and exact presets',()=>{
 assert.deepEqual(parse('https://hatri.app/?ingredient=potato&ingredient=onion&ingredient=potato'),{ingredients:['potato','onion']});
 assert.deepEqual(parse('https://hatri.app/hi/recipes/aloo-jeera/'),{recipe:'aloo-jeera'});
 assert.deepEqual(parse('https://hatri.app/ingredients/potato-onion-tomato/'),{ingredients:['potato','onion','tomato']});
 assert.deepEqual(parse('https://hatri.app/ingredients/onion--potato/'),{ingredients:['onion','potato']});
 assert.deepEqual(parse('https://hatri.app/ingredients/rice-peas/'),{ingredients:['rice','peas']});
 for(const key of ['potato--potato','potato---onion','--potato','potato--onion--tomato'])assert.equal(parse('https://hatri.app/ingredients/'+key+'/'),null,key);
 assert.deepEqual(parse('https://hatri.app/ideas/quick/'),{preset:'quick'});
 assert.equal(recipeUrl('Aloo Jeera'),'https://hatri.app/recipes/aloo-jeera/');
 assert.deepEqual(parse(ingredientUrl(['potato','onion'])),{ingredients:['potato','onion']});
 for(const url of ['https://evil.test/?recipe=aloo','https://hatri.app.evil.test/?recipe=aloo','http://hatri.app/?recipe=aloo','https://hatri.app/?recipe=aloo&ingredient=potato','https://hatri.app/?ingredient=__proto__','https://hatri.app/?discover=invalid','https://hatri.app/profile/?recipe=aloo','https://hatri.app/?recipe=a&recipe=b'])assert.equal(parse(url),null,url);
});
test('ingredient search publishes real, bounded, nonduplicated pairs with exact matching recipes and pantry links',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-pairs-'));
 try{
  generateSeo(dir);
  const make=(name,required,diet='vegetarian')=>({name,nameHi:'परीक्षण '+name,diet,categories:['Main'],regions:['North Indian'],required,image:'images/'+name.toLowerCase().replaceAll(' ','-')+'.webp',amounts:['Ingredient one','Ingredient two'],steps:['Prepare all ingredients carefully, heat the pan, and cook the vegetables until everything is thoroughly cooked.','Serve the finished dish with your meal.'],legacyRow:[name,null,5,10,[],[],null,null,[]],hostel:[]});
  const rows=[make('Aloo Jeera',['onion','potato','salt','water']),make('Potato Curry',['onion','potato','tomato']),make('Potato Stir Fry',['onion','potato','pepper']),make('Potato Tomato Soup',['potato','tomato','salt']),make('Potato Tomato Tadka',['potato','tomato','pepper']),make('Chicken Potato',['onion','potato'],'nonvegetarian'),make('Tomato Paneer',['tomato','paneer']),{...make('Optional Potato',['onion','pepper']),pantry:['onion','pepper','potato?']}];
  const ingredients=[['potato','Potato','आलू'],['onion','Onion','प्याज़'],['tomato','Tomato','टमाटर'],['paneer','Paneer','पनीर'],['pepper','Pepper','काली मिर्च'],['salt','Salt','नमक'],['water','Water','पानी']].map(([id,name,nameHi])=>({id,name,nameHi}));
  const archive={images:rows.map(r=>({path:r.image,sha256:'a'.repeat(64)}))};
  const data={recipes:rows,ingredients};
  const stats=generateDiscovery(dir,data,archive,{pairLimit:2});
  assert.equal(stats.indexedIngredientPairs,2);
  const route='/ingredients/onion--potato/';
  const html=fs.readFileSync(path.join(dir,route,'index.html'),'utf8');
  assert.match(html,/<h1>What to cook with Onion and Potato<\/h1>/);
  assert.match(html,/3 Indian vegetarian recipe ideas/);
  assert.match(html,/प्याज़ और आलू से क्या बनाएं\?/);
  assert.match(html,/href="\/\?ingredient=onion&amp;ingredient=potato"/);
  assert.match(html,/Also needs: Tomato/);assert.match(html,/Also needs: Pepper/);
  assert.match(html,/No other required ingredients except default salt and water/);
  assert.doesNotMatch(html,/Chicken Potato|Optional Potato|Also needs: Salt|Also needs: Water/);
  assert.match(html,/href="\/recipes\/potato-curry\/"/);
  const sitemap=fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8');
  assert.ok(sitemap.includes('https://hatri.app'+route));
  assert.ok(!sitemap.includes('/ingredients/potato--onion/'));
  assert.ok(!sitemap.includes('/ingredients/paneer--tomato/'));
  assert.ok(!sitemap.includes('/ingredients/onion--tomato/'));
  assert.ok(fs.readFileSync(path.join(dir,'discover','index.html'),'utf8').includes('href="'+route+'"'));
  assert.ok(fs.readFileSync(path.join(dir,'ingredients','potato','index.html'),'utf8').includes('href="'+route+'"'));
  const limited=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-pairs-limit-'));
  try{generateSeo(limited);assert.equal(generateDiscovery(limited,data,archive,{pairLimit:1}).indexedIngredientPairs,1);assert.throws(()=>generateDiscovery(limited,data,archive,{pairLimit:121}),/budget/);}finally{fs.rmSync(limited,{recursive:true,force:true});}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('verified catalogue produces public recipe pages with matched metadata, index budget and valid links',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-discovery-'));
 try{
  generateSeo(dir);
  const rows=['Aloo Jeera','Aloo Gobi','Aloo Tamatar'].map((name,i)=>({name,nameHi:'आलू '+i,diet:'vegetarian',categories:['Main'],regions:['North Indian'],required:['potato','onion','tomato'],image:'images/recipe-'+i+'.webp',amounts:['2 potatoes','1 onion'],amountsHi:['2 आलू','1 प्याज'],steps:['Wash and prepare the potato and onion carefully before heating the pan for the recipe.','Cook the vegetables until they soften and serve warm.'],stepsHi:['आलू धोएं और काट लें।','पकाएं और परोसें।'],legacyRow:[name,null,5,10,[],[],null,null,[]],hostel:[]}));
  const data={recipes:rows,ingredients:['potato','onion','tomato'].map(id=>({id,name:id}))};
  const archive={images:rows.map(r=>({path:r.image,sha256:'a'.repeat(64)}))};
  const stats=generateDiscovery(dir,data,archive,{indexLimit:1});
  assert.equal(stats.recipes,3);assert.equal(stats.indexedRecipes,1);
  const sitemap=fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8');
  const indexed=rows.filter(r=>sitemap.includes('/recipes/'+r.name.toLowerCase().replaceAll(' ','-')+'/'));
  assert.equal(indexed.length,1);
  for(const row of rows){
   const slug=row.name.toLowerCase().replaceAll(' ','-'),file=path.join(dir,'recipes',slug,'index.html'),html=fs.readFileSync(file,'utf8');
   const ld=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
   assert.equal(ld.name,row.name);assert.deepEqual(ld.recipeIngredient,row.amounts);
   assert.ok(html.includes('href="/?recipe='+slug+'"'));assert.ok(html.includes('pinterest.com/pin/create/button/'));
   assert.equal(html.includes('noindex,follow'),!indexed.includes(row));assert.ok(fs.existsSync(path.join(dir,'hi','recipes',slug,'index.html')));
  }
  const combo=fs.readFileSync(path.join(dir,'ingredients','potato-onion-tomato','index.html'),'utf8');
  assert.ok(combo.includes('ingredient=potato&amp;ingredient=onion&amp;ingredient=tomato'));
  assert.ok(combo.includes('Other ingredients may be needed'));
  assert.ok(fs.existsSync(path.join(dir,'discover','index.html')));
  assert.throws(()=>generateDiscovery(dir,{...data,recipes:[rows[0],rows[0]]},archive),/Duplicate/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('verified store identities are required before writing association files',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hatri-association-'));
 try{
  generateAssociations(dir);assert.equal(fs.existsSync(path.join(dir,'.well-known')),false);
  assert.throws(()=>generateAssociations(dir,{android:'debug'}),/Invalid Play/);
  assert.throws(()=>generateAssociations(dir,{ios:'unknown'}),/Invalid Apple/);
  generateAssociations(dir,{android:Array(32).fill('AA').join(':'),ios:'ABCDEFGHIJ'});
  const a=JSON.parse(fs.readFileSync(path.join(dir,'.well-known','assetlinks.json')));
  assert.equal(a[0].target.package_name,'app.hatri.mobile');
  const b=JSON.parse(fs.readFileSync(path.join(dir,'.well-known','apple-app-site-association')));
  assert.ok(b.applinks.details[0].paths.includes('/recipes/*'));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('incoming routes wait for welcome and do not overwrite user state without consent',()=>{
 const vm=require('node:vm'),script=fs.readFileSync(path.join(__dirname,'../src/ui/discovery.js'),'utf8');
 function boot(href,allow,welcomeOpen=false){
  const events={},frames=[];const welcome={open:welcomeOpen,addEventListener(n,fn){events[n]=fn}};
  const cart={onion:2},tableSelections=[['old recipe']],history=[];
  let rendered=0,opened=null,category=null;
  const ctx={URL,URLSearchParams,location:{href},history:{state:null,replaceState(_a,_b,url){history.push(url)}},
   window:{confirm:()=>allow,addEventListener(){}},document:{documentElement:{lang:'en'},body:{dataset:{}},getElementById:()=>welcome,addEventListener(){}},requestAnimationFrame:fn=>frames.push(fn),
   NAME:{potato:'Potato',onion:'Onion',samosa:'Samosa'},have:{onion:1},cart,tableSelections,
   MEALS:[['Aloo Jeera']],setView:v=>assert.equal(v,'recipes'),showDishDetails:(_t,m)=>{opened=m[0]},toast(){},resetCategories:c=>{category=c},all:()=>{rendered++}
  };
  vm.runInNewContext(script,ctx);
  const flush=()=>{while(frames.length)frames.shift()()};
  flush();
  return {ctx,cart,tableSelections,history,closeWelcome(){welcome.open=false;events.close();flush()},get rendered(){return rendered},get opened(){return opened},get category(){return category}};
 }
 const no=boot('https://hatri.app/?ingredient=potato',false);
 assert.deepEqual(no.ctx.have,{onion:1});assert.equal(no.rendered,0);
 const yes=boot('https://hatri.app/?ingredient=potato&ingredient=samosa&ingredient=unknown',true,true);
 assert.deepEqual(yes.ctx.have,{onion:1});yes.closeWelcome();
 assert.deepEqual(yes.ctx.have,{onion:1,potato:1});assert.deepEqual(yes.cart,{onion:2});assert.deepEqual(yes.tableSelections,[['old recipe']]);assert.equal(yes.category,'all');assert.equal(yes.rendered,1);
 assert.deepEqual(yes.history,['/']);
 const recipe=boot('https://hatri.app/?recipe=aloo-jeera',false);
 assert.equal(recipe.opened,'Aloo Jeera');assert.deepEqual(recipe.ctx.have,{onion:1});
});
