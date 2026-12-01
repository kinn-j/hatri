/* Run with the Firebase Auth + Firestore emulators; never against production. */
const assert=require('node:assert/strict');
const {initializeApp,deleteApp}=require('firebase/app');
const {getAuth,connectAuthEmulator,createUserWithEmailAndPassword,signInAnonymously,signOut}=require('firebase/auth');
const {
  getFirestore,connectFirestoreEmulator,collection,doc,addDoc,setDoc,updateDoc,
  deleteDoc,getDoc,getDocs,query,orderBy,serverTimestamp
}=require('firebase/firestore');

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
const denied=promise=>assert.rejects(promise,error=>error.code==='permission-denied');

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

  const reply=await addDoc(collection(otherComment,'replies'),{
    uid:otherUser.uid,name:'Another Cook',photo:'',text:'Thanks!',createdAt:serverTimestamp()
  });
  await denied(addDoc(collection(guest.db,comment.path,'replies'),{
    uid:guestUser.uid,name:'Guest',photo:'',text:'Guest reply',createdAt:serverTimestamp()
  }));
  assert.equal((await getDocs(collection(guest.db,comment.path,'replies'))).size,1);
  await denied(updateDoc(doc(owner.db,reply.path),{text:'Hijacked',editedAt:serverTimestamp()}));
  await denied(deleteDoc(doc(owner.db,reply.path)));
  await denied(deleteDoc(doc(guest.db,reply.path)));
  await updateDoc(reply,{text:'Edited reply',editedAt:serverTimestamp()});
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

  await updateDoc(comment,{text:'',name:'',photo:'',deletedAt:serverTimestamp()});
  const deleted=(await getDoc(doc(guest.db,comment.path))).data();
  assert.equal(deleted.text,'');
  assert.ok(deleted.deletedAt);
  assert.equal((await getDocs(collection(guest.db,comment.path,'replies'))).size,1);
  await denied(updateDoc(comment,{text:'Undelete',editedAt:serverTimestamp()}));

  await signOut(owner.auth);
  await signOut(other.auth);
  await signOut(guest.auth);
  console.log('Comment Firestore emulator checks passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;})
  .finally(()=>Promise.all([owner.app,other.app,guest.app,visitor.app].map(deleteApp)));
