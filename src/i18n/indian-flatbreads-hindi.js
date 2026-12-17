/* Packaged offline Hindi translations for all 50 Indian flatbread recipes. */
(function(){
 if(typeof INDIAN_FLATBREAD_ROWS==='undefined'||!globalThis.HATRI_HINDI_CATALOG)return;
 const pack=globalThis.HATRI_HINDI_CATALOG;
 INDIAN_FLATBREAD_ROWS.forEach((row,i)=>{
  pack.titles[row[0]]=row[1];
  const recipe=INDIAN_FLATBREAD_RECIPES[i];
  recipe.amounts.en.forEach((line,j)=>{pack.amounts[line]=INDIAN_FLATBREAD_MEASURES[row[4][j]][1];});
  const hindi=row[6].split('। ').map(line=>line.endsWith('।')?line:line+'।');
  recipe.steps.en.forEach((step,j)=>{pack.steps[step]=hindi[j]||row[6];});
 });
 pack.interfaceText['Telangana']='तेलंगाना';
})();
