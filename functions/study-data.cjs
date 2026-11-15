'use strict';
const records=require('./study-records.js'),subscriptions=require('./subscriptions.cjs');
module.exports=({onCall,options,HttpsError,db,admin,member})=>({
 syncPromoHubPracticeResults:onCall({...options,maxInstances:3,timeoutSeconds:60},async req=>{
  const uid=await member(req),data=req.data||{};
  if(data.ownerUid!==uid||!Array.isArray(data.records)||data.records.length>20)throw new HttpsError('invalid-argument','Invalid practice sync request.');
  const [user,profile,deletion]=await Promise.all([admin.auth().getUser(uid),db.doc('users/'+uid).get(),db.doc('accountDeletions/'+uid).get()]);
  if(user.disabled||!user.emailVerified||deletion.exists||!(subscriptions.cloud(profile.data())||user.customClaims?.promohubAdmin===true&&profile.data()?.accountStatus==='active'))throw new HttpsError('permission-denied','Cloud practice syncing requires active paid or administrator access. Local results are retained.');
  const incoming=data.records.map(row=>records.normalize(row,uid));
  if(incoming.some((row,i)=>!row||row.owner!==data.records[i].owner||row.finishedAtMs>Date.now()+300000)||new Set(incoming.map(r=>r.id)).size!==incoming.length)throw new HttpsError('invalid-argument','Invalid completed practice result.');
  const collection=db.collection('users/'+uid+'/practiceResults');
  await db.runTransaction(async tx=>{
   const state=await tx.get(db.doc('users/'+uid)),deleted=await tx.get(db.doc('accountDeletions/'+uid));
   if(deleted.exists||!(subscriptions.cloud(state.data())||user.customClaims?.promohubAdmin===true&&state.data()?.accountStatus==='active'))throw new HttpsError('permission-denied','Practice sync access changed.');
   const refs=incoming.map(r=>collection.doc(r.id)),existing=await Promise.all(refs.map(ref=>tx.get(ref)));
   // First acknowledged result is immutable. A repeated upload cannot regrade it.
   incoming.forEach((row,i)=>{if(!existing[i].exists)tx.set(refs[i],row);});
  });
  const snapshot=await collection.orderBy('finishedAtMs','desc').limit(20).get();
  return {acknowledged:incoming.map(r=>r.id),records:snapshot.docs.map(d=>records.normalize(d.data(),uid)).filter(Boolean)};
 })
});
