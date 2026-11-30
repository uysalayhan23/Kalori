const assert=require('node:assert/strict');
const api=require('../food-discovery.js');
const product=(code,name,kcal)=>({code,product_name_tr:name,nutriments:{'energy-kcal_100g':kcal,proteins_100g:3},quantity:'75 g',brands:'Örnek'});
const sample=product('8691234567890','Peynirli sandviç',245);
assert.match(api.url('peynirli sandviç'),/page_size=20/);
assert.match(api.url('peynirli sandviç'),/search_terms=peynirli\+sandvi/);
// OFF's v1 full-text endpoint supports a country-tag clause; Turkish users
// should see products reported for Türkiye first, not the global catalog.
const turkiyeUrl=new URL(api.url('peynirli sandviç'));
assert.equal(turkiyeUrl.searchParams.get('tagtype_0'),'countries');
assert.equal(turkiyeUrl.searchParams.get('tag_contains_0'),'contains');
assert.match(turkiyeUrl.searchParams.get('tag_0'),/^(?:Turkey|en:turkey)$/i);
assert.equal(new URL(api.url('cheese',{turkeyOnly:false})).searchParams.has('tagtype_0'),false,
  'an explicit global-search opt-out remains possible without changing the user-initiated lookup');
assert.throws(()=>api.url('su'),/3/);
assert.throws(()=>api.url('x'.repeat(81)),/80/);
const normalized=api.normalize(sample);
assert.equal(normalized.kcal,245);
assert.equal(normalized.protein,3);
assert.equal(normalized.carbs,null,'missing macros must not be invented');
assert.equal(normalized.source,'Open Food Facts');
assert.equal(api.numeric(' \t ',900),null,'blank source nutrient text is unknown, not measured zero');
assert.equal(api.numeric(false,900),null,'boolean OFF nutrient payloads are not nutritional measurements');
assert.equal(api.normalize({...sample,nutriments:{'energy-kcal_100g':'  '}}),null,
  'an OFF product with blank energy must never enter the library as a verified zero-calorie food');
assert.equal(api.normalize({...sample,nutriments:{'energy-kcal_100g':false}}),null,
  'a malformed boolean energy value must not be misread as 0 kcal');
assert.equal(api.normalize({...sample,nutriments:{'energy-kcal_100g':80,proteins_100g:' '}})?.protein,null,
  'missing protein must remain null rather than inventing 0 g');
const englishOnlyName=api.normalize({...sample,product_name_tr:' \t ',product_name:'Plain yogurt'});
assert.equal(englishOnlyName?.name,'Plain yogurt',
  'OFF whitespace-only Turkish product name must fall back to its actual sourced original name');
const quantityAsBrand=api.normalize({...sample,brands:'50 g'});
assert.equal(quantityAsBrand?.brand,'',
  'a package weight mistakenly reported in OFF brands must not appear as a Turkish brand');
const marketSample={...sample,stores:'BİM, A101; Şok Marketler | Migros Jet, Anpa Gross Market'};
const reported=api.normalize(marketSample);
assert.equal(reported.store,'','OFF free-text stores must not be presented as guaranteed product availability');
assert.equal(reported.reportedStores,marketSample.stores,'preserve OFF reported store evidence separately');
assert.deepEqual(reported.reportedMarketTags,['BİM','A101','ŞOK','Migros','Anpa Gross']);
const unrelated=api.normalize({...sample,stores:'Bimer, Migroskop, Ambar, Anpa Grossman'});
assert.deepEqual(unrelated.reportedMarketTags,[],
  'lookalike store words must not create false Turkish retailer associations');
assert.equal(api.normalize({...sample,stores:'  '} ).reportedStores,'',
  'missing source store evidence must remain absent');
assert.equal(api.normalize({...sample,stores:{name:'A101'}}).reportedStores,'',
  'non-text OFF store payloads must not turn into misleading labels');
