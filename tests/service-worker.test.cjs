const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','service-worker.js'),'utf8');
assert.match(source,/kalori-static-v59/,'the changed web application must refresh its offline shell');
const handlers={};
const cache=new Map();
const deleted=[];
let poisonInstall=false,poisonScriptMime=false,poisonRuntimeScriptMime=false,skipCount=0,foreignCacheSpoof=null,cacheOpenError=false;
const mimeFor=url=>url.endsWith('.js')?'text/javascript':url.endsWith('.css')?'text/css':url.endsWith('.json')?'application/json':'text/html';
const cacheAPI={
 open:async()=>{if(cacheOpenError)throw Error('CacheStorage unavailable');return {addAll:async urls=>{for(const u of urls){
  const expected=new URL(u,'https://example.test/app/').href;
  cache.set(expected,{ok:true,url:poisonInstall&&u==='./index.html'?'https://unrelated.test/sign-in':expected,source:'precache',headers:{get:()=>poisonScriptMime&&u==='./journal-data.js'?'text/html':mimeFor(u)},clone(){return this}});
 }},put:async(req,res)=>{cache.set(req.url,res)},match:async req=>cache.get(typeof req==='string'?req:req.url)}},
 keys:async()=>['kalori-static-v39','kalori-static-v40','kalori-static-v41','kalori-static-v42','kalori-static-v43','kalori-static-v44','kalori-static-v45','kalori-static-v46','kalori-static-v47','kalori-static-v48','kalori-static-v49','kalori-static-v50','kalori-static-v51','kalori-static-v52','kalori-static-v53','kalori-static-v54','kalori-static-v55','kalori-static-v56','kalori-static-v57','kalori-static-v58','kalori-static-v59','kalori-static-v60','kalori-static-v54-private','other-app-cache'],
 delete:async key=>{deleted.push(key);if(key==='kalori-static-v59')cache.clear();return true;},
 match:async req=>foreignCacheSpoof||cache.get(typeof req==='string'?req:req.url)
};
let online=true;
let serverStatus=null;
let redirectToExternal=false;
const ctx={
 self:{
 location:{origin:'https://example.test'},
 registration:{scope:'https://example.test/app/'},
 clients:{claim:async()=>{}},
 skipWaiting:async()=>{skipCount++;},
 addEventListener(name,fn){handlers[name]=fn}
 },
 URL,Response:{error:()=>({error:true})},caches:cacheAPI,
 fetch:async req=>{
  if(!online)throw Error('offline');
  if(serverStatus!==null)return {ok:false,status:serverStatus,source:'server-error'};
  if(redirectToExternal)return {ok:true,url:'https://unrelated.test/sign-in',source:'foreign-redirect',clone(){return this}};
  return {ok:true,url:req.url,source:poisonRuntimeScriptMime?'html-for-script':'network',headers:{get:()=>poisonRuntimeScriptMime?'text/html':mimeFor(req.url)},clone(){return this}};
 }
};
vm.runInNewContext(source,ctx);
const install={waitUntil(p){this.promise=p}};
handlers.install(install);
(async()=>{
 poisonScriptMime=true;
 await assert.rejects(install.promise,/content.type|mime|html|script|shell/i,
   'a same-URL HTML response for a JavaScript shell asset must not install as trusted offline JS');
 assert.equal(skipCount,0,'mislabeled JavaScript must never activate a broken offline shell');
 poisonScriptMime=false;
 poisonInstall=true;
 await assert.rejects(install.promise,/untrusted|redirect|shell|cache/i,
   'a redirect during initial shell pre-cache must block an unsafe service-worker installation');
 assert.equal(skipCount,0,'a poisoned initial cache must never activate the untrusted shell');
 deleted.length=0;
 poisonInstall=false;
 handlers.install(install);
 await install.promise;
 assert.equal(skipCount,1,'clean same-origin shell may install normally after an invalid pre-cache attempt');
 const activate={waitUntil(p){this.promise=p}};
 handlers.activate(activate);
 await activate.promise;
 assert.ok(!deleted.includes('kalori-static-v60'),
   'an older worker activating late must never delete the newer verified offline shell');
 assert.ok(!deleted.includes('kalori-static-v54-private'),
   'cleanup must not delete unrelated caches with an overlapping prefix');
 assert.deepEqual(deleted,['kalori-static-v39','kalori-static-v40','kalori-static-v41','kalori-static-v42','kalori-static-v43','kalori-static-v44','kalori-static-v45','kalori-static-v46','kalori-static-v47','kalori-static-v48','kalori-static-v49','kalori-static-v50','kalori-static-v51','kalori-static-v52','kalori-static-v53','kalori-static-v54','kalori-static-v55','kalori-static-v56','kalori-static-v57','kalori-static-v58'],'activation must remove only older Kalori shells, not other caches');
 const route='https://example.test/app/index.html';
 let promise;let updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','online uses current file');
 await Promise.all(updates);
 online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','offline uses cached current file');
 // A backend can return an HTML login/error page with HTTP 200 and the
 // exact same JavaScript URL. It must not overwrite the verified offline JS.
 const scriptRoute='https://example.test/app/journal-data.js';
 poisonRuntimeScriptMime=true;online=true;updates=[];
 handlers.fetch({request:{method:'GET',url:scriptRoute},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'html-for-script','network response remains visible');
 await Promise.all(updates);
 poisonRuntimeScriptMime=false;online=false;
 handlers.fetch({request:{method:'GET',url:scriptRoute},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'precache','HTML body must not replace trusted offline JavaScript');
 const verifiedScript=cache.get(scriptRoute);
 cache.set(scriptRoute,{ok:true,url:scriptRoute,source:'stale-html-script',headers:{get:()=> 'text/html'}});
 handlers.fetch({request:{method:'GET',url:scriptRoute},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).error,true,
   'an already poisoned same-URL HTML entry must not be served as offline executable JavaScript');
 cache.set(scriptRoute,verifiedScript);
 online=true;
 // Global CacheStorage.match searches *every* cache in order. Another app's
 // cache may contain the same request URL and a successful response with a
 // matching URL but an unrelated body. Kalori's fallback must use only the
 // verified shell cache owned by this service worker.
 foreignCacheSpoof={ok:true,url:route,source:'foreign-cache-masquerade'};
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network',
   'foreign cache with the same URL must not replace the trusted Kalori shell');
 foreignCacheSpoof=null;
 online=true;
 serverStatus=503;
 updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network',
   'temporary server failure must use the already cached app shell so diary navigation remains available');
 // CacheStorage may reject when browser storage is unavailable or revoked.
 // It must not replace a real HTTP response with a failed navigation.
 cacheOpenError=true;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).status,503,
   'a cache access failure should reveal the 503 response, not reject the navigation');
 online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).error,true,
   'offline cache access failure must produce a safe network error response');
 cacheOpenError=false;
 online=true;
 serverStatus=404;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).status,404,
   'permanent missing resources must not be hidden behind an old cached page');
 serverStatus=null;
 redirectToExternal=true;
 updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'foreign-redirect','a redirect can still be surfaced to the browser');
 await Promise.all(updates);
 redirectToExternal=false;
 online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network',
   'a cross-origin redirect must not poison the cached diary shell for the next offline launch');
 // A legacy/foreign cache can still hold an unsafe response for a trusted
 // request key. A cache HIT is not, by itself, proof of response provenance.
 const trustedCached=cache.get(route);
 cache.set(route,{ok:true,url:'https://unrelated.test/sign-in',source:'poisoned-legacy-cache'});
 online=true;
 serverStatus=503;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).status,503,
   'a 503 must be shown when the only cached shell is an untrusted redirect');
 online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).error,true,
   'offline fallback must not render an untrusted cached document');
 cache.set(route,{ok:true,url:'https://example.test/app/profile.html',source:'wrong-shell-document'});
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).error,true,
   'a cached response for a different in-app route must not masquerade as the diary');
 cache.set(route,trustedCached);
 serverStatus=null;
 online=true;
 promise=undefined;
 handlers.fetch({request:{method:'GET',url:'https://example.test/api/v2/search'},respondWith(p){promise=p}});
 assert.equal(promise,undefined,'API responses are never cached');
 const shell=source.match(/const SHELL=\[([^;]+)\];/)[1];
 assert.match(shell,/manifest\.webmanifest/,'manifest pre-cached');
 console.log('PASS: offline shell refresh, fallback and API exclusion.');
})().catch(e=>{console.error(e);process.exitCode=1});
