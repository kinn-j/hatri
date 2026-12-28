/* Hatri authentication for the GitHub Pages / static-hosted app.
   Complete FIREBASE_CONFIG from your own Firebase Console web-app settings.
   These client identifiers are public; never paste a service-account key here. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  initializeAuth, browserLocalPersistence, setPersistence, onAuthStateChanged, browserPopupRedirectResolver,
  GoogleAuthProvider, OAuthProvider, signInWithPopup, signInWithCredential, reauthenticateWithCredential, updateProfile, signOut, connectAuthEmulator
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, getDocFromServer, setDoc, runTransaction, serverTimestamp, connectFirestoreEmulator
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js';
import { createActivityTracker } from './activity.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAWl1eHaT9tbHqGWvfve4OkoVYJFEo2Se4',
  authDomain: 'hatri-5b44d.firebaseapp.com',
  projectId: 'hatri-5b44d',
  appId: '1:253486795611:web:34655e72cb5fa7217d687e',
  messagingSenderId: '253486795611',
  storageBucket: 'hatri-5b44d.firebasestorage.app'
};

const configured = ['apiKey', 'authDomain', 'projectId', 'appId']
  .every(key => !!FIREBASE_CONFIG[key]);
const nativeApp = document.querySelector('meta[name="hatri-native-app"]')?.content === '1' || !!window.Capacitor?.isNativePlatform?.();
const androidNative = nativeApp && location.origin === 'https://android.hatri.app' && window.Capacitor?.getPlatform?.() === 'android';
// WKWebView uses a custom scheme; URL protocol and hostname remain exact even
// if the browser serializes the custom origin as opaque.
const iosNative = nativeApp && location.protocol === 'capacitor:' && location.hostname === 'android.hatri.app' && window.Capacitor?.getPlatform?.() === 'ios';
const nativeBridge = () => androidNative ? window.Capacitor?.Plugins?.HatriNative : null;
const iosAuthBridge = () => iosNative ? window.Capacitor?.Plugins?.HatriNative : null;
let iosAccountReady = false;
let androidDeletionReady = false;
const nativeShareBridge = () => (androidNative || iosNative) ? window.Capacitor?.Plugins?.HatriNative : null;

let nativeSignInPending = false;
let guestUpgradePending = false;
// Both native packages include Explore. Actual API access requires the exact
// native origin and live reviewed-publication/erasure admission. Keep the UI
// visible and provide an explicit retry when admission or connectivity fails.
let communityTermsUser=null;
let communityRefresh=null;
function updateNativeCommunity(ready){
  const previous=window.HatriNativeCommunityReady;
  window.HatriNativeCommunityReady=ready===true;
  if(previous===window.HatriNativeCommunityReady)return;
  document.dispatchEvent(new Event('hatri:community-readiness'));
  if(typeof renderProfileDrawer==='function'&&document.getElementById('rr-profile-content'))renderProfileDrawer();
}
if(nativeApp){
  window.HatriNativeCommunityReady=false;
  window.HatriRefreshCommunity=()=>{
    if(communityRefresh)return communityRefresh;
    communityRefresh=(async()=>{
      let ready=false;
      try{
        if(androidNative||iosNative){
          const res=await fetch('https://hatri-api.kinjangid09.workers.dev/launch/status',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
          ready=res.ok&&(await res.json()).enabled?.[iosNative?'iosCommunity':'androidCommunity']===true;
        }
      }catch{/* Fail closed; the visible screen offers retry. */}
      updateNativeCommunity(ready);
      return ready;
    })().finally(()=>{communityRefresh=null;});
    return communityRefresh;
  };
  void window.HatriRefreshCommunity();
  window.addEventListener('online',window.HatriRefreshCommunity);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void window.HatriRefreshCommunity();});
  window.HatriCommunityTermsHeader=()=>{
    const user=auth?.currentUser;
    if(!user||user.isAnonymous||!window.HatriNativeCommunityReady)throw Error('community_unavailable');
    if(communityTermsUser!==user){
      const hi=document.documentElement.lang==='hi';
      if(!window.confirm(hi?'समुदाय के नियम स्वीकार करें: केवल भोजन की सुरक्षित तस्वीरें और टिप्पणियाँ साझा करें। उत्पीड़न, नफ़रत, हिंसा, यौन सामग्री, निजी जानकारी, स्पैम और कॉपीराइट उल्लंघन की अनुमति नहीं है। सामग्री समीक्षा के बाद प्रकाशित होगी। अस्वीकार करने पर आप सामग्री पोस्ट नहीं कर सकते।':'Accept Hatri community rules: share safe food-related photos and comments only. No harassment, hate, violence, sexual content, private information, spam or copyright infringement. Submissions are reviewed before publication. Declining prevents posting.'))throw Error('community_terms_required');
      communityTermsUser=user;
    }
    return {'X-Hatri-Community-Terms':'2026-12-20'};
  };
}

// The packaged Android shell never embeds a production erasure flag. Its
// account capability must come from the exact-origin live backend instead.
async function androidAccountAdmission(){
  androidDeletionReady=false;
  const plugin=nativeBridge();
  if(!plugin||!(await plugin.googleStatus()).configured)throw Object.assign(Error('Android sign-in is not configured yet.'),{code:'native/not-configured'});
  const response=await fetch('https://hatri-api.kinjangid09.workers.dev/launch/status',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  const value=response.ok?await response.json():null;
  if(value?.enabled?.kitchen!==true||value?.enabled?.erasure!==true||value?.legacy?.retired!==true)throw Object.assign(Error('Android account sync and deletion are not available yet.'),{code:'native/not-ready'});
  androidDeletionReady=true;
}
async function androidGoogleCredential(){
  const credential=await nativeBridge().googleSignIn();
  if(typeof credential?.idToken!=='string'||!credential.idToken)throw Object.assign(Error('Missing Google credential.'),{code:'native/credential'});
  return GoogleAuthProvider.credential(credential.idToken);
}
async function nativeGoogleSignIn() {
  await androidAccountAdmission();
  // Firebase establishes the existing UID. Never send Google tokens to the Worker.
  await signInWithCredential(auth,await androidGoogleCredential());
}
let androidAdmissionPending=false;
async function refreshAndroidDeletion(){
  if(!androidNative||!auth?.currentUser||auth.currentUser.isAnonymous||androidAdmissionPending||syncState?.deletionRunning)return;
  androidAdmissionPending=true;
  try{await androidAccountAdmission();}catch{androidDeletionReady=false;}finally{androidAdmissionPending=false;renderAccount();}
}
async function androidPrepareDeletion(user,stillCurrent){
  await androidAccountAdmission();
  if(!stillCurrent())throw Error('account_changed');
  const credential=await androidGoogleCredential();
  if(!stillCurrent())throw Error('account_changed');
  await reauthenticateWithCredential(user,credential);
  if(!stillCurrent())throw Error('account_changed');
}
// Android uses the platform share sheet (native credential integration follows).
async function iosAccountAdmission(){
  iosAccountReady=false;
  const plugin=iosAuthBridge();
  if(!plugin||!(await plugin.appleStatus()).configured||!(await plugin.googleStatus()).configured)
    throw Object.assign(Error('iOS sign-in is not configured yet.'),{code:'native/ios-not-configured'});
  const response=await fetch('https://hatri-api.kinjangid09.workers.dev/launch/status',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok||(await response.json()).enabled?.iosAuth!==true)
    throw Object.assign(Error('iOS account sync is not available yet.'),{code:'native/ios-not-ready'});
  iosAccountReady=true;
}
async function iosProviderCredential(provider){
  const plugin=iosAuthBridge();
  if(provider==='apple'){
    const result=await plugin.appleSignIn();
    if(typeof result?.idToken!=='string'||!result.idToken||typeof result.rawNonce!=='string'||!result.rawNonce||typeof result.authorizationCode!=='string'||!result.authorizationCode)throw Error('Missing Apple credential.');
    return {credential:new OAuthProvider('apple.com').credential({idToken:result.idToken,rawNonce:result.rawNonce}),authorizationCode:result.authorizationCode,displayName:typeof result.displayName==='string'?result.displayName.trim().slice(0,80):''};
  }
  const result=await plugin.googleSignIn();
  if(typeof result?.idToken!=='string'||!result.idToken)throw Error('Missing Google credential.');
  return {credential:GoogleAuthProvider.credential(result.idToken)};
}
async function iosNativeSignIn(provider){
  await iosAccountAdmission();
  const {credential,displayName}=await iosProviderCredential(provider);
  const signed=await signInWithCredential(auth,credential);
  if(provider==='apple'&&displayName&&signed?.user&&!signed.user.displayName){
    try{await updateProfile(signed.user,{displayName});if(auth.currentUser===signed.user)renderAccount();}catch{}
  }
}
// Check a persisted Apple session on foreground; transient errors must not
// sign out a legitimate user or erase any data.
let appleStatusPending=false;
async function checkAppleCredential(){
  if(!iosNative||appleStatusPending||syncState?.deletionRunning)return;
  const user=auth?.currentUser,subject=user?.providerData?.find(p=>p.providerId==='apple.com')?.uid;
  if(!subject)return;
  appleStatusPending=true;
  try{
    const result=await iosAuthBridge().appleCredentialStatus({subject});
    if(result?.state==='revoked'&&auth.currentUser===user&&!syncState?.deletionRunning){
      await signOut(auth);status('Apple authorization was revoked. Sign in again.');
    }
  }catch{}finally{appleStatusPending=false;}
}

async function iosPrepareDeletion(user,stillCurrent){
  await iosAccountAdmission();
  const apple=user.providerData.some(provider=>provider.providerId==='apple.com');
  const {credential,authorizationCode}=await iosProviderCredential(apple?'apple':'google');
  if(!stillCurrent())throw Error('account_changed');
  await reauthenticateWithCredential(user,credential);
  if(!stillCurrent())throw Error('account_changed');
  if(apple){
    const token=await user.getIdToken(true);
    if(!stillCurrent())throw Error('account_changed');
    const response=await fetch('https://hatri-api.kinjangid09.workers.dev/private/apple/revoke',{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({authorizationCode}),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)
    });
    const outcome=await response.json().catch(()=>null);
    if(!response.ok||outcome?.revoked!==true){
      const reasons=['apple_client_configuration','apple_code_invalid','apple_identity_mismatch','recent_sign_in_required','account_check_failed','revocation_unavailable'];
      throw Error(reasons.includes(outcome?.error)?outcome.error:'revocation_unavailable');
    }
    // Preserve the exact fresh Firebase token whose Apple subject/auth_time
    // was used to issue the revocation receipt. Don't refresh after revoking.
    return token;
  }
}
// Android uses the platform share sheet, not a private or localhost URL.
// iOS sharing uses the same bridge; authentication requires separate admission.
if (androidNative || iosNative || !nativeApp) {
  document.addEventListener('hatri:recipe-open',()=>{
    const header=document.querySelector('#dtray .dt-h');
    if (!header || header.querySelector('[data-native-share]')) return;
    const share=document.createElement('button');
    share.type='button'; share.className='btn sm';share.dataset.nativeShare='1';
    share.textContent=document.documentElement.lang==='hi'?'रेसिपी साझा करें':'Share recipe';share.setAttribute('aria-label',share.textContent);
    share.addEventListener('click',async()=>{
      const text=document.getElementById('dish-title')?.textContent?.trim();
      if(!text)return;
      try {
        const link=window.HatriDiscovery?.recipeUrl(window.openDish?.[0])||'https://hatri.app/';
        const content=text+' — Hatri\n'+link;
        if(nativeApp)await nativeShareBridge().shareHatri({text:content});
        else if(typeof navigator.share==='function')await navigator.share({text:content});
        else {await navigator.clipboard.writeText(content);window.toast?.('Recipe link copied');}
      }
      catch { status('Sharing is unavailable. Please try again.'); }
    });
    header.insertBefore(share,header.querySelector('#dish-detail-close'));
  });
}
if (androidNative) {
  window.HatriNativeBack=()=>{
    const active=document.activeElement?.closest?.('dialog[open]');
    const dialog=active||Array.from(document.querySelectorAll('dialog[open]')).at(-1);
    if(dialog){
      if(typeof dialog.requestClose==='function')dialog.requestClose();
      else if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();
      return true;
    }
    if(/\bsh-(pantry|plan|order)\b/.test(document.body.className)||document.body.dataset.v!=='recipes'){
      window.setView?.('recipes');return true;
    }
    return false;
  };
}
const isClaude = !!(window.claude && window.claude.use);
let auth = null;
let database = null;
let currentUser = null;
let loadedUid = null;
let syncReady = false;
let syncState = null;
let applyingCloud = false;
let saveTimer = null;
let syncMessage = 'Your changes are saved on this device.';
export let functions;

