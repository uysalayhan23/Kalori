const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const journal=require('../journal-data.js');
const foodSearch=require('../food-search.js');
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
const egg=globalThis.KaloriFoodCatalog.foods.find(f=>f.name==='Yumurta, haşlanmış');
assert.ok(egg,'shipped food catalog must include boiled egg');
function open(name,query='',extra={}){
 const map=new Map(),get=id=>{if(!map.has(id))map.set(id,new Element());return map.get(id)};
 const doc={getElementById:get,createElement:()=>new Element()};
 const ctx={document:doc,localStorage:storage,KaloriJournal:journal,KaloriHealthRecords:health,KaloriFullBackup:backupModule,KaloriFoodSearch:foodSearch,KaloriFoodCatalog:{foods:[food,accented,egg]},KaloriPackagedFoods:extra.packaged||[],KaloriUSDAFoods:{foods:extra.usda||[]},KaloriFoodQuality:extra.quality||{warning:()=>null,blocksGrams:()=>false},
  Date,Math,Number,String,Map,Set,URLSearchParams,location:{search:query},Option:class{constructor(text,value){this.text=text;this.value=value}},
  confirm:()=>true,crypto:{randomUUID:()=> 'home-generated'},setTimeout:()=>{},console};
 ctx.globalThis=ctx;
 vm.runInNewContext(scripts[name],ctx,{timeout:2000});
 return {get,ctx};
}
(async()=>{
 const builder=open('meal-builder.html');
 const linked=open('meal-builder.html','?foodId='+food.id);
 const usdaSample={id:'usda-123',name:'Egg, whole, boiled or poached',category:'Eggs',source:'USDA FNDDS 2021-2023',kcal:143,protein:12.5,carbs:0.7,fat:10,portions:[{label:'1 large egg',grams:50},{label:'2 eggs',grams:100}]};
 const portioned=open('meal-builder.html','?foodId=usda-123&grams=50',{usda:[usdaSample]});
 const duplicateNames=Array.from({length:42},(_,i)=>({...usdaSample,id:'usda-duplicate-'+i,name:'Rice, cooked'}));
 const requestedLate=duplicateNames.at(-1);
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
 assert.ok(builder.get('quickMatches').children.some(button=>button.textContent.includes('Yumurta, haşlanmış')),'real catalog egg is offered as a quick result');
 builder.get('foodSearch').value='2 adet yumurta';builder.get('foodSearch').events.input();
 assert.ok(builder.get('quickMatches').children.some(button=>button.textContent.includes('Yumurta, haşlanmış')),'serving phrase still finds egg');
 assert.match(builder.get('foodSearchStatus').textContent,/miktarı.*ayarla/i,'serving query must not silently apply the wrong grams');
 builder.get('foodSearch').value='yumurta';builder.get('foodSearch').events.input();
 builder.get('quickMatches').children.find(button=>button.textContent.includes('Yumurta, haşlanmış')).click();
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
 assert.equal(journal.read(storage).water[date],1);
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
 const beverage={id:'liquid-test',name:'Meyve suyu, şişe',kcal:45,quantity:'500 ml',source:'Open Food Facts',category:'İçecekler'};
 const liquid=open('meal-builder.html','',{packaged:[beverage],quality:globalThis.KaloriFoodQuality});
 liquid.get('foodSearch').value='Meyve suyu';liquid.get('foodSearch').events.input();
 liquid.get('food').value=beverage.id;liquid.get('food').events.change();
 assert.match(liquid.get('amountLabel').textContent,/ml/);
 liquid.get('grams').value='250';liquid.get('add').click();
 assert.match(liquid.get('total').textContent,/Enerji bilgisi bilinmiyor/);
 liquid.get('day').value=date;liquid.get('time').value='15:00';liquid.get('save').click();
 const savedLiquid=journal.read(storage).entries.at(-1);
 assert.equal(savedLiquid.portion,'250 ml');
 assert.equal(savedLiquid.kcal,null,'unknown 100ml basis must not be treated as 100g kcal');
 const zeroDrink={id:'zero-liquid',name:'Şişe su',kcal:0,protein:0,carbs:0,fat:0,quantity:'500 ml',source:'Open Food Facts'};
 const zeroLiquid=open('meal-builder.html','',{packaged:[zeroDrink],quality:globalThis.KaloriFoodQuality});
 zeroLiquid.get('foodSearch').value='Şişe su';zeroLiquid.get('foodSearch').events.input();
 zeroLiquid.get('food').value=zeroDrink.id;zeroLiquid.get('food').events.change();
 assert.match(zeroLiquid.get('amountLabel').textContent,/ml/);
 zeroLiquid.get('grams').value='330';zeroLiquid.get('add').click();
 assert.match(zeroLiquid.get('total').textContent,/0\.0 kcal/,'safe zero-energy drink is not erased as unknown');
 zeroLiquid.get('day').value=date;zeroLiquid.get('time').value='15:30';zeroLiquid.get('save').click();
 const savedZero=journal.read(storage).entries.at(-1);
 assert.equal(savedZero.portion,'330 ml');assert.equal(savedZero.kcal,0,'0 kcal remains 0 for a liquid with consistent zero macros');
 backing.set('kalori_daily_plans_v1','{broken');
 const damagedPlans=open('meal-builder.html');damagedPlans.get('refresh').click();
 assert.equal(backing.get('kalori_daily_plans_v1'),'{broken','broken plan data must not be erased by refresh');
 assert.match(damagedPlans.get('planStatus').textContent,/okunamadı/);
 const validPlans=JSON.stringify({'2026-11-29':{version:0,lines:[]}});
 backing.set('kalori_daily_plans_v1',validPlans);
 backing.set('kalori_restore_pending_v1','pending');
 const busyPlans=open('meal-builder.html');busyPlans.get('refresh').click();
 assert.equal(backing.get('kalori_daily_plans_v1'),validPlans,'plan writes blocked during combined restore');
 backing.delete('kalori_restore_pending_v1');
 backing.set('kalori_daily_plans_v1',validPlans);
 const stalePlans=open('meal-builder.html');
 const latestPlans=JSON.stringify({'2026-11-29':{version:1,lines:[{meal:'Öğle',id:'food-test',grams:180}]}});
 backing.set('kalori_daily_plans_v1',latestPlans);
 stalePlans.get('refresh').click();
 assert.equal(backing.get('kalori_daily_plans_v1'),latestPlans,'stale menu must not discard another tab\'s newer plan');
 assert.match(stalePlans.get('planStatus').textContent,/değişti|yenile/);
 console.log('PASS: meal-builder selection/grams/save/quota, home delete, history reload, JSON restore, shared storage.');
})().catch(e=>{console.error(e);process.exitCode=1});
