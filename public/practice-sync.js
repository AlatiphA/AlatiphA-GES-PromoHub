/* Durable per-account practice outbox. Unfinished attempts never leave this device. */
window.PromoHubPracticeSync=(()=>{
 'use strict';
 const core=window.PromoHubStudyRecords;let owner='',epoch=0,pending={},known=[],busy=false,timer=null,delay=30000,nextRetryAt=0,storageFailed=false,blockedRead=false;
 const key=(name,uid=owner)=>'ges-promohub-practice-'+name+'-'+uid;
 const read=(name,fallback)=>{try{return JSON.parse(localStorage.getItem(key(name)))??fallback;}catch{blockedRead=true;return fallback;}};
 const historyKey=()=> 'ges-promohub-quiz-history-user-'+owner;
 function allowed(){return !!owner&&owner===securityLocalOwner&&cloudUser?.uid===owner&&cloudReady&&subscriptionCloudAllowed()&&navigator.onLine!==false;}
 function save(){if(blockedRead){storageFailed=true;window.PromoHubSync?.localFailure();return;}try{localStorage.setItem(key('pending'),JSON.stringify(pending));localStorage.setItem(key('known'),JSON.stringify(known.slice(-2000)));storageFailed=false;}catch{storageFailed=true;window.PromoHubSync?.localFailure();}}
 function scope(){const uid=typeof securityLocalOwner==='string'?securityLocalOwner:'';if(uid===owner)return;epoch++;clearTimeout(timer);timer=null;owner=uid;blockedRead=false;pending=uid?read('pending',{}):{};known=uid?read('known',[]):[];if(!pending||Array.isArray(pending)||typeof pending!=='object'){pending={};blockedRead=true;}if(!Array.isArray(known)){known=[];blockedRead=true;}busy=false;delay=30000;nextRetryAt=0;storageFailed=blockedRead;if(blockedRead)window.PromoHubSync?.localFailure();}
 function queue(rows){scope();if(!owner||blockedRead)return;let changed=false;for(const row of core.merge(rows,[],owner,2000)){if(known.includes(row.id))continue;pending[row.id]=row;known.push(row.id);changed=true;window.PromoHubSync?.dirty('practice|'+row.id);}if(changed){save();schedule(500);}}
 function schedule(ms=500){clearTimeout(timer);timer=null;if(!allowed()||busy||storageFailed)return;timer=setTimeout(()=>{timer=null;void sync();},Math.max(ms,nextRetryAt-Date.now()));}
 async function sync(manual=false){
  scope();if(storageFailed)save();if(busy||!allowed()||storageFailed)return;clearTimeout(timer);timer=null;const uid=owner,ticket=epoch;busy=true;let tokens=[];
  try{
   do{
    const batch=Object.values(pending).slice(0,20);tokens=batch.map(row=>({id:row.id,token:window.PromoHubSync?.begin('practice|'+row.id)}));
    let timeout;const result=await Promise.race([securityCall('syncPromoHubPracticeResults',{ownerUid:uid,records:batch}),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Practice sync timed out. Saved results are retained.')),15000);})]).finally(()=>clearTimeout(timeout));
    if(ticket!==epoch||uid!==securityLocalOwner||!allowed())return;
    const ack=new Set(result.acknowledged||[]),local=JSON.parse(localStorage.getItem(historyKey())||'[]');
    try{localStorage.setItem(historyKey(),JSON.stringify(core.merge(result.records,local,uid)));}catch(error){storageFailed=true;window.PromoHubSync?.localFailure();throw error;}
    const before={...pending};for(const {id} of tokens)if(ack.has(id))delete pending[id];save();if(storageFailed){pending=before;throw Error('Practice results could not be saved on this device.');}
    for(const {id,token} of tokens)window.PromoHubSync?.complete(token,ack.has(id));tokens=[];window.PromoHubSync?.received();window.dispatchEvent(new Event('promohub-practice-updated'));delay=30000;nextRetryAt=0;
    if(!batch.length||!ack.size)break;
   }while(Object.keys(pending).length&&ticket===epoch&&allowed());
  }catch(error){if(ticket===epoch){for(const {token} of tokens)window.PromoHubSync?.complete(token,false);nextRetryAt=Date.now()+(manual?30000:delay);delay=Math.min(300000,manual?60000:delay*2);}}
  finally{if(ticket===epoch){busy=false;if(Object.keys(pending).length)schedule();}}
 }
 function update(){scope();if(!owner)return;let rows=[];try{rows=JSON.parse(localStorage.getItem(historyKey()))||[];}catch{}queue(rows);if(allowed()&&!busy)schedule(500);}
 window.addEventListener('online',update);window.addEventListener('offline',()=>{clearTimeout(timer);timer=null;});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')update();});
 window.addEventListener('storage',e=>{if(e.key?.startsWith('ges-promohub-quiz-history')){scope();queue(readHistory());}});
 function readHistory(){try{return JSON.parse(localStorage.getItem(historyKey()))||[];}catch{return [];}}
 document.addEventListener('DOMContentLoaded',update);
 return {queue,update,retry:()=>sync(true),pending:()=>Object.keys(pending).length};
})();