function safeText(value) {
  return typeof value === 'string' ? value : '';
}

function initials(user) {
  const name = safeText(user && user.displayName).trim();
  return (name || safeText(user && user.email) || 'A').split(/\s+/).slice(0, 2)
    .map(part => part[0]).join('').toUpperCase();
}

// Only a confirmed test session can enable the queue. The Worker separately
// enforces the configured test UID. No startup or normal-user D1 calls.
function privateBackupStatus(state){
  if(state!==syncState)return;
  const node=document.getElementById('rr-private-auto-status');
  if(!node)return;
  const queue=state?.privateQueue,active=!!queue&&!queue.stopped;
  const labels={idle:'Automatic backup ready.',queued:'Backup queued.',syncing:'Checking private backup…',matched:'Automatic backup verified.',offline:'Offline. Backup will resume when connected.',retry:'Backup retry queued.',paused:'Backup paused after repeated failures. Stop automatic backup to check manually.',blocked:'Automatic backup blocked. Verify the pilot account.',stopped:'Automatic backup off.'};
  const info=queue?.diagnostics;
  const reasons={revision_conflict:'Concurrent update',verification_failed:'Read-back mismatch',source_changed:'Firebase changed during backup',pilot_unavailable:'Private API unavailable',token_timeout:'Sign-in token request timed out',source_timeout:'Firebase read timed out',worker_timeout:'Cloudflare request timed out',pilot_forbidden:'Account not allowed',unauthorized:'Sign-in expired or invalid',account_changed:'Account changed',source_invalid:'Unsupported saved data',source_missing:'No saved Firebase document',invalid_reply:'Unexpected backup response',network_error:'Connection or service error'};
  const details=[labels[queue?.status]||'Automatic backup off.'];
  if(info?.reason)details.push(reasons[info.reason]||'Backup could not be verified.');
  if(info?.nextAt!=null)details.push('Next attempt: '+new Date(info.nextAt).toLocaleTimeString()+'.');
  if(info?.verifiedAt!=null)details.push('Last verified: '+new Date(info.verifiedAt).toLocaleTimeString()+(info.revision!==null?' · Revision: '+info.revision:'')+'.');
  node.textContent=details.join(' ');
  const auto=document.getElementById('rr-private-auto-toggle');
  if(auto){auto.textContent=active?'Stop automatic backup':'Enable automatic backup (test session)';auto.disabled=!!state?.privateManual||(!active&&!!queue?.running);}
  for(const id of ['rr-private-check','rr-private-copy']){
    const button=document.getElementById(id);
    if(button)button.disabled=active||!!state?.privateManual||!!queue?.running;
  }
}
function privateBackupOptions(state,user,stillCurrent){
  let token;
  return {
    stillCurrent,
    getToken:()=>token||(token=user.getIdToken(true)),
    fetcher:(...args)=>fetch(...args),
    readSource:async()=>{
      const snapshot=await getDocFromServer(doc(database,'users',state.uid,'preferences','app'));
      return snapshot.exists()?snapshot.data():null;
    }
  };
}
function startPrivateBackup(state,user){
  if(!state?.ready||state.backend==='primary'||state!==syncState||auth?.currentUser!==user||user.isAnonymous||state.uid!==user.uid||state.privateManual||state.privateQueue?.running)return;
  state.privateQueue?.stop();
  const queue=HatriPreferences.createPrivateBackupQueue({
    online:()=>navigator.onLine!==false,
    run:()=>HatriPreferences.runPrivatePilot({...privateBackupOptions(state,user,()=>state===syncState&&auth?.currentUser===user&&state.privateQueue===queue&&!queue.stopped),write:true}),
    onStatus:()=>privateBackupStatus(state)
  });
  state.privateQueue=queue;
  queue.request();
}
function notifyPrivateBackup(state){
  if(state===syncState&&auth?.currentUser?.uid===state.uid)state.privateQueue?.request();
}

