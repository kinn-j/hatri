/* Public, bilingual recipe discussions. Keep user text as textContent. */
import './auth.js';
import {getApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,onAuthStateChanged,signInAnonymously} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore,collection,doc,addDoc,setDoc,deleteDoc,getDoc,updateDoc,
  getCountFromServer,onSnapshot,query,orderBy,limit,serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const app=getApp(),auth=getAuth(app),db=getFirestore(app);
let viewer=null;
const active=new Map();
const STRINGS={
  en:{
    title:'Comments',sortLabel:'Sort comments',newest:'Newest first',oldest:'Oldest first',post:'Post',reply:'Reply',
    replies:'Replies',hideReplies:'Hide replies',more:'Show more comments',moreReplies:'Show more replies',retryReplies:'Retry replies',
    empty:'No comments yet. Start the conversation!',emptyReplies:'No replies yet.',
    signIn:'Sign in with Google',signInHint:'Sign in with Google to comment or reply. Anyone can read and like.',
    publicHint:'Your name, photo and message will be public.',write:'Join the conversation…',
    writeReply:'Write a reply…',edit:'Edit',save:'Save',cancel:'Cancel',remove:'Delete',
    confirmDelete:'Delete this comment and all its replies? This cannot be undone.',
    confirmDeleteReply:'Delete your reply? This cannot be undone.',deleted:'This message was deleted.',
    edited:'edited',report:'Report',reportReason:'Why are you reporting this?',
    spam:'Spam',harassment:'Harassment',inappropriate:'Inappropriate content',other:'Other',
    sendReport:'Send report',reported:'Reported',reportThanks:'Report submitted for review.',
    alreadyReported:'You have already reported this message.',posted:'Message published.',
    saved:'Message updated.',removed:'Message deleted.',
    needSignIn:'Please sign in with Google first.',loadError:'Comments could not load. Check your connection or database rules.',
    guestLikesUnavailable:'Guest likes are not enabled yet. Ask the site owner to enable Anonymous Authentication.',
    replyError:'Replies could not load. Check your connection and try again.',
    replyPermission:'Replies are unavailable because Firestore denied access. The site owner must publish the current comment rules.',
    replyPostPermission:'Reply not posted. The site owner must check the published Firestore comment rules.',
    actionError:'Action failed. Check your connection or Firestore permissions.',
    remaining:'characters remaining',like:'Like',unlike:'Unlike',replyTo:'Reply to'
  },
  hi:{
    title:'टिप्पणियाँ',sortLabel:'टिप्पणियाँ क्रमबद्ध करें',newest:'नई पहले',oldest:'पुरानी पहले',post:'पोस्ट करें',reply:'जवाब दें',
    replies:'जवाब',hideReplies:'जवाब छिपाएँ',more:'और टिप्पणियाँ दिखाएँ',moreReplies:'और जवाब दिखाएँ',retryReplies:'जवाब फिर से खोलें',
    empty:'अभी कोई टिप्पणी नहीं है। पहली टिप्पणी लिखें!',emptyReplies:'अभी कोई जवाब नहीं है।',
    signIn:'Google से साइन इन करें',signInHint:'टिप्पणी या जवाब देने के लिए Google से साइन इन करें। कोई भी पढ़ और लाइक कर सकता है।',
    publicHint:'आपका नाम, फ़ोटो और संदेश सभी को दिखाई देंगे।',write:'अपनी टिप्पणी लिखें…',
    writeReply:'अपना जवाब लिखें…',edit:'संपादित करें',save:'सहेजें',cancel:'रद्द करें',remove:'हटाएँ',
    confirmDelete:'यह टिप्पणी और इसके सभी जवाब हटाएँ? इन्हें वापस नहीं लाया जा सकेगा।',
    confirmDeleteReply:'अपना जवाब हटाएँ? इसे वापस नहीं लाया जा सकेगा।',deleted:'यह संदेश हटा दिया गया है।',
    edited:'संपादित',report:'रिपोर्ट करें',reportReason:'आप इसकी रिपोर्ट क्यों कर रहे हैं?',
    spam:'स्पैम',harassment:'परेशान करना',inappropriate:'अनुचित सामग्री',other:'अन्य',
    sendReport:'रिपोर्ट भेजें',reported:'रिपोर्ट की गई',reportThanks:'रिपोर्ट समीक्षा के लिए भेज दी गई है।',
    alreadyReported:'आप पहले ही इसकी रिपोर्ट कर चुके हैं।',posted:'संदेश प्रकाशित हो गया।',
    saved:'संदेश अपडेट हो गया।',removed:'संदेश हटा दिया गया।',
    needSignIn:'पहले Google से साइन इन करें।',loadError:'टिप्पणियाँ नहीं खुलीं। इंटरनेट या डेटाबेस अनुमति जाँचें।',
    guestLikesUnavailable:'मेहमान लाइक अभी चालू नहीं हैं। साइट मालिक को Anonymous Authentication चालू करना होगा।',
    replyError:'जवाब नहीं खुले। इंटरनेट जाँचें और फिर कोशिश करें।',
    replyPermission:'Firestore ने जवाब देखने की अनुमति नहीं दी। साइट मालिक को नए टिप्पणी नियम प्रकाशित करने होंगे।',
    replyPostPermission:'जवाब पोस्ट नहीं हुआ। साइट मालिक को प्रकाशित Firestore टिप्पणी नियम जाँचने होंगे।',
    actionError:'काम पूरा नहीं हुआ। इंटरनेट या Firestore अनुमति जाँचें।',
    remaining:'अक्षर बाकी',like:'लाइक करें',unlike:'लाइक हटाएँ',replyTo:'जवाब दें'
  }
};
function t(key){return STRINGS[document.documentElement.lang==='hi'?'hi':'en'][key];}
function el(tag,cls,content){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(content!==undefined)node.textContent=content;
  return node;
}
function button(label,cls,action){
  const node=el('button',cls,label);node.type='button';node.onclick=action;return node;
}
function avatar(data){
  const address=String(data.photo||'');
  try{
    const url=new URL(address);
    if(url.protocol==='https:' && (url.hostname==='googleusercontent.com' || url.hostname.endsWith('.googleusercontent.com'))){
      const picture=el('img','dish-comment-avatar');picture.src=url.href;
      picture.alt='';picture.referrerPolicy='no-referrer';picture.loading='lazy';return picture;
    }
  }catch{}
  return el('span','dish-comment-avatar dish-comment-initial',(data.name||'H')[0].toUpperCase());
}
function age(value){
  if(!value?.toDate)return '';
  const minutes=Math.max(0,Math.floor((Date.now()-value.toDate().getTime())/60000));
  return minutes<1?'now':minutes<60?minutes+'m':minutes<1440?Math.floor(minutes/60)+'h':Math.floor(minutes/1440)+'d';
}
const style=el('style');
style.textContent=[
  '.dish-comments{margin:22px 0 8px;padding:16px 0;border-top:1px solid #9995;color:inherit}',
  '.dish-comment-heading{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;align-items:center}',
  '.dish-comments h3{margin:0 0 12px;font-size:20px}.dish-comment-sort{font:inherit;font-size:13px;padding:7px;border-radius:10px;color:inherit;background:transparent}',
  '.dish-comment-list{max-height:440px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:3px}',
  '.dish-comment{display:flex;gap:10px;align-items:flex-start;margin:0 0 16px;min-height:52px}',
  '.dish-comment-avatar{width:38px;height:38px;flex:0 0 38px;border-radius:50%;object-fit:cover;background:#d7ece1}',
  '.dish-comment-initial{display:grid;place-items:center;color:#19623e;font-weight:700}',
  '.dish-comment-body{flex:1;min-width:0;font-size:14px;overflow-wrap:anywhere}',
  '.dish-comment-body strong{margin-right:8px}.dish-comment-time{opacity:.65;font-size:12px}',
  '.dish-comment-text{white-space:pre-wrap;margin:4px 0 0;line-height:1.5}',
  '.dish-comment-actions{display:flex;align-items:center;flex-wrap:wrap;gap:3px;margin-top:5px}',
  '.dish-comment-actions button{border:0;background:transparent;color:inherit;cursor:pointer;min-height:40px;padding:7px 9px;border-radius:9px;font:inherit;font-size:12px}',
  '.dish-comment-actions button:hover,.dish-comment-actions button:focus-visible{background:#849b8b22}',
  '.dish-comment-actions .dish-comment-like{display:inline-flex;align-items:center;gap:4px;font-size:12px;line-height:1.2}',
  '.dish-comment-actions .dish-comment-like[aria-pressed=true]{color:#d52e60;font-weight:700}',
  '.dish-comment-like span{font-size:inherit;padding:0}',
  '.dish-comment-replies{margin:8px 0 0 7px;padding-left:12px;border-left:2px solid #81bca488}',
  '.dish-comment-replies .dish-comment-avatar{width:30px;height:30px;flex-basis:30px}',
  '.dish-comment-compose{display:flex;flex-direction:column;align-items:stretch;gap:6px;margin:10px 0}',
  '.dish-comment-compose textarea,.dish-comment-edit textarea{width:100%;box-sizing:border-box;border:1px solid #99a8a0;border-radius:12px;padding:10px;background:transparent;color:inherit;font:inherit;font-size:14px;resize:vertical;min-height:64px}',
  '.dish-comment-compose-actions,.dish-comment-edit-actions{display:flex;justify-content:flex-end;gap:8px;align-items:center}',
  '.dish-comment-compose button,.dish-comment-edit button,.dish-comment-more,.dish-comment-report button{border:0;border-radius:22px;padding:9px 14px;cursor:pointer;font:inherit;font-size:13px}',
  '.dish-comment-compose button[type=submit],.dish-comment-edit button[type=submit],.dish-comment-report button[type=submit],.dish-comment-more{background:#208457;color:white}',
  '.dish-comment-compose button:disabled,.dish-comment-edit button:disabled{opacity:.5;cursor:default}',
  '.dish-comment-hint,.dish-comment-count{font-size:12px;opacity:.78}',
  '.dish-comment-report{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:7px}',
  '.dish-comment-report select{font:inherit;font-size:13px;padding:7px;background:transparent;color:inherit}',
  '.dish-comment-signin{align-self:flex-start;background:transparent;color:inherit;border:1px solid #208457;border-radius:20px;padding:9px 13px;cursor:pointer}',
  '.dish-comment-deleted{opacity:.7;font-style:italic}',
  '.dish-comments{touch-action:manipulation}',
  '@supports (-webkit-touch-callout:none){.dish-comments textarea,.dish-comments select{font-size:16px}}',
  '@media(max-width:480px){.dish-comment{gap:7px}.dish-comments{padding-left:0;padding-right:0}.dish-comment-actions button{padding:7px 6px}}'
].join('');
document.head.append(style);

