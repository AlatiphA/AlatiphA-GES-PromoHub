'use strict';
// Read-only source preparation. Paid question payloads are written only to the ignored local folder.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const auth=require(path.join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
const project='alatipha-ges-pasco',base='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/';
function decode(v){if(v.stringValue!==undefined)return v.stringValue;if(v.integerValue!==undefined)return Number(v.integerValue);if(v.doubleValue!==undefined)return v.doubleValue;if(v.booleanValue!==undefined)return v.booleanValue;if(v.mapValue)return Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,decode(x)]));if(v.arrayValue)return (v.arrayValue.values||[]).map(decode);return null;}
async function main(){
 const account=auth.getGlobalDefaultAccount();if(!account)throw Error('Firebase CLI sign-in is required.');const credential=await auth.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);
 async function get(relative){const response=await fetch(base+relative,{headers:{Authorization:'Bearer '+credential.access_token},signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('GES source read failed with HTTP '+response.status);return response.json();}
 const document=await get('protectedLibrary/current'),manifest=decode({mapValue:{fields:document.fields}}),protectedBanks=JSON.parse(manifest.practiceJson).banks;
 const sample=require('../reference-ges-pasco/practice-bank.json').banks,published=[];let next='';do{const result=await get('quizBanks?pageSize=100'+(next?'&pageToken='+encodeURIComponent(next):''));for(const doc of result.documents||[])published.push(decode({mapValue:{fields:doc.fields}}));next=result.nextPageToken||'';}while(next);
 const merge=require('../reference-ges-pasco/quiz-admin-core.js').merge,banks=merge(sample.concat(protectedBanks),published);
 const result=banks.map(b=>({schema:1,id:'ges-'+b.id,title:b.title,access:'full',version:b.version||1,questions:b.questions.map(q=>({...q,answerBasis:q.answerBasis==='reviewed'?'reviewed':'book'}))}));
 if(result.some(b=>b.id.length>60))throw Error('A source bank ID needs an explicit short name before importing.');
 const folder=path.join(__dirname,'port-material');fs.mkdirSync(folder,{recursive:true});const raw=JSON.stringify({schema:1,sourceProject:project,sourceEdition:manifest.editionId,preparedAt:new Date().toISOString(),banks:result});fs.writeFileSync(path.join(folder,'ges-reviewed-papers.json'),raw);
 const summary={sourceProject:project,sourceEdition:manifest.editionId,sha256:crypto.createHash('sha256').update(raw).digest('hex'),banks:result.map(b=>({id:b.id,title:b.title,questions:b.questions.length,version:b.version})),questions:result.reduce((n,b)=>n+b.questions.length,0),maxPrompt:Math.max(...result.flatMap(b=>b.questions.map(q=>q.prompt.length))),maxOption:Math.max(...result.flatMap(b=>b.questions.flatMap(q=>q.options.map(o=>o.length)))),maxExplanation:Math.max(...result.flatMap(b=>b.questions.map(q=>q.explanation.length)))};
 fs.writeFileSync(path.join(folder,'source-summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