function renderProfileDrawer() {
  const trigger = document.querySelector('[data-rr-profile-open]');
  const content = document.getElementById('rr-profile-content');
  const signin = document.getElementById('rr-drawer-signin');
  const apple = document.getElementById('rr-drawer-apple');
  const logout = document.getElementById('rr-drawer-logout');
  const saved = document.getElementById('rr-drawer-saved');
  document.getElementById('rr-drawer-auth-diagnostic')?.remove();
  trigger.replaceChildren();
  content.replaceChildren();
  content.hidden = !currentUser;
  signin.hidden = !!currentUser;
  signin.disabled = !auth;
  if (apple) { apple.disabled = !auth || !iosNative; apple.hidden = !!currentUser || !iosNative; }
  logout.hidden = !currentUser;
  if (saved) saved.hidden = !currentUser;

  const deletion=document.getElementById('rr-drawer-delete');
  if(deletion){deletion.hidden=!(currentUser&&syncState?.productionKitchen&&accountDeletionReleased());deletion.disabled=!!syncState?.deletionRunning;deletion.textContent=syncState?.primaryErased?'Finish deleting account':'Delete my account';}
  const guestDeletion=document.getElementById('rr-drawer-guest-delete');
  if(guestDeletion)guestDeletion.hidden=!(auth?.currentUser?.isAnonymous&&(nativeApp?window.HatriNativeCommunityReady===true:document.querySelector('meta[name="hatri-account-deletion"]')?.content==='d1-v1'));
  if (!currentUser) {
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '👤';
    trigger.append(icon);
    return;
  }

  const card = document.createElement('div');
  card.className = 'rr-profile-card';
  if (currentUser.photoURL) {
    const image = document.createElement('img');
    image.src = currentUser.photoURL;
    image.alt = '';
    trigger.append(image);
    card.append(image.cloneNode());
  } else {
    const monogram = initials(currentUser);
    const label = document.createElement('span');
    label.setAttribute('aria-hidden', 'true');
    label.textContent = monogram;
    trigger.append(label);
    const fallback = document.createElement('div');
    fallback.className = 'rr-profile-fallback';
    fallback.textContent = monogram;
    card.append(fallback);
  }
  const identity = document.createElement('div');
  const name = document.createElement('strong');
  name.translate = false;
  name.textContent = safeText(currentUser.displayName) || 'Hatri cook';
  const email = document.createElement('span');
  email.translate = false;
  email.textContent = safeText(currentUser.email);
  identity.append(name, email);
  card.append(identity);
  content.append(card);
  if(document.querySelector('meta[name="hatri-media-backend"][content="r2-v1"]')&&window.HatriLoadReels){
    const blocked=document.createElement('button');blocked.type='button';blocked.className='btn';blocked.textContent='Blocked users';blocked.addEventListener('click',async()=>{try{if(nativeApp&&!window.HatriNativeCommunityReady){window.toast?.('Community is temporarily unavailable.');void window.HatriRefreshCommunity?.();return;}const module=await window.HatriLoadReels();await module.manageBlockedUsers();}catch{window.toast?.('Blocked-user settings unavailable.');}});content.append(blocked);
    const edit=document.createElement('button');edit.type='button';edit.className='btn';edit.textContent=document.documentElement.lang==='hi'?'प्रोफ़ाइल और मेरी तस्वीरें':'Edit profile & my photos';
    edit.addEventListener('click',async()=>{const account=currentUser;try{if(nativeApp&&!window.HatriNativeCommunityReady){document.getElementById('rr-profile-drawer').close();window.setView('reels');void window.HatriRefreshCommunity?.();return;}const module=await window.HatriLoadReels();if(currentUser!==account||auth?.currentUser!==account||!account||account.isAnonymous)return;document.getElementById('rr-profile-drawer').close();window.setView('reels');module.openProfile();}catch{window.toast?.('Could not open profile. Please retry.');}});content.append(edit);
  }
  // Explicit, query-gated migration pilot; no D1-to-UI hydration.
  if (['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(location.origin) &&
      new URLSearchParams(location.search).get('privatePreferencesPilot') === '1' && syncState?.backend!=='primary') {
    const panel=document.createElement('section');
    panel.id='rr-private-preferences-pilot';
    const description=document.createElement('p');
    description.textContent='Test account only. Firebase remains authoritative. Copying sends your saved account preferences to the private D1 pilot.';
    const check=document.createElement('button'), copyButton=document.createElement('button'), result=document.createElement('p');
    const auto=document.createElement('button'), autoStatus=document.createElement('p');
    check.id='rr-private-check';copyButton.id='rr-private-copy';auto.id='rr-private-auto-toggle';
    auto.type='button';auto.className='btn sm';autoStatus.id='rr-private-auto-status';autoStatus.setAttribute('role','status');
    const active=()=>!!syncState?.privateQueue&&!syncState.privateQueue.stopped;
    auto.addEventListener('click',()=>{
      const state=syncState,user=auth?.currentUser;
      if(!state?.ready||state.backend==='primary'||!user||user.isAnonymous||state.uid!==user.uid||state.privateManual)return;
      if(active()){state.privateQueue.stop();return;}
      if(state.privateQueue?.running)return;
      if(!window.confirm('Automatically copy this test account’s saved Firebase preferences to D1 during this tab session? Firebase remains authoritative.'))return;
      startPrivateBackup(state,user);
    });
    check.type=copyButton.type='button';
    check.className=copyButton.className='btn sm';
    check.textContent='Check private backup';
    copyButton.textContent='Copy Firebase preferences to D1';
    result.setAttribute('role','status');
    async function run(write){
      const user=auth?.currentUser,state=syncState;
      if(!user||user.isAnonymous||user!==currentUser||!state?.ready||state.backend==='primary'||state.uid!==user.uid||active()||state.privateManual||state.privateQueue?.running)return;
      if(write&&!window.confirm('Copy this test account’s saved Firebase preferences into its private D1 pilot row? Firebase will not be changed.'))return;
      const stillCurrent=()=>auth?.currentUser===user&&currentUser===user&&syncState===state&&panel.isConnected;
      state.privateManual=true;privateBackupStatus(state);
      result.textContent='Checking saved account preferences…';
      try{
        const outcome=await HatriPreferences.runPrivatePilot({
          ...privateBackupOptions(state,user,stillCurrent),write
        });
        if(!stillCurrent())return;
        const message={matched:'Verified: Firebase and D1 match.',empty:'D1 is empty. Nothing copied.',different:'D1 differs from Firebase. Nothing changed.',source_changed:'Copied snapshot verified, but Firebase changed during the check. Check again.'};
        result.textContent=message[outcome.status]+' Revision: '+outcome.revision;
      }catch(error){
        if(stillCurrent()){
          const messages={source_missing:'No saved Firebase preferences. Save a change in the test kitchen first.',source_invalid:'Saved preferences are not supported by the pilot; nothing was copied from this source.',pilot_forbidden:'This account is not the configured pilot account.',revision_conflict:'Another device changed D1. Check again; no automatic retry.',verification_failed:'D1 read-back did not match. Firebase is unchanged.',account_changed:'Account changed; stop the pilot.',unauthorized:'Sign in again and check.'};
          result.textContent=messages[error.message]||'Pilot unavailable or verification incomplete. Firebase remains unchanged. Check again before copying.';
        }
      }finally{state.privateManual=false;privateBackupStatus(state);}
    }
    check.addEventListener('click',()=>run(false));
    copyButton.addEventListener('click',()=>run(true));
    panel.append(description,check,copyButton,result,auto,autoStatus);
    content.append(panel);privateBackupStatus(syncState);
    if(new URLSearchParams(location.search).get('privatePrimaryRehearsal')==='1'){
      const verifyButton=document.createElement('button'), testButton=document.createElement('button'), eraseButton=document.createElement('button'), output=document.createElement('p');
      verifyButton.type=testButton.type=eraseButton.type='button';verifyButton.className=testButton.className=eraseButton.className='btn sm';
      verifyButton.textContent='Check D1 account and storage (read-only)';
      testButton.textContent='Run isolated D1 storage test';eraseButton.textContent='Erase synthetic rehearsal data';
      output.setAttribute('role','status');
      async function exercise(erase,checkOnly=false){
        const state=syncState,user=auth?.currentUser;
        if(!state?.ready||!user||user.isAnonymous||state.uid!==user.uid||state.rehearsalRunning)return;
        if(erase&&!window.confirm('Erase only the synthetic D1 rehearsal row and block its recreation? Your kitchen and Firebase will not change.'))return;
        state.rehearsalRunning=true;verifyButton.disabled=testButton.disabled=eraseButton.disabled=true;
        output.textContent=checkOnly?'Checking account and storage (read-only)…':'Testing isolated storage…';
        const stillCurrent=()=>syncState===state&&auth?.currentUser===user&&panel.isConnected;
        try{
          const result=await HatriPreferences.runPrimaryRehearsal({getToken:()=>user.getIdToken(true),stillCurrent,fetcher:(...args)=>fetch(...args),erase,checkOnly});
          if(stillCurrent()){
            const labels={empty:'Account verified. D1 rehearsal table is empty. No data changed.',ready:'Account verified. Existing rehearsal row read successfully. No data changed.',deleted:'Synthetic rehearsal erased. Recreation blocked.',matched:'D1 synthetic write and read-back verified.'};
            output.textContent=labels[result.status]+' Revision: '+result.revision;
          }
        }catch(e){
          if(stillCurrent()){
            const messages={
              rehearsal_deleted:'Rehearsal already erased. No recreation allowed.',
              account_check_failed:'Account verification denied.',
              key_missing:'Worker Firebase API key is missing.',
              key_format:'Worker Firebase API key has an invalid format.',
              key_restricted:'Google rejected the API key restrictions.',
              key_invalid:'Google rejected the API key as invalid.',
              api_disabled:'Google account lookup API is disabled or not permitted.',
              lookup_denied:'Google denied the account lookup request.',
              lookup_unavailable:'Google account lookup unavailable or timed out.',
              lookup_response_invalid:'Google account lookup returned an unexpected response.',
              account_missing:'Account was not found.',
              account_mismatch:'Account identity did not match.',
              account_disabled:'Account is disabled.',
              revocation_metadata_missing:'Google omitted the token revocation timestamp. Access remains blocked.',
              revocation_metadata_invalid:'Google returned an invalid revocation timestamp.',
              session_revoked:'Session has been revoked. Sign in again.',
              session_invalid:'Google rejected the current session.',
              recent_sign_in_required:'For erasure, sign out and sign in again first.',
              pilot_forbidden:'This account is not the configured rehearsal account.',
              unauthorized:'Sign-in token could not be verified.',
              rehearsal_disabled:'Worker rehearsal is disabled. Check the existing deployment variables.',
              worker_timeout:'Worker request timed out.',
              token_timeout:'Sign-in token request timed out.',
              invalid_reply:'Unexpected response from the rehearsal endpoint.',
              revision_conflict:'Concurrent change detected. Check again.',
              verification_failed:'Read-back mismatch.'
            };
            output.textContent=(Object.hasOwn(messages,e.message)?messages[e.message]+' ('+e.message+')':'Rehearsal unavailable or incomplete.')+' Existing kitchen is unchanged.';
          }
        }finally{state.rehearsalRunning=false;verifyButton.disabled=testButton.disabled=eraseButton.disabled=false;}
      }
      verifyButton.addEventListener('click',()=>exercise(false,true));testButton.addEventListener('click',()=>exercise(false));eraseButton.addEventListener('click',()=>exercise(true));
      panel.append(verifyButton,testButton,eraseButton,output);
    }
  }
  if(syncState?.backend==='primary'){
    const panel=document.createElement('section'),note=document.createElement('p');
    note.textContent=syncState.primaryErased?'Kitchen data erased.':(syncState.productionKitchen?'D1 kitchen. ':'D1 primary pilot. ')+(syncState.primaryRevision?'Revision '+syncState.primaryRevision+'. ':'')+'Firebase is not a fallback.';
    const refresh=document.createElement('button');refresh.type='button';refresh.className='btn sm';refresh.textContent='Sync / check D1 storage';
    refresh.addEventListener('click',()=>{const state=syncState;if(state?.backend!=='primary')return;state.primaryBlocked=false;state.primaryRetries=0;if(state.ready)void flushPrimary(state,true);else void loadPreferences(state);});
    panel.append(note);
    if(!syncState.primaryErased)panel.append(refresh);
    if(syncState.primaryNeedsSeed&&new URLSearchParams(location.search).get('privatePrimaryPilot')==='1'){
      const seed=document.createElement('button');seed.type='button';seed.className='btn sm';seed.textContent='Initialise D1 from frozen Firebase';
      seed.addEventListener('click',()=>{if(window.confirm('Copy the frozen Firebase kitchen to the new D1 primary row? Existing Firebase and backup data will remain unchanged.'))void seedPrimary(syncState);});
      panel.append(seed);
    }
    if(!syncState.productionKitchen&&new URLSearchParams(location.search).get('privatePrimaryPilot')==='1'){
      const verify=document.createElement('button'),result=document.createElement('p');
      verify.type='button';verify.className='btn sm';verify.textContent='Verify rollback parity (read-only)';
      result.setAttribute('role','status');
      verify.addEventListener('click',async()=>{
        const state=syncState;
        if(state?.backend!=='primary'||!state.primaryRelease||state.loading||state.writing||state.primaryRecoveryRunning)return;
        state.primaryRecoveryRunning=true;verify.disabled=true;
        try{
          const check=await primaryClient(state,true).recoveryCheck(state.primaryEpoch);
          if(!primaryCurrent(state)||!panel.isConnected)return;
          const pending=!state.ready||!HatriPreferences.equal(state.base,localSnapshot())||!state.primaryDurable;
          result.textContent=(check.matches?'Frozen Firebase and closed D1 match.':'Firebase and D1 differ. Keep the Firebase lock.')+' Revision: '+check.revision+'. '+(pending?'Local changes unresolved or not verified.':'No pending edits in this tab.')+' Other devices and operator checks still required.';
        }catch(error){if(primaryCurrent(state)&&panel.isConnected)result.textContent='Rollback parity not verified ('+error.message+'). Keep the Firebase lock.';}
        finally{state.primaryRecoveryRunning=false;verify.disabled=false;}
      });
      panel.append(verify,result);
    }
    content.append(panel);
  }
  // Temporary opt-in diagnostic: never sends a token during normal startup.
  if (currentUser && ['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(location.origin) &&
      new URLSearchParams(location.search).get('authDiagnostic') === '1') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn sm';
    button.textContent = 'Test backend connection';
    const result = document.createElement('p');
    result.setAttribute('role', 'status');
    button.addEventListener('click', async () => {
      const user = auth?.currentUser;
      if (!user || user.isAnonymous || user.uid !== currentUser?.uid) return;
      button.disabled = true;
      result.textContent = 'Testing connection…';
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const token = await user.getIdToken();
        if (auth.currentUser !== user || !button.isConnected) return;
        const response = await fetch('https://hatri-api.kinjangid09.workers.dev/auth/check', {
          method: 'GET', headers: {Authorization: 'Bearer ' + token},
          credentials: 'omit', cache: 'no-store', redirect: 'error', signal: controller.signal
        });
        const data = await response.json();
        if (auth.currentUser === user && button.isConnected)
          result.textContent = response.ok && data.ok === true ? 'Backend authentication passed.' : 'Backend authentication failed.';
      } catch {
        if (auth.currentUser === user && button.isConnected) result.textContent = 'Backend authentication failed.';
      } finally {
        clearTimeout(timer);
        button.disabled = false;
      }
    });
    const container = document.createElement('div');
    container.id = 'rr-drawer-auth-diagnostic';
    container.append(button, result);
    document.getElementById('rr-drawer-status').after(container);
  }
}

