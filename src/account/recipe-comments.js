/* Public, bilingual recipe discussions. Keep user text as textContent. */
import './auth.js';
import {communityTextIssue} from './community-text.js';
import {getApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore,collection,doc,addDoc,setDoc,deleteDoc,getDoc,updateDoc,
  getCountFromServer,onSnapshot,query,orderBy,limit,serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const app=getApp(),auth=getAuth(app),db=getFirestore(app);


// The existing bilingual discussion UI uses this small adapter when the
// reviewed production release explicitly selects D1. No Firebase fallback.
function createD1DiscussionAdapter(auth,{fetcher=(...args)=>fetch(...args),pageVisible=()=>!document.hidden&&navigator.onLine!==false,clock=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),uuid=()=>crypto.randomUUID()}={}){
  const endpoint='https://hatri-api.kinjangid09.workers.dev/community/comments';
  const subscriptions=new Set(),pendingCreates=new Map();
  const currentUid=()=>auth.currentUser?.uid||null;
  const fail=code=>Object.assign(Error(code),{code});
  const sameUser=user=>auth.currentUser===user;
  async function request(method,params,body,expectedUid){
    const user=auth.currentUser||null;
    if(expectedUid!==undefined&&expectedUid!==(user?.uid||null))throw fail('account-changed');
    const token=user?await user.getIdToken():null;
    if(!sameUser(user)&&!(user===null&&!auth.currentUser))throw fail('account-changed');
    if(method==='POST'&&!token)throw fail('unauthenticated');
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetcher(endpoint+(params?'?'+new URLSearchParams(params):''),{
        method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...(['create','edit'].includes(body?.action)&&typeof window!=='undefined'&&window.HatriCommunityTermsHeader?window.HatriCommunityTermsHeader():{})},
        credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal,...(body?{body:JSON.stringify(body)}:{})
      });
      const data=await response.json();
      if(!sameUser(user)&&!(user===null&&!auth.currentUser))throw fail('account-changed');
      if(!response.ok)throw Object.assign(fail(data?.error||'discussion-unavailable'),{reason:data?.reason});
      return data;
    }finally{clearTimeout(timer);}
  }
  const validItem=r=>r&&typeof r.id==='string'&&typeof r.text==='string'&&Number.isSafeInteger(r.createdAt)&&Number.isSafeInteger(r.likes)&&Number.isSafeInteger(r.replies)&&typeof r.mine==='boolean'&&typeof r.liked==='boolean'&&typeof r.reported==='boolean';
  function collection(base,...parts){
    if(parts.length===3&&parts[0]==='recipeComments'&&parts[2]==='entries'){
      const recipe=decodeURIComponent(parts[1]);return {kind:'entries',recipe,parent:null};
    }
    if(base?.kind==='message'&&parts.length===1&&['replies','likes','reports'].includes(parts[0]))
      return {kind:parts[0],recipe:base.recipe,parent:base.id,message:base};
    throw fail('invalid-reference');
  }
  function doc(base,uid){
    if(!['likes','reports'].includes(base?.kind))throw fail('invalid-reference');
    return {...base,uid};
  }
  const orderBy=(_field,direction)=>direction;
  const limit=size=>size;
  const query=(ref,sort,size)=>({ref,sort,size});
  const serverTimestamp=()=>null;
  function item(row,recipe,uid){
    const ref={kind:'message',recipe,id:row.id,parent:row.parentId,row,viewer:uid,path:recipe+'/'+row.id};
    return {id:row.id,ref,data:()=>({uid:row.mine?uid:null,text:row.text,filtered:row.filtered===true,reviewed:row.reviewed,publicName:row.publicName,publicPhoto:row.publicPhoto,createdAt:{toDate:()=>new Date(row.createdAt)},editedAt:row.editedAt})};
  }
  async function list(q,uid,refresh){
    const all=[],cap=Math.min(q.size,1100);let offset=0;
    while(all.length<cap){
      const size=Math.min(100,cap-all.length);
      const params={recipe:q.ref.recipe,sort:q.sort==='asc'?'oldest':'newest',limit:String(size),offset:String(offset)};
      if(q.ref.parent!==null)params.parent=q.ref.parent;
      if(refresh)params.refresh='1';
      const result=await request('GET',params,undefined,uid);
      if(!Array.isArray(result?.items)||result.items.length>size||!result.items.every(validItem))throw fail('invalid-reply');
      all.push(...result.items.map(row=>result.blocking===true?{...row,blocking:true}:row));
      if(result.next===null)break;
      if(result.next!==offset+size||result.items.length!==size)throw fail('invalid-reply');
      offset=result.next;
      if(offset>1000)break;
    }
    return all;
  }
  let timer=null,busy=false;
  function wake(){
    if(timer!==null||busy||!subscriptions.size)return;
    timer=schedule(()=>{timer=null;void pump();},250);
  }
  async function pump(){
    if(busy)return;
    const now=clock();
    const next=[...subscriptions].filter(s=>s.due<=now).sort((a,b)=>a.due-b.due)[0];
    if(!next||!pageVisible()){
      if(subscriptions.size&&timer===null)timer=schedule(()=>{timer=null;void pump();},1000);
      return;
    }
    busy=true;
    const uid=currentUid(),generation=next.generation;
    try{
      const rows=await list(next.q,uid,next.signature!==null);
      if(generation===next.generation)next.failures=0;
      if(!subscriptions.has(next)||uid!==currentUid()||generation!==next.generation)return;
      const signature=JSON.stringify([uid,rows]);
      // Keep active conversations fresh. Quiet threads back off to two minutes.
      next.quiet=signature===next.signature?Math.min(3,(next.quiet||0)+1):0;
      if(signature!==next.signature){
        next.signature=signature;
        const docs=rows.map(r=>item(r,next.q.ref.recipe,uid));
        next.success({docs,size:docs.length,forEach:fn=>docs.forEach(fn)});
      }
    }catch(error){
      if(subscriptions.has(next)&&uid===currentUid()&&generation===next.generation&&error.code!=='account-changed'){
        // A daily pause keeps already-rendered comments available. New manual
        // opens and a successful mutation still fetch a fresh page immediately.
        if(error.code==='discussion_daily_budget'&&next.signature!==null){
          next.failures=6;
          return;
        }
        // A transient failure must not permanently suppress the recovery render.
        next.failures=Math.min(5,(next.failures||0)+1);
        next.signature=null;next.failure(error);
      }
    }finally{
      next.due=generation===next.generation?clock()+15000*2**(next.failures||next.quiet||0):clock();
      busy=false;wake();
    }
  }
  function onSnapshot(q,success,failure){
    const sub={q,success,failure,due:clock(),generation:0,signature:null,failures:0};
    subscriptions.add(sub);wake();
    return ()=>{subscriptions.delete(sub);if(!subscriptions.size&&timer!==null){cancel(timer);timer=null;}};
  }
  function invalidate(recipe){
    for(const sub of subscriptions)if(sub.q.ref.recipe===recipe){sub.due=clock();sub.generation++;sub.signature=null;sub.failures=0;}
    wake();
  }
  async function mutate(ref,body,uid=currentUid()){
    const result=await request('POST',null,{recipe:ref.recipe,...body},uid);
    invalidate(ref.recipe);return result;
  }
  async function addDoc(ref,data){
    const uid=currentUid();
    if(!uid||data.uid!==uid)throw fail('account-changed');
    // Preserve the request ID for a retry after an ambiguous network failure.
    for(const [key,v] of pendingCreates)if(v.expires<=clock()||v.uid!==uid)pendingCreates.delete(key);
    const key=JSON.stringify([uid,ref.recipe,ref.parent,data.text]);
    if(!pendingCreates.has(key)){
      if(pendingCreates.size>=20)pendingCreates.delete(pendingCreates.keys().next().value);
      pendingCreates.set(key,{id:uuid(),expires:clock()+300000,uid});
    }
    const id=pendingCreates.get(key).id;
    const result=await mutate(ref,{action:'create',id,parent:ref.parent,text:data.text},uid);
    if(result?.id!==id)throw fail('invalid-reply');
    pendingCreates.delete(key);return {id,pendingReview:result.pendingReview===true};
  }
  async function getDoc(ref){
    if(ref.uid!==currentUid())throw fail('account-changed');
    const message=ref.message;
    if(message.viewer!==currentUid()){
      const result=await request('GET',{recipe:ref.recipe,id:message.id},undefined,ref.uid);
      if(!Array.isArray(result?.items)||result.items.length!==1||!validItem(result.items[0]))throw fail('not-found');
      message.row=result.items[0];message.viewer=ref.uid;
    }
    const value=ref.kind==='likes'?message.row.liked:message.row.reported;
    return {exists:()=>value};
  }
  async function getCountFromServer(ref){
    const count=ref.kind==='likes'?ref.message.row.likes:ref.message.row.replies;
    return {data:()=>({count})};
  }
  async function setDoc(ref,data){
    if(ref.uid!==currentUid())throw fail('account-changed');
    const message=ref.message,id=message.id;
    if(ref.kind==='likes'){
      const result=await mutate(ref,{action:'like',id,liked:true},ref.uid);
      if(result?.liked!==true)throw fail('invalid-reply');
      if(!message.row.liked)message.row.likes++;
      message.row.liked=true;
    }else{
      const result=await mutate(ref,{action:'report',id,reason:data.reason},ref.uid);
      if(result?.reported!==true)throw fail('invalid-reply');
      message.row.reported=true;
    }
  }
  async function deleteDoc(ref){
    if(ref.kind==='likes'){
      if(ref.uid!==currentUid())throw fail('account-changed');
      const result=await mutate(ref,{action:'like',id:ref.message.id,liked:false},ref.uid);
      if(result?.liked!==false)throw fail('invalid-reply');
      if(ref.message.row.liked)ref.message.row.likes=Math.max(0,ref.message.row.likes-1);
      ref.message.row.liked=false;
      return;
    }
    if(ref.kind!=='message'||ref.viewer!==currentUid()||!ref.row.mine)throw fail('account-changed');
    const result=await mutate(ref,{action:'delete',id:ref.id},ref.viewer);
    if(result?.deleted!==true)throw fail('invalid-reply');
  }
  async function updateDoc(ref,data){
    if(ref.kind!=='message'||ref.viewer!==currentUid()||!ref.row.mine)throw fail('account-changed');
    const result=await mutate(ref,{action:'edit',id:ref.id,text:data.text},ref.viewer);
    if(result?.id!==ref.id)throw fail('invalid-reply');
  }
  async function blockAuthor(ref){
    if(ref.viewer!==currentUid()||ref.row.mine||ref.row.blocking!==true)throw fail('forbidden');
    const result=await mutate(ref,{action:'block',id:ref.id},ref.viewer);
    if(result?.blocked!==true)throw fail('invalid-reply');
    reset();
  }
  function reset(){
    pendingCreates.clear();
    for(const sub of subscriptions){sub.signature=null;sub.due=clock();sub.generation++;sub.failures=0;}
    wake();
  }
  return {collection,doc,addDoc,setDoc,deleteDoc,getDoc,updateDoc,getCountFromServer,onSnapshot,query,orderBy,limit,serverTimestamp,reset,blockAuthor};
}

