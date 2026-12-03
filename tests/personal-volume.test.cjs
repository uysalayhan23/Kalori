const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../foods.html'),'utf8');
const script=[...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('kalori_food_library_v1'));
assert.ok(script);
require('../food-catalog.js');
require('../packaged-foods.js');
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
const sample={code:'8690526083254',product_name_tr:'tutku bisküvi',brands:'ETİ',quantity:'100 g',nutriments:{'energy-kcal_100g':410}};
const water={code:'8691234567883',product_name_tr:'Şişe su',brands:'Örnek',quantity:'500 ml',nutriments:{'energy-kcal_100g':0,proteins_100g:0,carbohydrates_100g:0,fat_100g:0}};
// Use shipped reviewed product identities; retailer reports here are controlled test fixtures.
const reviewed=(barcode,reportedStores)=>({...globalThis.KaloriPackagedFoods.find(x=>x.barcode===barcode),reportedStores});
const localMarketFixtures=[reviewed('8690504034506','BİM'),reviewed('8690526063508','Migros'),reviewed('8690526044873','Migros Jet Marketleri'),reviewed('8690504028536','')];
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
// User declarations are not manufacturer-verified records; no implicit conversion.
require('../journal-data.js');require('../health-records.js');const backup=require('../full-backup.js');
const quality=globalThis.KaloriFoodQuality;
const sampleVolume={id:'user-volume-test',name:'Ev içeceği',category:'İçecek',kcal:40,source:'user',basis:'per_100ml',verification:'user_declared'};
assert.equal(quality.amountNutrient(sampleVolume,'kcal',250,'ml'),100,'personal volume calculation');
assert.equal(quality.amountNutrient(sampleVolume,'kcal',250,'g'),null);
assert(backup.validFoods([sampleVolume]));
for(const bad of [{source:'Open Food Facts'},{verification:'manufacturer_declared'},{basis:'per_100ml',barcode:'8691316520119'},{portions:[{grams:100}]},{id:'label-8691316520119'}]){
 const forged={...sampleVolume,...bad};assert.equal(backup.validFoods([forged]),false,'invalid personal volume metadata');assert.equal(quality.blocksAmount(forged),true);
}
get('addOwnFood').click();get('name').value='Ev içeceği';get('cat').value='İçecek';get('basis').value='per_100ml';get('basis').events.change();get('kcal').value='40';get('editor').events.submit({preventDefault(){}});
let items=JSON.parse(storage.getItem(discovery.STORE_KEY));let saved=items.find(f=>f.name==='Ev içeceği');assert.equal(saved.basis,'per_100ml');assert.equal(saved.verification,'user_declared');assert.equal(quality.amountNutrient(saved,'kcal',250,'ml'),100);
get('search').value='Ev içeceği';get('search').input();let row=get('results').children[0];assert.match(row.children[0].children[1].textContent,/100 ml/);assert.equal(row.children[1].children[1].disabled,false);row.children[1].children[1].click();assert.equal(get('basis').value,'per_100ml');get('kcal').value='45';get('editor').events.submit({preventDefault(){}});items=JSON.parse(storage.getItem(discovery.STORE_KEY));saved=items.find(f=>f.name==='Ev içeceği');assert.equal(saved.basis,'per_100ml');assert.equal(saved.kcal,45);assert.equal(quality.amountNutrient(saved,'kcal',200,'ml'),90);assert.equal(items.length,1);
const bundle=backup.capture({getItem:key=>key===backup.KEYS.foods?JSON.stringify([saved]):null});assert(backup.validBundle(bundle));
const dest=new Map();backup.restore({getItem:k=>dest.get(k)??null,setItem:(k,v)=>dest.set(k,String(v)),removeItem:k=>dest.delete(k)},bundle);assert.deepEqual(JSON.parse(dest.get(backup.KEYS.foods)),[saved]);
// Changing basis clears energy and requires a new explicit value.
get('search').value='Ev içeceği';get('search').input();get('results').children[0].children[1].children[1].click();get('basis').value='per_100g';get('basis').events.change();assert.equal(get('kcal').value,'');get('editor').events.submit({preventDefault(){}});assert.deepEqual(JSON.parse(storage.getItem(discovery.STORE_KEY)),[saved]);
assert(quality.blocksGrams(saved),'menu plans cannot use volume as mass');
console.log('PASS personal volume create/edit, exact basis, invalid provenance and backup validation');

// A deleted record must never be resurrected by an editor left open.
get('search').value='Ev içeceği';get('search').input();row=get('results').children[0];row.children[1].children[1].click();const staleId=get('id').value;get('basis').value='per_100g';get('basis').events.change();get('kcal').value='50';row.children[1].children[2].click();assert.deepEqual(JSON.parse(storage.getItem(discovery.STORE_KEY)),[]);
// Simulate an already queued submit carrying the removed identity.
get('id').value=staleId;get('name').value='Ev içeceği';get('cat').value='İçecek';get('basis').value='per_100g';get('kcal').value='50';get('editor').events.submit({preventDefault(){}});assert.deepEqual(JSON.parse(storage.getItem(discovery.STORE_KEY)),[],'stale deleted identity must not resurrect');
console.log('PASS stale editor cannot resurrect deleted food');
// Detached action handlers must not resurrect a deleted identity either.
get('id').value='';row.children[1].children[1].click();assert.equal(get('id').value,'');row.children[1].children[2].click();assert.deepEqual(JSON.parse(storage.getItem(discovery.STORE_KEY)),[]);
get('name').value='Yeni içecek';get('cat').value='İçecek';get('basis').value='per_100ml';get('kcal').value='32';get('editor').events.submit({preventDefault(){}});
const newer=JSON.parse(storage.getItem(discovery.STORE_KEY))[0];get('search').value='Yeni içecek';get('search').input();get('results').children[0].children[1].children[1].click();assert.equal(get('id').value,newer.id);
// During pending v3 restore, neither delete nor reset may change storage or discard the editor.
store.set('kalori_restore_pending_v1','pending');get('restore').click();assert.equal(get('id').value,newer.id);assert.deepEqual(JSON.parse(storage.getItem(discovery.STORE_KEY)),[newer]);store.delete('kalori_restore_pending_v1');
get('restore').click();assert.equal(get('id').value,'');assert.deepEqual(JSON.parse(storage.getItem(discovery.STORE_KEY)),[]);get('id').value=newer.id;get('name').value='Yeni içecek';get('cat').value='İçecek';get('basis').value='per_100ml';get('kcal').value='32';get('editor').events.submit({preventDefault(){}});assert.deepEqual(JSON.parse(storage.getItem(discovery.STORE_KEY)),[]);
console.log('PASS detached actions, restore lock and stale reset protection');
// Explicit add must not overwrite a previously selected edit target.
get('id').value='';get('name').value='İlk içecek';get('cat').value='İçecek';get('basis').value='per_100ml';get('kcal').value='30';get('editor').events.submit({preventDefault(){}});const first=JSON.parse(storage.getItem(discovery.STORE_KEY))[0];get('search').value='İlk içecek';get('search').input();get('results').children[0].children[1].children[1].click();get('addOwnFood').click();assert.equal(get('id').value,'','explicit add must clear the edit target');
get('name').value='İkinci içecek';get('cat').value='İçecek';get('basis').value='per_100ml';get('kcal').value='40';get('editor').events.submit({preventDefault(){}});assert.equal(JSON.parse(storage.getItem(discovery.STORE_KEY)).length,2);assert.deepEqual(JSON.parse(storage.getItem(discovery.STORE_KEY))[0],first);
console.log('PASS explicit add preserves earlier edit target');
