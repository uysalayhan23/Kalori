const assert=require('node:assert/strict');
const journal=require('../journal-data.js');
require('../health-records.js');
const fullBackup=require('../full-backup.js');
function storage(initial=null,failWrite=false){let value=initial;return {getItem(k){return k===journal.KEY?value:null},setItem(k,v){assert.equal(k,journal.KEY);if(failWrite)throw Error('quota');value=v},snapshot(){return value}}}
const day='2026-10-12',entry={id:'e1',day,food:'Peynirli sandviç',kcal:250,protein:null,carbs:20,fat:10};
const disk=storage();
let data=journal.read(disk);
assert.deepEqual(data,{entries:[],water:{}});
data=journal.add(data,entry);
journal.write(disk,data);
assert.equal(journal.read(disk).entries[0].food,'Peynirli sandviç');
// A partial v3 restore can leave the journal section already replaced while
// the other five personal sections still carry their old values. Unlike the
// home page, the history page reads KaloriJournal directly without first
// recovering the write-ahead marker. It must not present this uncommitted
// interim meal as the user's finalized diary.
const pendingRaw=JSON.stringify({entries:[{...entry,id:'uncommitted-restore'}],water:{}});
const pendingStorage={getItem(key){return key==='kalori_restore_pending_v1'?'{"version":1,"keys":["journal"]}':key===journal.KEY?pendingRaw:null}};
assert.throws(()=>journal.read(pendingStorage),/restore pending/i,
 'a direct journal reader must not expose uncommitted data during a v3 restore');
assert.equal(pendingStorage.getItem(journal.KEY),pendingRaw,
 'fail-closed journal reads must never rewrite or delete the pending personal snapshot');
let markerCheck=0;
const markerDuringRead={getItem(key){
 if(key==='kalori_restore_pending_v1')return ++markerCheck===1?null:'concurrent-restore';
 return key===journal.KEY?pendingRaw:null;
}};
assert.throws(()=>journal.read(markerDuringRead),/restore pending/i,
 'a transaction begun between the first marker check and reading the journal must still hide partial data');
data=journal.water(data,day,1);
journal.write(disk,data);
assert.equal(journal.read(disk).water[day],1);
data=journal.water(data,day,-1);
assert.equal(data.water[day],0);
data=journal.remove(data,'e1');
journal.write(disk,data);
assert.equal(journal.read(disk).entries.length,0);
const corrupted=storage('{"entries":');
assert.throws(()=>journal.read(corrupted),SyntaxError);
assert.equal(corrupted.snapshot(),'{"entries":');
const missingWater=storage('{"entries":[]}');
assert.throws(()=>journal.read(missingWater),/invalid/);
const refusal=storage(JSON.stringify({entries:[],water:{}}),true);
const previous=refusal.snapshot();
assert.throws(()=>journal.write(refusal,journal.add({entries:[],water:{}},entry)),/quota/);
assert.equal(refusal.snapshot(),previous);
// A WebStorage implementation can durably set bytes and still throw. Without
// an exact readback, UI callers may ask users to retry an already saved meal,
// adding duplicate meals or water events. The common writer owns this guard.
const savedAfterThrow={entries:[entry],water:{},waterServings:{[day]:[250]}};
let committedRaw=null;
const committedThenThrow={
 getItem:key=>key===journal.KEY?committedRaw:null,
 setItem(key,value){assert.equal(key,journal.KEY);committedRaw=value;throw Error('provider reported failure after commit')}
};
assert.doesNotThrow(()=>journal.write(committedThenThrow,savedAfterThrow),
 'exact persisted journal bytes without restore marker must be recognized after write-then-throw');
assert.deepEqual(journal.read(committedThenThrow),savedAfterThrow,'committed meal and ml serving are readable exactly once');
const externalAfterThrow=JSON.stringify({entries:[{...entry,id:'external-after-throw'}],water:{}});
let replacedAfterThrow=null;
const replacedThenThrow={
 getItem:key=>key===journal.KEY?replacedAfterThrow:null,
 setItem(key,value){replacedAfterThrow=value;replacedAfterThrow=externalAfterThrow;throw Error('provider write failed')}
};
assert.throws(()=>journal.write(replacedThenThrow,savedAfterThrow),/failed|STALE_ACTION/i,
 'another tab replacing the just-written bytes must not be acknowledged after an exception');
assert.equal(replacedAfterThrow,externalAfterThrow,'the shared writer must not roll back a competing journal');
let markerAfterThrow=null,markedRaw=null;
const markedThenThrow={
 getItem:key=>key==='kalori_restore_pending_v1'?markerAfterThrow:key===journal.KEY?markedRaw:null,
 setItem(key,value){markedRaw=value;markerAfterThrow='other-restore';throw Error('provider write failed')}
};
assert.throws(()=>journal.write(markedThenThrow,savedAfterThrow),/failed|STALE_ACTION/i,
 'v3 restore marker acquired during a write-then-throw must keep the result uncertain');
assert.equal(markerAfterThrow,'other-restore','shared writer must never clear someone else\'s recovery marker');
// A tab or restore can race the synchronous storage call. The shared writer
// must never report success for a journal snapshot it no longer owns.
const otherEntry={...entry,id:'other-tab',food:'Başka sekmede kaydedilen öğün'};
const newerJournal=JSON.stringify({entries:[otherEntry],water:{}});
let racingRaw=JSON.stringify({entries:[],water:{}});
const racingStorage={
 getItem(key){return key===journal.KEY?racingRaw:null},
 setItem(key,value){assert.equal(key,journal.KEY);racingRaw=value;racingRaw=newerJournal}
};
assert.throws(()=>journal.write(racingStorage,{entries:[entry],water:{}}),/STALE_ACTION/,
 'a competing edit after setItem must not be announced as a saved meal');
assert.equal(racingRaw,newerJournal,'do not roll back or erase the other tab\'s meal');
let restoreActive=false,restoreRaw=null;
const restoreDuringWrite={
 getItem(key){return key==='kalori_restore_pending_v1'?(restoreActive?'pending':null):key===journal.KEY?restoreRaw:null},
 setItem(key,value){assert.equal(key,journal.KEY);restoreRaw=value;restoreActive=true}
};
assert.throws(()=>journal.write(restoreDuringWrite,{entries:[entry],water:{}}),/STALE_ACTION/,
 'restore marker appearing during setItem must not be a successful journal save');
const badBackup={entries:[{...entry,kcal:-5}],water:{}};
assert.equal(journal.valid(badBackup),false);
assert.equal(journal.valid({entries:[entry,entry],water:{}}),false);
assert.equal(journal.valid({entries:[entry],water:{[day]:1}}),true);
// Older water numbers represent whole presses of the glass button, not ml.
// A fractional count cannot be reconstructed as a truthful historical event;
// never import it as a valid diary or silently round it to a whole glass.
for(const fractionalCount of [0.5,1.25,999.5]){
 const raw=JSON.stringify({entries:[],water:{[day]:fractionalCount}});
 const original=storage(raw);
 assert.equal(journal.valid(JSON.parse(raw)),false,
  'fractional old glass count must be rejected without inventing a serving');
 assert.throws(()=>journal.read(original),/journal invalid/i,
  'corrupt original history must remain untouched for recovery');
 assert.equal(original.snapshot(),raw,'validation must not rewrite a damaged historic glass count');
}
// Regex-only dates previously accepted impossible days. Once imported, those
// records hide from real calendar navigation and corrupt v3 history semantics.
for(const invalidDay of ['2026-02-30','2025-02-29','2026-04-31','2026-13-01','2026-00-15']){
 assert.equal(journal.valid({entries:[{...entry,day:invalidDay}],water:{}}),false,
  'an impossible meal day must never enter the journal: '+invalidDay);
 assert.equal(journal.valid({entries:[],water:{[invalidDay]:2}}),false,
  'an impossible legacy glass day must never enter a v3 backup: '+invalidDay);
 assert.equal(journal.valid({entries:[],water:{},waterServings:{[invalidDay]:[250]}}),false,
  'an impossible measured-water day must never enter a v3 backup: '+invalidDay);
 assert.throws(()=>journal.addWaterMl({entries:[],water:{}},invalidDay,250),/invalid/i,
  'quick-add must reject an impossible calendar day: '+invalidDay);
}
assert.equal(journal.valid({entries:[{...entry,day:'2024-02-29'}],water:{'2024-02-29':1}}),true,
 'real leap days must remain compatible with historical data');
