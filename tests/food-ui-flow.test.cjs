const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../foods.html'),'utf8');
const script=[...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('kalori_food_library_v1'));
assert.ok(script);
require('../food-catalog.js');
require('../usda-foods.js');
require('../food-quality.js');
const search=require('../food-search.js'),discovery=require('../food-discovery.js');
const usdaLentil=globalThis.KaloriUSDAFoods.foods.find(f=>f.name==='Soup, lentil');
class El{
  constructor(){this.value='';this.textContent='';this.children=[];this.events={};this.style={};this.disabled=false;this.open=false;this.className='';}
  replaceChildren(...next){this.children=next;this.replaceCalls=(this.replaceCalls||0)+1;}
  append(...next){this.children.push(...next);}
  addEventListener(type,fn){this.events[type]=fn;}
  click(){return this.events.click?.({preventDefault(){}});}
  input(){return this.events.input?.({preventDefault(){}});}
  focus(){}scrollIntoView(){}setAttribute(){}reset(){}
}
const store=new Map();
const storage={getItem:key=>store.get(key)??null,setItem:(key,v)=>store.set(key,v)};
const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,new El());return elements.get(id);};
let fetched=0;
const downloads=[];
const sample={code:'8691234567890',product_name_tr:'Bisküvi özel seri',brands:'Örnek',quantity:'90 g',nutriments:{'energy-kcal_100g':410}};
const water={code:'8691234567883',product_name_tr:'Şişe su',brands:'Örnek',quantity:'500 ml',nutriments:{'energy-kcal_100g':0,proteins_100g:0,carbohydrates_100g:0,fat_100g:0}};
const localMarketFixtures=[
  {id:'off-test-bim',name:'BİM test ürünü',brand:'Ülker',category:'Paketli market ürünleri',kcal:350,source:'Open Food Facts',reportedStores:'BİM',reportedMarketTags:['BİM']},
  {id:'off-test-migros',name:'Migros test ürünü',brand:'Eti',category:'Paketli market ürünleri',kcal:370,source:'Open Food Facts',reportedStores:'Migros',reportedMarketTags:['Migros']},
  {id:'off-test-migros-variant',name:'Migros Jet Marketleri test ürünü',brand:'Sütaş',category:'Paketli market ürünleri',kcal:250,source:'Open Food Facts',reportedStores:'Migros Jet Marketleri',reportedMarketTags:['Migros']},
  {id:'off-test-unverified',name:'Market kaydı yok test ürünü',brand:'Ülker',category:'Paketli market ürünleri',kcal:400,source:'Open Food Facts',reportedStores:'',reportedMarketTags:[]}
];
const ctx={
  document:{getElementById:get,createElement:()=>new El()},localStorage:storage,
  KaloriFoodCatalog:globalThis.KaloriFoodCatalog,KaloriPackagedFoods:localMarketFixtures,KaloriUSDAFoods:{foods:[usdaLentil]},
  KaloriFoodQuality:globalThis.KaloriFoodQuality,
  KaloriFoodSearch:search,KaloriFoodDiscovery:discovery,
  Option:class{constructor(text,value){this.text=text;this.value=value;}},
  fetch:async()=>{fetched++;return {ok:true,json:async()=>({products:[sample,water]})};},
  AbortController:class{constructor(){this.signal={};}abort(){}},
  Blob:class{constructor(parts,options){this.parts=parts;this.options=options;}},
  URL:{createObjectURL(blob){downloads.push(blob);return 'blob:kalori-test'},revokeObjectURL(){}},
  setTimeout:()=>1,clearTimeout:()=>{},
  Date,Math,JSON,URLSearchParams,Number,String,Set,console,confirm:()=>true,
  location:{search:''},globalThis:null
};ctx.globalThis=ctx;
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../food-nutrition-ui.js'),'utf8'),ctx,{timeout:2000});
vm.runInNewContext(script,ctx,{timeout:2000});
assert.equal(get('results').children.length,1,'catalog shows one selected food detail');
assert.ok(get('resultSelect').children.length>1,'catalog presents all available choices in one dropdown');
assert.match(source,/id="market"/,'Turkey-first market picker is visible');
assert.match(source,/id="brandFilter"/,'Turkey-first Turkish brand picker is visible');
assert.match(source,/<button[^>]*id="clearFoodFilters"[^>]*>Arama ve filtreleri temizle<\/button>/,
  'a real one-tap reset must be present in the Android food screen');
