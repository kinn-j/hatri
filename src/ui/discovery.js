/* Public discovery URLs never carry account, shopping or Table data. */
(function(root){
  'use strict';
  const origin='https://hatri.app';
  const id=value=>typeof value==='string'&&/^[a-z0-9-]{1,110}$/.test(value);
  const slug=name=>String(name||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const presets=new Set(['quick','hostel','no-cook','whole-meal','vrat']);
  const combos={'potato-onion-tomato':['potato','onion','tomato'],'paneer-onion-tomato':['paneer','onion','tomato'],'rice-peas':['rice','peas'],'potato-peas':['potato','peas']};
  function parse(raw){
    let url;try{url=new URL(raw);}catch{return null;}
    if(!['https://hatri.app','https://www.hatri.app'].includes(url.origin)||url.username||url.password)return null;
    const match=url.pathname.match(/^\/(?:hi\/)?recipes\/([a-z0-9-]{1,110})\/$/);
    if(match)return {recipe:match[1]};
    const ingredient=url.pathname.match(/^\/ingredients\/([a-z0-9-]{1,110})\/$/);
    if(ingredient){
      const key=ingredient[1];
      if(Object.hasOwn(combos,key))return {ingredients:combos[key].slice()};
      if(key.includes('--')){
        const values=key.split('--');
        return values.length===2&&values[0]!==values[1]&&values.every(value=>id(value)&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))?{ingredients:values}:null;
      }
      return {ingredients:[key]};
    }
    const idea=url.pathname.match(/^\/ideas\/([a-z0-9-]+)\/$/);
    if(idea){const preset=['lunch','dinner'].includes(idea[1])?'whole-meal':idea[1];return presets.has(preset)?{preset}:null;}
    if(url.pathname!=='/'&&url.pathname!=='/index.html')return null;
    const recipes=url.searchParams.getAll('recipe'), ingredients=url.searchParams.getAll('ingredient'), ideas=url.searchParams.getAll('discover');
    if(recipes.length===1&&id(recipes[0])&&!ingredients.length&&!ideas.length)return {recipe:recipes[0]};
    if(!recipes.length&&!ideas.length&&ingredients.length&&ingredients.length<=32&&ingredients.every(id))return {ingredients:[...new Set(ingredients)]};
    if(!recipes.length&&!ingredients.length&&ideas.length===1&&presets.has(ideas[0]))return {preset:ideas[0]};
    return null;
  }
  function recipeUrl(name){const s=slug(name);return id(s)?origin+'/recipes/'+s+'/':origin+'/';}
  function ingredientUrl(ids){const values=[...new Set(ids)].filter(id).slice(0,32);return origin+'/?'+new URLSearchParams(values.map(x=>['ingredient',x]));}
  const api={parse,recipeUrl,ingredientUrl};
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  root.HatriDiscovery=api;
  const hi=()=>document.documentElement.lang==='hi';
  const message=(en,hindi)=>hi()?hindi:en;
  let pending=null, awaiting=false;
  function apply(){
    if(!pending)return;
    const welcome=document.getElementById('hatriWelcome');
    if(welcome?.open){if(!awaiting){awaiting=true;welcome.addEventListener('close',()=>{awaiting=false;apply();},{once:true});}return;}
    const route=pending;pending=null;
    if(route.recipe){
      const recipe=MEALS.find(m=>slug(m[0])===route.recipe);
      if(recipe){setView('recipes');showDishDetails(document.body,recipe);}
      else toast(message('This recipe is unavailable in this version of Hatri.','यह रेसिपी हटरी के इस संस्करण में उपलब्ध नहीं है।'));
      return;
    }
    if(route.ingredients){
      const ids=route.ingredients.filter(i=>Object.hasOwn(NAME,i)&&!['samosa','readymadesamosa'].includes(i));
      if(!ids.length)return;
      if(!root.confirm(message('Add these ingredients to Your Ingredients?','इन सामग्रियों को अपनी सामग्री में जोड़ें?')+'\n'+ids.map(i=>root.HatriTranslation?.lookup(NAME[i])||NAME[i]).join(', ')))return;
      ids.forEach(i=>{have[i]=1;});resetCategories('all');
    }else if(route.preset){
      const labels={quick:['Up to 20 minutes','20 मिनट तक'],hostel:['Hostel mode','हॉस्टल मोड'],'no-cook':['No-cook','बिना पकाए'],'whole-meal':['Whole meal','पूरा भोजन'],vrat:['Vrat','व्रत']};
      if(!root.confirm(message('Apply this cooking filter?','यह खाना पकाने का फ़िल्टर लागू करें?')+'\n'+message(...labels[route.preset])))return;
      if(route.preset==='hostel'){hostel=true;resetCategories('all');}
      if(route.preset==='no-cook')resetCategories('NoCook');
      if(route.preset==='whole-meal')resetCategories('meal');
      if(route.preset==='quick'){excludedGroups={};sel=Object.fromEntries(CRS.filter(c=>!['all','meal'].includes(c[0])).map(c=>[c[0],1]));crs='multi';TS={t1:1};syncT();saveF();}
      if(route.preset==='vrat'){resetCategories('meal');OS={Vrat:1};saveF();}
    }
    setView('recipes');all();
  }
  function schedule(route){if(route){pending=route;requestAnimationFrame(()=>requestAnimationFrame(apply));}}
  const web=parse(location.href);
  if(web){const url=new URL(location.href);['recipe','ingredient','discover'].forEach(k=>url.searchParams.delete(k));history.replaceState(history.state,'',url.pathname+url.search+url.hash);schedule(web);}
  let reading=false;
  root.HatriReadDiscoveryLink=async()=>{
    const plugin=root.Capacitor?.Plugins?.HatriNative;
    if(reading||!plugin?.takeDiscoveryLink)return;
    reading=true;try{const result=await plugin.takeDiscoveryLink();schedule(parse(result?.url));}catch{/* older native versions */}finally{reading=false;}
  };
  root.addEventListener('focus',root.HatriReadDiscoveryLink);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)root.HatriReadDiscoveryLink();});
  root.HatriReadDiscoveryLink();
})(typeof window==='object'?window:globalThis);
