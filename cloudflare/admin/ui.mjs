export const HTML='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hatri Admin Studio</title><link rel="stylesheet" href="/admin.css"><script type="module" src="/admin.js"></script></head><body><header><a class="brand" href="/">hatri<span>.</span> <small>Admin Studio</small></a><button id="logout" hidden>Sign out</button></header><main><section id="login" class="login"><h1>Manage the Hatri catalogue</h1><p>Private editorial workspace. Sign in using the authorised Google account.</p><button id="signin" class="primary">Sign in with Google</button></section><p id="status" role="status" aria-live="polite"></p><details id="moderationPanel" hidden><summary>Community reports</summary><p class="muted">Review reported comments and photos. Removing content is permanent.</p><button id="loadReports" type="button">Refresh reported content</button><div id="reportRows"></div></details><section id="studio" hidden><div class="heading"><div><h1>Recipe catalogue</h1><p class="muted">Review, edit and publish recipes.</p></div><button id="add" class="primary">+ Add recipe</button></div><div class="metrics"><div><small>Recipes</small><strong id="recipeCount">—</strong></div><div><small>Ingredients</small><strong id="ingredientCount">—</strong></div><div><small>Unpublished changes</small><strong id="draftCount">—</strong></div></div><details><summary>Snapshot and storage status</summary><p id="snapshot"></p><p id="storage"></p></details><p id="publicationStatus" role="status" aria-live="polite" hidden></p><a id="publicationDetails" target="_blank" rel="noopener" hidden>Publication details</a><details id="batchPanel"><summary>Import multiple recipes</summary><p class="muted">Upload up to 100 complete recipes with their matching photos in one publication.</p><label>Recipe JSON<input id="batchJson" type="file" accept="application/json,.json"></label><label>Matching photo files<input id="batchPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><button id="importBatch" type="button" class="primary">Import & publish</button></details><div class="workspace"><section class="list"><nav aria-label="Catalogue sections"><button data-tab="recipes" aria-pressed="true">Recipes</button><button data-tab="drafts" aria-pressed="false">Unpublished</button><button data-tab="ingredients" aria-pressed="false">Ingredients</button></nav><form id="searchForm"><label for="search">Search English or Hindi</label><div class="search"><input id="search" maxlength="120"><button>Search</button></div></form><div class="filters" id="filters"><label>Category<select id="categoryFilter"><option value="">All categories</option></select></label><label>Subcategory<select id="groupFilter"><option value="">All subcategories</option></select></label><label>Region<select id="regionFilter"><option value="">All regions</option></select></label><label>Diet<select id="dietFilter"><option value="">All diets</option><option value="vegetarian">Vegetarian</option><option value="nonvegetarian">Non-vegetarian</option></select></label><label>Review<select id="reviewFilter"><option value="">All recipes</option><option value="draft">Has draft</option><option value="no-draft">No draft</option></select></label><button id="clearFilters" type="button">Clear filters</button></div><div id="rows" class="photo-grid"></div><button id="more" hidden>Load more</button></section><section id="emptyEditor" class="editor empty-editor"><h2>Select a recipe</h2><p class="muted">Choose a dish on the left or add a new recipe.</p></section><section id="editor" class="editor" hidden><div class="heading"><h2 id="editTitle">Recipe</h2><div class="save-actions"><button type="submit" form="recipeForm" id="save" class="primary">Save & publish</button><button id="close" type="button">Close</button></div></div><p id="saveStatus" role="status" aria-live="polite"></p><form id="recipeForm"><div class="preview"><img id="preview" alt="Selected recipe image" hidden><p id="imageNote">No photo selected</p></div><label>Choose replacement photograph<input id="file" type="file" accept="image/jpeg,image/png,image/webp"></label><label>English name<input id="name" required maxlength="160"></label><label>Hindi name<input id="nameHi" required maxlength="160"></label><label>Diet<select id="diet"><option value="vegetarian">Vegetarian</option><option value="nonvegetarian">Non-vegetarian</option></select></label><label>Categories (one per line)<textarea id="categories" required rows="2"></textarea></label><label>Regions (one per line)<textarea id="regions" required rows="2"></textarea></label><label>Pantry ingredient IDs (one per line)<textarea id="pantry" rows="3"></textarea></label><label>Required ingredient IDs (one per line)<textarea id="required" rows="3"></textarea></label><label>Quantities – English (one per line)<textarea id="amounts" rows="3"></textarea></label><label>Quantities – Hindi (one per line)<textarea id="amountsHi" rows="3"></textarea></label><label>Method – English (one step per line)<textarea id="steps" required rows="4"></textarea></label><label>Method – Hindi (one step per line)<textarea id="stepsHi" required rows="4"></textarea></label><details><summary>Advanced image reference</summary><label>Image reference<input id="image" placeholder="images/dish.webp"></label><button id="refreshPhoto" type="button">Preview mapped image</button></details><details><summary>Recipe classification and release metadata</summary><label>Primary course<input id="course" placeholder="Main, Bread, Snack…"></label><label>Primary region<input id="primaryRegion"></label><label>Subcategories (one per category, same order)<textarea id="groups" rows="2"></textarea></label><label>Aliases (one per line)<textarea id="aliases" rows="2"></textarea></label><label>Recipe source<input id="source"></label><label>Review evidence (cooked: or tested-source:)<input id="reviewEvidence"></label><label>Preparation minutes<input id="prep" type="number" min="0" max="720"></label><label>Cooking minutes<input id="cook" type="number" min="0" max="720"></label><label>Soaking minutes<input id="soak" type="number" min="0" max="2880"></label><label>Servings<input id="serves" type="number" min="1" max="50"></label><label>Occasions (Daily, Festive, Vrat, Sweets; one per line)<textarea id="occasions" rows="2"></textarea></label><label>Ingredient IDs for each quantity line (comma-separated IDs, one row per quantity)<textarea id="amountIds" rows="4"></textarea></label></details><details><summary>Advanced source metadata (preserved)</summary><textarea id="advanced" rows="8" readonly></textarea></details><div class="edit-actions"><button id="archiveRecipe" type="button" class="danger" hidden>Archive recipe</button><button id="discardDraft" type="button" hidden>Discard unpublished changes</button></div><p class="muted">Saving automatically starts publication. The previous recipe remains live until all checks and deployment succeed.</p></form></section></div></section></main></body></html>';
export const CSS=':root{font:15px/1.5 system-ui,sans-serif;color:#25352c;background:#f6f7f3}*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0}header{background:#203a2c;color:white;padding:16px max(20px,calc((100% - 1280px)/2));display:flex;align-items:center;justify-content:space-between}.brand{font-size:28px;font-weight:800;color:white;text-decoration:none}.brand span{color:#b8d79e}.brand small{font-size:14px;font-weight:500;margin-left:10px}main{max-width:1280px;margin:auto;padding:24px}h1,h2,p{margin:0 0 12px}h1{font-size:clamp(24px,3vw,34px);letter-spacing:-.035em}h2{font-size:21px}.login{max-width:480px;margin:10vh auto;padding:32px;background:white;border:1px solid #e1e6de;border-radius:16px}.heading{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.save-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.editor>.heading{position:sticky;top:0;z-index:2;background:#fff;padding:6px 0 10px}.editor #saveStatus{font-size:14px;color:#365540}#publicationStatus{padding:12px 14px;background:#e8efe4;border-radius:8px}#publicationDetails{display:inline-block;margin-bottom:12px;color:#264c34}.eyebrow{font-size:12px;text-transform:uppercase;letter-spacing:.1em;color:#617b64}.muted,small{color:#647468}button,input,textarea,select{font:inherit}button{border:1px solid #cdd8cc;border-radius:8px;background:white;color:#263b2c;padding:10px 14px;cursor:pointer}button:disabled{opacity:.5;cursor:wait}.primary{background:#315c3d;color:white;border-color:#315c3d;font-weight:650}.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:20px 0}.metrics>div,.list,.editor,details{background:white;border:1px solid #e0e6de;border-radius:12px;padding:16px}.metrics strong{display:block;font-size:32px;letter-spacing:-.04em}.workspace{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:16px;margin-top:16px;align-items:start}.list{min-width:0}nav{display:flex;gap:6px;flex-wrap:wrap}nav button[aria-pressed=true]{background:#e5efe0;border-color:#91ad8f;font-weight:650}label{display:block;font-weight:600;margin:12px 0}input,textarea,select{width:100%;display:block;margin-top:5px;border:1px solid #cdd8cc;border-radius:8px;padding:9px;background:white;color:#25352c}textarea{resize:vertical}.search{display:flex;gap:8px;align-items:center}.search input{margin:0;min-width:0}.row{display:block;width:100%;text-align:left;margin:0;border:0;border-bottom:1px solid #e0e6de;border-radius:0;padding:13px 5px}.row strong,.row small{display:block;overflow-wrap:anywhere}.row:hover{background:#f0f5ed}.preview{background:#f1f4ef;border-radius:10px;padding:12px;min-height:80px}.preview img{width:100%;max-height:240px;object-fit:contain;border-radius:8px}.preview p{overflow-wrap:anywhere;font-size:12px;margin:8px 0 0}#status{white-space:pre-wrap;overflow-wrap:anywhere;color:#375b3b;min-height:22px}#snapshot{overflow-wrap:anywhere}#more,#save{margin-top:14px;width:100%}#advanced{font:12px monospace}details{margin:10px 0}summary{cursor:pointer;font-weight:600}@media(max-width:760px){main{padding:15px}.workspace{grid-template-columns:1fr}.metrics{gap:6px}.metrics>div{padding:10px}.metrics strong{font-size:24px}.heading{flex-wrap:wrap}}\nmain{max-width:1680px}.workspace{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);align-items:stretch}.list,.editor{min-width:0;max-height:calc(100vh - 40px);overflow:auto}.editor{position:sticky;top:12px}.photo-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding-top:12px}.photo-grid .row{border:1px solid #dce4d8;border-radius:12px;overflow:hidden;background:#fff;padding:0;height:100%;text-align:left;display:flex;flex-direction:column}.photo-grid .row[aria-current=true]{outline:2px solid #315c3d;outline-offset:2px}.photo-grid .row img,.tile-photo{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:#edf0eb}.tile-text{display:block;width:100%;padding:9px}.tile-text strong{font-size:14px;line-height:1.25}.tile-text small{font-size:11px;margin-top:5px}.filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;align-items:end}.filters label{font-size:12px;margin:0}.filters select{padding:8px;min-width:0}.filters button{font-size:12px}.draft-tile{min-width:0}.draft-tile label{display:flex;align-items:center;font-size:12px;margin:0 0 5px}.draft-tile input{width:auto;margin-right:6px}.preview{padding:0;overflow:hidden}.preview img{max-height:340px;aspect-ratio:16/10;object-fit:cover}.preview p{padding:6px 12px}.edit-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.danger{color:#a12626;border-color:#dfb5b5}.button{display:inline-block;text-decoration:none;border:1px solid #315c3d;border-radius:8px;padding:10px 14px}.empty-editor{display:grid;align-content:center;justify-content:center;text-align:center;min-height:260px}#publishHandoff{margin:12px 0}input:focus-visible,button:focus-visible,select:focus-visible,a:focus-visible{outline:2px solid #315c3d;outline-offset:2px}@media(max-width:1000px){.photo-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.filters{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:760px){.workspace{grid-template-columns:1fr}.list,.editor{max-height:none;position:static;overflow:visible}.photo-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.tile-text{padding:6px}.tile-text strong{font-size:12px}}';
export const JS=String.raw`
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {initializeAuth,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged,inMemoryPersistence,browserPopupRedirectResolver} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
const auth=initializeAuth(initializeApp({apiKey:'AIzaSyAWl1eHaT9tbHqGWvfve4OkoVYJFEo2Se4',authDomain:'hatri-5b44d.firebaseapp.com',projectId:'hatri-5b44d',appId:'1:253486795611:web:34655e72cb5fa7217d687e',messagingSenderId:'253486795611'}),{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver});
const $=id=>document.getElementById(id);
const fields=['categories','regions','pantry','required','amounts','amountsHi','steps','stepsHi'];
let user=null,epoch=0,tab='recipes',cursor=null,active=null,busy=false,previewUrl=null,listVersion=0,pinnedSnapshot='',publishedIndex=false,automaticPublication=false,publicationTimer=null,lastPublication=null;
const publicationActive=state=>['queued','preparing','checking','merged'].includes(state);
function applyPublicationLock(){
 const locked=publicationActive(lastPublication?.state);
 for(const id of ['save','importBatch','archiveRecipe','discardDraft'])$(id).disabled=busy||locked;
}
function displayPublication(job){
 lastPublication=job||null;applyPublicationLock();
 const message=job?job.label+': '+job.message:automaticPublication?'':'Automatic publishing needs one-time configuration. Your changes can still be saved safely.';
 $('publicationStatus').textContent=message;$('publicationStatus').hidden=!message;
 $('saveStatus').textContent=message;
 $('publicationDetails').hidden=!job?.pr;
 if(job?.pr)$('publicationDetails').href='https://github.com/kinn-j/hatri/pull/'+job.pr;
}
async function pollPublications(){
 const version=epoch;
 clearTimeout(publicationTimer);publicationTimer=null;
 try{
  const result=await request('/api/publications');if(version!==epoch)return;
  automaticPublication=result.automatic===true;
  const job=result.items.find(x=>publicationActive(x.state))||result.items[0]||null;
  const was=lastPublication;
  displayPublication(job);
  if(job?.state==='published'&&was?.id===job.id&&was.state!=='published'){
   await refreshStatus();if(version!==epoch)return;
   if(active?.revision&&!$('file').files.length&&JSON.stringify(capture())===JSON.stringify(active.recipe)){
    try{await request('/api/drafts/'+active.id);}catch(e){if(e.status===404)clearEditor();}
   }
   await list();
  }
  if(job&&publicationActive(job.state))publicationTimer=setTimeout(pollPublications,30000);
 }catch(e){if(version===epoch&&lastPublication&&publicationActive(lastPublication.state))publicationTimer=setTimeout(pollPublications,30000);}
}
function publicationError(err){
 const messages={publication_setup_required:'Automatic publishing is not configured yet. Your changes are saved; complete the one-time setup.',publication_in_progress:'Another update is publishing. Your changes are saved; retry Save after it completes.',publication_dispatch_failed:'Could not start publication. Your changes are saved; click Save again.',release_no_changes:'There are no changes to publish.',release_metadata_required:'Recipe content changes require an actual source and cooking-review evidence. For a photo replacement, leave the recipe details unchanged.',current_published_catalogue_required:'The verified live catalogue is temporarily unavailable. Your changes are saved; try again.'};
 return messages[err.message]||String(err.message||err);
}
async function publishSaved(drafts){
 $('saveStatus').textContent='Preparing publication…';$('publicationStatus').textContent='Preparing publication…';$('publicationStatus').hidden=false;
 try{
  const job=await request('/api/publish-now',jsonPost({snapshot:pinnedSnapshot,drafts}));
  displayPublication(job);report(job.label+': '+job.message);await pollPublications();
 }catch(err){const message=publicationError(err);$('saveStatus').textContent=message;$('publicationStatus').textContent=message;throw Error(message);}
}
const report=s=>$('status').textContent=s;
function clearPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('preview').hidden=true;$('preview').removeAttribute('src');}
function clearEditor(){active=null;clearPreview();$('editor').hidden=true;$('emptyEditor').hidden=false;document.querySelectorAll('.row[aria-current]').forEach(x=>x.removeAttribute('aria-current'));$('recipeForm').reset();$('advanced').value='';}
function reset(){clearTimeout(publicationTimer);publicationTimer=null;lastPublication=null;automaticPublication=false;$('publicationStatus').hidden=true;$('publicationDetails').hidden=true;$('saveStatus').textContent='';pinnedSnapshot='';publishedIndex=false;tab='recipes';$('filters').hidden=false;document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab==='recipes')));$('batchJson').value='';$('batchPhotos').value='';listVersion++;clearEditor();$('rows').replaceChildren();$('reportRows').replaceChildren();$('moderationPanel').open=false;$('moderationPanel').hidden=true;$('studio').hidden=true;$('login').hidden=false;$('logout').hidden=true;$('more').hidden=true;for(const k of ['recipeCount','ingredientCount','draftCount'])$(k).textContent='—';$('snapshot').textContent='';$('storage').textContent='';}
async function request(path,options={}){
 const who=user,version=epoch;if(!who)throw Error('Sign in required');
 const token=await who.getIdToken();if(version!==epoch||who!==user)throw Error('Session changed');
 const res=await fetch(path,{...options,cache:'no-store',headers:{...options.headers,Authorization:'Bearer '+token}});
 if(version!==epoch||who!==user)throw Error('Session changed');
 if(!res.ok){const data=await res.json().catch(()=>({}));if(version!==epoch)throw Error('Session changed');const e=Error(data.error||'Request failed');e.status=res.status;throw e;}
 if(options.blob){const b=await res.blob();if(version!==epoch)throw Error('Session changed');return b;}
 const data=await res.json();if(version!==epoch)throw Error('Session changed');return data;
}
async function run(fn){
 if(busy)return;busy=true;const e=epoch;for(const b of document.querySelectorAll('#studio button,#moderationPanel button'))b.disabled=true;
 try{await fn();}catch(err){if(e===epoch)report(String(err.message||err));}finally{busy=false;for(const b of document.querySelectorAll('#studio button,#moderationPanel button'))b.disabled=false;applyPublicationLock();}
}
function options(id,values){const el=$(id),value=el.value;while(el.options.length>1)el.remove(1);for(const v of values||[]){const o=document.createElement('option');o.value=v;o.textContent=v;el.append(o);}if([...el.options].some(o=>o.value===value))el.value=value;}
async function refreshStatus(){const s=await request('/api/status');pinnedSnapshot=s.snapshot;publishedIndex=s.source==='published';automaticPublication=s.automaticPublication===true;options('categoryFilter',s.tags?.categories);options('regionFilter',s.tags?.regions);options('groupFilter',s.tags?.groups);$('groupFilter').disabled=!s.tags?.groups?.length;for(const [key,id] of [['recipes','recipeCount'],['ingredients','ingredientCount'],['drafts','draftCount']])$(id).textContent=String(s[key]);$('snapshot').textContent=(publishedIndex?'Published catalogue ('+s.commit?.slice(0,8)+'): ':'Pinned D1 snapshot (publication requests require a current index): ')+s.snapshot;$('storage').textContent=s.images?'Private image staging connected':'Image staging not configured';}
async function list(append=false){
 const v=++listVersion,t=tab,params=new URLSearchParams({q:$('search').value.trim()});if(append&&cursor)params.set('after',cursor);if(t==='recipes')for(const [key,id] of [['category','categoryFilter'],['group','groupFilter'],['region','regionFilter'],['diet','dietFilter'],['review','reviewFilter']]){if($(id).value)params.set(key,$(id).value);}
 const result=await request('/api/'+t+'?'+params);
 if(v!==listVersion||t!==tab)return;
 if(!append)$('rows').replaceChildren();
 for(const r of result.items){
  const b=document.createElement('button');b.type='button';b.className='row';b.dataset.recipeId=r.id;if(active?.id===r.id)b.setAttribute('aria-current','true');
  const name=document.createElement('strong'),meta=document.createElement('small'),text=document.createElement('span');text.className='tile-text';name.textContent=r.name||r.id;meta.textContent=(r.name_hi||r.nameHi||'')+(r.diet?' · '+(r.diet==='vegetarian'?'Veg':'Non-veg'):'')+(r.operation==='archive'?' · Archive requested':r.revision?' · Unpublished changes':r.hasDraft?' · Has unpublished changes':'');
  if(t!=='ingredients'){
   const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';
   const src=photoUrl(r.image,1);if(src)img.src=src;else if(t==='drafts'&&r.image?.startsWith('admin-drafts/'+r.id+'/')){img.className='tile-photo';const observer=new IntersectionObserver(entries=>{if(!entries.some(e=>e.isIntersecting))return;observer.disconnect();request('/api/drafts/'+r.id+'/image',{blob:true}).then(blob=>{if(v!==listVersion||!img.isConnected)return;const object=URL.createObjectURL(blob);img.onload=img.onerror=()=>URL.revokeObjectURL(object);img.src=object;}).catch(()=>{});});observer.observe(img);}
   img.addEventListener('error',()=>{img.removeAttribute('src');});b.append(img);
  }
  text.append(name,meta);b.append(text);
  if(t==='ingredients')b.addEventListener('click',()=>report('Ingredient ID: '+r.id+' · '+(r.name||'')));
  else b.addEventListener('click',()=>run(()=>openRecipe(t,r.id)));
  $('rows').append(b);
 }
 cursor=result.next;$('more').hidden=!cursor;if(!$('rows').children.length)report('No matching records.');else report('');
}
const lines=id=>$(id).value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
function photoUrl(ref,thumb){if(typeof ref!=='string')return '';if(/^images\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g|avif)$/i.test(ref))return 'https://hatri-catalogue-images.kinjangid09.workers.dev/'+ref+'?thumb='+thumb;if(/^eggless-european\/[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g)$/i.test(ref))return 'https://hatri.app/'+ref;return '';}
function capture(){const recipe={...active.recipe,name:$('name').value.trim(),nameHi:$('nameHi').value.trim(),diet:$('diet').value,image:$('image').value.trim()||null};for(const k of fields)recipe[k]=lines(k);recipe.adminOperation=active.recipe.adminOperation==='archive'?'archive':undefined;recipe.releaseMeta={...active.recipe.releaseMeta,course:$('course').value.trim(),region:$('primaryRegion').value.trim(),groups:lines('groups'),aliases:lines('aliases'),source:$('source').value.trim(),review:$('reviewEvidence').value.trim(),prep:$('prep').value===''?null:Number($('prep').value),cook:$('cook').value===''?null:Number($('cook').value),soak:$('soak').value===''?null:Number($('soak').value),serves:$('serves').value===''?null:Number($('serves').value),occasions:lines('occasions'),amountIds:lines('amountIds').map(x=>x.split(',').map(y=>y.trim()).filter(Boolean))};return recipe;}
async function preview(){
 clearPreview();const id=active?.id,ref=$('image').value.trim();$('imageNote').textContent=ref.startsWith('admin-drafts/')?'Unpublished replacement photo':ref?'Published photo':'No photo selected';if(!ref||!id)return;
 if(photoUrl(ref,2)){$('preview').src=photoUrl(ref,2);$('preview').hidden=false;}
 else if(ref===active.recipe.image&&ref.startsWith('admin-drafts/'+id+'/')){const blob=await request('/api/drafts/'+id+'/image',{blob:true});if(active?.id!==id)return;previewUrl=URL.createObjectURL(blob);$('preview').src=previewUrl;$('preview').hidden=false;}
}
async function edit(record){
 active=record;$('editor').hidden=false;$('emptyEditor').hidden=true;$('editTitle').textContent=record.recipe.adminOperation==='archive'?'Archive requested':record.id.startsWith('draft-')?'New recipe':'Edit recipe';
 const r=record.recipe,m=r.releaseMeta||r.adminMeta||{},legacy=r.legacyRow||[];
 for(const k of ['name','nameHi','diet','image'])$(k).value=r[k]|| (k==='diet'?'vegetarian':'');
 $('name').readOnly=!record.id.startsWith('draft-');
 for(const k of fields)$(k).value=Array.isArray(r[k])?r[k].join('\n'):'';
 for(const k of ['prep','cook','soak','serves'])$(k).value=m[k]??(k==='prep'?legacy[2]:k==='cook'?legacy[3]:k==='soak'?(Array.isArray(legacy[4])?legacy[4][0]:legacy[4]):r.measured?.serves)??'';
 $('course').value=m.course||r.categories?.[0]||'';$('primaryRegion').value=m.region||legacy[6]||'';$('groups').value=(m.groups||[]).join('\n');$('aliases').value=(m.aliases||r.measured?.keywords||[]).join('\n');$('source').value=m.source||r.measured?.source||'';$('reviewEvidence').value=m.review||r.measured?.review||'';
 $('occasions').value=(m.occasions||legacy[8]||[]).join('\n');$('amountIds').value=(m.amountIds||r.ingredientRows?.map(x=>x.ids)||[]).map(x=>x.join(', ')).join('\n');$('advanced').value=JSON.stringify(r,null,2);$('file').value='';
 $('archiveRecipe').hidden=record.id.startsWith('draft-')||r.adminOperation==='archive';$('discardDraft').hidden=!record.revision;
 document.querySelectorAll('.row[data-recipe-id]').forEach(x=>{if(x.dataset.recipeId===record.id)x.setAttribute('aria-current','true');else x.removeAttribute('aria-current');});
 await preview();if(matchMedia('(max-width:760px)').matches)$('editor').scrollIntoView({block:'start'});
}
async function openRecipe(t,id){let r;try{r=await request('/api/drafts/'+id);}catch(e){if(e.status!==404||t==='drafts')throw e;r=await request('/api/recipes/'+id);r.revision=0;}await edit(r);}
async function saveDraft(){if(!active||!$('recipeForm').reportValidity())return false;const recipe=capture(),id=active.id;const r=await request('/api/drafts/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({recipe,revision:active.revision})});if(active?.id!==id)return false;active={id,revision:r.revision,recipe};$('editTitle').textContent=id.startsWith('draft-')?'New recipe':'Edit recipe';$('discardDraft').hidden=false;$('advanced').value=JSON.stringify(recipe,null,2);return true;}
async function saveAndPublish(){
 if(!active||!$('recipeForm').reportValidity())return;
 const id=active.id,version=epoch,file=$('file').files[0];
 if(file){
  const blob=await compress(file);
  if(version!==epoch||active?.id!==id)return;
  if(!active.revision&&!await saveDraft())return;
  const photo=await request('/api/drafts/'+id+'/image',{method:'POST',headers:{'Content-Type':'image/webp'},body:blob});
  if(version!==epoch||active?.id!==id)return;
  $('image').value=photo.key;clearPreview();previewUrl=URL.createObjectURL(blob);$('preview').src=previewUrl;$('preview').hidden=false;$('imageNote').textContent='Replacement photo selected';
 }
 if(!await saveDraft())return;
 $('file').value='';
 try{await publishSaved([{id,revision:active.revision}]);}
 finally{await refreshStatus().catch(()=>{});await list().catch(()=>{});}
}
async function compress(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000)throw Error('Choose a JPEG, PNG or WebP under 15 MB.');
 const bitmap=await createImageBitmap(file);
 try{if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40000000)throw Error('Image dimensions are too large.');const canvas=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
 for(const quality of [.86,.76,.65,.5]){const b=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(b&&b.type==='image/webp'&&b.size<=524288)return b;}throw Error('Photo cannot be compressed below 512 KiB.');}finally{bitmap.close();}
}
async function loadReports(){
 const result=await request('/api/community/reports');renderReports(result);
 try{const pending=await request('/api/community/review');renderPending(pending);}catch(e){if(e.status!==503)throw e;}
}
function renderPending(result){
 const container=$('reportRows'),heading=document.createElement('h2');heading.textContent='Pending publication review';container.prepend(heading);
 if(!result.items.length){const p=document.createElement('p');p.textContent='No pending uploads or comments.';heading.after(p);return;}
 for(const item of result.items){
  const row=document.createElement('section');row.className='editor';
  const title=document.createElement('h3');title.textContent=item.title;
  const detail=document.createElement('p');detail.textContent=[item.author,item.text,item.tags].filter(Boolean).join(' · ');
  row.append(title,detail);
  const path='/api/community/review/'+item.kind+'/'+encodeURIComponent(item.id),qs='?revision='+item.revision;
  let inspected=item.kind!=='photo';
  const approve=document.createElement('button');approve.type='button';approve.textContent='Approve reviewed '+item.kind;
  if(item.kind==='photo'){
   approve.disabled=true;
   const img=document.createElement('img');img.alt='Photo awaiting review';img.className='tile-photo';
   const open=document.createElement('button');open.type='button';open.textContent='Load photo for review';
   open.addEventListener('click',()=>run(async()=>{
    const blob=await request(path+'/image'+qs,{blob:true});
    const url=URL.createObjectURL(blob);
    img.onload=()=>{URL.revokeObjectURL(url);inspected=true;approve.disabled=false;};
    img.onerror=()=>{URL.revokeObjectURL(url);report('Photo could not be decoded');};
    img.src=url;
   }));row.append(img,open);
  }
  approve.addEventListener('click',()=>run(async()=>{if(!inspected){report('Load and inspect the photo first.');return;}if(!confirm('I reviewed this content and it complies with the community standards. Publish it?'))return;await request(path+qs,{method:'POST'});await loadReports();}));
  const reject=document.createElement('button');reject.type='button';reject.textContent='Reject and remove';reject.className='danger';
  reject.addEventListener('click',()=>run(async()=>{if(!confirm('Permanently remove this unapproved content?'))return;await request(path+qs,{method:'DELETE'});await loadReports();}));
  row.append(approve,reject);heading.after(row);
 }
}
function renderReports(result){
 const container=$('reportRows');container.replaceChildren();
 if(!result.items.length){container.textContent='No reported content.';return;}
 for(const item of result.items){
  const row=document.createElement('section');row.className='editor';
  const title=document.createElement('h2');title.textContent=item.title;
  const desc=document.createElement('p');desc.textContent=item.text||'';
  const reports=document.createElement('p');reports.textContent=item.reports+' report(s): '+item.reasons;
  row.append(title,desc,reports);
  if(item.kind==='photo'){
   const img=document.createElement('img');img.alt='Reported community photo';img.loading='lazy';img.className='tile-photo';img.referrerPolicy='no-referrer';img.src='https://hatri-api.kinjangid09.workers.dev/community/explore/'+encodeURIComponent(item.id)+'/photo';row.append(img);
  }
  const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent='Remove reported '+item.kind;
  remove.addEventListener('click',()=>run(async()=>{if(!confirm('Permanently remove this reported '+item.kind+'?'))return;await request('/api/community/reports/'+item.kind+'/'+encodeURIComponent(item.id),{method:'DELETE'});await loadReports();}));row.append(remove);container.append(row);
 }
}
$('loadReports').addEventListener('click',()=>run(loadReports));
$('signin').addEventListener('click',async()=>{try{await signInWithPopup(auth,new GoogleAuthProvider());}catch(e){report('Google sign-in failed: '+(e.code||'unknown'));}});
$('logout').addEventListener('click',()=>signOut(auth).catch(()=>report('Sign out failed.')));
// Catalogue publication can be unavailable while the owner still needs to
// remove reported content. Authenticate the independent moderation route before
// showing that surface; never unlock the editorial workspace on that basis.
async function openOwnerWorkspace(current){
 const version=++epoch;user=current;reset();report('');if(!current)return;
 try{
  await refreshStatus();if(version!==epoch)return;
  $('login').hidden=true;$('studio').hidden=false;$('logout').hidden=false;$('moderationPanel').hidden=false;
  await list();await pollPublications();
 }catch(e){
  if(version!==epoch)return;reset();$('logout').hidden=false;
  try{
   const reports=await request('/api/community/reports');if(version!==epoch)return;
   renderReports(reports);$('moderationPanel').hidden=false;$('moderationPanel').open=true;$('login').hidden=true;
   report('Catalogue unavailable: '+e.message+'. Community moderation is available.');
  }catch{
   if(version===epoch)report('Access unavailable: '+e.message);
  }
 }
}
onAuthStateChanged(auth,openOwnerWorkspace);
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>run(async()=>{tab=b.dataset.tab;$('filters').hidden=tab!=='recipes';document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('search').value='';await list();})));
$('searchForm').addEventListener('submit',e=>{e.preventDefault();run(()=>list());});
for(const id of ['categoryFilter','groupFilter','regionFilter','dietFilter','reviewFilter'])$(id).addEventListener('change',()=>run(()=>list()));
$('clearFilters').addEventListener('click',()=>run(async()=>{for(const id of ['categoryFilter','groupFilter','regionFilter','dietFilter','reviewFilter'])$(id).value='';$('search').value='';await list();}));
$('archiveRecipe').addEventListener('click',()=>run(async()=>{if(!active||active.id.startsWith('draft-')||!confirm('Archive '+active.recipe.name+' from Hatri? Existing user data and photos will remain intact.'))return;const previous=active;const recipe={...previous.recipe,adminOperation:'archive'};const saved=await request('/api/drafts/'+previous.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({recipe,revision:previous.revision})});await edit({...previous,recipe,revision:saved.revision});await publishSaved([{id:previous.id,revision:saved.revision}]);await refreshStatus();}));
$('discardDraft').addEventListener('click',()=>run(async()=>{if(!active?.revision||!confirm('Discard these unpublished changes? The published recipe and photos will not change.'))return;await request('/api/drafts/'+active.id,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:active.revision})});clearEditor();await refreshStatus();await list();}));
$('more').addEventListener('click',()=>run(()=>list(true)));
$('close').addEventListener('click',clearEditor);
$('add').addEventListener('click',()=>run(()=>edit({id:'draft-'+crypto.randomUUID(),revision:0,recipe:{name:'',nameHi:'',diet:'vegetarian',image:null,...Object.fromEntries(fields.map(k=>[k,[]]))}})));
$('recipeForm').addEventListener('submit',e=>{e.preventDefault();run(saveAndPublish);});
$('refreshPhoto').addEventListener('click',()=>run(preview));
$('file').addEventListener('change',()=>{const file=$('file').files[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000){$('file').value='';report('Choose a JPEG, PNG or WebP under 15 MB.');return;}clearPreview();previewUrl=URL.createObjectURL(file);$('preview').src=previewUrl;$('preview').hidden=false;$('imageNote').textContent='Selected replacement — save to publish';});
const jsonPost=value=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
$('importBatch').addEventListener('click',()=>run(async()=>{
 const file=$('batchJson').files[0];if(!file||file.size>1048576)throw Error('Choose a JSON file under 1 MiB.');
 const imported=JSON.parse(await file.text());
 const rows=Array.isArray(imported)?imported:imported?.format===1&&Array.isArray(imported.recipes)&&Array.isArray(imported.ingredients)&&imported.ingredients.length===0?imported.recipes.map(r=>({imageFile:r.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'.webp',recipe:{name:r.name,nameHi:r.nameHi,diet:r.diet,categories:r.categories,regions:r.regions,pantry:r.ingredients.map(i=>i.id+(i.optional?'?':'')),required:r.ingredients.filter(i=>!i.optional).map(i=>i.id),amounts:r.ingredients.map(i=>i.en),amountsHi:r.ingredients.map(i=>i.hi),steps:r.steps,stepsHi:r.stepsHi,releaseMeta:{...r,amountIds:r.ingredients.map(i=>[i.id]),occasions:[r.occasion||'Daily']}}})):null,photos=new Map(Array.from($('batchPhotos').files,x=>[x.name,x]));
 if(!Array.isArray(rows)||!rows.length||rows.length>100||rows.some(x=>!x||typeof x.imageFile!=='string'||!photos.has(x.imageFile)||!x.recipe||typeof x.recipe.name!=='string')||new Set(rows.map(x=>x.imageFile)).size!==rows.length||new Set(rows.map(x=>x.recipe.name.normalize('NFKC').toLowerCase())).size!==rows.length)throw Error('Supply 1–100 distinct recipes (new pantry ingredients need their own reviewed intake) with matching, distinct imageFile names.');
 const session=epoch,selection=new Map();let completed=0,offset=0,failed=null;
 // Stable per-file/per-dish draft IDs allow retry without creating duplicate drafts.
 // At most four photos are decoded/uploaded in parallel.
 const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 const prefix=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
 async function uploadOne(row){
  if(session!==epoch)throw Error('Session changed');
  const key=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(prefix+'\n'+row.recipe.name)));
  const hex=Array.from(key.slice(0,16),x=>x.toString(16).padStart(2,'0')).join('');
  const id='draft-'+hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20,32);
  const recipe={...row.recipe,image:null};let saved;
  try{saved=await request('/api/drafts/'+id);}catch(e){if(e.status!==404)throw e;}
  if(saved){
   if(saved.recipe.name!==recipe.name)throw Error('Existing intake draft identity differs');
   if(saved.recipe.image?.startsWith('admin-drafts/'+id+'/')){if(selection.size<100)selection.set(id,saved.revision);return;}
   if(JSON.stringify({...saved.recipe,image:null})!==JSON.stringify(recipe))throw Error('Existing partial draft was edited; review it manually.');
  }else saved=await request('/api/drafts/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:0,recipe})});
  const blob=await compress(photos.get(row.imageFile));
  const photo=await request('/api/drafts/'+id+'/image',{method:'POST',headers:{'Content-Type':'image/webp'},body:blob});
  saved=await request('/api/drafts/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:saved.revision,recipe:{...recipe,image:photo.key}})});
  if(selection.size<100)selection.set(id,saved.revision);
 }
 async function worker(){while(!failed&&offset<rows.length){const row=rows[offset++];try{await uploadOne(row);completed++;report(completed+' / '+rows.length+' recipes and photos ready.');}catch(e){failed=e;}}}
 await Promise.all(Array.from({length:Math.min(4,rows.length)},worker));
 if(failed)throw Error(completed+' complete; retry the same JSON to resume unfinished drafts. '+failed.message);
 await publishSaved([...selection].map(([id,revision])=>({id,revision})));
 await refreshStatus();if(tab==='drafts')await list();
}));
$('preview').addEventListener('error',()=>{$('preview').hidden=true;$('imageNote').textContent='Image preview unavailable. Verify the mapping.';});
`;