const useD1=(['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app'].includes(location.origin)||location.origin==='https://android.hatri.app'||(location.protocol==='capacitor:'&&location.hostname==='android.hatri.app'&&window.Capacitor?.getPlatform?.()==='ios'))&&document.querySelector('meta[name="hatri-discussions-backend"]')?.content==='d1-v1';
const discussion=useD1?createD1DiscussionAdapter(auth):{collection,doc,addDoc,setDoc,deleteDoc,getDoc,updateDoc,getCountFromServer,onSnapshot,query,orderBy,limit,serverTimestamp};
function startDiscussionUI({collection,doc,addDoc,setDoc,deleteDoc,getDoc,updateDoc,getCountFromServer,onSnapshot,query,orderBy,limit,serverTimestamp}){
let viewer=null;
const active=new Map();
const STRINGS={
  en:{
    title:'Comments',sortLabel:'Sort comments',newest:'Newest first',oldest:'Oldest first',post:'Post',reply:'Reply',
    replies:'View replies',viewOne:'View 1 reply',viewMany:'View {n} replies',hideReplies:'Hide replies',more:'Show more comments',moreReplies:'Show more replies',retryReplies:'Retry replies',
    empty:'No comments yet. Start the conversation!',emptyReplies:'No replies yet.',
    signIn:'Sign in with Google',signInHint:'Anyone can read. Sign in to comment, reply or like.',
    write:'Join the conversation…',cook:'Hatri cook',you:'You',options:'Comment options',replying:'Replying to',
    writeReply:'Write a reply…',edit:'Edit',save:'Save',cancel:'Cancel',remove:'Delete',
    confirmDelete:'Delete this comment and all its replies? This cannot be undone.',
    confirmDeleteReply:'Delete your reply? This cannot be undone.',deleted:'This message was deleted.',
    blockUser:'Block user',confirmBlock:'Block this account and hide its posts and comments?',blockedUser:'User blocked.',edited:'edited',report:'Report',reportReason:'Why are you reporting this?',
    spam:'Spam',harassment:'Harassment',inappropriate:'Inappropriate content',other:'Other',
    sendReport:'Send report',reported:'Reported',reportThanks:'Report submitted for review.',
    alreadyReported:'You have already reported this message.',posted:'Message published.',pendingReview:'Submitted for review. It will be public after approval.',
    saved:'Message updated.',removed:'Message deleted.',
    needSignIn:'Please sign in first.',loadError:'Comments could not load. Check your connection or database rules.',
    replyError:'Replies could not load. Check your connection and try again.',
    replyPermission:'Replies are unavailable because Firestore denied access. The site owner must publish the current comment rules.',
    replyPostPermission:'Reply not posted. The site owner must check the published Firestore comment rules.',
    phoneRejected:'Remove the phone number before posting.',
    termsRequired:'Accept the community rules to post.',
    filtered:'Comment hidden',
    textRejected:'Your comment contains inappropriate language. Please edit it and try again.',
    actionError:'Action failed. Check your connection or Firestore permissions.',
    remaining:'characters remaining',like:'Like',unlike:'Unlike'
  },
  hi:{
    title:'टिप्पणियाँ',sortLabel:'टिप्पणियाँ क्रमबद्ध करें',newest:'नई पहले',oldest:'पुरानी पहले',post:'पोस्ट करें',reply:'जवाब दें',
    replies:'जवाब देखें',viewOne:'1 जवाब देखें',viewMany:'{n} जवाब देखें',hideReplies:'जवाब छिपाएँ',more:'और टिप्पणियाँ दिखाएँ',moreReplies:'और जवाब दिखाएँ',retryReplies:'जवाब फिर से खोलें',
    empty:'अभी कोई टिप्पणी नहीं है। पहली टिप्पणी लिखें!',emptyReplies:'अभी कोई जवाब नहीं है।',
    signIn:'Google से साइन इन करें',signInHint:'कोई भी पढ़ सकता है। टिप्पणी, जवाब या लाइक करने के लिए साइन इन करें।',
    write:'अपनी टिप्पणी लिखें…',cook:'हटरी कुक',you:'आप',options:'टिप्पणी विकल्प',replying:'जवाब दे रहे हैं',
    writeReply:'अपना जवाब लिखें…',edit:'संपादित करें',save:'सहेजें',cancel:'रद्द करें',remove:'हटाएँ',
    confirmDelete:'यह टिप्पणी और इसके सभी जवाब हटाएँ? इन्हें वापस नहीं लाया जा सकेगा।',
    confirmDeleteReply:'अपना जवाब हटाएँ? इसे वापस नहीं लाया जा सकेगा।',deleted:'यह संदेश हटा दिया गया है।',
    blockUser:'यूज़र ब्लॉक करें',confirmBlock:'इस खाते की पोस्ट और टिप्पणियाँ छिपाएँ?',blockedUser:'यूज़र ब्लॉक किया गया।',edited:'संपादित',report:'रिपोर्ट करें',reportReason:'आप इसकी रिपोर्ट क्यों कर रहे हैं?',
    spam:'स्पैम',harassment:'परेशान करना',inappropriate:'अनुचित सामग्री',other:'अन्य',
    sendReport:'रिपोर्ट भेजें',reported:'रिपोर्ट की गई',reportThanks:'रिपोर्ट समीक्षा के लिए भेज दी गई है।',
    alreadyReported:'आप पहले ही इसकी रिपोर्ट कर चुके हैं।',posted:'संदेश प्रकाशित हो गया।',pendingReview:'समीक्षा के लिए भेजा गया। स्वीकृति के बाद सार्वजनिक होगा।',
    saved:'संदेश अपडेट हो गया।',removed:'संदेश हटा दिया गया।',
    needSignIn:'पहले साइन इन करें।',loadError:'टिप्पणियाँ नहीं खुलीं। इंटरनेट या डेटाबेस अनुमति जाँचें।',
    replyError:'जवाब नहीं खुले। इंटरनेट जाँचें और फिर कोशिश करें।',
    replyPermission:'Firestore ने जवाब देखने की अनुमति नहीं दी। साइट मालिक को नए टिप्पणी नियम प्रकाशित करने होंगे।',
    replyPostPermission:'जवाब पोस्ट नहीं हुआ। साइट मालिक को प्रकाशित Firestore टिप्पणी नियम जाँचने होंगे।',
    phoneRejected:'पोस्ट करने से पहले फ़ोन नंबर हटा दें।',
    termsRequired:'पोस्ट करने के लिए समुदाय के नियम स्वीकार करें।',
    filtered:'टिप्पणी छिपा दी गई है',
    textRejected:'आपकी टिप्पणी में अनुचित भाषा है। कृपया इसे बदलकर फिर से पोस्ट करें।',
    actionError:'काम पूरा नहीं हुआ। इंटरनेट या Firestore अनुमति जाँचें।',
    remaining:'अक्षर बाकी',like:'लाइक करें',unlike:'लाइक हटाएँ'
  }
};
function t(key){
  const lang=document.documentElement.lang==='hi'?'hi':'en';
  if(useD1&&['loadError','replyPermission','replyPostPermission','actionError'].includes(key))return lang==='hi'?'टिप्पणी सेवा अभी उपलब्ध नहीं है। इंटरनेट जाँचें और फिर कोशिश करें।':'Discussion service is unavailable. Check your connection and try again.';
  return STRINGS[lang][key];
}
function el(tag,cls,content){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(content!==undefined)node.textContent=content;
  return node;
}
function button(label,cls,action){
  const node=el('button',cls,label);node.type='button';node.onclick=action;return node;
}
function age(value){
  if(!value?.toDate)return '';
  const minutes=Math.max(0,Math.floor((Date.now()-value.toDate().getTime())/60000));
  return minutes<1?'now':minutes<60?minutes+'m':minutes<1440?Math.floor(minutes/60)+'h':Math.floor(minutes/1440)+'d';
}
const style=el('style');
style.textContent=`
.dish-comments{margin:16px 0 4px;padding:10px 0 0;border-top:1px solid var(--line,#ddd);font:400 14px/1.35 system-ui,-apple-system,sans-serif;color:var(--text,#181818);touch-action:manipulation}
.dish-comments [hidden]{display:none!important}
.dish-comment-heading{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:30px;margin:0 0 5px;gap:4px}
.dish-comments .dish-comment-heading h3{grid-column:2;margin:0;font:700 16px/1.25 system-ui,sans-serif;text-transform:none;letter-spacing:0;color:inherit}
.dish-comment-sort{grid-column:3;justify-self:end;max-width:100%;border:0;background:none;color:var(--muted,#666);font:500 12px/1.3 system-ui,sans-serif;padding:4px 0;min-height:28px}
.dish-comment-list{max-height:420px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:0 2px 0 0}
.dish-comment{display:grid;grid-template-columns:32px minmax(0,1fr);gap:8px;align-items:start;margin:0 0 12px;padding:0}
.dish-comment-avatar{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;overflow:hidden;background:var(--accent-bg,#e9eee9);color:var(--muted,#58665e);font:600 12px/1 system-ui,sans-serif;flex:none;position:relative}
.dish-comment-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:50%;margin:0;display:block}
.dish-comment-body{position:relative;min-width:0;font:400 14px/1.32 system-ui,sans-serif;overflow-wrap:anywhere}
.dish-comment-meta{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 5px;padding-right:34px;margin:0}
.dish-comment-name{font-size:13px;font-weight:650;color:inherit}
.dish-comment-time{font-size:12px;color:var(--muted,#737373)}
.dish-comment-content{padding-right:34px;min-width:0}
.dish-comment-text{white-space:pre-wrap;margin:2px 0 0!important;padding:0;font:400 14px/1.32 system-ui,sans-serif}
.dish-comment-actions{display:flex;align-items:center;gap:10px;min-height:24px;margin:1px 0 0;padding-right:34px}
.dish-comment-actions button,.dish-comment-thread-action,.dish-comment-options summary{border:0;background:none;color:var(--muted,#737373);cursor:pointer;min-height:24px;margin:0;padding:0;border-radius:0;font:600 12px/1.25 system-ui,sans-serif}
.dish-comment-actions button:focus-visible,.dish-comment-thread-action:focus-visible,.dish-comment-options summary:focus-visible{outline:2px solid var(--accent,#208457);outline-offset:2px}
.dish-comment-reply-action{order:-1}
.dish-comment-actions .dish-comment-like{position:absolute;right:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;width:32px;min-height:36px;padding:0;background:transparent;font-size:12px;line-height:1.1;color:var(--muted,#737373)}
.dish-comment-like svg{width:19px;height:19px;stroke:currentColor;stroke-width:1.7;stroke-linejoin:round;fill:none}
.dish-comment-actions .dish-comment-like[aria-pressed=true]{color:#ed4956}
.dish-comment-like[aria-pressed=true] svg{fill:currentColor}
.dish-comment-like span{font-size:11px;padding:0;line-height:1}
.dish-comment-options{position:relative;display:inline-block}
.dish-comment-options summary{list-style:none;display:grid;place-items:center;min-width:28px;font-size:17px;line-height:1}
.dish-comment-options summary::-webkit-details-marker{display:none}
.dish-comment-menu{position:absolute;left:0;top:100%;z-index:4;min-width:95px;padding:4px;background:var(--surface,#fff);border:1px solid var(--line,#ddd);border-radius:10px;box-shadow:0 4px 16px #0002}
.dish-comment-menu button{display:block;width:100%;min-height:34px;padding:5px 8px;text-align:start;font-size:13px;color:var(--text,#181818)}
.dish-comment-thread-action{display:flex;align-items:center;gap:7px;margin:0 0 2px}
.dish-comment-thread-action::before{content:"";width:22px;border-top:1px solid var(--line,#ddd)}
.dish-comment-replies{margin:4px 0 0;padding:0}
.dish-comment-replies:empty{display:none}
.dish-comment-reply{grid-template-columns:24px minmax(0,1fr);gap:7px;margin-bottom:9px}
.dish-comment-reply .dish-comment-avatar{width:24px;height:24px;font-size:10px}
.dish-comment-compose{display:flex;flex-direction:column;gap:4px;margin:8px 0 0;padding:8px 0 0;border-top:1px solid var(--line,#ddd)}
.dish-comment-compose-row{display:flex;align-items:center;gap:8px}
.dish-comment-compose-pill{display:flex;align-items:center;gap:4px;flex:1;min-width:0;border:1px solid var(--line,#ddd);border-radius:22px;padding:1px 7px 1px 11px}
.dish-comment-compose-pill textarea{flex:1;width:0;min-width:0;box-sizing:border-box;min-height:36px;height:36px;max-height:84px;padding:8px 0;margin:0;border:0;border-radius:0;background:transparent;color:inherit;resize:none;outline:none;font:400 16px/20px system-ui,sans-serif}
.dish-comment-compose-pill:focus-within{border-color:var(--accent,#208457)}
.dish-comment-compose button[type=submit]{border:0;background:none;color:var(--accent,#208457);font:650 13px/1.2 system-ui,sans-serif;min-height:36px;padding:0 5px;margin:0;cursor:pointer}
.dish-comment-compose button:disabled,.dish-comment-edit button:disabled{opacity:.42;cursor:default}
.dish-comment-reply-target{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 2px 40px;font:500 12px/1.3 system-ui,sans-serif;color:var(--muted,#737373)}
.dish-comment-reply-target button{border:0;background:none;color:inherit;font:inherit;min-height:24px;padding:0 4px}
.dish-comment-count,.dish-comment-notice[data-message-key="posted"],.dish-comment-notice[data-message-key="saved"],.dish-comment-notice[data-message-key="removed"]{position:absolute!important;width:1px;height:1px;margin:-1px!important;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.dish-comment-hint,.dish-comment-notice{font:400 12px/1.35 system-ui,sans-serif;color:var(--muted,#737373);margin:3px 0}
.dish-comment-list > .dish-comment-hint,.dish-comment-hint:empty{margin:0}
.dish-comment-notice:empty,.dish-comment-hint:empty{display:none}
.dish-comment-edit textarea{width:100%;box-sizing:border-box;border:1px solid var(--line,#ddd);border-radius:10px;padding:6px;background:transparent;color:inherit;font:inherit;resize:vertical;min-height:48px}
.dish-comment-edit-actions,.dish-comment-report{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;align-items:center;margin-top:4px}
.dish-comment-edit button,.dish-comment-more,.dish-comment-report button{border:0;border-radius:16px;padding:5px 9px;min-height:28px;cursor:pointer;font:600 12px/1.2 system-ui,sans-serif}
.dish-comment-edit button[type=submit],.dish-comment-report button[type=submit],.dish-comment-more{background:var(--accent,#208457);color:white}
.dish-comment-report select{font:inherit;font-size:13px;padding:5px;background:transparent;color:inherit}
.dish-comment-signin{background:transparent;color:inherit;border:1px solid var(--line,#ddd);border-radius:20px;padding:7px 11px;cursor:pointer}
.dish-comment-deleted{opacity:.7;font-style:italic}
.dish-comments{touch-action:manipulation}
@supports (-webkit-touch-callout:none){.dish-comments textarea,.dish-comments select{font-size:16px}.dish-comments .dish-comment-sort{font-size:12px}}
`;
document.head.append(style);

function safePhoto(value){
  if(typeof value!=='string'||value.length>512)return '';
  try{const u=new URL(value);return u.protocol==='https:'&&/^lh\d+\.googleusercontent\.com$/.test(u.hostname)&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash?u.href:'';}catch{return '';}
}
function safeName(value){
  const name=typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,60):'';
  return name&&!/\S+@\S+/.test(name)?name:'';
}
function avatar(name,photo){
  const a=el('span','dish-comment-avatar');a.setAttribute('aria-hidden','true');
  a.textContent=name?name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]||'').join('').toLocaleUpperCase():'◉';
  const src=safePhoto(photo);
  if(src){const img=el('img');img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';img.addEventListener('error',()=>img.remove(),{once:true});img.src=src;a.append(img);}
  return a;
}
function replyLabel(count){return count===1?t('viewOne'):t('viewMany').replace('{n}',String(count));}
function showNotice(state,key){state.notice.textContent=t(key);state.notice.dataset.messageKey=key;}
function showTextIssue(state,reason){
  showNotice(state,reason==='phone'?'phoneRejected':'textRejected');
  state.notice.scrollIntoView({block:'nearest'});
}
function showWriteError(state,error,fallback='actionError'){
  if(error.code==='community_text_rejected')return showTextIssue(state,error.reason);
  showNotice(state,error.message==='community_terms_required'?'termsRequired':fallback);
}
function createComposer(state,reference,placeholder){
  const form=el('form','dish-comment-compose'),input=el('textarea'),counter=el('small','dish-comment-count');
  const row=el('div','dish-comment-compose-row'),pill=el('div','dish-comment-compose-pill');
  const replyTarget=el('div','dish-comment-reply-target'),replyText=el('span');
  const cancel=button('×','',()=>cancelReply());replyTarget.append(replyText,cancel);
  const post=el('button','',t('post'));post.type='submit';
  let target=null,mainDraft='',viewerUid=viewer?.uid||null;
  let picture=avatar(safeName(viewer?.displayName),viewer?.photoURL);
  input.maxLength=1000;input.rows=1;input.placeholder=t(placeholder);input.disabled=!viewer;
  function resize(){input.style.height='36px';input.style.height=Math.max(36,Math.min(84,input.scrollHeight))+'px';}
  function storeDraft(){if(target)target.thread.draft=input.value;else mainDraft=input.value;}
  function refresh(){
    if(viewerUid!==(viewer?.uid||null)){
      viewerUid=viewer?.uid||null;target=null;mainDraft='';input.value='';
      const next=avatar(safeName(viewer?.displayName),viewer?.photoURL);picture.replaceWith(next);picture=next;
    }
    input.disabled=!viewer||!!form.dataset.busy;
    counter.textContent=(1000-input.value.length)+' '+t('remaining');
    post.disabled=!viewer||!input.value.trim()||!!form.dataset.busy;
    post.textContent=t('post');input.placeholder=t(target?'writeReply':placeholder);input.setAttribute('aria-label',input.placeholder);
    replyTarget.hidden=!target;replyText.textContent=target?t('replying')+' '+target.name:'';
    cancel.setAttribute('aria-label',t('cancel'));cancel.disabled=!!form.dataset.busy;
    resize();
  }
  function beginReply(ref,thread,name){
    if(form.dataset.busy)return;
    storeDraft();target={ref,thread,name};input.value=thread.draft||'';refresh();input.focus();
  }
  function cancelReply(){
    if(!target||form.dataset.busy)return;
    storeDraft();target=null;input.value=mainDraft;refresh();
  }
  input.oninput=()=>{storeDraft();refresh();};
  pill.append(input,post);row.append(picture,pill);form.append(replyTarget,row,counter);
  form.onsubmit=async event=>{
    event.preventDefault();
    const user=viewer,message=input.value.trim(),submittedTarget=target;
    if(!user||!message||form.dataset.busy)return;
    const reason=communityTextIssue(message);
    if(reason)return showTextIssue(state,reason);
    form.dataset.busy='true';refresh();
    try{
      const created=await addDoc(submittedTarget?.ref||reference,{uid:user.uid,name:'',photo:'',text:message,createdAt:serverTimestamp()});
      if(viewer?.uid===user.uid){
        if(submittedTarget){submittedTarget.thread.draft='';target=null;input.value=mainDraft;}else{mainDraft='';input.value='';}
      }
      showNotice(state,created?.pendingReview?'pendingReview':'posted');
    }catch(error){
      console.warn('Hatri comment publish error',error.code||error.message);
      showWriteError(state,error,submittedTarget&&error.code==='permission-denied'?'replyPostPermission':'actionError');
    }finally{delete form.dataset.busy;refresh();}
  };
  refresh();
  return {form,input,refresh,beginReply,cancelReply,isReplying:thread=>target?.thread===thread};
}