function status(message) {
  syncMessage = message;
  const element = document.getElementById('rr-auth-status');
  if (element) element.textContent = message;
  const drawerStatus = document.getElementById('rr-drawer-status');
  if (drawerStatus) drawerStatus.textContent = message;
}

function renderAccount() {
  renderProfileDrawer();
  const account = document.getElementById('acct');
  if (!account) return;
  const oldDescription = account.querySelector('p.sub');
  if (oldDescription) oldDescription.textContent =
    'Your ingredients and shopping list stay on this device until you sign in. Signed-in preferences are also saved to your private cloud account.';
  let panel = document.getElementById('rr-auth-panel');
  if (!panel) {
    panel = document.createElement('section');
    panel.id = 'rr-auth-panel';
    account.prepend(panel);
  }
  const lbl = document.getElementById('acctLbl');
  if (lbl) lbl.textContent = currentUser ? 'Signed in ✓' : 'Account';
  if (isClaude) {
    panel.innerHTML = '';
    return;
  }
  if (!configured) {
    panel.innerHTML = '<h3>🔐 Sign in & sync</h3>' +
      '<p class="note">Google sign-in is ready for Firebase setup. The site owner must add the web-app configuration in <code>auth.js</code> and enable Google Authentication in Firebase Console.</p>';
    return;
  }
  panel.innerHTML =
    '<h3>🔐 ' + (currentUser ? 'Your account' : 'Sign in to save your kitchen') + '</h3>' +
    '<p id="rr-user-identity" class="sub"></p>' +
    '<p class="note" id="rr-auth-status" aria-live="polite"></p>' +
    (!currentUser ? '<button type="button" class="btn" data-rr-auth="google">Continue with Google</button>' + (iosNative?'<button type="button" class="btn" data-rr-auth="apple">Continue with Apple</button>':'') : '') +
    (currentUser ? '<button type="button" class="btn sm" data-rr-auth="logout">Sign out</button>' : '') +
    '<p class="note">Your saved pantry, shopping list, recipe bookmarks, filters and ratings are private to your Google account.</p>';
  const identity = panel.querySelector('#rr-user-identity');
  if (identity && currentUser) {
    identity.translate = false;
    identity.textContent = [safeText(currentUser.displayName),
      safeText(currentUser.email)].filter(Boolean).join(' · ') || 'Signed in';
  }
  status(syncMessage);

}

// The existing account UI also contains the backup-code controls. Keep them intact.
if (typeof window.acctUI === 'function') {
  const oldAccountUi = window.acctUI;
  window.acctUI = function (...args) {
    const value = oldAccountUi.apply(this, args);
    renderAccount();
    return value;
  };
}
renderAccount();

function localSnapshot() {
  const payload = {
    core: window.stateObj(),
    filters: { r: window.RS, o: window.OS, t: window.TS, winter: true },
    choices: {
      sel: window.sel, crs: window.crs,
      sweet: window.wSweet, side: window.wSide, protein: window.wProt,
      occasion: window.occ
    },
    ratings: window.MY || {}
  };
  return JSON.parse(JSON.stringify(payload));
}

function applyCloud(data) {
  if (!data || !data.core) return;
  (window.replaceCoreState || window.applyState)(data.core);
  const flags = value => HatriPreferences.values(value, entry => entry === 1 || entry === true);
  if (data.filters && typeof data.filters === 'object') {
    window.RS = flags(data.filters.r);
    window.OS = flags(data.filters.o);
    window.migrateWinterOccasion(window.OS, data.filters.winter);
    window.TS = flags(data.filters.t);
  }
  const c = data.choices || {};
  const selected = flags(c.sel);
  if (Object.keys(selected).length) window.sel = selected;
  if (typeof c.crs === 'string') window.crs = c.crs;
  if (typeof c.sweet === 'boolean') window.wSweet = c.sweet;
  if (typeof c.side === 'boolean') window.wSide = c.side;
  if (typeof c.protein === 'boolean') window.wProt = c.protein;
  if (typeof c.occasion === 'string') window.occ = c.occasion;
  window.MY = HatriPreferences.values(data.ratings, HatriPreferences.isMap);
  window.syncT();
  window.filterBaseline = null;
  window.saveF();
  window.all();
}

// Schedule against a fixed deadline: repeated renders must never postpone a
// dirty journal indefinitely. The server's five-second write fence remains.
function schedulePrimarySave(state,delay,refresh=false){
  const due=Date.now()+delay;
  // Coalesce a foreground refresh with a queued save, without dropping the
  // read when local changes have since been undone.
  if(refresh)state.primaryRefreshPending=true;
  if(state.primaryScheduledAt&&state.primaryScheduledAt<=due)return;
  clearTimeout(saveTimer);
  state.primaryScheduledAt=due;
  saveTimer=setTimeout(()=>{
    state.primaryScheduledAt=0;
    if(primaryCurrent(state))void flushPrimary(state,!!state.primaryRefreshPending);
  },delay);
}
function queueSave() {
  const state = syncState;
  if (applyingCloud || !state || state.primaryErased || state.deletionRunning || auth.currentUser?.uid !== state.uid) return;
  const payload = localSnapshot();
  if(state.backend==='primary'){
    if(state.ready&&state.primaryRelease){
      if(!persistPrimary(state,payload))return;
      if(!HatriPreferences.equal(state.base,payload)&&!state.writing&&!state.primaryBlocked&&navigator.onLine!==false){
        if(state.productionKitchen)status('D1 changes pending on this device.');
        schedulePrimarySave(state,Math.max(state.productionKitchen?500:5000,state.primaryNextAt-Date.now()));
      }
    }else if(state.primaryRelease&&!state.ready)persistLegacyPending(state,payload);
    return;
  }
  const base = state.ready ? state.base : state.start;
  const dirty = !HatriPreferences.equal(base, payload);
  try {
    if (dirty) {
      const earlier = !state.ready && JSON.parse(localStorage.getItem(state.key) || 'null');
      const journal = earlier?.target
        ? {base:earlier.base, target:HatriPreferences.merge(state.start,payload,earlier.target)}
        : {base,target:payload};
      localStorage.setItem(state.key, JSON.stringify(journal));
    } else if (state.ready) localStorage.removeItem(state.key);
  } catch { /* Account data still lives in the current tab. */ }
  clearTimeout(saveTimer);
  if (dirty && state.ready && !state.writing) saveTimer = setTimeout(() => flushPreferences(state), 500);
}

