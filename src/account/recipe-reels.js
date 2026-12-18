import { getApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { collection, doc, getDoc, getFirestore, limit, onSnapshot, orderBy, query, where } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js';
import { functions } from './auth.js';

const app = getApp(), auth = getAuth(app), db = getFirestore(app);
const feed = document.getElementById('reels-feed');
const dialog = document.getElementById('reels-upload-dialog');
const form = document.getElementById('reels-upload-form');
const videoInput = document.getElementById('reels-video-input');
const videoName = document.getElementById('reels-video-name');
const videoPick = document.getElementById('reels-video-pick');
const recordButton = document.getElementById('reels-video-record');
const recordLabel = recordButton.querySelector('span');
const recordTime = document.getElementById('reels-record-time');
const previewVideo = document.getElementById('reels-preview-video');
const previewEmpty = document.getElementById('reels-preview-empty');
const previewLabel = document.getElementById('reels-preview-label');
const next = document.getElementById('reels-upload-next');
const galleryControls = document.getElementById('reels-gallery-controls');
const detailsPanel = document.getElementById('reels-create-details');
const mapRecipeButton = document.getElementById('reels-map-recipe-open');
const mapRecipeLabel = document.getElementById('reels-map-recipe-label');
const recipeSearchRow = document.getElementById('reels-recipe-search-row');
const status = document.getElementById('reels-upload-status');
const progress = document.getElementById('reels-upload-progress');
const openUpload = document.getElementById('reels-upload-open');
const cancel = document.getElementById('reels-upload-cancel');
const publish = document.getElementById('reels-upload-submit');
const mine = document.getElementById('reels-mine');
const explore = document.getElementById('reels-explore');
const feedTitle = document.getElementById('reels-title');
const manageDialog = document.getElementById('reels-manage-dialog');
const manageForm = manageDialog.querySelector('form');
const recipeTray = document.getElementById('dtray');
const recipeInput = document.getElementById('reels-recipe-input');
const editRecipeInput = document.getElementById('reel-edit-recipe');
const MAX_BYTES = 100 * 1024 * 1024;
const MAX_REEL_SECONDS = 15;
const REEL_DURATION_ERROR = 'Choose a video that is 15 seconds or shorter.';
const extensions = {mp4:'video/mp4', webm:'video/webm', mov:'video/quicktime'};
const cards = new Map();
let signedInUser, activeUpload, unsubscribe, wantedFeed, managing, selection, capture, generation = 0;
let ownFeed = false;

// Recipe names are the stable catalog identities used by the rest of Hatri.
// Do not infer a different dish from an approximate video title.
const recipes = new Map();
for (const [index, recipe] of (window.MEALS || []).entries()) {
  if (!Array.isArray(recipe) || typeof recipe[0] !== 'string') continue;
  recipes.set(recipe[0].trim().toLocaleLowerCase('en'), {name:recipe[0],index});
}
const choices = document.createDocumentFragment();
for (const recipe of [...recipes.values()].sort((a,b) => a.name.localeCompare(b.name))) {
  const option = document.createElement('option');
  option.value = recipe.name;
  choices.append(option);
}
document.getElementById('reels-recipe-options').append(choices);
function exactRecipe(name) {
  return typeof name === 'string' ? recipes.get(name.trim().toLocaleLowerCase('en')) : null;
}
function linkedRecipe(item) {
  // Before recipeName existed, older clips carried only a free-text title.
  return exactRecipe(item.recipeName === undefined ? item.title : item.recipeName);
}
function selectedRecipe(input, statusNode) {
  const match = exactRecipe(input.value);
  input.setCustomValidity(match ? '' : 'Choose a recipe from the Hatri catalog.');
  if (!match) { statusNode.textContent = 'Select a listed Hatri recipe before continuing.'; input.reportValidity(); }
  return match;
}
for (const input of [recipeInput,editRecipeInput]) input.addEventListener('input', () => input.setCustomValidity(''));

const MEDIA_API='https://hatri-api.kinjangid09.workers.dev/community/reels';
const MEDIA_ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const productionMedia=['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(location.origin)&&document.querySelector('meta[name="hatri-media-backend"]')?.content==='r2-v1';
function mediaURL(value,id,kind){
  if(!MEDIA_ID.test(id)||!['media','upload'].includes(kind)||value!=='/community/reels/'+id+'/'+kind)throw Error('Video host is unavailable.');
  return MEDIA_API+'/'+id+'/'+kind;
}
async function mediaRequest(method,query='',body){
  const user=signedInUser;
  const current=()=>signedInUser===user&&(!user||auth.currentUser===user);
  if(method==='POST'&&!user)throw Error('Sign in with Google to continue.');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{
    const token=user?await user.getIdToken():null;
    if(!current()||controller.signal.aborted)throw Error('Account changed.');
    const response=await fetch(MEDIA_API+query,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
    const result=await response.json();
    if(!current())throw Error('Account changed.');
    if(!response.ok)throw Error(result.error==='media_daily_budget'?'Please wait between uploads. Each account can start five uploads per day.':'Could not complete video request. Try again.');
    return result;
  }finally{clearTimeout(timer);controller.abort();}
}
async function productionReelCall(name,data){
  if(name==='playReel'){
    if(!MEDIA_ID.test(data.id))throw Error('This video is unavailable.');
    const result=await mediaRequest('GET','?id='+encodeURIComponent(data.id));
    const item=result.items?.find(v=>v.id===data.id);
    if(!item)throw Error('This video is unavailable.');
    return {url:mediaURL(item.url,item.id,'media'),expires:Date.now()+5*60000,owner:item.owner===true};
  }
  let body;
  const {id}=data;
  const text=(v)=>typeof v==='string'?v.trim():'';
  if(name==='startReel'){
    body={action:'start',title:text(data.title),recipeName:text(data.recipeName),caption:text(data.caption),credit:text(data.credit),subtitles:text(data.subtitles),subtitleLanguage:data.subtitleLanguage==='hi'?'hi':'en',contentType:data.contentType,sizeBytes:data.sizeBytes};
  }else if(name==='manageReel'){
    body=data.action==='edit'?{action:'edit',id,title:text(data.title),recipeName:text(data.recipeName),caption:text(data.caption),credit:text(data.credit)}:{action:data.action,id};
  }else if(name==='reportReel')body={action:'report',id,reason:data.reason};
  else if(name==='publishReel'||name==='cancelReel')body={action:name==='publishReel'?'publish':'cancel',id};
  else throw Error('Unsupported video request.');
  const result=await mediaRequest('POST','',body);
  if(name==='startReel')return {id:result.id,policy:{url:mediaURL(result.upload,result.id,'upload'),production:true,contentType:data.contentType}};
  if(name==='publishReel'&&result.id!==id)throw Error('Video publication not verified.');
  if(name==='cancelReel'&&result.removed!==true)throw Error('Video removal not verified.');
  return result;
}
const call = async (name, data) => productionMedia?productionReelCall(name,data):(await httpsCallable(functions, name)(data)).data;
function action(label, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn sm';
  button.textContent = label;
  button.addEventListener('click', handler);
  return button;
}
function icon(pathData) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',pathData);
  svg.append(path);
  return svg;
}
function storageURL(value) {
  const url = new URL(value);
  if (url.origin !== 'https://storage.googleapis.com' || url.username || url.password) throw Error('Video host is unavailable.');
  return url.href;
}
function message(text, retry, invite = false) {
  render([]);
  const wrap = document.createElement('div');
  wrap.className = 'reels-empty';
  const card = document.createElement('div');
  const copy = document.createElement('p');
  copy.setAttribute('role', 'status');
  copy.textContent = text;
  if (invite) card.append(icon('M8 3h8a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm2 5 6 4-6 4Z'));
  card.append(copy);
  if (retry) card.append(action('Retry', retry));
  if (invite) card.append(action('Create a reel',() => openUpload.click()));
  wrap.append(card);
  feed.replaceChildren(wrap);
}
function profile() {
  window.toast?.('Sign in with Google to continue.');
  document.querySelector('[data-rr-profile-open]')?.click();
}
function openManagement(kind, entry) {
  if (!signedInUser) return profile();
  managing = {kind, entry, uid:signedInUser.uid};
  manageForm.reset();
  manageForm.querySelector('[data-reel-management-status]').textContent = '';
  for (const group of manageForm.querySelectorAll('[data-reel-management]')) {
    const selected = group.dataset.reelManagement === kind;
    group.hidden = !selected;
    for (const field of group.querySelectorAll('input,select,textarea')) field.disabled = !selected;
  }
  manageDialog.querySelector('h2').textContent = {edit:'Edit video',delete:'Remove video',report:'Report video'}[kind];
  if (kind === 'edit') {
    for (const key of ['caption','credit']) manageForm.elements.namedItem(key).value = entry.item[key] || '';
    editRecipeInput.value = entry.item.recipeName || linkedRecipe(entry.item)?.name || '';
  }
  manageDialog.showModal();
  pauseReels();
}
manageForm.addEventListener('submit', async event => {
  event.preventDefault();
  const job = managing;
  if (!job || job.uid !== signedInUser?.uid) return;
  if (job.kind === 'edit' && !selectedRecipe(editRecipeInput,manageForm.querySelector('[data-reel-management-status]'))) return;
  const submit = manageForm.querySelector('[type=submit]');
  submit.disabled = true;
  const fields = Object.fromEntries(new FormData(manageForm));
  try {
    const data = {id:job.entry.item.id, action:job.kind, ...fields};
    if (job.kind === 'edit') {
      data.recipeName = exactRecipe(data.recipeName).name;
      // Existing backend records still require title; it is internal, not a Reel UI field.
      data.title = data.recipeName.slice(0,80);
    }
    await call(job.kind === 'report' ? 'reportReel' : 'manageReel', data);
    if (productionMedia||job.kind === 'edit' && wantedFeed?.startsWith('post:')) loadFeed();
    if (job.kind === 'delete' && wantedFeed?.startsWith('post:')) message('This video has been removed.');
    if (managing === job) manageDialog.close();
    window.toast?.(job.kind === 'report' ? 'Report sent.' : job.kind === 'delete' ? 'Video removed.' : 'Video updated.');
  } catch (error) {
    if (managing === job) manageForm.querySelector('[data-reel-management-status]').textContent = error.message || 'Try again.';
  } finally { submit.disabled = false; }
});
manageDialog.querySelector('[data-reel-manage-cancel]').addEventListener('click', () => manageDialog.close());
manageDialog.addEventListener('close',resumeReels);

function refreshActions(entry, isOwner) {
  for (const button of entry.menuItems.querySelectorAll('[data-reel-owner]')) button.remove();
  if (!isOwner) return;
  for (const [key,label] of [['edit','Edit'],['delete','Remove']]) {
    const button = action(label, () => {
      entry.menu.open = false;
      openManagement(key,entry);
    });
    button.dataset.reelOwner = '';
    entry.menuItems.append(button);
  }
}
function renderRecipeLink(entry, item) {
  const recipe = linkedRecipe(item), area = entry.recipeArea;
  area.replaceChildren();
  if (!recipe) {
    const note = document.createElement('p');
    note.className = 'reel-recipe-missing';
    note.textContent = 'Recipe not linked yet. The cook can add a Hatri recipe in Edit.';
    area.append(note);
    return;
  }
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'reel-recipe-tile';
  tile.dataset.openDish = String(recipe.index);
  tile.setAttribute('aria-haspopup','dialog');
  tile.setAttribute('aria-controls','dtray');
  tile.setAttribute('aria-label',`Open ${recipe.name} ingredients and recipe steps`);
  const imageId = window.IMG?.[window.pslug?.(recipe.name)];
  const fallback = () => {
    const symbol = document.createElement('span');
    symbol.className = 'reel-recipe-fallback';
    symbol.setAttribute('aria-hidden','true');
    symbol.textContent = '🍲';
    return symbol;
  };
  if (imageId && typeof window.photoSrc === 'function') {
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.src = window.photoSrc(imageId);
    img.addEventListener('error', () => img.replaceWith(fallback()), {once:true});
    tile.append(img);
  } else tile.append(fallback());
  const name = document.createElement('strong');
  name.textContent = window.dn?.(recipe.name) || recipe.name;
  tile.append(name);
  area.append(tile);
}
function makeCard(item) {
  const card = document.createElement('article');
  card.className = 'reel-card';
  const video = document.createElement('video');
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'none';
  video.controls = true;
  const copy = document.createElement('div');
  copy.className = 'reel-copy';
  const author = document.createElement('div');
  author.className = 'reel-author';
  const caption = document.createElement('p');
  author.translate = caption.translate = false;
  const playError = document.createElement('p');
  playError.setAttribute('role','status');
  playError.hidden = true;
  const recipeArea = document.createElement('div');
  copy.append(author,caption,playError,recipeArea);
  const actions = document.createElement('div');
  actions.className = 'reel-actions';
  const menu = document.createElement('details');
  menu.className = 'reel-menu';
  const menuToggle = document.createElement('summary');
  menuToggle.setAttribute('aria-label','Reel options');
  menuToggle.title = 'Reel options';
  menuToggle.append(icon('M5 12h1m5.5 0h1m5.5 0h1'));
  const menuItems = document.createElement('div');
  menuItems.className = 'reel-menu-items';
  menu.append(menuToggle,menuItems);
  menu.addEventListener('keydown',event => {
    if (event.key === 'Escape' && menu.open) {
      event.preventDefault();
      menu.open = false;
      menuToggle.focus();
    }
  });
  const entry = {card,video,author,caption,playError,recipeArea,menu,menuItems,item};
  const share = action('Share', async () => {
    const url = new URL(location.href);
    url.searchParams.delete('reels');
    url.searchParams.set('reel', entry.item.id);
    url.hash = '';
    try {
      if (navigator.share) await navigator.share({title:linkedRecipe(entry.item)?.name || 'Hatri reel', text:caption.textContent, url:url.href});
      else if (navigator.clipboard) { await navigator.clipboard.writeText(url.href); window.toast?.('Video link copied.'); }
      else window.prompt('Copy this video link',url.href);
    } catch (error) {
      if (error.name !== 'AbortError') window.prompt('Copy this video link',url.href);
    }
  });
  share.className = 'reel-action';
  share.setAttribute('aria-label','Share reel');
  share.title = 'Share reel';
  share.replaceChildren(icon('M7 13v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-5M12 15V4m-4 4 4-4 4 4'));
  menuItems.append(action('Report', () => {
    menu.open = false;
    openManagement('report',entry);
  }));
  actions.append(share,menu);
  const retry = action('Retry video', () => {
    entry.expires = 0;
    playVisible(entry);
  });
  retry.hidden = true;
  entry.retry = retry;
  actions.append(retry);
  video.addEventListener('error', () => {
    if (!video.src) return;
    playError.hidden = retry.hidden = false;
    playError.textContent = 'Could not play this video.';
  });
  card.append(video,copy,actions);
  observer.observe(card);
  return entry;
}
function updateCard(entry, item) {
  const {video, author, caption} = entry;
  entry.item = item;
  author.textContent = item.credit || 'Hatri cook';
  caption.textContent = item.caption || '';
  caption.hidden = !item.caption;
  renderRecipeLink(entry,item);
  video.setAttribute('aria-label',`Recipe reel: ${linkedRecipe(item)?.name || 'unlinked recipe'}`);
  if (entry.subtitles === item.subtitles && entry.subtitleLanguage === item.subtitleLanguage) return;
  video.querySelector('track')?.remove();
  if (entry.captionURL) URL.revokeObjectURL(entry.captionURL);
  entry.subtitles = item.subtitles;
  entry.subtitleLanguage = item.subtitleLanguage;
  if (item.subtitles) {
    const track = document.createElement('track');
    track.kind = 'captions';
    track.srclang = item.subtitleLanguage === 'hi' ? 'hi' : 'en';
    track.label = track.srclang === 'hi' ? 'हिंदी' : 'English';
    entry.captionURL = URL.createObjectURL(new Blob([item.subtitles],{type:'text/vtt'}));
    track.src = entry.captionURL;
    video.append(track);
  }
}
async function playVisible(entry) {
  if (entry.loading) return;
  entry.playError.hidden = entry.retry.hidden = true;
  if (!entry.expires || entry.expires < Date.now() + 15_000 || entry.viewer !== signedInUser?.uid) {
    entry.loading = true;
    const viewer = signedInUser?.uid;
    try {
      const result = await call('playReel',{id:entry.item.id});
      if (cards.get(entry.item.id) !== entry || viewer !== signedInUser?.uid) return;
      const url = productionMedia?mediaURL('/community/reels/'+entry.item.id+'/media',entry.item.id,'media'):storageURL(result.url);
      if(productionMedia&&url!==result.url)throw Error('Video host is unavailable.');
      if (entry.video.src !== url) entry.video.src = url;
      entry.expires = result.expires;
      entry.viewer = viewer;
      refreshActions(entry,result.owner);
    } catch (error) {
      entry.playError.textContent = error.message || 'Could not play this video.';
      entry.playError.hidden = entry.retry.hidden = false;
      return;
    } finally { entry.loading = false; }
  }
  if (entry.visible && !dialog.open && !manageDialog.open && !recipeTray.open) await entry.video.play().catch(() => {});
}
const observer = new IntersectionObserver(entries => entries.forEach(({target,isIntersecting}) => {
  const entry = cards.get(target.dataset.videoId);
  if (!entry) return;
  entry.visible = isIntersecting;
  if (isIntersecting) playVisible(entry);
  else { entry.video.pause(); entry.menu.open = false; }
}),{root:feed,threshold:0.65});

function render(items) {
  const keep = new Set(items.map(item => item.id));
  const anchor = [...cards.values()].find(entry => entry.visible && keep.has(entry.item.id));
  const before = anchor?.card.getBoundingClientRect().top;
  feed.querySelector('.reels-empty')?.remove();
  for (const [id,entry] of cards) {
    if (keep.has(id)) continue;
    observer.unobserve(entry.card);
    entry.video.pause();
    entry.video.removeAttribute('src');
    entry.video.load();
    if (entry.captionURL) URL.revokeObjectURL(entry.captionURL);
    entry.card.remove();
    cards.delete(id);
  }
  let cursor = feed.firstElementChild;
  for (const item of items) {
    let entry = cards.get(item.id);
    if (!entry) {
      entry = makeCard(item);
      entry.card.dataset.videoId = item.id;
      cards.set(item.id,entry);
    }
    updateCard(entry,item);
    if(productionMedia)refreshActions(entry,item.owner===true);
    if (entry.card !== cursor) feed.insertBefore(entry.card,cursor);
    cursor = entry.card.nextElementSibling;
  }
  if (anchor && before !== undefined) feed.scrollTop += anchor.card.getBoundingClientRect().top - before;
}
function loadFeed() {
  const token = ++generation;
  unsubscribe?.();
  unsubscribe = null;
  const link = new URL(location.href).searchParams.get('reel');
  const linkId = link && /^[A-Za-z0-9_-]{16,80}$/.test(link) ? link : null;
  explore.hidden = !linkId || ownFeed;
  mine.hidden = !signedInUser || !explore.hidden;
  const scope = linkId && !ownFeed ? 'post:' + linkId : ownFeed ? 'own:' + signedInUser?.uid : 'public';
  if (wantedFeed !== scope) { render([]); feed.scrollTop = 0; }
  wantedFeed = scope;
  const failed = error => {
    if (generation === token) message(linkId && error.code === 'permission-denied' ? 'This video is unavailable.' : 'Could not load community videos.',loadFeed);
  };
  if(productionMedia){
    let timer,stopped=false;
    const query=scope.startsWith('post:')?'?id='+encodeURIComponent(linkId):ownFeed?'?mine=1':'';
    const poll=async()=>{
      if(stopped||generation!==token||document.body.dataset.v!=='reels')return;
      if(!document.hidden&&navigator.onLine!==false){
        try{
          const result=await mediaRequest('GET',query);
          if(stopped||generation!==token)return;
          if(!Array.isArray(result.items)||result.items.some(item=>!MEDIA_ID.test(item.id)||item.url!=='/community/reels/'+item.id+'/media'))throw Error('Invalid video feed.');
          if(result.items.length)render(result.items);
          else message(scope.startsWith('post:')?'This video is unavailable.':ownFeed?'You have no published videos.':'No community videos yet.',undefined,!scope.startsWith('post:'));
        }catch(error){if(!stopped)failed(error);}
      }
      if(!stopped&&generation===token)timer=setTimeout(poll,30000);
    };
    unsubscribe=()=>{stopped=true;clearTimeout(timer);};
    void poll();
    return;
  }
  if (scope.startsWith('post:')) {
    getDoc(doc(db,'publicRecipeVideos',linkId)).then(snapshot => {
      if (generation !== token) return;
      if (snapshot.exists()) render([{...snapshot.data(),id:snapshot.id}]);
      else message('This video is unavailable.');
    }).catch(failed);
    return;
  }
  const queries = ownFeed
    ? [collection(db,'reelDrafts'),where('ownerUid','==',signedInUser.uid)]
    : [collection(db,'publicRecipeVideos'),where('version','==',2)];
  unsubscribe = onSnapshot(query(...queries,where('status','==','published'),orderBy('publishedAt','desc'),limit(30)), snapshot => {
    if (generation !== token) return;
    if (snapshot.empty) message(ownFeed ? 'You have no published videos.' : 'No community videos yet.',undefined,true);
    else render(snapshot.docs.map(record => ({...record.data(),id:record.id})));
  },failed);
}
mine.addEventListener('click', () => {
  if (!signedInUser) return profile();
  ownFeed = !ownFeed;
  updateFeedHeader();
  loadFeed();
});
explore.addEventListener('click', () => {
  const url = new URL(location.href);
  url.searchParams.delete('reel');
  url.searchParams.set('reels','1');
  history.replaceState({hatriReels:true},'',url);
  ownFeed = false;
  updateFeedHeader();
  loadFeed();
});
// The existing Hatri recipe dialog supplies photos, quantities, methods, Hindi
// content and its normal close button. Keep the reel position behind the dialog.
function pauseReels() {
  if (document.body.dataset.v === 'reels') for (const entry of cards.values()) entry.video.pause();
}
function resumeReels() {
  if (document.body.dataset.v === 'reels') for (const entry of cards.values()) if (entry.visible) playVisible(entry);
}
document.addEventListener('hatri:recipe-open',pauseReels);
recipeTray.addEventListener('close',resumeReels);
function syncFeed() {
  if (document.body.dataset.v === 'reels') loadFeed();
  else {
    ++generation;
    unsubscribe?.();
    unsubscribe = null;
    if (dialog.open && stopUpload()) dialog.close();
    for (const entry of cards.values()) { entry.visible = false; entry.video.pause(); }
  }
}
document.addEventListener('hatri:view-change',syncFeed);

function stopUpload() {
  if (activeUpload?.publishing) return false;
  if (activeUpload) {
    activeUpload.cancelled = true;
    activeUpload.request?.abort();
  }
  return true;
}
onAuthStateChanged(auth,user => {
  const cook = user?.isAnonymous ? null : user;
  if (signedInUser?.uid !== cook?.uid) {
    stopUpload();
    if (dialog.open && !activeUpload?.publishing) dialog.close();
    if (manageDialog.open) manageDialog.close();
    for (const entry of cards.values()) refreshActions(entry,false);
  }
  signedInUser = cook;
  if (!cook) ownFeed = false;
  updateFeedHeader();
  if (document.body.dataset.v === 'reels') {
    if (wantedFeed) syncFeed();
    for (const entry of cards.values()) if (entry.visible) playVisible(entry);
  }
});

function updateFeedHeader() {
  mine.title = ownFeed ? 'Community feed' : 'My videos';
  mine.setAttribute('aria-label',mine.title);
  mine.setAttribute('aria-pressed',String(ownFeed));
  feedTitle.textContent = ownFeed ? 'My videos' : 'Reels';
}

function clearPreview() {
  if (selection?.url) URL.revokeObjectURL(selection.url);
  selection = null;
  previewVideo.pause();
  previewVideo.removeAttribute('src');
  previewVideo.load();
  previewVideo.hidden = true;
  previewEmpty.hidden = false;
  previewLabel.textContent = 'Your reel preview';
  next.disabled = true;
}
function videoStatus(text, {error = false, fileName = false} = {}) {
  videoName.translate = !fileName;
  videoName.toggleAttribute('data-error',error);
  videoName.textContent = text;
}
function rejectSelection(message) {
  clearPreview();
  videoInput.value = '';
  videoStatus(message,{error:true});
}
async function selectVideo(file, recorded = false) {
  clearPreview();
  videoStatus('');
  if (!file) return;
  const mime = file.type.split(';')[0];
  const type = Object.values(extensions).includes(mime) ? mime : extensions[file.name.split('.').pop().toLowerCase()];
  if (!type || !file.size || file.size > MAX_BYTES) {
    rejectSelection('Choose an MP4, WebM, or MOV video up to 100 MB.');
    return;
  }
  const clip = selection = {file,type,url:URL.createObjectURL(file)};
  videoStatus('Checking video length…');
  previewVideo.src = clip.url;
  previewVideo.hidden = false;
  previewEmpty.hidden = true;
  try {
    const {readReelDuration} = await import('./reel-duration.js');
    const duration = await readReelDuration(file.size, async (start,end) => {
      if (selection !== clip) throw new DOMException('Video selection changed.','AbortError');
      return new Uint8Array(await file.slice(start,end).arrayBuffer());
    },'fileSystem');
    if (selection !== clip) return;
    if (duration === null) return rejectSelection('Could not read this video.');
    if (duration > MAX_REEL_SECONDS) return rejectSelection(REEL_DURATION_ERROR);
    clip.ready = true;
    next.disabled = !!capture;
    videoStatus(recorded ? 'Recording ready' : file.name,{fileName:!recorded});
  } catch {
    if (selection === clip) rejectSelection('Could not read this video.');
  }
}
previewVideo.addEventListener('error',() => {
  if (!selection || previewVideo.getAttribute('src') !== selection.url) return;
  previewVideo.hidden = true;
  previewEmpty.hidden = false;
  previewLabel.textContent = 'Preview unavailable on this device';
});

function resetCapture() {
  const session = capture;
  if (!session) return;
  capture = null;
  clearTimeout(session.stopTimer);
  clearInterval(session.clock);
  if (session.recorder?.state === 'recording') session.recorder.stop();
  for (const track of session.stream?.getTracks() || []) track.stop();
  previewVideo.srcObject = null;
  previewVideo.controls = true;
  recordTime.hidden = true;
  recordButton.removeAttribute('aria-pressed');
  recordButton.disabled = videoPick.disabled = false;
  recordLabel.textContent = 'Record video';
  next.disabled = !selection?.ready;
}
function stopRecording() {
  if (capture?.recorder?.state !== 'recording') return;
  recordButton.disabled = true;
  capture.recorder.stop();
}
async function recordVideo() {
  if (capture) return stopRecording();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    videoStatus('Camera recording is unavailable in this browser. Choose a video instead.',{error:true});
    return;
  }
  const session = capture = {};
  videoPick.disabled = recordButton.disabled = next.disabled = true;
  videoStatus('Opening camera…');
  const video = {facingMode:{ideal:'environment'},width:{ideal:720},height:{ideal:1280},frameRate:{ideal:30,max:30}};
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video,audio:true}).catch(error => {
      if (capture !== session || !['NotFoundError','NotAllowedError'].includes(error.name)) throw error;
      return navigator.mediaDevices.getUserMedia({video,audio:false});
    });
    if (capture !== session || !dialog.open) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    session.stream = stream;
    const mimeType = ['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/webm;codecs=vp8,opus','video/mp4','video/webm']
      .find(type => MediaRecorder.isTypeSupported(type));
    const recorder = session.recorder = new MediaRecorder(stream,{...(mimeType && {mimeType}),videoBitsPerSecond:2500000});
    const chunks = [];
    recorder.addEventListener('dataavailable',event => { if (event.data.size) chunks.push(event.data); });
    recorder.addEventListener('error',() => {
      if (capture !== session) return;
      resetCapture();
      clearPreview();
      videoStatus('Could not record a video. Choose a video instead.',{error:true});
    });
    recorder.addEventListener('stop',() => {
      if (capture !== session) return;
      const type = (recorder.mimeType || chunks[0]?.type || mimeType || '').split(';')[0];
      resetCapture();
      if (!chunks.length || !Object.values(extensions).includes(type)) {
        clearPreview();
        videoStatus('Could not record a video. Choose a video instead.',{error:true});
        return;
      }
      selectVideo(new File(chunks,type === 'video/mp4' ? 'reel.mp4' : 'reel.webm',{type}),true);
    });

    clearPreview();
    videoInput.value = '';
    previewVideo.controls = false;
    previewVideo.srcObject = stream;
    previewVideo.hidden = false;
    previewEmpty.hidden = true;
    previewVideo.play().catch(() => {});
    recorder.start();
    const started = performance.now();
    recordTime.textContent = '0:00 / 0:15';
    recordTime.hidden = false;
    recordButton.setAttribute('aria-pressed','true');
    recordButton.disabled = false;
    recordLabel.textContent = 'Stop recording';
    videoStatus('Recording');
    session.clock = setInterval(() => {
      const seconds = Math.min(MAX_REEL_SECONDS,Math.floor((performance.now() - started) / 1000));
      recordTime.textContent = '0:' + String(seconds).padStart(2,'0') + ' / 0:15';
    },200);
    // Leave room for the last frame and audio packet when the recorder finishes.
    session.stopTimer = setTimeout(stopRecording,MAX_REEL_SECONDS * 1000 - 200);
  } catch {
    if (capture !== session) return;
    resetCapture();
    videoStatus('Could not access the camera. Choose a video instead.',{error:true});
  }
}
function setUploadStage(details) {
  dialog.classList.toggle('is-details',details);
  galleryControls.hidden = details;
  detailsPanel.hidden = !details;
  next.textContent = details ? '‹ Back' : 'Next';
  if (details) previewVideo.pause();
}
function showRecipeSearch() {
  recipeSearchRow.hidden = false;
  mapRecipeButton.setAttribute('aria-expanded','true');
  recipeInput.focus();
}
function syncMappedRecipe() {
  mapRecipeLabel.textContent = exactRecipe(recipeInput.value)?.name || 'Add / map a recipe';
}
mapRecipeButton.addEventListener('click',() => {
  if (recipeSearchRow.hidden) showRecipeSearch();
  else { recipeSearchRow.hidden = true; mapRecipeButton.setAttribute('aria-expanded','false'); }
});
recipeInput.addEventListener('input',syncMappedRecipe);
videoInput.addEventListener('change',() => selectVideo(videoInput.files[0]));
videoPick.addEventListener('click',() => videoInput.click());
recordButton.addEventListener('click',recordVideo);
document.addEventListener('visibilitychange',() => { if (document.hidden) stopRecording(); });
next.addEventListener('click',() => {
  if (activeUpload) return;
  if (detailsPanel.hidden) { if (!next.disabled) setUploadStage(true); }
  else setUploadStage(false);
});
openUpload.addEventListener('click',() => {
  if (!signedInUser) return profile();
  if (activeUpload) return;
  form.reset();
  clearPreview();
  videoStatus('');
  form.querySelector('details').open = false;
  recipeInput.setCustomValidity('');
  syncMappedRecipe();
  recipeSearchRow.hidden = true;
  mapRecipeButton.setAttribute('aria-expanded','false');
  setUploadStage(false);
  status.textContent = '';
  progress.value = 0;
  dialog.showModal();
  pauseReels();
});
cancel.addEventListener('click',() => { if (stopUpload()) dialog.close(); });
dialog.addEventListener('cancel',event => { if (!stopUpload()) event.preventDefault(); });
dialog.addEventListener('close',() => {
  resetCapture();
  clearPreview();
  resumeReels();
});

