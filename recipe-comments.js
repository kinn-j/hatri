/* Public comments for each stable Hatri recipe identity. */
import './auth.js';
import {getApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {getFirestore,collection,doc,addDoc,setDoc,deleteDoc,getDoc,getCountFromServer,onSnapshot,query,orderBy,limit,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const app=getApp(),auth=getAuth(app),db=getFirestore(app);
let viewer=null;
const active=new Map();
const style=document.createElement('style');
style.textContent=`
.dish-comments{margin:22px 0 8px;padding:16px 0;border-top:1px solid #9995;color:inherit}
.dish-comments h3{text-align:center;margin:0 0 14px;font-size:20px}
.dish-comment-list{max-height:390px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:3px}
.dish-comment{display:flex;gap:10px;align-items:flex-start;margin-bottom:18px;min-height:52px}
.dish-comment-avatar{width:42px;height:42px;flex:0 0 42px;border-radius:50%;object-fit:cover;background:#d7ece1}
.dish-comment-initial{display:grid;place-items:center;color:#19623e;font-weight:700}
.dish-comment-body{flex:1;min-width:0;font-size:14px;overflow-wrap:anywhere}
.dish-comment-body strong{margin-right:8px}.dish-comment-time{opacity:.65;font-size:12px}
.dish-comment-text{white-space:pre-wrap;margin:4px 0 0;line-height:1.4}
.dish-comment-like{border:0;background:none;color:inherit;min-width:48px;min-height:44px;display:grid;justify-items:center;cursor:pointer}
.dish-comment-like span{font-size:25px;line-height:1}.dish-comment-like[aria-pressed=true]{color:#df3962}
.dish-comment-compose{display:flex;gap:8px;margin:12px 0;align-items:center}
.dish-comment-compose input{flex:1;min-width:0;border:1px solid #99a8a0;border-radius:999px;padding:12px;background:transparent;color:inherit;font:inherit;font-size:14px}
.dish-comment-compose button,.dish-comment-more{background:#208457;color:#fff;border:0;border-radius:25px;padding:11px 14px;cursor:pointer}
.dish-comment-compose button:disabled{opacity:.5;cursor:default}.dish-comment-hint{font-size:13px;opacity:.8}
`;
document.head.append(style);
function elem(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function photo(user){
  if(/^https:\/\//.test(user.photo||'')){
    const image=elem('img','dish-comment-avatar');image.src=user.photo;image.alt='';image.referrerPolicy='no-referrer';return image;
  }
  return elem('span','dish-comment-avatar dish-comment-initial',(user.name||'H')[0].toUpperCase());
}
function age(value){if(!value?.toDate)return 'now';const m=Math.max(0,Math.floor((Date.now()-value.toDate().getTime())/60000));return m<1?'now':m<60?m+'m':m<1440?Math.floor(m/60)+'h':Math.floor(m/1440)+'d';}
function mount(section){
  if(active.has(section))return;
  const recipe=decodeURIComponent(section.dataset.recipeComments);
  const entries=collection(db,'recipeComments',encodeURIComponent(recipe),'entries');
  const list=elem('div','dish-comment-list','Loading comments…');list.setAttribute('aria-live','polite');
  const hint=elem('p','dish-comment-hint');
  const form=elem('form','dish-comment-compose'),input=elem('input'),post=elem('button','','Post');
  input.placeholder='Join the conversation…';input.maxLength=1000;input.setAttribute('aria-label','Write a public comment');post.type='submit';form.append(input,post);
  const more=elem('button','dish-comment-more','Show more comments');more.type='button';more.hidden=true;
  section.replaceChildren(elem('h3','','Comments'),list,more,hint,form);
  const state={unsubscribe:null,pageSize:30,busy:false};active.set(section,state);
  function authStatus(){hint.textContent=viewer?'Your name, profile photo and comment will be public.':'Sign in with Google to comment or like. Everyone can read comments.';input.disabled=!viewer;post.disabled=!viewer||state.busy;input.placeholder=viewer?'Join the conversation…':'Sign in to join the conversation';}
  state.authStatus=authStatus;authStatus();
  async function updateLike(button,count,ref){
    const likes=collection(ref,'likes'),mine=viewer?doc(likes,viewer.uid):null;
    try{
      const [total,selected]=await Promise.all([getCountFromServer(likes),mine?getDoc(mine):Promise.resolve(null)]);
      if(!button.isConnected)return;
      count.textContent=String(total.data().count);
      button.setAttribute('aria-pressed',String(!!selected?.exists()));
    }catch{if(button.isConnected)count.textContent='–';}
    button.onclick=async()=>{
      if(!viewer){hint.textContent='Sign in with Google to like comments.';return;}
      if(button.disabled)return;
      button.disabled=true;
      try{
        const target=doc(likes,viewer.uid);
        if(button.getAttribute('aria-pressed')==='true')await deleteDoc(target);
        else await setDoc(target,{createdAt:serverTimestamp()});
        await updateLike(button,count,ref);
      }catch{hint.textContent='Could not update like. Try again.';}
      finally{button.disabled=false;}
    };
  }
  function subscribe(){
    state.unsubscribe?.();
    state.unsubscribe=onSnapshot(query(entries,orderBy('createdAt','desc'),limit(state.pageSize)),snap=>{
      list.replaceChildren();more.hidden=snap.size<state.pageSize;
      if(snap.empty)list.append(elem('p','dish-comment-hint','No comments yet. Start the conversation!'));
      snap.forEach(item=>{
        const data=item.data(),row=elem('article','dish-comment'),body=elem('div','dish-comment-body');
        const name=elem('strong','',data.name||'Hatri cook');name.translate=false;
        const time=elem('span','dish-comment-time',age(data.createdAt));
        const message=elem('p','dish-comment-text',data.text||'');message.translate=false;
        body.append(name,time,message);
        const heart=elem('button','dish-comment-like');heart.type='button';heart.setAttribute('aria-label','Like comment by '+(data.name||'Hatri cook'));heart.setAttribute('aria-pressed','false');
        const count=elem('small','','…');heart.append(elem('span','','♡'),count);
        row.append(photo(data),body,heart);list.append(row);updateLike(heart,count,item.ref);
      });
    },()=>{list.textContent='Comments could not load. Check your connection or database permissions.';});
  }
  state.subscribe=subscribe;more.onclick=()=>{state.pageSize+=30;subscribe();};
  form.onsubmit=async event=>{
    event.preventDefault();const message=input.value.trim(),user=viewer;
    if(!user||!message||state.busy)return;
    state.busy=true;post.disabled=true;
    try{
      await addDoc(entries,{uid:user.uid,name:(user.displayName||'Hatri cook').slice(0,100),photo:(user.photoURL||'').slice(0,2048),text:message,createdAt:serverTimestamp()});
      input.value='';hint.textContent='Comment published.';
    }catch{hint.textContent='Could not post. Please try again.';}
    finally{state.busy=false;post.disabled=!viewer;}
  };
  subscribe();
}
function scan(){
  for(const [element,state] of active){if(!element.isConnected){state.unsubscribe?.();active.delete(element);}}
  document.querySelectorAll('[data-recipe-comments]').forEach(mount);
}
onAuthStateChanged(auth,user=>{viewer=user;for(const state of active.values()){state.authStatus();state.subscribe();}});
new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});scan();
