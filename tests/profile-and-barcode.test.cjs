const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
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
    getItem:key=>backing.get(key)??null,
    setItem(key,value){if(extra.failWrite)throw Error('storage blocked');backing.set(key,value);}
  };
  const ctx={document:{getElementById:get,createElement:()=>new El()},localStorage:storage,
    confirm:()=>extra.confirm!==false,Date,Number,String,Math,Array,Object,JSON,console,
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
  const safe=screen('profile.html','kalori_profile_v1',backing,{confirm:false});
  safe.get('nickname').value='Korunacak';safe.get('form').submit();safe.get('erase').click();
  assert.equal(JSON.parse(backing.get('kalori_profile_v1')).nickname,'Korunacak','cancel preserves profile');
  const blocked=screen('profile.html','kalori_profile_v1',backing,{failWrite:true});
  blocked.get('nickname').value='Silmeyin';blocked.get('form').submit();
  assert.equal(JSON.parse(backing.get('kalori_profile_v1')).nickname,'Korunacak','storage failure preserves persisted profile');
  assert.match(blocked.get('status').textContent,/Kaydedilemedi/);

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
  assert.match(staleProfile.get('status').textContent,/değişti|yenile/);

  const product={status:1,product:{product_name_tr:'Peynir',brands:'Örnek',nutriments:{'energy-kcal_100g':250,proteins_100g:13,fat_100g:20,carbohydrates_100g:2}}};
  let requests=0;
  const barcode=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>{requests++;return {ok:true,json:async()=>product};}});
  barcode.get('barcode').value='123';await barcode.get('search').click();assert.equal(requests,0,'invalid barcode makes no request');
  barcode.get('barcode').value='8691234567890';await barcode.get('search').click();
  assert.equal(requests,1);
  assert.equal(barcode.get('result').children.length,1,'product preview rendered');
  const add=barcode.get('result').children[0].children.at(-1);
  add.click();
  const stored=JSON.parse(backing.get('kalori_food_library_v1'));
  assert.equal(stored.length,1);assert.equal(stored[0].kcal,250);
  assert.equal(add.disabled,true,'no accidental double add');
  const absent=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>({status:1,product:{product_name:'Ad',nutriments:{}}})})});
  absent.get('barcode').value='8691234567891';await absent.get('search').click();
  assert.equal(absent.get('result').children.length,0,'incomplete product is not auto-saved');
  assert.equal(JSON.parse(backing.get('kalori_food_library_v1')).length,1);

  const previouslySaved=backing.get('kalori_food_library_v1');
  backing.set('kalori_restore_pending_v1','pending');
  const busyBarcode=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>product})});
  busyBarcode.get('barcode').value='8691234567890';await busyBarcode.get('search').click();
  busyBarcode.get('result').children[0].children.at(-1).click();
  assert.equal(backing.get('kalori_food_library_v1'),previouslySaved,'barcode cannot write during restore');
  backing.delete('kalori_restore_pending_v1');
  backing.set('kalori_food_library_v1','{broken');
  const corruptBarcode=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>product})});
  corruptBarcode.get('barcode').value='8691234567890';await corruptBarcode.get('search').click();
  corruptBarcode.get('result').children[0].children.at(-1).click();
  assert.equal(backing.get('kalori_food_library_v1'),'{broken','corrupt custom foods must never be reset by barcode scan');
  backing.set('kalori_food_library_v1',previouslySaved);

  const fullFoodLibrary=JSON.stringify(Array.from({length:20000},(_,i)=>({id:'user-'+i,name:'Kayıt '+i,kcal:50})));
  backing.set('kalori_food_library_v1',fullFoodLibrary);
  const fullBarcode=screen('barcode.html','Open Food Facts',backing,{fetch:async()=>({ok:true,json:async()=>product})});
  fullBarcode.get('barcode').value='8691234567890';await fullBarcode.get('search').click();
  fullBarcode.get('result').children[0].children.at(-1).click();
  assert.equal(backing.get('kalori_food_library_v1'),fullFoodLibrary,'barcode cannot push the library beyond 20000 records');
  backing.set('kalori_food_library_v1',previouslySaved);
  console.log('PASS: optional profile preferences and measurements, confirmed deletion, storage protection and barcode save guards.');
})().catch(error=>{console.error(error);process.exitCode=1;});
