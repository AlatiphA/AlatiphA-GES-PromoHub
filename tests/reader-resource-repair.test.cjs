'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function setup(fail=false){
 const root='https://example.test/PromoHub/',stores=new Map(),listeners={},requests=[];
 const caches={open:async name=>{if(!stores.has(name))stores.set(name,new Map());const map=stores.get(name);return {match:async k=>map.get(String(k))?.clone(),put:async(k,v)=>map.set(String(k),v.clone())};},delete:async name=>stores.delete(name)};
 const self={registration:{scope:root},location:{origin:'https://example.test'},addEventListener:(n,f)=>listeners[n]=f};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/reader-resources-worker.js'),'utf8'),{CORE:['./index.html'],OPTIONAL:[],CACHE_NAME:'app-v1',APP_VERSION:'v1.11.28',self,caches,Request,Response,URL,AbortController,setTimeout,clearTimeout,Date,fetch:async request=>{requests.push(request.url);if(request.url.includes('version.json'))return Response.json({version:'1.11.28'});if(fail)throw Error('Network failed');return new Response('reader file');}});
 async function ask(type,source=root){let work,reply;listeners.message({data:type,source:{url:source},ports:[{postMessage:x=>reply=x}],waitUntil:p=>work=p});await work;return reply;}
 return {root,stores,caches,ask,requests};
}
test('reader repair fills missing resources after staging while preserving existing app content',async()=>{const s=setup(),active=await s.caches.open('app-v1');await active.put(s.root+'index.html',new Response('saved app'));const status=await s.ask('PROMOHUB_READER_STATUS');assert.equal(status.ready,false);const result=await s.ask('PROMOHUB_READER_REPAIR');assert.equal(result.ready,true);assert.equal(await (await active.match(s.root+'index.html')).text(),'saved app');assert.equal([...s.stores.keys()].filter(n=>n.includes('stage')).length,0);});
test('failed reader repair retains the active app and removes its incomplete stage',async()=>{const s=setup(true),active=await s.caches.open('app-v1');await active.put(s.root+'index.html',new Response('saved app'));const result=await s.ask('PROMOHUB_READER_REPAIR');assert.ok(result.error);assert.equal(await (await active.match(s.root+'index.html')).text(),'saved app');assert.equal(s.stores.get('app-v1').size,1);assert.equal([...s.stores.keys()].filter(n=>n.includes('stage')).length,0);});
test('foreign pages cannot trigger reader repair or read cache readiness',async()=>{const s=setup();assert.equal(await s.ask('PROMOHUB_READER_REPAIR','https://other.test/'),undefined);assert.equal(s.requests.length,0);});