assert.equal(api.normalize(product('8691234567890','Su',null)),null,'unknown kcal omitted');
const zeroWater=product('8691234567890','Su',0);zeroWater.nutriments.proteins_100g=0;
assert.equal(api.normalize(zeroWater).kcal,0,'consistent zero kcal water valid');
const zeroChocolate=product('8691234567890','Çikolata',0);zeroChocolate.nutriments.proteins_100g=0;
assert.equal(api.normalize(zeroChocolate),null,'implausible zero-energy chocolate must not enter online library');
const inconsistent=product('8691234567890','Şişe içecek',0);
inconsistent.quantity='500 ml';inconsistent.nutriments.carbohydrates_100g=12;
assert.equal(api.normalize(inconsistent),null,'0 kcal with reported nonzero macros must be rejected before saving');
assert.equal(api.normalize(product('bad','Bad',100)),null);
// New OFF imports must use a structurally valid GS1 GTIN, not just any
// 8..14-digit string. These are synthetic fixtures, not real food claims.
for(const code of ['96385074','036000291452','8691234567890','10012345678902']){
  assert.equal(api.normalize(product(code,'Örnek ürün',125))?.barcode,code,
    'valid GTIN must retain all source digits, including a leading zero');
}
const storageForInvalidGtin={getItem:()=>null,setItem:()=>{throw Error('invalid barcode was written')}};
for(const code of ['96385075','036000291453','8691234567891',
  '10012345678903','123456789','12345678901','٨٦٩١٢٣٤٥٦٧٨٩٠']){
  assert.equal(api.normalize(product(code,'Örnek ürün',125)),null,
    'invalid GTIN may not be promoted to an OFF product: '+code);
  const spoofed={...normalized,id:'user-off-'+code,barcode:code};
  assert.throws(()=>api.save(storageForInvalidGtin,spoofed),/Invalid food|GTIN|barcode/i,
    'direct offline save must not bypass the source barcode validation: '+code);
}
const storage=()=>{let content=null;return {getItem:key=>key===api.STORE_KEY?content:null,setItem:(k,v)=>{content=v;},raw:()=>content};};
const s=storage();api.save(s,normalized);
const sourceBefore=s.raw();
api.save(s,normalized);
assert.equal(s.raw(),sourceBefore,'re-importing an identical OFF record is safely idempotent');
assert.throws(()=>api.save(s,{...normalized,name:'Yeni topluluk adlandırması'}),/çakış|existing|changed|manual|farklı/i,
  'a newer community report must not overwrite a previously saved sourced name without user consent');
assert.equal(s.raw(),sourceBefore,'a conflicting OFF snapshot must not destroy the previous personal library row');
assert.equal(JSON.parse(s.raw()).length,1,'re-import of the same barcode does not duplicate records');
const reportedStorage=storage();api.save(reportedStorage,reported);
assert.equal(JSON.parse(reportedStorage.raw())[0].store,'',
  'saving reported store evidence must never promote it to a guaranteed seller');
assert.deepEqual(JSON.parse(reportedStorage.raw())[0].reportedMarketTags,
  ['BİM','A101','ŞOK','Migros','Anpa Gross'],
  'source-reported market tags must survive the personal-food save and later v3 snapshot');
// A user-authored record may share an imported product barcode but have a
// different identity and manually measured nutrition. An online refresh must
// never erase that personal record on the strength of barcode equality alone.
const personal={id:'user-personal-peynir',barcode:normalized.barcode,name:'Ev yapımı peynir',
  kcal:190,category:'Ev tarifleri',source:'user',notes:'Kendi ölçümüm'};
const own=storage();own.setItem(api.STORE_KEY,JSON.stringify([personal]));
const ownBefore=own.raw();
assert.throws(()=>api.save(own,normalized),/barkod|barcode|çakış|existing/i,
  'an OFF import must reject a barcode collision with a different personal ID');
assert.equal(own.raw(),ownBefore,'failed OFF import must leave the entire personal library byte-identical');
const editedOff={...personal,id:normalized.id,source:'user'};
own.setItem(api.STORE_KEY,JSON.stringify([editedOff]));
const editedBefore=own.raw();
assert.throws(()=>api.save(own,normalized),/barkod|barcode|çakış|existing/i,
  'a manually edited entry retaining an OFF identity must not be silently replaced');
assert.equal(own.raw(),editedBefore,'online search must preserve hand-edited OFF fields exactly');
const priorValue=JSON.stringify([{id:'user-safe',name:'Existing',kcal:120}]);
const concurrentValue=JSON.stringify([{id:'user-safe',name:'Other tab newer',kcal:135}]);
let reads=0,writes=0;
const changedStorage={getItem(key){if(key==='kalori_restore_pending_v1')return null;
    if(key===api.STORE_KEY)return ++reads===1?priorValue:concurrentValue;return null;},
  setItem(){writes++;}};
assert.throws(()=>api.save(changedStorage,normalized),/değiş|changed|conflict/i,
  'a newer library written by another tab during online import must block stale save');
