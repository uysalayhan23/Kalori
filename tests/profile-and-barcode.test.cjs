const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
require('../journal-data.js');
require('../health-records.js');
const root=path.resolve(__dirname,'..');
const script=(page,needle)=>[...fs.readFileSync(path.join(root,page),'utf8').matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .map(m=>m[1]).find(source=>source.includes(needle));
class El {
  constructor(){this.value='';this.textContent='';this.children=[];this.events={};this.disabled=false;this.className='';this.style={};}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=items;}
  addEventListener(name,handler){this.events[name]=handler;}
  click(){return this.events.click?.({preventDefault(){}});}
  submit(){return this.events.submit?.({preventDefault(){}});}
}
function screen(page,needle,backing,extra={}){
  const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new El());return nodes.get(id);};
  const storage={
    getItem(key){const value=backing.get(key)??null;extra.afterGetItem?.(key,backing);return value;},
    setItem(key,value){if(extra.failWrite)throw Error('storage blocked');backing.set(key,value);}
  };
  const ctx={document:{getElementById:get,createElement:()=>new El()},localStorage:storage,
    KaloriFullBackup:require('../full-backup.js'),KaloriFoodSearch:require('../food-search.js'),KaloriFoodQuality:(require('../food-quality.js'),globalThis.KaloriFoodQuality),confirm:()=>extra.confirm!==false,Date,Number,String,Math,Array,Object,JSON,console,
    fetch:extra.fetch??(()=>Promise.reject(Error('offline'))),
    AbortController:class{constructor(){this.signal={};}abort(){}},
    setTimeout:()=>1,clearTimeout:()=>{},...extra.globals};
  vm.runInNewContext(script(page,needle),ctx,{timeout:2000});
  return {get,storage};
}
(async()=>{
  const backing=new Map();
  const profile=screen('profile.html','kalori_profile_v1',backing);
  profile.get('nickname').value='Ayhan';profile.get('diet').value='vegetarian';profile.get('avoid').value='fındık';
  profile.get('form').submit();
  let saved=JSON.parse(backing.get('kalori_profile_v1'));
  assert.equal(saved.nickname,'Ayhan');assert.equal(saved.diet,'vegetarian');assert.equal(saved.avoid,'fındık');
  profile.get('height').value='177';profile.get('weight').value='75';profile.get('measureDate').value='2026-11-29';
  profile.get('add').click();
  saved=JSON.parse(backing.get('kalori_profile_v1'));
  assert.equal(saved.measurements.length,1);assert.equal(saved.measurements[0].date,'2026-11-29');
  profile.get('erase').click();
  assert.deepEqual(JSON.parse(backing.get('kalori_profile_v1')).measurements,[]);
  assert.equal(profile.get('nickname').value,'');
  // The v3 profile schema permits up to 365 measurements. Silently taking
  // .slice(-365) on insertion deleted the user's oldest historical measurement.
  // A full history must be preserved even when no additional record fits.
  const oldMeasurements=Array.from({length:365},(_,i)=>({
    date:'2026-01-01',height:'170',weight:String(60+i/100)
  }));
  const fullMeasurementProfile={nickname:'Tarihçe',mode:'all',diet:'mixed',avoid:'',
    height:'170',weight:'67',measurements:oldMeasurements};
  const fullMeasurementRaw=JSON.stringify(fullMeasurementProfile);
  const fullMeasurementBacking=new Map([['kalori_profile_v1',fullMeasurementRaw]]);
  const fullMeasurementPage=screen('profile.html','kalori_profile_v1',fullMeasurementBacking);
  fullMeasurementPage.get('measureDate').value='2026-11-29';
  fullMeasurementPage.get('height').value='170';
  fullMeasurementPage.get('weight').value='68';
  fullMeasurementPage.get('add').click();
  assert.equal(fullMeasurementBacking.get('kalori_profile_v1'),fullMeasurementRaw,
    'measurement limit must not silently discard the oldest historical record');
  assert.match(fullMeasurementPage.get('status').textContent,/365|sınır|korun/i,
    'full measurement history must show a clear no-data-loss message');
  const safe=screen('profile.html','kalori_profile_v1',backing,{confirm:false});
  safe.get('nickname').value='Korunacak';safe.get('form').submit();safe.get('erase').click();
  assert.equal(JSON.parse(backing.get('kalori_profile_v1')).nickname,'Korunacak','cancel preserves profile');
  const blocked=screen('profile.html','kalori_profile_v1',backing,{failWrite:true});
  blocked.get('nickname').value='Silmeyin';blocked.get('form').submit();
  assert.equal(JSON.parse(backing.get('kalori_profile_v1')).nickname,'Korunacak','storage failure preserves persisted profile');
  assert.match(blocked.get('status').textContent,/kaydı yapılamadı|Kaydedilemedi/i);

  // A failed measurement write must not leak into the next successful profile
  // save: only measurements actually committed to storage may be persisted.
  const transientGate={failWrite:true};
  const transient=screen('profile.html','kalori_profile_v1',backing,transientGate);
  transient.get('height').value='173';transient.get('weight').value='70';
  transient.get('measureDate').value='2026-11-28';
  transient.get('add').click();
  assert.match(transient.get('status').textContent,/kaydı yapılamadı|Kaydedilemedi/i,'first measurement must fail visibly');
  assert.equal(JSON.parse(backing.get('kalori_profile_v1')).measurements.length,0,
    'failed first measurement is not in storage');
  transientGate.failWrite=false;
  transient.get('nickname').value='Güvenli profil';
  transient.get('form').submit();
  assert.deepEqual(JSON.parse(backing.get('kalori_profile_v1')).measurements,[],
    'a later successful profile save must not resurrect a failed measurement');

  const previousProfile=backing.get('kalori_profile_v1');
  backing.set('kalori_restore_pending_v1','pending');
  const pendingProfile=screen('profile.html','kalori_profile_v1',backing);
  pendingProfile.get('nickname').value='Kaybolmasın';pendingProfile.get('form').submit();
  assert.equal(backing.get('kalori_profile_v1'),previousProfile,'profile writes forbidden while restore is pending');
  backing.delete('kalori_restore_pending_v1');
  backing.set('kalori_profile_v1','{broken');
  const corruptProfile=screen('profile.html','kalori_profile_v1',backing);
  corruptProfile.get('nickname').value='Üstüne yazma';corruptProfile.get('form').submit();
  assert.equal(backing.get('kalori_profile_v1'),'{broken','unreadable profile must not be overwritten');
  assert.match(corruptProfile.get('status').textContent,/okunamadı/);
  backing.set('kalori_profile_v1',previousProfile);
  const staleProfile=screen('profile.html','kalori_profile_v1',backing);
  const newerProfile={...JSON.parse(previousProfile),nickname:'Başka sekmenin kaydı'};
  backing.set('kalori_profile_v1',JSON.stringify(newerProfile));
  staleProfile.get('nickname').value='Eski sekmenin kaydı';staleProfile.get('form').submit();
  assert.equal(JSON.parse(backing.get('kalori_profile_v1')).nickname,'Başka sekmenin kaydı','stale profile must not overwrite a newer tab');
  assert.match(staleProfile.get('status').textContent,/değişti|yenile|yeniden aç/);

  const product={status:1,product:{product_name_tr:'Labne Peyniri',brands:'İçim',nutriments:{'energy-kcal_100g':250,proteins_100g:13,fat_100g:20,carbohydrates_100g:2}}};
  let requests=0;
  const barcode=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>{requests++;return {ok:true,json:async()=>product};}});
  barcode.get('barcode').value='123';await barcode.get('search').click();assert.equal(requests,0,'invalid barcode makes no request');
  barcode.get('barcode').value='8692971434407';await barcode.get('search').click();
  assert.equal(requests,1);
  assert.equal(barcode.get('result').children.length,1,'product preview rendered');
  const add=barcode.get('result').children[0].children.at(-1);
  add.click();
  const stored=JSON.parse(backing.get('kalori_food_library_v1'));
  assert.equal(stored.length,1);assert.equal(stored[0].kcal,250);
  assert.equal(add.disabled,true,'no accidental double add');
  // A different personal recipe may share a manufacturer's barcode. Saving
  // the community OFF result must not erase that distinct user-authored food.
  const personalSameBarcode={id:'my-family-cheese',barcode:'8692971434407',name:'Aile peyniri',kcal:310,notes:'Kendi tarifim'};
  backing.set('kalori_food_library_v1',JSON.stringify([...stored,personalSameBarcode]));
  const repeatedBarcode=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>product})});
  repeatedBarcode.get('barcode').value='8692971434407';await repeatedBarcode.get('search').click();
  repeatedBarcode.get('result').children[0].children.at(-1).click();
  const afterRescan=JSON.parse(backing.get('kalori_food_library_v1'));
  assert.equal(afterRescan.length,2,'rescanning OFF must not silently delete a separate food with the same barcode');
  assert.deepEqual(afterRescan.find(item=>item.id===personalSameBarcode.id),personalSameBarcode,
    'same-barcode personal food must retain exact user-authored nutrition and notes');
  backing.set('kalori_food_library_v1',JSON.stringify(stored));
  const editedOffId={...stored[0],name:'Evde düzenlenen peynir',kcal:370,source:'Kişisel tarif',notes:'Kendi ölçümüm'};
  const editedOffRaw=JSON.stringify([editedOffId]);
  backing.set('kalori_food_library_v1',editedOffRaw);
  const manualOverride=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>product})});
  manualOverride.get('barcode').value='8692971434407';await manualOverride.get('search').click();
  manualOverride.get('result').children[0].children.at(-1).click();
  assert.equal(backing.get('kalori_food_library_v1'),editedOffRaw,
    'an OFF-shaped ID repurposed for a personal recipe must never be overwritten by barcode save');
  assert.match(manualOverride.get('message').textContent,/kişisel|korun|değiştir/i,
    'the protected custom food must receive an understandable conflict message');
  backing.set('kalori_food_library_v1',JSON.stringify(stored));
  const newerLibrary=JSON.stringify([...stored,{id:'other-tab-added',name:'Diğer sekmede peynir',kcal:140}]);
  let injected=false;
  const racedBarcode=screen('barcode.html','Open Food Facts',backing,{
    fetch:async()=>({ok:true,json:async()=>product}),
    afterGetItem(key,map){if(key==='kalori_food_library_v1'&&!injected){injected=true;map.set(key,newerLibrary);}}
  });
  racedBarcode.get('barcode').value='8692971434407';await racedBarcode.get('search').click();
  racedBarcode.get('result').children[0].children.at(-1).click();
  assert.equal(backing.get('kalori_food_library_v1'),newerLibrary,
    'a concurrent food write after the first read must never be overwritten by barcode save');
  assert.match(racedBarcode.get('message').textContent,/değişti|yeniden/i,
    'concurrent change must receive a clear retry message');
  backing.set('kalori_food_library_v1',JSON.stringify(stored));
  const absent=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>({status:1,product:{product_name:'Ad',nutriments:{}}})})});
  absent.get('barcode').value='8691234567814';await absent.get('search').click();
  assert.equal(absent.get('result').children.length,0,'incomplete product is not auto-saved');
  assert.equal(JSON.parse(backing.get('kalori_food_library_v1')).length,1);
  // The direct barcode page must apply the same inconsistent-zero safeguard
  // as online food search. Chocolate with positive macros cannot be 0 kcal.
  const zeroChocolate=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>({status:1,product:{product_name_tr:'Çikolata',nutriments:{'energy-kcal_100g':0,carbohydrates_100g:65,fat_100g:26}}})})});
  zeroChocolate.get('barcode').value='8691234567821';await zeroChocolate.get('search').click();
  assert.equal(zeroChocolate.get('result').children.length,0,'contradictory 0-kcal chocolate must not become an editable meal food');
  assert.match(zeroChocolate.get('message').textContent,/kalori|tutarsız|ambalaj/i);
  const zeroWafer=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>({status:1,product:{product_name_tr:'Bisküvi',nutriments:{'energy-kcal_100g':0}}})})});
  zeroWafer.get('barcode').value='8691234567838';await zeroWafer.get('search').click();
  assert.equal(zeroWafer.get('result').children.length,0,'zero-calorie biscuit must not be trusted merely because macros are missing');
  const zeroWater=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>({status:1,product:{product_name_tr:'Su',nutriments:{'energy-kcal_100g':0,proteins_100g:0,fat_100g:0,carbohydrates_100g:0}}})})});
  zeroWater.get('barcode').value='8691234567845';await zeroWater.get('search').click();
  assert.equal(zeroWater.get('result').children.length,0,'unreviewed bottled water cannot enter curated catalogue; ordinary water remains available separately');
  assert.match(zeroWater.get('message').textContent,/eşleştirmesi henüz doğrulanmadı/);
  assert.equal(JSON.parse(backing.get('kalori_food_library_v1')).length,1,'preview must not mutate personal records');

  const previouslySaved=backing.get('kalori_food_library_v1');
  backing.set('kalori_restore_pending_v1','pending');
  const busyBarcode=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>product})});
  busyBarcode.get('barcode').value='8692971434407';await busyBarcode.get('search').click();
  busyBarcode.get('result').children[0].children.at(-1).click();
  assert.equal(backing.get('kalori_food_library_v1'),previouslySaved,'barcode cannot write during restore');
  backing.delete('kalori_restore_pending_v1');
  backing.set('kalori_food_library_v1','{broken');
  const corruptBarcode=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>product})});
  corruptBarcode.get('barcode').value='8692971434407';await corruptBarcode.get('search').click();
  corruptBarcode.get('result').children[0].children.at(-1).click();
  assert.equal(backing.get('kalori_food_library_v1'),'{broken','corrupt custom foods must never be reset by barcode scan');
  backing.set('kalori_food_library_v1',previouslySaved);

  const fullFoodLibrary=JSON.stringify(Array.from({length:20000},(_,i)=>({id:'user-'+i,name:'Kayıt '+i,kcal:50})));
  backing.set('kalori_food_library_v1',fullFoodLibrary);
  const fullBarcode=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>product})});
  fullBarcode.get('barcode').value='8692971434407';await fullBarcode.get('search').click();
  fullBarcode.get('result').children[0].children.at(-1).click();
  assert.equal(backing.get('kalori_food_library_v1'),fullFoodLibrary,'barcode cannot push the library beyond 20000 records');
  backing.set('kalori_food_library_v1',previouslySaved);
  console.log('PASS: optional profile preferences and measurements, confirmed deletion, storage protection and barcode save guards.');
})().catch(error=>{console.error(error);process.exitCode=1;});
