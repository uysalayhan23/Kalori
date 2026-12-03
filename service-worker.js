/* Offline app shell only: never cache API responses or private diary data. */
const VERSION="kalori-static-v132";
const SHELL=["./","./index.html","./foods.html","./meal-builder.html","./profile.html","./barcode.html","./history.html","./tracking.html","./blood-pressure.html","./period-tracker.html","./health-records.js","./health-ui.js","./food-search.js","./food-discovery.js","./food-catalog.js","./packaged-foods.js","./usda-foods.js","./usda-nutrients.json","./food-nutrition-ui.js","./food-quality.js","./journal-data.js","./full-backup.js","./kalori-ui.css","./kalori-nav.js","./apple-touch-icon.png","./icon-192.png","./icon-512.png","./manifest.webmanifest"];
function trustedShellMime(url,response){
  // A 200 login/error document can be served at the exact same URL as a JS,
  // CSS, JSON, manifest or image asset. Neither a matching URL nor HTTP 200 proves its type.
  // Never commit such an HTML body as offline executable app code/data.
  // A same-URL text/html response can still be user-specific. Respect the
  // origin's explicit private/no-store instruction or an instruction that
  // every subsequent use requires online revalidation. A no-cache response
  // may be stored by a normal HTTP cache, but must not be served offline.
  // A successful 200 HTML page can vary by sign-in cookies or bearer auth
  // while still claiming public cacheability. Offline CacheStorage must not
  // bind a personalized body to the universal diary shell request URL.
  const varies=response?.headers?.get?.("vary")||"";
  if(varies.split(",").some(field=>/^(?:cookie|authorization|\*)$/i.test(field.trim())))return false;
  const policy=response?.headers?.get?.("cache-control")||"";
  if(/(?:^|,)\s*(?:private|no-store|no-cache|must-revalidate|proxy-revalidate)(?=[,;=\s]|$)/i.test(policy))return false;
  const mime=response?.headers?.get?.("content-type")?.split(";",1)[0].trim().toLowerCase()||"";
  const file=url.pathname.toLowerCase();
  if(file.endsWith(".js"))return /^(?:text|application)\/(?:javascript|ecmascript|x-javascript)$/.test(mime);
  if(file.endsWith(".css"))return mime==="text/css";
  if(file.endsWith(".json"))return mime==="application/json";
  // AndroidX WebViewAssetLoader 1.12.1 falls back to text/plain for the
  // .webmanifest extension. Keep the Android offline shell installable while
  // still rejecting text/html login/error responses for this exact URL.
  if(file.endsWith(".webmanifest"))return mime==="application/manifest+json"||mime==="application/json"||mime==="text/plain";
  if(file.endsWith(".png"))return mime==="image/png";
  if(file.endsWith(".html")||file.endsWith("/"))return mime==="text/html";
  return true;
}
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(VERSION).then(async cache=>{
    const verified=async()=>{
      for(const relative of SHELL){
        const expected=new URL(relative,self.registration.scope).href;
        const response=await cache.match(expected);
        // Response.ok also covers HTTP 206 byte ranges. A partial page/script
        // can render online but must never count as a complete offline shell.
        if(!response||response.status!==200||response.url!==expected||!trustedShellMime(new URL(expected),response))return false;
      }
      return true;
    };
    // A second worker can install with the same static version while a
    // complete, verified shell is already cached. Re-downloading into that
    // cache may overwrite a good entry and then delete the whole offline
    // diary if another origin response redirects or fails validation.
    if(await verified())return;
    await cache.addAll(SHELL);
    if(!await verified())throw new Error("Untrusted app shell redirect or content-type during install");
  }).catch(async error=>{
    await caches.delete(VERSION);
    throw error;
  }).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  // A delayed activation must not erase a newer version's verified shell.
  // Only canonical *older* Kalori cache names belong to this cleanup;
  // a different app or an in-flight newer install may share this origin.
  const prefix="kalori-static-v",currentVersion=Number(VERSION.slice(prefix.length));
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>{
    if(!key.startsWith(prefix))return false;
    const suffix=key.slice(prefix.length);
    // Only canonical Kalori version keys are ours. `v00059` is not `v59`:
    // deleting an arbitrary origin cache merely because Number() normalizes
    // its suffix could remove another app's offline data.
    return /^[1-9]\d*$/.test(suffix)&&Number(suffix)<currentVersion;
  }).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  const allowed=SHELL.some(relative=>new URL(relative,self.registration.scope).href===url.href);
  if(!allowed)return;
  const trustedFallback=async()=>{
    // CacheStorage.match searches every cache, including unrelated apps'
    // caches. A matching URL and response.url is not proof that the body
    // belongs to this version's verified Kalori shell. Read only our cache.
    try{
      const cached=await caches.open(VERSION).then(cache=>cache.match(request));
      // Defend against mis-keyed/redirected entries even inside this cache.
      return cached&&cached.status===200&&cached.url===url.href&&trustedShellMime(url,cached)?cached:null;
    }catch{
      // Storage access may be revoked even while HTTP fetch still works.
      // Preserve the actual HTTP response (or an offline error) in that case.
      return null;
    }
  };
  event.respondWith(
    fetch(request).then(async response=>{
      // A temporary origin failure must not strand an offline-capable diary
      // on an HTTP error page when its previously verified shell is cached.
      // Keep real 4xx responses visible, and never cache unsuccessful responses.
      if(response.status>=500&&response.status<600){
        const cached=await trustedFallback();
        if(cached)return cached;
      }
      // A server may redirect an allowed app-shell URL to an unrelated page
      // (including a CORS-enabled external login). Never persist that body
      // under a trusted offline diary URL, even when HTTP status is 200.
      if(response.status===200&&response.url===url.href&&trustedShellMime(url,response)){
        const copy=response.clone();event.waitUntil(caches.open(VERSION).then(cache=>cache.put(request,copy)));
      }
      return response;
    }).catch(()=>trustedFallback().then(cached=>cached||Response.error()))
  );
});