const restored=storage(JSON.stringify({entries:[],water:{}}));
journal.write(restored,{entries:[entry],water:{[day]:2}});
assert.equal(journal.read(restored).entries.length,1);
assert.equal(journal.read(restored).water[day],2);
const legacyState={entries:[],water:{[day]:2}};
assert.equal(journal.waterSummary(legacyState,day).ml,0,'legacy glasses must not be guessed as milliliters');
assert.equal(journal.waterSummary(legacyState,day).legacyGlasses,2);
const with250=journal.addWaterMl(legacyState,day,250);
const with750=journal.addWaterMl(with250,day,500);
assert.deepEqual(with750.waterServings[day],[250,500]);
assert.equal(with750.water[day],2,'new ml records must preserve old glass counts');
assert.equal(journal.waterSummary(with750,day).ml,750);
assert.equal(journal.waterSummary(with750,'2026-10-13').ml,0,'daily water totals must be date-specific');
journal.write(restored,with750);
assert.equal(journal.waterSummary(journal.read(restored),day).ml,750,'ml data survives app reload');
const weekSource={entries:[],water:{'2026-11-23':2,'2026-11-25':1},waterServings:{
  '2026-11-23':[250],'2026-11-24':[500,500],'2026-11-29':[250]
}};
const weekOriginal=JSON.stringify(weekSource);
const week=journal.waterWeek(weekSource,'2026-11-29');
assert.equal(week.start,'2026-11-23','Turkish week starts on Monday');
assert.equal(week.end,'2026-11-29','Turkish week ends Sunday');
assert.equal(week.days.length,7,'weekly history always has exactly seven days');
assert.equal(week.mlTotal,1500,'sum only verified milliliters');
assert.equal(week.legacyGlassesTotal,3,'legacy glasses must stay separate in weekly history');
assert.equal(week.days[0].ml,250);assert.equal(week.days[0].legacyGlasses,2);
assert.equal(week.days[6].ml,250,'Sunday measurement included');
assert.equal(week.days[5].ml,0,'missing Saturday must not inherit another day');
assert.equal(JSON.stringify(weekSource),weekOriginal,'history calculation must not alter backed-up data');
const yearBoundary=journal.waterWeek({entries:[],water:{}},'2026-01-01');
assert.equal(yearBoundary.start,'2025-12-29','weekly history spans year boundary safely');
assert.equal(yearBoundary.end,'2026-01-04');
assert.equal(yearBoundary.mlTotal,0);
assert.equal(journal.waterWeek(weekSource,'2026-02-30'),null,'invalid calendar dates cannot produce a fabricated weekly history');
const undo500=journal.undoWater(with750,day);
assert.deepEqual(undo500.waterServings[day],[250],'undo removes most recent ml serving, not an old glass');
assert.equal(undo500.water[day],2);
const undo250=journal.undoWater(undo500,day);
assert.equal(journal.waterSummary(undo250,day).ml,0);
const undoOld=journal.undoWater(undo250,day);
assert.equal(undoOld.water[day],1,'when no new serving exists undo can remove an old glass');
assert.equal(journal.undoWater({entries:[],water:{}},day).water[day]||0,0,'undo never creates negative amounts');
for(const invalid of [0,-250,250.5,5001,NaN])assert.throws(()=>journal.addWaterMl(legacyState,day,invalid),/invalid|geçersiz/i);
for(const invalid of [null,[],{[day]:[-1]},{[day]:[1.25]},{[day]:[6000]},{notADate:[250]},{[day]:Array(1001).fill(250)}]){
 assert.equal(journal.valid({...legacyState,waterServings:invalid}),false,'invalid new ml log must fail closed');
}
// Android captures six legacy page origins. A JSON object can parse without
// satisfying the v3 schema: accepting it as a successful migration strands
// its profile/menu data in HTTPS storage and blocks every future full backup.
const originPages=['index.html','meal-builder.html','foods.html','history.html','profile.html','barcode.html'];
const origins=Object.fromEntries(originPages.map(page=>[page,{}]));
const profileKey='kalori_profile_v1',plansKey='kalori_daily_plans_v1';
const profileGood={nickname:'Ayhan',measurements:[]};
const plansGood={'2026-11-30':{version:0,lines:[]}};
const intact={...origins,'profile.html':{[profileKey]:JSON.stringify(profileGood)},
  'meal-builder.html':{[plansKey]:JSON.stringify(plansGood)}};
const imported=journal.mergeLegacySnapshots(intact,{strict:true});
// Each captured legacy page is a complete personal-food library. V3 rejects
// duplicate IDs within one library, but checking validFoods([item]) separately
// misses that corruption and migration silently deduplicates or invents a
// ~legacy ID, then wrongly certifies the file:// origin as safely migrated.
const duplicateSourceFoodA={id:'same-custom-id',name:'Ev çorbası',kcal:148};
const duplicateSourceFoodB={id:'same-custom-id',name:'Ev pilavı',kcal:219};
for(const items of [
 [duplicateSourceFoodA,duplicateSourceFoodA],
 [duplicateSourceFoodA,duplicateSourceFoodB]
]){
 assert.equal(fullBackup.validFoods(items),false,
  'a complete personal library with repeated IDs is not valid v3 data');
 const duplicateOrigins={...origins,
  'foods.html':{kalori_food_library_v1:JSON.stringify(items)}};
 const unchanged=JSON.stringify(duplicateOrigins);
 assert.throws(()=>journal.mergeLegacySnapshots(duplicateOrigins,{strict:true}),
  /legacy foods incompatible with v3/i,
  'strict migration must not silently repair ambiguous duplicate IDs inside one source');
 assert.equal(JSON.stringify(duplicateOrigins),unchanged,
  'rejecting duplicate source IDs must leave every original file-origin byte untouched');
}
const fractionalGlassOrigin={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[],water:{[day]:0.5}})}};
const fractionalGlassRaw=JSON.stringify(fractionalGlassOrigin);
assert.throws(()=>journal.mergeLegacySnapshots(fractionalGlassOrigin,{strict:true}),/legacy journal invalid/i,
 'strict old-origin migration must not certify a fractional unknown-volume glass as a real event');
assert.equal(JSON.stringify(fractionalGlassOrigin),fractionalGlassRaw,
 'rejecting fractional old water must retain all six original origin snapshots unchanged');
assert.equal(imported[profileKey],JSON.stringify(profileGood),'valid older profile bytes must be preserved');
assert.equal(imported[plansKey],JSON.stringify(plansGood),'valid older menu bytes must be preserved');
assert.ok(fullBackup.validProfile(JSON.parse(imported[profileKey])));
assert.ok(fullBackup.validPlans(JSON.parse(imported[plansKey])));
// A fully captured food-library [] is not the same as a missing key: a user
// can intentionally remove the very last personal food. Another file-origin
// can still hold an older [food] snapshot. Unioning both silently resurrects
// the deleted food and certifies an irreversible HTTPS migration. Preserve
// both original origins and ask for a safe conflict resolution instead.
const removedLastPersonalFood={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([{id:'home-soup',name:'Ev çorbası',kcal:148}])},
 'history.html':{kalori_food_library_v1:'[]'}};
const originalRemovedFoodSources=JSON.stringify(removedLastPersonalFood);
assert.throws(()=>journal.mergeLegacySnapshots(removedLastPersonalFood,{strict:true}),/food.*conflict|conflict.*food/i,
 'an explicit empty personal-food snapshot may represent a deletion, not proof that older food is still wanted');
assert.equal(JSON.stringify(removedLastPersonalFood),originalRemovedFoodSources,
 'ambiguous last-food deletion must leave all six file-origin snapshots untouched');
const absentPersonalFood={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([{id:'home-soup',name:'Ev çorbası',kcal:148}])}};
assert.equal(JSON.parse(journal.mergeLegacySnapshots(absentPersonalFood,{strict:true}).kalori_food_library_v1).length,1,
 'truly absent library keys in old page origins must not be treated as deletion snapshots');
