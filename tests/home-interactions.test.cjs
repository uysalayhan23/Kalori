const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const journal=require('../journal-data.js');
const health=require('../health-records.js');
const backup=require('../full-backup.js');
const foodSearch=require('../food-search.js');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
assert.ok(scripts.length>=1);
const main=scripts.find(s=>s.includes('KaloriJournal.read(localStorage)'));
assert.ok(main,'main script not found');
class El{
 constructor(){this.value='';this.textContent='';this.children=[];this.events={};this.files=[];this.style={};this.attributes={};this.focused=false;}
 addEventListener(k,fn){this.events[k]=fn}
 click(){if(this.events.click)return this.events.click({preventDefault(){}})}
 submit(){if(this.events.submit)return this.events.submit({preventDefault(){}})}
 replaceChildren(...x){this.children=x}
 append(...x){this.children.push(...x)}
 get childNodes(){return this.children}
 setAttribute(name,value){this.attributes[name]=value}
 focus(){this.focused=true}
 reset(){}
}
async function scenario(failWrite=false,initial=null,restoreFile=null,confirmResult=true){
 const els=new Map(),backing=new Map();
 if(initial!==null)backing.set(journal.KEY,JSON.stringify(initial));
 const get=id=>{if(!els.has(id))els.set(id,new El());return els.get(id)};
 const store={getItem:k=>backing.get(k)??null,setItem(k,v){if(failWrite)throw Error('quota');backing.set(k,v)},removeItem:k=>backing.delete(k)};
 const document={getElementById:get,createElement:()=>new El()};
 const windowEvents={};
 const context={KaloriJournal:journal,KaloriFoodSearch:foodSearch,KaloriHealthRecords:health,KaloriFullBackup:backup,localStorage:store,document,console,Date,Math,Number,String,Map,Set,
  addEventListener:(type,handler)=>{windowEvents[type]=handler},
  confirm:()=>confirmResult,crypto:{randomUUID:()=> 'browser-test-'+Math.random()},navigator:{},location:{protocol:'file:'},
  Blob:class{},URL:{createObjectURL:()=>'',revokeObjectURL(){}},setTimeout:()=>{}};
 context.globalThis=context;
 vm.runInNewContext(main,context,{timeout:1500});
 get('day').value='2026-10-12';get('food').value='Sandviç';get('meal').value='Öğle';get('mealTime').value='12:00';
 get('portion').value='1 porsiyon';
 await get('foodForm').submit();
 return {get,backing,store,context,windowEvents};
}
(async()=>{
 assert.match(html,/src="food-search.js"/,'daily journal includes source-only USDA display formatter');
 assert.match(html,/id="entries"[^>]*role="list"[^>]*aria-label="[^"]+"/,'daily records expose a named screen-reader list');
 require('../usda-foods.js');
 const lentil=globalThis.KaloriUSDAFoods.foods.find(f=>f.name==='Soup, lentil');
 const usdaEntry={id:'usda-entry',day:'2026-10-12',time:'07:15',meal:'Kahvaltı',food:lentil.name,foodId:lentil.id,source:lentil.source,portion:'185 g',kcal:72.55,protein:4.35};
 const savedMeals={entries:[usdaEntry],water:{'2023-11-12':2}};
 const translated=await scenario(false,savedMeals);
 const row=translated.get('entries').children.find(child=>child.children?.[0]?.children?.[0]?.textContent?.includes('Mercimek'));
 assert.ok(row,'a sourced USDA food is translated for the saved daily journal');
 assert.equal(row.attributes.role,'listitem','each daily food entry is a screen-reader list item');
 assert.match(row.children[0].children[0].textContent,/Mercimek çorbası.*Soup, lentil/);
 assert.match(row.children[1].attributes['aria-label'],/Mercimek çorbası.*Soup, lentil.*kaydını sil/,'accessible delete button identifies the localized food without ambiguity');
 const persistedBeforeRedraw=translated.backing.get(journal.KEY);
 translated.get('day').events.change();
 assert.equal(translated.backing.get(journal.KEY),persistedBeforeRedraw,'repeated daily journal rendering cannot alter any existing stored bytes');
 assert.equal(journal.read(translated.store).entries[0].food,'Soup, lentil','existing journal raw food name must not change');
 assert.deepEqual(journal.read(translated.store).water,{'2023-11-12':2},'old water data is preserved during journal view');
 // Valid historical diary JSON need not contain a string in every optional
 // time field. A non-string legacy time must not crash the entire home screen
 // while sorting another record; its raw value must remain untouched.
 const historicalTimes=await scenario(false,{entries:[
  {id:'new-time',day:'2026-10-12',food:'Yeni kayıt',time:'10:30',kcal:70},
  {id:'old-time',day:'2026-10-12',food:'Eski kayıt',time:930,kcal:45}
 ],water:{}});
 assert.equal(historicalTimes.get('count').textContent,3,
  'a legacy non-string time cannot prevent current meal records from rendering');
 assert.ok(historicalTimes.get('entries').children.some(row=>
  row.children?.[0]?.children?.[0]?.textContent==='Eski kayıt'),
  'the historical meal remains visible when its time is unusable');
 const oldRow=historicalTimes.get('entries').children.find(row=>
  row.children?.[0]?.children?.[0]?.textContent==='Eski kayıt');
 assert.match(oldRow.children[0].children[1].textContent,/Saat belirtilmemiş/,
  'invalid legacy time is explicitly unknown, not invented as 09:30');
 const oldHistory=historicalTimes.get('history').children.find(row=>row.textContent.includes('2026-10-12'));
 assert.doesNotMatch(oldHistory.textContent,/930/,
  'the compact history cannot pass a numeric legacy time off as a clock');
 assert.equal(journal.read(historicalTimes.store).entries.find(e=>e.id==='old-time').time,930,
  'viewing a historical time must not silently rewrite stored user data');
 // A storage implementation can persist an update, then throw. The home
 // screen must read back the exact bytes before telling users to retry,
 // otherwise retrying a 250 ml tap silently double-counts the same water.
 const writeThenThrow=await scenario();
 writeThenThrow.store.setItem=(key,value)=>{writeThenThrow.backing.set(key,value);throw Error('write completed but callback failed')};
 writeThenThrow.get('waterAdd').click();
 assert.deepEqual(journal.waterSummary(journal.read(writeThenThrow.store),'2026-10-12').ml,250,
  'the first water serving really persisted even though storage threw');
 assert.equal(writeThenThrow.get('water').textContent,'250 ml',
  'the app must acknowledge an exactly verified water write instead of inviting duplicate retry');
 assert.match(writeThenThrow.get('feedback').textContent,/Su eklendi/,
  'a verified post-write exception must not be shown as a failed water save');
 const foreignWrite=await scenario();
 foreignWrite.store.setItem=(key,value)=>{
  const combined=journal.add(JSON.parse(value),{
   id:'foreign-after-write',day:'2026-10-12',food:'Başka sekmenin öğünü'
  });
  foreignWrite.backing.set(key,JSON.stringify(combined));
  throw Error('newer tab wrote after water was saved');
 };
 foreignWrite.get('waterAdd').click();
 assert.equal(foreignWrite.get('water').textContent,'0 ml',
  'the app cannot acknowledge a post-write result subsequently replaced by another tab');
 assert.ok(journal.read(foreignWrite.store).entries.some(e=>e.id==='foreign-after-write'),
  'the newer writer must not be rolled back in response to an uncertain write');
 const pendingAfterWrite=await scenario();
 pendingAfterWrite.store.setItem=(key,value)=>{
  pendingAfterWrite.backing.set(key,value);
  pendingAfterWrite.backing.set(backup.TRANSACTION_KEY,'{"inProgress":true}');
  throw Error('restore started after water was written');
 };
 pendingAfterWrite.get('waterAdd').click();
 assert.equal(pendingAfterWrite.get('water').textContent,'0 ml',
  'a matching journal readback is not success when v3 restoration is pending');
 assert.ok(pendingAfterWrite.backing.has(backup.TRANSACTION_KEY),
  'a conflicting restore marker must be left intact for recovery');
 // The compact seven-day history must not present a sum of only some known
 // meals as the complete day's energy when another meal has unknown kcal.
 const historyLine=translated.get('history').children.find(child=>child.textContent.includes('2026-10-12'));
 assert.ok(historyLine,'the saved day appears in the compact history');
 assert.match(historyLine.textContent,/kısmi|bilinmeyen/i,
  'history should visibly distinguish a partial known-kcal subtotal from a complete 0/known energy total');
 const zeroHistory=await scenario(false,{entries:[{id:'zero-meal',day:'2026-10-12',food:'Su',kcal:0}],water:{}});
 const zeroMeals=journal.read(zeroHistory.store);
 zeroMeals.entries=zeroMeals.entries.map(e=>({...e,kcal:0}));
 journal.write(zeroHistory.store,zeroMeals);
 zeroHistory.windowEvents.storage({key:journal.KEY});
 const zeroLine=zeroHistory.get('history').children.find(child=>child.textContent.includes('2026-10-12'));
 assert.match(zeroLine.textContent,/0 kcal kayıtlı/,'a sourced or manually entered real zero remains a known zero');
 assert.doesNotMatch(zeroLine.textContent,/kısmi|bilinmeyen/i,
  'a fully known zero day must not be mistaken for missing information');
 const s=await scenario();
 s.get('day').value='2024-03-01';s.get('prevDay').click();assert.equal(s.get('day').value,'2024-02-29','previous day handles leap years');
 s.get('nextDay').click();assert.equal(s.get('day').value,'2024-03-01','next day handles month boundaries');
 s.get('todayDay').click();assert.notEqual(s.get('day').value,'2024-03-01','today button returns to current date');
 s.get('day').value='2026-10-12';s.get('day').events.change();
 assert.equal(journal.read(s.store).entries.length,1,'meal persisted');
 assert.equal(s.get('count').textContent,1,'meal shown');
 const snapshot=s.backing.get(journal.KEY);
 s.store.setItem=()=>{throw Error('quota')};
 s.get('waterAdd').click();
 assert.equal(s.backing.get(journal.KEY),snapshot,'failed water write must preserve disk');
 assert.equal(s.get('water').textContent,'0 ml','failed water write must preserve UI');
 assert.match(s.get('feedback').textContent,/saklanamadı/);
 s.get('entries').children[0].children[1].click();
 assert.equal(s.get('count').textContent,1,'failed deletion must preserve UI');
 assert.equal(s.backing.get(journal.KEY),snapshot,'failed deletion must preserve disk');
 assert.equal(s.get('entries').focused,false,'failed deletion must leave focus on the active control');
 s.store.setItem=(k,v)=>s.backing.set(k,v);
 s.get('waterAdd').click();assert.equal(s.get('water').textContent,'250 ml');
 assert.deepEqual(journal.read(s.store).waterServings['2026-10-12'],[250]);
 s.get('waterAdd500').click();assert.equal(s.get('water').textContent,'750 ml','500 ml quick add updates day total');
 assert.match(s.get('waterWeekTotal').textContent,/750 ml/,'weekly headline shows measured total');
 assert.equal(s.get('waterWeekOldGlasses').textContent,'','no fabricated legacy note when there are no old glasses');
 assert.equal(s.get('waterWeekDays').children.length,7,'water history stays at seven compact rows');
 assert.match(s.get('feedback').textContent,/Su eklendi/,'water success must be visible');
 s.get('waterRemove').click();assert.equal(s.get('water').textContent,'250 ml','undo removes only last 500 ml');
 s.get('day').value='2026-10-13';s.get('day').events.change();
 assert.equal(s.get('water').textContent,'0 ml','switching day displays the selected day only');
 assert.equal(s.get('waterWeekDays').children.length,7,'changing the selected day rebuilds seven-day history');
 assert.equal(s.get('waterRemove').disabled,true,'empty-day undo is disabled');
 s.get('day').value='2026-10-12';s.get('day').events.change();
 assert.equal(s.get('water').textContent,'250 ml','returning to day retains logged milliliters');
 s.get('waterRemove').click();assert.equal(s.get('water').textContent,'0 ml');
 const oldWater=await scenario(false,{entries:[],water:{'2026-10-12':2}});
 assert.equal(oldWater.get('water').textContent,'2 bardak','old glass counts remain readable without conversion');
 assert.match(oldWater.get('waterLegacyNote').textContent,/2 bardak/);
 oldWater.get('waterAdd500').click();
 assert.equal(oldWater.get('water').textContent,'500 ml','new milliliters remain separate from old glasses');
 assert.match(oldWater.get('waterLegacyNote').textContent,/2 bardak/,'legacy count is still visible');
 assert.match(oldWater.get('waterWeekTotal').textContent,/500 ml/);
 assert.match(oldWater.get('waterWeekOldGlasses').textContent,/2 bardak/,'legacy glass count is visible without expanding details');
 assert.match(oldWater.get('waterWeekLegacy').textContent,/2 bardak/,'old glasses appear separately in the weekly summary');
 assert.equal(journal.read(oldWater.store).water['2026-10-12'],2);
 oldWater.get('day').value='2026-10-18';oldWater.get('day').events.change();
 assert.match(oldWater.get('waterWeekTotal').textContent,/500 ml/,'another day within the same Monday-Sunday week retains weekly measured total');
 oldWater.get('day').value='2026-10-19';oldWater.get('day').events.change();
 assert.match(oldWater.get('waterWeekTotal').textContent,/0 ml/,'the next week never includes last week\'s water');
 assert.equal(oldWater.get('waterWeekOldGlasses').textContent,'','old glasses from another week must not appear');
 s.get('entries').children[0].children[1].click();
 assert.equal(s.get('count').textContent,0,'successful deletion reflected');
 assert.equal(journal.read(s.store).entries.length,0,'successful deletion persisted');
 assert.equal(s.get('entries').focused,true,
   'deleting a focused meal must return keyboard/screen-reader focus to the named journal list');
 const canceled=await scenario(false,{entries:[{id:'protected',day:'2026-10-12',food:'Korunan öğün'}],water:{}},null,false);
 canceled.get('entries').children[0].children[1].click();
 assert.equal(journal.read(canceled.store).entries.length,2,'canceled delete preserves entries including new meal');
 assert.equal(canceled.get('entries').focused,false,'canceled deletion must not move keyboard focus');
 const blocked=await scenario(true);
 assert.equal(blocked.get('count').textContent,0,'failed meal save must preserve UI');
 assert.equal(blocked.backing.has(journal.KEY),false,'failed meal save must not write');
 assert.match(blocked.get('feedback').textContent,/saklanamadı/);
 const before=JSON.stringify({entries:[{id:'existing',day:'2026-10-12',food:'Eski kayıt'}],water:{}});
 const restored=await scenario(false,JSON.parse(before));
 const restoreBaseline=restored.backing.get(journal.KEY);
 restored.get('restoreFile').files=[{size:12,text:async()=>'{not json'}];
 await restored.get('restore').click();
 assert.equal(restored.backing.get(journal.KEY),restoreBaseline);
 assert.match(restored.get('feedback').textContent,/korundu/);
 restored.get('restoreFile').files=[{size:12,text:async()=>JSON.stringify({entries:[],water:{}})}];
 await restored.get('restore').click();
 assert.equal(journal.read(restored.store).entries.length,0,'valid restore persisted');
 assert.match(restored.get('feedback').textContent,/Yedek geri yüklendi/);
 const failedRestore=await scenario(false,JSON.parse(before));
 const previous=failedRestore.backing.get(journal.KEY);
 failedRestore.store.setItem=()=>{throw Error('quota')};
 failedRestore.get('restoreFile').files=[{size:12,text:async()=>JSON.stringify({entries:[],water:{}})}];
 await failedRestore.get('restore').click();
 assert.equal(failedRestore.backing.get(journal.KEY),previous,'failed restore preserves disk');
 assert.equal(failedRestore.get('count').textContent,2,'failed restore preserves UI'); // one existing plus scenario meal
 assert.match(failedRestore.get('feedback').textContent,/korundu/);
 const tabs=await scenario(false);
 const date='2026-10-12';
 const second=journal.add(journal.read(tabs.store),{id:'tab-2',day:date,food:'Diğer sekme'});
 journal.write(tabs.store,second);
 tabs.windowEvents.storage({key:journal.KEY});
 assert.equal(tabs.get('count').textContent,2,'storage event refreshes visible journal');
 assert.match(tabs.get('feedback').textContent,/başka bir sekmede güncellendi/);
 tabs.store.getItem=()=>{throw Error('read blocked')};
 tabs.windowEvents.storage({key:journal.KEY});
 assert.match(tabs.get('feedback').textContent,/okunamadı/);
 tabs.get('waterAdd').click();
 assert.match(tabs.get('feedback').textContent,/önce yedekleyin/);
 // Another tab can write after the home page reads the shared journal but
 // before its quick water, meal or delete action commits. Its newer meal must
 // never disappear behind the older in-memory snapshot.
 const competing=await scenario(false);
 const otherTab=journal.add(journal.read(competing.store),{
  id:'other-tab-meal',day:'2026-10-12',food:'Başka sekmenin yeni öğünü',kcal:120
 });
 const otherRaw=JSON.stringify(otherTab);
 const originalRead=competing.store.getItem.bind(competing.store);
 let changedAfterRead=false;
 competing.store.getItem=key=>{
  const raw=originalRead(key);
  if(key===journal.KEY&&!changedAfterRead){changedAfterRead=true;competing.backing.set(key,otherRaw)}
  return raw;
 };
 competing.get('waterAdd').click();
 assert.equal(competing.backing.get(journal.KEY),otherRaw,
  'home quick water add must not overwrite a newer meal written by another tab after journal read');
 assert.equal(competing.get('water').textContent,'0 ml',
  'a rejected concurrent water update must not pretend that water was saved');
 assert.match(competing.get('feedback').textContent,/başka sekmede|değişti|yenile/i,
  'home screen should explain concurrent record changes and the safe retry');
 // A stale tab must not delete an edited meal it has never rendered. This
 // can occur between the other tab's write and the storage event arriving.
 const staleMeal=await scenario(false,{entries:[{id:'same-meal',day:date,food:'Önceki öğün',kcal:120}],water:{}});
 const editedMeal=journal.read(staleMeal.store);
 editedMeal.entries[0]={...editedMeal.entries[0],food:'Yeni düzenlenen öğün',kcal:220};
 journal.write(staleMeal.store,editedMeal);
 const editedRaw=staleMeal.backing.get(journal.KEY);
 staleMeal.get('entries').children[0].children[1].click();
 assert.equal(staleMeal.backing.get(journal.KEY),editedRaw,
  'deleting the stale displayed meal must not remove a concurrently edited version of the same ID');
 assert.match(staleMeal.get('feedback').textContent,/değişti|yenile/i,
  'a stale meal deletion needs a clear refresh prompt');
 // The last water serving is also a destructive undo: do not remove water
 // newly added in another tab before the daily total is refreshed.
 const staleWater=await scenario(false,{entries:[],water:{},waterServings:{[date]:[250]}});
 const newerWater=journal.addWaterMl(journal.read(staleWater.store),date,500);
 journal.write(staleWater.store,newerWater);
 const waterRaw=staleWater.backing.get(journal.KEY);
 staleWater.get('waterRemove').click();
 assert.equal(staleWater.backing.get(journal.KEY),waterRaw,
  'undo must not remove a new serving unseen in this tab');
 assert.match(staleWater.get('feedback').textContent,/değişti|yenile/i,
  'stale water undo prompts the user to review the new daily amount');
 const staleGlasses=await scenario(false,{entries:[],water:{[date]:2}});
 const updatedGlasses=journal.water(journal.read(staleGlasses.store),date,1);
 journal.write(staleGlasses.store,updatedGlasses);
 const glassesRaw=staleGlasses.backing.get(journal.KEY);
 staleGlasses.get('waterRemove').click();
 assert.equal(staleGlasses.backing.get(journal.KEY),glassesRaw,
  'old glass undo must not remove an unseen new legacy glass count');
 const otherDay=await scenario(false,{entries:[],water:{},waterServings:{[date]:[250]}});
 const independent=journal.addWaterMl(journal.read(otherDay.store),'2026-10-13',500);
 journal.write(otherDay.store,independent);
 otherDay.get('waterRemove').click();
 assert.equal(journal.waterSummary(journal.read(otherDay.store),date).ml,0,
  'new servings on other days do not block undo of the selected day');
 assert.equal(journal.waterSummary(journal.read(otherDay.store),'2026-10-13').ml,500,
  'selected-day undo preserves water created on another day');
 // Clearing the entire diary is destructive across all dates, not just the
 // visible page. New entries or water saved in a second tab before its
 // storage event arrives must never be silently erased by this old screen.
 const staleClear=await scenario(false,{entries:[],water:{}});
 const newAcrossTabs=journal.addWaterMl(journal.add(journal.read(staleClear.store),{
  id:'new-other-tab-meal',day:'2026-10-13',food:'Başka sekmenin yeni öğünü',kcal:195
 }),'2026-10-13',500);
 journal.write(staleClear.store,newAcrossTabs);
 const clearRaw=staleClear.backing.get(journal.KEY);
 staleClear.get('clear').click();
 assert.equal(staleClear.backing.get(journal.KEY),clearRaw,
  'an old screen must not clear a meal and water newly saved in another tab');
 assert.match(staleClear.get('feedback').textContent,/değişti|yenile/i,
  'destructive clear on stale data must explicitly ask for refreshing');
 const deliberateClear=await scenario(false,{
  entries:[{id:'to-clear',day:'2026-10-12',food:'Bilerek silinen öğün',kcal:85}],
  water:{'2026-10-12':2},waterServings:{'2026-10-12':[250]}
 });
 deliberateClear.get('clear').click();
 assert.equal(journal.read(deliberateClear.store).entries.length,0,
  'confirmed clear still removes visible meals when the snapshot is current');
 assert.equal(journal.waterSummary(journal.read(deliberateClear.store),'2026-10-12').ml,0,
  'confirmed clear still removes current ml water');
 assert.equal(journal.waterSummary(journal.read(deliberateClear.store),'2026-10-12').legacyGlasses,0,
  'confirmed clear still removes current legacy glass counts');
 const racing=await scenario(false);
 let resolveFile;
 const deferred=new Promise(resolve=>{resolveFile=resolve});
 racing.get('restoreFile').files=[{size:100,text:()=>deferred}];
 const pendingRestore=racing.get('restore').click();
 const concurrent=journal.add(journal.read(racing.store),{id:'concurrent',day:'2026-10-12',food:'Eşzamanlı kayıt'});
 journal.write(racing.store,concurrent);
 const afterConcurrent=racing.backing.get(journal.KEY);
 resolveFile(JSON.stringify({entries:[],water:{}}));
 await pendingRestore;
 assert.equal(racing.backing.get(journal.KEY),afterConcurrent,'restore race must preserve newer record');
 assert.match(racing.get('feedback').textContent,/kayıtlar değişti/);
 console.log('PASS: UI meal add/delete, water, invalid/valid/failed restore and quota consistency.');
})().catch(e=>{console.error(e);process.exitCode=1});