function showNotice(state,key){state.notice.textContent=t(key);state.notice.dataset.messageKey=key;}
function createComposer(state,reference,placeholder,thread){
  const form=el('form','dish-comment-compose'),input=el('textarea'),counter=el('small','dish-comment-count');
  const actions=el('div','dish-comment-compose-actions');
  const post=el('button','',t('post'));post.type='submit';
  const initial=thread?.draft||'';
  input.maxLength=1000;input.rows=2;input.value=initial;input.placeholder=t(placeholder);
  input.disabled=!viewer;
  input.setAttribute('aria-label',t(placeholder));
  function refresh(){
    counter.textContent=(1000-input.value.length)+' '+t('remaining');
    post.disabled=!viewer||!input.value.trim()||!!form.dataset.busy;
    post.textContent=t('post');input.placeholder=t(placeholder);
  }
  input.oninput=()=>{if(thread)thread.draft=input.value;refresh();};
  actions.append(counter,post);form.append(input,actions);
  form.onsubmit=async event=>{
    event.preventDefault();
    const user=viewer,message=input.value.trim();
    if(!user||!message||form.dataset.busy)return;
    form.dataset.busy='true';refresh();
    try{
      await addDoc(reference,{
        uid:user.uid,name:(user.displayName||'Hatri cook').slice(0,100),
        photo:(user.photoURL||'').slice(0,2048),
        text:message,createdAt:serverTimestamp()
      });
      input.value='';if(thread)thread.draft='';
      showNotice(state,'posted');
    }catch(error){
      console.warn('Hatri comment publish error',error.code||error.message);
      showNotice(state,thread&&error.code==='permission-denied'?'replyPostPermission':'actionError');
    }finally{delete form.dataset.busy;refresh();}
  };
  refresh();
  return {form,input,refresh};
}