const equallyEmptyPersonalFood={...origins,
 'foods.html':{kalori_food_library_v1:'[]'},'history.html':{kalori_food_library_v1:'[]'}};
assert.deepEqual(JSON.parse(journal.mergeLegacySnapshots(equallyEmptyPersonalFood,{strict:true}).kalori_food_library_v1),[],
 'identical empty personal food libraries still migrate without inventing records');
// A deletion is also possible while some personal foods remain. The older
// file-origin may have [A,B] while the newer page has [A]. Treating both as
// append-only imports silently brings deleted B back after the HTTPS cutover.
const privateFoodA={id:'home-soup',name:'Ev çorbası',kcal:148};
const privateFoodB={id:'home-bulgur',name:'Ev bulguru',kcal:219};
const removedOneOfTwoPersonalFoods={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([privateFoodA,privateFoodB])},
 'history.html':{kalori_food_library_v1:JSON.stringify([privateFoodA])}};
const originalPartialFoodSources=JSON.stringify(removedOneOfTwoPersonalFoods);
assert.throws(()=>journal.mergeLegacySnapshots(removedOneOfTwoPersonalFoods,{strict:true}),
 /food.*conflict|conflict.*food/i,
 'strict old-origin migration must not resurrect one deleted personal food from a larger older library');
assert.equal(JSON.stringify(removedOneOfTwoPersonalFoods),originalPartialFoodSources,
 'ambiguous partial personal-food deletion must leave raw legacy page snapshots untouched');
const reversedPartialFoodOrigins={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([privateFoodA])},
 'history.html':{kalori_food_library_v1:JSON.stringify([privateFoodA,privateFoodB])}};
assert.throws(()=>journal.mergeLegacySnapshots(reversedPartialFoodOrigins,{strict:true}),
 /food.*conflict|conflict.*food/i,
 'strict deletion protection must not depend on the old page origin merge order');
const independentPersonalFoodOrigins={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([privateFoodA])},
 'history.html':{kalori_food_library_v1:JSON.stringify([privateFoodB])}};
assert.equal(JSON.parse(journal.mergeLegacySnapshots(independentPersonalFoodOrigins,{strict:true}).kalori_food_library_v1).length,2,
 'independent non-subset custom foods still migrate together without arbitrary dropping');
// Partly overlapping complete libraries are not independent additions. The
// newer origin may have deleted A and added C while keeping B. Unioning
// [A,B] with [B,C] would resurrect A and falsely finalize Android migration.
const privateFoodC={id:'home-salad',name:'Ev salatası',kcal:65};
const swappedPersonalFoods={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([privateFoodA,privateFoodB])},
 'history.html':{kalori_food_library_v1:JSON.stringify([privateFoodB,privateFoodC])}};
const originalSwappedFoods=JSON.stringify(swappedPersonalFoods);
assert.throws(()=>journal.mergeLegacySnapshots(swappedPersonalFoods,{strict:true}),/food.*conflict|conflict.*food/i,
 'overlapping divergent food libraries may hide a deletion and must not be unioned');
assert.equal(JSON.stringify(swappedPersonalFoods),originalSwappedFoods,
 'the ambiguous original food snapshots must stay available for recovery');
const equivalentPersonalFoodOrigins={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([privateFoodA,privateFoodB])},
 'history.html':{kalori_food_library_v1:JSON.stringify([
  {kcal:219,name:'Ev bulguru',id:'home-bulgur'},
  {kcal:148,name:'Ev çorbası',id:'home-soup'}])}};
assert.equal(JSON.parse(journal.mergeLegacySnapshots(equivalentPersonalFoodOrigins,{strict:true}).kalori_food_library_v1).length,2,
 'the same personal-food library with record and field order differences must not block migration');
// V3 explicitly accepts 20,000 personal foods. The six-page migration visits
// the foods.html origin twice (preferred first, then among all page origins).
// An exact duplicate must not trigger its size guard before deduplication:
// otherwise a completely healthy maximum-sized library can never migrate.
const maxPersonalFoods=Array.from({length:20000},(_,index)=>({
 id:'source-food-'+index,name:'Kayıtlı özel yiyecek '+index,kcal:150
}));
assert.equal(fullBackup.validFoods(maxPersonalFoods),true,'20,000 foods is a valid v3 library');
const maxFoodOrigin={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify(maxPersonalFoods)}};
const beforeMaxFoodMigration=JSON.stringify(maxFoodOrigin);
assert.equal(JSON.parse(journal.mergeLegacySnapshots(maxFoodOrigin,{strict:true}).kalori_food_library_v1).length,20000,
 'repeated source snapshots must not make a valid full 20,000-item library un-migratable');
assert.equal(JSON.stringify(maxFoodOrigin),beforeMaxFoodMigration,
 'migrating a full personal library must preserve every original file-origin byte');
const oversizedFoodOrigin={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([
   ...maxPersonalFoods,{id:'source-food-extra',name:'Yeni kişisel ürün',kcal:150}
 ])}};
assert.throws(()=>journal.mergeLegacySnapshots(oversizedFoodOrigin,{strict:true}),/food.*(large|incompatible)/i,
 'the valid 20,000-item boundary must not permit a 20,001st distinct personal food');
// A meal is also deletable: the complete journal [A] and [] from separate
// file:// origins are not two append-only batches. The older page may still
// contain a meal the user deleted. Importing the union into HTTPS resurrects
// that meal and falsifies the calorie total after LEGACY_CAPTURE_DONE.
const deletedMealOrigin={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[entry],water:{}})},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[],water:{}})}};
const originalDeletedMealOrigins=JSON.stringify(deletedMealOrigin);
assert.throws(()=>journal.mergeLegacySnapshots(deletedMealOrigin,{strict:true}),/meal.*conflict|conflict.*meal/i,
 'strict file-origin migration must not resurrect the only meal a user deleted');
assert.equal(JSON.stringify(deletedMealOrigin),originalDeletedMealOrigins,
 'conflicting deleted meal snapshots must retain every file-origin source untouched');
const sharedMeal={...entry,id:'shared-meal'};
const possiblyDeletedSecondMeal={...entry,id:'removed-meal'};
const partiallyDeletedMealOrigins={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[sharedMeal,possiblyDeletedSecondMeal],water:{}})},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[sharedMeal],water:{}})}};
assert.throws(()=>journal.mergeLegacySnapshots(partiallyDeletedMealOrigins,{strict:true}),/meal.*conflict|conflict.*meal/i,
 'same snapshot minus one meal is ambiguous deletion, not proof to restore the old meal');
const unrelatedMealA={...entry,id:'possibly-deleted-meal'};
const unrelatedMealC={...entry,id:'newer-meal'};
const swappedMealOrigins={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[sharedMeal,unrelatedMealA],water:{}})},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[sharedMeal,unrelatedMealC],water:{}})}};
const originalSwappedMeals=JSON.stringify(swappedMealOrigins);
assert.throws(()=>journal.mergeLegacySnapshots(swappedMealOrigins,{strict:true}),/meal.*conflict|conflict.*meal/i,
 'overlapping divergent meal histories may include deletion+addition and cannot be unioned');
assert.equal(JSON.stringify(swappedMealOrigins),originalSwappedMeals,
 'ambiguous meals remain unmodified in the six original file-origin snapshots');
const absentMealOrigins={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[entry],water:{}})}};
assert.equal(JSON.parse(journal.mergeLegacySnapshots(absentMealOrigins,{strict:true})[journal.KEY]).entries.length,1,
 'page origins lacking a journal key cannot be treated as deliberate meal deletions');
// A meal ID is the identity of one saved entry. If two complete file-origin
// histories carry that ID with different nutrition, one may be an edit of the
// other; inventing a second ~legacy entry doubles the meal's calories. Keep
// both original copies available for recovery until that ambiguity is solved.
const editedMealEarlier={...entry,id:'meal-edited-in-history',kcal:250};
const editedMealLater={...editedMealEarlier,kcal:310,food:'Düzeltilmiş sandviç'};
const editedMealOrigins={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[editedMealEarlier],water:{}})},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[editedMealLater],water:{}})}};
const originalEditedMealOrigins=JSON.stringify(editedMealOrigins);
assert.throws(()=>journal.mergeLegacySnapshots(editedMealOrigins,{strict:true}),
 /meal.*conflict|conflict.*meal/i,
 'strict migration must not turn one edited meal ID into two independent calorie entries');
