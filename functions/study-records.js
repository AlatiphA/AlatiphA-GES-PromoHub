/* Completed practice summaries contain outcomes, never protected question text. */
(function(root){
 'use strict';
 const text=(v,n)=>typeof v==='string'&&v.length<=n;
 const bank=v=>text(v,60)&&(!v||/^[-a-z0-9]+$/.test(v));
 function normalize(r,owner){
  if(!r||r.owner!==undefined&&r.owner!==owner||!text(r.title,500)||!bank(r.bankId||'')||!Number.isSafeInteger(r.startedAtMs)||r.startedAtMs<=0||!Number.isSafeInteger(r.finishedAtMs)||r.finishedAtMs<r.startedAtMs||!Number.isInteger(r.total)||r.total<1||r.total>100||!Number.isInteger(r.correct)||r.correct<0||r.correct>r.total||!Number.isInteger(r.unanswered)||r.unanswered<0||r.unanswered>r.total-r.correct)return null;
  const id=r.id||r.startedAtMs+'|'+(r.bankId||'');if(!text(id,180)||!/^[-a-zA-Z0-9_|]+$/.test(id))return null;
  const row={revisionSchema:2,id,owner,bankId:r.bankId||'',bankVersion:Number.isInteger(r.bankVersion)&&r.bankVersion>0?r.bankVersion:1,title:r.title,kind:r.kind==='revision'||r.kind!=='practice'&&/ - (?:mistake revision|weak-topic practice)/.test(r.title)?'revision':'practice',startedAtMs:r.startedAtMs,finishedAtMs:r.finishedAtMs,total:r.total,correct:r.correct,unanswered:r.unanswered,percent:Math.round(r.correct/r.total*100),topics:[],detail:[]};
  if(Array.isArray(r.topics)&&r.topics.length<=100){const names=new Set();let total=0,correct=0,unanswered=0;const valid=r.topics.every(t=>{if(!t||!text(t.topic,200)||!t.topic.trim()||names.has(t.topic)||!Number.isInteger(t.total)||t.total<1||!Number.isInteger(t.correct)||t.correct<0||t.correct>t.total||!Number.isInteger(t.unanswered)||t.unanswered<0||t.unanswered>t.total-t.correct)return false;names.add(t.topic);total+=t.total;correct+=t.correct;unanswered+=t.unanswered;return true;});if(valid&&total===r.total&&correct===r.correct&&unanswered===r.unanswered)row.topics=r.topics.map(t=>({topic:t.topic,total:t.total,correct:t.correct,unanswered:t.unanswered}));}
  if(Array.isArray(r.detail)&&r.detail.length===r.total){const ids=new Set();let correct=0,unanswered=0;const valid=r.detail.every(q=>{if(!q||!text(q.id,180)||!q.id||ids.has(q.id)||!text(q.topic,200)||typeof q.correct!=='boolean'||typeof q.unanswered!=='boolean'||q.correct&&q.unanswered)return false;ids.add(q.id);correct+=Number(q.correct);unanswered+=Number(q.unanswered);return true;});if(valid&&correct===r.correct&&unanswered===r.unanswered)row.detail=r.detail.map(q=>({id:q.id,topic:q.topic,correct:q.correct,unanswered:q.unanswered}));}
  return row;
 }
 function record(a,core){
  if(!core.validAttempt(a,a?.owner)||!a.finishedAtMs)return null;const topics=new Map();
  const detail=a.questions.map((q,i)=>{let t=topics.get(q.topic.trim());if(!t){t={topic:q.topic.trim(),correct:0,total:0,unanswered:0};topics.set(t.topic,t);}const correct=a.answers[i]===q.answer,unanswered=a.answers[i]===null;t.total++;t.correct+=Number(correct);t.unanswered+=Number(unanswered);return {id:q.id,topic:t.topic,correct,unanswered};});
  return normalize({...a,id:a.id||a.startedAtMs+'|'+a.bankId,...core.score(a),topics:[...topics.values()],detail},a.owner);
 }
 function merge(local,incoming,owner,limit=20){const rows=new Map();for(const raw of [...(Array.isArray(local)?local:[]),...(Array.isArray(incoming)?incoming:[])]){const row=normalize(raw,owner);if(row&&!rows.has(row.id))rows.set(row.id,row);}return [...rows.values()].sort((a,b)=>b.finishedAtMs-a.finishedAtMs||a.id.localeCompare(b.id)).slice(0,limit);}
 const api={normalize,record,merge};if(typeof module==='object'&&module.exports)module.exports=api;root.PromoHubStudyRecords=api;
})(typeof window==='object'?window:globalThis);
