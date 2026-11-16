/* Public title metadata is cached separately from protected EPUB contents. */
window.PromoHubLibraryCatalog=(()=>{
 'use strict';
 const core=window.PromoHubLibraryCatalogCore,key='ges-promohub-library-catalog';let value=core.catalog(null),busy=false,applied=false;
 try{value=core.catalog(JSON.parse(localStorage.getItem(key)));}catch{}
 const extraBooks=()=>core.extraBooks(value);
 function apply(next){
  next=core.catalog(next);if(applied&&JSON.stringify(next)===JSON.stringify(value))return;applied=true;value=next;try{localStorage.setItem(key,JSON.stringify(value));}catch{}
  for(const book of extraBooks()){
   if(!BOOKS.some(b=>b.file===book.file))BOOKS.push(book);
   let card=Array.from(document.querySelectorAll('.bookCard')).find(c=>c.dataset.file===book.file);
   if(!card){
    card=document.createElement('div');card.className='bookCard';card.dataset.file=book.file;card.dataset.catalogBook=book.id;
    const cover=document.createElement('div');cover.className='bookCover';const icon=document.createElement('i');icon.className='fa-solid fa-book-open';icon.setAttribute('aria-hidden','true');cover.append(icon);
    const info=document.createElement('div');info.className='bookInfo';const title=document.createElement('div');title.className='bookTitle';const description=document.createElement('div');description.className='bookMeta';info.append(title,description);
    const actions=document.createElement('div');actions.className='libraryBookActions';const button=document.createElement('button');button.type='button';button.className='bookDownloadButton';button.disabled=true;button.textContent='Download';button.setAttribute('aria-label','Download '+book.title);actions.append(button);card.append(cover,info,actions);
    card.addEventListener('click',event=>{if(event.target?.closest?.('button,a,input,select,textarea'))return;if(!subscriptionBookAllowed(book.file)){subscriptionPromptBookAccess(book.file);return;}if(typeof dashboardTarget!=='undefined')dashboardTarget=null;selectedBookFile=book.file;localStorage.setItem('lastBook',book.file);readerTitle.textContent=book.title;openReader();});
    document.querySelector('.libraryGrid').append(card);
   }
   card.querySelector('.bookTitle').textContent=book.title;card.querySelector('.bookMeta').textContent=book.description;
  }
  if(typeof subscriptionRenderBookLocks==='function')subscriptionRenderBookLocks();
  window.dispatchEvent(new Event('promohub-library-updated'));
 }
 async function refresh(){
  if(busy)return;const status=document.getElementById('libraryCatalogStatus'),button=document.getElementById('libraryCatalogRefresh');
  if(navigator.onLine===false){if(status)status.textContent='Offline: showing the saved book list.';return;}
  if(!window.firebase?.apps?.length)return;busy=true;if(button)button.disabled=true;if(status)status.textContent='Checking for new books…';let timer;
  try{
   const snap=await Promise.race([firebase.firestore().doc('libraryCatalog/current').get({source:'server'}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Book list check timed out.')),15000);})]);
   if(!snap.exists&&extraBooks().length)throw Error('The current book list is unavailable.');
   const next=core.catalog(snap.exists?snap.data():null);apply(next);if(status)status.textContent='Book list is up to date.';
  }catch{if(status)status.textContent='Could not refresh the book list. Your saved library is available; reconnect and retry.';}
  finally{clearTimeout(timer);busy=false;if(button)button.disabled=false;}
 }
 document.addEventListener('DOMContentLoaded',()=>{apply(value);document.getElementById('libraryCatalogRefresh')?.addEventListener('click',refresh);void refresh();});
 window.addEventListener('online',refresh);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh();});
 window.addEventListener('storage',event=>{if(event.key===key){try{apply(core.catalog(JSON.parse(event.newValue)));}catch{}}});
 return Object.freeze({extraBooks,find:file=>core.BASE.concat(extraBooks()).find(b=>b.file===file),refresh});
})();
