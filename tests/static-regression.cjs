/* Static and isolated-function checks: run without a browser.
 * Run: node --test tests/static-regression.cjs
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const src = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
const desiSrc = fs.readFileSync(path.resolve(__dirname, '../src/catalogue/desi-recipes.js'), 'utf8');
const sw = fs.readFileSync(path.resolve(__dirname, '../sw.js'), 'utf8');

function fn(start, end, globals = {}) {
  const from = src.indexOf(start), to = src.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `source range for ${start}`);
  const ctx = vm.createContext(globals);
  vm.runInContext(src.slice(from, to), ctx);
  return ctx;
}

test('filtered results omit introductory meal and category summaries without losing cards or filter access',()=>{
  const meals=[6,5,4].map(n=>({items:Array(n).fill(null),miss:n===6?[]:['onion'],n:'meal-'+n}));
  const dishes=[{n:'dish',x:[]}];
  let rendered='';
  const c=fn('function renderResults(){','function all(){',{
    $:id=>id==='results'?{querySelectorAll:()=>[]}:null,
    document:{body:{classList:{toggle:()=>{}}}},renderTop:()=>{},
    browseSuggestions:()=>({key:'filter',meals,dishes}),vratOnly:()=>false,
    HATRI_PROGRESSIVE_BROWSE:false,mealPageKey:'',MEAL_BATCH:20,
    shuffleActive:false,sel:{meal:1},crs:'meal',tablePersonalize:x=>x,sortSuggestedDishes:x=>x,
    have:{salt:1},dishSortMode:'recommended',TS:{},OS:{},RS:{},nonveg:false,hostel:false,app:{},
    dishPage:()=>20,dishPageFooter:()=>'',mealPageFooter:()=>'',observeMoreDishes:()=>{},observeMoreMeals:()=>{},
    dishFilterAction:()=>'<button>Filters</button>',isLong:()=>false,
    mealTileHTML:m=>'<article>'+m.n+'</article>',tileHTML:m=>'<article>'+m.n+'</article>',
    renderHTML:(_,html)=>{rendered=html},shuffledMeals:x=>x.slice().reverse(),shuffledSuggestions:x=>x
  });
  const verify=()=>{
    assert.doesNotMatch(rendered,/complete sets|meal-sizes|meal-summary|Region filter active|dish meals ·|Rice omitted|Rice and curd omitted|>Meal dishes<|>Vrat dishes</);
    assert.equal((rendered.match(/>Filters<\/button>/g)||[]).length,1);
    assert.match(rendered,/<article>dish<\/article>/);
  };
  c.renderResults();verify();
  assert.match(rendered,/data-meal-size='6'[\s\S]*meal-6[\s\S]*data-meal-size='5'[\s\S]*meal-5[\s\S]*data-meal-size='4'[\s\S]*meal-4/);
  assert.match(rendered,/Meals you can cook right now/);
  c.RS={Punjabi:1};c.renderResults();verify();
  c.shuffleActive=true;c.renderResults();verify();
  assert.match(rendered,/shuffled-meals[\s\S]*meal-4[\s\S]*meal-5[\s\S]*meal-6/);
  assert.doesNotMatch(rendered,/Shuffled meals|Random complete meals/);
  c.shuffleActive=false;c.sel={Main:1};c.crs='Main';c.vratOnly=()=>true;
  c.renderResults();verify();
  assert.doesNotMatch(rendered,/meal-sets/);
});

test('sage and orchid theme retains readable contrast and distinct readiness colours', () => {
  const theme=src.match(/<style id="hatri-calm-refresh">([\s\S]*?)<\/style>/)[1];
  const light=theme.match(/:root\{([^}]+)\}/)[1];
  const value=name=>light.match(new RegExp('--'+name+':(#(?:[0-9a-f]{6}|[0-9a-f]{3}));','i'))[1];
  assert.equal(value('action-bg'),'#92569c');
  assert.equal(value('sage-bg'),'#e5ecdf');
  assert.equal(value('bg'),'#faf8f4');
  assert.equal(value('ok'),'#287b47');
  const luminance=hex=>{
    const rgb=hex.length===4?hex.slice(1).split('').map(c=>c+c):hex.slice(1).match(/../g);
    const [r,g,b]=rgb.map(c=>parseInt(c,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  };
  for(const [fg,bg] of [['#ffffff',value('action-bg')],[value('accent'),value('accent-bg')],[value('sage-strong'),value('sage-bg')],[value('text'),value('bg')]]){
    const levels=[luminance(fg),luminance(bg)].sort((a,b)=>b-a);
    assert.ok((levels[0]+.05)/(levels[1]+.05)>=4.5,fg+' on '+bg);
  }
});

test('Indian state and cuisine tags inherit their parent region, including multiple labels', () => {
  const config=src.slice(src.indexOf('var REG=['),src.indexOf('$("rq").addEventListener'));
  const logic=src.slice(src.indexOf('RULES=['),src.indexOf('var MFREADY=false'));
  const c=vm.createContext({cuis:{},RGO:{},INTL:'International / National',recipeLabels:m=>m.labels||[m[6]]});
  vm.runInContext(config+logic,c);
  const cases=[
    ['Rajasthani Kadhi','Rajasthani','North Indian'],
    ['Varanasi Malai Toast','Uttar Pradesh','North Indian'],
    ['Himachali Chukh','Pahadi','North Indian'],
    ['Kashmiri Kahwa','Kashmiri','North Indian'],
    ['Ladakhi Skyu','Everyday','North Indian'],
    ['Andhra Pappu Charu','South Indian','South Indian'],
    ['Hyderabadi Biryani','South Indian','South Indian'],
    ['Udupi Sambar','South Indian','South Indian'],
    ['Chicken Chettinad','South Indian','South Indian'],
    ['Kerala Fish Curry','South Indian','South Indian'],
    ['Puducherry Vegetable Curry','Everyday','South Indian'],
    ['Gujarati Kadhi','Gujarati','West Indian'],
    ['Bengali Shorshe','Bengali','East Indian'],
    ['Indori Poha','Madhya Pradesh','Central Indian'],
    ['Assamese Jolpan','Assamese','Northeast Indian'],
  ];
  for(const [name,primary,parent] of cases)assert.ok(c.regionTags({0:name,6:primary}).includes(parent),name);
  assert.deepEqual(Array.from(c.regionTags({0:'Aam Panna',6:'Everyday'})),['Pan-Indian']);
  assert.deepEqual(Array.from(c.regionTags({0:'Eggless Christmas Plum Cake',6:'International / National'})),['International / National']);
  const multiple=c.regionTags({0:'Punjabi Rajasthani Fusion',6:'Punjabi',labels:['Punjabi','Rajasthani']});
  assert.ok(multiple.includes('Punjabi')&&multiple.includes('Rajasthani')&&multiple.includes('North Indian'));
});

test('reviewed exclusive category map prevents street labels and other overlapping types from leaking', () => {
  const context=fn('var CLX=', 'function buildCats(', {course:()=> 'Snack'});
  const cases={'Instant Rava Dosa':'Snack','Puri':'Bread','Samosa':'Snack','Masala Idli Chaat':'Chaat',
    'Pani Puri (Golgappa)':'Chaat','Cucumber Raita':'Curd','Gujarati Kadhi':'Curd','Masala Chaas':'Drink',
    'Coffee Frappe':'Coffee','Kashmiri Pink Tea Latte':'Coffee','Orange Tea Cake':'Baked','Mango Lassi':'Drink',
    'Gehun ki Bikaneri Khichdi':'Complete','Chana Dal aur Gur Chawal':'Rice'};
  for(const [name,category] of Object.entries(cases))
    assert.deepEqual(Array.from(context.catsRaw([name,1,0,0,0,[],'Street & chaat'])),[category],name);
  assert.equal(vm.runInContext('REVIEWED_DISH_TYPES.size',context),1711);
  // Stale remote category tags must not revive overlap on existing recipes.
  context.hatriVerifiedCatalogue={recipes:new Map([['Puri',{categories:['Bread','Chaat']} ]])};
  assert.deepEqual(Array.from(context.catsRaw(['Puri'])),['Bread']);
  context.MEASURED_RECIPES={'New dish':{browseCategory:'Coffee'}};
  assert.deepEqual(Array.from(context.catsRaw(['New dish'])),['Coffee']);
});

test('idli/dosa batter is a selectable pantry ingredient, never a live dish', () => {
  const catalogue=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/catalogue/north-india-recipes.js'),'utf8'),catalogue);
  const archive=vm.runInContext('HATRI_ADMIN_RECIPE_CHANGES',catalogue);
  assert.ok(archive.some(r=>r.name==='Instant Dosa Batter'&&r.operation==='archive'));
  const ctx=fn('if(typeof HATRI_ADMIN_RECIPE_CHANGES!=="undefined"){','// Keep badges and other features',{
    HATRI_ADMIN_RECIPE_CHANGES:archive,MEALS:[['Instant Dosa Batter'],['Masala Dosa'],['Idli with Coconut Chutney']],CATC:null,MBY:null
  });
  assert.deepEqual(ctx.MEALS.map(m=>m[0]),['Masala Dosa','Idli with Coconut Chutney']);
  assert.match(src,/\["batter","Idli\/dosa batter"\]/);
});

test('startup loader is self-contained, accessible and released after first render', () => {
  const loader = src.indexOf('<div id="startupLoader"');
  const firstRecipeScript = src.indexOf('<script src="./src/catalogue/vrat-recipes.js">');
  const appReady = src.indexOf('document.dispatchEvent(new Event("hatri:ready"))');
  assert.ok(loader > src.indexOf('<body>') && loader < firstRecipeScript,
    'loader must be present before any network-dependent recipe scripts');
  assert.match(src, /role="status" aria-label="Loading Hatri" aria-live="polite"/);
  assert.match(src, /the hardest part of cooking is deciding what to cook!!/);
  assert.match(src, /Let us handle that/);
  assert.match(src, /\.startup-spinner\{[^}]*animation:startup-spin/);
  assert.match(src, /prefers-reduced-motion:reduce\)\{\.startup-spinner\{animation:none/);
  assert.match(src, /setTimeout\(function\(\)\{[\s\S]*?startupDelay[\s\S]*?\},15000\)/);
  assert.match(src, /class="startup-retry" onclick="location\.reload\(\)"/);
  assert.ok(appReady > src.indexOf('MFREADY=true;syncT();'),
    'do not dismiss before the recipe catalog and Suggestions are initialized');
  assert.match(src, /requestAnimationFrame\(function\(\)\{\s*loader\.hidden=true;\s*document\.documentElement\.removeAttribute\("data-hatri-starting"\)/);
  assert.match(src, /<html lang="en" data-hatri-starting>/);
  assert.match(src, /html\[data-hatri-starting\] body > :not\(#startupLoader\)\{visibility:hidden!important;opacity:0!important;pointer-events:none!important\}/);
  assert.ok(appReady>src.lastIndexOf('</style>'),'ready must follow the final inline styles');
  assert.ok(src.indexOf('window.HatriStartupInitialized=true;')>src.indexOf('MFREADY=true;syncT();'));
  assert.match(src,/if\(window\.HatriStartupInitialized===true\)document\.dispatchEvent\(new Event\("hatri:ready"\)\)/);
  assert.match(sw, /const CACHE = 'hatri-v\d+-[a-z-]+'/);
});

test('startup visibility fence opens only after successful initialization and a frame',()=>{
  const first=src.indexOf('(function(){\n  var loader=document.getElementById("startupLoader");');
  const end=src.indexOf('</script>',first);
  const final=src.indexOf('if(window.HatriStartupInitialized===true)document.dispatchEvent(new Event("hatri:ready"));');
  assert.ok(first>=0&&end>first&&final>end);
  const loader={hidden:false},frames=[],listeners=new Map(),attributes=new Set(['data-hatri-starting']);
  const document={
    documentElement:{removeAttribute:name=>attributes.delete(name)},
    getElementById:()=>loader,
    addEventListener:(name,fn)=>listeners.set(name,fn),
    dispatchEvent:event=>listeners.get(event.type)?.()
  };
  const window={addEventListener(){}};
  const context=vm.createContext({document,window,Event:class {constructor(type){this.type=type}},setTimeout:()=>1,clearTimeout(){},requestAnimationFrame:fn=>frames.push(fn)});
  vm.runInContext(src.slice(first,end),context);
  const signal=src.slice(final,src.indexOf('</script>',final));
  vm.runInContext(signal,context);
  assert.equal(frames.length,0,'failed/incomplete initialization must not reveal app');
  assert.equal(attributes.has('data-hatri-starting'),true);
  assert.equal(loader.hidden,false);
  window.HatriStartupInitialized=true;
  vm.runInContext(signal,context);
  assert.equal(frames.length,1);
  assert.equal(loader.hidden,false);
  assert.equal(attributes.has('data-hatri-starting'),true);
  frames.shift()();
  assert.equal(loader.hidden,true);
  assert.equal(attributes.has('data-hatri-starting'),false);
});

test('approved purple artwork is the shared English app wordmark and offline icon set', () => {
  const crypto = require('node:crypto');
  const approved = {
    'icons/hatri-wordmark.png': [400,'02f7a29b052520a6629ad38ee6bd63291282285e2995a6d3eea9a01c5a432728',160],
    'icons/favicon.png': [48,'87151aa51f4b9eb1cc15583d24df70356ccb284fc3a22c64622f3e0f000ea667'],
    'icons/apple-touch-icon.png': [180,'390cf72a83ea170409ab100efcd95a245ae62428bd0075bf549f360511ffecbb'],
    'icons/icon-192x192.png': [192,'cb6478b2ec44d4045785345c7cd76bda958695f7ad3a2f3cbe2e6d8b1befcbd2'],
    'icons/icon-512x512.png': [512,'0938145b40fb20a99c8a33720829acc00a6aabf1d99b7a9e613e921670eedb2b']
  };
  for(const [file,[size,digest,height=size]] of Object.entries(approved)){
    const bytes=fs.readFileSync(file);
    assert.equal(bytes.readUInt32BE(16),size,file);
    assert.equal(bytes.readUInt32BE(20),height,file);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),digest,file);
    if(file==='icons/favicon.png'||file.startsWith('icons/icon-'))assert.equal(bytes[25],6,file+' must retain RGBA transparency');
    assert.ok(sw.includes("'./"+file+"'"),file+' must be precached');
  }
  assert.ok(sw.includes('path.startsWith("./icons/")'),'icons must be atomic shell assets');
  assert.match(src, /<a class="logo" href="#top" translate="no" lang="en"><img class="brand-wordmark" src="\.\/icons\/hatri-wordmark\.png" alt="Hatri" width="105" height="42"><\/a>/);
  assert.match(src, /<img class="startup-brand" src="\.\/icons\/hatri-wordmark\.png"/);
  assert.match(src, /rel="apple-touch-icon" sizes="180x180" href="\.\/icons\/apple-touch-icon\.png"/);
  assert.match(src, /rel="icon" type="image\/png" sizes="48x48" href="\.\/icons\/favicon\.png"/);
  assert.match(fs.readFileSync('src/account/recipe-explore.js','utf8'), /querySelector\('\.nav \.logo \.brand-wordmark'\)\?\.cloneNode\(true\)/);
  assert.match(fs.readFileSync('src/account/recipe-explore.js','utf8'), /headerBrand.lang='en';headerBrand.translate=false/);
  const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));
  assert.equal(manifest.name,'Hatri');assert.equal(manifest.short_name,'Hatri');
  assert.deepEqual(manifest.icons.map(i=>i.src),['./icons/icon-192x192.png','./icons/icon-512x512.png']);
  assert.equal(manifest.theme_color,'#720b7f');
});

test('typography uses Jakarta headings, DM Sans body and Hindi-compatible Hind', () => {
  assert.match(src, /family=DM\+Sans/);
  assert.match(src, /family=Hind/);
  assert.match(src, /family=Plus\+Jakarta\+Sans/);
  assert.match(src, /--font-body:"DM Sans"/);
  assert.match(src, /--font-display:"Plus Jakarta Sans"/);
  assert.match(src, /:root:lang\(hi\)\{--font-body:"Hind"/);
  assert.match(src, /body\{[^}]*font:15px\/1\.45 var\(--font-body\)/);
});

test('recipe detail ingredients reflect the real pantry without extra links or repeated chips', () => {
  const cart={};
  const names={cabbage:'Cabbage',carrot:'Carrot',mustardseeds:'Mustard seeds',turmeric:'Turmeric',gchilli:'Green chilli',
    almonds:'Almonds',cashews:'Cashews',rice:'Rice',riceflour:'Rice flour',tomato:'Tomato',
    rawbanana:'Raw banana',singhara:'Singhara flour',ghee:'Ghee',coconutmilk:'Coconut milk',
    vegstock:'Vegetable stock',galangal:'Galangal',lemongrass:'Lemongrass',
    makrutleaves:'Makrut lime leaves',tofu:'Tofu',mushroom:'Mushrooms',lime:'Lime',
    sugar:'Sugar',cinnamon:'Cinnamon',jaggery:'Jaggery',coconut:'Coconut',
    gratedcoconut:'Grated coconut',peas:'Green peas',beans:'French beans',
    methi:'Methi leaves',freshredchilli:'Fresh red chilli'};
  const c = fn('function recipeIngredientIds(', 'function recipeSafety(', {
    NAME:names,
    have:{cabbage:1,mustardseeds:1,turmeric:1,almonds:1,riceflour:1,tomato:1,rawbanana:1,singhara:1,ghee:1},
    escapeHTML:s=>s,cart,cartQuantity:id=>cart[id]||0,
    nmx:id=>names[id]||({oil:'Cooking oil',salt:'Salt'})[id]||
      (id.startsWith('recipeextra:')?decodeURIComponent(id.slice('recipeextra:'.length)):undefined)
  });
  const rows=c.recipeIngredientList(['350 g cabbage, sliced','½ carrot, optional','1 tbsp oil',
    '½ tsp mustard seeds','¼ tsp turmeric','½ tsp salt','1 green chilli, optional']);
  assert.equal((rows.match(/class='recipe-ingredient-mark available'/g)||[]).length,4);
  assert.equal((rows.match(/aria-label='Not in pantry/g)||[]).length,3);
  assert.match(rows,/data-oi='carrot'/,'missing tracked items retain one-tap shopping');
  assert.match(rows,/m-3-3v6/,'missing carts contain a plus sign');
  assert.deepEqual(Array.from(c.recipeIngredientIds('3 tomatoes')),['tomato']);
  assert.deepEqual(Array.from(c.recipeIngredientIds('1 tbsp grated jaggery')),['jaggery']);
  c.have.jaggery=1;
  assert.match(c.recipeIngredientList(['1 tbsp grated jaggery']),/aria-label='Available in pantry'/);
  assert.deepEqual(Array.from(c.recipeIngredientIds('1 tsp ground cinnamon')),['cinnamon']);
  assert.deepEqual(Array.from(c.recipeIngredientIds('1 tbsp powdered sugar')),['sugar']);
  assert.deepEqual(Array.from(c.recipeIngredientIds('1 cup peas')),['peas']);
  assert.deepEqual(Array.from(c.recipeIngredientIds('½ cup French beans')),['beans']);
  assert.deepEqual(Array.from(c.recipeIngredientIds('2 tbsp chopped methi')),['methi']);
  assert.deepEqual(Array.from(c.recipeIngredientIds('¼ cup freshly grated coconut')),['coconut']);
  c.have.coconut=1;
  assert.match(c.recipeIngredientList(['¼ cup freshly grated coconut']),/aria-label='Available in pantry'/);
  assert.deepEqual(Array.from(c.splitRecipeIngredientLine('2 tbsp oil for kofta, 1 tbsp for gravy')),['2 tbsp oil for kofta, 1 tbsp for gravy']);
  c.NAME.soysauce='Light soy sauce';c.NAME.chillisauce='Chilli sauce';
  const manchurian=c.recipeIngredientRows(['1 tbsp each soy and chilli sauce']);
  assert.equal(manchurian.length,2);
  assert.deepEqual(Array.from(c.recipeIngredientIds(manchurian[0])),['soysauce']);
  assert.deepEqual(Array.from(c.recipeIngredientIds(manchurian[1])),['chillisauce']);
  assert.deepEqual(Array.from(c.recipeIngredientIds('2 raw plantains')),['rawbanana']);
  assert.deepEqual(Array.from(c.recipeIngredientIds('2 tbsp water chestnut flour')),['singhara']);
  const kofta=c.recipeIngredientList(['2 raw plantains','2 tbsp water chestnut flour','3 tomatoes','2 tbsp ghee']);
  assert.equal((kofta.match(/aria-label='Available in pantry'/g)||[]).length,4,
    'any measured amount uses the same pantry ownership boolean');
  const water=c.recipeIngredientList(['½ cup water'], 'Kele Ka Kofta');
  assert.match(water,/aria-label='Available in pantry'/,'plain water is an automatic pantry staple');
  assert.doesNotMatch(water,/shop-item/,'water never requires a shopping-cart action');
  cart['recipeextra:water']=1;
  assert.doesNotMatch(c.recipeIngredientList(['½ cup water']),/shop-item/,
    'even an obsolete cart entry cannot change water availability');
  delete cart['recipeextra:water'];
  assert.deepEqual(Array.from(c.recipeIngredientIds('1 cup mixed almonds and cashews')).sort(),['almonds','cashews']);
  const mixed=c.recipeIngredientList(['1 cup mixed almonds and cashews']);
  assert.equal((mixed.match(/<li>/g)||[]).length,2,'a shared-quantity line has one row per ingredient');
  assert.match(mixed,/data-oi='cashews'/,'missing cashews have their own cart button');
  assert.equal((mixed.match(/aria-label='Available in pantry'/g)||[]).length,1,
    'almonds are independently available in the same measured line');
  assert.deepEqual(Array.from(c.recipeIngredientIds('1 cup rice flour')),['riceflour'],
    'rice flour must not be mistaken for whole rice');
  c.have.cashews=1;
  assert.equal((c.recipeIngredientList(['1 cup mixed almonds and cashews']).match(/aria-label='Available in pantry'/g)||[]).length,2);
  delete c.have.almonds;delete c.have.cashews;
  assert.equal((c.recipeIngredientList(['1 cup mixed almonds and cashews']).match(/class='recipe-ingredient-mark shop-item/g)||[]).length,2,
    'separate missing ingredients have independent cart actions');
  const tomKha=['400 ml coconut milk, 400 ml vegetable stock, 6 slices galangal, 2 lemongrass stalks and 4 makrut lime leaves',
    '200 g firm tofu, 200 g mushrooms, 2 tbsp lime juice, 1 tsp sugar and optional red chilli'];
  assert.equal(c.recipeIngredientRows(tomKha).length,10,'Tom Kha Tofu shows all ten ingredients separately');
  c.have.coconutmilk=1;c.have.tofu=1;
  const soup=c.recipeIngredientList(tomKha,'Tom Kha Tofu');
  assert.equal((soup.match(/<li>/g)||[]).length,10);
  assert.equal((soup.match(/aria-label='Available in pantry'/g)||[]).length,2,
    'only the two selected items receive green checks');
  assert.match(soup,/data-oi='vegstock'/);
  assert.match(soup,/data-oi='freshredchilli'/);
  assert.match(soup,/data-cart-recipe='Tom%20Kha%20Tofu'/);
  c.NAME.vegetablestock='Vegetable stock';
  assert.deepEqual(Array.from(c.recipeIngredientIds('400 ml vegetable stock',['vegstock'])),['vegstock'],
    'duplicate display names resolve to the recipe pantry ID');
  assert.deepEqual(Array.from(c.splitRecipeIngredientLine('350 g cabbage, sliced')),['350 g cabbage, sliced'],
    'a descriptive comma is not a second ingredient');
  const detail=src.slice(src.indexOf('function renderDishDetails(){'),src.indexOf('function showDishDetails('));
  assert.doesNotMatch(detail,/Made with|dt-description/);
  const cards=src.slice(src.indexOf('function card(m,expanded){'),src.indexOf('var DISH_BATCH='));
  assert.doesNotMatch(cards,/google\.com\/search|📷 photos/);
  assert.match(cards,/expanded\?"":/,'the duplicate chips are omitted inside recipe pop-ups');
  const panel=src.slice(src.indexOf('function recipePanel(m,expanded){'),src.indexOf('function renderKitchen(){'));
  assert.doesNotMatch(panel,/Recipe reference|measured\.source|reel\.creator|reel\.written|AI-generated dish image/);
  const guide=src.slice(src.indexOf('function recipeCookingGuide('),src.indexOf('function recipePanel('));
  assert.doesNotMatch(guide,/Before you begin/);
  assert.match(guide,/While cooking/);
});

test('recipe panel always renders the full method without ingredient-first or guided cooking controls', () => {
  const method = ['Prepare ingredients', 'Mix ingredients', 'Serve'];
  const dish = {n:'Test recipe', ing:['atta'], h:['atta'], x:[], tot:1};
  const c = fn('var hatriLiveRecipeDetails=', 'function renderKitchen()', {
    LANG:'en', slug:()=> 'test-recipe', escapeHTML:s=>s,
    STEPS:{'Test recipe':{en:method}}, MEASURED_RECIPES:{'Test recipe':{serves:2, amounts:{en:['1 cup atta']}}},
    RECIPE_REELS:{}, recipePreparedOption:()=>null, recipePreparation:()=>null,
    recipeIngredientList:()=>'<ul><li>1 cup atta</li></ul>', isV:()=>false,
    recipeSafety:()=>'', recipeCookingGuide:()=>'', languageName:s=>s,
    rateRow:()=>'', openR:{}, nativeCommunityDisabled:()=>false,
  });
  vm.runInContext(src.slice(src.indexOf('function recipeList('),src.indexOf('// Match measured ingredient names')),c);
  for(const language of ['en','hi']){
    c.LANG=language;
    for(const expanded of [true,false]){
      const panel=c.recipePanel(dish,expanded);
      assert.doesNotMatch(panel,/data-recipe-use-first|data-recipe-cook|recipe-stepper|Use this ingredient first|Start cooking/);
      assert.ok(panel.includes('<ol>'+method.map(step=>'<li>'+step+'</li>').join('')+'</ol>'));
      assert.match(panel,/Ready to cook/);
      assert.match(panel,/1 cup atta/);
    }
  }
  assert.doesNotMatch(src,/recipeCookStep|smartUseFirstIngredient/,'retired feature state must not reappear');
});

test('category cards report catalog totals, not truncated suggestions or hidden advanced filters', () => {
  const recipes = [['Aloo Jeera',1], ['Egg Curry',0], ['Chole Bhature',1]];
  const c = fn('function categoryCounts(){', 'fit=function(', {
    MEALS:recipes, matchesModes:m=>!!m[1], matchesFilters:()=>false,
    dietCategory:m=>m[1]?'Veg':'NonVeg',
    cats:m=>m[0]==='Chole Bhature'?['Complete','Snack']:['Main'],
    wholeMealDish:()=>true,
  });
  const counts = c.categoryCounts();
  assert.equal(counts.all,2);
  assert.equal(counts.Veg,undefined,'diet is controlled by the header, not category cards');
  assert.equal(counts.NonVeg,undefined);
  assert.equal(counts.Main,1);
  assert.equal(counts.Snack,1);
  assert.equal(counts.Complete,1);
  assert.equal(counts.Main+counts.Snack,2,'all available recipes are included under dish types');

  const score = fn('function score(singleDishes){', 'function isLong(', {
    sel:{all:1},crs:'all',MEALS:recipes,matchesModes:m=>!!m[1],
    matchesFilters:()=>false,vratOnly:()=>false,dishState:m=>({n:m[0],x:[],h:[],tot:1}),
    fit:()=>0,hsh:()=>0,inSel:()=>false,
  });
  assert.deepEqual(Array.from(score.score(true),m=>m.n), ['Aloo Jeera','Chole Bhature']);
  score.sel={Main:1};
  assert.equal(score.score(true).length,0,'ordinary filtered suggestions still honor active filters');
});

test('time options live in More filters and share its draft, apply and reset flow', () => {
  const slides = src.slice(src.indexOf('function renderSlides(counts){'), src.indexOf('/* Advanced filters keep the existing'));
  const more = src.slice(src.indexOf('function mfList(k){'), src.indexOf('/* ===== No-cook category'));
  assert.doesNotMatch(slides, /Time I have|data-sf|slRow\("sm"/);
  const action=src.slice(src.indexOf("function dishFilterAction(){"),src.indexOf("function renderResults(){"));
  assert.match(action, /summary\.push\("Time"\)/);
  assert.match(more, /mfGroup\("t","Time I have \(prep \+ cook\)"/);
  assert.match(more, /mfDraft=\{t:Object\.assign\(\{\},TS\)/);
  assert.match(more, /mfCopy\(TS,mfDraft\.t\).*syncT\(\)/);
  assert.match(more, /\["t","r","o"\]\.forEach\(mfSelectAll\)/);
});

test('suggested dish sorting is stable, non-mutating and uses the existing elapsed-time estimate', () => {
  const c=fn('function dishElapsed(', 'function soakTxt(', {});
  const dishes=[
    {n:'A',p:5,c:10,s:[120],h:['a','b'],x:['c'],tot:3},
    {n:'B',p:10,c:10,s:null,h:['a'],x:[],tot:1},
    {n:'C',p:5,c:5,s:null,h:['a'],x:['b'],tot:2},
    {n:'D',p:10,c:10,s:null,h:['a'],x:[],tot:1}
  ];
  const names=mode=>Array.from(c.sortSuggestedDishes(dishes,mode),d=>d.n);
  assert.deepEqual(names('recommended'),['A','B','C','D']);
  assert.deepEqual(names('quickest'),['C','B','D','A']);
  assert.deepEqual(names('longest'),['A','B','D','C']);
  assert.deepEqual(names('availability'),['B','D','A','C']);
  assert.deepEqual(dishes.map(d=>d.n),['A','B','C','D']);
  const render=src.slice(src.indexOf('function renderResults(){'),src.indexOf('function suggestionGroups('));
  assert.ok(render.indexOf('sortSuggestedDishes(dishes,dishSortMode)')<render.indexOf('dishes.slice(0,pageSize)'));
  assert.doesNotMatch(render,/Browse recipes/,'ordinary Suggestions omit the redundant browse heading');
  assert.match(render,/dishPageFooter\(visibleDishes.length,totalDishes\)/,'pagination and counts remain available');
});

test('compact suggestion filter and carousel-adjacent pantry reuse existing controls', () => {
  const hero=src.indexOf('<section class="hero"'),pantry=src.indexOf('<details class="home-pantry-explorer" id="homePantryExplorer">');
  const categories=src.indexOf('<div id="slides"></div>');
  assert.ok(hero>=0&&pantry>hero&&categories>pantry,'pantry summary follows the hero and precedes recipe categories');
  assert.match(src.slice(pantry,categories),/class="home-pantry-card"/);
  assert.match(src.slice(pantry,categories),/id="pantrySlides"/);
  assert.doesNotMatch(src,/Choose ingredients on this page/);
  assert.doesNotMatch(src,/class="home-pantry-add"[^>]*data-view="pantry"/);
  const toolbar=src.slice(categories,src.indexOf('id="suggestions-up"'));
  assert.doesNotMatch(toolbar,/data-mf-open/);
  assert.doesNotMatch(toolbar,/suggestions-title|suggestions-heading/,'omit the redundant Suggestions heading');
  assert.doesNotMatch(toolbar.slice(0,toolbar.indexOf('id="suggestionChips"')),/data-shuffle="1"/);
  assert.match(src,/<button class="fab shuffle-fab"[^>]*data-shuffle="1"/);
  assert.match(src,/body\[data-v="recipes"\][^\n]*\.shuffle-fab\{display:flex\}/);
  const slides=src.slice(src.indexOf('function renderSlides(counts){'),src.indexOf('/* Advanced filters keep the existing'));
  assert.match(slides,/category-actions/);
  assert.doesNotMatch(slides,/data-mf-open/);
  const action=src.slice(src.indexOf("function dishFilterAction(){"),src.indexOf("function renderResults(){"));
  assert.match(action,/data-mf-open/);
  const groups=src.slice(src.indexOf("function suggestionGroups("),src.indexOf("function all(){"));
  assert.match(groups,/filterRow=!meals&&i===0/);
  assert.match(groups,/filterRow\?dishFilterAction\(\)/);
  assert.match(slides,/data-category-expand/);
  assert.doesNotMatch(slides,/data-crs='all'>See all/);
  assert.match(src,/#slides \.slr\.cr\.expanded \.sls\{display:grid/);
  assert.match(slides,/renderHTML\(\$\("suggestionChips"\),/);
  assert.match(src,/\.mf-count\[hidden\]\{display:none\}/);
});

test('whole-meal cards open a dialog rather than expanding inline and the old decision picker stays removed', () => {
  const mealCode = src.slice(src.indexOf('function mealTileHTML('),src.indexOf('function dn(n)'));
  assert.match(src, /<dialog id="mealTray" aria-labelledby="meal-tray-title">/);
  assert.match(mealCode, /data-open-meal aria-haspopup='dialog' aria-controls='mealTray'/);
  assert.match(mealCode, /mealTray\.showModal\(\)/);
  assert.match(mealCode, /mealTray\.close\(\)/);
  assert.doesNotMatch(mealCode, /insertAdjacentHTML|MOPEN/);
  assert.doesNotMatch(src, /data-decide|data-closepick|🎲|Tonight’s pick|Tonight’s meal/);
  assert.doesNotMatch(src, /\$\("pick"\)|id="pick"/, 'removed picker must not be referenced by search or any rendering path');
});

test('category selection summaries cannot replace the horizontally scrolled dish-type rail', () => {
  assert.match(src,/class='sls' data-scroll-strip='categories'/,
    'the diffing renderer needs a stable rail key when a summary row is added');
});

test('the complete catalog and search results automatically render every batch, with a show-all fallback', () => {
  const c=fn('var DISH_BATCH=', 'function searchText(', {});
  const batch=c.DISH_BATCH,total=1096;
  assert.ok(Number.isInteger(batch)&&batch>0&&batch<=100,'bounded initial batch');
  assert.equal(c.dishPage('browse:all'),batch);
  assert.match(c.dishPageFooter(batch,total), /data-load-more='1'/);
  assert.match(c.dishPageFooter(batch,total), /data-more-sentinel='1'/);
  assert.ok(c.dishPageFooter(batch,total).includes('Show all '+(total-batch)+' remaining dishes'));
  c.dishPageLimit+=batch;
  assert.equal(c.dishPage('browse:all'),2*batch);
  assert.equal(c.dishPage('search:paneer'),batch,'a new query resets pagination');
  assert.equal(c.dishPageFooter(1096,1096),'');
  assert.match(src, /new IntersectionObserver\(function\(entries\)/);
  assert.doesNotMatch(src, /\["Veg","🥬 Vegetarian"\]|\["NonVeg","🍗 Non-vegetarian"\]/);
  assert.doesNotMatch(src, /DISH_LIMIT|MEAL_LIMIT/);
});


test('every changed offline shell release increments its cache version relative to its base', () => {
  // In CI the base is the event's prior revision. Run locally with
  // HATRI_BASE_REF=origin/main to check the proposed files before committing.
  let base=process.env.HATRI_BASE_REF;
  if(!base&&process.env.GITHUB_EVENT_NAME==='pull_request'){
    const event=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
    base=event.pull_request.base.sha;
  }
  if(!base)return; // No comparison ref in standalone static test runs.
  const cwd=path.resolve(__dirname,'..');
  const git=(args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
  const oldSW=git(['show',base+':sw.js']);
  const version=source=>{
    const match=source.match(/const CACHE = 'hatri-v([1-9]\d*)-[a-z0-9-]+';/);
    assert.ok(match,'versioned offline cache declaration');
    return Number(match[1]);
  };
  const assets=source=>{
    const shell=source.match(/const SHELL = \[([\s\S]*?)\];/);
    assert.ok(shell,'offline shell manifest exists');
    const preview=source.match(/const MEAL_PREVIEW = ('[^']+');/);
    return [...(shell[1]+(preview?.[1]||'')).matchAll(/['"]\.\/([^'"]+)['"]/g)]
      .map(m=>m[1].split('?')[0]);
  };
  const changed=new Set(git(['diff','--name-only',base,'--']).split('\n').filter(Boolean));
  const bundledDependencies=source=>Object.fromEntries(Object.entries(JSON.parse(source).packages)
    .filter(([name])=>/^node_modules\/(?:firebase$|@firebase\/|esbuild$|mediabunny$)/.test(name)));
  const firebaseSDKChanged=changed.has('package-lock.json')&&JSON.stringify(bundledDependencies(git(['show',base+':package-lock.json'])))!==
    JSON.stringify(bundledDependencies(fs.readFileSync(path.join(cwd,'package-lock.json'),'utf8')));
  const shellChanged=firebaseSDKChanged||['index.html','sw.js','scripts/stage-site.cjs','scripts/frontend-sources.cjs',...assets(oldSW),...assets(sw)].some(name=>changed.has(name));
  if(shellChanged)assert.ok(version(sw)>version(oldSW),
    'Offline shell changed: increment the numeric CACHE version in sw.js relative to its base.');
  else assert.ok(version(sw)>=version(oldSW),'cache version must not regress');
});

test('every inline script parses', () => {
  let count = 0;
  for (const match of src.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    new vm.Script(match[1]); count++;
  }
  assert.ok(count >= 10);
});

test('the app and recipe catalog use English source text with one runtime translator', () => {
  const context = {};
  new vm.Script(desiSrc);
  vm.runInNewContext(desiSrc.replace(/^const DESI_RECIPES/, 'DESI_RECIPES'), context);
  assert.equal(context.DESI_RECIPES.length, 72);
  const frontend = Object.values(require('../scripts/frontend-sources.cjs').sourcePaths)
    .filter(name => name.endsWith('-recipes.js') || ['src/catalogue/recipe-details.js', 'src/ui/hero-carousel.js'].includes(name));
  assert.ok(frontend.length >= 15, 'recipe and hero source coverage');
  for (const name of frontend) {
    const code = fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');
    assert.doesNotMatch(code, /\p{Script=Devanagari}/u, name);
    assert.doesNotMatch(code, /translate\.googleapis\.com/, name);
  }
  const translation = fs.readFileSync(path.resolve(__dirname, '../src/i18n/translation.js'), 'utf8');
  new vm.Script(translation);
  assert.match(translation, /translate\.googleapis\.com\/translate_a\/single/);
  assert.match(translation, /const offline = new Map/);
  assert.match(translation, /seedCatalog\(recipes\)/);
  assert.doesNotMatch(src, /\p{Script=Devanagari}/u);
  assert.match(src, /<script src="\.\/src\/i18n\/translation\.js"><\/script>/);
  const legacy = fs.readFileSync(path.resolve(__dirname, './fixtures/legacy-app/index.html'), 'utf8');
  assert.doesNotMatch(legacy, /\p{Script=Devanagari}/u);
  assert.match(legacy, /import\(translationUrl.href\)/);
});

test('meal pairing rules exclude incompatible sauces and cross-cuisine staples', () => {
  const c = fn('function pairOK(', 'function mealTime(', {
    course: n => /Roti|Chapati|Bread|Paratha/.test(n) ? 'Bread' : /Sauce|Soup/.test(n) ? 'Side' : 'Main',
    REG: ['Rajasthani','Punjabi'], regionOf: () => 'Italian', onlyV: () => false,
    isV: () => false
  });
  const main = { n: 'Kurkuri Bhindi', cu: 'Rajasthani' };
  assert.equal(c.pairOK(main, {n: 'Pizza Sauce', cu: 'Italian'}), false);
  assert.equal(c.pairOK(main, {n: 'Italian Garlic Bread', cu: 'Italian'}), false);
  assert.equal(c.pairOK({n: 'Sarson da Saag', cu: 'Punjabi'}, {n: 'Makki di Roti', cu: 'Punjabi'}), true);
  assert.equal(c.pairOK(main, {n: 'Carrot Paratha',cu:'International / National'}), true);
  assert.equal(c.pairOK(main, {n: 'Beetroot Paratha',cu:'International / National'}), true);
});

test('whole meals exhaust distinct courses before reusing any dish', () => {
  const dishes = [];
  for (const [role, count] of Object.entries({Main: 8, Bread: 4, Rice: 4, Raita: 2, Sweet: 4, Salad: 1})) {
    for (let i = 1; i <= count; i++) {
      dishes.push({n: role + ' ' + i, ing: ['curd'], recipe: {}, x: [], p: 1, c: 1});
    }
  }
  dishes.push({...dishes.find(d => d.n === 'Raita 1'), n: 'RAITA 1'});
  const c = fn('function mealTime(', 'function mealTileHTML(', {
    score: () => dishes, course: name => name.split(' ')[0], isLong: () => false,
    pairOK: () => true, regionOf: () => 'Punjabi', REG: ['Punjabi'], INTL: 'International',
    tmax: 0, fitsTime: () => true, wProt: false, wSide: true, pslug: n => n.toLowerCase()
  });
  const meals = c.buildMeals();
  assert.equal(meals.length, 4,'continue with four-dish sets once the curd course runs out');
  assert.deepEqual(Array.from(meals,meal=>meal.items.length),[6,6,4,4]);
  const keys = meals.flatMap(meal => meal.items.concat(meal.salad || []).map(d => c.pslug(d.n)));
  assert.equal(keys.length, 21);
  assert.equal(new Set(keys).size, keys.length);

  for (const role of ['Main', 'Bread', 'Rice', 'Raita', 'Sweet']) {
    const count = role === 'Main' ? 104 : 52;
    for (let i = 0; i < count; i++) {
      dishes.push({n: role + ' extra ' + i, ing: ['curd'], recipe: {}, x: [], p: 1, c: 1});
    }
  }
  assert.ok(c.buildMeals().length > 50, 'the available complete meals are not cut off at 50');
});

test('whole meals fall back from six to five and finally four dishes without repeating recipes', () => {
  const dishes=[];
  for (const [role,count] of Object.entries({Main:10,Bread:5,Rice:1,Raita:2,Sweet:5})) {
    for(let n=0;n<count;n++)dishes.push({n:role+' '+n,ing:['curd'],recipe:{},x:[],p:1,c:1});
  }
  const c=fn('function mealTime(', 'function mealTileHTML(', {
    score:()=>dishes,course:name=>name.split(' ')[0],isLong:()=>false,
    pairOK:()=>true,regionOf:()=> 'Punjabi',REG:['Punjabi'],INTL:'International',
    tmax:0,fitsTime:()=>true,wProt:false,wSide:false,
    pslug:name=>name.toLowerCase()
  });
  const meals=c.buildMeals();
  assert.deepEqual(Array.from(meals,meal=>meal.items.length),[6,5,4,4,4]);
  const all=meals.flatMap(m=>m.items.map(d=>d.n));
  assert.equal(new Set(all).size,all.length);
  for(const meal of meals){
    assert.equal(meal.items.filter(d=>d.n.startsWith('Main ')).length,2);
    assert.equal(meal.items.filter(d=>d.n.startsWith('Bread ')).length,1);
    assert.equal(meal.items.filter(d=>d.n.startsWith('Sweet ')).length,1);
    assert.equal(meal.items.filter(d=>d.n.startsWith('Rice ')).length,meal.items.length===6?1:0);
    assert.equal(meal.items.filter(d=>d.n.startsWith('Raita ')).length,meal.items.length>=5?1:0);
  }
});

test('whole meals retry a faster accompaniment when the first choice cannot complete six courses', () => {
  const item = (name, prep, missing = []) => ({n:name, ing:['curd'], recipe:{}, x:missing, p:prep, c:1});
  const dishes = [item('Main A',1),item('Main B',1),item('Bread Slow',7),
    item('Bread Fast',1,['tomato']),item('Rice A',1),item('Raita A',1),item('Sweet A',1)];
  const c=fn('function mealTime(', 'function mealTileHTML(', {
    score:()=>dishes,course:name=>name.split(' ')[0],isLong:()=>false,
    pairOK:()=>true,regionOf:()=> 'Punjabi',REG:['Punjabi'],INTL:'International',
    tmax:10,fitsTime:minutes=>minutes<=10,wProt:false,wSide:false,
    pslug:name=>name.toLowerCase()
  });
  const meals=c.buildMeals();
  assert.equal(meals.length,1,'try another bread instead of silently losing the whole meal');
  assert.equal(meals[0].items[2].n,'Bread Fast');
  assert.equal(new Set(meals[0].items.map(d=>d.n)).size,6);
});

test('whole meals search beyond six cheap but incompatible rice choices', () => {
  const item=(name,prep,missing=[])=>({n:name,ing:['curd'],recipe:{},x:missing,p:prep,c:1});
  const dishes=[item('Main A',1),item('Main B',1),item('Bread A',1),
    ...Array.from({length:6},(_,i)=>item('Rice Slow '+i,5)),
    item('Rice Fast',1,['tomato']),item('Raita A',1),item('Sweet A',1)];
  const c=fn('function mealTime(', 'function mealTileHTML(', {
    score:()=>dishes,course:name=>name.split(' ')[0],isLong:()=>false,
    pairOK:()=>true,regionOf:()=> 'Punjabi',REG:['Punjabi'],INTL:'International',
    tmax:10,fitsTime:minutes=>minutes<=10,wProt:false,wSide:false,
    pslug:name=>name.toLowerCase()
  });
  const meals=c.buildMeals();
  assert.equal(meals.length,1,'the seventh viable option must not be silently excluded');
  assert.equal(meals[0].items[3].n,'Rice Fast');
});

test('whole meals reallocate scarce region-compatible rice to maximize complete meals', () => {
  const item=(name,region,missing=[])=>({n:name,ing:['curd'],recipe:{region},cu:region,x:missing,p:1,c:1});
  const dishes=[item('Main A1','A'),item('Main A2','A'),item('Main B1','B'),item('Main B2','B'),
    item('Rice Universal','Everyday'),item('Rice A','A'),item('Bread A','A'),item('Bread B','B'),
    item('Raita A','A'),item('Raita B','B'),item('Sweet A','A'),item('Sweet B','B')];
  const c=fn('function mealTime(', 'function mealTileHTML(', {
    score:()=>dishes,course:name=>name.split(' ')[0],isLong:()=>false,
    pairOK:(main,dish,role)=>role!=='Rice'||dish.n!=='Rice A'||main.recipe.region==='A',
    regionOf:recipe=>recipe.region,REG:['A','B'],INTL:'International',
    tmax:0,fitsTime:()=>true,wProt:false,wSide:false,
    pslug:name=>name.toLowerCase()
  });
  const meals=c.buildMeals();
  assert.equal(meals.length,2,'reserve the region-specific rice for its only valid main pair');
  assert.equal(new Set(meals.flatMap(m=>m.items.map(d=>d.n))).size,12);
  assert.ok(meals.every(meal=>meal.items.slice(0,2).every(d=>d.recipe.region===meal.theme)));
});

test('diet, search, unlimited shopping suggestions and clear-all code guards are present', () => {
  assert.match(src, /NV=\[[^\]]*"chickenstock"/);
  assert.match(src, /return sel\.all\?matchesModes\(m\):matchesFilters\(m,false\)&&\(crs==="meal"\|\|inSel\(m\)\);/);
  assert.match(src, /body\.classList\.toggle\("searching",!!rq\)/);
  assert.match(src, /cartDishes\(Infinity\)/);
  assert.match(src, /L\.slice\(0,visible\)/);
  assert.match(src, /else if\(v==="#none"\)Object\.keys\(st\)/);
  assert.doesNotMatch(src, /if\(!anyOn\(st\)\)selAll\(k\)\}\}\}catch/);
});

test('a whole meal can take a faster bread when the most pantry-friendly choice is too slow', () => {
  const dishes = [
    ['Main A',5,[]],['Main B',5,[]],['Bread Slow',30,[]],['Bread Fast',5,['atta']],
    ['Rice One',5,[]],['Raita One',5,[]],['Sweet One',5,[]],
  ].map(([n,p,x]) => ({n,p,x,c:0,ing:['curd'],recipe:{}}));
  const ctx=fn('function mealTime(', 'function mealTileHTML(', {
    score:()=>dishes,course:name=>name.split(' ')[0],isLong:()=>false,
    pairOK:()=>true,regionOf:()=>'Punjabi',REG:['Punjabi'],INTL:'International',
    tmax:40,fitsTime:time=>time<=40,wProt:false,wSide:false,pslug:name=>name.toLowerCase()
  });
  const [meal]=ctx.buildMeals();
  assert.equal(meal.t,30);
  assert.equal(meal.items[2].n,'Bread Fast');
});

test('vegetarian panna cotta guidance excludes animal gelatin', () => {
  const eggless = src.match(/\["Eggless Panna Cotta"[^\n]*/)?.[0] || '';
  const mango = src.match(/\["Mango Panna Cotta"[^\n]*/)?.[0] || '';
  for (const recipe of [eggless, mango]) {
    assert.ok(recipe.includes('agar-agar'));
    assert.ok(recipe.includes('never') || recipe.includes('not animal'));
    assert.ok(!recipe.includes('or gelatin'));
  }
});

