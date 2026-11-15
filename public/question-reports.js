'use strict';
function questionReportControl(question,attempt){
 const details=quizEl('details',undefined,'questionReportForm');details.append(quizEl('summary','Report a question error'));
 if(!securityLocalOwner){details.append(quizEl('p','Sign in to report a question.'));return details;}
 const uid=securityLocalOwner,form=quizEl('form'),category=quizEl('select'),comment=quizEl('textarea'),suggestion=quizEl('textarea'),send=quizEl('button','Save and send report'),status=quizEl('p');
 for(const [value,label] of [['answer','Answer'],['explanation','Explanation'],['wording','Wording'],['other','Other']]){const option=quizEl('option',label);option.value=value;category.append(option);}
 for(const [label,input] of [['Issue',category],['What needs checking?',comment],['Suggested correction (optional)',suggestion]]){const wrap=quizEl('label',label);wrap.append(input);form.append(wrap);}comment.required=true;comment.maxLength=suggestion.maxLength=1500;comment.rows=suggestion.rows=3;send.type='submit';status.setAttribute('role','status');form.append(send,status);details.append(form);
 form.onsubmit=async event=>{event.preventDefault();if(uid!==securityLocalOwner)return;send.disabled=true;try{
  const payload={ownerUid:uid,bankId:attempt.bankId,bankVersion:attempt.bankVersion,questionId:question.id,category:category.value,comment:comment.value.trim(),suggestion:suggestion.value.trim(),snapshot:{prompt:question.prompt,options:question.options.slice(),correctAnswer:question.options[question.answer],explanation:question.explanation,source:question.source}};
  window.PromoHubReports.enqueue(payload);status.textContent='Saved on this device. Pending reports send when this account reconnects.';comment.disabled=suggestion.disabled=category.disabled=true;await window.PromoHubReports.retry();if(uid===securityLocalOwner)status.textContent=window.PromoHubReports.has(payload)?'Saved and waiting to send. Open My question reports for details.':'Report submitted. Your answer and original score are unchanged.';
 }catch(error){if(uid===securityLocalOwner){status.textContent=error.message;send.disabled=false;}}};
 return details;
}
window.PromoHubReports=(()=>{
 const key=(name,uid)=>'ges-promohub-report-'+name+'-'+uid;
 const identity=r=>JSON.stringify([r.bankId,r.bankVersion,r.questionId]);
 let busy=false,ticket=0,uid='',timer=null,delay=30000,nextRetryAt=0,dialog=null,body=null,loaded=[],cursor=null,message='';
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 function scope(){const next=securityLocalOwner||'';if(next!==uid){uid=next;ticket++;busy=false;clearTimeout(timer);timer=null;delay=30000;nextRetryAt=0;loaded=[];cursor=null;message='';if(dialog?.open)dialog.close();}}
 function pending(){scope();if(!uid)return [];try{const rows=JSON.parse(localStorage.getItem(key('pending',uid))||'[]');if(!Array.isArray(rows)||rows.length>50)throw Error();return rows.filter(r=>r.ownerUid===uid);}catch{throw Error('Saved reports could not be read. Keep this browser data and contact support.');}}
 function save(rows){localStorage.setItem(key('pending',uid),JSON.stringify(rows));}
 function has(payload){return pending().some(r=>identity(r)===identity(payload));}
 function enqueue(payload){scope();if(!uid||payload.ownerUid!==uid)throw Error('Sign in to the account that created this report.');const rows=pending();if(has(payload))return;if(rows.length>=50)throw Error('There are 50 reports waiting to send. Reconnect and send them first.');rows.push(payload);save(rows);schedule(500);}
 function available(){return uid&&cloudUser?.uid===uid&&cloudUser.emailVerified&&securityProfile?.accountStatus==='active'&&navigator.onLine!==false;}
 function schedule(ms=500){clearTimeout(timer);timer=null;if(available()&&!busy)timer=setTimeout(()=>{timer=null;void flush();},Math.max(ms,nextRetryAt-Date.now()));}
 async function flush(manual=false){
  scope();if(busy||!available())return;const epoch=ticket,owner=uid;busy=true;clearTimeout(timer);
  try{for(const row of pending()){if(epoch!==ticket||owner!==securityLocalOwner)return;let bound;await Promise.race([securityCall('submitPromoHubQuestionReport',row),new Promise((_,reject)=>{bound=setTimeout(()=>reject(Error('Report submission timed out. The saved report is retained.')),15000);})]).finally(()=>clearTimeout(bound));if(epoch!==ticket||owner!==securityLocalOwner)return;save(pending().filter(r=>identity(r)!==identity(row)));delay=30000;nextRetryAt=0;}message='Pending reports submitted.';}
  catch(error){if(epoch===ticket){message=error.message||'Reports remain saved. Reconnect and retry.';nextRetryAt=Date.now()+(manual?30000:delay);delay=Math.min(300000,manual?60000:delay*2);}}
  finally{if(epoch===ticket){busy=false;if(dialog?.open)render();try{if(pending().length)schedule();}catch(error){message=error.message;}}}
 }
 function button(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b;}
 function render(){
  if(!dialog?.open)return;body.replaceChildren();body.append(el('p',message||'Reports are separate from your answers and scores. Reviewer responses appear here.'));
  const rows=pending();if(rows.length){body.append(el('h3','Pending on this device'),button('Retry pending reports',()=>flush(true)));for(const r of rows){const card=el('article');card.className='reportCard';card.append(el('strong',r.snapshot.prompt),el('p',r.comment));body.append(card);}}
  body.append(el('h3','Submitted reports'));if(!loaded.length)body.append(el('p',navigator.onLine?'No submitted reports loaded.':'Connect to refresh submitted reports.'));
  for(const r of loaded){const card=el('details');card.className='reportCard';card.append(el('summary',(r.status==='open'?'Submitted':r.status==='reviewed'?'Reviewed':r.status==='dismissed'?'Closed':r.status)+' · '+(r.reportedSnapshot?.prompt||r.questionId)),el('p',r.comment));if(r.reviewNote)card.append(el('strong','Reviewer response'),el('p',r.reviewNote));body.append(card);}
  if(cursor)body.append(button('Load more reports',()=>load(true)));
 }
 async function load(more=false){scope();const owner=uid,epoch=ticket;if(!available()){message='Offline: showing saved reports for this account.';render();return;}
  try{let bound;const result=await Promise.race([securityCall('getPromoHubMyQuestionReports',{cursor:more?cursor:null}),new Promise((_,reject)=>{bound=setTimeout(()=>reject(Error('Report refresh timed out. Saved reports are retained.')),15000);})]).finally(()=>clearTimeout(bound));if(epoch!==ticket||owner!==securityLocalOwner)return;loaded=more?loaded.concat(result.reports):result.reports;cursor=result.nextCursor;localStorage.setItem(key('cache',uid),JSON.stringify(loaded.slice(0,100)));message='';render();}
  catch(error){if(epoch===ticket){message=error.message||'Could not refresh submitted reports.';render();}}
 }
 function open(){scope();if(!uid){showAuth();return;}if(!dialog){dialog=el('dialog');dialog.className='downloadsDialog';const heading=el('div');heading.className='downloadsHeading';heading.append(el('h2','My question reports'),button('Close',()=>dialog.close()));body=el('div');body.className='downloadsBody';dialog.append(heading,body);document.body.append(dialog);}try{loaded=JSON.parse(localStorage.getItem(key('cache',uid))||'[]');}catch{loaded=[];}dialog.showModal();render();void flush();void load();}
 function update(){scope();if(available())schedule(500);}
 window.addEventListener('online',update);window.addEventListener('offline',()=>{clearTimeout(timer);timer=null;});
 document.getElementById('myQuestionReportsOpen')?.addEventListener('click',open);
 return {enqueue,has,open,update,retry:()=>flush(true)};
})();
