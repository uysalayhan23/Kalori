const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const journal=require('../journal-data.js');
const foodSearch=require('../food-search.js');
const nutrition=require('../food-nutrition-ui.js');
const health=require('../health-records.js');
const backupModule=require('../full-backup.js');
const pages=Object.fromEntries(['meal-builder.html','index.html','history.html'].map(n=>[n,fs.readFileSync(path.join(__dirname,'..',n),'utf8')]));
const scripts=Object.fromEntries(Object.entries(pages).map(([n,s])=>[n,[...s.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('KaloriJournal.read(localStorage)'))]));
for(const [n,s] of Object.entries(scripts))assert.ok(s,n+' missing journal script');
class Element {
 constructor(){this.value='';this.textContent='';this.children=[];this.events={};this.style={};this.hidden=true;this.files=[];this.onclick=null;}
 replaceChildren(...items){this.children=items;if(items.length&&typeof items[0].value==='string')this.value=items[0].value}
 append(...items){this.children.push(...items)}
 addEventListener(k,fn){this.events[k]=fn}
 get childNodes(){return this.children}
 get childElementCount(){return this.children.length}
 setAttribute(){}
 reset(){}
 click(){return (this.onclick||this.events.click)?.({preventDefault(){}})}
 submit(){return this.events.submit?.({preventDefault(){}})}
}
const backing=new Map();let writable=true;
const storage={getItem:key=>backing.get(key)??null,setItem(key,value){if(!writable)throw Error('quota');backing.set(key,value)},removeItem:key=>backing.delete(key)};
const food={id:'food-test',name:'Deneme yiyeceği',kcal:120,protein:6,carbs:17,fat:3,category:'sample'};
const accented={id:'accent-test',name:'Yoğurt, sade',kcal:60,protein:4,carbs:5,fat:3,category:'sample'};
require('../food-catalog.js');
require('../packaged-foods.js');
require('../usda-foods.js');
require('../food-quality.js');
const egg=globalThis.KaloriUSDAFoods.foods.find(f=>f.fdcId===173424);
assert.ok(globalThis.KaloriFoodCatalog.quarantined.some(f=>f.name==='Yumurta, haşlanmış'));
assert.ok(!globalThis.KaloriFoodCatalog.foods.some(f=>f.name==='Yumurta, haşlanmış'));
assert.ok(egg,'shipped food catalog must include boiled egg');
function open(name,query='',extra={}){
 const map=new Map(),get=id=>{if(!map.has(id))map.set(id,new Element());return map.get(id)};
 const doc={getElementById:get,createElement:()=>new Element()};
 const ctx={document:doc,localStorage:extra.storage||storage,KaloriJournal:journal,KaloriHealthRecords:health,KaloriFullBackup:backupModule,KaloriFoodSearch:foodSearch,KaloriFoodNutrition:nutrition,KaloriFoodCatalog:{foods:[food,accented,egg,...(extra.catalog||[])],quarantined:globalThis.KaloriFoodCatalog.quarantined},KaloriPackagedFoods:extra.packaged||[],KaloriUSDAFoods:{foods:extra.usda||[]},KaloriFoodQuality:globalThis.KaloriFoodQuality,
  Date,Math,Number,String,Map,Set,URLSearchParams,location:{search:query},Option:class{constructor(text,value){this.text=text;this.value=value}},
  confirm:()=>true,crypto:{randomUUID:()=> 'home-generated'},setTimeout:()=>{},console};
 ctx.globalThis=ctx;
 vm.runInNewContext(scripts[name],ctx,{timeout:2000});
 return {get,ctx};
}
(async()=>{
 const builder=open('meal-builder.html');
 assert.equal(builder.get('food').value,'','no initial food automatically selected');
 assert.ok(builder.get('quickMatches').children.some(b=>b.textContent==='Haşlanmış yumurta'));
 assert.match(pages['meal-builder.html'],/id="marketFoodsLink"[^>]*href="foods\.html"[^>]*>Türk market ürünlerini bul/);
 const quickLocal=builder.get('localSearchShortcuts');
 assert.ok(quickLocal.children.some(button=>button.textContent==='Yoğurt'));
 quickLocal.children.find(button=>button.textContent==='Yoğurt').click();
 assert.equal(builder.get('foodSearch').value,'Yoğurt');
 assert.ok(builder.get('quickMatches').children.some(button=>button.textContent.includes('Yoğurt, sade')));
 assert.equal(quickLocal.hidden,true);
 builder.get('foodSearch').value='';builder.get('foodSearch').events.input();
 assert.equal(quickLocal.hidden,false);
 const local=globalThis.KaloriPackagedFoods.find(f=>f.barcode==='8695077105011');
 const quarantined=globalThis.KaloriPackagedFoods.find(f=>f.barcode==='8695077102010');
 const foreign={id:'off-not-local-1',name:'Imported Cheese',brand:'Foreign Label',store:'',category:'Peynir',source:'Open Food Facts',kcal:300};
 const turkeyFirst=open('meal-builder.html','',{packaged:[foreign,local,quarantined]});
 turkeyFirst.get('foodSearch').value='Doğal yoğurt';turkeyFirst.get('foodSearch').events.input();
 assert.ok(turkeyFirst.get('quickMatches').children.some(b=>b.textContent.includes('Dost')));
 turkeyFirst.get('quickMatches').children[0].click();assert.equal(turkeyFirst.get('food').value,local.id);
 turkeyFirst.get('grams').value='100';turkeyFirst.get('add').click();
 assert.match(turkeyFirst.get('total').textContent,new RegExp(local.kcal.toFixed(1)+' kcal'));
 turkeyFirst.get('foodSearch').value='Imported Cheese';turkeyFirst.get('foodSearch').events.input();
 assert.ok(!turkeyFirst.get('food').children.some(o=>o.value===foreign.id));
 assert.ok(!turkeyFirst.get('food').children.some(o=>o.value===quarantined.id));
 const linked=open('meal-builder.html','?foodId='+food.id);
 assert.equal(linked.get('food').value,food.id);
 const officialCola=globalThis.KaloriUSDAFoods.foods.find(f=>f.id==='usda-2710541');
 const sourcedSoup=globalThis.KaloriUSDAFoods.foods.find(f=>f.id==='usda-2707462');
 const originalSources=JSON.stringify([officialCola,sourcedSoup,egg]);
 const soupBacking=new Map();const soupStorage={getItem:key=>soupBacking.get(key)??null,setItem:(key,value)=>soupBacking.set(key,value),removeItem:key=>soupBacking.delete(key)};
 const soupBuilder=open('meal-builder.html','',{usda:[sourcedSoup,officialCola],storage:soupStorage});
 soupBuilder.get('foodSearch').value='kola';soupBuilder.get('foodSearch').events.input();
 assert.equal(soupBuilder.get('quickMatches').children[0].textContent,'Kola (alkolsüz)');
 soupBuilder.get('quickMatches').children[0].click();assert.equal(soupBuilder.get('food').value,officialCola.id);
 assert.equal(soupBuilder.get('grams').value,'372');
 soupBuilder.get('portionCount').value='2';soupBuilder.get('portionCount').events.input();
 assert.equal(soupBuilder.get('grams').value,'744');
 soupBuilder.get('foodSearch').value='2 kase mercimek çorbası';soupBuilder.get('foodSearch').events.input();
 assert.match(soupBuilder.get('quickMatches').children[0].textContent,/Mercimek çorbası/);
 assert.doesNotMatch(soupBuilder.get('quickMatches').children[0].textContent,/Soup, lentil/);
 soupBuilder.get('quickMatches').children[0].click();
 assert.equal(soupBuilder.get('food').value,sourcedSoup.id);
 assert.equal(soupBuilder.get('portionCount').value,'1','changing food resets quantity and never carries prior can size');
 assert.equal(soupBuilder.get('grams').value,'255');
 assert.ok(soupBuilder.get('portionPreset').children.some(o=>/kase/.test(o.text)));
 soupBuilder.get('add').click();assert.match(soupBuilder.get('total').textContent,/153\.0 kcal/);
 soupBuilder.get('save').click();const soupRecord=journal.read(soupStorage).entries.at(-1);
 assert.equal(soupRecord.food,sourcedSoup.name,'raw source name preserved in journal');
 assert.equal(soupRecord.foodId,sourcedSoup.id);assert.match(soupRecord.portion,/1 küçük kase.*255 g/);assert.equal(soupRecord.kcal,153);assert.equal(soupRecord.source,sourcedSoup.source);
 assert.equal(JSON.stringify([officialCola,sourcedSoup,egg]),originalSources);
 // Full and fractional packages are quantities, not automatic consumption advice.
 const packageFoods=[...globalThis.KaloriFoodCatalog.foods,...globalThis.KaloriPackagedFoods];
 for(const id of ['off-8690585810068','label-8693374254364','label-8694918036095','label-8690635070022','off-8690526004822','off-8681630310015','off-8692971434407']){
  const f=packageFoods.find(x=>x.id===id);assert.ok(f,id);
  const measures=foodSearch.dailyPortions(f);assert.ok(measures.length,id);
  const pack=open('meal-builder.html','?foodId='+id,{packaged:[f],storage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}}});
  assert.equal(pack.get('food').value,id);
  assert.equal(pack.get('grams').value,'',id+' must not prefill package weight');
  assert.equal(pack.get('portionPreset').value,'');assert.equal(pack.get('gramFields').hidden,false);
  pack.get('add').click();assert.match(pack.get('message').textContent,/geçerli miktar/);assert.equal(pack.get('total').textContent,'');
  const m=measures[0];pack.get('portionPreset').value=m.sourceLabel;pack.get('portionPreset').events.change();
  assert.equal(pack.get('grams').value,String(m.grams));pack.get('add').click();assert.match(pack.get('total').textContent,new RegExp((f.kcal*m.grams/100).toFixed(1)+' kcal'));
  const linked=open('meal-builder.html','?foodId='+id+'&grams='+m.grams+'&measure='+encodeURIComponent(m.sourceLabel),{packaged:[f]});
  assert.equal(linked.get('grams').value,'',id+' URL must not silently select a package');
 }
 const linkedMeasure=open('meal-builder.html','?foodId='+egg.id+'&grams=50&measure=large',{usda:[sourcedSoup]});
 assert.equal(linkedMeasure.get('portionPreset').value,'large','library link must preserve the source measure identity');
 assert.equal(linkedMeasure.get('portionPreset').children.find(o=>o.value==='large').text,'1 adet (büyük) (50 g)','ready measure must show grams alongside the label');
 assert.equal(linkedMeasure.get('portionPreset').children.find(o=>o.value==='tbsp').text,'1 yemek kaşığı (doğranmış) (8,5 g)','decimal weight must be displayed in Turkish');
 assert.equal(linkedMeasure.get('portionCount').value,'1');assert.equal(linkedMeasure.get('gramFields').hidden,true,'known measure link must not force gram input');
 linkedMeasure.get('portionUp').click();assert.equal(linkedMeasure.get('grams').value,'100');
 const badMeasure=open('meal-builder.html','?foodId='+egg.id+'&grams=73&measure=large',{usda:[sourcedSoup]});
 assert.equal(badMeasure.get('portionPreset').value,'','mismatched gram and source measure must not be treated as a known portion');
 assert.equal(badMeasure.get('gramFields').hidden,false);
 const linkedSourceAmount=open('meal-builder.html','?foodId='+egg.id+'&grams=73',{usda:[sourcedSoup]});
 assert.equal(linkedSourceAmount.get('grams').value,'73');
 linkedSourceAmount.get('foodSearch').value='mercimek çorbası';linkedSourceAmount.get('foodSearch').events.input();
 linkedSourceAmount.get('quickMatches').children[0].click();assert.equal(linkedSourceAmount.get('grams').value,'255');
 const duplicateNames=Array.from({length:42},(_,i)=>({id:'personal-'+i,name:'Deneme pirinç '+i,kcal:143,source:'user',category:'Kişisel kayıt'}));
 const requestedLate=duplicateNames.at(-1);
 const crowdedSearch=open('meal-builder.html','',{usda:duplicateNames});
 crowdedSearch.get('foodSearch').value='Deneme pirinç';crowdedSearch.get('foodSearch').events.input();
 assert.equal(crowdedSearch.get('food').children.length,41,'short list capped at 40 choices');
 const deepLinkedLate=open('meal-builder.html','?foodId='+requestedLate.id+'&grams=150',{usda:duplicateNames});
 assert.equal(deepLinkedLate.get('food').value,requestedLate.id);assert.equal(deepLinkedLate.get('grams').value,'150');
 deepLinkedLate.get('add').click();assert.match(deepLinkedLate.get('total').textContent,/214\.5 kcal/);
 builder.get('foodSearch').value='';builder.get('foodSearch').events.input();builder.get('add').click();
 assert.match(builder.get('message').textContent,/Yiyecek ve geçerli miktar seçin/);
 builder.get('foodSearch').value='YOGURT';builder.get('foodSearch').events.input();
 assert.ok(builder.get('food').children.some(o=>o.value===accented.id));
 builder.get('quickMatches').children[0].click();assert.equal(builder.get('food').value,accented.id);
 for(const q of ['yumurta','2 adet yumurta','1 büyük boy yumurta']){
  builder.get('foodSearch').value=q;builder.get('foodSearch').events.input();
  assert.ok(builder.get('quickMatches').children.some(b=>b.textContent==='Haşlanmış yumurta'));
 }
 builder.get('quickMatches').children.find(b=>b.textContent==='Haşlanmış yumurta').click();
 assert.equal(builder.get('grams').value,'50');assert.equal(builder.get('portionCount').value,'1');
 builder.get('portionUp').click();assert.equal(builder.get('grams').value,'100');
 builder.get('portionPreset').value='';builder.get('portionPreset').events.change();
 builder.get('grams').value='100';builder.get('gramsDown').click();assert.equal(builder.get('grams').value,'75');
 builder.get('gramsUp').click();assert.equal(builder.get('grams').value,'100');
 builder.get('grams').value='1';builder.get('gramsDown').click();assert.equal(builder.get('grams').value,'0.1');
 builder.get('grams').value='9990';builder.get('gramsUp').click();assert.equal(builder.get('grams').value,'10000');
 builder.get('foodSearch').value=food.name;builder.get('foodSearch').events.input();builder.get('quickMatches').children[0].click();
 const date='2026-10-12';
 builder.get('day').value=date;builder.get('time').value='12:30';
 builder.get('meal').value='Öğle';builder.get('food').value=food.id;builder.get('grams').value='150';
 builder.get('add').click();
 assert.equal(builder.get('items').children.length,1);
 assert.match(builder.get('total').textContent,/180\.0 kcal/);
 writable=false;
 builder.get('save').click();
 assert.match(builder.get('message').textContent,/kaydedilemedi/);
 assert.equal(builder.get('items').children.length,1,'failed save must retain pending meal');
 assert.equal(backing.has(journal.KEY),false,'failed save must not create journal');
 writable=true;
 // Some WebStorage providers can commit a journal value and then report an
 // exception. A retry must never create a second copy of an already saved meal.
 const committedBacking=new Map();let committedThenThrew=true;
 const committedStorage={
  getItem:key=>committedBacking.get(key)??null,
  setItem(key,value){
   committedBacking.set(key,value);
   if(key===journal.KEY&&committedThenThrew){committedThenThrew=false;throw Error('committed then failed')}
  },
  removeItem:key=>committedBacking.delete(key)
 };
 const committedMeal=open('meal-builder.html','',{storage:committedStorage});
 committedMeal.get('day').value=date;committedMeal.get('time').value='12:45';
 committedMeal.get('food').value=food.id;committedMeal.get('grams').value='100';
 committedMeal.get('add').click();committedMeal.get('save').click();
 assert.equal(journal.read(committedStorage).entries.length,1,'write-then-throw actually persisted the meal');
 assert.match(committedMeal.get('message').textContent,/kaydedildi/i,
  'after a write exception, an exact persisted readback should acknowledge the saved meal and prevent accidental retry');
 committedMeal.get('save').click();
 assert.equal(journal.read(committedStorage).entries.length,1,'retry cannot duplicate the persisted meal after write-then-throw');
 const replacedBacking=new Map(),externalAfterThrow=JSON.stringify({entries:[{id:'other-tab',day:date,food:'Diğer sekme',kcal:50}],water:{}});
 const replacedStorage={
  getItem:key=>replacedBacking.get(key)??null,
  setItem(key,value){
   replacedBacking.set(key,value);
   if(key===journal.KEY){replacedBacking.set(key,externalAfterThrow);throw Error('another writer replaced saved bytes')}
  },
  removeItem:key=>replacedBacking.delete(key)
 };
 const replacedMeal=open('meal-builder.html','',{storage:replacedStorage});
 replacedMeal.get('day').value=date;replacedMeal.get('time').value='12:46';
 replacedMeal.get('food').value=food.id;replacedMeal.get('grams').value='100';
 replacedMeal.get('add').click();replacedMeal.get('save').click();
 assert.equal(replacedBacking.get(journal.KEY),externalAfterThrow,'exception path must never overwrite another tab on recovery');
 assert.doesNotMatch(replacedMeal.get('message').textContent,/kaydedildi/i,'different readback cannot be considered a saved meal');
 assert.equal(replacedMeal.get('items').children[0].children.length,2,'uncertain write preserves unsaved draft');
 let reentered=false;
 const originalSet=storage.setItem;
 storage.setItem=(key,value)=>{
  if(key===journal.KEY&&!reentered){reentered=true;builder.get('save').click()}
  return originalSet.call(storage,key,value);
 };
 builder.get('save').click();
 storage.setItem=originalSet;
 assert.equal(reentered,true,'simulate rapid nested double save');
 assert.equal(journal.read(storage).entries.length,1,'double-save must not duplicate meal');
 assert.match(builder.get('message').textContent,/kaydedildi/);
 assert.equal(builder.get('viewJournal').hidden,false,'saved journal link is shown');
 assert.equal(builder.get('items').children.length,1,'empty meal placeholder after save');
 let rows=journal.read(storage).entries;
 assert.equal(rows.length,1);
 assert.equal(rows[0].day,date);
 assert.equal(rows[0].food,food.name);
 assert.equal(rows[0].kcal,180);
 const home=open('index.html');
 home.get('day').value=date;home.get('day').events.change();
 assert.equal(home.get('count').textContent,1);
 assert.ok(home.get('entries').children.some(row=>row.children.some(child=>child.children.some(part=>part.textContent===food.name))));
 const history=open('history.html');
 history.get('day').value=date;history.get('day').events.change();
 assert.ok(history.get('entries').children.some(row=>row.children.some(child=>child.textContent.includes(food.name))));
 const staleHome=open('index.html');
 const anotherBuilder=open('meal-builder.html');
 anotherBuilder.get('day').value=date;anotherBuilder.get('time').value='13:00';
 anotherBuilder.get('meal').value='Öğle';anotherBuilder.get('food').value=food.id;anotherBuilder.get('grams').value='100';
 anotherBuilder.get('add').click();anotherBuilder.get('save').click();
 assert.equal(journal.read(storage).entries.length,2,'same-day second meal must coexist');
 staleHome.get('day').value=date;
 staleHome.get('waterAdd').click();
 assert.equal(journal.read(storage).entries.length,2,'stale home must not erase second meal');
 assert.equal(journal.waterSummary(journal.read(storage),date).ml,250,'stale home must safely add 250 ml without replacing a meal');
 assert.equal(journal.read(storage).water[date]||0,0,'legacy glass count is not invented');
 const freshHome=open('index.html');
 freshHome.get('day').value=date;freshHome.get('day').events.change();
 assert.equal(freshHome.get('count').textContent,2,'home reload must show two entries');
 const secondId=journal.read(storage).entries[1].id;
 journal.write(storage,journal.remove(journal.read(storage),secondId));
 const snapshot=backing.get(journal.KEY);
 writable=false;
 home.get('entries').children[0].children[1].click();
 assert.equal(backing.get(journal.KEY),snapshot,'failed delete must preserve disk');
 assert.equal(home.get('count').textContent,1,'failed delete must preserve UI');
 writable=true;
 home.get('entries').children[0].children[1].click();
 assert.equal(journal.read(storage).entries.length,0);
 const emptyHistory=open('history.html');
 emptyHistory.get('day').value=date;emptyHistory.get('day').events.change();
 assert.ok(emptyHistory.get('entries').children.some(row=>row.textContent.includes('kayıt bulunamadı')));
 const backup={entries:[{...rows[0],id:'restored-test'}],water:{[date]:2}};
 home.get('restoreFile').files=[{size:100,text:async()=>JSON.stringify(backup)}];
 await home.get('restore').click();
 assert.equal(journal.read(storage).entries.length,1);
 assert.equal(journal.read(storage).water[date],2);
 const restoredHistory=open('history.html');
 restoredHistory.get('day').value=date;restoredHistory.get('day').events.change();
 assert.ok(restoredHistory.get('entries').children.some(row=>row.children.some(child=>child.textContent.includes(food.name))));
 const unknown=open('meal-builder.html');
 unknown.get('foodSearch').value='Ev yapımı nadir bir yemek';unknown.get('foodSearch').events.input();
 assert.equal(unknown.get('addUnknown').hidden,false,'missing item can be logged without invented nutrients');
 assert.match(pages['meal-builder.html'],/Kalori bilgisi olmadan ekle/,'fallback must not imply unknown energy is zero kcal');
 unknown.get('grams').value='175';unknown.get('addUnknown').click();
 assert.match(unknown.get('total').textContent,/Enerji bilgisi bilinmiyor/);
 unknown.get('day').value=date;unknown.get('time').value='14:00';unknown.get('save').click();
 const last=journal.read(storage).entries.at(-1);
 assert.equal(last.food,'Ev yapımı nadir bir yemek');
 assert.equal(last.kcal,null,'unknown kcal must remain null, not zero');
 require('../food-quality.js');
 const beverage={id:'liquid-test',name:'Meyve suyu, şişe',kcal:45,quantity:'500 ml',source:'Open Food Facts',category:'İçecekler',portions:[{label:'1 bottle',grams:500}]};
 const liquid=open('meal-builder.html','',{packaged:[beverage],quality:globalThis.KaloriFoodQuality});
 liquid.get('foodSearch').value='Meyve suyu';liquid.get('foodSearch').events.input();
 assert.ok(KaloriFoodQuality.blocksGrams(beverage));
 assert.ok(!liquid.get('food').children.some(o=>o.value===beverage.id));
 assert.equal(liquid.get('quickMatches').children.length,0);
 const beforeLiquid=backing.get(journal.KEY);
 liquid.get('food').value=beverage.id;liquid.get('food').events.change();
 assert.equal(liquid.get('portionRow').hidden,true);
 liquid.get('grams').value='250';liquid.get('add').click();liquid.get('save').click();
 assert.equal(backing.get(journal.KEY),beforeLiquid,'quarantined liquid cannot be added even via forced selection');
 const zeroDrink={id:'zero-liquid',name:'Şişe su',kcal:0,protein:0,carbs:0,fat:0,quantity:'500 ml',source:'Open Food Facts',portions:[{label:'1 bottle',grams:500}]};
 assert.ok(KaloriFoodQuality.zeroEnergyLiquid(zeroDrink));
 const zeroLiquid=open('meal-builder.html','',{packaged:[zeroDrink]});
 zeroLiquid.get('foodSearch').value='Şişe su';zeroLiquid.get('foodSearch').events.input();
 assert.equal(zeroLiquid.get('quickMatches').children.length,0,'zero energy does not waive community source quarantine');
 zeroLiquid.get('food').value=zeroDrink.id;zeroLiquid.get('food').events.change();
 assert.equal(zeroLiquid.get('portionRow').hidden,true);
 zeroLiquid.get('grams').value='330';zeroLiquid.get('add').click();zeroLiquid.get('save').click();
 assert.equal(backing.get(journal.KEY),beforeLiquid,'forced zero liquid selection cannot change existing journal');
 // Real manufacturer volume record, not an inferred gram equivalent.
 const ayran=globalThis.KaloriFoodCatalog.foods.find(f=>f.id==='label-8691316520119');
 const old={id:'old-mass',day:'2026-11-29',food:'Eski gram kaydı',portion:'50 g',kcal:111};
 const volumeMap=new Map([[journal.KEY,JSON.stringify({entries:[old],water:{}})]]);
 const volumeStorage={getItem:k=>volumeMap.get(k)??null,setItem:(k,v)=>volumeMap.set(k,String(v)),removeItem:k=>volumeMap.delete(k)};
 const volumeBuilder=open('meal-builder.html','?foodId='+ayran.id+'&grams=999',{catalog:[ayran],storage:volumeStorage});
 assert.equal(volumeBuilder.get('food').value,ayran.id);
 assert.match(volumeBuilder.get('amountLabel').textContent,/ml/);
 assert.equal(volumeBuilder.get('grams').value,'','gram deep link cannot populate ml input');
 assert.equal(volumeBuilder.get('portionPreset').value,'','full bottle is not automatically selected');
 assert(volumeBuilder.get('portionPreset').children.some(p=>p.text.includes('1.000 ml')));
 volumeBuilder.get('add').click();assert.match(volumeBuilder.get('message').textContent,/geçerli miktar/);
 volumeBuilder.get('portionPreset').value='label:8691316520119:whole';volumeBuilder.get('portionPreset').events.change();
 volumeBuilder.get('portionCount').value='0.5';volumeBuilder.get('portionCount').events.input();
 assert.equal(volumeBuilder.get('grams').value,'500');
 volumeBuilder.get('add').click();assert.match(volumeBuilder.get('total').textContent,/175.0 kcal/);
 volumeBuilder.get('save').click();const volumeSaved=journal.read(volumeStorage).entries;
 assert.deepEqual(volumeSaved[0],old);assert.equal(volumeSaved.length,2);
 assert.equal(volumeSaved[1].measuredVolumeMl,500);assert.equal(volumeSaved[1].nutritionBasis,'per_100ml');
 assert.equal(volumeSaved[1].kcal,175);assert.equal(volumeSaved[1].protein,10);assert.equal(volumeSaved[1].fat,10.5);assert.equal(volumeSaved[1].carbs,10.5);
 assert.match(volumeSaved[1].portion,/500 ml/);assert.doesNotMatch(volumeSaved[1].portion,/500 g/);
 assert(journal.valid({entries:volumeSaved,water:{}}));
 assert(!journal.valid({entries:[{...volumeSaved[1],measuredVolumeMl:undefined}],water:{}}));
 assert(!journal.valid({entries:[{...volumeSaved[1],measuredVolumeMl:'500'}],water:{}}));
 assert(!journal.valid({entries:[{...volumeSaved[1],nutritionBasis:'per_100g'}],water:{}}));
 console.log('PASS: volume meal source, no gram deep link, package opt-in, ml metadata and legacy preservation.');

 // Exercise all four menu templates using actual shipped USDA records, not fake foods.
 const menuIds=[...new Set([...pages['meal-builder.html'].split('const templates=')[1].split('let plans=')[0].matchAll(/,(\d{6,7}),/g)].map(m=>Number(m[1])))];
 const menuSources=globalThis.KaloriUSDAFoods.foods.filter(f=>menuIds.includes(f.fdcId));
 assert.equal(menuSources.length,menuIds.length);
 const menuStorage=new Map();
 const menuStore={getItem:k=>menuStorage.get(k)??null,setItem:(k,v)=>menuStorage.set(k,v),removeItem:k=>menuStorage.delete(k)};
 const sourcedMenu=open('meal-builder.html','',{usda:menuSources,storage:menuStore});
 for(let i=0;i<4;i++){
  sourcedMenu.get('refresh').click();
  const saved=JSON.parse(menuStorage.get('kalori_daily_plans_v1')||'{}')[sourcedMenu.get('day').value];
  assert.ok(saved?.lines.length>=7,'each source-backed template must generate a complete menu');
  assert.ok(saved.lines.every(line=>menuSources.some(f=>f.id===line.id&&f.verification==='published_dataset')),'new menus use original source IDs only');
  assert.equal(saved.version,i+1);
 }
 const openPlan=(extra={})=>open('meal-builder.html','',{usda:menuSources,...extra});
 // A detached row must never update a different date or a superseded render.
 const guardedStore=new Map();const guardedStorage={getItem:k=>guardedStore.get(k)??null,setItem:(k,v)=>guardedStore.set(k,v),removeItem:k=>guardedStore.delete(k)};
 const guarded=openPlan({storage:guardedStorage});guarded.get('refresh').click();
 const planRow=()=>guarded.get('menu').children.find(e=>e.className==='grid');
 const detachedAmount=planRow().children[1].children[1];const beforeDate=guardedStore.get('kalori_daily_plans_v1');
 guarded.get('day').value='2026-11-29';guarded.get('day').events.change();detachedAmount.value='999';detachedAmount.events.change();
 assert.equal(guardedStore.get('kalori_daily_plans_v1'),beforeDate,'detached row cannot persist a different date or modify old plan');
 const detachedAgain=planRow().children[1].children[1];guarded.get('refresh').click();const beforeRefresh=guardedStore.get('kalori_daily_plans_v1');detachedAgain.value='777';detachedAgain.events.change();assert.equal(guardedStore.get('kalori_daily_plans_v1'),beforeRefresh,'superseded plan row must not write');
 // A personal gram food revised to a new ml identity in another tab cannot be saved from stale choices.
 const userGram={id:'user-revision-old',name:'Kişisel yumurta',category:'Yumurta',kcal:140,source:'user',basis:'per_100g'};
 const userMl={id:'user-revision-new',name:'Kişisel içecek',category:'İçecek',kcal:35,source:'user',basis:'per_100ml',verification:'user_declared'};
 const revisionBacking=new Map([['kalori_food_library_v1',JSON.stringify([userGram])],['kalori_daily_plans_v1',JSON.stringify({'2026-11-29':{version:0,lines:[{meal:'Kahvaltı',id:userGram.id,grams:100}]}})]]);
 const revisionStorage={getItem:k=>revisionBacking.get(k)??null,setItem:(k,v)=>revisionBacking.set(k,v),removeItem:k=>revisionBacking.delete(k)};
 const revision=openPlan({storage:revisionStorage});revision.get('day').value='2026-11-29';revision.get('day').events.change();
 const revisionAmount=revision.get('menu').children.find(e=>e.className==='grid').children[1].children[1];const beforeRevision=revisionBacking.get('kalori_daily_plans_v1');
 revisionBacking.set('kalori_food_library_v1',JSON.stringify([userMl]));revisionAmount.value='150';revisionAmount.events.change();
 assert.equal(revisionBacking.get('kalori_daily_plans_v1'),beforeRevision,'stale personal identity must not change saved plan');assert.match(revision.get('planStatus').textContent,/değişti|yeniden/);
 console.log('PASS detached plan callbacks and stale food revision protection');

 backing.set('kalori_daily_plans_v1','{broken');
 const damagedPlans=openPlan();damagedPlans.get('refresh').click();
 assert.equal(backing.get('kalori_daily_plans_v1'),'{broken','broken plan data must not be erased by refresh');
 assert.match(damagedPlans.get('planStatus').textContent,/okunamadı/);
 const validPlans=JSON.stringify({'2026-11-29':{version:0,lines:[]}});
 backing.set('kalori_daily_plans_v1',validPlans);
 backing.set('kalori_restore_pending_v1','pending');
 const busyPlans=openPlan();busyPlans.get('refresh').click();
 assert.equal(backing.get('kalori_daily_plans_v1'),validPlans,'plan writes blocked during combined restore');
 backing.delete('kalori_restore_pending_v1');
 backing.set('kalori_daily_plans_v1',validPlans);
 const stalePlans=openPlan();
 const latestPlans=JSON.stringify({'2026-11-29':{version:1,lines:[{meal:'Öğle',id:'food-test',grams:180}]}});
 backing.set('kalori_daily_plans_v1',latestPlans);
 stalePlans.get('refresh').click();
 assert.equal(backing.get('kalori_daily_plans_v1'),latestPlans,'stale menu must not discard another tab\'s newer plan');
 assert.match(stalePlans.get('planStatus').textContent,/değişti|yenile/);
 // Clearing the optional date field is allowed on Android. It must never
 // create a blank-key daily plan that invalidates every future v3 backup.
 const emptyDatePlan=openPlan();
 emptyDatePlan.get('day').value='';
 emptyDatePlan.get('day').events.change();
 emptyDatePlan.get('refresh').click();
 assert.equal(backing.get('kalori_daily_plans_v1'),latestPlans,
  'an empty date must not persist a plan under an invalid key');
 assert.match(emptyDatePlan.get('planStatus').textContent,/geçerli.*tarih|tarih.*seç/i,
  'clearing the date should explain why a new menu cannot be saved');
 assert.ok(backupModule.validPlans(JSON.parse(backing.get('kalori_daily_plans_v1'))),
  'clearing the date must not break v3 backup compatibility');
 const impossibleDatePlan=openPlan();
 impossibleDatePlan.get('day').value='2026-02-30';
 impossibleDatePlan.get('day').events.change();
 impossibleDatePlan.get('refresh').click();
 assert.equal(backing.get('kalori_daily_plans_v1'),latestPlans,
  'an impossible calendar date must not persist a v3-invalid daily plan');
 const previouslyPoisoned=JSON.stringify({'':{version:0,lines:[]}});
 backing.set('kalori_daily_plans_v1',previouslyPoisoned);
 const poisonedPlans=openPlan();
 assert.match(poisonedPlans.get('menu').children[0].textContent,/önceki|eski|okunamadı/i,
  'invalid stored plans must not render a fabricated replacement plan as if it were saved');
 poisonedPlans.get('refresh').click();
 assert.equal(backing.get('kalori_daily_plans_v1'),previouslyPoisoned,
  'an existing invalid plan must be retained for recovery, not silently rewritten');
 assert.match(poisonedPlans.get('planStatus').textContent,/okunamadı|korumak/i,
  'a malformed older plan should show a clear fail-closed warning');
 // A saved plan can still reference a personal food deleted on another screen.
 // Its grams and ID must remain in storage, while a missing source must not
 // silently render as a complete 0-kcal menu.
 const orphanPlan=JSON.stringify({[date]:{version:3,lines:[{meal:'Öğle',id:'user-deleted-food',grams:180}]}});
 backing.set('kalori_daily_plans_v1',orphanPlan);
 const missingMenuFood=openPlan();
 missingMenuFood.get('day').value=date;missingMenuFood.get('day').events.change();
 assert.ok(missingMenuFood.get('menu').children.some(row=>/bulunamıyor|erişilemiyor|eksik/i.test(row.textContent)),
  'a removed personal food in a saved plan must have a visible source-missing warning');
 assert.ok(!missingMenuFood.get('menu').children.some(row=>/toplamı: 0\.0 kcal/i.test(row.textContent)),
  'an unresolved saved plan must never be presented as a complete zero-calorie menu');
 assert.equal(backing.get('kalori_daily_plans_v1'),orphanPlan,
  'rendering a missing menu food must preserve the original custom item ID, grams and saved plan');
 // A historical saved plan may reference an OFF liquid whose kcal/100g-vs-ml
 // basis cannot be verified. Its energy must not silently become zero either.
 const unresolvedLiquidPlan=JSON.stringify({[date]:{version:4,lines:[{meal:'Öğle',id:beverage.id,grams:250}]}});
 backing.set('kalori_daily_plans_v1',unresolvedLiquidPlan);
 const blockedMenuFood=open('meal-builder.html','',{packaged:[beverage],quality:globalThis.KaloriFoodQuality});
 blockedMenuFood.get('day').value=date;blockedMenuFood.get('day').events.change();
 assert.ok(!blockedMenuFood.get('menu').children.some(row=>/toplamı: 0\.0 kcal/i.test(row.textContent)),
  'an existing but unmeasurable liquid source cannot be presented as a complete zero-calorie menu');
 assert.equal(backing.get('kalori_daily_plans_v1'),unresolvedLiquidPlan,
  'unknown liquid energy must not rewrite the historical sourced plan grams or ID');
 backing.set('kalori_daily_plans_v1',latestPlans);
 // In the meal builder, another tab can save a new meal after the first
 // journal read but before this screen writes its assembled group. Do not
 // replace that new entry with a stale journal snapshot.
 const previousJournal=backing.get(journal.KEY);
 const externalJournal=journal.add(journal.read(storage),{
  id:'concurrent-outside-meal',day:date,food:'Başka sekmenin yemeği',kcal:75
 });
 const externalRaw=JSON.stringify(externalJournal);
 let injectedJournal=false;
 const raceMealStorage={
  getItem(key){const raw=backing.get(key)??null;if(key===journal.KEY&&!injectedJournal){injectedJournal=true;backing.set(key,externalRaw);}return raw;},
  setItem:(key,value)=>backing.set(key,value),removeItem:key=>backing.delete(key)
 };
 const raceMealBuilder=open('meal-builder.html','',{storage:raceMealStorage});
 raceMealBuilder.get('day').value=date;raceMealBuilder.get('time').value='17:00';
 raceMealBuilder.get('food').value=food.id;raceMealBuilder.get('grams').value='100';raceMealBuilder.get('add').click();
 raceMealBuilder.get('save').click();
 assert.equal(backing.get(journal.KEY),externalRaw,'meal save cannot overwrite another tab\'s newer journal during read/write');
 assert.equal(raceMealBuilder.get('items').children.length,1,'failed concurrent save retains user\'s pending meal for retry');
 assert.match(raceMealBuilder.get('message').textContent,/değişti|yeniden|yenile/i,
  'concurrent meal save needs an understandable retry message');
 backing.set(journal.KEY,previousJournal);
 // A combined-v3 restore can acquire its marker in another tab while the
 // journal's setItem call is completing. Do not claim success or discard the
 // pending meal on a write that crossed the restore boundary.
 const duringRestoreBacking=new Map();
 const duringRestoreStorage={
  getItem:key=>duringRestoreBacking.get(key)??null,
  setItem(key,value){
   duringRestoreBacking.set(key,value);
   if(key===journal.KEY)duringRestoreBacking.set('kalori_restore_pending_v1','{"transactionId":"other-tab"}');
  },
  removeItem:key=>duringRestoreBacking.delete(key)
 };
 const crossingRestore=open('meal-builder.html','',{storage:duringRestoreStorage});
 crossingRestore.get('day').value=date;crossingRestore.get('time').value='17:30';
 crossingRestore.get('food').value=food.id;crossingRestore.get('grams').value='125';
 crossingRestore.get('add').click();crossingRestore.get('save').click();
 assert.match(crossingRestore.get('message').textContent,/geri yükleme|yeniden|tekrar/i,
  'restore marker written during journal setItem must not produce a false meal saved message');
 assert.ok(crossingRestore.get('items').children[0].children.length===2,
  'a restore-raced journal write must retain the unsaved meal draft for inspection');
 assert.equal(crossingRestore.get('viewJournal').hidden,true,
  'restore-raced meal must not expose the success link');
 assert.ok(duringRestoreBacking.has('kalori_restore_pending_v1'),
  'meal screen must never remove a concurrent restore marker or force a rollback');
 // Menu-plan writes cross the same v3 restoration boundary; there is no
 // atomic multi-key Web Storage transaction for a truthful success toast.
 const planRestoreBacking=new Map();
 const planRestoreStorage={
  getItem:key=>planRestoreBacking.get(key)??null,
  setItem(key,value){
   planRestoreBacking.set(key,value);
   if(key==='kalori_daily_plans_v1')planRestoreBacking.set('kalori_restore_pending_v1','{"transactionId":"other-tab"}');
  },
  removeItem:key=>planRestoreBacking.delete(key)
 };
 const crossingPlan=openPlan({storage:planRestoreStorage});
 crossingPlan.get('day').value=date;crossingPlan.get('day').events.change();
 crossingPlan.get('refresh').click();
 assert.match(crossingPlan.get('planStatus').textContent,/geri yükleme|yeniden|tekrar/i,
  'menu saved during a v3 restore must not claim a successfully written personal plan');
 assert.doesNotMatch(crossingPlan.get('planStatus').textContent,/kaydedildi/,
  'a raced plan write must not emit false success status');
 assert.ok(planRestoreBacking.has('kalori_restore_pending_v1'),
  'menu screen must not remove another tab\'s restore marker');
 // A second tab can replace the same storage key immediately after setItem
 // returns. Both screens must check the actual persisted value before saying
 // "kaydedildi" or discarding a meal draft; a pre-write check alone misses it.
 const postMealBacking=new Map();
 const postMealExternal=JSON.stringify({entries:[{id:'another-tab-meal',day:date,food:'Diğer sekmenin öğünü',kcal:75}],water:{}});
 let postMealReplaced=false;
 const postMealStorage={
  getItem:key=>postMealBacking.get(key)??null,
  setItem(key,value){
   postMealBacking.set(key,value);
   if(key===journal.KEY&&!postMealReplaced){postMealReplaced=true;postMealBacking.set(key,postMealExternal)}
  },
  removeItem:key=>postMealBacking.delete(key)
 };
 const overwrittenMeal=open('meal-builder.html','',{storage:postMealStorage});
 overwrittenMeal.get('day').value=date;overwrittenMeal.get('time').value='18:00';
 overwrittenMeal.get('food').value=food.id;overwrittenMeal.get('grams').value='125';
 overwrittenMeal.get('add').click();overwrittenMeal.get('save').click();
 assert.equal(postMealBacking.get(journal.KEY),postMealExternal,
  'the concurrent journal overwrite must remain untouched by recovery');
 assert.match(overwrittenMeal.get('message').textContent,/başka sekme|değişti|belirsiz|kontrol/i,
  'post-write concurrent journal replacement must warn the user about uncertain persistence');
 assert.doesNotMatch(overwrittenMeal.get('message').textContent,/kaydedildi/i,
  'the meal UI must not claim a completed save when another tab replaced it');
 assert.equal(overwrittenMeal.get('items').children[0].children.length,2,
  'a post-write overwritten meal must preserve the pending draft');
 assert.equal(overwrittenMeal.get('viewJournal').hidden,true,
  'post-write overwritten meal must not expose a misleading success link');
 const postPlanBacking=new Map();
 const postPlanExternal=JSON.stringify({'2026-11-29':{version:2,lines:[]}});
 let postPlanReplaced=false;
 const postPlanStorage={
  getItem:key=>postPlanBacking.get(key)??null,
  setItem(key,value){
   postPlanBacking.set(key,value);
   if(key==='kalori_daily_plans_v1'&&!postPlanReplaced){postPlanReplaced=true;postPlanBacking.set(key,postPlanExternal)}
  },
  removeItem:key=>postPlanBacking.delete(key)
 };
 const overwrittenPlan=openPlan({storage:postPlanStorage});
 overwrittenPlan.get('day').value=date;overwrittenPlan.get('day').events.change();
 overwrittenPlan.get('refresh').click();
 assert.equal(postPlanBacking.get('kalori_daily_plans_v1'),postPlanExternal,
  'an external plan written after setItem must remain intact');
 assert.match(overwrittenPlan.get('planStatus').textContent,/başka sekme|değişti|belirsiz|kontrol/i,
  'post-write concurrent plan replacement must warn about the unresolved save');
 assert.doesNotMatch(overwrittenPlan.get('planStatus').textContent,/kaydedildi/i,
  'a plan overwritten by another tab must not display a false success status');
 console.log('PASS: meal-builder selection/grams/save/quota, home delete, history reload, JSON restore, shared storage.');
})().catch(e=>{console.error(e);process.exitCode=1});
