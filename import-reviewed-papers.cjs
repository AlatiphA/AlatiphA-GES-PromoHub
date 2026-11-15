'use strict';
// Run only after deploying the full-library checks in functions/quizzes.cjs.
// No source question payload is committed to Git or placed in the public folder.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),equal=require('node:util').isDeepStrictEqual;
const project='ges-promohub',sourceProject='alatipha-ges-pasco';
const root='projects/'+project+'/databases/(default)/documents',base='https://firestore.googleapis.com/v1/'+root;
const encode=v=>v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
function decode(v){if(v.stringValue!==undefined)return v.stringValue;if(v.integerValue!==undefined)return Number(v.integerValue);if(v.doubleValue!==undefined)return v.doubleValue;if(v.booleanValue!==undefined)return v.booleanValue;if(v.mapValue)return Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,decode(x)]));if(v.arrayValue)return (v.arrayValue.values||[]).map(decode);return null;}
async function main(){
 const raw=fs.readFileSync(path.join(__dirname,'port-material/ges-reviewed-papers.json'),'utf8'),source=JSON.parse(raw),summary=JSON.parse(fs.readFileSync(path.join(__dirname,'port-material/source-summary.json'),'utf8'));
 const digest=crypto.createHash('sha256').update(raw).digest('hex');
 if(source.sourceProject!==sourceProject||digest!==summary.sha256||source.banks.length!==18||source.banks.reduce((n,b)=>n+b.questions.length,0)!==1242)throw Error('The approved source snapshot changed. No documents were written.');
 const valid=require('./public/quiz-core.js').validBank;
 const banks=source.banks.map(b=>{if(!valid(b)||b.access!=='full'||!b.id.startsWith('ges-'))throw Error('Invalid or unprotected source bank.');return {schema:1,id:b.id,title:b.title,access:'full',questions:b.questions.map(({id,topic,prompt,options,answer,explanation,source})=>({id,topic,prompt,options,answer,explanation,source})),version:1,status:'published',migrationSource:{project:sourceProject,edition:source.sourceEdition,bankVersion:b.version,sha256:digest}};});
 const auth=require(path.join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js')),account=auth.getGlobalDefaultAccount();if(!account)throw Error('Firebase CLI sign-in is required.');
 const token=await auth.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);
 async function request(url,options={}){const r=await fetch(url,{...options,headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json'},signal:AbortSignal.timeout(60000)});if(r.status===404)return null;if(!r.ok)throw Error('PromoHub library request failed: HTTP '+r.status);return r.json();}
 const writes=[];let existing=0;
 for(const bank of banks)for(const collection of ['quizBanks','quizPublished']){
  const relative=collection+'/'+bank.id,old=await request(base+'/'+relative);
  if(old){const data=decode({mapValue:{fields:old.fields}});if(Object.keys(bank).some(k=>!equal(data[k],bank[k])))throw Error('Existing target differs: '+relative+'. Nothing was overwritten.');existing++;continue;}
  writes.push({update:{name:root+'/'+relative,fields:encode(bank).mapValue.fields},currentDocument:{exists:false}});
 }
 console.log(JSON.stringify({project,sourceProject,sourceEdition:source.sourceEdition,banks:banks.length,questions:1242,protectedAccess:'full',newDocuments:writes.length,existingDocuments:existing,mode:process.argv.includes('--apply')?'apply':'preflight'}));
 if(!process.argv.includes('--apply')||!writes.length)return;
 const committed=await request(base+':commit',{method:'POST',body:JSON.stringify({writes})});
 if(committed?.writeResults?.length!==writes.length)throw Error('Unexpected commit response. Check before retrying.');
 // Confirm both private collections contain every intended bank and access policy.
 for(const bank of banks)for(const collection of ['quizBanks','quizPublished']){const doc=await request(base+'/'+collection+'/'+bank.id),data=doc&&decode({mapValue:{fields:doc.fields}});if(!data||Object.keys(bank).some(k=>!equal(data[k],bank[k])))throw Error('Post-import verification failed for '+bank.id);}
 console.log('Verified all 18 reviewed sets and 1,242 questions in both protected PromoHub collections.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
