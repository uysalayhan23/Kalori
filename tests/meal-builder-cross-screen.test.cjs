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
const egg=globalThis.KaloriUSDAFoods.foods.find(f=>f.fdcId===2707154);
assert.ok(globalThis.KaloriFoodCatalog.quarantined.some(f=>f.name==='Yumurta, haşlanmış'));
assert.ok(!globalThis.KaloriFoodCatalog.foods.some(f=>f.name==='Yumurta, haşlanmış'));
assert.ok(egg,'shipped food catalog must include boiled egg');
function open(name,query='',extra={}){
 const map=new Map(),get=id=>{if(!map.has(id))map.set(id,new Element());return map.get(id)};
 const doc={getElementById:get,createElement:()=>new Element()};
 const ctx={document:doc,localStorage:extra.storage||storage,KaloriJournal:journal,KaloriHealthRecords:health,KaloriFullBackup:backupModule,KaloriFoodSearch:foodSearch,KaloriFoodNutrition:nutrition,KaloriFoodCatalog:{foods:[food,accented,egg],quarantined:globalThis.KaloriFoodCatalog.quarantined},KaloriPackagedFoods:extra.packaged||[],KaloriUSDAFoods:{foods:extra.usda||[]},KaloriFoodQuality:globalThis.KaloriFoodQuality,
  Date,Math,Number,String,Map,Set,URLSearchParams,location:{search:query},Option:class{constructor(text,value){this.text=text;this.value=value}},
  confirm:()=>true,crypto:{randomUUID:()=> 'home-generated'},setTimeout:()=>{},console};
 ctx.globalThis=ctx;
 vm.runInNewContext(scripts[name],ctx,{timeout:2000});
 return {get,ctx};
}
(async()=>{
 const builder=open('meal-builder.html');
 assert.equal(builder.get('food').children.length,1,
   'opening the meal builder must not display arbitrary alphabetically first USDA products as food recommendations');
 assert.match(pages['meal-builder.html'],/id="marketFoodsLink"[^>]*href="foods\.html"[^>]*>Türk market ürünlerini bul/,
   'a Turkish shopper must have a direct route to the dedicated sourced market and brand catalog');
 const quickLocal=builder.get('localSearchShortcuts');
 assert.ok(quickLocal.children.length>=5&&quickLocal.children.length<=6,
   'initial screen offers a short, touch-friendly set of familiar Turkish food searches');
 assert.ok(quickLocal.children.some(button=>button.textContent==='Yoğurt'),
   'common local foods should be one tap away');
 quickLocal.children.find(button=>button.textContent==='Yoğurt').click();
 assert.equal(builder.get('foodSearch').value,'Yoğurt');
 assert.ok(builder.get('quickMatches').children.some(button=>button.textContent.includes('Yoğurt, sade')),
   'quick chips must use actual search results with the original nutrition and source rather than fabricated portions');
 assert.equal(quickLocal.hidden,true,'after a search, short search starters should not crowd results');
 builder.get('foodSearch').value='';builder.get('foodSearch').events.input();
 assert.equal(quickLocal.hidden,false,'clearing the search restores Turkish food shortcuts');
 const sourcedTurkishProduct=globalThis.KaloriPackagedFoods.find(f=>f.brand==='Dost'&&!KaloriFoodQuality.isQuarantined(f));
 const quarantinedDost=globalThis.KaloriPackagedFoods.find(f=>f.barcode==='8695077102010');
 assert.ok(sourcedTurkishProduct&&quarantinedDost&&KaloriFoodQuality.isQuarantined(quarantinedDost));
 const sourcedImportedProduct={id:'off-not-local-1',name:'Imported Cheese',brand:'Foreign Label',store:'',category:'Peynir',source:'Open Food Facts',kcal:300};
 const turkeyFirst=open('meal-builder.html','',{packaged:[sourcedImportedProduct,sourcedTurkishProduct,quarantinedDost]});
 assert.ok(turkeyFirst.get('quickMatches').children.some(button=>button.textContent.includes(sourcedTurkishProduct.name)),
   'the opening meal screen should offer actual offline Turkish branded products when available');
 assert.ok(turkeyFirst.get('quickMatches').children.every(button=>!button.textContent.includes('Imported Cheese')),
   'foreign products remain searchable but do not crowd the Turkish opening suggestions');
 assert.match(turkeyFirst.get('quickMatches').children[0].textContent,/Topluluk verisi/,
   'verified source names and community-data caveats stay visible on Turkish brand suggestions');
 assert.ok(!turkeyFirst.get('food').children.some(o=>o.value===quarantinedDost.id));
 const newlyFeaturedBrands=['Züber','Tadım','Kızılay','Mis'];
 const realTurkishProducts=newlyFeaturedBrands.map(brand=>{
   const simplify=value=>String(value||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
   return globalThis.KaloriPackagedFoods.find(product=>simplify(product.brand)===simplify(brand));
 });
 assert.ok(realTurkishProducts.every(Boolean),'shipped Open Food Facts dataset must contain real Züber/Tadım/Kızılay/Mis products');
 const diverseLocal=open('meal-builder.html','',{packaged:realTurkishProducts});
 for(const product of realTurkishProducts){
   assert.equal(diverseLocal.get('quickMatches').children.some(button=>button.textContent.includes(product.name)),!KaloriFoodQuality.isQuarantined(product),
     product.brand+' source-backed Turkish product should be eligible for first-screen meal suggestions');
 }
 assert.ok(diverseLocal.get('quickMatches').children.every(button=>button.textContent.includes('Topluluk verisi')),
   'newly discovered Turkish-branded examples must not be presented as verified store inventory');
 turkeyFirst.get('quickMatches').children[0].click();
 assert.equal(turkeyFirst.get('food').value,sourcedTurkishProduct.id);
 turkeyFirst.get('grams').value='100';turkeyFirst.get('add').click();
 assert.match(turkeyFirst.get('total').textContent,new RegExp(sourcedTurkishProduct.kcal.toFixed(1)+' kcal'),
   'local product quick selections use the original source nutrition, not an assumed store/portion value');
 turkeyFirst.get('foodSearch').value='Imported Cheese';turkeyFirst.get('foodSearch').events.input();
 assert.ok(turkeyFirst.get('food').children.some(option=>option.value===sourcedImportedProduct.id),
   'explicit searches continue to include imported source products without hiding past entries');
 const linked=open('meal-builder.html','?foodId='+food.id);
 const usdaSample={id:'usda-123',name:'Egg, whole, boiled or poached',category:'Eggs',source:'USDA FNDDS 2021-2023',kcal:143,protein:12.5,carbs:0.7,fat:10,portions:[{label:'1 large egg',grams:50},{label:'2 eggs',grams:100}]};
 const officialCola=globalThis.KaloriUSDAFoods.foods.find(f=>f.name==='Soft drink, cola');
 assert.ok(officialCola?.portions?.some(p=>p.label==='1 can (12 fl oz)'&&p.grams===372),'source-specific cola can must have an actual weighed portion');
 const originalColaPortions=JSON.stringify(officialCola.portions);
 const colaBuilder=open('meal-builder.html','',{usda:[{id:'alcohol-test',name:'Rum and cola',kcal:150,language:'en'},officialCola]});
 colaBuilder.get('foodSearch').value='kola';colaBuilder.get('foodSearch').events.input();
 assert.match(colaBuilder.get('quickMatches').children[0].textContent,/Soft drink, cola/,'Turkish cola should recommend a nonalcoholic sourced beverage first');
 assert.match(colaBuilder.get('quickMatches').children[0].textContent,/USDA/,'source provenance should be visible before selection');
 colaBuilder.get('quickMatches').children[0].click();
 assert.equal(colaBuilder.get('food').value,officialCola.id);
 assert.equal(colaBuilder.get('portionRow').hidden,false,'real bottle/can portion choices are available');
 assert.ok(!colaBuilder.get('portionPreset').children.some(p=>/Quantity not specified/.test(p.text)),'unspecified quantity labels must not be offered as meaningful portions');
 assert.ok(colaBuilder.get('portionPreset').children.some(p=>/1 can \(12 fl oz\)/.test(p.text)),'real source can portion must remain selectable');
 assert.ok(colaBuilder.get('portionPreset').children.some(p=>/1 kutu.*1 can \(12 fl oz\).*372 g/.test(p.text)),'a real can must read naturally in Turkish while preserving fl oz and 372 g');
 assert.match(colaBuilder.get('portionSource').textContent,/USDA/,'real portion source appears beside selector');
 colaBuilder.get('portionPreset').value='372';colaBuilder.get('portionPreset').events.change();
 assert.equal(colaBuilder.get('grams').value,'372','USDA can mass is explicit grams, not invented ml');
 colaBuilder.get('add').click();assert.match(colaBuilder.get('total').textContent,/156\.2 kcal/,'source calories multiplied by real USDA can mass');
 assert.equal(JSON.stringify(officialCola.portions),originalColaPortions,'hiding ambiguous portion labels must not mutate official source records');
 const sourcedSoup=globalThis.KaloriUSDAFoods.foods.find(f=>f.name==='Soup, lentil');
 assert.ok(sourcedSoup?.portions?.some(p=>p.label==='1 cup'&&p.grams===255),'official lentil soup has a real weighed cup portion');
 const originalSoup=JSON.stringify(sourcedSoup);
 const soupBacking=new Map();const soupStorage={getItem:key=>soupBacking.get(key)??null,setItem:(key,value)=>soupBacking.set(key,value),removeItem:key=>soupBacking.delete(key)};
 const soupBuilder=open('meal-builder.html','',{usda:[sourcedSoup],storage:soupStorage});
 soupBuilder.get('foodSearch').value='2 kase mercimek çorbası';soupBuilder.get('foodSearch').events.input();
 assert.ok(soupBuilder.get('quickMatches').children.length,'Turkish soup needs a sourced result instead of a dead-end search');
 assert.match(soupBuilder.get('quickMatches').children[0].textContent,/Mercimek çorbası.*Soup, lentil.*USDA/,'quick search must show friendly Turkish and original USDA food names');
 assert.match(soupBuilder.get('quickMatches').children[0].textContent,/Soup, lentil.*USDA/,'source lentil soup is immediately discoverable');
 soupBuilder.get('quickMatches').children[0].click();
 assert.match(soupBuilder.get('foodSearchStatus').textContent,/Mercimek çorbası.*Soup, lentil.*USDA/,'selected feedback also uses the readable sourced label');
 assert.equal(soupBuilder.get('food').value,sourcedSoup.id,'source selection does not silently choose the seed estimate');
 assert.match(soupBuilder.get('food').children.find(option=>option.value===sourcedSoup.id).text,/Mercimek çorbası.*Soup, lentil.*USDA/,'select keeps readable bilingual provenance');
 assert.equal(soupBuilder.get('grams').value,'','the search quantity never invents a cup or bowl gram conversion');
 assert.ok(soupBuilder.get('portionPreset').children.some(option=>/1 cup.*255 g/.test(option.text)),'source cup remains an explicit selectable 255 g portion');
 assert.ok(soupBuilder.get('portionPreset').children.some(option=>/ABD ölçü kabı.*1 cup.*255 g/.test(option.text)),'source cup is explained without assuming a Turkish household glass');
 soupBuilder.get('portionPreset').value='255';soupBuilder.get('portionPreset').events.change();
 assert.equal(soupBuilder.get('grams').value,'255');
 soupBuilder.get('add').click();assert.match(soupBuilder.get('total').textContent,/153\.0 kcal/,'verified portion mass multiplies source 60 kcal/100g');
 assert.match(soupBuilder.get('items').children[0].children[0].textContent,/Mercimek çorbası.*Soup, lentil.*255 g/,'meal preview needs the same Turkish/source-readable label');
 soupBuilder.get('save').click();
 const soupRecord=journal.read(soupStorage).entries.at(-1);
 assert.equal(soupRecord.food,'Soup, lentil','bilingual presentation must not rewrite the original journal food name');
 assert.equal(soupRecord.foodId,sourcedSoup.id);
 assert.equal(soupRecord.portion,'255 g');
 assert.equal(soupRecord.kcal,153);
 assert.equal(soupRecord.source,sourcedSoup.source);
 assert.equal(JSON.stringify(sourcedSoup),originalSoup,'the sourced soup and its portions stay immutable');
 const switchingPortions=open('meal-builder.html','',{usda:[officialCola,sourcedSoup]});
 switchingPortions.get('foodSearch').value='kola';switchingPortions.get('foodSearch').events.input();
 switchingPortions.get('quickMatches').children.find(button=>button.textContent.includes('Soft drink, cola')).click();
 switchingPortions.get('portionPreset').value='372';switchingPortions.get('portionPreset').events.change();
 assert.equal(switchingPortions.get('grams').value,'372','the selected cola can has its own official gram mass');
 switchingPortions.get('foodSearch').value='mercimek çorbası';switchingPortions.get('foodSearch').events.input();
 switchingPortions.get('quickMatches').children.find(button=>button.textContent.includes('Soup, lentil')).click();
 assert.equal(switchingPortions.get('grams').value,'',
   'a source-specific 372 g cola can must not silently become a 372 g lentil soup serving');
 switchingPortions.get('add').click();
 assert.match(switchingPortions.get('message').textContent,/geçerli miktar seçin/,
   'food change asks the user for a new amount rather than recording the prior food\'s serving');
 const portioned=open('meal-builder.html','?foodId=usda-123&grams=50',{usda:[usdaSample]});
 const linkedSourceAmount=open('meal-builder.html','?foodId=usda-123&grams=50',{usda:[usdaSample,sourcedSoup]});
 assert.equal(linkedSourceAmount.get('grams').value,'50','deep-linked source serving must initially keep its exact weight');
 linkedSourceAmount.get('foodSearch').value='mercimek çorbası';linkedSourceAmount.get('foodSearch').events.input();
 linkedSourceAmount.get('quickMatches').children.find(button=>button.textContent.includes('Soup, lentil')).click();
 assert.equal(linkedSourceAmount.get('grams').value,'',
   'the deep-linked egg serving must not silently become a lentil soup serving');
 linkedSourceAmount.get('add').click();
 assert.match(linkedSourceAmount.get('message').textContent,/geçerli miktar seçin/,
   'after switching foods, the user must choose a new amount');
 const linkedArbitraryAmount=open('meal-builder.html','?foodId=usda-123&grams=73',{usda:[usdaSample,sourcedSoup]});
 assert.equal(linkedArbitraryAmount.get('grams').value,'73','explicit URL grams must initially remain unchanged');
 linkedArbitraryAmount.get('foodSearch').value='mercimek çorbası';linkedArbitraryAmount.get('foodSearch').events.input();
 linkedArbitraryAmount.get('quickMatches').children.find(button=>button.textContent.includes('Soup, lentil')).click();
 assert.equal(linkedArbitraryAmount.get('grams').value,'',
   'even a manually supplied URL amount belongs to its original linked food, not a replacement');
 const editedLinkedAmount=open('meal-builder.html','?foodId=usda-123&grams=50',{usda:[usdaSample,sourcedSoup]});
 editedLinkedAmount.get('grams').value='81';editedLinkedAmount.get('grams').events.input();
 editedLinkedAmount.get('foodSearch').value='mercimek çorbası';editedLinkedAmount.get('foodSearch').events.input();
 editedLinkedAmount.get('quickMatches').children.find(button=>button.textContent.includes('Soup, lentil')).click();
 assert.equal(editedLinkedAmount.get('grams').value,'81',
   'grams that the user explicitly edited on this screen must remain available when switching foods');
 const duplicateNames=Array.from({length:42},(_,i)=>({...usdaSample,id:'usda-duplicate-'+i,name:'Rice, cooked'}));
 const requestedLate=duplicateNames.at(-1);
 const crowdedSearch=open('meal-builder.html','',{usda:duplicateNames});
 crowdedSearch.get('foodSearch').value='Rice, cooked';crowdedSearch.get('foodSearch').events.input();
 assert.ok(!pages['meal-builder.html'].includes('id="foodMatchPager"'),'no second paging control on a native food dropdown');
 assert.equal(crowdedSearch.get('food').children.length,43,'all 42 relevant foods fit one scrollable native selector');
 assert.ok(crowdedSearch.get('food').children.some(option=>option.value===requestedLate.id),'late catalog item is directly selectable');
 assert.ok(crowdedSearch.get('quickMatches').children.every(button=>button.textContent.includes('Rice, cooked')),'quick matches show first source-backed suggestions');
 crowdedSearch.get('food').value=requestedLate.id;crowdedSearch.get('grams').value='150';crowdedSearch.get('add').click();
 assert.match(crowdedSearch.get('total').textContent,/214\.5 kcal/,'second-page food keeps its source nutrition');
 crowdedSearch.get('foodSearch').value='Yumurta';crowdedSearch.get('foodSearch').events.input();
 assert.ok(crowdedSearch.get('food').children.length<=2,'new query replaces old search choices without retaining stale results');
 const deepLinkedLate=open('meal-builder.html','?foodId='+requestedLate.id+'&grams=150',{usda:duplicateNames});
 assert.ok(deepLinkedLate.get('food').children.some(option=>option.value===requestedLate.id),
   'deep-linked food must be present in the real 24-option select even if outside ranked page');
 assert.equal(deepLinkedLate.get('food').value,requestedLate.id);
 assert.equal(deepLinkedLate.get('grams').value,'150','deep link must keep a valid explicit quantity');
 deepLinkedLate.get('add').click();
 assert.match(deepLinkedLate.get('total').textContent,/214\.5 kcal/,'previously hidden deep-linked food must be directly addable with correct calories');
 assert.equal(portioned.get('food').value,usdaSample.id,'USDA deep link preselects official entry');
 assert.equal(portioned.get('portionRow').hidden,false,'official portion selector is visible');
 assert.equal(portioned.get('grams').value,'50','deep link portion sets correct gram amount');
 portioned.get('portionPreset').value='100';portioned.get('portionPreset').events.change();
 assert.equal(portioned.get('grams').value,'100','source portion updates grams');
 portioned.get('grams').value='73';portioned.get('grams').events.input();
 assert.equal(portioned.get('portionPreset').value,'','manual grams unselects portion preset');
 assert.equal(linked.get('food').value,food.id,'food catalog deep link must preselect a food');
 assert.equal(builder.get('food').value,'','food must start unselected');
 builder.get('add').click();
 assert.match(builder.get('message').textContent,/Yiyecek ve geçerli miktar seçin/,'empty food is not added');
 builder.get('foodSearch').value='YOGURT';builder.get('foodSearch').events.input();
 assert.ok(builder.get('food').children.some(option=>option.value===accented.id),'accent-insensitive search works on screen');
 assert.ok(builder.get('quickMatches').children.length>=1,'tap-ready search suggestions rendered');
 builder.get('quickMatches').children[0].click();
 assert.equal(builder.get('food').value,accented.id,'tapping suggestion selects food');
 assert.match(builder.get('foodSearchStatus').textContent,/seçildi/);
 builder.get('foodSearch').value='yumurta';builder.get('foodSearch').events.input();
 assert.ok(builder.get('quickMatches').children.some(button=>button.textContent.includes(egg.name)),'real catalog egg is offered as a quick result');
 assert.match(builder.get('quickMatches').children.find(button=>button.textContent.includes(egg.name)).textContent,/USDA/,'official egg provenance is visible');
 builder.get('foodSearch').value='2 adet yumurta';builder.get('foodSearch').events.input();
 assert.ok(builder.get('quickMatches').children.some(button=>button.textContent.includes(egg.name)),'serving phrase still finds egg');
 assert.match(builder.get('foodSearchStatus').textContent,/miktarı.*ayarla/i,'serving query must not silently apply the wrong grams');
 builder.get('foodSearch').value='1 büyük boy yumurta';builder.get('foodSearch').events.input();
 assert.ok(builder.get('quickMatches').children.some(button=>button.textContent.includes(egg.name)),'natural large-egg phrase finds source entry');
 assert.match(builder.get('foodSearchStatus').textContent,/miktarı.*ayarla/i,'natural portions never auto-apply grams');
 const oilBuilder=open('meal-builder.html','',{usda:[{id:'oil-test',name:'Olive oil',language:'en',kcal:884,protein:0,carbs:0,fat:100}]});
 oilBuilder.get('grams').value='100';
 oilBuilder.get('foodSearch').value='2 yemek kaşığı zeytinyağı';oilBuilder.get('foodSearch').events.input();
 assert.ok(oilBuilder.get('quickMatches').children.some(button=>button.textContent.includes('Olive oil')),'Turkish tablespoon phrase can select sourced oil');
 assert.match(oilBuilder.get('foodSearchStatus').textContent,/miktarı.*ayarla/i,'tablespoon quantity must remain an explicit user choice');
 oilBuilder.get('quickMatches').children.find(button=>button.textContent.includes('Olive oil')).click();
 assert.equal(oilBuilder.get('grams').value,'100','unverified spoon weight must never be silently guessed');
 builder.get('foodSearch').value='yumurta';builder.get('foodSearch').events.input();
 builder.get('quickMatches').children.find(button=>button.textContent.includes(egg.name)).click();
 assert.equal(builder.get('food').value,egg.id);
 builder.get('foodSearch').value='';builder.get('foodSearch').events.input();
 builder.get('grams').value='100';builder.get('gramsDown').click();assert.equal(builder.get('grams').value,'75');
 builder.get('gramsUp').click();assert.equal(builder.get('grams').value,'100');
 builder.get('grams').value='1';builder.get('gramsDown').click();assert.equal(builder.get('grams').value,'0.1','decrement clamps to minimum');
 builder.get('grams').value='9990';builder.get('gramsUp').click();assert.equal(builder.get('grams').value,'10000','increment clamps to maximum');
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
 // Exercise all four menu templates using actual shipped USDA records, not fake foods.
 const menuIds=[2707154,2707709,170457,172421,170287,171284,173757,2709784,2709215,2708489,2709224,173740,2708403,171998,169967,2709171,173420,2708357,2709283,2707598,171477,169141,170904];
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
