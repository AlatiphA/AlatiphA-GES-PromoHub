/* Compare the running page, active worker and a fresh published release before reporting current. */
(() => {
 'use strict';
 const running=APP_VERSION,check=document.getElementById('aboutCheckUpdates'),install=document.getElementById('aboutInstallUpdate'),status=document.getElementById('aboutUpdateStatus');
 const releaseKey='ges-promohub-release-check-v1',badge=document.getElementById('aboutUpdateBadge'),latestLabel=document.getElementById('aboutLatestVersion'),checkedLabel=document.getElementById('aboutLastChecked');
 document.getElementById('aboutAppVersion').textContent=running;
 document.getElementById('aboutInstallApp')?.addEventListener('click',async()=>{if(typeof window.promoHubInstall==='function')await window.promoHubInstall();else document.getElementById('aboutInstallStatus').textContent='Open your browser menu and choose Install app or Add to Home screen.';});
 let registration=null,checking=false,installing=false,reloadRequested=false,latest=null,active=null,changed=false,activationCheck=null,checkedAt=0,phase='unknown',releaseVerified=false;
 try{const saved=JSON.parse(localStorage.getItem(releaseKey)||'null');if(/^\d+\.\d+\.\d+$/.test(saved?.version||'')&&Number.isFinite(saved.checkedAt)&&saved.checkedAt>0&&Number.isFinite(new Date(saved.checkedAt).getTime())){latest=saved.version;checkedAt=saved.checkedAt;}}catch{}
 function summary(){
  if(badge){badge.textContent=({unknown:'Not checked',checking:'Checking',current:'Up to date',available:'Update available',attention:'Check needed'})[phase];if(badge.dataset)badge.dataset.state=phase;}
  if(latestLabel)latestLabel.textContent=latest||'Not checked';
  if(checkedLabel)checkedLabel.textContent=checkedAt?new Date(checkedAt).toLocaleString():'Not checked yet';
 }
 const say=(text,state='attention')=>{status.textContent=text;phase=state;summary();};
 function newer(a,b){const parse=v=>String(v||'').replace(/^v/,'').split('.').map(Number);if(!/^v?\d+\.\d+\.\d+$/.test(a||''))return false;const x=parse(a),y=parse(b);for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i];}return false;}
 const reloadNeeded=()=>changed||newer(active,running)||newer(latest,running);
 const canInstall=()=>!!registration?.waiting||changed||newer(active,running);
 function render(){check.disabled=checking||installing||!registration;install.hidden=!canInstall()&&!installing;install.disabled=!canInstall()||checking||installing||!!registration?.installing;install.textContent=installing?'Installing...':'Install update';summary();}
 function ready(){const version=newer(latest,running)?latest:newer(active,running)?String(active).replace(/^v/,''):null;say((version?'Version '+version+' is ready to install.':'An update is ready to install.')+' Select Install update to update and refresh PromoHub.','available');render();}
 function workerVersion(worker){return new Promise(resolve=>{if(!worker){resolve(null);return;}const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(null);},2500);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(typeof e.data==='string'?e.data:null);};try{worker.postMessage('GET_VERSION',[channel.port2]);}catch{clearTimeout(timer);channel.port1.close();resolve(null);}});}
 async function publishedVersion(){
  const url=new URL('./version.json',window.location.href);url.searchParams.set('release-check',Date.now()+'-'+Math.random());
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch(url.href,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('Release check unavailable');
   const value=(await response.json()).version;if(!/^\d+\.\d+\.\d+$/.test(value||''))throw Error('Release metadata unavailable');return value;
  }finally{clearTimeout(timer);}
 }
 function withTimeout(work,milliseconds,message){let timer;return Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),milliseconds);})]).finally(()=>clearTimeout(timer));}
 function describe(verified=releaseVerified){
  if(installing){render();return;}
  if(registration?.waiting){ready();return;}
  if(registration?.installing){say('Downloading update...','available');render();return;}
  if(canInstall()){ready();return;}
  if(reloadNeeded()){say('Version '+latest+' is available. Waiting for the download to finish; check again if needed.','available');render();return;}
  if(!navigator.onLine){say('Connect to the internet to check the latest release.');render();return;}
  if(verified&&latest===running&&active?.replace(/^v/,'')===running)say('You are up to date. Version '+running+'.','current');
  else say(verified?'The app cache is not yet verified. Check again before going offline.':'Check for the latest PromoHub release.',verified?'attention':'unknown');
  render();
 }
 function waitForInstall(worker){return new Promise((resolve,reject)=>{
  let done=false;const timer=setTimeout(()=>finish(Error('Update download timed out.')),60000);
  function finish(error){if(done)return;done=true;clearTimeout(timer);worker.removeEventListener?.('statechange',change);error?reject(error):resolve();}
  function change(){if(['installed','activated'].includes(worker.state))finish();else if(worker.state==='redundant')finish(Error('Update download failed.'));}
  worker.addEventListener?.('statechange',change);change();
 });}
 function activateUpdate(worker){return new Promise((resolve,reject)=>{
  let done=false;const channel=new MessageChannel();const timer=setTimeout(()=>finish(Error('Update activation timed out.')),30000);
  const poll=setInterval(change,250);
  function finish(error){if(done)return;done=true;clearTimeout(timer);clearInterval(poll);channel.port1.close();worker.removeEventListener?.('statechange',change);if(activationCheck===change)activationCheck=null;error?reject(error):resolve();}
  function change(){if(navigator.serviceWorker.controller===worker||(['activating','activated'].includes(worker.state)&&registration.active===worker))finish();else if(worker.state==='redundant')finish(Error('Update activation failed.'));}
  activationCheck=change;worker.addEventListener?.('statechange',change);
  // Navigation after this worker's acknowledgement releases old live requests that can block activation.
  channel.port1.onmessage=e=>{const version=String(e.data?.version||'').replace(/^v/,'');if(e.data?.activationRequested===true&&/^\d+\.\d+\.\d+$/.test(version)&&!newer(running,version))finish();};
  try{change();if(!done)worker.postMessage({type:'PROMOHUB_ACTIVATE_UPDATE'},[channel.port2]);}catch(error){finish(error);}
 });}
 function watch(worker){if(!worker)return;worker.addEventListener('statechange',async()=>{if(worker.state==='installed'){if(installing||checking)return;active=await workerVersion(registration.active||navigator.serviceWorker.controller);describe();}else if(worker.state==='redundant'){if(installing||checking)return;say('Update could not be prepared. Check your connection and retry.');render();}});}
 async function checkUpdates(){
  if(!registration||checking||installing)return;
  if(!navigator.onLine){releaseVerified=false;say('Connect to the internet to check the latest release.');render();return;}
  checking=true;releaseVerified=false;say('Checking latest release...','checking');render();let verified=false;
  try{
   latest=await publishedVersion();checkedAt=Date.now();verified=true;releaseVerified=true;
   try{localStorage.setItem(releaseKey,JSON.stringify({version:latest,checkedAt}));}catch{}
   summary();
   await withTimeout(registration.update(),30000,'Update check timed out.');active=await workerVersion(registration.active||navigator.serviceWorker.controller);
   if(registration.installing){watch(registration.installing);say('Downloading update...','available');await waitForInstall(registration.installing);}
   describe(verified);
  }catch(e){releaseVerified=false;active=await workerVersion(registration.active||navigator.serviceWorker.controller);if(canInstall())describe();else say('Could not verify the latest release. Please retry.');console.error('Update check failed:',e);}
  finally{checking=false;render();}
 }
 async function installUpdate(){
  if(checking||installing||reloadRequested||!canInstall())return;
  installing=true;say('Installing update...','available');render();
  try{
   if(typeof persistCurrentReaderPosition==='function')persistCurrentReaderPosition();
   if(registration.installing)await waitForInstall(registration.installing);
   if(!registration.waiting&&newer(latest,running)&&!newer(active,running)&&!changed){
    await withTimeout(registration.update(),30000,'Update check timed out.');if(registration.installing)await waitForInstall(registration.installing);
    active=await workerVersion(registration.active||navigator.serviceWorker.controller);
    if(!registration.waiting&&!newer(active,running))throw Error('The new app cache is not ready yet.');
   }
   const worker=registration.waiting;if(worker)await activateUpdate(worker);
   // Release the current reading session before the refreshed page can claim it.
   if(typeof readerSessionRelease==='function')await withTimeout(readerSessionRelease(),15000,'Reading session is still closing.');
   if(typeof persistCurrentReaderPosition==='function')persistCurrentReaderPosition();
   if(!reloadRequested){reloadRequested=true;say('Finishing update. Refreshing...','available');window.location.reload();}
  }catch(error){active=await workerVersion(registration?.active||navigator.serviceWorker.controller);installing=false;say('Could not finish the update. Check your connection and retry Install update.');render();console.error('Update installation failed:',error);}
 }
 check.addEventListener('click',checkUpdates);install.addEventListener('click',installUpdate);
 document.getElementById('profileAboutSettings')?.addEventListener('toggle',async event=>{if(!event.target.open||!registration||checking||installing)return;active=await workerVersion(registration.active||navigator.serviceWorker.controller);if(!checking&&!installing)describe();});
 window.addEventListener('offline',()=>{releaseVerified=false;if(!checking&&!installing)describe();});
 summary();
 if(!('serviceWorker' in navigator)){say('App updates are not supported in this browser.');render();return;}
 navigator.serviceWorker.addEventListener('controllerchange',async()=>{if(installing){activationCheck?.();return;}active=await workerVersion(navigator.serviceWorker.controller);changed=newer(active,running);describe();});
 check.disabled=true;
 (async()=>await navigator.serviceWorker.getRegistration('./')||await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}))().then(async value=>{registration=value;registration.addEventListener('updatefound',()=>{if(!installing)say('Downloading update...','available');watch(registration.installing);render();});active=await workerVersion(registration.active||navigator.serviceWorker.controller);if(registration.installing)watch(registration.installing);describe();}).catch(e=>{say('Update service unavailable. Reopen the app online and retry.');console.error('Service worker registration failed:',e);});
})();