function restoreCloudView(payload) {
  applyingCloud = true;
  try { applyCloud(payload); }
  finally { applyingCloud = false; }
}

function flushPreferences(state = syncState) {
  if (!state?.ready || syncState !== state || auth.currentUser?.uid !== state.uid) return Promise.resolve();
  if (state.writing) return state.writing;
  if(state.backend==='primary')return flushPrimary(state);
  clearTimeout(saveTimer);
  const payload = localSnapshot();
  if (HatriPreferences.equal(state.base, payload)) return Promise.resolve();
  const ref = doc(database, 'users', state.uid, 'preferences', 'app');
  status('Saving your kitchen…');
  state.writing = runTransaction(database, async transaction => {
    const remote = await transaction.get(ref);
    if (syncState !== state || auth.currentUser?.uid !== state.uid) throw Error('Account changed');
    let merged = payload;
    if (remote.exists()) {
      const { updatedAt, ...latest } = remote.data();
      merged = HatriPreferences.merge(state.base || state.start, payload, latest);
    }
    transaction.set(ref, {...merged, updatedAt:serverTimestamp()});
    return merged;
  }).then(merged => {
    if (syncState !== state || auth.currentUser?.uid !== state.uid) return;
    const next = HatriPreferences.merge(payload, localSnapshot(), merged);
    restoreCloudView(merged);
    state.base = localSnapshot();
    if (!HatriPreferences.equal(next, merged)) restoreCloudView(next);
    status('✓ Saved to your account');
    state.writing = null;
    queueSave();
    notifyPrivateBackup(state);
  }).catch(error => {
    state.writing = null;
    if (syncState !== state) return;
    status('Cloud save pending. Your changes are still on this device.');
    if(error.code==='permission-denied'&&['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(location.origin)&&!state.routeRechecked){
      state.routeRechecked=true;state.ready=false;syncReady=false;
      state.privateQueue?.stop();
      void loadPreferences(state);
    }else if (error.code !== 'permission-denied' && navigator.onLine) {
      saveTimer = setTimeout(() => flushPreferences(state), 30_000);
    }
    console.warn('Hatri sync error', error.code || error.message);
  });
  return state.writing;
}


function primaryCurrent(state){return syncState===state&&auth?.currentUser?.uid===state.uid;}
function primaryClient(state,fresh=false){
  const user=auth?.currentUser;
  return HatriPreferences.createPrimaryClient({getToken:()=>user.getIdToken(fresh),stillCurrent:()=>primaryCurrent(state)&&auth?.currentUser===user&&!!state.primaryRelease,fetcher:(...args)=>fetch(...args),production:!!state.productionKitchen,epoch:state.primaryEpoch,epochBound:state.primaryBoundEpoch===state.primaryEpoch,onEpochBound:()=>{state.primaryBoundEpoch=state.primaryEpoch;}});
}
function persistPrimary(state,target=localSnapshot()){
  if(state.primaryErased)return false;
  try{
    const record={epoch:state.primaryEpoch,revision:state.primaryRevision,base:HatriPreferences.primarySnapshot(state.base),target:HatriPreferences.primarySnapshot(target)};
    (state.primaryStore||localStorage).setItem(state.primaryKey,JSON.stringify(record));
    state.primaryDurable=true;return true;
  }catch{
    state.primaryDurable=false;status('D1 local journal could not be saved. Keep this tab open; cloud writes are paused.');
    return false;
  }
}
function persistLegacyPending(state,payload){
  if(HatriPreferences.equal(state.start,payload))return;
  try{
    const store=state.primaryStore||localStorage;
    const previous=JSON.parse(store.getItem(state.key)||'null');
    const journal=previous?.target?{base:previous.base,target:HatriPreferences.merge(state.start,payload,previous.target)}:{base:state.start,target:payload};
    store.setItem(state.key,JSON.stringify(journal));
  }catch{status('Local changes could not be journaled. Keep this tab open.');}
}
// Private browsing can deny Web Locks or shared storage. Use a tab-scoped
// session journal in that case; never write an unlocked shared journal.
// The Worker still validates account identity and CAS revisions on every write.
function productionSessionStore(key){
  if(typeof sessionStorage==='undefined')throw Error('primary_journal_unavailable');
  const probe=key+':probe';
  sessionStorage.setItem(probe,'1');sessionStorage.removeItem(probe);
  return sessionStorage;
}
async function productionJournal(state,key){
  const scoped=typeof sessionStorage!=='undefined'&&(()=>{try{return sessionStorage.getItem(key+':route')==='1';}catch{return false;}})();
  if(scoped)return {store:productionSessionStore(key),release:async()=>{}};
  let release;
  try{
    release=await HatriPreferences.acquirePrimaryLease(navigator.locks,state.uid);
  }catch(error){
    if(error.message==='primary_tab_busy')throw error;
    if(error.message!=='primary_lock_unsupported'&&!['SecurityError','NotSupportedError','NotAllowedError'].includes(error.name))throw error;
    return {store:productionSessionStore(key),release:async()=>{}};
  }
  try{
    const probe=key+':probe';
    localStorage.setItem(probe,'1');localStorage.removeItem(probe);
    return {store:localStorage,release};
  }catch{
    await release();
    return {store:productionSessionStore(key),release:async()=>{}};
  }
}
async function primaryDiscovery(state){
  if(nativeApp&&!androidNative&&!iosNative)throw Error('native_backend_not_ready');
  if(iosNative)await iosAccountAdmission();
  // Preserve the established emulator/source-fixture behavior. Published
  // production routing never depends on a query parameter.
  if(!['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(location.origin)&&location.origin!=='https://android.hatri.app'&&!iosNative)return {backend:'firebase'};
  if((location.origin==='https://android.hatri.app'||iosNative)&&document.querySelector('meta[name="hatri-kitchen-backend"]')?.content!=='d1-v1')throw Error('native_backend_not_ready');
  const productionKey='hatri-production-kitchen:'+state.uid;
  const productionEpoch='hatri-production-v1';
  let productionKnown=state.productionKitchen===true;
  try{productionKnown=productionKnown||localStorage.getItem(productionKey)!==null||localStorage.getItem(productionKey+':route')==='1';}catch{}
  try{productionKnown=productionKnown||(typeof sessionStorage!=='undefined'&&sessionStorage.getItem(productionKey+':route')==='1');}catch{}
  // Static launch flag is enabled only after the Worker and schema are live.
  // No network discovery or Firebase fallback for opted-in production accounts.
  if(typeof document!=='undefined'&&document.querySelector('meta[name="hatri-kitchen-backend"]')?.content==='d1-v1')productionKnown=true;
  if(!primaryCurrent(state))throw Error('account_changed');
  if(productionKnown){
    state.backend='primary';state.productionKitchen=true;state.primaryKey=productionKey;
    state.primaryEpoch=productionEpoch;window.hatriPrimaryIsolation=true;
    // Keep legacy journals intact; fresh launch never imports old personal data.
    state.key='hatri-production-pending:'+state.uid;
    state.privateQueue?.stop();
    try{if(localStorage.getItem(productionKey+':erased')==='1')throw Error('kitchen_erased');}catch(error){if(error.message==='kitchen_erased')throw error;}
    if(!state.primaryRelease){
      const {store,release}=await productionJournal(state,productionKey);
      if(!primaryCurrent(state)){await release();throw Error('account_changed');}
      state.primaryStore=store;state.primaryRelease=release;
    }
    const store=state.primaryStore||localStorage;
    if(store.getItem(productionKey+':erased')==='1')throw Error('kitchen_erased');
    store.setItem(productionKey+':route','1');
    state.primaryCached=HatriPreferences.parsePrimaryJournal(store.getItem(productionKey));
    if(state.primaryCached&&state.primaryCached.epoch!==productionEpoch)throw Error('primary_route_review');
    return {backend:'primary',epoch:productionEpoch,offline:navigator.onLine===false};
  }
  state.primaryKey='hatri-primary-preferences:'+state.uid;
  let raw=null;
  try{raw=localStorage.getItem(state.primaryKey);}catch{/* Verify server route even when browser storage is unavailable. */}
  if(raw!==null){state.backend='primary';window.hatriPrimaryIsolation=true;}
  const cached=HatriPreferences.parsePrimaryJournal(raw);
  const route=cached&&navigator.onLine===false?{backend:'primary',epoch:cached.epoch,offline:true}:
    await HatriPreferences.primaryRoute({cached,readControl:async()=>{
      const snapshot=await getDocFromServer(doc(database,'users',state.uid,'storageControl','primary'));
      return snapshot.exists()?snapshot.data():null;
    }});
  if(!primaryCurrent(state))throw Error('account_changed');
  if(state.backend==='primary'&&route.backend!=='primary')throw Error('primary_route_review');
  if(route.backend==='primary'){
    state.backend='primary';state.primaryEpoch=route.epoch;window.hatriPrimaryIsolation=true;
    state.privateQueue?.stop();
    if(!state.primaryRelease){
      const release=await HatriPreferences.acquirePrimaryLease(navigator.locks,state.uid);
      if(!primaryCurrent(state)){await release();throw Error('account_changed');}
      state.primaryRelease=release;
    }
    state.primaryCached=HatriPreferences.parsePrimaryJournal(localStorage.getItem(state.primaryKey));
    if(state.primaryCached&&state.primaryCached.epoch!==route.epoch)throw Error('primary_route_review');
  }
  return route;
}
function hydratePrimary(state,row,cached){
  const during=localSnapshot();
  let legacy;
  try{legacy=JSON.parse((state.primaryStore||localStorage).getItem(state.key)||'null');}catch{throw Error('legacy_journal_invalid');}
  let target=HatriPreferences.primarySnapshot(row.preferences);
  if(cached)target=HatriPreferences.merge(cached.base,cached.target,target);
  if(legacy?.target){
    if(!legacy.base)throw Error('legacy_journal_invalid');
    target=HatriPreferences.merge(HatriPreferences.primarySnapshot(legacy.base),HatriPreferences.primarySnapshot(legacy.target),target);
  }
  target=HatriPreferences.primarySnapshot(HatriPreferences.merge(state.start,during,target));
  if(state.guestKitchen)target=HatriPreferences.primarySnapshot(HatriPreferences.importGuestKitchen(target,state.guestKitchen));
  restoreCloudView(row.preferences);
  state.base=localSnapshot();state.primaryRevision=row.revision;state.primaryNextAt=state.primaryJustSeeded?Date.now()+5000:0;
  state.primaryJustSeeded=false;
  restoreCloudView(target);
  if(!persistPrimary(state))throw Error('primary_journal_unavailable');
  // Remove legacy pending edits only after their replacement is durable.
  if(legacy?.target)(state.primaryStore||localStorage).removeItem(state.key);
  state.primaryNeedsSeed=false;
  state.guestKitchen=null;
  syncReady=state.ready=true;
  status(HatriPreferences.equal(state.base,localSnapshot())?'✓ D1 kitchen ready · Revision '+row.revision:'D1 changes pending on this device.');
}
async function loadPrimary(state,route){
  state.serverConfirmed=false;
  const cached=state.primaryCached;
  if(route.offline||navigator.onLine===false){
    if(!cached)throw Error('primary_offline_empty');
    hydratePrimary(state,{revision:cached.revision,preferences:cached.base},cached);
    status('D1 offline. Changes stay on this device until connected.');
    return;
  }
  let row;
  try{row=await primaryClient(state).read(cached?.revision||0);}
  catch(error){
    if(cached&&(['worker_timeout','token_timeout','primary_unavailable','freeze_unverified'].includes(error.message)||error instanceof TypeError)){
      if(!primaryCurrent(state))return;
      hydratePrimary(state,{revision:cached.revision,preferences:cached.base},cached);
      status('D1 unavailable. Changes remain on this device.');return;
    }
    throw error;
  }
  if(!primaryCurrent(state))return;
  if(!row.revision&&state.productionKitchen){
    row=await primaryClient(state).seed();
    if(!primaryCurrent(state))return;
    state.primaryJustSeeded=true;
  }
  if(!row.revision){
    state.primaryNeedsSeed=true;
    status('D1 is not initialised. Keep Firebase frozen; use the explicit pilot initialisation control.');
    return;
  }
  hydratePrimary(state,row,cached);
  state.serverConfirmed=HatriPreferences.equal(state.base,row.preferences);
}
async function seedPrimary(state){
  if(!state||!primaryCurrent(state)||state.backend!=='primary'||!state.primaryRelease||!state.primaryNeedsSeed||state.loading)return;
  state.loading=true;
  try{
    const row=await primaryClient(state,true).seed();
    if(!primaryCurrent(state))return;
    hydratePrimary(state,row,null);
    renderAccount();window.renderResults();window.renderKitchen();window.renderSavedRecipes?.();
  }catch(error){
    if(primaryCurrent(state))status('D1 initialisation not verified ('+error.message+'). Check storage before attempting again.');
  }finally{state.loading=false;}
}
function flushPrimary(state,refresh=false){
  if(!state?.ready||!primaryCurrent(state)||!state.primaryRelease||state.primaryBlocked||state.primaryErased||state.deletionRunning)return Promise.resolve();
  if(state.writing)return state.writing;
  refresh=refresh||!!state.primaryRefreshPending;
  clearTimeout(saveTimer);state.primaryScheduledAt=0;state.primaryRefreshPending=false;
  const payload=localSnapshot();
  if(!persistPrimary(state,payload))return Promise.resolve();
  if(navigator.onLine===false){status('D1 offline. Changes are saved on this device.');return Promise.resolve();}
  if(!refresh&&HatriPreferences.equal(state.base,payload))return Promise.resolve();
  const wait=state.primaryNextAt-Date.now();
  if(wait>0){schedulePrimarySave(state,wait,refresh);return Promise.resolve();}
  state.primaryNextAt=Date.now()+5000;
  status('Synchronising your D1 kitchen…');
  state.writing=(async()=>{
    try{
      const confirmed=state.serverConfirmed===true&&!refresh;
      state.serverConfirmed=false;
      const result=await primaryClient(state).sync({base:state.base,target:payload,revision:state.primaryRevision,confirmed});
      if(!primaryCurrent(state))return;
      const during=localSnapshot();
      restoreCloudView(result.preferences);state.base=localSnapshot();state.primaryRevision=result.revision;
      state.serverConfirmed=HatriPreferences.equal(state.base,result.preferences);
      const pending=HatriPreferences.merge(payload,during,state.base);
      if(!HatriPreferences.equal(pending,state.base))restoreCloudView(pending);
      state.primaryRetries=0;
      if(persistPrimary(state)){
        status('✓ Saved to D1 · Revision '+result.revision);
        if(!HatriPreferences.equal(state.base,localSnapshot()))status('D1 changes pending on this device.');
      }
    }catch(error){
      if(!primaryCurrent(state))return;
      if(state.productionKitchen&&error.message==='kitchen_erased'){markProductionErased(state);return;}
      status('D1 sync pending ('+error.message+'). Changes remain on this device.');
      const retryable=['revision_conflict','write_paced','worker_timeout','token_timeout','primary_unavailable','freeze_unverified'].includes(error.message)||error instanceof TypeError;
      if(retryable&&navigator.onLine!==false&&(state.primaryRetries=(state.primaryRetries||0)+1)<=2){
        const retryDelay=state.productionKitchen&&error.message==='write_paced'?5000:30_000;
        state.primaryNextAt=Date.now()+retryDelay;
        schedulePrimarySave(state,retryDelay,true);
      }else state.primaryBlocked=true;
      return;
    }finally{state.writing=null;}
    if(primaryCurrent(state)&&state.primaryDurable&&!HatriPreferences.equal(state.base,localSnapshot()))queueSave();
  })();
  return state.writing;
}
function releasePrimary(state){
  if(!state?.primaryRelease)return Promise.resolve();
  const release=state.primaryRelease;
  state.primaryRelease=null;state.primaryScheduledAt=0;
  // Let a started save settle before the lock is relinquished. Return the
  // actual manager completion so callers/tests can safely await handoff.
  const completion=state.writing?Promise.resolve(state.writing).then(release,release):release();
  return completion.catch(()=>{console.warn('Hatri primary lease release failed');});
}
function resumePrimary(){
  const state=syncState;
  if(!state||state.backend!=='primary'||state.primaryBlocked||navigator.onLine===false)return;
  if(!state.ready){void loadPreferences(state);return;}
  // Do not discard a focus/visibility refresh inside the write cooldown.
  // flushPrimary schedules the trailing read at the existing deadline.
  // Duplicate focus and visibility events share that same timer.
  if(state.productionKitchen&&state.primaryNextAt>Date.now()){
    schedulePrimarySave(state,state.primaryNextAt-Date.now(),true);
    return;
  }
  if(Date.now()>=state.primaryNextAt)void flushPrimary(state,true);
}

async function loadPreferences(state) {
  if (state.loading || state.primaryErased || state.deletionRunning || syncState !== state) return;
  state.loading = true;
  try {
    const route=await primaryDiscovery(state);
    if(!primaryCurrent(state))return;
    state.backend=route.backend;
    if(route.backend==='primary'){
      await loadPrimary(state,route);
      if(!primaryCurrent(state))return;
      window.renderResults();window.renderKitchen();window.renderSavedRecipes?.();renderAccount();
      if(state.ready)queueSave();
      return;
    }
    const ref = doc(database, 'users', state.uid, 'preferences', 'app');
    const snapshot = await getDoc(ref);
    if (syncState !== state || auth.currentUser?.uid !== state.uid) return;
    if (snapshot.exists()) {
      const duringLoad = localSnapshot();
      let journal;
      try { journal = JSON.parse(localStorage.getItem(state.key) || 'null'); } catch {}
      restoreCloudView(snapshot.data());
      state.base = localSnapshot();
      const recovered = journal?.target ? HatriPreferences.merge(journal.base || state.start, journal.target, state.base) : state.base;
      let merged = HatriPreferences.merge(state.start, duringLoad, recovered);
      if(state.guestKitchen)merged=HatriPreferences.importGuestKitchen(merged,state.guestKitchen);
      if (!HatriPreferences.equal(merged, state.base)) restoreCloudView(merged);
      status('✓ Your saved kitchen is ready');
    } else {
      status('Creating your private kitchen…');
    }
    state.guestKitchen=null;
    syncReady = state.ready = true;
    window.renderResults();
    window.renderKitchen();
    window.renderSavedRecipes?.();
    renderAccount();
  } catch (error) {
    if (syncState !== state) return;
    syncReady = false;
    if(state.productionKitchen&&error.message==='kitchen_erased'){markProductionErased(state);return;}
    if(state.backend==='primary'){
      const messages={primary_tab_busy:'D1 is active in another tab. Close it and refresh before editing.',primary_lock_unsupported:'This browser cannot safely share the D1 pilot journal.',primary_route_review:'D1 route changed. Recovery review required; no Firebase fallback.',primary_journal_invalid:'D1 journal needs recovery. Do not clear browser storage.',primary_journal_unavailable:'D1 local journal unavailable. Keep this tab open.'};
      status(messages[error.message]||'D1 load pending ('+error.message+'). No Firebase fallback.');
      renderAccount();
    }else status('Cloud load pending. Your changes are still on this device.');
    console.warn('Hatri account load failed', error.code || error.message);
  } finally { state.loading = false; }
}

window.addEventListener('online', () => {
  if (syncState && !syncState.ready) loadPreferences(syncState);
  else if(syncState?.backend==='primary')void flushPrimary(syncState,true);
  else flushPreferences();
  syncState?.privateQueue?.wake();
  void refreshAndroidDeletion();
});
window.addEventListener('focus',()=>syncState?.privateQueue?.resume());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncState?.privateQueue?.resume();});
window.addEventListener('focus',resumePrimary);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){resumePrimary();void checkAppleCredential();void refreshAndroidDeletion();}});
// The in-place pantry opens without navigation or a window focus event.
// Refresh only on a genuine open, at most once per 30 seconds for clean
// kitchens; dirty edits still go through the ordinary five-second fence.
document.addEventListener('toggle',event=>{
  const state=syncState;
  if(event.target?.id!=='homePantryExplorer'||!event.target.open||!state?.productionKitchen||state.primaryErased||state.deletionRunning)return;
  if(state.ready&&HatriPreferences.equal(state.base,localSnapshot())&&Date.now()-(state.primaryPantryRefreshAt||0)<30000)return;
  state.primaryPantryRefreshAt=Date.now();
  resumePrimary();
},true);

