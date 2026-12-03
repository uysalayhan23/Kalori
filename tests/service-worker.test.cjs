const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','service-worker.js'),'utf8');
assert.match(source,/const VERSION="kalori-static-v132";/,'the changed web application must refresh its offline shell');
const handlers={};
const cache=new Map();
const deleted=[];
let poisonInstall=false,poisonPartialInstall=false,poisonScriptMime=false,poisonMediaMime=false,poisonPrivateInstall=false,poisonNoCacheInstall=false,poisonVaryInstall=false,poisonRuntimePrivate=false,poisonNoCacheRuntime=false,poisonVaryRuntime=false,partialRuntime=false,androidManifestMime=false,poisonRuntimeScriptMime=false,poisonRuntimeMediaMime=false,skipCount=0,foreignCacheSpoof=null,cacheOpenError=false;
const mimeFor=url=>url.endsWith('.js')?'text/javascript':url.endsWith('.css')?'text/css':url.endsWith('.json')?'application/json':url.endsWith('.webmanifest')?'application/manifest+json':url.endsWith('.png')?'image/png':'text/html';
const cacheAPI={
 open:async()=>{if(cacheOpenError)throw Error('CacheStorage unavailable');return {addAll:async urls=>{for(const u of urls){
  const expected=new URL(u,'https://example.test/app/').href;
  cache.set(expected,{ok:true,status:poisonPartialInstall&&u==='./index.html'?206:200,url:poisonInstall&&u==='./index.html'?'https://unrelated.test/sign-in':expected,source:'precache',headers:{get:name=>name==='vary'?(poisonVaryInstall&&u==='./index.html'?'Accept-Language, Cookie':null):name==='cache-control'?(poisonPrivateInstall&&u==='./index.html'?'private, no-store':poisonNoCacheInstall&&u==='./index.html'?'no-cache, max-age=0':'public, max-age=600'):poisonScriptMime&&u==='./journal-data.js'||poisonMediaMime&&u==='./manifest.webmanifest'?'text/html':androidManifestMime&&u==='./manifest.webmanifest'?'text/plain':mimeFor(u)},clone(){return this}});
 }},put:async(req,res)=>{cache.set(req.url,res)},match:async req=>cache.get(typeof req==='string'?req:req.url)}},
 keys:async()=>['kalori-static-v39','kalori-static-v40','kalori-static-v41','kalori-static-v42','kalori-static-v43','kalori-static-v44','kalori-static-v45','kalori-static-v46','kalori-static-v47','kalori-static-v48','kalori-static-v49','kalori-static-v50','kalori-static-v51','kalori-static-v52','kalori-static-v53','kalori-static-v54','kalori-static-v55','kalori-static-v56','kalori-static-v57','kalori-static-v58','kalori-static-v59','kalori-static-v60','kalori-static-v61','kalori-static-v62','kalori-static-v63','kalori-static-v64','kalori-static-v65','kalori-static-v66','kalori-static-v67','kalori-static-v68','kalori-static-v69','kalori-static-v70','kalori-static-v71','kalori-static-v72','kalori-static-v73','kalori-static-v74','kalori-static-v75','kalori-static-v76','kalori-static-v77','kalori-static-v78','kalori-static-v79','kalori-static-v80','kalori-static-v81','kalori-static-v82','kalori-static-v83','kalori-static-v84','kalori-static-v85','kalori-static-v86','kalori-static-v87','kalori-static-v88','kalori-static-v89','kalori-static-v90','kalori-static-v91','kalori-static-v92','kalori-static-v93','kalori-static-v94','kalori-static-v95','kalori-static-v96','kalori-static-v97','kalori-static-v98','kalori-static-v99','kalori-static-v100','kalori-static-v101','kalori-static-v102','kalori-static-v103','kalori-static-v104','kalori-static-v105','kalori-static-v106','kalori-static-v107','kalori-static-v108','kalori-static-v109','kalori-static-v110','kalori-static-v111','kalori-static-v112','kalori-static-v113','kalori-static-v114','kalori-static-v115','kalori-static-v116','kalori-static-v117','kalori-static-v118','kalori-static-v119','kalori-static-v120','kalori-static-v121','kalori-static-v122','kalori-static-v123','kalori-static-v124','kalori-static-v125','kalori-static-v126','kalori-static-v127','kalori-static-v128','kalori-static-v129','kalori-static-v130','kalori-static-v131','kalori-static-v132','kalori-static-v133','kalori-static-v00059','kalori-static-v54-private','other-app-cache'],
 delete:async key=>{deleted.push(key);if(key==='kalori-static-v132')cache.clear();return true;},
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
  return {ok:true,status:partialRuntime?206:200,url:req.url,source:partialRuntime?'partial-online-response':poisonRuntimePrivate?'private-online-response':poisonNoCacheRuntime?'no-cache-online-response':poisonVaryRuntime?'cookie-vary-online-response':poisonRuntimeScriptMime?'html-for-script':poisonRuntimeMediaMime?'html-for-icon':'network',headers:{get:name=>name==='vary'?(poisonVaryRuntime?'Accept-Encoding, Cookie':null):name==='cache-control'?(poisonRuntimePrivate?'private, no-store':poisonNoCacheRuntime?'no-cache, max-age=0':'public, max-age=600'):poisonRuntimeScriptMime||poisonRuntimeMediaMime?'text/html':mimeFor(req.url)},clone(){return this}};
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
 poisonPrivateInstall=true;
 handlers.install(install);
 await assert.rejects(install.promise,/untrusted|private|cache|shell/i,
   'a private/no-store HTML response at a trusted shell URL must never enter the shared offline cache');
 assert.equal(skipCount,0,'private origin content must not activate an offline shell');
 poisonPrivateInstall=false;
 poisonNoCacheInstall=true;
 handlers.install(install);
 await assert.rejects(install.promise,/untrusted|cache|shell/i,
   'a no-cache page requires revalidation on every use and cannot become trusted offline HTML');
 assert.equal(skipCount,0,'no-cache source pages cannot activate an unverified offline shell');
 poisonNoCacheInstall=false;
 poisonVaryInstall=true;
 handlers.install(install);
 await assert.rejects(install.promise,/untrusted|vary|cookie|shell/i,
   'a Cookie-dependent 200 HTML page is not a universal static shell and cannot be pre-cached');
 assert.equal(skipCount,0,'personalized Vary: Cookie shell must never be accepted for offline use');
 poisonVaryInstall=false;
 poisonMediaMime=true;
 handlers.install(install);
 await assert.rejects(install.promise,/untrusted|content.type|mime|shell/i,
   'a same-URL HTML error body for the web manifest must not install as a trusted offline manifest');
 assert.equal(skipCount,0,'a poisoned offline manifest must not activate a broken offline shell');
 poisonMediaMime=false;
 poisonInstall=true;
 await assert.rejects(install.promise,/untrusted|redirect|shell|cache/i,
   'a redirect during initial shell pre-cache must block an unsafe service-worker installation');
 assert.equal(skipCount,0,'a poisoned initial cache must never activate the untrusted shell');
 deleted.length=0;
 poisonInstall=false;
 poisonPartialInstall=true;
 handlers.install(install);
 await assert.rejects(install.promise,/untrusted|partial|content|shell/i,
   'HTTP 206 supplies only a byte range and cannot become a complete offline app shell');
 assert.equal(skipCount,0,'partial shell downloads must never activate a broken offline diary');
 poisonPartialInstall=false;
 deleted.length=0;
 androidManifestMime=true;
 handlers.install(install);
 await install.promise;
 assert.equal(skipCount,1,
   'AndroidX WebViewAssetLoader sends unknown .webmanifest extensions as text/plain; its real shell must remain installable');
 androidManifestMime=false;
 handlers.install(install);
 await install.promise;
 assert.equal(skipCount,2,'clean same-origin shell may install normally after an invalid pre-cache attempt');
 // A reinstall of the SAME shell version can happen while its previous copy
 // is already verified. An origin that now redirects a manifest/request must
 // not overwrite that offline copy and then delete it on install failure.
 const verifiedHome='https://example.test/app/index.html';
 const retainedShell=cache.get(verifiedHome);
 poisonInstall=true;
 handlers.install(install);
 await assert.doesNotReject(install.promise,
   'a fully verified current shell should survive a same-version reinstall while the origin redirects');
 assert.equal(cache.get(verifiedHome),retainedShell,
   'a failed online re-download must neither replace nor erase the existing verified offline diary');
 poisonInstall=false;
 const activate={waitUntil(p){this.promise=p}};
 handlers.activate(activate);
 await activate.promise;
 assert.ok(!deleted.includes('kalori-static-v132'),
   'activation must preserve its current verified offline shell');
 assert.ok(!deleted.includes('kalori-static-v132'),
   'an older worker activating late must never delete the newer verified offline shell');
 assert.ok(!deleted.includes('kalori-static-v54-private'),
   'cleanup must not delete unrelated caches with an overlapping prefix');
 assert.ok(!deleted.includes('kalori-static-v00059'),
   'non-canonical zero-padded cache names are not verified Kalori versions and must not be deleted');
 assert.deepEqual(deleted,['kalori-static-v39','kalori-static-v40','kalori-static-v41','kalori-static-v42','kalori-static-v43','kalori-static-v44','kalori-static-v45','kalori-static-v46','kalori-static-v47','kalori-static-v48','kalori-static-v49','kalori-static-v50','kalori-static-v51','kalori-static-v52','kalori-static-v53','kalori-static-v54','kalori-static-v55','kalori-static-v56','kalori-static-v57','kalori-static-v58','kalori-static-v59','kalori-static-v60','kalori-static-v61','kalori-static-v62','kalori-static-v63','kalori-static-v64','kalori-static-v65','kalori-static-v66','kalori-static-v67','kalori-static-v68','kalori-static-v69','kalori-static-v70','kalori-static-v71','kalori-static-v72','kalori-static-v73','kalori-static-v74','kalori-static-v75','kalori-static-v76','kalori-static-v77','kalori-static-v78','kalori-static-v79','kalori-static-v80','kalori-static-v81','kalori-static-v82','kalori-static-v83','kalori-static-v84','kalori-static-v85','kalori-static-v86','kalori-static-v87','kalori-static-v88','kalori-static-v89','kalori-static-v90','kalori-static-v91','kalori-static-v92','kalori-static-v93','kalori-static-v94','kalori-static-v95','kalori-static-v96','kalori-static-v97','kalori-static-v98','kalori-static-v99','kalori-static-v100','kalori-static-v101','kalori-static-v102','kalori-static-v103','kalori-static-v104','kalori-static-v105','kalori-static-v106','kalori-static-v107','kalori-static-v108','kalori-static-v109','kalori-static-v110','kalori-static-v111','kalori-static-v112','kalori-static-v113','kalori-static-v114','kalori-static-v115','kalori-static-v116','kalori-static-v117','kalori-static-v118','kalori-static-v119','kalori-static-v120','kalori-static-v121','kalori-static-v122','kalori-static-v123','kalori-static-v124','kalori-static-v125','kalori-static-v126','kalori-static-v127','kalori-static-v128','kalori-static-v129','kalori-static-v130','kalori-static-v131'],'activation must remove only older Kalori shells, not other caches');
 const route='https://example.test/app/index.html';
 let promise;let updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','online uses current file');
 await Promise.all(updates);
 online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','offline uses cached current file');
 // A server/proxy can return 206 Partial Content for a static HTML request.
 // HTTP 206 is successful but contains only a slice, not the full diary shell.
 online=true;partialRuntime=true;updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'partial-online-response','the browser may display a live 206 response');
 await Promise.all(updates);
 partialRuntime=false;online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','partial HTTP 206 must never overwrite the complete verified offline shell');
 // Even when the URL and MIME exactly match, the origin can mark a document
 // private/no-store because it contains account-specific information.
 // Never replace an already verified static cache with that private body.
 online=true;poisonRuntimePrivate=true;updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'private-online-response','online private response remains visible');
 await Promise.all(updates);
 poisonRuntimePrivate=false;online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','private/no-store HTTP body must never replace the trusted offline shell');
 online=true;poisonNoCacheRuntime=true;updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'no-cache-online-response','live no-cache responses remain usable online');
 await Promise.all(updates);
 poisonNoCacheRuntime=false;online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','no-cache requires revalidation and must not replace verified offline content');
 // An HTTP 200 HTML response with Vary: Cookie can contain an account-bound
 // page even when its Cache-Control says public. Never put it in a shared
 // offline shell; keep the last verified unvarying version available offline.
 online=true;poisonVaryRuntime=true;updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'cookie-vary-online-response','the personalized live response is still visible online');
 await Promise.all(updates);
 poisonVaryRuntime=false;online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','Vary: Cookie 200 must not overwrite the offline public diary shell');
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
 cache.set(scriptRoute,{ok:true,status:200,url:scriptRoute,source:'stale-html-script',headers:{get:()=> 'text/html'}});
 handlers.fetch({request:{method:'GET',url:scriptRoute},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).error,true,
   'an already poisoned same-URL HTML entry must not be served as offline executable JavaScript');
 cache.set(scriptRoute,verifiedScript);
 // The manifest and icons are installed offline, too. A 200 HTML login page
 // masquerading as an icon must neither replace the verified PNG nor be
 // shown to a user on the next offline launch.
 const iconRoute='https://example.test/app/icon-192.png';
 poisonRuntimeMediaMime=true;online=true;updates=[];
 handlers.fetch({request:{method:'GET',url:iconRoute},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'html-for-icon','a bad origin response may still surface online');
 await Promise.all(updates);
 poisonRuntimeMediaMime=false;online=false;
 handlers.fetch({request:{method:'GET',url:iconRoute},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'precache','an HTML login page must not overwrite a verified offline PNG icon');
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
 cache.set(route,{ok:true,status:200,url:'https://unrelated.test/sign-in',source:'poisoned-legacy-cache'});
 online=true;
 serverStatus=503;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).status,503,
   'a 503 must be shown when the only cached shell is an untrusted redirect');
 online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).error,true,
   'offline fallback must not render an untrusted cached document');
 cache.set(route,{ok:true,status:200,url:'https://example.test/app/profile.html',source:'wrong-shell-document'});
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
