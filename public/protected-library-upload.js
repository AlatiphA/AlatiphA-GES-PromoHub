(function(root){
 'use strict';
 const core=typeof module==='object'&&module.exports?require('./library-catalog-core.js'):root.PromoHubLibraryCatalogCore;
 const CHUNK_BYTES=300*1024,MAX_FILE=20*1024*1024,MAX_BATCH=100*1024*1024;
 const hex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
 const digest=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
 const timed=(work,label)=>{let timer;return Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' took too long. Reconnect and retry.')),15000);})]).finally(()=>clearTimeout(timer));};
 function manifest(snapshot){if(!snapshot.exists)return {schema:1,updatedAtMs:0,books:{}};const m=snapshot.data();if(m?.schema!==1||!m.books||typeof m.books!=='object'||Array.isArray(m.books))throw Error('The protected library needs attention before it can be updated.');return m;}
 function validEntry(entry,book){return entry?.file===book.file&&Number.isSafeInteger(entry.size)&&entry.size>=4&&entry.size<=MAX_FILE&&/^[a-f0-9]{64}$/.test(entry.sha256||'')&&entry.chunkCount===Math.ceil(entry.size/CHUNK_BYTES)&&entry.chunkBytes===CHUNK_BYTES;}
 async function readState(db){const [privateSnap,publicSnap]=await Promise.all([timed(db.doc('protectedLibrary/current').get({source:'server'}),'Library check'),timed(db.doc('libraryCatalog/current').get({source:'server'}),'Book list check')]);return {manifest:manifest(privateSnap),catalog:core.catalog(publicSnap.exists?publicSnap.data():null)};}
 async function upload({db,selections,isCurrent=()=>true,onStatus=()=>{},zip=root.JSZip,blobFromBytes=bytes=>firebase.firestore.Blob.fromUint8Array(bytes)}){
  const check=()=>{if(!isCurrent())throw Error('Administrator access or the current page changed. Reopen Protected books and retry.');};check();
  if(!Array.isArray(selections)||!selections.length)throw Error('Select at least one book and choose its replacement EPUB.');
  const selected=new Set(),normalized=[];let total=0;
  for(const row of selections){
   const base=core.BASE.find(b=>b.id===row.book?.id),book=base||core.definition(row.book);
   if(book.id==='mat1'||selected.has(book.id)||base&&row.isNew)throw Error('Choose each protected book only once.');
   if(!row.file||!Number.isSafeInteger(row.file.size)||row.file.size<4||row.file.size>MAX_FILE||!(/\.epub$/i.test(row.file.name||'')||row.file.type==='application/epub+zip'))throw Error('Choose a valid EPUB of up to 20 MB for '+book.title+'.');
   if(row.book.file!==book.file)throw Error('Invalid protected book file.');selected.add(book.id);total+=row.file.size;normalized.push({...row,book,isNew:row.isNew===true});
  }
  selections=normalized;
  if(total>MAX_BATCH)throw Error('Choose up to 100 MB of books per upload. Update the remaining books separately.');
  onStatus('Checking the selected books…');const baseline=await readState(db);check();
  for(const row of selections){const exists=!!baseline.catalog.books[row.book.id];if(core.customId(row.book.id)&&row.isNew===exists)throw Error('This book changed. Refresh the book list before retrying.');}
  const required=core.BASE.filter(b=>b.id!=='mat1').concat(core.extraBooks(baseline.catalog));
  if(required.some(book=>!selected.has(book.id)&&!validEntry(baseline.manifest.books[book.id],book)))throw Error('The library is incomplete. Select each missing book for the initial setup.');
  if(!zip?.loadAsync)throw Error('The EPUB checker is unavailable. Reconnect and reopen Administration before uploading.');
  const prepared=[];
  for(const row of selections){
   check();const bytes=new Uint8Array(await row.file.arrayBuffer());if(bytes.length!==row.file.size||bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)throw Error(row.book.title+' is not a valid ZIP-based EPUB. No library changes were published.');
   const archive=await zip.loadAsync(bytes,{checkCRC32:true});if(!archive.file('META-INF/container.xml')||!archive.file('mimetype')||(await archive.file('mimetype').async('string')).trim()!=='application/epub+zip')throw Error(row.book.title+' is not a valid EPUB. No library changes were published.');
   prepared.push({...row,bytes,sha256:await digest(bytes)});
  }
  for(let n=0;n<prepared.length;n++){
   const row=prepared[n],count=Math.ceil(row.bytes.length/CHUNK_BYTES);onStatus('Uploading '+row.book.title+' ('+(n+1)+' of '+prepared.length+')…');
   for(let index=0;index<count;index++){
    check();const id=row.book.id+'_'+row.sha256.slice(0,20)+'_'+String(index).padStart(3,'0');
    await timed(db.doc('protectedLibraryChunks/'+id).set({bookId:row.book.id,sha256:row.sha256,index,total:count,data:blobFromBytes(row.bytes.slice(index*CHUNK_BYTES,(index+1)*CHUNK_BYTES))}),'Book upload');
   }
   onStatus('Verifying '+row.book.title+'…');const verified=new Uint8Array(row.bytes.length);let offset=0;
   for(let index=0;index<count;index++){
    check();const id=row.book.id+'_'+row.sha256.slice(0,20)+'_'+String(index).padStart(3,'0'),snap=await timed(db.doc('protectedLibraryChunks/'+id).get({source:'server'}),'Book verification'),part=snap.exists?snap.data():null,bytes=part?.data?.toUint8Array?.();
    if(part?.bookId!==row.book.id||part.sha256!==row.sha256||part.index!==index||part.total!==count||!bytes?.length||bytes.length>CHUNK_BYTES||offset+bytes.length>verified.length)throw Error('A book section could not be verified. No library changes were published.');
    verified.set(bytes,offset);offset+=bytes.length;
   }
   if(offset!==verified.length||await digest(verified)!==row.sha256)throw Error('The uploaded book failed its integrity check. No library changes were published.');
   row.entry={file:row.book.file,title:row.book.title,size:row.bytes.length,sha256:row.sha256,chunkCount:count,chunkBytes:CHUNK_BYTES};
  }
  onStatus('Publishing the selected books…');check();let published;
  await db.runTransaction(async tx=>{
   check();const privateRef=db.doc('protectedLibrary/current'),publicRef=db.doc('libraryCatalog/current'),[privateSnap,publicSnap]=await Promise.all([tx.get(privateRef),tx.get(publicRef)]);check();
   const latest=manifest(privateSnap),current=core.catalog(publicSnap.exists?publicSnap.data():null),books={...latest.books},extra={...current.books};
   for(const row of prepared){
    const before=baseline.manifest.books[row.book.id]?.sha256,now=books[row.book.id]?.sha256;
    if(now!==before&&now!==row.sha256)throw Error(row.book.title+' was updated elsewhere. Refresh the book list to avoid replacing a newer edition.');
    if(row.isNew){if(extra[row.book.id]&&!baseline.catalog.books[row.book.id])throw Error('A book with this identity was already added. Refresh the book list.');extra[row.book.id]=core.definition(row.book);}
    else if(core.customId(row.book.id)&&!extra[row.book.id])throw Error('This book is no longer in the catalogue. Refresh the book list.');
    books[row.book.id]=row.entry;
   }
   const nextCatalog=core.catalog({schema:1,updatedAtMs:Date.now(),books:extra}),all=core.BASE.filter(b=>b.id!=='mat1').concat(core.extraBooks(nextCatalog));
   if(Object.keys(books).length!==all.length||all.some(book=>!validEntry(books[book.id],book)))throw Error('The library is incomplete. Include each missing book before publishing the initial library.');
   const titles=all.concat(core.BASE.find(b=>b.id==='mat1')).map(b=>b.title.trim().toLocaleLowerCase());if(new Set(titles).size!==titles.length)throw Error('A book already uses that title. Choose it in the existing list to replace its EPUB, or give the new title a distinct name.');
   const nextManifest={schema:1,updatedAtMs:Date.now(),books};check();tx.set(privateRef,nextManifest);tx.set(publicRef,nextCatalog);published={manifest:nextManifest,catalog:nextCatalog};
  });
  return published;
 }
 const api={readState,upload,CHUNK_BYTES,MAX_FILE};if(typeof module==='object'&&module.exports)module.exports=api;root.PromoHubProtectedLibraryUpload=api;
})(typeof window==='object'?window:globalThis);
