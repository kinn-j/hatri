/* Cross-check the measured recipe corpus against selectable pantry names.
 * Run: node scripts/audit-recipe-pantry.cjs
 * This is an audit, not an ingredient generator: do not create pantry tiles
 * from free-form cooking instructions or quantities.
 */
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const ctx=vm.createContext({have:{},cart:{},cartQuantity:()=>0,escapeHTML:x=>x});
const scripts=['vrat-recipes','quick-north-recipes','street-food-recipes','north-chaat-recipes',
  'no-cook-recipes','indian-flatbreads','cafe-recipes','rajasthani-recipes','seasonal-recipes',
  'winter-recipes','international-recipes','desi-recipes','additional-recipes',
  'recipe-details','ingredient-images'];
scripts.forEach(file=>vm.runInContext(require('./frontend-sources.cjs').readSource(file+'.js'),ctx));
vm.runInContext(html.slice(html.indexOf('var CATS='),html.indexOf('var CUIS=')),ctx);
const north=html.match(/var NI=(\[[\s\S]*?\]),FIX=/);
if(!north)throw Error('Cannot find the extended pantry registration');
vm.runInContext('var NI='+north[1]+'; NI.forEach(i=>NAME[i[0]]=i[1]);',ctx);
const extras=html.slice(html.indexOf('var RECIPE_PANTRY_EXTRAS='),
  html.indexOf('RECIPE_PANTRY_EXTRAS.forEach'));
vm.runInContext(extras+'; RECIPE_PANTRY_EXTRAS.forEach(i=>NAME[i[0]]=i[1]);',ctx);
const vratFrom=html.indexOf('var ingredients=[',html.indexOf('// Register vrat dishes'));
const vratTo=html.indexOf('CATS.push(["Vrat ingredients"',vratFrom);
vm.runInContext(html.slice(vratFrom,vratTo)+'; ingredients.forEach(i=>NAME[i[0]]=i[1]);',ctx);
const from=html.indexOf('var groups={',html.indexOf('// Register recipes with measured ingredients'));
const to=html.indexOf('if(typeof RAJASTHANI_PANTRY',from);
vm.runInContext(html.slice(from,to)+'; Object.values(groups).flat().forEach(i=>NAME[i[0]]=i[1]);',ctx);
const catalogs=vm.runInContext('({all:[QUICK_NORTH_RECIPES,STREET_FOOD_RECIPES,NORTH_CHAAT_CATALOG,NO_COOK_RECIPES,INDIAN_FLATBREAD_RECIPES,CAFE_RECIPES,CAFE_SANDWICHES,RAJASTHANI_RECIPES,SEASONAL_RECIPES,WINTER_RECIPES,INTERNATIONAL_RECIPES,DESI_RECIPES,ADDITIONAL_RECIPES],pantry:[RAJASTHANI_PANTRY,SEASONAL_PANTRY,WINTER_PANTRY,INTERNATIONAL_PANTRY,NORTH_CHAAT_PANTRY,NO_COOK_PANTRY,CAFE_PANTRY]})',ctx);
for(const pantry of catalogs.pantry)for(const item of Array.isArray(pantry)?pantry:Object.values(pantry).flat()){
  vm.runInContext('NAME['+JSON.stringify(item[0])+']='+JSON.stringify(item[1]),ctx);
}
// Reproduce actual additions to CATS; unrelated [id,label] data must not
// masquerade as selectable pantry tiles during this coverage check.
for(const row of html.matchAll(/^CATS\[\d+\]\[1\]\.push\([^\n]*\);/gm)){
  vm.runInContext(row[0]+'; CATS.forEach(g=>g[1].forEach(i=>NAME[i[0]]=i[1]));',ctx);
}
vm.runInContext('NAME.vanillaextract="Vanilla extract";',ctx);
const catalogIds=new Set(vm.runInContext('Object.keys(NAME)',ctx));
const catalogEntries=vm.runInContext('Object.entries(NAME)',ctx);
const externalRecipes=catalogs.all.flat();
const missingIds=externalRecipes.flatMap(r=>(r.pantry||[]).filter(id=>!catalogIds.has(id.replace(/\?$/,''))).map(id=>[r.name,id]));
vm.runInContext(html.slice(html.indexOf('function recipeIngredientIds('),html.indexOf('function recipeSafety(')),ctx);
const details=vm.runInContext('HATRI_RECIPE_DETAILS',ctx);
vm.runInContext('Object.values(HATRI_RECIPE_DETAILS).filter(recipe=>recipe.pantry).forEach(registerCafeMeasuredIngredients);',ctx);
const amounts=Object.entries(details).concat(externalRecipes.filter(r=>r.amounts?.en).map(r=>[r.name,r]));
const failures=[];
for(const [name,recipe] of amounts){
  for(const line of recipe.amounts?.en||[]){
    const preferred=recipe.pantry||[];
    const rows=ctx.recipeIngredientRows([line],preferred);
    for(const row of rows){
      if(/^(?:for (?:serving|garnish|frying)|as needed)$/i.test(row))continue;
      if(ctx.recipeIngredientIds(row,preferred).length===0)failures.push({dish:name,line:row});
    }
  }
}
const result={catalogRecipes:externalRecipes.length,measuredRecipes:amounts.length,
  pantryItems:catalogIds.size,catalogEntries,missingPantryIds:missingIds,unmatchedMeasuredLines:failures};
if(require.main===module){
  if(process.env.HATRI_AUDIT_DEBUG)console.log('Sample labels',vm.runInContext('({greenchutney:NAME.greenchutney,ricottacheese:NAME.ricottacheese,cashews:NAME.cashews,sugar:NAME.sugar,cinnamon:NAME.cinnamon,oil:NAME.oil})',ctx));
  console.log(JSON.stringify({catalogRecipes:result.catalogRecipes,measuredRecipes:result.measuredRecipes,
    pantryItems:result.pantryItems,missingPantryIds:missingIds.slice(0,40),unmatchedCount:failures.length,
    unmatchedDistinct:[...new Set(failures.map(row=>row.line))].slice(0,220)},null,2));
}
module.exports={audit:result};