async function attachLike(ref,actions,data,state){
  const like=button('♡','dish-comment-like',null),heart=el('span','', '♡'),count=el('span','', '…');
  like.replaceChildren(heart,count);like.setAttribute('aria-pressed','false');
  actions.append(like);
  const likes=collection(ref,'likes');
  async function refresh(){
    // Guests get a persistent anonymous Firebase identity only when liking.
    // It is not a Google sign-in and grants no permission to post or reply.
    const uid=auth.currentUser?.uid;
    try{
      const [total,mine]=await Promise.all([
        getCountFromServer(likes),uid?getDoc(doc(likes,uid)):Promise.resolve(null)
      ]);
      if(!like.isConnected||uid!==auth.currentUser?.uid)return;
      const selected=!!mine?.exists();
      count.textContent=String(total.data().count);
      heart.textContent=selected?'♥':'♡';
      like.setAttribute('aria-pressed',String(selected));
      like.setAttribute('aria-label',t(selected?'unlike':'like')+' '+(data.name||'Hatri cook'));
    }catch(error){
      if(like.isConnected){count.textContent='–';like.setAttribute('aria-label',t('like'));}
    }
  }
  like.onclick=async()=>{
    if(like.disabled)return;
    like.disabled=true;
    try{
      await auth.authStateReady();
      const user=auth.currentUser||(await signInAnonymously(auth)).user;
      const ref=doc(likes,user.uid);
      if((await getDoc(ref)).exists())await deleteDoc(ref);
      else await setDoc(ref,{createdAt:serverTimestamp()});
      if(like.isConnected)await refresh();
      else state.render(); // Anonymous sign-in may have redrawn the comments.
    }catch(error){
      console.warn('Hatri like error',error.code||error.message);
      showNotice(state,error.code==='auth/operation-not-allowed'?'guestLikesUnavailable':'actionError');
    }
    finally{like.disabled=false;}
  };
  refresh();
}