async function attachLike(ref,actions,state){
  const like=button('','dish-comment-like',null),count=el('span','','…');
  const heart=document.createElementNS('http://www.w3.org/2000/svg','svg');heart.setAttribute('viewBox','0 0 24 24');heart.setAttribute('aria-hidden','true');
  const shape=document.createElementNS(heart.namespaceURI,'path');shape.setAttribute('d','M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z');heart.append(shape);
  like.replaceChildren(heart,count);like.setAttribute('aria-pressed','false');
  actions.append(like);
  const likes=collection(ref,'likes');
  async function refresh(){
    const uid=auth.currentUser?.uid;
    try{
      const [total,mine]=await Promise.all([
        getCountFromServer(likes),uid?getDoc(doc(likes,uid)):Promise.resolve(null)
      ]);
      if(!like.isConnected||uid!==auth.currentUser?.uid)return;
      const selected=!!mine?.exists();
      count.textContent=String(total.data().count);
      like.setAttribute('aria-pressed',String(selected));
      like.setAttribute('aria-label',t(selected?'unlike':'like'));
    }catch(error){
      if(like.isConnected){count.textContent='–';like.setAttribute('aria-label',t('like'));}
    }
  }
  like.onclick=async()=>{
    if(like.disabled)return;
    like.disabled=true;
    try{
      await auth.authStateReady();
      const user=auth.currentUser;
      if(!user||user.isAnonymous){showNotice(state,'needSignIn');return;}
      const ref=doc(likes,user.uid);
      if((await getDoc(ref)).exists())await deleteDoc(ref);
      else await setDoc(ref,{createdAt:serverTimestamp()});
      if(like.isConnected)await refresh();
      else state.render();
    }catch(error){
      console.warn('Hatri like error',error.code||error.message);
      showNotice(state,'actionError');
    }
    finally{like.disabled=false;}
  };
  refresh();
}