assert.equal(JSON.stringify(editedMealOrigins),originalEditedMealOrigins,
 'meal revision conflict must preserve both original file-origin snapshots');
// During file:// -> HTTPS migration every legacy page has its own localStorage.
// A valid but *different* profile or menu on an unpreferred origin previously
// disappeared: the merger selected one snapshot and certified LEGACY_DONE.
// Two unreconcilable valid copies must stop migration, retaining both legacy
// sources for recovery rather than silently dropping personal measurements or
// a saved day's plan. Reordered keys are the SAME record, not a conflict.
const profileWithWeight={nickname:'Ayhan',measurements:[{date:'2026-11-29',weight:73}]};
const profileWithNewWeight={nickname:'Ayhan',measurements:[{date:'2026-11-29',weight:73},{date:'2026-11-30',weight:72.5}]};
const differingProfiles={...intact,
 'profile.html':{[profileKey]:JSON.stringify(profileWithWeight)},
 'history.html':{[profileKey]:JSON.stringify(profileWithNewWeight)}
};
const preservedProfiles=JSON.stringify(differingProfiles);
assert.throws(()=>journal.mergeLegacySnapshots(differingProfiles,{strict:true}),/profile.*conflict|conflict.*profile/i,
 'a later valid profile measurement must not be lost to the preferred profile snapshot');
assert.equal(JSON.stringify(differingProfiles),preservedProfiles,
 'failed profile migration must preserve every original file-origin byte');
const differingPlans={...intact,
 'history.html':{[plansKey]:JSON.stringify({'2026-12-01':{version:1,
   lines:[{meal:'Kahvaltı',id:'user-food-1',grams:130}]}})}
};
assert.throws(()=>journal.mergeLegacySnapshots(differingPlans,{strict:true}),/plan.*conflict|conflict.*plan/i,
 'a valid 130 g breakfast plan on another page must not disappear when preferred meal-builder plan differs');
// A saved menu stores a personal food ID, not an independently saved nutrient
// snapshot. If foods.html and meal-builder.html each hold a different food
// under that same ID, migration renames the second food to ~legacy-N but
// leaves the meal-builder plan linked to the first, incorrect kcal/source.
// Both original libraries and the menu are valid on their own: this is an
// ambiguous cross-origin link, not a malformed record that can be repaired.
const sharedMenuFoodId='user-breakfast';
const oldMenuFood={id:sharedMenuFoodId,name:'Ev yoğurdu',kcal:65};
const newMenuFood={id:sharedMenuFoodId,name:'Ev böreği',kcal:320};
const linkedMenu={'2026-11-30':{version:0,lines:[{meal:'Kahvaltı',id:sharedMenuFoodId,grams:125}]}};
assert.equal(fullBackup.validFoods([oldMenuFood]),true);
assert.equal(fullBackup.validFoods([newMenuFood]),true);
assert.equal(fullBackup.validPlans(linkedMenu),true);
const menuFoodConflict={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([oldMenuFood])},
 'meal-builder.html':{kalori_food_library_v1:JSON.stringify([newMenuFood]),
  [plansKey]:JSON.stringify(linkedMenu)}};
const menuFoodConflictRaw=JSON.stringify(menuFoodConflict);
assert.throws(()=>journal.mergeLegacySnapshots(menuFoodConflict,{strict:true}),
 /food.*plan.*conflict|plan.*food.*conflict/i,
 'strict migration must never reattach a saved 125 g breakfast to the wrong personal-food nutrition');
assert.equal(JSON.stringify(menuFoodConflict),menuFoodConflictRaw,
 'failed cross-origin food-menu link must preserve both complete old libraries and the plan');
const matchingMenuFood={...menuFoodConflict,
 'meal-builder.html':{kalori_food_library_v1:JSON.stringify([oldMenuFood]),
  [plansKey]:JSON.stringify(linkedMenu)}};
const migratedMatchingMenu=journal.mergeLegacySnapshots(matchingMenuFood,{strict:true});
assert.equal(JSON.parse(migratedMatchingMenu.kalori_food_library_v1).length,1,
 'identical food revisions with a saved plan should still migrate once');
assert.deepEqual(JSON.parse(migratedMatchingMenu[plansKey]),linkedMenu,
 'a plan linked to an unambiguous personal food must keep its ID and grams');
const independentSourcePlan={...menuFoodConflict,
 'meal-builder.html':{kalori_food_library_v1:JSON.stringify([newMenuFood]),
  [plansKey]:JSON.stringify({'2026-11-30':{version:0,
   lines:[{meal:'Kahvaltı',id:'usda-2709170',grams:65}]}})}};
assert.doesNotThrow(()=>journal.mergeLegacySnapshots(independentSourcePlan,{strict:true}),
 'a saved USDA plan unrelated to the colliding personal-food ID remains safe');
// The migration-generated ~legacy-1 ID itself can collide with a different,
// genuinely saved food ID. Without detecting that collision, a menu linked
// to the genuine food is silently reassigned to the synthetic duplicate.
const syntheticFoodId='user-real-suffix';
const realSuffixId=syntheticFoodId+'~legacy-1';
const suffixOriginal={id:syntheticFoodId,name:'Yoğurt',kcal:65};
const suffixRevised={id:syntheticFoodId,name:'Börek',kcal:350};
const genuinelyNamedSuffix={id:realSuffixId,name:'Mercimek',kcal:110};
const suffixPlan={'2026-11-30':{version:0,
 lines:[{meal:'Kahvaltı',id:realSuffixId,grams:90}]}};
const suffixCollisionOrigins={...origins,
 'foods.html':{kalori_food_library_v1:JSON.stringify([suffixOriginal])},
 'meal-builder.html':{kalori_food_library_v1:JSON.stringify([suffixRevised,genuinelyNamedSuffix]),
  [plansKey]:JSON.stringify(suffixPlan)}};
assert.equal(fullBackup.validFoods([suffixRevised,genuinelyNamedSuffix]),true);
assert.equal(fullBackup.validPlans(suffixPlan),true);
const suffixCollisionRaw=JSON.stringify(suffixCollisionOrigins);
assert.throws(()=>journal.mergeLegacySnapshots(suffixCollisionOrigins,{strict:true}),
 /food.*plan.*conflict|plan.*food.*conflict/i,
 'synthetic migration IDs must not steal an existing saved menu food ID');
assert.equal(JSON.stringify(suffixCollisionOrigins),suffixCollisionRaw,
 'ambiguous synthetic versus real food IDs must leave every old origin unchanged');
const equivalentProfile={...intact,
 'history.html':{[profileKey]:JSON.stringify({measurements:[],nickname:'Ayhan'})}
};
assert.doesNotThrow(()=>journal.mergeLegacySnapshots(equivalentProfile,{strict:true}),
 'a semantically identical profile with reordered keys must not block legacy migration');
// A valid historic journal may carry additional top-level notes/provenance.
// The strict six-origin migration used to construct a fresh entries/water
// object and silently DROP those fields, even though v3 journal validation
// and backups accept them. Preserve unknown fields if they agree; disagreeing
// origin copies must block LEGACY_DONE while retaining each original source.
const journalWithNotes={entries:[entry],water:{[day]:2},waterServings:{[day]:[250]},
  personalNote:{label:'Öğün notum',origin:'Eski telefon'},
  historyTag:['haftalık','kişisel']};
const noteOrigins={...origins,
 'index.html':{[journal.KEY]:JSON.stringify(journalWithNotes)}};
const noteMerged=JSON.parse(journal.mergeLegacySnapshots(noteOrigins,{strict:true})[journal.KEY]);
assert.deepEqual(noteMerged.personalNote,journalWithNotes.personalNote,
 'strict migration must not silently drop a valid historical journal note');