function renderEntry(item,state,replyTo){
  const data=item.data(),ref=item.ref,key=ref.path;
  const deleted=!!data.deletedAt,owner=!deleted&&viewer?.uid===data.uid;
  const article=el('article','dish-comment'+(replyTo?' dish-comment-reply':''));
  const body=el('div','dish-comment-body'),header=el('div'),content=el('div');
  const name=el('strong','',deleted?t('deleted'):(data.name||'Hatri cook'));name.translate=false;
  const time=el('span','dish-comment-time',age(data.createdAt)+(data.editedAt?' · '+t('edited'):''));
  header.append(name,time);
  const message=el('p','dish-comment-text'+(deleted?' dish-comment-deleted':''),deleted?t('deleted'):(data.text||''));
  message.translate=false;content.append(message);
  const actions=el('div','dish-comment-actions');
  if(!deleted){
    attachLike(ref,actions,data,state);
    if(owner){
      const editButton=button(t('edit'),'dish-comment-edit-action',()=>{
        state.edits.set(key,data.text||'');state.render();
        const edit=state.section.querySelector('[data-comment-edit="'+item.id+'"] textarea');
        if(edit)edit.focus();
      });
      actions.append(editButton);
      actions.append(button(t('remove'),'dish-comment-delete-action',async()=>{
        if(!window.confirm(t(replyTo?'confirmDeleteReply':'confirmDelete')))return;
        try{
          // A parent delete removes the thread immediately from the UI;
          // a trusted Firestore trigger recursively deletes its descendants.
          await deleteDoc(ref);
          state.edits.delete(key);showNotice(state,'removed');
        }catch(error){console.warn('Hatri delete error',error.code||error.message);showNotice(state,'actionError');}
      }));
    }else{
      actions.append(button(t('report'),'dish-comment-report-action',()=>openReport(ref,body,state)));
    }
    if(replyTo)actions.append(button(t('reply'),'dish-comment-reply-action',()=>replyTo(data.name||'Hatri cook')));
  }
  if(owner&&state.edits.has(key)){
    const editor=el('form','dish-comment-edit'),textarea=el('textarea');
    textarea.maxLength=1000;textarea.rows=3;textarea.value=state.edits.get(key);
    textarea.oninput=()=>{state.edits.set(key,textarea.value);save.disabled=!textarea.value.trim();};
    editor.dataset.commentEdit=item.id;
    const row=el('div','dish-comment-edit-actions'),save=el('button','',t('save'));save.type='submit';
    save.disabled=!textarea.value.trim();
    row.append(button(t('cancel'),'dish-comment-cancel',()=>{state.edits.delete(key);state.render();}),save);
    editor.append(textarea,row);
    editor.onsubmit=async event=>{
      event.preventDefault();const text=textarea.value.trim();
      if(!text||save.disabled)return;
      save.disabled=true;
      try{
        await updateDoc(ref,{text,editedAt:serverTimestamp()});
        state.edits.delete(key);showNotice(state,'saved');state.render();
      }catch(error){console.warn('Hatri edit error',error.code||error.message);showNotice(state,'actionError');save.disabled=false;}
    };
    content.replaceChildren(editor);
  }
  body.append(header,content,actions);
  article.append(deleted?el('span','dish-comment-avatar dish-comment-initial','•'):avatar(data),body);
  return {article,body,actions,deleted,data};
}