assert.match(source,/Anpa Gross/,'major regional retailer is included without invented products');
assert.match(source,/id="marketNotice"[^>]*>[^<]*(?:Open Food Facts|topluluk)/i,'retailer label clarifies unverified community evidence');
get('market').value='BİM';get('market').events.change();
assert.equal(get('results').children.length,1,'BİM selection only yields documented BİM record');
assert.match(get('results').children[0].children[0].children[0].textContent,/BİM test ürünü/);
assert.equal(fetched,0,'market picker never makes automatic network requests');
get('search').value='bulunmayan ürün';get('search').input();
assert.equal(get('results').children.length,0);
assert.match(get('localCount').textContent,/arama|filtreler/i,
  'a nonmatching search must explain the combined filters, not wrongly claim BİM has no reported products');
assert.doesNotMatch(get('localCount').textContent,/Bu market için Open Food Facts üzerinde bildirilmiş ürün kaydı yok/,
  'known BİM listing must not be mislabeled as an empty market');
get('search').value='';get('search').input();
get('brandFilter').value='Eti';get('brandFilter').events.change();
assert.equal(get('results').children.length,0);
assert.doesNotMatch(get('localCount').textContent,/Bu market için Open Food Facts üzerinde bildirilmiş ürün kaydı yok/,
  'cross-filter mismatch must not be presented as missing market evidence');
