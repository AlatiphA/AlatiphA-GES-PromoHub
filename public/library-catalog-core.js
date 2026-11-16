(function(root){
 'use strict';
 const BASE=[
  {id:'gespasco',title:'GES Promotion Aptitude Test Pasco',description:'Past Questions & Answers'},
  {id:'mat1',title:'Model Aptitude Test for GES 1',description:'Model Questions & Answers'},
  {id:'mat2',title:'Model Aptitude Test for GES 2',description:'Model Questions & Answers'},
  {id:'etmala',title:'Effective Teaching Methods',description:'Review, Questions & Answers'},
  {id:'nfatfges',title:'Notes for Aptitude Test for GES',description:'Notes'},
  {id:'eigala',title:'Education in Ghana',description:'Notes'}
 ].map(b=>Object.freeze({...b,file:'./library/'+b.id+'.epub'}));
 const MAX_EXTRA=94,customId=id=>typeof id==='string'&&/^book-[a-f0-9]{32}$/.test(id);
 function definition(value){
  if(!value||!customId(value.id)||value.file!=='./library/'+value.id+'.epub'||typeof value.title!=='string'||!value.title.trim()||value.title.trim().length>200||typeof value.description!=='string'||value.description.length>500||!Number.isSafeInteger(value.createdAtMs)||value.createdAtMs<0)throw Error('Invalid book details. Enter a title of up to 200 characters and a description of up to 500 characters.');
  return {id:value.id,file:value.file,title:value.title.trim(),description:value.description.trim(),createdAtMs:value.createdAtMs};
 }
 function catalog(value){
  if(!value)return {schema:1,updatedAtMs:0,books:{}};
  if(value.schema!==1||!Number.isSafeInteger(value.updatedAtMs)||value.updatedAtMs<0||!value.books||Array.isArray(value.books)||typeof value.books!=='object'||Object.keys(value.books).length>MAX_EXTRA)throw Error('The book list could not be read. Keep the saved library and try again.');
  const books={};for(const [id,raw] of Object.entries(value.books)){const book=definition(raw);if(id!==book.id)throw Error('Invalid book identity.');books[id]=book;}
  return {schema:1,updatedAtMs:value.updatedAtMs,books};
 }
 function extraBooks(value){return Object.values(catalog(value).books).sort((a,b)=>a.createdAtMs-b.createdAtMs||a.id.localeCompare(b.id));}
 function protectedId(file){const base=BASE.find(b=>b.file===file);if(base)return base.id==='mat1'?null:base.id;const match=typeof file==='string'&&/^\.\/library\/(book-[a-f0-9]{32})\.epub$/.exec(file);return match?match[1]:null;}
 const api=Object.freeze({BASE:Object.freeze(BASE),MAX_EXTRA,customId,definition,catalog,extraBooks,protectedId});
 if(typeof module==='object'&&module.exports)module.exports=api;root.PromoHubLibraryCatalogCore=api;
})(typeof window==='object'?window:globalThis);
