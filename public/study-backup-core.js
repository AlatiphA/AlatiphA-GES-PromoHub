(function(root){
 'use strict';
 const records=typeof module==='object'&&module.exports?require('./study-records.js'):root.PromoHubStudyRecords;
 const files=['gespasco','mat1','mat2','etmala','nfatfges','eigala'].map(n=>'./library/'+n+'.epub'),MAX_BYTES=5*1024*1024;
 const knownFiles=()=>[...new Set(files.concat(root.PromoHubLibraryCatalog?.extraBooks().map(b=>b.file)||[]))];
 const fail=()=>{throw Error('This is not a valid PromoHub study backup.');};
 const text=(s,n)=>typeof s==='string'&&s.length<=n;
 const cfi=v=>text(v,4096)&&v.startsWith('epubcfi(');
 const progress=n=>n===null||n===undefined||Number.isFinite(n)&&n>=0&&n<=100;
 function marks(rows){if(!Array.isArray(rows)||rows.length>2000)fail();return rows.map(b=>{if(!b||!cfi(b.cfi)||!text(b.chapter||'',2048)||!text(b.date||'',64)||!progress(b.progress))fail();return {cfi:b.cfi,chapter:b.chapter||'',date:b.date||'',...(Number.isFinite(b.progress)?{progress:b.progress}:{})};});}
 function position(p){if(!p?.location)return null;if(!cfi(p.location)||!text(p.chapter||'',2048)||!progress(p.progress)||!Number.isFinite(p.updatedAtMs)||p.updatedAtMs<0)fail();return {location:p.location,chapter:p.chapter||'',...(Number.isFinite(p.progress)?{progress:p.progress}:{}),updatedAtMs:p.updatedAtMs};}
 function validate(value,uid){
  if(!uid||!value||value.app!=='PromoHub'||value.schema!==1||value.owner!==uid||!Number.isFinite(value.createdAtMs)||!value.data||!Array.isArray(value.data.books)||value.data.books.length>knownFiles().length||!Array.isArray(value.data.results)||value.data.results.length>20)fail();
  const seen=new Set(),books=value.data.books.map(b=>{if(!knownFiles().includes(b.file)||seen.has(b.file))fail();seen.add(b.file);return {file:b.file,position:position(b.position),bookmarks:marks(b.bookmarks),deletions:marks(b.deletions||[])};});
  const results=value.data.results.map(r=>records.normalize(r,uid));if(results.some(r=>!r))fail();
  return {app:'PromoHub',schema:1,owner:uid,createdAtMs:value.createdAtMs,data:{books,results}};
 }
 function create(uid,data){return validate({app:'PromoHub',schema:1,owner:uid,createdAtMs:Date.now(),data},uid);}
 function parse(raw,uid){if(typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX_BYTES)throw Error('Choose a PromoHub backup smaller than 5 MB.');let value;try{value=JSON.parse(raw);}catch{fail();}if(value?.owner!==uid)throw Error('Sign in to the account that created this backup.');return validate(value,uid);}
 const identity=b=>b.cfi+'|'+b.date;
 function merge(local,backup,uid){const incoming=validate(backup,uid).data,books=knownFiles().map(file=>{const a=local.books.find(b=>b.file===file)||{position:null,bookmarks:[],deletions:[]},b=incoming.books.find(b=>b.file===file)||{position:null,bookmarks:[],deletions:[]},removed=new Map([...a.deletions,...b.deletions].map(m=>[identity(m),m])),bookmarks=new Map();for(const mark of [...a.bookmarks,...b.bookmarks])if(!removed.has(identity(mark))&&!bookmarks.has(identity(mark)))bookmarks.set(identity(mark),mark);return {file,position:!a.position||b.position&&b.position.updatedAtMs>a.position.updatedAtMs?b.position:a.position,bookmarks:[...bookmarks.values()],deletions:[...removed.values()]};});return {books,results:records.merge(local.results,incoming.results,uid)};}
 function save(storage,entries){const previous=entries.map(([key])=>[key,storage.getItem(key)]);try{for(const [key,value] of entries)storage.setItem(key,JSON.stringify(value));}catch{for(const [key,value] of previous){try{if(value===null)storage.removeItem(key);else storage.setItem(key,value);}catch{}}throw Error('Restore could not finish because device storage is unavailable. Keep your backup and free some space before retrying.');}}
 const api={MAX_BYTES,create,parse,merge,save};if(typeof module==='object'&&module.exports)module.exports=api;root.PromoHubStudyBackupCore=api;
})(typeof window==='object'?window:globalThis);
