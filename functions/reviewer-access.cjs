'use strict';
module.exports=({onCall,options,HttpsError,db,admin,member,stamp,audit})=>({
 getPromoHubContentReviewers:onCall(options,async req=>{await member(req,true);const rows=await db.collection('contentReviewers').limit(100).get();return {reviewers:await Promise.all(rows.docs.map(async d=>{const p=(await db.doc('users/'+d.id).get()).data()||{};return {uid:d.id,active:d.data().active===true,displayName:p.displayName||p.email||'Account unavailable',email:p.email||''};}))};}),
 setPromoHubContentReviewer:onCall(options,async req=>{
  const actor=await member(req,true),uid=req.data?.uid,active=req.data?.active;
  if(typeof uid!=='string'||!/^[-a-zA-Z0-9_]{1,128}$/.test(uid)||typeof active!=='boolean')throw new HttpsError('invalid-argument','Choose an account and reviewer access.');
  const account=await admin.auth().getUser(uid);if(account.customClaims?.promohubAdmin===true)throw new HttpsError('failed-precondition','Administrators already have content-review access.');
  await db.runTransaction(async tx=>{const [p,deleted]=await Promise.all([tx.get(db.doc('users/'+uid)),tx.get(db.doc('accountDeletions/'+uid))]);if(!p.exists||deleted.exists||active&&(p.data().accountStatus!=='active'||account.disabled||!account.emailVerified))throw new HttpsError('failed-precondition','Reviewer access requires a verified active account.');tx.set(db.doc('contentReviewers/'+uid),{active,updatedBy:actor,updatedAt:stamp()});audit(tx,actor,active?'reviewer.granted':'reviewer.revoked',uid);});
  return {ok:true,active};
 })
});