async function openReport(ref,body,state){
  if(!viewer){showNotice(state,'needSignIn');return;}
  const existing=body.querySelector('.dish-comment-report');
  if(existing){existing.remove();return;}
  const user=viewer,report=doc(collection(ref,'reports'),user.uid);
  try{
    if((await getDoc(report)).exists()){showNotice(state,'alreadyReported');return;}
  }catch(error){showNotice(state,'actionError');return;}
  if(user.uid!==viewer?.uid)return;
  const form=el('form','dish-comment-report'),select=el('select');
  select.setAttribute('aria-label',t('reportReason'));
  for(const reason of ['spam','harassment','inappropriate','other']){
    const option=el('option','',t(reason));option.value=reason;select.append(option);
  }
  const submit=el('button','',t('sendReport'));submit.type='submit';
  form.append(select,submit,button(t('cancel'),'dish-comment-cancel',()=>form.remove()));
  form.onsubmit=async event=>{
    event.preventDefault();submit.disabled=true;
    try{
      await setDoc(report,{reason:select.value,createdAt:serverTimestamp()});
      form.remove();showNotice(state,'reportThanks');
    }catch(error){console.warn('Hatri report error',error.code||error.message);showNotice(state,'actionError');submit.disabled=false;}
  };
  body.append(form);
}

function renderThread(parent,state,container,thread,trigger){
  thread.unsubscribe?.();thread.unsubscribe=null;
  if(!thread.open){container.replaceChildren();thread.composer=null;return;}
  trigger.textContent=t('hideReplies');
  const replies=collection(parent.ref,'replies'),list=el('div','dish-comment-reply-list');
  let failed=false;
  const more=button(t('moreReplies'),'dish-comment-more',()=>{if(!failed)thread.pageSize+=20;subscribe();});
  more.hidden=true;
  const composer=createComposer(state,replies,'writeReply',thread);
  const focusReply=name=>{
    if(!viewer){showNotice(state,'needSignIn');return;}
    const mention='@'+name+' ';
    composer.input.value=mention+(thread.draft||'');
    thread.draft=composer.input.value;composer.refresh();composer.input.focus();
  };
  container.replaceChildren(list,more,composer.form);
  thread.composer=composer;
  function subscribe(){
    thread.unsubscribe?.();
    failed=false;more.hidden=true;more.textContent=t('moreReplies');
    // Include the newest replies in the live window; display that window chronologically.
    thread.unsubscribe=onSnapshot(query(replies,orderBy('createdAt','desc'),limit(thread.pageSize)),snapshot=>{
      list.replaceChildren();more.hidden=snapshot.size<thread.pageSize;
      let visible=0;
      [...snapshot.docs].reverse().forEach(item=>{
        if(item.data().deletedAt)return; // Hide legacy soft-deleted replies.
        visible++;list.append(renderEntry(item,state,focusReply).article);
      });
      if(!visible)list.append(el('p','dish-comment-hint',t('emptyReplies')));
      trigger.textContent=t('hideReplies')+' ('+snapshot.size+(more.hidden?'':'+')+')';
    },error=>{
      console.warn('Hatri replies load error',error.code||error.message);
      failed=true;more.hidden=false;more.textContent=t('retryReplies');
      list.textContent=t(error.code==='permission-denied'?'replyPermission':'replyError');
    });
  }
  subscribe();
}