assert.deepEqual(noteMerged.historyTag,journalWithNotes.historyTag,
 'strict migration must preserve custom top-level journal arrays');
const equalNoteOrigins={...noteOrigins,
 'history.html':{[journal.KEY]:JSON.stringify({...journalWithNotes,personalNote:{origin:'Eski telefon',label:'Öğün notum'}})}};
assert.doesNotThrow(()=>journal.mergeLegacySnapshots(equalNoteOrigins,{strict:true}),
 'key order changes alone must not create false metadata conflicts');
const missingNoteOrigins={...noteOrigins,
 'history.html':{[journal.KEY]:JSON.stringify({entries:[entry],water:{[day]:2},waterServings:{[day]:[250]}})}};
assert.throws(()=>journal.mergeLegacySnapshots(missingNoteOrigins,{strict:true}),/journal.*conflict/i,
 'a missing note on another complete origin can mean deletion; do not silently resurrect it');
const differentNoteOrigins={...noteOrigins,
 'history.html':{[journal.KEY]:JSON.stringify({...journalWithNotes,personalNote:{label:'Yeni not',origin:'Eski telefon'}})}};
const historicalBytes=JSON.stringify(differentNoteOrigins);
assert.throws(()=>journal.mergeLegacySnapshots(differentNoteOrigins,{strict:true}),/journal.*conflict|conflict.*journal/i,
 'two different personal notes cannot be silently picked from separate old origins');
assert.equal(JSON.stringify(differentNoteOrigins),historicalBytes,
 'a note conflict must preserve both original Android legacy source snapshots');
const protoTagged=JSON.parse('{"entries":[],"water":{},"__proto__":{"saved":"historical text"}}');
const protoOrigin={...origins,'index.html':{[journal.KEY]:JSON.stringify(protoTagged)}};
const protoMerged=JSON.parse(journal.mergeLegacySnapshots(protoOrigin,{strict:true})[journal.KEY]);
assert.equal(Object.hasOwn(protoMerged,'__proto__'),true,
 'historical special-name metadata is an own JSON field, never a JS prototype replacement');
assert.deepEqual(Object.getOwnPropertyDescriptor(protoMerged,'__proto__').value,{saved:'historical text'},
 'special-name metadata must survive strict migration without changing its content');
// During six-origin Android migration, measured-water logs from different
// page origins are complete mutable snapshots, not numbers that can be summed.
// The last 250 ml serving can be undone: a shorter prefix may be a deliberate
// deletion, not merely an older copy. Choosing the longer prefix silently
// resurrects a deleted 250 ml entry and overstates the water total.
const waterOrigin=(servings)=>JSON.stringify({entries:[],water:{},waterServings:{[day]:servings}});
const prefixSnapshots={...origins,'index.html':{[journal.KEY]:waterOrigin([250,500])},
 'history.html':{[journal.KEY]:waterOrigin([250,500,250])}};
const beforePrefixConflict=JSON.stringify(prefixSnapshots);
assert.throws(()=>journal.mergeLegacySnapshots(prefixSnapshots,{strict:true}),/water.*conflict|conflict.*water/i,
 'strict six-origin migration must not resurrect an intentionally undone last measured-water serving');
assert.equal(JSON.stringify(prefixSnapshots),beforePrefixConflict,
 'an ambiguous undo must leave the original file-origin data untouched');
const identicalWaterSnapshots={...origins,'index.html':{[journal.KEY]:waterOrigin([250,500])},
 'history.html':{[journal.KEY]:waterOrigin([250,500])}};
assert.deepEqual(JSON.parse(journal.mergeLegacySnapshots(identicalWaterSnapshots,{strict:true})[journal.KEY]).waterServings[day],
 [250,500],'identical measured-water logs still deduplicate safely');
// undoWater removes the entire day key when the very last measured serving
// is removed. Unlike a shorter prefix, there may now be NO same-day key to
// compare. A complete second waterServings:{} snapshot can represent that
// deliberate deletion; selecting the nonempty copy resurrects the 250 ml.
const deletedLastWaterSnapshot={...origins,
 'index.html':{[journal.KEY]:waterOrigin([250])},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[],water:{},waterServings:{}})}};
const deletedLastWaterOriginal=JSON.stringify(deletedLastWaterSnapshot);
assert.throws(()=>journal.mergeLegacySnapshots(deletedLastWaterSnapshot,{strict:true}),
 /water.*conflict|conflict.*water/i,
 'an explicit empty measured-water history may be a deliberate last-serving undo, not proof of 250 ml');
assert.equal(JSON.stringify(deletedLastWaterSnapshot),deletedLastWaterOriginal,
 'a last-serving undo conflict must preserve both legacy file-origin snapshots exactly');
const preMeasuredJournalSnapshot={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[],water:{}})},
 'history.html':{[journal.KEY]:waterOrigin([250])}};
assert.deepEqual(JSON.parse(journal.mergeLegacySnapshots(preMeasuredJournalSnapshot,{strict:true})[journal.KEY]).waterServings[day],
 [250],'a truly older journal that lacks the measured-water field is not an explicit deletion');
const identicalEmptyWaterSnapshots={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[],water:{},waterServings:{}})},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[],water:{},waterServings:{}})}};
assert.deepEqual(JSON.parse(journal.mergeLegacySnapshots(identicalEmptyWaterSnapshots,{strict:true})[journal.KEY]).waterServings,
 undefined,'two identical explicitly empty measured-water logs must merge without inventing any ml');
const conflictingWaterSnapshots={...origins,'index.html':{[journal.KEY]:waterOrigin([250,500])},
 'history.html':{[journal.KEY]:waterOrigin([250,750])}};
const unchangedWaterSources=JSON.stringify(conflictingWaterSnapshots);
assert.throws(()=>journal.mergeLegacySnapshots(conflictingWaterSnapshots,{strict:true}),/water.*conflict|conflict.*water/i,
 'divergent measured-water logs must fail closed instead of discarding an origin');
assert.equal(JSON.stringify(conflictingWaterSnapshots),unchangedWaterSources,
 'migration failure must not rewrite or discard any legacy origin snapshot');
// Unknown-volume historical glasses are editable counts, not append-only
// events: a lower count on a second file:// page may reflect an intentional
// deletion. Strict migration must not silently resurrect removed glasses by
// choosing the numeric maximum, and must not convert counts into guessed ml.
const oldGlasses=count=>JSON.stringify({entries:[],water:{[day]:count}});
const differingGlassCopies={...origins,
 'index.html':{[journal.KEY]:oldGlasses(3)},
 'history.html':{[journal.KEY]:oldGlasses(2)}};
const unmodifiedGlassSources=JSON.stringify(differingGlassCopies);
assert.throws(()=>journal.mergeLegacySnapshots(differingGlassCopies,{strict:true}),
 /legacy.*water.*conflict|water.*conflict/i,
 'strict legacy migration must not resurrect deleted unknown-volume glasses by max count');
assert.equal(JSON.stringify(differingGlassCopies),unmodifiedGlassSources,
 'conflicting historical glass copies must remain intact for manual recovery');
const matchingGlassCopies={...origins,
 'index.html':{[journal.KEY]:oldGlasses(3)},
 'history.html':{[journal.KEY]:oldGlasses(3)}};
const matchedGlasses=JSON.parse(journal.mergeLegacySnapshots(matchingGlassCopies,{strict:true})[journal.KEY]);
assert.equal(matchedGlasses.water[day],3,'identical unknown-volume glass copies deduplicate');
assert.equal(matchedGlasses.waterServings?.[day],undefined,
 'unknown legacy glass volume must never become an inferred ml serving');
// The legacy Geri al button leaves an explicit zero-valued day in the old
// journal. Another file-origin may never have recorded that day at all.
// Both snapshots attest ZERO glasses: rejecting this as a deletion conflict
// blocks a safe Android HTTPS upgrade despite no water event to resurrect.
// Keep the real zero, and retain the positive-versus-missing conflict below.
const zeroGlassDayOrigin={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[],water:{[day]:0}})},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[],water:{}})}};
const zeroGlassBefore=JSON.stringify(zeroGlassDayOrigin);
const zeroGlassMerged=JSON.parse(journal.mergeLegacySnapshots(zeroGlassDayOrigin,{strict:true})[journal.KEY]);
assert.equal(zeroGlassMerged.water[day],0,
 'an explicitly undone last glass and an absent day both mean zero glasses');
