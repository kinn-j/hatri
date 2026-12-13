import {getApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const API='https://hatri-api.kinjangid09.workers.dev/community/explore';
const auth=getAuth(getApp()),page=document.getElementById('reels-page'),feed=document.getElementById('reels-feed');
const upload=document.getElementById('reels-upload-open'),title=document.getElementById('reels-title');
const mine=document.getElementById('reels-mine'),all=document.getElementById('reels-explore');
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX=512*1024;
let user=auth.currentUser,own=false,next=null,loading=false,version=0,initialized=false,busy=false,previewURL='',editing=null;
const hi=()=>document.documentElement.lang==='hi';
const t=(en,hindi)=>hi()?hindi:en;
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function button(text,cls,click){const el=node('button',cls,text);el.type='button';el.addEventListener('click',click);return el;}
const styles=node('style');
styles.textContent=
'html:has(>body[data-v="reels"]),body[data-v="reels"]{background:var(--bg)!important}'+
'body[data-v="reels"]>#reels-page{width:min(100%,760px);background:var(--bg);color:var(--text);box-shadow:none;display:flex;flex-direction:column}'+
'#reels-page .reels-top{position:relative;display:flex;justify-content:space-between;gap:8px;background:var(--bg);padding:calc(12px + env(safe-area-inset-top,0px)) 12px 12px;pointer-events:auto}'+
'#reels-page .reels-top h1{color:var(--text);font-size:24px;text-align:start;flex:1}'+
'#reels-page .reels-top button{background:var(--surface);color:var(--text);border:1px solid var(--line);flex:none}'+
'#reels-page #reels-upload-open{display:flex;width:auto;gap:4px;padding:0 12px;border-radius:22px;background:var(--accent-bg);color:var(--accent);font-size:12px;font-weight:700}'+
'#reels-page #reels-upload-open svg{width:17px;height:17px}'+
'#reels-feed.explore-feed{flex:1;min-height:0;height:auto;scroll-snap-type:none;padding:0 10px 16px;overflow-y:auto;overscroll-behavior:contain}'+
'.explore-columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;align-items:start}'+
'.explore-column{display:flex;flex-direction:column;gap:10px;min-width:0}'+
'.explore-card{min-width:0}.explore-photo{position:relative;overflow:hidden;border-radius:14px;background:var(--surface);isolation:isolate}'+
'.explore-photo img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;opacity:0}.explore-photo img[data-decoded="1"]{opacity:1}'+
'.explore-photo-retry{position:absolute;inset:0;margin:auto;width:max-content;height:max-content;max-width:90%;z-index:1}.explore-photo-retry[hidden]{display:none!important}'+
'.explore-like,.explore-tag{position:absolute;border:0;font:600 11px var(--font-body);cursor:pointer;z-index:1}'+
'.explore-like{top:7px;right:7px;padding:6px 8px;display:flex;gap:4px;align-items:center;border-radius:999px;color:#252521;background:#fffffff2;min-height:31px}'+
'.explore-like svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}'+
'.explore-like[aria-pressed="true"] svg{fill:#d64947;stroke:#d64947}'+
'.explore-tag{bottom:7px;left:7px;max-width:calc(100% - 14px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#141410bd;color:white;padding:6px 8px;border-radius:7px;text-align:left}'+
'.explore-byline{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:3px 2px 0;min-height:19px;color:var(--muted);font-size:11px;line-height:14px}'+
'.explore-byline>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.explore-options{position:relative;flex:none}.explore-options summary{list-style:none;cursor:pointer;padding:0 5px;font-size:15px}.explore-options summary::-webkit-details-marker{display:none}'+
'.explore-menu{position:absolute;right:0;top:20px;min-width:105px;z-index:5;display:grid;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:9px;box-shadow:0 5px 14px #0003;padding:3px}'+
'.explore-menu button{border:0;background:transparent;color:inherit;text-align:left;padding:8px;font:inherit;cursor:pointer}'+
'.explore-status{text-align:center;padding:18px 8px;color:var(--muted);font-size:13px}.explore-status:empty{display:none}.explore-more{display:block;margin:12px auto}'+
'.explore-dialog{width:min(440px,calc(100% - 24px));max-height:90dvh;overflow:auto;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:18px;padding:18px}'+
'.explore-dialog::backdrop{background:#0008}.explore-dialog form{display:grid;gap:10px}.explore-dialog label{display:grid;gap:4px;font-size:13px;font-weight:600}'+
'.explore-dialog input{width:100%;min-width:0;padding:9px;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:var(--text);font:inherit;font-size:16px!important}'+
'.explore-dialog img{width:100%;max-height:240px;object-fit:contain;border-radius:10px}.explore-dialog [hidden]{display:none!important}'+
'.explore-dialog .input-search-clear{display:flex;align-items:center}.explore-dialog .input-search-clear input{flex:1}.explore-dialog .row{justify-content:flex-end;margin-top:0}'+
'.explore-photo button:focus-visible,.explore-options summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}'+
'.explore-profile{padding:14px 4px 18px}.explore-profile form{display:grid;gap:8px}.explore-profile input{font:inherit;font-size:16px!important;width:100%;min-width:0;box-sizing:border-box;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--text)}.explore-profile [hidden],.explore-profile[hidden]{display:none!important}.explore-profile h2{margin:14px 0 4px}.explore-profile .note{margin:4px 0}'+
'@media(min-width:700px){.explore-columns{gap:13px}.explore-column{gap:14px}}';
document.head.append(styles);
title.textContent=t('Explore','खोजें');
page.setAttribute('aria-labelledby',title.id);
feed.className='explore-feed';feed.setAttribute('aria-label',t('Explore photo feed','खोजें फोटो फ़ीड'));
const nav=document.querySelector('.tabbar [data-view="reels"]');
if(nav){nav.setAttribute('aria-label',t('Explore','खोजें'));nav.querySelector('span').textContent=t('Explore','खोजें');}
upload.append(node('span','',t('Post photo','फोटो डालें')));
upload.setAttribute('aria-label',t('Post photo','फोटो डालें'));upload.title=upload.getAttribute('aria-label');
mine.setAttribute('aria-label',t('Profile','प्रोफ़ाइल'));mine.title=mine.getAttribute('aria-label');
all.setAttribute('aria-label',t('All photos','सभी तस्वीरें'));all.title=all.getAttribute('aria-label');
const columns=node('div','explore-columns'),left=node('div','explore-column'),right=node('div','explore-column');
columns.append(left,right);
const status=node('p','explore-status');status.setAttribute('role','status');
const more=button(t('Load more','और देखें'),'btn explore-more',()=>load(false));more.hidden=true;
const profilePanel=node('section','explore-profile');profilePanel.hidden=true;
const profileName=node('h2'),profileHint=node('p','note',t('Your name is public on Explore. By default we use your Google account name.','आपका नाम खोजें पर सार्वजनिक है। डिफ़ॉल्ट रूप से Google खाते का नाम दिखेगा।'));
const editProfile=button(t('Edit profile','प्रोफ़ाइल बदलें'),'btn',()=>{profileForm.hidden=false;editProfile.hidden=true;profileInput.focus();});
const profileForm=node('form');profileForm.hidden=true;
const profileInput=node('input');profileInput.id='explore-profile-name';profileInput.type='text';profileInput.maxLength=40;profileInput.autocomplete='nickname';profileInput.placeholder=t('Google account name','Google खाते का नाम');
const profileLabel=node('label','',t('Display name','दिखने वाला नाम'));profileLabel.htmlFor=profileInput.id;
const profileSave=node('button','btn primary',t('Save profile','प्रोफ़ाइल सहेजें'));profileSave.type='submit';
const profileCancel=button(t('Cancel','रद्द करें'),'btn',()=>{profileForm.hidden=true;editProfile.hidden=false;profileInput.value=customName;});
const profileStatus=node('p','note');profileStatus.setAttribute('role','status');
const profileActions=node('div','row');profileActions.append(profileCancel,profileSave);
profileForm.append(profileLabel,profileInput,profileActions);
profilePanel.append(profileName,profileHint,editProfile,profileForm,profileStatus,node('h2','',t('My photos','मेरी तस्वीरें')));
let customName='',profileSaving=false,profileReady=false;
function resetProfile(){customName='';profileReady=false;profileName.textContent='';profileInput.value='';profileStatus.textContent='';profileForm.hidden=true;editProfile.hidden=false;editProfile.disabled=true;}
function showProfile(value){if(!value||typeof value.name!=='string'||typeof value.customName!=='string')return;customName=value.customName;profileName.textContent=value.name;profileReady=true;editProfile.disabled=false;if(profileForm.hidden)profileInput.value=customName;}
feed.replaceChildren(profilePanel,columns,status,more);
const dialog=node('dialog','explore-dialog'),form=node('form'),heading=node('h2','',t('Post a photo','फोटो डालें'));
const preview=node('img');preview.alt=t('Selected photo preview','चुनी गई फोटो');preview.hidden=true;
const file=document.createElement('input');file.type='file';file.accept='image/*';file.required=true;file.id='explore-photo-input';
const fileLabel=node('label','',t('Choose photo','फोटो चुनें'));fileLabel.append(file);
const recipe=document.createElement('input');recipe.id='explore-recipe-input';recipe.required=true;recipe.maxLength=140;recipe.autocomplete='off';recipe.setAttribute('list','explore-recipe-options');
const list=document.createElement('datalist');list.id='explore-recipe-options';
const recipeLabel=node('label','',t('Tag a Hatri recipe','हटरी रेसिपी चुनें'));const search=node('div','input-search-clear');
const clear=button('×','search-clear',()=>{recipe.value='';recipe.setCustomValidity('');recipe.focus();});clear.setAttribute('aria-label',t('Clear recipe search','खोज साफ़ करें'));search.append(recipe,clear);recipeLabel.append(search,list);
const info=node('p','note');info.setAttribute('role','status');info.setAttribute('aria-live','polite');
const actions=node('div','row'),cancel=button(t('Cancel','रद्द करें'),'btn',()=>dialog.close()),submit=node('button','btn primary',t('Publish photo','फोटो प्रकाशित करें'));submit.type='submit';
actions.append(cancel,submit);form.append(heading,fileLabel,preview,recipeLabel,info,actions);dialog.append(form);document.body.append(dialog);heading.id='explore-dialog-title';dialog.setAttribute('aria-labelledby',heading.id);
function recipes(){return new Map((window.MEALS||[]).map((r,i)=>[r[0],i]));}
function profile(){window.toast?.(t('Sign in with Google to continue.','जारी रखने के लिए Google से साइन इन करें।'));document.querySelector('[data-rr-profile-open]')?.click();}
function requireUser(){if(user&&!user.isAnonymous&&auth.currentUser===user)return true;profile();return false;}
function openForm(item=null){
 if(!requireUser())return;
 editing=item;form.reset();recipe.setCustomValidity('');info.textContent='';preview.hidden=true;fileLabel.hidden=!!item;file.required=!item;
 heading.textContent=item?t('Edit photo details','फोटो की जानकारी बदलें'):t('Post a photo','फोटो डालें');
 submit.textContent=item?t('Save','सहेजें'):t('Publish photo','फोटो प्रकाशित करें');
 const options=document.createDocumentFragment();
 for(const value of [...recipes().keys()].sort((a,b)=>a.localeCompare(b))){const option=node('option');option.value=value;options.append(option);}
 list.replaceChildren(options);
 if(item)recipe.value=item.recipeName;
 dialog.showModal();
}
function clearPreview(){if(previewURL)URL.revokeObjectURL(previewURL);previewURL='';preview.removeAttribute('src');preview.hidden=true;}
file.addEventListener('change',()=>{clearPreview();if(file.files[0]){previewURL=URL.createObjectURL(file.files[0]);preview.src=previewURL;preview.hidden=false;}});
recipe.addEventListener('input',()=>recipe.setCustomValidity(''));
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
dialog.addEventListener('close',()=>{clearPreview();form.reset();editing=null;});
upload.addEventListener('click',()=>openForm());
async function request(method,suffix='',body,contentType){
 const current=user;const registered=current&&!current.isAnonymous;
 if(method==='POST'&&!registered)throw Error('sign_in');
 const token=registered?await current.getIdToken():null;
 if(current!==user||(registered&&auth.currentUser!==current))throw Error('account_changed');
 const response=await fetch(API+suffix,{method,credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000),headers:{...(token?{Authorization:'Bearer '+token}:{}),...(contentType?{'Content-Type':contentType}:{})},...(body?{body}:{})});
 const result=await response.json();
 if(current!==user||(registered&&auth.currentUser!==current))throw Error('account_changed');
 if(!response.ok)throw Error(result.error||'request_failed');
 return result;
}
const post=body=>request('POST','',JSON.stringify(body),'application/json');
profileForm.addEventListener('submit',async e=>{
 e.preventDefault();if(profileSaving||!profileReady||!requireUser())return;
 const account=user;profileSaving=true;profileSave.disabled=profileCancel.disabled=true;profileStatus.textContent=t('Saving…','सहेजा जा रहा है…');
 try{
  const result=await post({action:'profile',name:profileInput.value.trim()});
  if(user!==account||auth.currentUser!==account||!own)return;
  profileForm.hidden=true;editProfile.hidden=false;showProfile(result.profile);profileStatus.textContent=t('Profile saved.','प्रोफ़ाइल सहेजी गई।');await load(true);
 }catch(error){if(user===account&&own)profileStatus.textContent=explain(error);}
 finally{profileSaving=false;profileSave.disabled=profileCancel.disabled=false;}
});
function explain(e){return e.message==='media_daily_budget'?t('Upload limit reached. Try again later.','अपलोड सीमा पूरी हुई। बाद में प्रयास करें।'):e.message==='invalid_profile_name'?t('Enter a name of up to 40 characters, not an email address.','40 अक्षरों तक का नाम डालें, ईमेल नहीं।'):e.message==='invalid_recipe_or_username'?t('Choose a current Hatri recipe.','हटरी की रेसिपी चुनें।'):e.message==='invalid_photo'?t('Choose a supported photo.','मान्य फोटो चुनें।'):t('Could not complete this request. Please retry.','अनुरोध पूरा नहीं हुआ। फिर प्रयास करें।');}
async function compressPhoto(source){
 if(!source||source.size>20*1024*1024)throw Error('invalid_photo');
 const url=URL.createObjectURL(source),image=new Image();
 try{
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('invalid_photo'));image.src=url;});
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>50000000)throw Error('invalid_photo');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('invalid_photo');
  // One display-quality photograph (not a tiny preview). Prefer <=180 KiB
  // without dropping below reasonable JPEG quality; preserve a safe fallback.
  let fallback=null;
  for(const size of [1200,960]){
   const ratio=Math.min(1,size/Math.max(image.naturalWidth,image.naturalHeight));
   canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   for(const quality of [.84,.76,.68]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    if(blob?.type!=='image/jpeg'||blob.size>MAX)continue;
    if(!fallback)fallback=blob;
    if(blob.size<=180*1024)return blob;
   }
   if(ratio===1)break;
  }
  if(fallback)return fallback;
  throw Error('invalid_photo');
 }finally{URL.revokeObjectURL(url);}
}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!requireUser())return;
 const selected=recipe.value.trim();
 if(!recipes().has(selected)){recipe.setCustomValidity(t('Choose an exact Hatri recipe.','हटरी की सही रेसिपी चुनें।'));recipe.reportValidity();return;}
 const account=user,job=editing;
 busy=true;submit.disabled=cancel.disabled=true;info.textContent=t('Publishing…','प्रकाशित हो रहा है…');
 try{
  if(job)await post({action:'edit',id:job.id,recipeName:selected});
  else{
   const blob=await compressPhoto(file.files[0]);if(user!==account||auth.currentUser!==account)throw Error('account_changed');
   await request('POST','?'+new URLSearchParams({recipe:selected}),blob,'image/jpeg');
  }
  dialog.close();await load(true);
 }catch(error){info.textContent=explain(error);}
 finally{busy=false;submit.disabled=cancel.disabled=false;}
});
function heart(){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d','M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z');svg.append(p);return svg;
}
function card(item,priority){
 const article=node('article','explore-card'),photo=node('div','explore-photo'),img=node('img');
 photo.style.aspectRatio=String(Math.max(.65,Math.min(1.45,item.width/item.height)));
 img.alt=window.dn?.(item.recipeName)||item.recipeName;img.loading=priority<4?'eager':'lazy';img.fetchPriority=priority<2?'high':priority<4?'auto':'low';img.decoding='async';img.width=item.width;img.height=item.height;
 const photoURL=API+'/'+item.id+'/photo';
 let attempt=0;
 const retry=button(t('Retry photo','फोटो फिर लोड करें'),'btn explore-photo-retry',()=>start());retry.hidden=true;
 function failed(){delete img.dataset.decoded;photo.removeAttribute('aria-busy');retry.hidden=false;}
 async function ready(){
  const current=attempt;
  try{if(img.decode)await img.decode();if(current!==attempt)return;if(!img.naturalWidth)throw Error('decode');img.dataset.decoded='1';photo.removeAttribute('aria-busy');retry.hidden=true;}
  catch{if(current===attempt)failed();}
 }
 function start(){
  attempt++;retry.hidden=true;photo.setAttribute('aria-busy','true');delete img.dataset.decoded;
  img.removeAttribute('src');img.src=photoURL;
  if(img.complete&&img.naturalWidth)void ready();
 }
 img.addEventListener('load',ready);img.addEventListener('error',failed);
 start();
 const like=button('','explore-like',async()=>{
  if(!requireUser()||like.disabled)return;const previous=item.liked,old=item.likes;
  like.disabled=true;item.liked=!previous;item.likes=Math.max(0,old+(item.liked?1:-1));update();
  try{const result=await post({action:'like',id:item.id,liked:item.liked});item.likes=result.likes;item.liked=result.liked;}
  catch(e){item.liked=previous;item.likes=old;window.toast?.(explain(e));}finally{like.disabled=false;update();}
 });
 const count=node('span');like.append(heart(),count);
 function update(){like.setAttribute('aria-pressed',String(item.liked));like.setAttribute('aria-label',t(item.liked?'Unlike photo':'Like photo',item.liked?'पसंद हटाएँ':'पसंद करें')+' · '+item.likes);count.textContent=String(item.likes);}
 update();
 const tag=button(window.dn?.(item.recipeName)||item.recipeName,'explore-tag',()=>{});
 const idx=recipes().get(item.recipeName);
 if(idx!==undefined){tag.dataset.openDish=String(idx);tag.setAttribute('aria-haspopup','dialog');tag.setAttribute('aria-controls','dtray');}else tag.disabled=true;
 tag.title=tag.textContent;
 photo.append(img,retry,like,tag);
 const by=node('div','explore-byline'),author=node('span','', '@'+item.username);author.title=author.textContent;author.translate=false;
 const options=node('details','explore-options'),summary=node('summary','','⋯');summary.setAttribute('aria-label',t('Photo options','फोटो विकल्प'));
 const menu=node('div','explore-menu');
 if(item.owner){
  menu.append(button(t('Edit','बदलें'),'',()=>{options.open=false;openForm(item);}));
  menu.append(button(t('Remove','हटाएँ'),'',async()=>{options.open=false;if(!requireUser()||!window.confirm(t('Remove this public photo?','यह सार्वजनिक फोटो हटाएँ?')))return;try{await post({action:'delete',id:item.id});await load(true);}catch(e){window.toast?.(explain(e));}}));
 }else menu.append(button(t('Report','रिपोर्ट करें'),'',async()=>{options.open=false;if(!requireUser())return;const reason=window.prompt(t('Reason: spam, harmful, privacy, copyright, other','कारण: spam, harmful, privacy, copyright, other'),'other');if(!['spam','harmful','privacy','copyright','other'].includes(reason))return;try{await post({action:'report',id:item.id,reason});window.toast?.(t('Report sent.','रिपोर्ट भेजी गई।'));}catch(e){window.toast?.(explain(e));}}));
 options.append(summary,menu);by.append(author,options);article.append(photo,by);return article;
}
let heights=[0,0],shown=new Set();
async function load(reset){
 if(reset){version++;loading=false;next=null;shown=new Set();heights=[0,0];left.replaceChildren();right.replaceChildren();}
 if(loading||(!reset&&!next))return;
 const generation=version;loading=true;initialized=true;more.hidden=true;status.textContent=t('Loading photos…','फोटो लोड हो रही हैं…');
 try{
  const q=new URLSearchParams();if(own)q.set('mine','1');if(next)q.set('after',next);
  const result=await request('GET',q.size?'?'+q:'');
  if(generation!==version)return;
  if(own)showProfile(result.profile);
  for(const item of result.items||[]){
   if(!ID.test(item.id)||shown.has(item.id)||typeof item.recipeName!=='string'||typeof item.username!=='string'||!Number.isInteger(item.width)||!Number.isInteger(item.height)||item.width<1||item.height<1)continue;
   const col=heights[0]<=heights[1]?0:1;(col?right:left).append(card(item,shown.size));shown.add(item.id);
   heights[col]+=Math.max(.69,Math.min(1.54,item.height/item.width))+.13;
  }
  next=typeof result.next==='string'?result.next:null;
  more.hidden=!next;more.textContent=t('Load more','और देखें');
  status.textContent=shown.size?'':t('No photos yet. Share something you cooked!','अभी कोई फोटो नहीं। अपनी बनाई डिश की फोटो डालें!');
 }catch(error){
  if(generation!==version)return;
  status.textContent=explain(error);
  // Retry the same cursor; avoid discarding already rendered pages.
  more.hidden=false;more.textContent=t('Retry','फिर प्रयास करें');if(!next)initialized=false;
 }finally{if(generation===version)loading=false;}
}
more.addEventListener('click',()=>{if(!next&&!loading)load(true);});
function openProfile(){if(requireUser()){own=true;resetProfile();profilePanel.hidden=false;mine.hidden=true;all.hidden=false;title.textContent=t('Profile','प्रोफ़ाइल');feed.scrollTop=0;load(true);}}
mine.addEventListener('click',openProfile);
export {openProfile};
all.addEventListener('click',()=>{own=false;resetProfile();profilePanel.hidden=true;all.hidden=true;mine.hidden=!user||user.isAnonymous;title.textContent=t('Explore','खोजें');load(true);});
if('IntersectionObserver'in window)new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&next&&!loading&&document.body.dataset.v==='reels')load(false);},{root:feed,rootMargin:'250px'}).observe(more);
document.addEventListener('hatri:view-change',()=>{if(document.body.dataset.v==='reels'&&!initialized)load(true);});
onAuthStateChanged(auth,value=>{if(value===user&&own)return;user=value;own=false;resetProfile();profilePanel.hidden=true;all.hidden=true;mine.hidden=!value||value.isAnonymous;title.textContent=t('Explore','खोजें');if(dialog.open&&!busy)dialog.close();if(document.body.dataset.v==='reels')load(true);else{version++;initialized=false;loading=false;}});