function renderEntry(item,state,replyTo){
  const data=item.data(),ref=item.ref,key=ref.path;
  const deleted=!!data.deletedAt,owner=!deleted&&viewer?.uid===data.uid;
  const article=el('article','dish-comment'+(replyTo?' dish-comment-reply':''));
  const body=el('div','dish-comment-body'),content=el('div','dish-comment-content');
  const sharedName=useD1?safeName(data.publicName):'',sharedPhoto=useD1?safePhoto(data.publicPhoto):'';
  const displayName=sharedName||(owner?t('you'):t('cook'));
  const meta=el('div','dish-comment-meta'),name=el('strong','dish-comment-name',displayName);name.translate=!sharedName;
  const profileAvatar=avatar(sharedName||(owner?safeName(viewer?.displayName):''),sharedPhoto||(owner?viewer?.photoURL:''));
  const time=el('span','dish-comment-time',age(data.createdAt)+(data.editedAt?' · '+t('edited'):'')+(data.reviewed===0?' · '+t('pendingReview'):''));
  const message=el('p','dish-comment-text'+(deleted?' dish-comment-deleted':''),deleted?t('deleted'):data.filtered?t('filtered'):(data.text||''));
  message.translate=false;content.append(message);
  const actions=el('div','dish-comment-actions');
  if(!deleted){
    attachLike(ref,actions,state);
    const options=el('details','dish-comment-options'),summary=el('summary','','⋯'),menu=el('div','dish-comment-menu');summary.setAttribute('aria-label',t('options'));options.append(summary,menu);
    if(owner){
      const editButton=button(t('edit'),'dish-comment-edit-action',()=>{
        options.open=false;state.edits.set(key,data.filtered?'':data.text||'');state.render();
        const edit=state.section.querySelector('[data-comment-edit="'+item.id+'"] textarea');
        if(edit)edit.focus();
      });
      menu.append(editButton);
      menu.append(button(t('remove'),'dish-comment-delete-action',async()=>{
        options.open=false;if(!window.confirm(t(replyTo?'confirmDeleteReply':'confirmDelete')))return;
        try{
          // A parent delete removes the thread immediately from the UI;
          // a trusted Firestore trigger recursively deletes its descendants.
          await deleteDoc(ref);
          state.edits.delete(key);showNotice(state,'removed');
        }catch(error){console.warn('Hatri delete error',error.code||error.message);showNotice(state,'actionError');}
      }));
    }else{
      menu.append(button(t('report'),'dish-comment-report-action',()=>{options.open=false;openReport(ref,body,state);}));
      if(useD1&&ref.row?.blocking===true&&viewer&&!viewer.isAnonymous)menu.append(button(t('blockUser'),'dish-comment-block-action',async()=>{
        options.open=false;if(!window.confirm(t('confirmBlock')))return;
        try{await discussion.blockAuthor(ref);showNotice(state,'blockedUser');}
        catch{showNotice(state,'actionError');}
      }));
    }
    actions.append(options);
    if(replyTo)actions.append(button(t('reply'),'dish-comment-reply-action',()=>replyTo(displayName)));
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
      const reason=communityTextIssue(text);
      if(reason)return showTextIssue(state,reason);
      save.disabled=true;
      try{
        await updateDoc(ref,{text,editedAt:serverTimestamp()});
        state.edits.delete(key);showNotice(state,'saved');state.render();
      }catch(error){console.warn('Hatri edit error',error.code||error.message);showWriteError(state,error);save.disabled=false;}
    };
    content.replaceChildren(editor);
  }
  meta.append(name,time);body.append(meta,content,actions);
  article.append(profileAvatar,body);
  return {article,body,actions,deleted,data,name:displayName};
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
  if(!thread.open){container.replaceChildren();if(state.composer.isReplying(thread))state.composer.cancelReply();return;}
  trigger.textContent=t('hideReplies');
  const replies=collection(parent.ref,'replies'),list=el('div','dish-comment-reply-list');
  let failed=false;
  const more=button(t('moreReplies'),'dish-comment-more',()=>{if(!failed)thread.pageSize+=20;subscribe();});
  more.hidden=true;
  const focusReply=name=>{
    if(!viewer){showNotice(state,'needSignIn');return;}
    state.composer.beginReply(replies,thread,name);
  };
  container.replaceChildren(list,more);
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
      thread.count=Math.max(visible,more.hidden?0:thread.count||0);trigger.textContent=t('hideReplies');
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
  more.hidden=true;
  const notice=el('p','dish-comment-notice');notice.setAttribute('role','status');
  const hint=el('p','dish-comment-hint');
  const signIn=button(t('signIn'),'dish-comment-signin',null);signIn.dataset.rrAuth='google';
  const composer=createComposer(state,entries,'write');
  state.notice=notice;state.composer=composer;
  heading.append(title,sort);
  section.replaceChildren(heading,list,more,notice,hint,signIn,composer.form);
  active.set(section,state);
  function authStatus(){
    hint.textContent=viewer?'':t('signInHint');
    signIn.hidden=!!viewer;signIn.textContent=t('signIn');
    composer.input.disabled=!viewer;composer.refresh();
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
      const thread=state.threads.get(item.id)||{open:false,pageSize:20,draft:'',unsubscribe:null,count:0};
      state.threads.set(item.id,thread);
      const trigger=button(thread.open?t('hideReplies'):replyLabel(thread.count),'dish-comment-thread-action',()=>{
        thread.open=!thread.open;
        if(thread.open)renderThread(item,state,threadArea,thread,trigger);
        else{renderThread(item,state,threadArea,thread,trigger);trigger.textContent=replyLabel(thread.count);trigger.hidden=!thread.count;}
      });
      trigger.hidden=!thread.open&&!thread.count;
      if(!view.deleted)view.actions.append(button(t('reply'),'dish-comment-reply-action',()=>{
        if(!viewer){showNotice(state,'needSignIn');return;}
        if(!thread.open){thread.open=true;trigger.hidden=false;renderThread(item,state,threadArea,thread,trigger);}
        state.composer.beginReply(collection(item.ref,'replies'),thread,view.name);
      }));
      const threadArea=el('div','dish-comment-replies');
      view.body.append(trigger,threadArea);list.append(view.article);
      if(thread.open)renderThread(item,state,threadArea,thread,trigger);
      else getCountFromServer(collection(item.ref,'replies')).then(result=>{
        if(trigger.isConnected&&!thread.open){thread.count=result.data().count;trigger.textContent=replyLabel(thread.count);trigger.hidden=!thread.count;}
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
  const native=!!document.querySelector('meta[name="hatri-native-app"]');
  const admitted=!native||(useD1&&window.HatriNativeCommunityReady===true);
  document.querySelectorAll('[data-recipe-comments]').forEach(section=>{
    if(admitted){mount(section);return;}
    // Preserve the public Comments section without a legacy Firebase fallback.
    if(!section.querySelector('[data-community-retry]')){
      const state=active.get(section);
      if(state){state.unsubscribe?.();for(const thread of state.threads.values())thread.unsubscribe?.();active.delete(section);}
      const title=el('h3','',t('title')),notice=el('p','dish-comment-hint',t('loadError'));
      const retry=button(document.documentElement.lang==='hi'?'फिर प्रयास करें':'Retry','btn',async()=>{await window.HatriRefreshCommunity?.();scan();});
      retry.dataset.communityRetry='1';
      section.replaceChildren(title,notice,retry);
    }
  });
}
onAuthStateChanged(auth,user=>{
  viewer=user?.isAnonymous?null:user;
  if(useD1){
    discussion.reset();
    for(const state of active.values()){
      state.snapshot=null;state.edits.clear();
      for(const thread of state.threads.values()){thread.unsubscribe?.();thread.unsubscribe=null;thread.draft='';}
      state.threads.clear();
      const list=state.section.querySelector('.dish-comment-list');if(list)list.textContent='…';
    }
  }
  for(const state of active.values()){state.authStatus();state.subscribe();}
});
document.addEventListener('hatri:community-readiness',scan);
new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});
new MutationObserver(()=>{for(const state of active.values())state.applyLocale();})
  .observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
scan();

}
startDiscussionUI(discussion);
