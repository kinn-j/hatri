// Production-only transformations. Keep source catalogue identities unchanged.
function applyPerformance(html,rows,replaceRequired){
 const paths=new Set(rows.map(r=>r.path));
 const stems=new Map();
 for(const path of paths){
  const stem=path.replace(/\.[^.\/]+$/,'');
  if(!stems.has(stem))stems.set(stem,[]);
  stems.get(stem).push(path);
 }
 const aliases=Object.create(null);
 for(const [stem,options] of stems){
  if(options.length===1&&!paths.has(stem+'.webp'))aliases[stem+'.webp']=options[0];
 }
 // Only exact stem substitutions; never guess an unrelated recipe photo.
 html=replaceRequired(html,'  bundledPhotos[key]=bundledPhotoPath(key);',
  '  var expected=bundledPhotoPath(key),actual=HATRI_R2_PATHS.has(expected)?expected:HATRI_R2_ALIASES[expected];if(actual)bundledPhotos[key]=actual;');
 html=replaceRequired(html,'MEALS.forEach(function(recipe){\n  var key=pslug(recipe[0]);',
  'var HATRI_R2_PATHS=new Set('+JSON.stringify([...paths])+'),HATRI_R2_ALIASES='+JSON.stringify(aliases)+';\nMEALS.forEach(function(recipe){\n  var key=pslug(recipe[0]);');
 // Bound initial DOM and image requests. Full result counts remain unchanged.
 html=replaceRequired(html,'var DISH_BATCH=60,','var DISH_BATCH=18,');
 html=replaceRequired(html,'function renderResults(){\n  renderTop();',
  'var MEAL_BATCH=6,mealPageLimit=MEAL_BATCH,mealPageKey="",browseSnapshot=null;\nfunction renderResults(pageOnly){\n  if(pageOnly!==true||!browseSnapshot)renderTop();');
 html=replaceRequired(html,'if(rq){renderSearch(r,rq);return}',
  'if(rq){browseSnapshot=null;renderSearch(r,rq);return}');
 html=replaceRequired(html,'var vrat=vratOnly(),dishes=score(true),meals=sel.meal?buildMeals():[];\n  if(!shuffleActive&&!sel.all)dishes=tablePersonalize(dishes);\n  if(shuffleActive){dishes=shuffledSuggestions(dishes);if(sel.meal)meals=shuffledMeals(meals)}',
  'var vrat=vratOnly(),dishes,meals;\n  if(pageOnly===true&&browseSnapshot){dishes=browseSnapshot.dishes;meals=browseSnapshot.meals;}else{\n    dishes=score(true);meals=sel.meal?buildMeals():[];\n    if(!shuffleActive&&!sel.all)dishes=tablePersonalize(dishes);\n    if(shuffleActive){dishes=shuffledSuggestions(dishes);if(sel.meal)meals=shuffledMeals(meals)}\n    browseSnapshot={dishes:dishes,meals:meals};\n  }\n  var nextMealKey=JSON.stringify(meals.map(function(m){return m.key}));if(nextMealKey!==mealPageKey){mealPageKey=nextMealKey;mealPageLimit=MEAL_BATCH;}');
 html=replaceRequired(html,'var listed=meals;','var listed=meals.slice(0,mealPageLimit);');
 html=replaceRequired(html,'    html+="</section>";',
  '    if(listed.length<meals.length)html+="<div class=\'load-more\'><p class=\'sub\'>"+listed.length+" of "+meals.length+" meals shown</p><button type=\'button\' class=\'btn primary\' data-more-meals=\'1\'>Show more meals</button></div>";\n    html+="</section>";');
 html=replaceRequired(html,'else if(t.dataset.loadMore!==undefined){dishPageLimit=Infinity;renderResults();e.preventDefault()}',
  'else if(t.dataset.moreMeals!==undefined){mealPageLimit+=MEAL_BATCH;renderResults(true);e.preventDefault()}\n  else if(t.dataset.loadMore!==undefined){dishPageLimit=Infinity;renderResults(true);e.preventDefault()}');
 html=replaceRequired(html,'dishPageLimit+=DISH_BATCH;\n    renderResults();','dishPageLimit+=DISH_BATCH;\n    renderResults(true);');
 // Avoid racing a full render with offscreen dish pagination.
 html=replaceRequired(html,'{rootMargin:"600px 0px"}','{rootMargin:"120px 0px"}');
 // Reuse the existing deterministic compatibility computation within each
 // allocation run, including alternate variants. Never change eligible sets.
 html=replaceRequired(html,'function buildMeals(){\n  var pools=',
  'function buildMeals(){\n  var pairCache=new Map();function compatible(main,dish,role){var key=main.n+"\\u0000"+dish.n+"\\u0000"+role;if(pairCache.has(key))return pairCache.get(key);var ok=pairOK(main,dish,role);if(pairCache.size<20000)pairCache.set(key,ok);return ok}\n  var pools=');
 html=replaceRequired(html,'if(!pairOK(main,dish,role))continue;','if(!compatible(main,dish,role))continue;');
 return html;
}
module.exports={applyPerformance};