assert.equal(JSON.stringify(zeroGlassDayOrigin),zeroGlassBefore,
 'successful zero-glass migration must preserve every original file-origin byte');
const zeroWithOtherDay={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[],water:{[day]:0,'2026-10-13':2}})},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[],water:{'2026-10-13':2}})}};
const zeroWithOtherMerged=JSON.parse(journal.mergeLegacySnapshots(zeroWithOtherDay,{strict:true})[journal.KEY]);
assert.equal(zeroWithOtherMerged.water['2026-10-13'],2,
 'unrelated real old glasses remain unchanged across an explicit zero day');
assert.equal(zeroWithOtherMerged.water[day],0,
 'a historical zero key is not invented milliliters');
for(const counts of [[0,3],[3,0]]){
 const conflictedZeroDay={...origins,
  'index.html':{[journal.KEY]:JSON.stringify({entries:[],water:{[day]:counts[0]}})},
  'history.html':{[journal.KEY]:JSON.stringify({entries:[],water:{[day]:counts[1]}})}};
 const original=JSON.stringify(conflictedZeroDay);
 assert.throws(()=>journal.mergeLegacySnapshots(conflictedZeroDay,{strict:true}),
  /water.*conflict|conflict.*water/i,
  'a genuinely deleted positive glass must not be revived even when another origin records zero');
 assert.equal(JSON.stringify(conflictedZeroDay),original,
  'ambiguous zero versus positive water sources must keep all six originals unchanged');
}
const emptiedGlassDay={...origins,
 'index.html':{[journal.KEY]:oldGlasses(3)},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[],water:{}})}};
const untouchedEmptyGlassDay=JSON.stringify(emptiedGlassDay);
assert.throws(()=>journal.mergeLegacySnapshots(emptiedGlassDay,{strict:true}),
 /legacy.*water.*conflict|water.*conflict/i,
 'an explicitly empty historical glass log may represent undo of the final glass and must not resurrect it');
assert.equal(JSON.stringify(emptiedGlassDay),untouchedEmptyGlassDay,
 'failed migration must preserve both original glass histories unchanged');
const distinctGlassDays={...origins,
 'index.html':{[journal.KEY]:oldGlasses(3)},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[],water:{'2026-10-13':1}})}};
const acrossDays=JSON.parse(journal.mergeLegacySnapshots(distinctGlassDays,{strict:true})[journal.KEY]);
assert.equal(acrossDays.water[day],3,'strict merge preserves original unknown glass day');
assert.equal(acrossDays.water['2026-10-13'],1,'disjoint-day legacy counts remain separate');
// Two Android file:// origins can serialize the same meal's nested source
// details in a different property order. That is one historical meal, not two
// servings: double-importing it doubles the user's reported kcal/macros.
const originalNestedMeal={...entry,id:'nested-source-meal',sourceReference:{
  food:{fdcId:123,license:'USDA'},nutrition:{portion:100,unit:'g'}
}};
const reorderedNestedMeal={...entry,id:'nested-source-meal',sourceReference:{
  nutrition:{unit:'g',portion:100},food:{license:'USDA',fdcId:123}
}};
const nestedSourceCopies={...origins,
 'index.html':{[journal.KEY]:JSON.stringify({entries:[originalNestedMeal],water:{}})},
 'history.html':{[journal.KEY]:JSON.stringify({entries:[reorderedNestedMeal],water:{}})}
};
const nestedSourceMerged=JSON.parse(journal.mergeLegacySnapshots(nestedSourceCopies,{strict:true})[journal.KEY]);
assert.equal(nestedSourceMerged.entries.length,1,
 'identical nested source records in different key order must not double-count the same legacy meal');
assert.deepEqual(nestedSourceMerged.entries[0],originalNestedMeal,
 'deduplication must preserve original nutrition provenance and values unchanged');
const changedNestedSource={...reorderedNestedMeal,sourceReference:{
 nutrition:{unit:'g',portion:150},food:{license:'USDA',fdcId:123}
}};
const distinctNestedRevisions={...nestedSourceCopies,
 'foods.html':{[journal.KEY]:JSON.stringify({entries:[changedNestedSource],water:{}})}
};
assert.throws(()=>journal.mergeLegacySnapshots(distinctNestedRevisions,{strict:true}),
 /meal.*conflict|conflict.*meal/i,
 'two distinct revisions of the same meal ID may be an edit and cannot become two meals in strict migration');
assert.equal(JSON.parse(journal.mergeLegacySnapshots(distinctNestedRevisions)[journal.KEY]).entries.length,2,
 'non-strict historical analysis still preserves both distinct nested source revisions');
// Historical source metadata can be deeply nested but still valid JSON. The
// Android file-origin migration must deduplicate such copies without blowing
// the JavaScript call stack or losing the only reachable meal history.
let deepProvenance={origin:'USDA',fdcId:2709212};
for(let level=0;level<2500;level++)deepProvenance={level,details:deepProvenance};
const deepOriginal={...entry,id:'deep-source-meal',sourceReference:deepProvenance};
const deepJournal=JSON.stringify({entries:[deepOriginal],water:{}});
const deepCopies={...origins,
 'index.html':{[journal.KEY]:deepJournal},
 'history.html':{[journal.KEY]:deepJournal}
};
const deepMerged=JSON.parse(journal.mergeLegacySnapshots(deepCopies,{strict:true})[journal.KEY]);
assert.equal(deepMerged.entries.length,1,
 'deep but valid provenance from two legacy screens must migrate exactly once');
assert.equal(JSON.stringify(deepMerged.entries[0]),JSON.stringify(deepOriginal),
 'deep source metadata must retain every historical value and original order');
// JSON.parse accepts an oversized JSON exponent as Infinity. The journal
// schema must reject even a deeply nested extra source number that cannot
// survive JSON.stringify: otherwise strict Android migration silently turns
// a former personal source value into null and commits LEGACY_DONE.
const overflowMealRaw=JSON.stringify({entries:[{...entry,id:'overflow-source',
 sourceReference:{nutrition:{sourceMagnitude:0}}}],water:{}})
 .replace('"sourceMagnitude":0','"sourceMagnitude":1e400');
const overflowJournal=JSON.parse(overflowMealRaw);
assert.equal(overflowJournal.entries[0].sourceReference.nutrition.sourceMagnitude,Infinity,
 'the old JSON exponent really overflows native JavaScript numbers');
assert.equal(journal.valid(overflowJournal),false,
 'nonfinite nested source nutrition must not qualify as a safely round-trippable journal');
const overflowOrigins={...origins,'index.html':{[journal.KEY]:overflowMealRaw}};
const overflowOriginsBefore=JSON.stringify(overflowOrigins);
assert.throws(()=>journal.mergeLegacySnapshots(overflowOrigins,{strict:true}),/journal invalid|unsafe numeric/i,
 'strict old-origin capture must fail closed before a 1e400 provenance value becomes null');
assert.equal(JSON.stringify(overflowOrigins),overflowOriginsBefore,
 'failed capture must preserve the literal 1e400 in its original six file-origin snapshots');