function mount(section){
  if(active.has(section))return;
  const recipe=decodeURIComponent(section.dataset.recipeComments);
  const entries=collection(db,'recipeComments',encodeURIComponent(recipe),'entries');
  const state={section,unsubscribe:null,snapshot:null,pageSize:30,sort:'desc',threads:new Map(),edits:new Map()};
  const heading=el('div','dish-comment-heading'),title=el('h3','',t('title')),sort=el('select','dish-comment-sort');
  const list=el('div','dish-comment-list',t('empty'));list.setAttribute('aria-live','polite');
  const more=button(t('more'),'dish-comment-more',()=>{state.pageSize+=30;subscribe();});
  const notice=el('p','dish-comment-hint');notice.setAttribute('role','status');
  const hint=el('p','dish-comment-hint');
  const signIn=button(t('signIn'),'dish-comment-signin',null);signIn.dataset.rrAuth='google';
  const composer=createComposer(state,entries,'write');
  state.notice=notice;state.composer=composer;
  heading.append(title,sort);
  section.replaceChildren(heading,list,more,notice,hint,signIn,composer.form);
  active.set(section,state);
  function authStatus(){
    hint.textContent=t(viewer?'publicHint':'signInHint');
    signIn.hidden=!!viewer;signIn.textContent=t('signIn');
    composer.input.disabled=!viewer;composer.refresh();
    for(const thread of state.threads.values()){
      if(thread.composer){thread.composer.input.disabled=!viewer;thread.composer.refresh();}
    }
  }
  function render(){
    if(!state.snapshot)return;
    const scroll=list.scrollTop;
    for(const thread of state.threads.values()){thread.unsubscribe?.();thread.unsubscribe=null;}
    list.replaceChildren();
    const snapshot=state.snapshot;
    more.hidden=snapshot.size<state.pageSize;
    let visible=0;
    snapshot.forEach(item=>{
      if(item.data().deletedAt)return; // Legacy tombstones must not expose their reply branches.
      visible++;
      const view=renderEntry(item,state,null);
      const thread=state.threads.get(item.id)||{open:false,pageSize:20,draft:'',unsubscribe:null};
      state.threads.set(item.id,thread);
      const trigger=button(t('replies'),'dish-comment-thread-action',()=>{
        thread.open=!thread.open;
        if(thread.open)renderThread(item,state,threadArea,thread,trigger);
        else{renderThread(item,state,threadArea,thread,trigger);trigger.textContent=t('replies');}
      });
      view.actions.append(trigger);
      if(!view.deleted)view.actions.append(button(t('reply'),'dish-comment-reply-action',()=>{
        if(!viewer){showNotice(state,'needSignIn');return;}
        if(!thread.open){thread.open=true;renderThread(item,state,threadArea,thread,trigger);}
        thread.composer?.input.focus();
      }));
      const threadArea=el('div','dish-comment-replies');
      view.body.append(threadArea);list.append(view.article);
      if(thread.open)renderThread(item,state,threadArea,thread,trigger);
      else getCountFromServer(collection(item.ref,'replies')).then(result=>{
        if(trigger.isConnected&&!thread.open)trigger.textContent=t('replies')+' ('+result.data().count+')';
      }).catch(()=>{});
    });
    if(!visible)list.append(el('p','dish-comment-hint',t('empty')));
    list.scrollTop=scroll;
    authStatus();
  }
  function applyLocale(){
    title.textContent=t('title');
    sort.setAttribute('aria-label',t('sortLabel'));
    const selected=sort.value||state.sort;
    sort.replaceChildren();
    for(const [value,label] of [['desc',t('newest')],['asc',t('oldest')]]){
      const option=el('option','',label);option.value=value;sort.append(option);
    }
    sort.value=selected;
    more.textContent=t('more');
    if(notice.dataset.messageKey)notice.textContent=t(notice.dataset.messageKey);
    render();authStatus();
  }
  function subscribe(){
    state.unsubscribe?.();
    state.unsubscribe=onSnapshot(query(entries,orderBy('createdAt',state.sort),limit(state.pageSize)),
      snapshot=>{state.snapshot=snapshot;render();},
      error=>{
        console.warn('Hatri comments load error',error.code||error.message);
        list.textContent=t('loadError');
      });
  }
  state.applyLocale=applyLocale;state.authStatus=authStatus;state.subscribe=subscribe;state.render=render;
  sort.onchange=()=>{state.sort=sort.value;state.pageSize=30;state.snapshot=null;list.textContent='…';subscribe();};
  applyLocale();subscribe();
}

function scan(){
  for(const [element,state] of active){
    if(!element.isConnected){
      state.unsubscribe?.();
      for(const thread of state.threads.values())thread.unsubscribe?.();
      active.delete(element);
    }
  }
  document.querySelectorAll('[data-recipe-comments]').forEach(mount);
}
onAuthStateChanged(auth,user=>{
  viewer=user?.isAnonymous?null:user;
  for(const state of active.values()){state.authStatus();state.subscribe();}
});
new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});
new MutationObserver(()=>{for(const state of active.values())state.applyLocale();})
  .observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
scan();
