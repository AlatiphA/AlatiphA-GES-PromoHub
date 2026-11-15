(function(root){
 'use strict';
 const study=typeof module==='object'&&module.exports?require('./study-records.js'):root.PromoHubStudyRecords;
 const record=study.record,normalize=study.normalize;
 function rows(history,latest,owner,core){const recovered=record(latest,core);const older=(Array.isArray(history)?history:[]).filter(r=>!recovered||(r?.id?r.id!==recovered.id:r?.startedAtMs!==recovered.startedAtMs||r?.bankId&&r.bankId!==recovered.bankId));return study.merge(recovered?[recovered]:[],older,owner);}
 function total(rows){const questions=rows.reduce((n,r)=>n+r.total,0),correct=rows.reduce((n,r)=>n+r.correct,0);return {questions,correct,percent:questions?Math.round(correct/questions*100):null,attempts:rows.length,records:rows};}
 function summarize(records,filter='all'){
  const selected=records.filter(r=>filter==='all'||r.bankId===filter).slice().sort((a,b)=>b.finishedAtMs-a.finishedAtMs||String(a.id).localeCompare(String(b.id))),tests=selected.filter(r=>r.kind!=='revision'&&!/ - (?:mistake revision|weak-topic practice)/.test(r.title)),revisions=selected.filter(r=>!tests.includes(r)),topics=new Map(),questions=new Map(),missedBefore=new Set();let covered=0;
  for(const r of tests){if(!r.topics?.length)continue;covered++;for(const t of r.topics){const key=JSON.stringify([r.bankId,t.topic]);let row=topics.get(key);if(!row){row={bankId:r.bankId,title:r.title,topic:t.topic,correct:0,total:0,unanswered:0};topics.set(key,row);}row.correct+=t.correct;row.total+=t.total;row.unanswered+=t.unanswered;}}
  for(const r of selected)for(const q of r.detail||[]){const key=r.bankId+'|'+q.id;if(!q.correct)missedBefore.add(key);if(!questions.has(key))questions.set(key,{...q,bankId:r.bankId,key});}
  const currentRows=[...questions.values()],correct=currentRows.filter(q=>q.correct).length,current={questions:currentRows.length,correct,percent:currentRows.length?Math.round(correct/currentRows.length*100):null,corrected:currentRows.filter(q=>q.correct&&missedBefore.has(q.key)).length,missed:currentRows.filter(q=>!q.correct)};
  const topicRows=[...topics.values()].map(t=>({...t,percent:Math.round(t.correct/t.total*100),weak:t.total>=3&&Math.round(t.correct/t.total*100)<70})).sort((a,b)=>a.percent-b.percent||a.topic.localeCompare(b.topic));
  const stats=total(tests),n=Math.min(5,Math.floor(tests.length/2)),latest=n?total(tests.slice(0,n)).percent:null,previous=n?total(tests.slice(n,n*2)).percent:null;
  return {...stats,total:stats.questions,topics:topicRows,weak:topicRows.filter(t=>t.weak),covered,records:selected,tests:stats,revisions:total(revisions),current,comparison:n?{n,latest,previous,change:latest-previous}:null};
 }
 function weakBank(bank,topics,core){if(!core.validBank(bank))throw Error('Invalid question bank.');const names=new Set(topics),questions=bank.questions.filter(q=>names.has(q.topic.trim()));if(!questions.length)throw Error('These topics are not in the current question set. Choose another set or take a new practice test.');return {...bank,questions};}
 const api={record,normalize,rows,summarize,weakBank};if(typeof module==='object'&&module.exports)module.exports=api;root.PromoHubRevisionCore=api;
})(typeof window==='object'?window:globalThis);