assert.equal(writes,0,'online import must not overwrite a concurrently changed library');
// Another tab can start a combined restore after the initial marker lookup,
// without changing the library bytes until the restore's first section write.
let restoreMarkerStarted=false,restoreRaceWrites=0;
const restoreRace={
  getItem(key){
    if(key==='kalori_restore_pending_v1')return restoreMarkerStarted?'recovering':null;
    if(key===api.STORE_KEY){restoreMarkerStarted=true;return null;}
    return null;
  },
  setItem(){restoreRaceWrites++;}
};
assert.throws(()=>api.save(restoreRace,normalized),/restore pending|restore/i,
  'a restore marker created after the initial check must block the import before writing');
assert.equal(restoreRaceWrites,0,
  'a late restore marker must not allow writing the library during an active combined restore');
// Web Storage is not atomic; if restore starts during the storage write itself,
// the UI must not incorrectly report the import as a confirmed success.
let markerDuringWrite=false,afterWriteCalls=0;
const restoreDuringWrite={
  getItem(key){return key==='kalori_restore_pending_v1'&&markerDuringWrite?'recovering':null;},
  setItem(){afterWriteCalls++;markerDuringWrite=true;}
};
assert.throws(()=>api.save(restoreDuringWrite,normalized),/restore pending|restore/i,
  'a restore marker appearing during setItem must not result in a confirmed import');
assert.equal(afterWriteCalls,1,'the late marker must not trigger a destructive rollback of an unknown concurrent state');
// A second tab may write the personal food library during setItem itself,
// after the earlier read-back guard. The import must not claim success for
// a snapshot that no longer exists or roll back the other tab's bytes.
const concurrentAfterWrite=JSON.stringify([{id:'user-later',name:'Yeni kişisel ürün',kcal:null}]);
let importRaceRaw=priorValue;
const duringLibraryWrite={
  getItem(key){return key===api.STORE_KEY?importRaceRaw:null},
  setItem(key,value){assert.equal(key,api.STORE_KEY);importRaceRaw=value;importRaceRaw=concurrentAfterWrite;}
};
assert.throws(()=>api.save(duringLibraryWrite,normalized),/changed|değiş|conflict/i,
  'an OFF import replaced during setItem must not falsely acknowledge a saved product');
assert.equal(importRaceRaw,concurrentAfterWrite,
  'stale import rejection must preserve the other tab\'s newer personal food bytes');
const invalid={getItem:key=>key===api.STORE_KEY?'{wrong':null,setItem:()=>{throw Error('must preserve bad data');}};
assert.throws(()=>api.save(invalid,normalized),/JSON|Unexpected/);
const quota={getItem:()=>null,setItem:()=>{throw Error('Full');}};
assert.throws(()=>api.save(quota,normalized),/Full/);
const pending={getItem:key=>key==='kalori_restore_pending_v1'?'pending':null,setItem:()=>{throw Error('must not overwrite during restore');}};
assert.throws(()=>api.save(pending,normalized),/restore pending/);
const fullRaw=JSON.stringify(Array.from({length:20000},(_,i)=>({id:'user-'+i,name:'Yiyecek '+i,kcal:100})));
let wroteOverLimit=false;
const full={getItem:key=>key===api.STORE_KEY?fullRaw:null,setItem:()=>{wroteOverLimit=true;}};
assert.throws(()=>api.save(full,normalized),/limit|full|20.?000/i,'library must not exceed its own safe cap');
assert.equal(wroteOverLimit,false,'over-capacity save must not poison the existing food library');
(async()=>{
  let countryUrl;
  const found=await api.search('peynirli',async url=>{
    countryUrl=new URL(url);
    return {ok:true,json:async()=>({products:[sample,sample,product('8691234567891','Bilinmeyen',null)]})};
  });
  assert.equal(countryUrl.searchParams.get('tag_0'),'en:turkey',
    'remote discovery should only contact OFF after user initiates a Turkey-focused search');
  assert.equal(found.length,1,'duplicates and records without kcal excluded');
  let globalUrl;
  await api.search('peynirli',async url=>{globalUrl=new URL(url);return {ok:true,json:async()=>({products:[]})};},undefined,{turkeyOnly:false});
  assert.equal(globalUrl.searchParams.has('tagtype_0'),false,
    'user-requested global lookup must remain available without weakening the Turkish default');
  await assert.rejects(api.search('peynirli',async()=>({ok:false,status:429})),/429/);
  console.log('PASS: explicit remote search, strict product normalization, safe offline import and corrupt-storage protection.');
})().catch(error=>{console.error(error);process.exitCode=1;});