test('Gajar Halwa has needed sugar and an explicit English recipe', () => {
  assert.match(src, /\["Gajar Halwa",1,20,45,0,\["carrot","milk","ghee","sugar"/);
  assert.match(src, /STEPS\["Gajar Halwa"\]=\{"en":\[/);
});

test('pantry image fallback and grocery-style grain category exist', () => {
  assert.match(src, /class='pantry-fallback'/);
  assert.match(src, /document\.addEventListener\("error",function\(e\)/);
  assert.match(src, /"Atta, Rice & Dal":\[\]/);
  assert.match(src, /\.pantry-photo:focus-visible/);
});

test('pantry retains the existing subcategory pills with four produce groups and grocery subcategories', () => {
  assert.match(src, /"Vegetables & Fruits":\[\]/);
  const expected={
    'Vegetables & Fruits':['Fresh Vegetables','Fresh Fruits','Coriander & Others','Exotics'],
    'Atta, Rice & Dal':['Rice & Poha','Dal & Pulses','Atta & Flours','Grains & Staples','Noodles & Batters'],
    'Oil, Ghee & Masala':['Salt/Sugar/Oil/Ghee','Ground Masala','Khada Masala'],
    'Dairy & Bread':['Milk and Bread','Paneer & Cheese','Eggs']
  };
  const section=src.slice(src.indexOf('var PANTRY_SUBCATEGORIES='),src.indexOf('function pantrySubcategory('));
  for(const [category,subgroups] of Object.entries(expected)){
    const ctx={};vm.runInNewContext(section,ctx);
    assert.deepEqual(Array.from(ctx.PANTRY_SUBCATEGORIES[category]),subgroups,category);
  }
  assert.ok(!expected['Vegetables & Fruits'].includes('Seasonal'));
  assert.match(src, /subgroups=\(PANTRY_SUBCATEGORIES\[c\[0\]\]\|\|\[\]\)/);
  assert.match(src, /data-pantry-sub/);
  assert.match(src, /pantrySubcategory\(c\[0\],x\[0\]\)===chosen/);
  assert.match(src, /class='ft/);
  assert.match(src, /class='pantry-subtabs'/);
});

test('pantry mapping places essential groceries correctly and preserves unique ingredient IDs', () => {
  const example = [
    ['Daily vegetables', [['potato','Potato'], ['tomato','Tomato'], ['broccoli','Broccoli']]],
    ['Fruits & coconut', [['apple','Apple'], ['banana','Banana']]],
    ['Herbs, chillies & aromatics', [['coriander','Coriander']]],
    ['Grains & flours', [['bajra','Bajra flour'], ['rice','Rice'], ['bread','Bread']]],
    ['Dairy', [['milk','Milk'], ['eggs','Eggs'], ['ghee','Ghee']]],
    ['Kitchen basics & spices', [['greenchutney','Green chutney'], ['cumin','Ground cumin'],
      ['bakingpowder','Baking powder'], ['cornflour','Cornflour'], ['water','Water']]],
    ['Specialty & other', [['mishri','Rock sugar'], ['datejaggery','Date palm jaggery']]],
    ['Non-veg — eggs, meat & fish', [['chicken','Chicken'], ['fish','Fish']]]
  ];
  const c = fn('/* ===== Smart pantry groups ===== */','function pantryGroupLabel(', {
    CATS: example, NAME:{}, NV:['eggs','chicken','fish']
  });
  const lookup = Object.fromEntries(c.CATS.flatMap(group => group[1].map(item => [item[0],group[0]])));
  assert.equal(Object.keys(lookup).length,21);
  assert.equal(lookup.potato,'Vegetables & Fruits');
  assert.equal(lookup.apple,'Vegetables & Fruits');
  assert.equal(lookup.coriander,'Vegetables & Fruits');
  assert.equal(lookup.rice,'Atta, Rice & Dal');
  assert.equal(lookup.bajra,'Atta, Rice & Dal');
  assert.equal(lookup.ghee,'Oil, Ghee & Masala');
  assert.equal(lookup.cumin,'Oil, Ghee & Masala');
  assert.equal(lookup.mishri,'Oil, Ghee & Masala');
  assert.equal(lookup.datejaggery,'Oil, Ghee & Masala');
  assert.equal(lookup.bakingpowder,'Bakery & Snacks');
  assert.equal(lookup.cornflour,'Atta, Rice & Dal');
  assert.equal(lookup.water,'Drinks & Specialty');
  assert.equal(lookup.greenchutney,'Sauces & Spreads');
  assert.equal(lookup.milk,'Dairy & Bread');
  assert.equal(lookup.eggs,'Dairy & Bread');
  assert.equal(lookup.chicken,'Meat & Fish');
  assert.equal(lookup.fish,'Meat & Fish');
  assert.equal(c.CATS.find(g => g[0]==='Meat & Fish')[3],1);
});

test('every core pantry item maps to one relevant subcategory and similar produce stays adjacent', () => {
  const base=src.slice(src.indexOf('var CATS=['),src.indexOf('var NAME={}'));
  const classifier=src.slice(src.indexOf('/* ===== Smart pantry groups ===== */'),src.indexOf('function pantryGroupLabel('));
  const ctx=vm.createContext({NAME:{},NV:['eggs','chicken','fish','mutton','prawn']});
  vm.runInContext(base+classifier,ctx);
  const subsection=src.slice(src.indexOf('var PANTRY_SUBCATEGORIES='),src.indexOf('function renderPantrySlides'));
  vm.runInContext(subsection,ctx);
  const sub=(group,id)=>ctx.pantrySubcategory(group,id);
  for(const category of ctx.CATS){
    if(!ctx.PANTRY_SUBCATEGORIES[category[0]])continue;
    for(const [id] of category[1])assert.ok(ctx.PANTRY_SUBCATEGORIES[category[0]].includes(sub(category[0],id)),`${id}: ${category[0]}`);
  }
  assert.equal(sub('Vegetables & Fruits','cauliflower'),'Fresh Vegetables');
  assert.equal(sub('Vegetables & Fruits','peas'),'Fresh Vegetables');
  assert.equal(sub('Vegetables & Fruits','mango'),'Fresh Fruits');
  assert.equal(sub('Vegetables & Fruits','garlic'),'Coriander & Others');
  assert.equal(sub('Vegetables & Fruits','mushroom'),'Exotics');
  assert.equal(sub('Atta, Rice & Dal','rice'),'Rice & Poha');
  assert.equal(sub('Atta, Rice & Dal','toor'),'Dal & Pulses');
  assert.equal(sub('Atta, Rice & Dal','bajra'),'Atta & Flours');
  for(const id of ['ghee','oil','salt','blacksalt','rocksalt','sugar','brownsugar','icingsugar','jaggery','datejaggery','mishri']){
    assert.equal(sub('Oil, Ghee & Masala',id),'Salt/Sugar/Oil/Ghee',id);
  }
  for(const id of ['redchillipowder','biryanimasala','paprika','sambarpowder']){
    assert.equal(sub('Oil, Ghee & Masala',id),'Ground Masala',id);
  }
  for(const id of ['cuminseeds','nutmeg','oregano','panchphoron','sabjaseeds']){
    assert.equal(sub('Oil, Ghee & Masala',id),'Khada Masala',id);
  }
  for(const id of ['milk','bread','pav','kulcha','preparedrotis','tortillas','tofu','soyachaap']){
    assert.equal(sub('Dairy & Bread',id),'Milk and Bread',id);
  }
  assert.equal(sub('Dairy & Bread','paneer'),'Paneer & Cheese');
  assert.equal(sub('Dairy & Bread','eggs'),'Eggs');
  const produce=ctx.CATS.find(g=>g[0]==='Vegetables & Fruits')[1];
  produce.push(['pearlonion','Pearl onions'],['springonion','Spring onions']);
  ctx.pantrySortItems('Vegetables & Fruits',produce);
  assert.deepEqual(Array.from(produce.slice(0,3),item=>item[0]),['onion','pearlonion','springonion']);
  const other=[['maplesyrup','Maple syrup'],['greenchutney','Green chutney'],['hoisinsauce','Hoisin sauce'],['soysauce','Soy sauce']];
  ctx.pantrySortItems('Sauces & Spreads',other);
  assert.deepEqual(Array.from(other,item=>item[0]),['greenchutney','soysauce','hoisinsauce','maplesyrup'],
    'everyday Indian pantry condiments precede specialty sauces without changing categories');
  const pantryMasala=[['oregano','Oregano'],['cinnamon','Cinnamon'],['cardamom','Cardamom']];
  ctx.pantrySortItems('Oil, Ghee & Masala',pantryMasala);
  assert.deepEqual(Array.from(pantryMasala,item=>item[0]),['cinnamon','cardamom','oregano']);
  assert.match(src, /CATS\.filter\(function\(c\)\{return nonveg\|\|!c\[3\]\}\)/,
    'the main pantry must also hide the meat group in vegetarian mode');
});

test('raw potato and bajra flour replace prepared pantry items with explicit cooking steps', () => {
  const load=(file,name,variable)=>{
    const js=fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
    const c={};vm.runInNewContext(js+`\nthis.recipe=${variable}.find(r=>r.name===${JSON.stringify(name)});`,c);
    return c.recipe;
  };
  const bajra=load('src/catalogue/rajasthani-recipes.js','Bajra Churma','RAJASTHANI_RECIPES');
  const kachori=load('src/catalogue/street-food-recipes.js','Raj Kachori Chaat','STREET_FOOD_RECIPES');
  const puff=load('src/catalogue/desi-recipes.js','Achari Aloo Puff','DESI_RECIPES');
  assert.ok(bajra.pantry.includes('bajra')&&!bajra.pantry.includes('cookedbajraroti'));
  assert.match(bajra.steps.en.join(' '),/Cook each roti.*Rest uncovered for 5 minutes/);
  for(const recipe of [kachori,puff]){
    assert.ok(recipe.pantry.includes('potato')&&!recipe.pantry.includes('boiledpotato'));
    assert.match(recipe.steps.en[0],/Boil the raw potato/);
    assert.ok(recipe.cook>=25);
  }
  assert.ok(kachori.pantry.includes('cookedchickpeas'),
    'chaat uses the distinct, explicitly ready-to-eat chickpea product');
  assert.doesNotMatch(src,/\["boiledpotato","Boiled potato"\]/);
  const northJs=fs.readFileSync(path.resolve(__dirname,'../src/catalogue/north-chaat-recipes.js'),'utf8');
  const north={};vm.runInNewContext(northJs+'\nthis.recipes=NORTH_CHAAT_CATALOG;',north);
  for(const recipe of north.recipes){
    assert.equal(new Set(recipe.pantry).size,recipe.pantry.length,recipe.name);
    assert.ok(!recipe.pantry.includes('boiledpotato'),recipe.name);
    if(recipe.steps.en.length>1)assert.match(recipe.steps.en[0],/^Boil the raw potatoes/);
  }
});

test('cart suggestions prefer recipes that need fewer extra ingredients and use more of the cart', () => {
  const recipes = [
    ['Fully covered', true, 10, 0, 0, ['tomato']],
    ['Still missing', true, 5, 0, 0, ['tomato', 'onion', 'paneer']],
    ['Covered by pantry and cart', true, 15, 0, 0, ['tomato', 'onion', 'rice', 'garlic?']],
    ['Two more', true, 20, 0, 0, ['paneer', 'lemon']],
    ['Excluded by filters', false, 1, 0, 0, ['tomato', 'onion']],
    ['Optional only', true, 1, 0, 0, ['rice', 'tomato?']],
  ];
  const c = fn('function requiredCartIngredients(', 'function cartDishCard(', {
    MEALS: recipes, cart: { tomato: 1, onion: 1 }, have: { rice: 1 }, cartMeals: [],
    matchesFilters: recipe => recipe[1], effP: recipe => recipe[2],
  });
  c.recipeIngredientAvailable=id=>!!c.have[id];
  c.dishState=recipe=>({h:recipe[5].filter(id=>!id.endsWith('?')&&c.have[id]),x:recipe[5].filter(id=>!id.endsWith('?')&&!c.have[id]),p:recipe[2],c:recipe[3],s:recipe[4]});
  c.dishElapsed=(p,c)=>p+c;
  const matches = c.cartDishes(4);
  const match = matches[0];
  assert.deepEqual(Array.from(matches, dish => dish.name), ['Still missing', 'Two more']);
  assert.equal(match.missing, 1);
  assert.deepEqual([...match.ingredients], ['paneer']);
  c.have = {};
  assert.equal(c.cartDishes(4)[0].name, 'Still missing');
  c.cart = { carrot: 1 };
  assert.deepEqual(Array.from(c.cartDishes(4), dish => dish.name).sort(), ['Fully covered', 'Optional only', 'Two more']);
});

test('adding all recipe ingredients preserves existing and legacy cart quantities', () => {
  const c = fn('function requiredCartIngredients(', 'function changeCartQuantity(', {
    cart: { tomato: 3, rice: true }, have: {}, cartMeals: [], all: () => {},
    recipeIngredientAvailable: () => false,
  });
  assert.equal(c.cartQuantity('rice'), 1);
  c.toggleRecipeIngredients(['tomato', 'onion']);
  assert.deepEqual(c.cart, { tomato: 3, rice: true, onion: 1 });
  c.toggleRecipeIngredients(['tomato', 'onion']);
  assert.deepEqual(c.cart, { rice: true });
});

test('PWA registers offline worker and caches the required shell files', () => {
  assert.match(src, /sw\.register\("\.\/sw\.js",\{updateViaCache:"none"\}\)/);
  assert.match(src, /sw\.addEventListener\("controllerchange"/);
  assert.match(src, /if\(!interacted&&!document\.querySelector\("dialog\[open\]"\)\)location\.reload\(\)/);
  assert.match(src, /registration\.update\(\)/);
  const update=src.slice(src.indexOf("async function checkUpdate(){"),src.indexOf('window.addEventListener("load",checkUpdate)'));
  assert.match(update,/method:"HEAD",cache:"no-store"/);
  assert.ok(update.indexOf("if(!probe.ok)return")<update.indexOf("sw.register("),'origin reachability must be checked before registration');
  assert.ok(update.indexOf("if(!probe.ok)return")<update.indexOf("registration.update("),'origin reachability must be checked before updates');
  assert.match(sw,/if\(req.method!=='GET'\) return/,'HEAD must bypass the installed shell cache');
  assert.match(sw, /const CACHE = 'hatri-v\d+[^']*'/);
  assert.match(sw, /'\.\/src\/i18n\/hindi-catalog\.js'/);
  assert.ok(sw.includes("'./src/i18n/translation.js'"));
  for (const item of ['src/state/preferences.js','src/account/auth.js','src/account/recipe-reels.js','src/ui/ingredient-images.js','src/catalogue/recipe-details.js','index.html','manifest.webmanifest','images/hatri-pantry-header.webp','src/catalogue/seasonal-recipes.js','src/catalogue/winter-recipes.js','src/catalogue/desi-recipes.js','src/catalogue/additional-recipes.js','src/account/activity.js','src/catalogue/international-recipes.js','src/ui/hero-carousel.js','images/hatri-dinner-header.webp','images/hatri-christmas-header.webp','images/mushroom-barley-soup.webp']) assert.ok(sw.includes(`'./${item}'`));
  new vm.Script(sw);
});

test('cloud preferences ignore and omit saved heaviness selections', () => {
  for (const folder of ['../src/account', './fixtures/legacy-app']) {
    const auth = fs.readFileSync(path.resolve(__dirname, folder, 'auth.js'), 'utf8');
    const start = auth.indexOf('function localSnapshot()');
    const end = auth.indexOf('function queueSave()', start);
    assert.ok(start >= 0 && end > start);
    const core = { have: { paneer: 1 } };
    const filters = { r: { 'North Indian': 1 }, o: { Festive: 1 }, t: { t3: 1 } };
    const window = {
      applyState: state => assert.deepEqual(state, core),
      stateObj: () => core,
      migrateWinterOccasion() {}, syncT() {}, saveF() {}, all() {},
    };
    const context = vm.createContext({ window });
    vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../src/state/preferences.js'), 'utf8'), context);
    vm.runInContext(auth.slice(start, end), context);
    context.applyCloud({
      core, filters: { ...filters, h: { Light: 1 } },
      choices: { occasion: 'Festive', heaviness: 'Light' },
    });
    assert.equal('HS' in window || 'hv' in window, false);
    const saved = JSON.parse(JSON.stringify(context.localSnapshot()));
    const expected = folder === '../src/account' ? { ...filters, winter: true } : filters;
    assert.deepEqual(saved.filters, expected);
    assert.deepEqual(saved.choices, { occasion: 'Festive' });
  }
});

test('community video feed keeps media out of Firestore and enforces its upload contract', () => {
  const reels = fs.readFileSync(path.resolve(__dirname, '../src/account/recipe-reels.js'), 'utf8');
  const rules = fs.readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf8');
  const storage = fs.readFileSync(path.resolve(__dirname, '../storage.rules'), 'utf8');
  assert.match(src, /id="reels-page"/);
  assert.match(reels, /collection\(db,\s*'publicRecipeVideos'\)/);
  assert.match(reels, /MAX_BYTES = 100 \* 1024 \* 1024/);
  assert.match(reels, /where\('status','==','published'\).*limit\(30\)/);
  assert.match(src, /id="reels-recipe-input"[^>]*list="reels-recipe-options"/);
  assert.match(src, /id="reels-back" aria-label="Back to suggestions"/);
  assert.doesNotMatch(src, /id="reels-title-input"|id="reel-edit-title"/);
  assert.match(src, /id="reels-preview-video"/);
  assert.match(src, /id="reels-video-record"/);
  assert.match(reels, /MAX_REEL_SECONDS = 15/);
  assert.match(src, /id="reels-upload-next"/);
  assert.match(src, /id="reels-map-recipe-open"/);
  assert.match(reels, /title:recipe\.name\.slice\(0,80\)/);
  for (const id of ['rq','q','mf-region-search','reels-recipe-input','reel-edit-recipe']) {
    assert.match(src, new RegExp('data-clear-for=["\\\']' + id + '["\\\']'));
  }
  assert.match(src, /input\.dispatchEvent\(new Event\("input",\{bubbles:true\}\)\)/);
  assert.match(src, /body\[data-v="reels"\]:not\(\[class\*="sh-"\]\)>\.tabbar\{display:flex!important/);
  assert.match(reels, /tile\.dataset\.openDish = String\(recipe\.index\)/);
  assert.match(reels, /const recipeTray = document\.getElementById\('dtray'\)/);
  assert.match(reels, /recipeTray\.addEventListener\('close',resumeReels\)/);
  const backend = fs.readFileSync(path.resolve(__dirname,'../functions/index.cjs'),'utf8');
  assert.match(backend,/title,recipeName,caption,credit,subtitles,subtitleLanguage/);
  assert.match(backend,/validated\(reelRecipe,request\.data\)/);
  const auth = fs.readFileSync(path.resolve(__dirname, '../src/account/auth.js'), 'utf8');
  assert.match(auth, /connectAuthEmulator\(auth, `http:\/\/\$\{location\.hostname\}:9099`/);
  assert.match(auth, /connectFirestoreEmulator\(database, location\.hostname, 8080\)/);
  assert.match(rules, /match \/publicRecipeVideos\/{videoId}/);
  assert.match(rules, /allow get: if resource\.data\.version == 2 && resource\.data\.status == 'published'/);
  assert.match(storage, /allow read, write: if false/);
});

test('the first-render recipe photo paths match the published photo index', () => {
  const catalog = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../images/photos.json')));
  const source = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
  const NORTH_INDIA_RECIPES = vm.runInNewContext(source('src/catalogue/north-india-recipes.js') + '\nNORTH_INDIA_RECIPES');
  const NORTH_CHAAT_RECIPES = vm.runInNewContext(source('src/catalogue/north-chaat-recipes.js') + '\nNORTH_CHAAT_RECIPES');
  const ctx = fn('var photoAliases=', 'function pslug(n)', {NORTH_INDIA_RECIPES, NORTH_CHAAT_RECIPES});
  for (const [slug, filename] of Object.entries(catalog)) {
    assert.equal(ctx.bundledPhotoPath(slug), 'images/' + filename);
  }
});

test('all mapped recipe photos and local ingredient photos exist', () => {
  const photos = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../images/photos.json')));
  // Sparse test checkouts leave most photo blobs out of the working tree.
  let tracked = new Set();
  try {
    tracked = new Set(execFileSync('git', ['ls-tree', '-r', '--name-only', 'HEAD', 'images'],
      {cwd: path.resolve(__dirname, '..'), encoding: 'utf8'}).trim().split('\n'));
  } catch { /* Full release ZIPs do not necessarily have git metadata. */ }
  let count = 0;
  for (const image of Object.values(photos)) {
    if (typeof image !== 'string' || !image.includes('.webp')) continue;
    const candidate = path.resolve(__dirname, '../images', image);
    assert.ok(fs.existsSync(candidate) || tracked.has(`images/${image}`), `Missing ${image}`);
    count++;
  }
  assert.ok(count > 500);
});

test('a failed photo decode can replace a bad cached image and reuse the repaired copy', async () => {
  const scope = 'https://example.org/hatri/';
  const src = scope + 'images/paneer-pulao.webp?v=38';
  const entries = new Map([[src, new Response('old')]]), handlers = {};
  const cache = {match: async key => entries.get(key)?.clone(), put: async (key, response) => entries.set(key, response),
    keys: async () => [...entries.keys()].map(key => new Request(key))};
  let downloads = 0;
  vm.runInNewContext(sw, {
    URL, self: {registration: {scope}, location: new URL(scope), addEventListener: (name, cb) => { handlers[name] = cb; }},
    caches: {open: async () => cache, match: async () => undefined},
    fetch: async (req, options) => {
      downloads++;
      assert.equal(options.cache, 'reload');
      return new Response('fresh', {headers: {'Content-Type':'image/webp'}});
    }
  });
  function request(url) {
    let result;
    handlers.fetch({request: new Request(url), respondWith: value => { result = value; }});
    return result;
  }
  assert.equal(await (await request(src)).text(), 'old');
  assert.equal(await (await request(src + '&photo-retry=1')).text(), 'fresh');
  assert.equal(await (await request(src)).text(), 'fresh');
  assert.equal(downloads, 1);
});

test('the service worker falls back on a server outage and leaves unrelated navigation alone', async () => {
  const scope='https://example.test/hatri/';
  const handlers={};
  let writes=0;
  vm.runInNewContext(sw,{
    URL,Response,Headers,self:{registration:{scope},location:new URL(scope),addEventListener:(name,callback)=>{handlers[name]=callback}},
    caches:{open:async()=>({match:async()=>new Response('Hatri shell'),put:async()=>{writes++}})},
    fetch:async()=>new Response('Maintenance',{status:503}),
  });
  const navigate=relative=>{
    let response;
    handlers.fetch({request:{method:'GET',mode:'navigate',url:new URL(relative,scope).href},respondWith:value=>{response=value}});
    return response;
  };
  assert.equal(await (await navigate('?reels=1')).text(),'Hatri shell');
  assert.equal(navigate('legacy/index.html'),undefined);
  assert.equal(writes,0);
});

test('the service worker serves one versioned offline shell without network or partial updates', async () => {
  const scope='https://example.test/hatri/';
  const handlers={};
  const cached=new Map([
    ['index.html','offline HTML'],
    ['src/state/preferences.js','offline preferences'],
    ['src/account/activity.js','offline activity'],
    ['src/i18n/translation.js','offline translations'],
    ['src/account/recipe-reels.js','offline reels'],
    ['manifest.webmanifest','offline manifest'],
  ].map(([name,body])=>[new URL(name,scope).href,new Response(body)]));
  let downloads=0,writes=0;
  vm.runInNewContext(sw,{
    URL,Request,Response,Headers,
    self:{registration:{scope},location:new URL(scope),addEventListener:(name,callback)=>{handlers[name]=callback}},
    caches:{open:async()=>({
      match:async (key,options)=>{
        assert.equal(typeof key,'string','canonical URL avoids reload/module request metadata');
        assert.equal(options?.ignoreVary,true);
        return cached.get(key)?.clone();
      },
      put:async()=>{writes++},
    })},
    fetch:async()=>{downloads++;return new Response('network version')},
  });
  const request=(relative,navigation=false)=>{
    let response;
    handlers.fetch({request:{method:'GET',mode:navigation?'navigate':'same-origin',url:new URL(relative,scope).href},
      respondWith:value=>{response=value}});
    return response;
  };
  assert.equal(await (await request('?reels=1',true)).text(),'offline HTML');
  for(const [name,body] of [['src/state/preferences.js','offline preferences'],['src/account/activity.js','offline activity'],['src/i18n/translation.js','offline translations'],
    ['src/account/recipe-reels.js','offline reels'],['manifest.webmanifest','offline manifest']]) {
    assert.equal(await (await request(name)).text(),body,`${name} comes from the installed version`);
  }
  assert.equal(downloads,0,'an installed shell never depends on a healthy origin');
  assert.equal(writes,0,'online requests cannot silently overwrite one shell file');
  assert.equal(await (await request('not-in-shell.txt')).text(),'network version');
  assert.equal(downloads,1,'unrelated resources still use the network');
});

test('service worker verifies the complete shell before activating and bypasses old HTTP-cache files', async () => {
  const scope='https://example.test/hatri/';
  const handlers={};
  let missing='src/state/preferences.js',empty='',activations=0,installedRequests=[];
  vm.runInNewContext(sw,{
    URL,Request,
    self:{registration:{scope},location:new URL(scope),addEventListener:(name,callback)=>{handlers[name]=callback},
      skipWaiting:async()=>{activations++}},
    caches:{open:async()=>({
      addAll:async requests=>{installedRequests=requests},
      match:async key=>missing&&String(key).endsWith('/'+missing)?undefined:
        new Response(empty&&String(key).endsWith('/'+empty)?'':'present'),
    })},
  });
  const install=()=>{
    let installation;
    handlers.install({waitUntil:value=>{installation=value}});
    return installation;
  };
  await assert.rejects(install(),/Incomplete Hatri offline shell: .\/src\/state\/preferences.js/);
  assert.equal(activations,0,'incomplete installs never activate');
  assert.ok(installedRequests.length>20);
  assert.ok(installedRequests.every(req=>req.cache==='reload'),'precache skips stale browser HTTP cache');
  missing='src/account/activity.js';
  await assert.rejects(install(),/Incomplete Hatri offline shell: .\/src\/account\/activity.js/);
  missing='';empty='src/i18n/translation.js';
  await assert.rejects(install(),/Empty Hatri offline shell: .\/src\/i18n\/translation.js/);
  assert.equal(activations,0,'missing or empty scripts must never activate');
  empty='';
  await install();
  assert.equal(activations,1,'complete shell is allowed to activate');
});

test('upgrading an old shell migrates saved recipe photos without deleting unrelated caches', async () => {
  const scope='https://example.test/hatri/',photo=new URL('images/gajar-halwa.webp?v=38',scope).href;
  const handlers={},deleted=[];
  const records=new Map([
    ['hatri-v28-dynamic-cart-dishes',new Map([[photo,new Response('WEBP image',{headers:{'Content-Type':'image/webp'}})]])],
    ['other-app-cache',new Map()],
  ]);
  let claimed=0;
  const cache=name=>({
    keys:async()=>[...records.get(name).keys()].map(url=>new Request(url)),
    match:async key=>records.get(name).get(typeof key==='string'?key:key.url)?.clone(),
    put:async(key,res)=>{records.get(name).set(typeof key==='string'?key:key.url,res.clone())},
    delete:async key=>records.get(name).delete(typeof key==='string'?key:key.url),
  });
  vm.runInNewContext(sw,{
    URL,Request,
    self:{registration:{scope},location:new URL(scope),clients:{claim:async()=>{claimed++}},
      addEventListener:(name,handler)=>{handlers[name]=handler}},
    caches:{
      open:async name=>{if(!records.has(name))records.set(name,new Map());return cache(name)},
      keys:async()=>[...records.keys()],
      delete:async name=>{deleted.push(name);return records.delete(name)},
    },
  });
  let activation;
  handlers.activate({waitUntil:promise=>{activation=promise}});
  await activation;
  assert.equal(await records.get('hatri-recipe-photos').get(photo).text(),'WEBP image');
  assert.deepEqual(deleted,['hatri-v28-dynamic-cart-dishes']);
  assert.ok(records.has('other-app-cache'));
  assert.equal(claimed,1);
});

test('every catalog image has one unique slot in a shared WebP preview atlas', () => {
  const a=fn('var mealPreviewSize=', 'var bundledPhotos=');
  const catalog=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../images/photos.json')));
  const paths=[...new Set(Object.values(catalog))].sort().map(filename=>'images/'+filename);
  const entries=[...Object.keys(a.mealPhotoPreviews),...Object.keys(a.northIndiaMealPhotoPreviews)];
  assert.equal(new Set(entries).size,entries.length,'no duplicate preview slots');
  assert.deepEqual(entries.sort(),paths,'all photos are included');
  assert.equal(a.mealPreviewSize,72);
  const atlases=[
    [a.mealPhotoPreviews,a.mealPreviewColumns,a.mealPreviewRows,a.mealPreviewAsset,'meal-previews.webp','MEAL_PREVIEW'],
    [a.northIndiaMealPhotoPreviews,a.northIndiaMealPreviewColumns,a.northIndiaMealPreviewRows,a.northIndiaMealPreviewAsset,'meal-previews-north-india.webp','NORTH_INDIA_MEAL_PREVIEW']
  ];
  for(const [mapping,columns,rows,asset,filename,constant] of atlases){
    const names=Object.keys(mapping).sort();
    assert.deepEqual(Object.entries(mapping),names.map((name,i)=>[name,i]));
    assert.equal(rows,Math.ceil(names.length/columns));
    const bytes=fs.readFileSync(path.resolve(__dirname,'../images',filename));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    assert.equal(bytes.readUInt32LE(4)+8,bytes.length);
    const revision=require('node:crypto').createHash('sha256').update(bytes).digest('hex').slice(0,12);
    assert.equal(asset,'./images/'+filename+'?v='+revision);
    assert.ok(sw.includes("const "+constant+" = '"+asset+"';"));
  }
});


test('meal shuffle preserves entire sets and stays stable until another roll', () => {
  const c=fn('function shuffleDishes(', 'function isLong(', {});
  const meals=Array.from({length:12},(_,i)=>({key:'meal-'+i,items:Array.from({length:4+i%3},(_,j)=>({n:i+'-'+j}))}));
  const shuffled=c.shuffledMeals(meals);
  assert.equal(shuffled.length,meals.length);
  assert.deepEqual(Array.from(shuffled,m=>m.key).sort(),meals.map(m=>m.key).sort());
  assert.ok(Array.from(shuffled).every(m=>meals.includes(m)), 'whole meal objects remain intact');
  assert.deepEqual(Array.from(c.shuffledMeals(meals),m=>m.key),Array.from(shuffled,m=>m.key));
  c.mealShufflePool=null;
  assert.notEqual(c.shuffledMeals(meals)[0].key,shuffled[0].key);
  assert.deepEqual(Array.from(c.shuffledMeals([])),[]);
});

test('homepage pantry search matches every visible category and preserves ingredient identity', () => {
  const c=fn('function smartQueryTokens(', 'function smartScopeHTML(', {});
  const pantry=fn('function pantrySearchItems(', 'function renderPantrySlides(', {
    smartTokenMatch:c.smartTokenMatch,smartQueryTokens:c.smartQueryTokens,
    searchText: name => (name+' '+({Potato:'आलू', 'Pearl Onion':'प्याज'}[name]||'')).toLowerCase()
  });
  const cats=[['Produce',[['potato','Potato'],['pearlonion','Pearl Onion']]],['Grains',[['basmatirice','Basmati Rice']]]];
  const ids=q=>Array.from(pantry.pantrySearchItems(cats,q),item=>item[0]);
  assert.deepEqual(ids('RICE'),['basmatirice']);
  assert.deepEqual(ids(' pearl onion '),['pearlonion']);
  assert.deepEqual(ids('आलू'),['potato']);
  assert.deepEqual(ids('missing'),[]);
  assert.deepEqual(ids(''),['potato','pearlonion','basmatirice']);
  assert.deepEqual(ids('aloo'),['potato']);
  assert.deepEqual(ids('potto'),['potato']);
  assert.doesNotMatch(src,/id="home-pantry-search"/);
  assert.match(src,/data-clear-for="rq"/);
  assert.match(src,/smartIngredientHTML\(q\)/);
  assert.doesNotMatch(src,/pantry-search-shortcut/);
  assert.match(src,/id='ingredient-preview-title'|title\.id='ingredient-preview-title'/);
  assert.match(src,/target\.getAttribute\('aria-label'\)/);
});

test('dish shuffle keeps its order when pantry changes rerank the same eligible dishes', () => {
  const c=fn('function shuffleDishes(', 'function isLong(', {});
  const dishes=[{n:'A',x:['tomato']},{n:'B',x:[]},{n:'C',x:['onion']}];
  const order=Array.from(c.shuffledSuggestions(dishes),dish=>dish.n);
  const reranked=[{n:'C',x:[]},{n:'A',x:[]},{n:'B',x:['milk']}];
  const result=Array.from(c.shuffledSuggestions(reranked));
  assert.deepEqual(result.map(dish=>dish.n),order);
  assert.ok(result.every(dish=>reranked.includes(dish)),'cards use freshly computed pantry availability');
  assert.deepEqual(Array.from(c.shuffledSuggestions(reranked.slice(1)),dish=>dish.n).sort(),['A','B']);
});


test('review-only candidates cannot pass recipe promotion validation', () => {
  const {checkBatch}=require('../scripts/check-recipe-promotion.cjs');
  const rows=[{name:'Garhwali Chainsoo'}];
  const release={titles:new Set(),dishes:new Set(),recipes:new Set(),photos:{},photoExists:()=>false};
  const failures=checkBatch(rows,{},release);
  assert.equal(failures.length,1);
  assert.match(failures[0],/missing from recipe corpus/);
  assert.match(failures[0],/missing from Excel dish tab/);
  assert.match(failures[0],/missing from Excel Recipes tab/);
  assert.match(failures[0],/missing mapped live photo/);
  const complete={titles:new Set(['Garhwali Chainsoo']),dishes:new Set(['Garhwali Chainsoo']),recipes:new Set(['Garhwali Chainsoo']),photos:{'garhwali-chainsoo':'garhwali-chainsoo.webp'},photoExists:()=>true};
  assert.deepEqual(checkBatch(rows,{},complete),[]);
  assert.match(checkBatch(rows.concat(rows),{},complete)[0],/repeated candidate/);
  const aliases=[{name:'Chainsu'}];
  assert.match(checkBatch(aliases,{'Chainsu':{canonicalName:'Garhwali Chainsoo'}},complete)[0],/explicit reason/);
  assert.deepEqual(checkBatch(aliases,{'Chainsu':{canonicalName:'Garhwali Chainsoo',reason:'Reviewed spelling alias of same dish'}},complete),[]);
  assert.match(checkBatch(rows,{}, {...complete,photoExists:()=>false})[0],/missing mapped live photo/);
});

test('changed recipe batches must be promoted before release', () => {
  const base=process.env.HATRI_BASE_REF;
  if(!base || /^0+$/.test(base))return;
  execFileSync(process.execPath,[path.resolve(__dirname,'../scripts/check-recipe-promotion.cjs'),'--base',base],{cwd:path.resolve(__dirname,'..'),stdio:'inherit'});
});


test('North Indian batch records are bilingual, unique and fully mapped',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/catalogue/north-india-recipes.js'),'utf8')+'\n;globalThis.batch=NORTH_INDIA_RECIPES;globalThis.pantry=NORTH_INDIA_PANTRY;globalThis.measured=NORTH_INDIA_INGREDIENT_ROWS;',context);
  const rows=context.batch;const historical=rows.filter(r=>!r.batchId);assert.equal(historical.length,277);assert.equal(new Set(rows.map(r=>r.name)).size,rows.length);
  assert.equal(historical.filter(r=>r.course==='Main').length,87);
  assert.equal(historical.filter(r=>r.course==='Bread').length,24);
  assert.equal(historical.filter(r=>r.course==='Rice').length,10);
  assert.equal(historical.filter(r=>r.course==='Side').length,33);
  assert.equal(historical.filter(r=>r.course==='Snack').length,64);
  assert.equal(historical.filter(r=>r.course==='Complete').length,20);
  assert.equal(historical.filter(r=>r.course==='Curd').length,2);
  assert.equal(historical.filter(r=>r.course==='Sweet').length,32);
  assert.equal(historical.filter(r=>r.course==='Pickle').length,4);
  assert.equal(historical.filter(r=>r.course==='Soup').length,1);
  assert.equal(historical.filter(r=>r.season==='Winter').length,14);
  const map=JSON.parse(fs.readFileSync(path.join(__dirname,'../images/photos.json')));
  for(const r of rows){
    assert.equal(r.amounts.en.length,r.pantry.length,r.name);
    r.amounts.en.forEach((line,i)=>assert.equal(context.measured.get(r.pantry.join('|')+'\n'+line),r.pantry[i].replace(/\?$/,'')));
    assert.equal(map[r.photo.replace(/\.webp$/,'')],r.photo);
    assert.ok(fs.existsSync(path.join(__dirname,'../images',r.photo)),r.name);
  }
  for(const [id] of context.pantry)assert.ok(fs.existsSync(path.join(__dirname,'../images/ingredients/hatri-'+id+'.webp')),id);
  const rus=rows.find(r=>r.name==='Kumaoni Rus');
  const coriander=rus.pantry.indexOf('coriander?');
  assert.notEqual(coriander,-1);
  const garnish=rus.amounts.en[coriander];
  assert.match(garnish,/\boptional\b/i);
  assert.equal(context.measured.get(rus.pantry.join('|')+'\n'+garnish),'coriander');
  assert.ok(rows.find(r=>r.name==='Garhwali Chainsoo').keywords.includes('Chansoo'));
  assert.match(src,/regionalFlatbreads,cafeRecipes,regionalVegetarian,northIndia\)\.forEach/);
  assert.ok(sw.includes("'./src/catalogue/north-india-recipes.js'")&&sw.includes("'./src/i18n/north-india-hindi.js'"));
});

test('offline resource misses return a Response error instead of undefined',async()=>{
  const scope='https://example.test/hatri/',handlers={};
  vm.runInNewContext(sw,{URL,Response,Headers,self:{registration:{scope},location:new URL(scope),addEventListener:(n,cb)=>handlers[n]=cb},caches:{open:async()=>({match:async()=>undefined}),match:async()=>undefined},fetch:async()=>{throw Error('offline')}});
  for(const [relative,mode] of [['missing.txt','same-origin'],['icons/missing.png','same-origin'],['src/ui/catalogue-preview.js','same-origin']]){
    let promise;handlers.fetch({request:{method:'GET',mode,url:new URL(relative,scope).href},respondWith:p=>promise=p});
    const result=await promise;assert.ok(result instanceof Response);assert.equal(result.type,'error');
  }
});

test('navigation recovers from alternate same-version shell and cold offline miss',async()=>{
  const scope='https://example.test/hatri/',handlers={};let rootAvailable=true;
  vm.runInNewContext(sw,{URL,Response,Headers,self:{registration:{scope},location:new URL(scope),addEventListener:(n,cb)=>handlers[n]=cb},caches:{open:async()=>({match:async key=>key===scope&&rootAvailable?new Response('installed root'):undefined})},fetch:async()=>{throw Error('offline')}});
  function nav(){let p;handlers.fetch({request:{method:'GET',mode:'navigate',url:scope+'?cataloguePilot=1&utm_source=test'},respondWith:v=>p=v});return p;}
  assert.equal(await (await nav()).text(),'installed root');
  rootAvailable=false;
  const fallback=await nav();assert.equal(fallback.status,503);assert.match(await fallback.text(),/Your saved kitchen has not been cleared/);
});


test('Safari navigation never receives a followed redirect from cached app HTML',async()=>{
  const scope='https://example.test/hatri/',index=scope+'index.html',handlers={};
  let rootAvailable=true,finalURL=scope,networkCalls=0;
  const redirect=()=>{
    const response=new Response('installed redirected HTML',{headers:{'Content-Type':'text/html','Content-Security-Policy':"default-src 'self'",'Content-Encoding':'gzip','Content-Length':'99'}});
    Object.defineProperties(response,{redirected:{value:true},url:{value:finalURL}});
    return response;
  };
  vm.runInNewContext(sw,{URL,Response,Headers,self:{registration:{scope},location:new URL(scope),addEventListener:(n,cb)=>handlers[n]=cb},caches:{open:async()=>({match:async key=>key===scope?(rootAvailable?new Response('canonical root'):undefined):key===index?redirect():undefined})},fetch:async()=>{networkCalls++;throw Error('offline')}});
  function nav(url){let p;handlers.fetch({request:{method:'GET',mode:'navigate',redirect:'manual',url},respondWith:v=>p=v});return p;}
  assert.equal(await (await nav(scope)).text(),'canonical root');
  const explicit=await nav(index);
  assert.equal(explicit.redirected,false);
  assert.equal(explicit.headers.get('Content-Security-Policy'),"default-src 'self'");
  assert.equal(explicit.headers.get('Content-Encoding'),null);
  assert.equal(explicit.headers.get('Content-Length'),null);
  assert.equal(await explicit.text(),'installed redirected HTML');
  rootAvailable=false;
  assert.equal(await (await nav(scope)).text(),'installed redirected HTML');
  assert.equal(networkCalls,0,'offline redirect normalization needs no network');
  finalURL='https://other.example/';
  assert.equal((await nav(index)).status,503,'never replay a redirected off-origin document');
});

test('external ingredient cache survives repeated visits and storage failures',async()=>{
  const scope='https://example.test/hatri/',handlers={},records=new Map();
  const url='https://huggingface.co/datasets/ionicam/ingredient-atlas/resolve/main/images/webp/512/produce/onion.webp';
  let downloads=0,denied=false,offline=false;
  const cache={match:async req=>records.get(typeof req==='string'?req:req.url)?.clone(),
    put:async(req,res)=>records.set(typeof req==='string'?req:req.url,res.clone()),
    keys:async()=>[...records.keys()].map(key=>new Request(key)),delete:async key=>records.delete(key)};
  vm.runInNewContext(sw,{URL,Request,Response,Headers,self:{registration:{scope},location:new URL(scope),addEventListener:(n,cb)=>handlers[n]=cb},
    caches:{open:async name=>{assert.equal(name,'hatri-ingredient-photos-v1');if(denied)throw Error('storage denied');return cache;}},
    fetch:async()=>{downloads++;if(offline)throw Error('offline');return new Response('image',{headers:{'Content-Type':'image/webp'}});}});
  async function request(value=url){let p;const writes=[];handlers.fetch({request:new Request(value),respondWith:v=>p=v,waitUntil:v=>writes.push(v)});const result=await p;await Promise.all(writes);return result;}
  assert.equal(await (await request()).text(),'image');
  assert.equal(await (await request()).text(),'image');assert.equal(downloads,1);
  offline=true;assert.equal(await (await request()).text(),'image');assert.equal(downloads,1);
  assert.equal((await request(url+'?missing=1')).type,'error');
  offline=false;denied=true;assert.equal(await (await request()).text(),'image');
});

test('static atlas display mapping preserves canonical catalogue URLs',()=>{
  const context={ingredientPhotoUrl:()=> 'https://example.test/onion.webp',HATRI_STATIC_ATLAS:{'https://example.test/onion.webp':'images/ingredient-atlas/copy.webp'}};
  const ctx=fn('function displayIngredientAtlasPhoto(url,enabled){','function ingredientTileHTML(id,label,on,position){',context);
  assert.equal(ctx.ingredientDisplayPhotoUrl('onion'),'images/ingredient-atlas/copy.webp');
  assert.equal(ctx.ingredientPhotoUrl('onion'),'https://example.test/onion.webp');
  delete ctx.HATRI_STATIC_ATLAS;assert.equal(ctx.ingredientDisplayPhotoUrl('onion'),'https://example.test/onion.webp');
});

test('offline bundled photo misses resolve to an uncached response and never reject the fetch event',async()=>{
  const scope='https://example.test/hatri/',handlers={},records=new Map();
  const cached=scope+'images/cached.webp?v=38',missing=scope+'images/uncached.webp?v=38';
  records.set(cached,new Response('cached image',{headers:{'Content-Type':'image/webp'}}));
  let writes=0,downloads=0,denied=false,offline=true;
  const cache={match:async key=>records.get(key)?.clone(),put:async(key,response)=>{writes++;records.set(key,response);},
    keys:async()=>[...records.keys()].map(key=>new Request(key)),delete:async key=>records.delete(key)};
  vm.runInNewContext(sw,{URL,Request,Response,Headers,self:{registration:{scope},location:new URL(scope),addEventListener:(n,cb)=>handlers[n]=cb},
    caches:{open:async()=>{if(denied)throw Error('storage unavailable');return cache;},match:async()=>undefined},
    fetch:async()=>{downloads++;if(offline)throw Error('offline');return new Response('recovered image',{headers:{'Content-Type':'image/webp'}});}});
  function request(url){let result;handlers.fetch({request:new Request(url),respondWith:p=>result=p});return result;}
  assert.equal(await (await request(cached)).text(),'cached image');assert.equal(downloads,0);
  for(const url of [missing,missing+'&photo-retry=1',cached+'&photo-retry=1']){
    const response=await request(url);assert.equal(response.status,503);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(await response.text(),'');
  }
  denied=true;assert.equal((await request(missing)).status,503);
  assert.equal(writes,0,'offline misses must never poison the photo cache');
  assert.equal(await records.get(cached).clone().text(),'cached image');
  denied=false;offline=false;
  assert.equal(await (await request(missing)).text(),'recovered image');assert.equal(writes,1);
  assert.equal(await (await request(missing)).text(),'recovered image');assert.equal(downloads,5);
});

test('the Food Lab and Bristi additions have dedicated photos, diet flags and real Hindi methods',()=>{
  const context=vm.createContext({HATRI_HINDI_CATALOG:{titles:{},amounts:{},steps:{},ingredients:{},interfaceText:{}}});
  for (const file of ['src/catalogue/north-india-recipes.js','src/i18n/north-india-hindi.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context);
  const rows=vm.runInContext('NORTH_INDIA_RECIPES',context);
  const additions=["Amla Launji","Aloo Papad","Fruit Custard Without Custard","Kala Jamun","Kathal Sabji","Lahsun Methi Curry","Black Chana Kohda Sabji","Milona Roti with Aloo Sabji","Cooker Mix Veg","Hot Garlic Paneer","Bhindi Onion Tomato Gravy","Potato Twisters","Momo Chutney","Tandoori Chicken","Pani Puri (Golgappa)","Instant Dosa Batter","Dal Dhokli","Veg Kolhapuri","Jowar Dosa","Vegan Ramen","Tandoori Corn","Butter Garlic Corn","Crispy Chicken Popcorn","Schezwan Chutney","Chilli Chicken"];
  const photos=new Set();
  for(const name of additions){
    const row=rows.find(r=>r.name===name);
    assert.ok(row,name);
    assert.equal(row.nonveg,['Tandoori Chicken','Crispy Chicken Popcorn','Chilli Chicken'].includes(name),name);
    assert.ok(!photos.has(row.photo),name);
    photos.add(row.photo);
    const hi=context.HATRI_HINDI_CATALOG;
    assert.match(hi.titles[name],/\p{Script=Devanagari}/u);
    for(const line of row.steps.en){
      assert.match(hi.steps[line],/\p{Script=Devanagari}/u);
      assert.doesNotMatch(hi.steps[line],/सामग्री मिलाकर बताए अनुसार पकाएं/);
    }
    for(const line of row.amounts.en)assert.match(hi.amounts[line],/\p{Script=Devanagari}/u);
  }
});
