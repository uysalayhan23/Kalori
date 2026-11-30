const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','service-worker.js'),'utf8');
assert.match(source,/kalori-static-v45/,'the newly verified market, meal and personal-data fixes must invalidate the old offline shell');
const handlers={};
const cache=new Map();
const deleted=[];
const cacheAPI={
 open:async()=>({addAll:async urls=>{for(const u of urls)cache.set(new URL(u,'https://example.test/app/').href,{ok:true,source:'precache',clone(){return this}})},put:async(req,res)=>{cache.set(req.url,res)}}),
 keys:async()=>['kalori-static-v39','kalori-static-v40','kalori-static-v41','kalori-static-v42','kalori-static-v43','kalori-static-v44','kalori-static-v45','other-app-cache'],
 delete:async key=>{deleted.push(key);return true;},
 match:async req=>cache.get(req.url)
};
let online=true;
let serverStatus=null;
const ctx={
 self:{
 location:{origin:'https://example.test'},
 registration:{scope:'https://example.test/app/'},
 clients:{claim:async()=>{}},
 skipWaiting:async()=>{},
 addEventListener(name,fn){handlers[name]=fn}
 },
 URL,Response:{error:()=>({error:true})},caches:cacheAPI,
 fetch:async req=>{
  if(!online)throw Error('offline');
  if(serverStatus!==null)return {ok:false,status:serverStatus,source:'server-error'};
  return {ok:true,source:'network',clone(){return this}};
 }
};
vm.runInNewContext(source,ctx);
const install={waitUntil(p){this.promise=p}};
handlers.install(install);
(async()=>{
 await install.promise;
 const activate={waitUntil(p){this.promise=p}};
 handlers.activate(activate);
 await activate.promise;
 assert.deepEqual(deleted,['kalori-static-v39','kalori-static-v40','kalori-static-v41','kalori-static-v42','kalori-static-v43','kalori-static-v44'],'activation must remove only older Kalori shells, not other caches');
 const route='https://example.test/app/index.html';
 let promise;let updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','online uses current file');
 await Promise.all(updates);
 online=false;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network','offline uses cached current file');
 online=true;
 serverStatus=503;
 updates=[];
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).source,'network',
   'temporary server failure must use the already cached app shell so diary navigation remains available');
 serverStatus=404;
 handlers.fetch({request:{method:'GET',url:route},waitUntil(p){updates.push(p)},respondWith(p){promise=p}});
 assert.equal((await promise).status,404,
   'permanent missing resources must not be hidden behind an old cached page');
 serverStatus=null;
 promise=undefined;
 handlers.fetch({request:{method:'GET',url:'https://example.test/api/v2/search'},respondWith(p){promise=p}});
 assert.equal(promise,undefined,'API responses are never cached');
 const shell=source.match(/const SHELL=\[([^;]+)\];/)[1];
 assert.match(shell,/manifest\.webmanifest/,'manifest pre-cached');
 console.log('PASS: offline shell refresh, fallback and API exclusion.');
})().catch(e=>{console.error(e);process.exitCode=1});