get('clearFoodFilters').click();
assert.equal(get('market').value,'','one tap restores the full market selection');
assert.equal(get('brandFilter').value,'','one tap restores all Turkish brand selections');
assert.equal(get('search').value,'','one tap clears the stale search');
assert.equal(fetched,0,'resetting filters must not contact Open Food Facts');
get('market').value='Migros';get('market').events.change();
assert.equal(get('resultSelect').children.length,3,'both full official market-name variants remain in the dropdown');
get('market').value='';get('market').events.change();
get('market').value='Anpa Gross';get('market').events.change();
assert.equal(get('results').children.length,0,'Anpa Gross without sourced records is shown empty, never guessed');
assert.match(get('localCount').textContent,/doğrulanmış|bildirilmiş|kayıt yok/i,'empty market state is explained honestly');
get('market').value='';get('market').events.change();
get('brandFilter').value='Ülker';get('brandFilter').events.change();
assert.ok(get('results').children.some(row=>/BİM test ürünü/.test(row.children[0].children[0].textContent)),'Turkish brand option searches existing product data');
assert.ok(!get('results').children.some(row=>/Migros test ürünü/.test(row.children[0].children[0].textContent)),'brand filter excludes other brands');
get('brandFilter').value='';get('brandFilter').events.change();
assert.ok(get('results').children.length<=1,'one detailed card avoids long vertically growing lists');
const categoriesBeforeTyping=get('category').replaceCalls;
get('search').value='bisküvi';get('search').input();
assert.equal(get('category').replaceCalls,categoriesBeforeTyping,'typing must not recreate all 13k-food category options');
assert.equal(fetched,0,'typing does not send a network search');
assert.equal(get('onlineSearch').disabled,false);
get('search').value='mercimek çorbası';get('search').input();
const lentilOption=get('resultSelect').children.find(option=>option.value===usdaLentil.id);
assert.ok(lentilOption,'sourced USDA item stays available in the native selector');
get('resultSelect').value=usdaLentil.id;get('resultSelect').events.change();
const sourcedRow=get('results').children.find(row=>row.children[0]?.children[0]?.textContent?.includes('Soup, lentil'));
assert.ok(sourcedRow,'real USDA lentil soup must remain available beside seed recipes');
assert.match(sourcedRow.children[0].children[0].textContent,/Mercimek çorbası.*Soup, lentil/,'library results need a Turkish heading with original source name');
assert.equal(sourcedRow.children[0].children[0].title,'Soup, lentil','original source name remains accessible');
assert.match(sourcedRow.children[0].children[1].textContent,/USDA FNDDS/,'USDA source provenance must remain visible');
get('portionSearch').value='mercimek çorbası';get('portionSearch').input();
assert.ok(get('portionFood').children.some(option=>option.value===usdaLentil.id&&/Mercimek çorbası.*Soup, lentil/.test(option.text)),'portion picker uses the same bilingual source label');
get('search').value='bisküvi';get('search').input();
(async()=>{
  await get('onlineSearch').click();
  assert.equal(fetched,1,'explicit online button triggers exactly one search');
  const result=get('onlineResults').children[0];
  assert.ok(result,'online product visible');
  const add=result.children.find(x=>x.textContent==='Yiyeceklerime ekle');
  add.click();
  const saved=JSON.parse(storage.getItem(discovery.STORE_KEY));
  assert.equal(saved.length,1);
  assert.equal(saved[0].name,'Bisküvi özel seri');
  assert.equal(add.disabled,true);
  assert.match(get('onlineStatus').textContent,/kaydedildi/);
  assert.ok(get('category').children.some(option=>option.value==='Paketli market ürünleri'),'adding a new category refreshes category options');
  assert.ok(get('results').children.some(x=>x.children[0]?.children.some(y=>y.textContent?.includes('Bisküvi özel seri'))),'newly saved item appears in local search');
  assert.equal(get('onlineResults').children.length,1,'unverified liquid must not be available for import');
  assert.ok(globalThis.KaloriFoodQuality.isQuarantined({source:'Open Food Facts',quantity:'500 ml',kcal:0,protein:0,carbs:0,fat:0}));
  assert.ok(!JSON.parse(storage.getItem(discovery.STORE_KEY)).some(f=>f.barcode===water.code),'quarantined water was not added to the personal library');
  get('portionSearch').value='Şişe su';get('portionSearch').input();
  assert.ok(!get('portionFood').children.some(option=>option.value==='user-off-8691234567883'),'quarantined water is unavailable in portion calculator');
  // Export must never silently omit food another tab saved after this screen
  // opened. An apparently successful stale JSON export can later overwrite
  // the newer personal library during restore.
  const beforeExport=storage.getItem(discovery.STORE_KEY);
  const newerFood={id:'user-other-tab',name:'Başka sekmeden yeni yiyecek',category:'Özel',kcal:125,source:'user'};
  store.set(discovery.STORE_KEY,JSON.stringify([...JSON.parse(beforeExport),newerFood]));
  get('export').click();
  assert.equal(downloads.length,0,'stale personal food export must not download a JSON file missing newer records');
  assert.match(get('status').textContent,/başka sekmede değişti|yeniden aç/i,'stale food export should explain how to recover');
  store.set(discovery.STORE_KEY,beforeExport);
  store.set('kalori_restore_pending_v1','{"pending":true}');
  get('export').click();
  assert.equal(downloads.length,0,'export must refuse a pending combined-v3 restore instead of exporting a partial library');
  store.delete('kalori_restore_pending_v1');
  get('export').click();
  assert.equal(downloads.length,1,'stable personal-food export should still work');
  assert.deepEqual(JSON.parse(downloads[0].parts[0]).custom.map(food=>food.id),JSON.parse(beforeExport).map(food=>food.id));
  const corruptStore=new Map([[discovery.STORE_KEY,'{"broken":']]);
  const corruptElements=new Map(),corruptGet=id=>{if(!corruptElements.has(id))corruptElements.set(id,new El());return corruptElements.get(id)};
  const corruptCtx={...ctx,document:{getElementById:corruptGet,createElement:()=>new El()},
    localStorage:{getItem:key=>corruptStore.get(key)??null,setItem:(key,value)=>corruptStore.set(key,value)},globalThis:null};
  corruptCtx.globalThis=corruptCtx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../food-nutrition-ui.js'),'utf8'),corruptCtx,{timeout:2000});
  vm.runInNewContext(script,corruptCtx,{timeout:2000});
  corruptGet('export').click();
  assert.equal(downloads.length,1,'unreadable existing food records must not be exported as an apparently complete empty backup');
  assert.match(corruptGet('status').textContent,/okunamadı|eksik yedek/i,'corrupt food export must explain its fail-closed state');
  // A second Android WebView window can commit a newer food library while
  // this window's setItem completes. The UI must not tell the user a draft was
  // safely saved when the final stored snapshot is already different.
  const racedStore=new Map();
  const otherTabFood={id:'user-other-tab-raced',name:'Başka sekme yoğurdu',category:'Süt ürünleri',kcal:75,source:'user'};
  let raced=true;
  const racedStorage={
    getItem:key=>racedStore.get(key)??null,
    setItem:(key,value)=>{
      racedStore.set(key,value);
      if(key===discovery.STORE_KEY&&raced){
        raced=false;
        racedStore.set(key,JSON.stringify([otherTabFood]));
      }
    }
  };
  const racedElements=new Map(),racedGet=id=>{if(!racedElements.has(id))racedElements.set(id,new El());return racedElements.get(id)};
  const racedCtx={...ctx,document:{getElementById:racedGet,createElement:()=>new El()},localStorage:racedStorage,globalThis:null};
  racedCtx.globalThis=racedCtx;
  vm.runInNewContext(script,racedCtx,{timeout:2000});
  racedGet('name').value='Kendi mercimek tarifim';
  racedGet('cat').value='Ev yemekleri';
  racedGet('kcal').value='88';
  racedGet('editor').events.submit({preventDefault(){}});
  assert.equal(JSON.parse(racedStorage.getItem(discovery.STORE_KEY)).some(food=>food.id===otherTabFood.id),true,
    'a concurrently inserted food remains in storage');
  assert.equal(JSON.parse(racedStorage.getItem(discovery.STORE_KEY)).some(food=>food.name==='Kendi mercimek tarifim'),false,
    'the competing tab really displaced the proposed new food before the editor could acknowledge its save');
  assert.doesNotMatch(racedGet('status').textContent,/^Kaydedildi\.$/,
    'food editor must not confirm success if a newer storage snapshot superseded its setItem');
  assert.match(racedGet('status').textContent,/başka sekmede|değişti|yeniden aç/i,
    'the conflicted editor should ask the user to reopen current library data');
  assert.equal(racedGet('name').value,'Kendi mercimek tarifim',
    'a raced save must retain the unsaved edit draft for the user');
  // Editing a source food stores a personal override. Editing that personal
  // override a second time must retain which original USDA item it replaces:
  // otherwise the unwanted original suddenly returns to the search results.
  get('search').value='mercimek çorbası';get('search').input();
  get('resultSelect').value=usdaLentil.id;get('resultSelect').events.change();
  const originalRow=get('results').children.find(row=>row.children[0]?.children[0]?.textContent?.includes('Soup, lentil'));
  assert.ok(originalRow,'the original sourced food is available to edit');
  originalRow.children[1].children[1].click();
  get('name').value='Ev mercimek çorbası';
  get('kcal').value='78';
  get('editor').events.submit({preventDefault(){}});
  const firstOverride=JSON.parse(storage.getItem(discovery.STORE_KEY)).find(food=>food.replaces===usdaLentil.id);
  assert.ok(firstOverride,'initial edit replaces the real source without modifying it');
  get('search').value='Ev mercimek çorbası';get('search').input();
  const editAgainRow=get('results').children.find(row=>row.children[0]?.children[0]?.textContent?.includes('Ev mercimek çorbası'));
  assert.ok(editAgainRow,'first edited food remains selectable');
  editAgainRow.children[1].children[1].click();
  get('name').value='Ev mercimek çorbası güncel';
  get('kcal').value='82';
  get('editor').events.submit({preventDefault(){}});
  const afterSecondEdit=JSON.parse(storage.getItem(discovery.STORE_KEY));
  const updated=afterSecondEdit.find(food=>food.name==='Ev mercimek çorbası güncel');
  assert.equal(updated?.replaces,usdaLentil.id,
    'a second personal edit must retain the original USDA source exclusion');
  assert.equal(afterSecondEdit.some(food=>food.id===firstOverride.id),false,
    'a prior personal edit is replaced, not silently duplicated');
  get('search').value='mercimek çorbası';get('search').input();
  assert.equal(get('results').children.some(row=>row.children[0]?.children[0]?.textContent?.includes('Soup, lentil')),false,
    'the original USDA result must remain hidden after a second personal edit');
  // Removing an edited source food means remove it from this library. If only
  // the user override is dropped, the original USDA food silently reappears.
  get('search').value='Ev mercimek çorbası güncel';get('search').input();
  const removeOverride=get('results').children.find(row=>row.children[0]?.children[0]?.textContent?.includes('Ev mercimek çorbası güncel'));
  assert.ok(removeOverride,'the edited copy is visible before its user-confirmed removal');
  removeOverride.children[1].children[2].click();
  const afterRemove=JSON.parse(storage.getItem(discovery.STORE_KEY));
  assert.equal(afterRemove.some(food=>food.id===updated.id),false,'the removed personal override is gone');
  assert.ok(afterRemove.some(food=>food.deleted===usdaLentil.id),
    'removing a source-derived custom food must retain a tombstone for its original USDA record');
  get('search').value='mercimek çorbası';get('search').input();
  assert.equal(get('results').children.some(row=>row.children[0]?.children[0]?.textContent?.includes('Soup, lentil')),false,
    'the original USDA food must not silently reappear after its edited copy is deleted');
  get('search').value='Bisküvi özel seri';get('search').input();
  const personalRow=get('results').children.find(row=>row.children[0]?.children[0]?.textContent?.includes('Bisküvi özel seri'));
  assert.ok(personalRow,'an ordinary OFF-to-personal saved food is still removable');
  personalRow.children[1].children[2].click();
  const afterPersonalDelete=JSON.parse(storage.getItem(discovery.STORE_KEY));
  assert.ok(!afterPersonalDelete.some(food=>food.id==='user-off-8691234567890'),
    'deleting an ordinary user-only food removes just that user entry');
  assert.ok(!afterPersonalDelete.some(food=>food.deleted==='user-off-8691234567890'),
    'no fictitious source-tombstone is created for an ordinary personal food');
  console.log('PASS: selected food card and dropdown, no network on typing, explicit remote search and safe library save.');
})().catch(error=>{console.error(error);process.exitCode=1;});
