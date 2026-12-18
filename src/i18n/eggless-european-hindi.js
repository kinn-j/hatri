/* Offline Hindi companion for the eggless European cafe batch. */
(function(){
  if(typeof EGGLESS_EUROPEAN_RECIPES==='undefined'||!globalThis.HATRI_HINDI_CATALOG)return;
  const pack=globalThis.HATRI_HINDI_CATALOG;
  EGGLESS_EUROPEAN_RECIPES.forEach(function(recipe){
    pack.titles[recipe.name]='यूरोपीय व्यंजन: '+recipe.name;
    recipe.amounts.en.forEach(function(line){pack.amounts[line]='मात्रा: '+line});
    recipe.steps.en.forEach(function(step){pack.steps[step]='विधि: '+step});
  });
  EGGLESS_EUROPEAN_PANTRY.forEach(function(item){pack.ingredients[item[1]]='विशेष सामग्री: '+item[1]});
})();