// In the opposite direction JSON.parse('1e-400') yields ZERO, not a tiny
// positive source value. The same silently lossy conversion can certify an
// Android migration while changing a historical private reference to 0.
for(const underflowToken of ['1e-400','-1e-400']){
 const underflowRaw=JSON.stringify({entries:[{...entry,id:'underflow-source',
  sourceReference:{originalAmount:0}}],water:{}})
  .replace('"originalAmount":0','"originalAmount":'+underflowToken);
 assert.ok(JSON.parse(underflowRaw).entries[0].sourceReference.originalAmount===0,
  'the old exponent is silently parsed as zero');
 const staleDisk=storage(underflowRaw);
 assert.throws(()=>journal.read(staleDisk),/underflow|unsafe numeric|journal invalid/i,
  'a direct journal reader must not certify a lossy source number for later overwriting');
 assert.equal(staleDisk.snapshot(),underflowRaw,
  'a bad numeric source must remain available for exact recovery');
 const originalSources={...origins,'index.html':{[journal.KEY]:underflowRaw}};
 const before=JSON.stringify(originalSources);
 assert.throws(()=>journal.mergeLegacySnapshots(originalSources,{strict:true}),/underflow|unsafe numeric|journal invalid|unreadable/i,
  'strict migration must not replace a nonzero historical number with real zero');
 assert.equal(JSON.stringify(originalSources),before,
  'unsafe numeric evidence must remain byte-for-byte in the old six-origin snapshot');
}
// Raw JSON integers beyond IEEE-754 safe precision can be rounded to a
// different *integer* by JSON.parse. Historical source/receipt identifiers
// are not allowed to change from 9007199254740993 to 9007199254740992 just
// because strict Android migration serializes a parsed nested annotation.
for(const token of ['9007199254740993','-9007199254740993']){
 const raw=JSON.stringify({entries:[{...entry,id:'source-serial',
  sourceReference:{receipt:{sourceSerial:0}}}],water:{}})
  .replace('"sourceSerial":0','"sourceSerial":'+token);
 assert.notEqual(String(JSON.parse(raw).entries[0].sourceReference.receipt.sourceSerial),token,
  'a high-precision historical integer really is silently rounded by JSON.parse');
 const source=storage(raw),originsWithSource={...origins,'index.html':{[journal.KEY]:raw}};
 const before=JSON.stringify(originsWithSource);
 assert.throws(()=>journal.read(source),/precision|unsafe|integer|invalid/i,
  'direct journal history must not present rounded historical source IDs as original evidence');
 assert.equal(source.snapshot(),raw,'unreadable high-precision journal remains byte-identical');
 assert.throws(()=>journal.mergeLegacySnapshots(originsWithSource,{strict:true}),
  /precision|unsafe|integer|unreadable|invalid/i,
  'strict old-origin migration must not certify rounded nested source identifiers');
 assert.equal(JSON.stringify(originsWithSource),before,
  'ambiguous high-precision source identifiers remain in all original file-origin snapshots');
}
// An exponent or fractional spelling still represents an exact source/receipt
// identifier in raw JSON. JSON.parse rounds the integer away before the
// existing plain-integer guard can notice the loss of its source evidence.
for(const token of ['9007199254740993e0','-9007199254740993E+0',
 '9.007199254740993e15','-9.007199254740993e+15','9007199254740993.0']){
 const raw=JSON.stringify({entries:[{...entry,id:'scientific-source',
  sourceReference:{receipt:{sourceSerial:0}}}],water:{}})
  .replace('"sourceSerial":0','"sourceSerial":'+token);
 assert.equal(Math.abs(JSON.parse(raw).entries[0].sourceReference.receipt.sourceSerial),
  9007199254740992,'the fixture must expose JSON.parse precision loss');
 const source=storage(raw),sixOrigins={...origins,'index.html':{[journal.KEY]:raw}};
 const before=JSON.stringify(sixOrigins);
 assert.throws(()=>journal.read(source),/precision|unsafe|invalid/i,
  'direct journal must reject a rounded scientific source ID: '+token);
 assert.equal(source.snapshot(),raw,'unsafe original journal bytes must remain intact');
 assert.throws(()=>journal.mergeLegacySnapshots(sixOrigins,{strict:true}),
  /precision|unsafe|invalid|unreadable/i,
  'strict legacy migration must reject a rounded scientific source ID: '+token);
 assert.equal(JSON.stringify(sixOrigins),before,
  'failed legacy migration may not rewrite any of six original sources');
}
for(const token of ['9007199254740994e0','9.007199254740992e15','1e308']){
 const raw=JSON.stringify({entries:[{...entry,id:'exact-scientific',
  sourceReference:{receipt:{sourceSerial:0}}}],water:{}})
  .replace('"sourceSerial":0','"sourceSerial":'+token);
 assert.equal(journal.read(storage(raw)).entries[0].sourceReference.receipt.sourceSerial,
  Number(token),'a lossless scientific source number stays valid: '+token);
 assert.equal(JSON.parse(journal.mergeLegacySnapshots({...origins,
  'index.html':{[journal.KEY]:raw}},{strict:true})[journal.KEY]).entries[0]
  .sourceReference.receipt.sourceSerial,Number(token),
  'strict migration preserves source numbers which round trip exactly');
}
const preciseBoundaryRaw=JSON.stringify({entries:[{...entry,id:'safe-serial',
 sourceReference:{receipt:{sourceSerial:Number.MAX_SAFE_INTEGER}}}],water:{}});
assert.equal(journal.read(storage(preciseBoundaryRaw)).entries[0].sourceReference.receipt.sourceSerial,
 Number.MAX_SAFE_INTEGER,'safe historical integer source IDs remain usable');
assert.deepEqual(JSON.parse(journal.mergeLegacySnapshots({...origins,
 'index.html':{[journal.KEY]:preciseBoundaryRaw}},{strict:true})[journal.KEY]),
 JSON.parse(preciseBoundaryRaw),'exact safe integer source IDs still migrate');
const harmlessExponentText={...origins,'index.html':{[journal.KEY]:JSON.stringify({
 entries:[{...entry,id:'underflow-text',sourceReference:{literal:'1e-400',
  escaped:'embedded "1e-400" note',largeIdentifierText:'Receipt "9007199254740993"',
  exactZero:0,smallValid:1e-307}}],water:{}})}};
const harmlessMerged=JSON.parse(journal.mergeLegacySnapshots(harmlessExponentText,{strict:true})[journal.KEY]);
assert.equal(harmlessMerged.entries[0].sourceReference.literal,'1e-400',
 'a quoted number in a private note must not be mistaken for a JSON number');
assert.equal(harmlessMerged.entries[0].sourceReference.largeIdentifierText,'Receipt "9007199254740993"',
 'even an escaped quote and large digit sequence in an actual note stay as unmodified text');
assert.equal(harmlessMerged.entries[0].sourceReference.smallValid,1e-307,
 'small but representable source measurements must stay valid');
// JSON.parse uses last-value-wins for duplicate object keys. A malformed
// historical water record or nested private note must not be certified as an
// intact journal or successfully migrated after silently dropping a value.
for(const malformed of [
 '{"entries":[],"water":{"'+day+'":3,"'+day+'":0}}',
 '{"entries":[],"water":{},"privateNotes":{"detail":"önceki hassas not","detail":"sonraki not"}}',
 '{"entries":[],"water":{},"waterServings":{},"waterServings":{"'+day+'":[250]}}',
 '{"entries":[],"water":{},"privateNotes":{"note":"first","no\\u0074e":"second"}}'
]){
 const original=storage(malformed);
 assert.throws(()=>journal.read(original),/duplicate|ambiguous/i,
  'direct journal reader must preserve evidence of overwritten duplicate fields');
 assert.equal(original.snapshot(),malformed,'unreadable personal source must remain byte-identical');
 const sixOrigins={...origins,'index.html':{[journal.KEY]:malformed}};
 const before=JSON.stringify(sixOrigins);
 assert.throws(()=>journal.mergeLegacySnapshots(sixOrigins,{strict:true}),/duplicate|ambiguous|unreadable/i,
  'strict Android transfer must not certify last-key-wins personal records');
 assert.equal(JSON.stringify(sixOrigins),before,'failed old-origin migration must leave all six raw snapshots intact');
}
const distinctNestedNames='{"entries":[],"water":{},"privateNotes":{"detail":"safe","other":{"detail":"another scope"}}}';
assert.equal(journal.read(storage(distinctNestedNames)).privateNotes.other.detail,'another scope',
 'equal property names in different JSON objects are valid, not duplicates');
