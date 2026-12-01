/* About update checks, explicit installation and reading-session handover. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(require.resolve('../public/'+name),'utf8');
const settle=()=>new Promise(setImmediate);
function setup(options={}){
 const nodes=new Map(),events={},timers=new Map(),intervals=new Map(),lifecycle=[],storage=new Map(options.cached?[['ges-promohub-release-check-v1',JSON.stringify(options.cached)]]:[]);let id=0,calls=0,reloads=0,updates=0;
 const node=name=>{if(!nodes.has(name))nodes.set(name,{textContent:'',disabled:false,hidden:false,dataset:{},addEventListener:(e,f)=>events[name+':'+e]=f,remove(){}});return nodes.get(name);};
 class Channel{constructor(){this.port1={close(){}};this.port2={postMessage:data=>this.port1.onmessage?.({data})};}}
 const active={postMessage(message,ports){if(message==='GET_VERSION')ports[0].postMessage('v'+(options.active||'1.11.33'));}};
 const registration={active,waiting:options.waiting||null,installing:null,addEventListener:(e,f)=>events['reg:'+e]=f,async update(){updates++;if(options.workerError)throw Error('Worker unavailable');await options.onUpdate?.(registration);}};
 const workerEvents={};
 const serviceWorker={controller:active,addEventListener:(e,f)=>{(workerEvents[e]||=new Set()).add(f);},removeEventListener:(e,f)=>workerEvents[e]?.delete(f),getRegistration:async()=>options.noRegistration?null:registration,register:async(url,opts)=>{assert.equal(opts.updateViaCache,'none');if(options.registrationError)throw Error('Registration failed');return registration;}};
 const ctx={APP_VERSION:'1.11.33',persistCurrentReaderPosition:()=>{lifecycle.push('save');if(options.saveError)throw Error('Storage');},readerSessionRelease:()=>{lifecycle.push('release');return options.releaseSession?options.releaseSession():Promise.resolve();},document:{getElementById:node,createElement:()=>({}),head:{appendChild(){}}},window:{location:{href:'https://example.test/PromoHub/',reload:()=>{reloads++;lifecycle.push('reload');}},addEventListener:(e,f)=>events[e]=f,navigator:{},matchMedia:()=>({matches:!!options.standalone})},navigator:{onLine:!options.offline,userAgent:options.ios?'iPhone':'Chrome',...(options.noWorker?{}:{serviceWorker})},localStorage:{getItem:key=>{if(options.storageError)throw Error('Storage unavailable');return storage.get(key)??(options.dismissed?'1':null);},setItem:(key,value)=>{if(options.storageError)throw Error('Storage unavailable');storage.set(key,String(value));}},setTimeout:(f,ms)=>{timers.set(++id,{f,ms});return id;},clearTimeout:i=>timers.delete(i),setInterval:f=>{intervals.set(++id,f);return id;},clearInterval:i=>intervals.delete(i),console:{error(){}},MessageChannel:Channel,AbortController,URL,Date,Math,fetch:async(url,init)=>{calls++;assert.equal(init.cache,'no-store');assert.match(url,/release-check=/);if(options.error)throw Error('Network');return {ok:true,json:async()=>({version:options.release||'1.11.33'})};}};
 ctx.window.navigator=ctx.navigator;vm.createContext(ctx);vm.runInContext(read('install.js'),ctx);vm.runInContext(read('about.js'),ctx);
 return {ctx,node,events,timers,intervals,lifecycle,storage,registration,serviceWorker,workerEvents,ready:settle,reloads:()=>reloads,calls:()=>calls,updates:()=>updates,emit:e=>{for(const fn of [...(workerEvents[e]||[])])fn();},update:()=>events['aboutInstallUpdate:click'](),check:()=>events['aboutCheckUpdates:click'](),install:()=>events['aboutInstallApp:click']()};
}
function waitingWorker(options={}){const listeners=new Set();return {state:'installed',addEventListener:(e,f)=>listeners.add(f),removeEventListener:(e,f)=>listeners.delete(f),postMessage:options.postMessage||(()=>{}),listeners};}
test('release numbers match across app, worker, shell cache, About and release metadata',()=>{
 const v=JSON.parse(read('version.json')).version;assert.equal(v,'1.11.33');assert.equal(JSON.parse(read('manifest.json')).version,v);
 assert.ok(read('app.js').includes('const APP_VERSION = "'+v+'"'));assert.ok(read('sw.js').includes("const APP_VERSION='v"+v+"'"));assert.ok(read('sw.js').includes('const CACHE_NAME=PREFIX+APP_VERSION'));
 assert.ok(read('index.html').includes('id="aboutAppVersion">'+v));assert.ok(read('sw.js').includes("'./about.js'"));
 for(const name of ['faq.html','user-guide.html']){assert.ok(read(name).includes('v'+v));assert.ok(!read(name).includes('v1.11.10'));}
 assert.match(read('style.css'),/:not\(#profileAppearanceSettings\):not\(#profileAboutSettings\)/);
});
test('hosting headers have valid Firebase key/value entries',()=>{const config=JSON.parse(fs.readFileSync(require.resolve('../firebase.json'),'utf8'));for(const rule of config.hosting.headers){assert.equal(typeof rule.source,'string');for(const header of rule.headers){assert.equal(typeof header.key,'string');assert.equal(typeof header.value,'string');assert.equal(header.source,undefined);}}});


test('offline check avoids network and never claims current',async()=>{const s=setup({offline:true});await s.ready();await s.check();assert.equal(s.calls(),0);assert.match(s.node('aboutUpdateStatus').textContent,/Connect/);assert.equal(s.node('aboutCheckUpdates').disabled,false);});
test('current requires running, published and active versions to agree',async()=>{const s=setup();await s.ready();await s.check();assert.equal(s.updates(),1);assert.match(s.node('aboutUpdateStatus').textContent,/up to date.*1.11.33/);assert.equal(s.node('aboutInstallUpdate').hidden,true);assert.equal(s.timers.size,0);await s.update();assert.equal(s.reloads(),0);});
test('older or unverified active cache never reports up to date',async()=>{const s=setup({active:'1.11.14'});await s.ready();await s.check();assert.match(s.node('aboutUpdateStatus').textContent,/cache is not yet verified/);assert.equal(s.reloads(),0);});
test('checking stages an update without activating or reloading',async()=>{let messages=0;const worker=waitingWorker({postMessage:()=>messages++}),s=setup({waiting:worker});await s.ready();await s.check();assert.match(s.node('aboutUpdateStatus').textContent,/Select Install update/);assert.equal(s.node('aboutInstallUpdate').hidden,false);assert.equal(messages,0);assert.equal(s.reloads(),0);});
test('newer active worker offers Install update and preserves session handover',async()=>{const s=setup({active:'1.11.34',release:'1.11.34'});await s.ready();assert.equal(s.node('aboutInstallUpdate').textContent,'Install update');await s.check();assert.doesNotMatch(s.node('aboutUpdateStatus').textContent,/up to date/);await s.update();assert.deepEqual(s.lifecycle,['save','release','save','reload']);assert.equal(s.reloads(),1);await s.update();assert.equal(s.reloads(),1);});
test('new metadata alone cannot refresh before its worker is ready',async()=>{const s=setup({release:'1.11.34'});await s.ready();await s.check();assert.equal(s.node('aboutInstallUpdate').hidden,true);assert.equal(s.node('aboutInstallUpdate').disabled,true);assert.equal(s.node('aboutUpdateBadge').dataset.state,'available');assert.match(s.node('aboutUpdateStatus').textContent,/Waiting for the download/);await s.update();assert.equal(s.reloads(),0);assert.deepEqual(s.lifecycle,[]);});
test('numeric release comparison does not offer a rollback',async()=>{const s=setup({release:'1.11.9'});await s.ready();await s.check();assert.equal(s.node('aboutInstallUpdate').hidden,true);assert.doesNotMatch(s.node('aboutUpdateStatus').textContent,/up to date/);});
test('failed or invalid release checks never claim current',async()=>{for(const options of [{error:true},{release:'bad'}]){const s=setup(options);await s.ready();await s.check();assert.match(s.node('aboutUpdateStatus').textContent,/Could not verify/);assert.equal(s.node('aboutCheckUpdates').disabled,false);assert.equal(s.timers.size,0);}});
test('waiting update remains actionable when published metadata is unavailable',async()=>{const s=setup({error:true,waiting:waitingWorker()});await s.ready();await s.check();assert.match(s.node('aboutUpdateStatus').textContent,/Select Install update/);assert.equal(s.node('aboutInstallUpdate').hidden,false);});
test('unsupported browser reports unavailable rather than current',async()=>{const s=setup({noWorker:true});assert.equal(s.node('aboutCheckUpdates').disabled,true);assert.match(s.node('aboutUpdateStatus').textContent,/not supported/);});
test('a missing registration is created with fresh worker script checks',async()=>{const s=setup({noRegistration:true});await s.ready();await s.check();assert.match(s.node('aboutUpdateStatus').textContent,/up to date/);});
test('registration failure leaves a clear service error',async()=>{const s=setup({noRegistration:true,registrationError:true});await s.ready();assert.match(s.node('aboutUpdateStatus').textContent,/service unavailable/);assert.equal(s.node('aboutCheckUpdates').disabled,true);});
test('install waits for controller change and session release, then refreshes once',async()=>{let sent=0,release;const worker=waitingWorker({postMessage:m=>{assert.equal(m.type,'PROMOHUB_ACTIVATE_UPDATE');sent++;}}),s=setup({waiting:worker,releaseSession:()=>new Promise(r=>release=r)});await s.ready();const work=s.update();await settle();assert.equal(sent,1);assert.deepEqual(s.lifecycle,['save']);await s.update();assert.equal(sent,1);s.serviceWorker.controller=worker;s.emit('controllerchange');await settle();assert.deepEqual(s.lifecycle,['save','release']);assert.equal(s.reloads(),0);release();await work;assert.deepEqual(s.lifecycle,['save','release','save','reload']);assert.equal(s.reloads(),1);assert.equal(s.intervals.size,0);assert.equal(s.timers.size,0);await s.update();assert.equal(s.reloads(),1);});
test('activation acknowledgement permits one refresh while old live requests hold activation',async()=>{const worker=waitingWorker({postMessage:(m,ports)=>ports[0].postMessage({activationRequested:true,version:'v1.11.33'})}),s=setup({waiting:worker});await s.ready();await s.update();assert.equal(worker.state,'installed');assert.equal(s.reloads(),1);assert.deepEqual(s.lifecycle,['save','release','save','reload']);});
test('activation state completes handover if controllerchange is missed',async()=>{const worker=waitingWorker(),s=setup({waiting:worker});await s.ready();const work=s.update();await settle();worker.state='activating';s.registration.active=worker;s.registration.waiting=null;for(const fn of [...worker.listeners])fn();await work;assert.equal(s.reloads(),1);});
test('activation timeout cleans its watchers and allows retry without a late reload',async()=>{const worker=waitingWorker(),s=setup({waiting:worker});await s.ready();const work=s.update();await settle();[...s.timers.values()].find(t=>t.ms===30000).f();await work;assert.equal(s.reloads(),0);assert.equal(s.intervals.size,0);assert.equal(worker.listeners.size,0);assert.equal(s.node('aboutInstallUpdate').disabled,false);assert.match(s.node('aboutUpdateStatus').textContent,/Could not finish/);s.serviceWorker.controller=worker;s.emit('controllerchange');await settle();assert.equal(s.reloads(),0);});
test('position-save failure prevents activation',async()=>{let sent=0;const s=setup({saveError:true,waiting:waitingWorker({postMessage:()=>sent++})});await s.ready();await s.update();assert.equal(sent,0);assert.equal(s.reloads(),0);});
test('session-release failure prevents refresh and allows retry',async()=>{const worker=waitingWorker({postMessage:(m,ports)=>ports[0].postMessage({activationRequested:true,version:'v1.11.33'})}),s=setup({waiting:worker,releaseSession:()=>Promise.reject(Error('Release failed'))});await s.ready();await s.update();assert.equal(s.reloads(),0);assert.deepEqual(s.lifecycle,['save','release']);assert.equal(s.node('aboutInstallUpdate').disabled,false);});
test('worker-message failure cleans watchers without refreshing',async()=>{const worker=waitingWorker({postMessage:()=>{throw Error('Worker closed');}}),s=setup({waiting:worker});await s.ready();await s.update();assert.equal(s.reloads(),0);assert.equal(s.timers.size,0);assert.equal(s.intervals.size,0);assert.equal(worker.listeners.size,0);});
test('slow download completes before a single-click installation',async()=>{const worker=waitingWorker(),s=setup({release:'1.11.33',onUpdate:r=>{worker.state='installing';r.installing=worker;}});await s.ready();const work=s.check();await settle();assert.equal(s.node('aboutInstallUpdate').disabled,true);assert.match(s.node('aboutUpdateStatus').textContent,/Downloading/);worker.state='installed';s.registration.installing=null;s.registration.waiting=worker;for(const fn of [...worker.listeners])fn();await work;assert.equal(s.node('aboutInstallUpdate').disabled,false);assert.equal(s.node('aboutInstallUpdate').textContent,'Install update');assert.equal(s.reloads(),0);});
test('failed download never claims success',async()=>{const worker=waitingWorker();worker.state='redundant';const s=setup({onUpdate:r=>r.installing=worker});await s.ready();await s.check();assert.doesNotMatch(s.node('aboutUpdateStatus').textContent,/up to date/);assert.equal(s.reloads(),0);});
test('manual install remains available after banner dismissal',async()=>{const s=setup({dismissed:true});await s.ready();let prompts=0,prevented=0;s.events.beforeinstallprompt({preventDefault:()=>prevented++,prompt:async()=>prompts++,userChoice:Promise.resolve({outcome:'accepted'})});await s.install();assert.equal(prevented,1);assert.equal(prompts,1);assert.match(s.node('aboutInstallStatus').textContent,/Installation accepted/);await s.install();assert.equal(prompts,1);});
test('standalone and appinstalled show Installed',async()=>{const s=setup({standalone:true});await s.ready();assert.equal(s.node('aboutInstallApp').textContent,'Installed');assert.equal(s.node('aboutInstallApp').disabled,true);const b=setup();await b.ready();b.events.appinstalled();assert.equal(b.node('aboutInstallApp').textContent,'Installed');});
test('install fallback includes iOS steps and catches rejected prompts',async()=>{const s=setup({ios:true});await s.ready();await s.install();assert.match(s.node('aboutInstallStatus').textContent,/Share.*Add to Home Screen/);const b=setup();await b.ready();b.events.beforeinstallprompt({preventDefault(){},prompt:async()=>{throw Error('Blocked');}});await b.install();assert.match(b.node('aboutInstallStatus').textContent,/could not start/);});

test('release summary records a successful check and retains only public release details',async()=>{
 const s=setup();await s.ready();assert.equal(s.node('aboutUpdateBadge').textContent,'Not checked');assert.equal(s.node('aboutLatestVersion').textContent,'Not checked');assert.equal(s.node('aboutLastChecked').textContent,'Not checked yet');
 await s.check();assert.equal(s.node('aboutUpdateBadge').dataset.state,'current');assert.equal(s.node('aboutUpdateBadge').textContent,'Up to date');assert.equal(s.node('aboutLatestVersion').textContent,'1.11.33');
 const saved=JSON.parse(s.storage.get('ges-promohub-release-check-v1'));assert.deepEqual(Object.keys(saved).sort(),['checkedAt','version']);assert.equal(saved.version,'1.11.33');assert.ok(saved.checkedAt>0);assert.equal(s.node('aboutLastChecked').textContent,new Date(saved.checkedAt).toLocaleString());
});

test('cached release information survives offline reopening without claiming a fresh verification',async()=>{
 const cached={version:'1.11.33',checkedAt:Date.now()-60000},s=setup({cached,offline:true});await s.ready();
 assert.equal(s.calls(),0);assert.equal(s.node('aboutLatestVersion').textContent,cached.version);assert.equal(s.node('aboutLastChecked').textContent,new Date(cached.checkedAt).toLocaleString());assert.equal(s.node('aboutUpdateBadge').dataset.state,'attention');assert.match(s.node('aboutUpdateStatus').textContent,/Connect/);assert.equal(s.node('aboutInstallUpdate').hidden,true);
});

test('failed release checks keep the last successful timestamp and show Check needed',async()=>{
 const cached={version:'1.11.33',checkedAt:Date.now()-60000},s=setup({cached,error:true});await s.ready();assert.equal(s.node('aboutUpdateBadge').dataset.state,'unknown');await s.check();
 assert.equal(s.node('aboutUpdateBadge').textContent,'Check needed');assert.equal(s.node('aboutLatestVersion').textContent,cached.version);assert.equal(s.node('aboutLastChecked').textContent,new Date(cached.checkedAt).toLocaleString());assert.deepEqual(JSON.parse(s.storage.get('ges-promohub-release-check-v1')),cached);
});

test('opening About refreshes downloaded-update readiness without an extra network check',async()=>{
 const s=setup();await s.ready();await s.check();const calls=s.calls();s.registration.waiting=waitingWorker();
 await s.events['profileAboutSettings:toggle']({target:{open:true}});assert.equal(s.calls(),calls);assert.equal(s.node('aboutUpdateBadge').dataset.state,'available');assert.equal(s.node('aboutInstallUpdate').hidden,false);assert.equal(s.node('aboutInstallUpdate').disabled,false);
});

test('checking keeps the summary current while blocking duplicate checks and installation',async()=>{
 let finish;const s=setup({onUpdate:()=>new Promise(resolve=>finish=resolve)});await s.ready();const work=s.check();await settle();
 assert.equal(s.node('aboutUpdateBadge').dataset.state,'checking');assert.equal(s.node('aboutLatestVersion').textContent,'1.11.33');assert.equal(s.node('aboutCheckUpdates').disabled,true);await s.check();await s.update();assert.equal(s.calls(),1);assert.equal(s.reloads(),0);
 finish();await work;assert.equal(s.node('aboutUpdateBadge').dataset.state,'current');assert.equal(s.node('aboutCheckUpdates').disabled,false);
});

test('storage restrictions do not block successful release checks',async()=>{
 const s=setup({storageError:true});await s.ready();await s.check();assert.equal(s.node('aboutUpdateBadge').dataset.state,'current');assert.equal(s.node('aboutLatestVersion').textContent,'1.11.33');assert.notEqual(s.node('aboutLastChecked').textContent,'Not checked yet');
});

test('malformed saved release information never appears as verified release details',async()=>{
 for(const cached of [{version:'<script>',checkedAt:Date.now()},{version:'1.11.33',checkedAt:'yesterday'},{version:'1.11.33',checkedAt:Number.MAX_VALUE}]){
  const s=setup({cached});await s.ready();assert.equal(s.node('aboutLatestVersion').textContent,'Not checked');assert.equal(s.node('aboutLastChecked').textContent,'Not checked yet');assert.equal(s.node('aboutUpdateBadge').dataset.state,'unknown');
 }
});

test('installation failures remain actionable and never show a success badge',async()=>{
 const s=setup({waiting:waitingWorker(),saveError:true});await s.ready();await s.update();assert.equal(s.node('aboutUpdateBadge').dataset.state,'attention');assert.equal(s.node('aboutInstallUpdate').hidden,false);assert.equal(s.node('aboutInstallUpdate').disabled,false);assert.equal(s.reloads(),0);
});

test('session handover can be retried after a newer worker has already activated',async()=>{
 let s,releases=0;const worker=waitingWorker({postMessage:(message,ports)=>{
  if(message==='GET_VERSION'){ports[0].postMessage('v1.11.34');return;}
  s.registration.waiting=null;s.registration.active=worker;s.serviceWorker.controller=worker;worker.state='activated';ports[0].postMessage({activationRequested:true,version:'v1.11.34'});
 }});
 s=setup({waiting:worker,releaseSession:()=>++releases===1?Promise.reject(Error('Reading session is busy')):Promise.resolve()});await s.ready();await s.update();
 assert.equal(s.reloads(),0);assert.equal(s.node('aboutUpdateBadge').dataset.state,'attention');assert.equal(s.node('aboutInstallUpdate').hidden,false);assert.equal(s.node('aboutInstallUpdate').disabled,false);
 await s.update();assert.equal(releases,2);assert.equal(s.reloads(),1);
});
