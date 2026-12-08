/* Run with the Firebase Auth + Firestore emulators; never against production. */
const assert=require('node:assert/strict');
const path=require('node:path');
const {createRequire}=require('node:module');
const {initializeApp,deleteApp}=require('firebase/app');
const {getAuth,connectAuthEmulator,createUserWithEmailAndPassword,signInAnonymously,signOut}=require('firebase/auth');
const {
  getFirestore,connectFirestoreEmulator,collection,doc,addDoc,setDoc,updateDoc,
  deleteDoc,getDoc,getDocs,query,orderBy,limit,onSnapshot,serverTimestamp
}=require('firebase/firestore');
const fromFunctions=createRequire(path.join(__dirname,'../functions/package.json'));
const {initializeApp:initializeAdminApp,deleteApp:deleteAdminApp}=fromFunctions('firebase-admin/app');
const {getFirestore:getAdminFirestore}=fromFunctions('firebase-admin/firestore');
const {removeDeletedMessageBranch}=require('../functions/comment-cascade.cjs');

const project=process.env.GCLOUD_PROJECT;
assert.ok(project?.startsWith('demo-'),'Comment rules tests require a disposable demo project');
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);

function client(name){
  const app=initializeApp({projectId:project,apiKey:'demo-api-key',authDomain:project+'.firebaseapp.com'},name);
  const auth=getAuth(app);
  connectAuthEmulator(auth,'http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true});
  const db=getFirestore(app);
  connectFirestoreEmulator(db,'127.0.0.1',Number(process.env.FIRESTORE_EMULATOR_HOST.split(':')[1]));
  return {app,auth,db};
}
const owner=client('comment-owner'),other=client('comment-other'),guest=client('comment-guest'),visitor=client('comment-visitor');
const adminApp=initializeAdminApp({projectId:project},'comment-cascade-test');
const adminDb=getAdminFirestore(adminApp);
const denied=promise=>assert.rejects(promise,error=>error.code==='permission-denied');

// Wait for the actual live query used by the website, not just a one-off read.
function waitForReply(queryRef,predicate){
  return new Promise((resolve,reject)=>{
    let unsubscribe=()=>{};
    const timeout=setTimeout(()=>{unsubscribe();reject(new Error('Live reply snapshot timed out'));},15000);
    const finish=(error,snapshot)=>{clearTimeout(timeout);unsubscribe();if(error)reject(error);else resolve(snapshot);};
    unsubscribe=onSnapshot(queryRef,snapshot=>{if(predicate(snapshot))finish(null,snapshot);},error=>finish(error));
  });
}

async function main(){
  const ownerUser=(await createUserWithEmailAndPassword(owner.auth,'owner@example.test','Disposable-fixture-2026')).user;
  const otherUser=(await createUserWithEmailAndPassword(other.auth,'other@example.test','Disposable-fixture-2026')).user;
  const guestUser=(await signInAnonymously(guest.auth)).user;
  const comments=collection(owner.db,'recipeComments','Test%20Soup','entries');
  const publicComments=collection(visitor.db,'recipeComments','Test%20Soup','entries');
  const guestComments=collection(guest.db,'recipeComments','Test%20Soup','entries');
  const foreignComments=collection(other.db,'recipeComments','Test%20Soup','entries');
  const comment=await addDoc(comments,{
    uid:ownerUser.uid,name:'Test Cook',photo:'',text:'Original comment',createdAt:serverTimestamp()
  });
  assert.equal((await getDocs(query(publicComments,orderBy('createdAt','desc')))).size,1);
  await denied(addDoc(publicComments,{
    uid:'visitor',name:'Visitor',photo:'',text:'Anonymous post',createdAt:serverTimestamp()
  }));
  await denied(addDoc(guestComments,{
    uid:guestUser.uid,name:'Guest',photo:'',text:'Guest cannot comment',createdAt:serverTimestamp()
  }));
  await denied(updateDoc(doc(foreignComments,comment.id),{text:'Changed by other',editedAt:serverTimestamp()}));
  await denied(updateDoc(doc(guest.db,comment.path),{text:'Guest edit',editedAt:serverTimestamp()}));
  await denied(deleteDoc(doc(other.db,comment.path)));
  await denied(deleteDoc(doc(guest.db,comment.path)));
  await denied(updateDoc(comment,{name:'Impersonated',editedAt:serverTimestamp()}));
  await updateDoc(comment,{text:'Edited by owner',editedAt:serverTimestamp()});
  assert.equal((await getDoc(doc(guest.db,comment.path))).data().text,'Edited by owner');

  const otherComment=doc(other.db,comment.path);
  const likes=collection(otherComment,'likes');
  await setDoc(doc(likes,otherUser.uid),{createdAt:serverTimestamp()});
  assert.equal((await getDocs(collection(guest.db,comment.path,'likes'))).size,1);
  await denied(setDoc(doc(likes,ownerUser.uid),{createdAt:serverTimestamp()}));
  await deleteDoc(doc(likes,otherUser.uid));
  const guestLike=doc(guest.db,comment.path,'likes',guestUser.uid);
  await setDoc(guestLike,{createdAt:serverTimestamp()});
  await denied(setDoc(guestLike,{createdAt:serverTimestamp()}));
  await deleteDoc(guestLike);
  await denied(setDoc(doc(visitor.db,comment.path,'likes','unsigned'),{createdAt:serverTimestamp()}));

  const liveReplies=query(collection(visitor.db,comment.path,'replies'),orderBy('createdAt','desc'),limit(20));
  assert.equal((await waitForReply(liveReplies,snapshot=>snapshot.empty)).size,0);
  const livePosted=waitForReply(liveReplies,snapshot=>snapshot.docs.some(item=>item.data().text==='Thanks!'));
  const reply=await addDoc(collection(otherComment,'replies'),{
    uid:otherUser.uid,name:'Another Cook',photo:'',text:'Thanks!',createdAt:serverTimestamp()
  });
  assert.equal((await livePosted).docs[0].id,reply.id);
  await denied(addDoc(collection(guest.db,comment.path,'replies'),{
    uid:guestUser.uid,name:'Guest',photo:'',text:'Guest reply',createdAt:serverTimestamp()
  }));
  assert.equal((await getDocs(collection(guest.db,comment.path,'replies'))).size,1);
  await denied(updateDoc(doc(owner.db,reply.path),{text:'Hijacked',editedAt:serverTimestamp()}));
  await denied(deleteDoc(doc(owner.db,reply.path)));
  await denied(deleteDoc(doc(guest.db,reply.path)));
  const liveEdited=waitForReply(liveReplies,snapshot=>snapshot.docs.some(item=>item.id===reply.id&&item.data().text==='Edited reply'));
  await updateDoc(reply,{text:'Edited reply',editedAt:serverTimestamp()});
  assert.equal((await liveEdited).docs[0].data().text,'Edited reply');
  await setDoc(doc(other.db,reply.path,'likes',otherUser.uid),{createdAt:serverTimestamp()});
  assert.equal((await getDocs(collection(guest.db,reply.path,'likes'))).size,1);

  const report=doc(other.db,comment.path,'reports',otherUser.uid);
  await setDoc(report,{reason:'spam',createdAt:serverTimestamp()});
  await denied(setDoc(doc(guest.db,comment.path,'reports',guestUser.uid),{
    reason:'spam',createdAt:serverTimestamp()
  }));
  assert.ok((await getDoc(report)).exists());
  await denied(getDoc(doc(owner.db,comment.path,'reports',otherUser.uid)));
  await denied(getDocs(collection(guest.db,comment.path,'reports')));
  await denied(setDoc(doc(other.db,comment.path,'reports',ownerUser.uid),{
    reason:'spam',createdAt:serverTimestamp()
  }));
  await denied(setDoc(doc(other.db,comment.path,'reports',otherUser.uid),{
    reason:'other',createdAt:serverTimestamp()
  }));

  await denied(updateDoc(comment,{text:'',name:'',photo:'',deletedAt:serverTimestamp()}));
  await setDoc(guestLike,{createdAt:serverTimestamp()});
  await setDoc(doc(owner.db,reply.path,'reports',ownerUser.uid),{reason:'other',createdAt:serverTimestamp()});
  await deleteDoc(comment);
  assert.equal((await getDoc(doc(visitor.db,comment.path))).exists(),false);
  // Firestore retains subcollections on deletion, but public rules must hide
  // orphaned replies/likes until the trusted deletion trigger has run.
  await denied(getDocs(collection(guest.db,comment.path,'replies')));
  await denied(getDocs(collection(guest.db,reply.path,'likes')));
  await denied(setDoc(doc(guest.db,comment.path,'likes',guestUser.uid),{createdAt:serverTimestamp()}));
  assert.equal((await adminDb.collection(comment.path+'/replies').get()).size,1);
  await removeDeletedMessageBranch(adminDb,adminDb.doc(comment.path));
  assert.equal((await adminDb.collection(comment.path+'/replies').get()).size,0);
  assert.equal((await adminDb.collection(comment.path+'/likes').get()).size,0);
  assert.equal((await adminDb.collection(comment.path+'/reports').get()).size,0);
  assert.equal((await adminDb.collection(reply.path+'/likes').get()).size,0);
  assert.equal((await adminDb.collection(reply.path+'/reports').get()).size,0);
  await removeDeletedMessageBranch(adminDb,adminDb.doc(comment.path)); // safe retry

  const secondComment=await addDoc(comments,{
    uid:ownerUser.uid,name:'Test Cook',photo:'',text:'Another thread',createdAt:serverTimestamp()
  });
  const secondReply=await addDoc(collection(other.db,secondComment.path,'replies'),{
    uid:otherUser.uid,name:'Another Cook',photo:'',text:'A reply',createdAt:serverTimestamp()
  });
  await setDoc(doc(owner.db,secondReply.path,'likes',ownerUser.uid),{createdAt:serverTimestamp()});
  await deleteDoc(secondReply);
  await denied(getDocs(collection(visitor.db,secondReply.path,'likes')));
  await removeDeletedMessageBranch(adminDb,adminDb.doc(secondReply.path));
  assert.equal((await adminDb.collection(secondReply.path+'/likes').get()).size,0);
  assert.ok((await getDoc(secondComment)).exists());

  // Primary cutover fence is admin-controlled and protects stale clients.
  const ownerPref=doc(owner.db,'users',ownerUser.uid,'preferences','app');
  const otherPref=doc(other.db,'users',otherUser.uid,'preferences','app');
  const ownerLock=doc(owner.db,'users',ownerUser.uid,'storageControl','primary');
  const adminLock=adminDb.doc(ownerLock.path);
  const preferences={core:{have:{salt:1}},filters:{},choices:{},ratings:{},updatedAt:serverTimestamp()};
  await setDoc(ownerPref,preferences);
  await setDoc(otherPref,preferences);
  await denied(setDoc(ownerLock,{mode:'frozen',epoch:'test-epoch-123456789'}));
  await adminLock.set({mode:'frozen',epoch:'test-epoch-123456789'});
  assert.equal((await getDoc(ownerLock)).data().mode,'frozen');
  await denied(getDoc(doc(other.db,ownerLock.path)));
  await denied(getDoc(doc(guest.db,ownerLock.path)));
  await denied(updateDoc(ownerLock,{mode:'unlocked'}));
  await denied(deleteDoc(ownerLock));
  await denied(updateDoc(ownerPref,{core:{have:{water:1}}}));
  await denied(deleteDoc(ownerPref));
  await denied(setDoc(doc(owner.db,'users',ownerUser.uid,'preferences','legacy'),preferences));
  assert.equal((await getDoc(ownerPref)).data().core.have.salt,1);
  await updateDoc(otherPref,{core:{have:{water:1}}});
  await adminLock.set({malformed:true});
  await denied(updateDoc(ownerPref,{core:{have:{water:1}}}));
  // Test rollback of the fence only, with no D1 primary writes in this emulator.
  await adminLock.delete();
  await updateDoc(ownerPref,{core:{have:{water:1}}});
  assert.equal((await getDoc(ownerPref)).data().core.have.water,1);
  console.log('Primary storage Firestore write-fence checks passed.');

  await signOut(owner.auth);
  await signOut(other.auth);
  await signOut(guest.auth);
  console.log('Comment Firestore emulator checks passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;})
  .finally(()=>Promise.all([
    ...[owner.app,other.app,guest.app,visitor.app].map(deleteApp),deleteAdminApp(adminApp)
  ]));