// Existing recipe, filter and pantry handlers use these functions already.
for (const fn of ['save', 'saveF', 'renderResults']) {
  if (typeof window[fn] !== 'function') continue;
  const original = window[fn];
  window[fn] = function (...args) {
    const result = original.apply(this, args);
    queueSave();
    return result;
  };
}

// Save recipe ratings on the static site too; Claude keeps its own mechanism.
if (!isClaude && typeof window.saveMy === 'function') {
  window.saveMy = async function (slug, patch) {
    if (!currentUser || !syncReady) throw Error('Please sign in and wait for sync');
    window.MY[slug] = { ...(window.MY[slug] || {}), ...patch, at: Date.now() };
    queueSave();
    window.renderResults();
    window.renderKitchen();
  };
}

function clearPreviousAccount() {
  // Prevent the next person using this browser from seeing the previous account's data.
  window.have = {};
  window.cart = {};
  window.cartMeals = [];
  window.tableSelections = [];
  window.savedRecipes = {};
  window.cuis = {};
  (window.CUIS || []).forEach(name => { window.cuis[name] = 1; });
  window.app = {};
  window.nonveg = false;
  window.hostel = false;
  window.sel = { meal: 1 };
  window.crs = 'meal';
  window.wSweet = true;
  window.wSide = true;
  window.wProt = false;
  window.occ = 'All';
  window.tmax = 0;
  window.MY = {};
  window.ME = null;
  window.RS = {};
  window.OS = {};
  window.TS = {};
  window.preferenceOwner = null;
  window.coreBaseline = null;
  window.filterBaseline = null;
  window.defaults();
  window.syncT();
  for (const id of ['rq','q','bkText']) {
    const field = document.getElementById(id);
    if (field) field.value = '';
  }
  const recipe = document.getElementById('dtray');
  if (recipe?.open) recipe.close();
  try {
    localStorage.removeItem(window.LS);
    localStorage.removeItem('rr-filters-v2');
  } catch (error) { /* Local storage may be disabled. */ }
  window.all();
}

