/* Choose individual replacements or publish new protected titles. */
(()=>{
 'use strict';
 const core=window.PromoHubLibraryCatalogCore,uploads=window.PromoHubProtectedLibraryUpload;
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 async function protectedLibraryAdminRender(successMessage=''){
  if(!securityIsAdmin())return;const state=securityAdminStart('library','Protected book library'),host=state.host,current=()=>securityAdminCurrent(state);host.replaceChildren();
  const panel=node('div',undefined,'protectedLibraryUpload');panel.append(node('p','Select any existing book to replace its EPUB, or add a new protected title. New books use full-library access. Model Aptitude Test for GES 1 remains the guest sample.','protectedLibraryIntro'));
  const status=node('p','Loading the current library…','protectedLibraryStatus');status.setAttribute('role','status');status.setAttribute('aria-live','polite');panel.append(status);host.append(panel);
  let library;try{library=await uploads.readState(firebase.firestore());if(!current())return;}catch(error){if(current()){status.textContent='Could not load the library: '+error.message;const retry=node('button','Retry library check');retry.type='button';retry.onclick=()=>protectedLibraryAdminRender();panel.append(retry);}return;}
  const list=node('div',undefined,'protectedBookList'),rows=[];let busy=false;
  const add=node('button','Add new book','protectedBookAdd'),publish=node('button','Update selected books','protectedBookPublish');add.type=publish.type='button';publish.disabled=true;
  function selected(){return rows.filter(r=>r.check.checked);}
  function update(){
   const chosen=selected();for(const r of rows){r.fields.hidden=!r.check.checked;r.check.disabled=busy;r.fields.querySelectorAll('input,textarea,button').forEach(n=>n.disabled=busy);}
   publish.textContent=chosen.length?'Upload '+chosen.length+' selected '+(chosen.length===1?'book':'books'):'Update selected books';publish.disabled=busy||!chosen.length||chosen.some(r=>!r.file.files?.length||r.isNew&&!r.title.value.trim());add.disabled=busy||rows.length>=99;
  }
  function row(book,isNew=false){
   const card=node('section',undefined,'protectedBookRow'),label=node('label',undefined,'protectedBookChoice'),check=node('input');check.type='checkbox';check.checked=isNew;check.setAttribute('aria-label',isNew?'Select new book':'Update '+book.title);label.append(check,node('span',isNew?'New protected book':book.title));card.append(label);
   const entry=library.manifest.books[book.id];card.append(node('p',isNew?'Choose a title and EPUB before publishing.':entry?'Current edition available · '+Math.max(1,Math.round(entry.size/1024))+' KB':'Not uploaded yet','protectedBookStatus'));
   const fields=node('div',undefined,'protectedBookReplacement');let title=null,description=null;
   if(isNew){const titleLabel=node('label','Book title');title=node('input');title.type='text';title.maxLength=200;title.required=true;titleLabel.append(title);const descLabel=node('label','Description (optional)');description=node('textarea');description.rows=2;description.maxLength=500;descLabel.append(description);fields.append(titleLabel,descLabel);title.oninput=update;}
   const fileLabel=node('label',isNew?'EPUB for the new book':'Replacement EPUB'),file=node('input');file.type='file';file.accept='.epub,application/epub+zip';file.setAttribute('aria-label',isNew?'Choose EPUB for new book':'Choose replacement EPUB for '+book.title);fileLabel.append(file);fields.append(fileLabel,node('p','The filename can be anything. Maximum 20 MB per EPUB.','protectedBookStatus'));card.append(fields);list.append(card);
   const item={book,isNew,check,fields,file,title,description};rows.push(item);check.onchange=()=>{if(!check.checked)file.value='';update();};file.onchange=update;update();if(isNew)title.focus();
  }
  for(const book of core.BASE.filter(b=>b.id!=='mat1').concat(core.extraBooks(library.catalog)))row(book);
  add.onclick=()=>{if(busy||rows.length>=99)return;const id='book-'+crypto.randomUUID().replace(/-/g,'');row({id,file:'./library/'+id+'.epub',title:'',description:'',createdAtMs:Date.now()},true);};
  publish.onclick=async()=>{
   if(busy||!current())return;const chosen=selected();if(!chosen.length)return;busy=true;update();
   try{
    const selections=chosen.map(r=>({book:r.isNew?core.definition({...r.book,title:r.title.value,description:r.description.value}):r.book,isNew:r.isNew,file:r.file.files[0]}));
    const result=await uploads.upload({db:firebase.firestore(),selections,isCurrent:current,onStatus:text=>{if(current())status.textContent=text;}});if(!current())return;
    try{localStorage.setItem('ges-promohub-library-catalog',JSON.stringify(result.catalog));}catch{}
    const added=chosen.filter(r=>r.isNew).length;await protectedLibraryAdminRender('Published '+chosen.length+' '+(chosen.length===1?'book':'books')+(added?' ('+added+' new)':'')+'. Unselected books were kept. Readers with saved copies can use Download again for the new edition.');
   }catch(error){if(current())status.textContent='Update did not finish: '+error.message;}
   finally{busy=false;if(current())update();}
  };
  const actions=node('div',undefined,'protectedLibraryActions');actions.append(add,publish);panel.append(list,actions,node('p','Selected books are published together after upload verification. Existing downloads stay available. To receive a replacement edition, close the book and choose Download again in Manage downloads.','protectedLibraryNote'));status.textContent=successMessage||'Choose one or more books. Your other books stay unchanged.';update();
 }
 window.protectedLibraryAdminRender=protectedLibraryAdminRender;
})();
