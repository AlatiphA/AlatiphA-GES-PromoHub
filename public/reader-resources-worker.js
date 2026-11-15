/* Repair stages every missing resource before adding it to the active cache.
   Existing app files, account data and authorized book downloads are never replaced. */
(()=>{
 const resources=[...new Set([...CORE,...OPTIONAL,...['fa-solid-900','fa-regular-400','fa-brands-400'].map(n=>'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/7.0.1/webfonts/'+n+'.woff2')].map(url=>new URL(url,self.registration.scope).href))];
 let repairing=null;
 async function status(){const cache=await caches.open(CACHE_NAME),missing=[];for(const url of resources)if(!await cache.match(url))missing.push(url);return {version:APP_VERSION,ready:missing.length===0,missing:missing.length,total:resources.length};}
 async function completeFetch(url){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);try{const response=await fetch(new Request(url,{cache:'no-store',mode:new URL(url).origin===self.location.origin?'same-origin':'cors',signal:controller.signal}));if(!response.ok)throw Error('A reader file is unavailable. Please retry later.');const body=await response.arrayBuffer();return new Response(body,{status:response.status,headers:response.headers});}finally{clearTimeout(timer);}}
 async function release(){const response=await completeFetch(new URL('./version.json',self.registration.scope).href+'?reader-repair='+Date.now());const data=await response.json();if('v'+data.version!==APP_VERSION)throw Error('A newer app release is available. Install the update from My Account → About, then retry reader repair.');}
 async function repair(){
  await release();const active=await caches.open(CACHE_NAME),missing=[];for(const url of resources)if(!await active.match(url))missing.push(url);if(!missing.length)return status();
  const name=CACHE_NAME+'-repair-stage-'+Date.now(),staging=await caches.open(name);
  try{
   let index=0;await Promise.all(Array.from({length:Math.min(4,missing.length)},async()=>{while(index<missing.length){const url=missing[index++];await staging.put(url,await completeFetch(url));}}));
   await release();for(const url of missing){if(await active.match(url))continue;const saved=await staging.match(url);if(!saved)throw Error('Reader repair is incomplete. Existing saved files are retained.');await active.put(url,saved);}
   return status();
  }finally{await caches.delete(name);}
 }
 self.addEventListener('message',event=>{
  if(!['PROMOHUB_READER_STATUS','PROMOHUB_READER_REPAIR'].includes(event.data))return;
  const source=new URL(event.source?.url||'https://invalid.invalid'),root=new URL('./',self.registration.scope);
  if(source.origin!==root.origin||![root.pathname,new URL('index.html',root).pathname].includes(source.pathname))return;
  event.waitUntil((async()=>{try{if(event.data==='PROMOHUB_READER_REPAIR'){if(!repairing)repairing=repair().finally(()=>{repairing=null;});event.ports?.[0]?.postMessage(await repairing);}else event.ports?.[0]?.postMessage(await status());}catch(error){event.ports?.[0]?.postMessage({version:APP_VERSION,error:error.message||'Reader repair failed. Saved study data is retained.'});}})());
 });
})();