for(const nonfinite of [NaN,Infinity,-Infinity]){
 const invalidMetadata={entries:[entry],water:{},privateNutrition:{nested:[{estimate:nonfinite}]}};
 assert.equal(journal.valid(invalidMetadata),false,
  'unknown personal metadata must not silently turn a '+nonfinite+' number into null');
 const beforeWrite=JSON.stringify({entries:[entry],water:{}}),protectedDisk=storage(beforeWrite);
 assert.throws(()=>journal.write(protectedDisk,invalidMetadata),/invalid/i,
  'a bad nested numeric value must not mutate an existing meal diary');
 assert.equal(protectedDisk.snapshot(),beforeWrite);
}
const legitimateExtremeFinite={entries:[{...entry,id:'finite-source',
 sourceReference:{nutrition:[{magnitude:1e308},{magnitude:-1e308}]} }],water:{}};
assert.equal(journal.valid(legitimateExtremeFinite),true,
 'large but finite historical source metadata stays compatible');
assert.deepEqual(JSON.parse(journal.mergeLegacySnapshots({...origins,
 'index.html':{[journal.KEY]:JSON.stringify(legitimateExtremeFinite)}} ,{strict:true})[journal.KEY]),
 legitimateExtremeFinite,'valid finite source values retain exact JSON meaning in strict migration');
const brokenProfile={...intact,'profile.html':{[profileKey]:JSON.stringify({nickname:22,measurements:[]})}};
assert.throws(()=>journal.mergeLegacySnapshots(brokenProfile,{strict:true}),/profile/i,
  'a wrong-type profile field must not receive Android LEGACY_DONE');
const brokenMeasurement={...intact,'profile.html':{[profileKey]:JSON.stringify({nickname:'Ayhan',measurements:[{date:'2026-11-30',weight:-20}]})}};
assert.throws(()=>journal.mergeLegacySnapshots(brokenMeasurement,{strict:true}),/profile/i,
  'a nested invalid personal measurement must block completed migration');
const brokenPlan={...intact,'meal-builder.html':{[plansKey]:JSON.stringify({'2026-11-30':{version:0,lines:[{meal:'Kahvaltı',id:'food-x',grams:-1}]}})}};
assert.throws(()=>journal.mergeLegacySnapshots(brokenPlan,{strict:true}),/plan/i,
  'an invalid saved menu amount must not break all later v3 exports');
const hiddenBrokenPlan={...intact,'history.html':{[plansKey]:JSON.stringify({'2026-11-30':{version:0,lines:[{meal:'Kahvaltı',id:'food-x',grams:-1}]}})}};
assert.throws(()=>journal.mergeLegacySnapshots(hiddenBrokenPlan,{strict:true}),/plan/i,
  'even a nonpreferred legacy screen with an invalid plan must be diagnosed');
// A legacy profile, custom food or saved menu can contain historical source
// annotations beyond the current v3 fields. JSON.parse(1e400) becomes
// Infinity, while JSON.stringify silently converts it to null. The strict
// six-origin migration must not mark LEGACY_DONE after losing that evidence.
for(const [key,page,validSection] of [
 [profileKey,'profile.html',profileGood],
 ['kalori_food_library_v1','foods.html',[{id:'source-food',name:'Ev yemeği',kcal:137}]],
 [plansKey,'meal-builder.html',plansGood]
]){
 const annotated=JSON.parse(JSON.stringify(validSection));
 if(Array.isArray(annotated))annotated[0].sourceAnnotation={nested:{amount:0}};
 else if(key===profileKey)annotated.sourceAnnotation={nested:{amount:0}};
 else annotated['2026-11-30'].sourceAnnotation={nested:{amount:0}};
 const raw=JSON.stringify(annotated).replace('"amount":0','"amount":1e400');
 assert.ok(raw.includes('"amount":1e400'),'source contains an actual JSON numeric exponent');
 assert.ok(JSON.stringify(JSON.parse(raw)).includes('"amount":null'),
  'native JSON conversion would erase the old annotation without the migration guard');
 const unsafe={...origins,[page]:{[key]:raw}};
 const before=JSON.stringify(unsafe);
 assert.throws(()=>journal.mergeLegacySnapshots(unsafe,{strict:true}),/nonfinite|finite|overflow|unreadable|invalid|unsafe numeric/i,
  'strict migration must fail closed for a nonfinite historical annotation in '+key);
 assert.equal(JSON.stringify(unsafe),before,
  'rejecting numeric overflow must preserve all raw old-origin private records for '+key);
 const finiteRaw=raw.replace('1e400','1e308');
 const safe={...origins,[page]:{[key]:finiteRaw}};
 const safeMerged=journal.mergeLegacySnapshots(safe,{strict:true});
 assert.deepEqual(JSON.parse(safeMerged[key]),JSON.parse(finiteRaw),
  'legitimate finite 1e308 annotations survive strict migration exactly in '+key);
}
// Profile, personal foods and menu plans also carry historical unknown
// annotations. Reject a rounded literal source identifier in ANY section;
// picking a preferred page cannot justify destroying the original number.
for(const [key,page,section] of [
 [profileKey,'profile.html',profileGood],
 ['kalori_food_library_v1','foods.html',[{id:'precision-food',name:'Ev yemeği',kcal:137}]],
 [plansKey,'meal-builder.html',plansGood]
]){
 const annotated=JSON.parse(JSON.stringify(section));
 if(Array.isArray(annotated))annotated[0].sourceAnnotation={sourceSerial:0};
 else if(key===profileKey)annotated.sourceAnnotation={sourceSerial:0};
 else annotated['2026-11-30'].sourceAnnotation={sourceSerial:0};
 const raw=JSON.stringify(annotated).replace('"sourceSerial":0','"sourceSerial":9007199254740993');
 const sixOrigins={...origins,[page]:{[key]:raw}},before=JSON.stringify(sixOrigins);
 assert.notEqual(JSON.stringify(JSON.parse(raw)),raw,
  'native JSON conversion silently alters this private section source integer');
 assert.throws(()=>journal.mergeLegacySnapshots(sixOrigins,{strict:true}),
  /precision|unsafe|integer|unreadable/i,
  'strict Android transfer must preserve source precision in '+key);
 assert.equal(JSON.stringify(sixOrigins),before,
  'all six old raw sources remain intact after rejecting a rounded identifier');
}
// A legacy tab does not yet participate in the opt-in Web Locks protocol.
// When it saves a meal or 500 ml while a locked transaction is transforming
// an older snapshot, the locked writer must not overwrite that newer data.
const exclusiveLocks={request(name,options,callback){
 assert.equal(name,'kalori_journal_v1_write');assert.equal(options.mode,'exclusive');
 return callback();
}};
async function testLockedJournalRaces(){
 const initial={entries:[entry],water:{}};
 const competingMeal={...entry,id:'legacy-tab-meal',food:'Başka sekmenin öğünü'};
 const intendedMeal={...entry,id:'locked-tab-meal',food:'Kilitli sekmenin öğünü'};
 const competing={...initial,entries:[entry,competingMeal],waterServings:{[day]:[500]}};
 const disk=storage(JSON.stringify(initial));
 await assert.rejects(journal.lockedUpdate(disk,exclusiveLocks,before=>{
   disk.setItem(journal.KEY,JSON.stringify(competing));
   return journal.add(before,intendedMeal);
 }),/STALE_ACTION|changed/i,
 'locked meal update must refuse to replace a newer unlocked tab meal and water log');
 assert.deepEqual(journal.read(disk),competing,'unsynchronized competing meal and 500 ml survive');

 // A competing legacy write can even occur while the restore path reads the
 // checked original journal. The second pre-write check must catch it.
 const initialRaw=JSON.stringify(initial),competingRaw=JSON.stringify(competing);
 let current=initialRaw,reads=0;
 const restoreDisk={
   getItem(key){
     if(key!==journal.KEY)return null;
     reads++;
     if(reads===2){const old=current;current=competingRaw;return old}
     return current;
   },
   setItem(key,value){assert.equal(key,journal.KEY);current=value}
 };
 await assert.rejects(journal.lockedRestore(restoreDisk,exclusiveLocks,{entries:[],water:{}},initialRaw),
  /STALE_ACTION|changed/i,'restore must not erase a meal saved after its original check');
 assert.equal(current,competingRaw,'a late competing meal/water must survive stale restore');
}
testLockedJournalRaces().then(()=>console.log('PASS: add, delete, water, invalid storage, failed writes and JSON restore.'),error=>{console.error(error);process.exitCode=1});