async function transfer(job, policy, file) {
  if(productionMedia){
    const user=signedInUser;
    if(!user||job.uid!==user.uid||auth.currentUser!==user||job.cancelled)throw Error('Account changed.');
    const token=await user.getIdToken();
    if(job.cancelled||signedInUser!==user||auth.currentUser!==user)throw Error('Account changed.');
    if(policy.production!==true||policy.url!==mediaURL('/community/reels/'+job.id+'/upload',job.id,'upload'))throw Error('Video host is unavailable.');
    return new Promise((resolve,reject)=>{
      const xhr=job.request=new XMLHttpRequest();
      xhr.open('PUT',policy.url);
      xhr.setRequestHeader('Authorization','Bearer '+token);
      xhr.setRequestHeader('Content-Type',policy.contentType);
      xhr.timeout=120000;
      xhr.upload.onprogress=event=>{if(event.lengthComputable)progress.value=event.loaded/event.total;};
      xhr.onload=()=>{
        let confirmed=false;try{confirmed=JSON.parse(xhr.responseText).uploaded===true;}catch{}
        if(xhr.status>=200&&xhr.status<300&&confirmed&&signedInUser===user&&!job.cancelled)resolve();
        else reject(Error('Upload failed. Try again.'));
      };
      xhr.onerror=xhr.ontimeout=()=>reject(Error('Could not connect to video storage.'));
      xhr.onabort=()=>reject(new DOMException('Upload cancelled.','AbortError'));
      xhr.send(file);
    });
  }
  return new Promise((resolve,reject) => {
    const data = new FormData();
    for (const [key,value] of Object.entries(policy.fields)) data.append(key,value);
    data.append('file',file);
    const xhr = job.request = new XMLHttpRequest();
    xhr.open('POST',storageURL(policy.url));
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress.value = event.loaded / event.total; };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(Error('Upload failed. Try again.'));
    xhr.onerror = () => reject(Error('Could not connect to video storage.'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled.','AbortError'));
    xhr.send(data);
  });
}
form.addEventListener('submit',async event => {
  event.preventDefault();
  if (!signedInUser || activeUpload || !selection?.ready || detailsPanel.hidden) return;
  const {file,type:contentType} = selection;
  const data = new FormData(form), captionFile = form.elements.namedItem('subtitles').files[0];
  if (recipeSearchRow.hidden && !exactRecipe(recipeInput.value)) showRecipeSearch();
  const recipe = selectedRecipe(recipeInput,status);
  if (!recipe) return;
  if (captionFile && captionFile.size > 24_576) { status.textContent = 'Choose a WebVTT caption file up to 24 KB.'; return; }
  const job = activeUpload = {uid:signedInUser.uid};
  publish.disabled = openUpload.disabled = next.disabled = true;
  status.textContent = 'Preparing upload…';
  try {
    const subtitles = captionFile ? await captionFile.text() : '';
    if (job.cancelled || job.uid !== signedInUser?.uid) return;
    const {id,policy} = await call('startReel',{title:recipe.name.slice(0,80),recipeName:recipe.name,caption:data.get('caption'),
      credit:data.get('credit'),subtitleLanguage:data.get('subtitleLanguage'),subtitles,contentType,sizeBytes:file.size});
    job.id = id;
    if (job.cancelled || job.uid !== signedInUser?.uid) return;
    status.textContent = 'Uploading video…';
    await transfer(job,policy,file);
    if (job.cancelled || job.uid !== signedInUser?.uid) return;
    job.publishing = cancel.disabled = true;
    status.textContent = 'Checking and publishing video…';
    await call('publishReel',{id});
    job.done = true;
    if(productionMedia&&document.body.dataset.v==='reels')loadFeed();
    dialog.close();
    window.toast?.('Video published.');
  } catch (error) {
    if (!job.cancelled) status.textContent = error.message || 'Upload failed. Try again.';
  } finally {
    if (job.id && !job.done && job.uid === signedInUser?.uid) await call('cancelReel',{id:job.id}).catch(() => {});
    if (activeUpload === job) activeUpload = null;
    openUpload.disabled = publish.disabled = cancel.disabled = false;
    next.disabled = !selection?.ready;
  }
});
syncFeed();