// The release flag stays absent until every user-owned backend is covered by
// account deletion. Kitchen-only erasure is not full account deletion.
function productionActivityReleased(){
  if(typeof iosNative!=='undefined'&&iosNative)return iosAccountReady&&document.querySelector('meta[name="hatri-activity-backend"]')?.content==='d1-v1';
  return (['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(location.origin)||location.origin==='https://android.hatri.app')&&document.querySelector('meta[name="hatri-activity-backend"]')?.content==='d1-v1';
}
const lastActivityEvent=new WeakMap();
async function sendProductionActivity(uid,body){
  const user=auth?.currentUser;
  if(!user||user.uid!==uid||user.isAnonymous||syncState?.primaryErased||syncState?.deletionRunning)throw Error('account_changed');
  if(body.action==='event'){
    const now=Date.now();
    const last=lastActivityEvent.get(user);
    if(now>=last&&now-last<150)return {accepted:false};
    lastActivityEvent.set(user,now);
  }
  const current=()=>auth?.currentUser===user&&!syncState?.primaryErased&&!syncState?.deletionRunning;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
    const token=await user.getIdToken();
    if(!current()||controller.signal.aborted)throw Error('account_changed');
    const response=await fetch('https://hatri-api.kinjangid09.workers.dev/private/activity',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
    if(!current())throw Error('account_changed');
    if(response.status===429&&body.action==='event')throw Object.assign(Error('activity_daily_budget'),{code:'activity_daily_budget'});
    if(!response.ok)throw Error('activity_unavailable');
    const result=await response.json();
    if(!current()||(body.action==='consent'?result?.enabled!==body.enabled:typeof result?.accepted!=='boolean'))throw Error('activity_unverified');
    return result;
  }finally{clearTimeout(timer);controller.abort();}
}
function accountDeletionReleased(){
  if(iosNative)return iosAccountReady;
  if(androidNative)return androidDeletionReady;
  return (['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(location.origin))&&document.querySelector('meta[name="hatri-account-deletion"]')?.content==='d1-v1';
}
function markProductionErased(state){
  if(!primaryCurrent(state)||!state.productionKitchen)return;
  state.primaryErased=true;state.primaryBlocked=true;state.ready=false;syncReady=false;
  state.primaryCached=null;state.base=null;state.start=null;state.primaryNeedsSeed=false;
  clearTimeout(saveTimer);
  state.privateQueue?.stop();
  const key='hatri-production-kitchen:'+state.uid;
  // Preserve a small terminal route marker, not personal kitchen contents.
  try{localStorage.setItem(key+':route','1');localStorage.setItem(key+':erased','1');}catch{}
  for(const name of [key,state.key,'hatri-pending-preferences:'+state.uid,'hatri-primary-preferences:'+state.uid,'hatri-activity-sharing:'+state.uid]){
    if(name)try{localStorage.removeItem(name);}catch{}
  }
  // Session-scoped journals must also be retired on verified account erasure.
  try{
    if(typeof sessionStorage!=='undefined'){
      sessionStorage.setItem(key+':route','1');sessionStorage.setItem(key+':erased','1');
      sessionStorage.removeItem(key);sessionStorage.removeItem(state.key);
    }
  }catch{}
  clearPreviousAccount();
  status('Kitchen data erased.');renderAccount();window.renderSavedRecipes?.();
}
async function deleteProductionAccount(state){
  const user=auth?.currentUser;
  if(!state?.productionKitchen||!primaryCurrent(state)||!user||user.isAnonymous||!accountDeletionReleased()||state.deletionRunning)return;
  if(state.loading){status('Wait for account loading to finish.');return;}
  if(!window.confirm('Permanently delete your Hatri account and saved data? This cannot be undone.'))return;
  state.deletionRunning=true;clearTimeout(saveTimer);
  renderAccount();
  const stillCurrent=()=>primaryCurrent(state)&&auth?.currentUser===user;
  try{
    // Finish any already-started write. No new writes may start during deletion.
    if(state.writing)await state.writing;
    if(!stillCurrent())return;
    let deletionToken;
    if(typeof iosNative!=='undefined'&&iosNative)deletionToken=await iosPrepareDeletion(user,stillCurrent);
    else if(typeof androidNative!=='undefined'&&androidNative)await androidPrepareDeletion(user,stillCurrent);
    if(!stillCurrent())return;
    const client=HatriPreferences.createPrimaryClient({production:true,getToken:()=>deletionToken||user.getIdToken(true),stillCurrent,fetcher:(...args)=>fetch(...args)});
    await client.erase();
    if(!stillCurrent())return;
    markProductionErased(state);
    if(!stillCurrent())return;
    // Firebase identity is removed only after verified data erasure. If this
    // fails, the user can retry the idempotent operation after fresh sign-in.
    await user.delete();
  }catch(error){
    if(stillCurrent()){
      const recent=error.message==='recent_sign_in_required'||error.code==='auth/requires-recent-login';
      const appleErrors={
        apple_revocation_required:'Use Hatri on iOS to revoke your Apple sign-in and finish deletion.',
        apple_client_configuration:'Apple account deletion is not configured correctly. Contact Hatri support.',
        apple_code_invalid:'Apple could not accept the authorization. Try deleting again to obtain a fresh code.',
        apple_identity_mismatch:'The Apple account did not match your Hatri account. Try again with the original Apple ID.',
        account_check_failed:'Your account could not be verified. Sign in again and retry.',
        revocation_unavailable:'Apple authorization revocation was not confirmed. Retry account deletion.'
      };
      status(appleErrors[error.message]||(recent?'Sign out and sign in again to finish deleting your account.':'Account deletion not confirmed. Retry when connected.'));
    }
  }finally{
    state.deletionRunning=false;
    if(stillCurrent())renderAccount();
  }
}

function humanError(error, provider) {
  const code = error && error.code;
  if (code === 'auth/operation-not-allowed') {
    return provider === 'apple'
      ? 'Apple sign-in is not enabled yet. Use Google or continue as a guest.'
      : 'This sign-in method is not enabled yet. Continue as a guest.';
  }
  const known = {
    'native/ios-not-configured': 'iOS sign-in is not configured yet. Continue as a guest.',
    'native/ios-not-ready': 'iOS account sync is not available yet. Continue as a guest.',
    'native/not-configured': 'Android sign-in is not configured yet. Continue as a guest.',
    'native/not-ready': 'Android account sync and deletion are not available yet. Continue as a guest.',
    'native/cancelled': 'Sign-in was cancelled. Please try again.',
    'native/unavailable': 'Google sign-in is unavailable. Please try again.',
    'auth/account-exists-with-different-credential': 'This account is already registered with another sign-in method.',
    'auth/popup-blocked': 'Allow pop-ups for Hatri, then try again.',
    'auth/web-storage-unsupported': 'Sign-in needs browser storage. Try opening Hatri in a regular browser tab.',
    'auth/popup-closed-by-user': 'Sign-in was cancelled. Please try again.',
    'auth/unauthorized-domain': 'This website must be added to Firebase Authorized domains.',
    'permission-denied': 'Cloud database permission denied. Ask the site owner to publish the Firestore rules.'
  };
  return known[code] || (code ? 'Sign-in failed (' + code + ').' : safeText(error.message) || 'Something went wrong. Please try again.');
}

document.addEventListener('click', async event => {
  const button = event.target.closest && event.target.closest('[data-rr-auth]');
  if (!button || !auth) return;
  event.preventDefault();
  const action = button.dataset.rrAuth;
  if(action==='apple'&&!iosNative)return; // iOS native only, including synthetic/stale actions.
  const welcomeButton=button.id==='hatriWelcomeGoogle'||button.id==='hatriWelcomeApple';
  const signInAction=action==='google'||action==='apple';
  if(signInAction&&!currentUser&&!window.preferenceOwner&&window.HatriWelcome?.wasGuest())guestUpgradePending=true;
  if(welcomeButton){
    if(button.disabled)return;
    window.HatriWelcome?.pending(true);
  }
  try {
    if (action === 'delete') {
      await deleteProductionAccount(syncState);
    } else if(action==='delete-guest'){
      const guest=auth.currentUser;
      if(!guest?.isAnonymous||!window.confirm('Delete your guest reactions and anonymous account?'))return;
      const token=await guest.getIdToken(true);
      if(auth.currentUser!==guest)return;
      const result=await fetch('https://hatri-api.kinjangid09.workers.dev/private/kitchen',{method:'DELETE',headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
      if(!result.ok||(await result.json()).erased!==true)throw Error('Guest data deletion not confirmed. Try again.');
      if(auth.currentUser===guest)await guest.delete();
    } else if (action === 'google') {
      if (nativeApp) {
        if (nativeSignInPending) return;
        nativeSignInPending = true;
        button.disabled = true;
        try { if(iosNative)await iosNativeSignIn('google');else await nativeGoogleSignIn(); }
        finally { nativeSignInPending=false; button.disabled=false; }
      } else await signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver);
    } else if (action === 'apple') {
      if(auth.currentUser&&!auth.currentUser.isAnonymous)return;
      if(nativeSignInPending)return;
      nativeSignInPending=true;button.disabled=true;
      try{await iosNativeSignIn('apple');}finally{nativeSignInPending=false;button.disabled=false;}
    } else if (action === 'logout') {
      // Stop scheduling before sign-out, even if Firebase is slow.
      syncState?.privateQueue?.stop();
      let deadline;
      await Promise.race([flushPreferences(), new Promise(resolve => { deadline = setTimeout(resolve, 4000); })]);
      clearTimeout(deadline);
      await signOut(auth);
      if (androidNative) {communityTermsUser=null;androidDeletionReady=false;await nativeBridge()?.clearGoogleSession().catch(()=>{});}
      if(iosNative){communityTermsUser=null;iosAccountReady=false;await iosAuthBridge()?.clearGoogleSession().catch(()=>{});}
    }
  } catch (error) {
    if(signInAction)guestUpgradePending=false;
    const message=humanError(error, action);
    status(message);
    if(welcomeButton)window.HatriWelcome?.error(message);
  } finally {
    if(welcomeButton)window.HatriWelcome?.pending(false);
  }
});

if (!isClaude && configured) {
  try {
    const app = initializeApp(FIREBASE_CONFIG);
    const siteKey = document.querySelector('meta[name="hatri-app-check"]')?.content;
    if (siteKey) {
      const {initializeAppCheck, ReCaptchaEnterpriseProvider} = await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js');
      initializeAppCheck(app, {provider:new ReCaptchaEnterpriseProvider(siteKey),isTokenAutoRefreshEnabled:true});
    }
    // Do not install the popup resolver during boot: on mobile Chromium it
    // eagerly loads Google's iframe script, even for an offline guest.
    // Supply the resolver only when the cook explicitly requests Google login.
    auth = initializeAuth(app, {persistence: browserLocalPersistence});
    database = getFirestore(app);
    functions = getFunctions(app);
    if (location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname)) {
      connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
      connectFirestoreEmulator(database, location.hostname, 8080);
      connectFunctionsEmulator(functions, location.hostname, 5001);
    }
    const activity = createActivityTracker(async (uid, clientId, event) => {
      if (auth.currentUser?.uid !== uid) return;
      if (productionActivityReleased()) return sendProductionActivity(uid,{action:'event',...event,clientId});
      await httpsCallable(functions, 'recordActivity')({...event,clientId});
    }, async (uid, clientId, enabled) => {
      if (auth.currentUser?.uid !== uid) return;
      if (productionActivityReleased()) return sendProductionActivity(uid,{action:'consent',clientId,enabled});
      await setDoc(doc(database, 'users', uid, 'activityConsent', clientId), {enabled,updatedAt:serverTimestamp()});
    });
    await setPersistence(auth, browserLocalPersistence);
    onAuthStateChanged(auth, async firebaseUser => {
      // Anonymous accounts identify guest likes only. They must not turn a
      // visitor into a signed-in cook or sync/replace their local kitchen.
      const newUser = firebaseUser?.isAnonymous ? null : firebaseUser;
      const importGuestKitchen=!!newUser&&guestUpgradePending&&!loadedUid&&!window.preferenceOwner;
      if(newUser)guestUpgradePending=false;
      window.HatriWelcome?.authReady(!!newUser,iosNative);
      if(newUser)void checkAppleCredential();
      activity.setUser(newUser?.uid ?? null);
      // Refreshing the same user must not overwrite in-progress local edits.
      if (newUser && loadedUid === newUser.uid && syncReady) {
        currentUser = newUser;
        renderAccount();
        window.renderSavedRecipes?.();
        return;
      }
      clearTimeout(saveTimer);
      const previous = loadedUid || window.preferenceOwner;
      syncReady = false;
      const previousWasPrimary=syncState?.backend==='primary';
      releasePrimary(syncState);
      syncState?.privateQueue?.stop();
      syncState = null;
      window.hatriPrimaryIsolation=false;
      currentUser = newUser;
      if (!newUser && previous) document.getElementById('rr-profile-drawer').close();
      loadedUid = newUser ? newUser.uid : null;
      if (previous && previous !== loadedUid) {
        if(!previousWasPrimary)try { localStorage.removeItem('hatri-pending-preferences:' + previous); } catch {}
        clearPreviousAccount();
      }
      if (!newUser) {
        status('Sign in to sync your saved kitchen.');
        renderAccount();
        window.renderSavedRecipes?.();
        return;
      }
      window.ME = newUser.uid;
      window.preferenceOwner = newUser.uid;
      status('Loading your saved kitchen…');
      renderAccount();
      window.renderSavedRecipes?.();
      const uid = newUser.uid;
      const start = localSnapshot();
      const state = syncState = {uid, start, base:null, ready:false, guestKitchen:importGuestKitchen?start.core:null, key:'hatri-pending-preferences:' + uid};
      await loadPreferences(state);
      if(auth.currentUser===newUser)void refreshAndroidDeletion();
    });
  } catch (error) {
    window.HatriWelcome?.authUnavailable();
    status('Account setup error. Please check your Firebase configuration.');
    console.warn('Hatri Firebase setup failed', error.code || error.message);
  }
}
