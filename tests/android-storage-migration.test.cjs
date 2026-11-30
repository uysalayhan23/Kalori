const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const java=fs.readFileSync(path.join(root,'android/app/src/main/java/com/kalori/journal/MainActivity.java'),'utf8');
const gradle=fs.readFileSync(path.join(root,'android/app/build.gradle.kts'),'utf8');
const journal=require('../journal-data.js');
require('../health-records.js');
const backup=require('../full-backup.js');
assert.match(java,/ASSET_ORIGIN = "https:\/\/appassets\.androidplatform\.net\/assets\/"/);
assert.match(java,/LEGACY_ORIGIN = "file:\/\/\/android_asset\/"/);
assert.match(java,/LEGACY_PAGES = \{/);
for(const page of ['index.html','meal-builder.html','foods.html','profile.html','history.html','barcode.html']){
  assert.ok(java.includes('"'+page+'"'),'migration should sample '+page);
}
for(const key of ['kalori_journal_v1','kalori_food_library_v1','kalori_profile_v1','kalori_daily_plans_v1']){
  assert.ok(java.includes(key),'migration must include '+key);
}
assert.match(java,/evaluateJavascript\(script,result->/);
assert.match(java,/putString\(LEGACY_PENDING,copies\.toString\(\)\)/);
assert.match(java,/if\(typeof value==='string'\)\{var existing=localStorage\.getItem\(key\)/);
assert.match(java,/else if\(existing!==value\)throw Error\('Legacy conflicts with HTTPS data'\)/,
  'an unequal HTTPS record must not be silently skipped while migration is marked complete');
assert.match(java,/commitMigrationFlag\(LEGACY_CAPTURE_DONE\)/);
assert.match(java,/commitMigrationFlag\(LEGACY_DONE\)/);
assert.match(java,/putBoolean\(key,true\)\.commit\(\)/,
  'both Android migration markers must synchronously confirm durable storage');
assert.doesNotMatch(java,/\.remove\(LEGACY_PENDING\)/,'raw legacy copies must be retained for recovery');
assert.match(java,/browser\.reload\(\)/);
assert.match(java,/browser\.clearHistory\(\)/,'migration must not leave legacy pages on the Android back stack');
// Exercise the exact JavaScript string embedded in MainActivity instead of
// independently reimplementing the legacy capture logic in this test.
const capture=java.match(/private void readLegacyStorage\(WebView browser\)\{[\s\S]*?String script=([\s\S]*?);\s*browser\.evaluateJavascript\(script,result->/);
assert.ok(capture,'legacy capture script must be present');
const captureJava=java.slice(java.indexOf('private void readLegacyStorage'),java.indexOf('private void restoreLegacyStorage'));
const restoreJava=java.slice(java.indexOf('private void restoreLegacyStorage'),java.indexOf('@Override public void onCreate'));
assert.match(captureJava,/final String currentUrl;\s*try\{currentUrl=browser\.getUrl\(\);\}\s*catch\(RuntimeException error\)\{\s*legacyCaptureBusy=false;[\s\S]*?return;\s*\}/,
  'a detached renderer in the delayed legacy capture callback must release its retry guard and abort');
assert.match(captureJava,/if\(capturedPage!=legacyPageIndex \|\| !expectedUrl\.equals\(currentUrl\)\)/,
  'delayed legacy capture must abort if the WebView navigated before the callback');
assert.match(restoreJava,/final String restoreUrl;\s*try\{restoreUrl=browser\.getUrl\(\);\}\s*catch\(RuntimeException error\)\{[\s\S]*?return;\s*\}/,
  'Android restoration must pin its starting HTTPS page before the asynchronous callback');
assert.match(restoreJava,/browser\.evaluateJavascript\(script,result->\{\s*if\(browser!=view\)return;\s*migrationInProgress=false;[\s\S]*?final String currentUrl;\s*try\{currentUrl=browser\.getUrl\(\);\}\s*catch\(RuntimeException error\)\{[\s\S]*?return;\s*\}/,
  'a detached renderer after HTTPS restore must release the retry guard and abort without completion');
assert.match(restoreJava,/if\(!restoreUrl\.equals\(currentUrl\)\)/,
  'delayed successful restore may not mark legacy migration complete after back/navigation');
const parts=[...capture[1].matchAll(/"((?:\\.|[^"\\])*)"/g)];
assert.ok(parts.length>=2,'legacy capture script must include complete expression');
const capturedScript=parts.map(part=>JSON.parse('"'+part[1]+'"')).join('');
const runCapture=storage=>JSON.parse(vm.runInNewContext(capturedScript,{localStorage:storage},{timeout:1000}));
const legacyRaw='{"entries":[{"id":"old","day":"2026-11-29","food":"Yumurta"}],"water":{}}';
assert.equal(runCapture({getItem:key=>key==='kalori_journal_v1'?legacyRaw:null}).kalori_journal_v1,legacyRaw,
  'available legacy journal bytes must be captured exactly');
assert.deepEqual(runCapture({getItem:()=>null}),{},'truly empty legacy storage is not a failed read');
const failedCapture=runCapture({getItem(){throw Error('old file origin denied')}});
assert.equal(failedCapture.__kaloriMigrationError,true,
  'a storage permission failure must not be treated as an intentionally empty legacy origin');
const partialCapture=runCapture({getItem:key=>{if(key==='kalori_journal_v1')return legacyRaw;throw Error('other legacy key denied')}});
assert.equal(partialCapture.__kaloriMigrationError,true,
  'even a partially readable origin must not be declared fully migrated');
assert.equal(partialCapture.kalori_journal_v1,undefined,'partial snapshots must not masquerade as complete');
assert.match(captureJava,/Boolean\.TRUE\.equals\(legacy\.opt\("__kaloriMigrationError"\)\)/,
  'Java must treat failed legacy reads as errors');
assert.doesNotMatch(captureJava,/payload="\{\}";/,
  'Java must not replace failed reads with an empty snapshot and mark migration complete');
assert.match(captureJava,/legacyCaptureBusy=false;\s*return;/,
  'on capture or preferences failure, the migration must remain pending for a later retry');
assert.match(captureJava,/if\(!migrationPrefs\.edit\(\)\.putString\(LEGACY_PENDING,copies\.toString\(\)\)\.commit\(\)\)/,
  'each captured legacy page must be durably committed before navigating to the next origin');
assert.match(java,/if\(!commitMigrationFlag\(LEGACY_CAPTURE_DONE\)\)/,
  'HTTPS origin must not open before durable capture-complete persistence');
assert.match(java,/if\(!commitMigrationFlag\(LEGACY_DONE\)\)/,
  'restoration must not reload or certify completed before durable completion persistence');
assert.doesNotMatch(java,/putBoolean\(LEGACY_(?:DONE|CAPTURE_DONE),true\)\.apply\(\)/,
  'an asynchronous success marker can silently disappear on process death or storage failure');
assert.equal([...captureJava.matchAll(/catch\(Exception error\)\{[\s\S]*?legacyCaptureBusy=false;\s*return;[\s\S]*?\}/g)].length,2,
  'both unreadable origin and failed preference snapshot must stop migration rather than certify the next page');
assert.match(java,/setAllowFileAccessFromFileURLs\(false\)/);
assert.match(java,/setAllowUniversalAccessFromFileURLs\(false\)/);
assert.doesNotMatch(java,/setAllowUniversalAccessFromFileURLs\(true\)/);
const oldEntry={id:'old-1',day:'2026-11-29',food:'Yumurta, haşlanmış'};
const newerEntry={id:'new-2',day:'2026-11-29',food:'Su kaydının yanı'};
const copies={
  'index.html':{[journal.KEY]:JSON.stringify({entries:[oldEntry],water:{'2026-11-29':2},waterServings:{'2026-11-29':[250]}})},
  'meal-builder.html':{[journal.KEY]:JSON.stringify({entries:[oldEntry,newerEntry],water:{'2026-11-29':3},waterServings:{'2026-11-29':[250,500]}}),'kalori_daily_plans_v1':JSON.stringify({'2026-11-29':{lines:[]}})},
  'foods.html':{kalori_food_library_v1:JSON.stringify([{id:'own',name:'Ev yumurtası',kcal:160}])},
  'profile.html':{kalori_profile_v1:JSON.stringify({nickname:'Ayhan',measurements:[]})},
  'barcode.html':{kalori_food_library_v1:JSON.stringify([{id:'off',name:'Paketli yiyecek',kcal:100}])}
};
const merged=journal.mergeLegacySnapshots(copies);
assert.equal(JSON.parse(merged[journal.KEY]).entries.length,2,'entries from different file origins retained and deduplicated');
assert.equal(JSON.parse(merged[journal.KEY]).water['2026-11-29'],3,'water count conservatively preserved');
assert.deepEqual(JSON.parse(merged[journal.KEY]).waterServings['2026-11-29'],[250,500],'merged legacy copies must preserve the longest intact ml log without counting duplicates');
assert.equal(JSON.parse(merged.kalori_food_library_v1).length,2,'personal foods from distinct origins retained');
assert.equal(JSON.parse(merged.kalori_profile_v1).nickname,'Ayhan');
assert.ok(merged.kalori_daily_plans_v1);
// A record could have been edited in one legacy file-origin while another
// page still held its older copy under the same ID. The differing record must
// not be silently discarded during the HTTPS-origin migration.
const modified={...oldEntry,food:'Yumurta, güncellenmiş kayıt',portion:'80 g',kcal:124};
const divergent=journal.mergeLegacySnapshots({
  'index.html':{[journal.KEY]:JSON.stringify({entries:[oldEntry],water:{}})},
  'history.html':{[journal.KEY]:JSON.stringify({entries:[modified],water:{}})},
  'barcode.html':{[journal.KEY]:JSON.stringify({entries:[modified],water:{}})}
});
const divergentEntries=JSON.parse(divergent[journal.KEY]).entries;
assert.equal(divergentEntries.length,2,'different copies of the same legacy ID must both survive without duplicated identical revisions');
assert.equal(divergentEntries[0].id,oldEntry.id,'the earliest source record retains its original identity');
assert.equal(divergentEntries[1].food,modified.food,'the edited meal content is retained in full');
assert.equal(divergentEntries[1].portion,modified.portion,'source portions must not be guessed or rewritten');
assert.equal(divergentEntries[1].kcal,modified.kcal,'known energy data must remain exact');
assert.notEqual(divergentEntries[0].id,divergentEntries[1].id,'conflicting records get distinct journal identifiers');
assert.equal(journal.valid({...JSON.parse(divergent[journal.KEY])}),true,'the migrated journal must remain safe for v3 backup');
const longId='legacy-'.padEnd(160,'x');
const longCopies=journal.mergeLegacySnapshots({
  'index.html':{[journal.KEY]:JSON.stringify({entries:[{...oldEntry,id:longId}],water:{}})},
  'history.html':{[journal.KEY]:JSON.stringify({entries:[{...modified,id:longId}],water:{}})}
});
const longEntries=JSON.parse(longCopies[journal.KEY]).entries;
assert.equal(longEntries.length,2,'maximum-length historical IDs must not cause revised records to disappear');
assert.ok(longEntries.every(e=>e.id.length<=160),'a migration conflict suffix must respect the existing journal ID limit');
assert.ok(journal.valid(JSON.parse(longCopies[journal.KEY])),'long IDs must still yield a valid migrated journal');
const reordered=journal.mergeLegacySnapshots({
  'index.html':{[journal.KEY]:JSON.stringify({entries:[modified],water:{}})},
  'history.html':{[journal.KEY]:JSON.stringify({entries:[{kcal:modified.kcal,portion:modified.portion,food:modified.food,day:modified.day,id:modified.id}],water:{}})}
});
assert.equal(JSON.parse(reordered[journal.KEY]).entries.length,1,
  'JSON property order alone cannot create spurious duplicate meals after migration');
// The same origin-collision issue affects personalized foods; losing an edited
// food would also break future meal selection even when journal data survives.
const homeFood={id:'personal-1',name:'Ev yoğurdu',kcal:80};
const newerFood={...homeFood,kcal:95,notes:'Güncellenmiş tarif'};
const personalCopies=journal.mergeLegacySnapshots({
  'foods.html':{kalori_food_library_v1:JSON.stringify([homeFood])},
  'meal-builder.html':{kalori_food_library_v1:JSON.stringify([newerFood])},
  'history.html':{kalori_food_library_v1:JSON.stringify([newerFood])}
});
const personalFoods=JSON.parse(personalCopies.kalori_food_library_v1);
assert.equal(personalFoods.length,2,'distinct revisions of one personal food ID must both survive');
assert.equal(personalFoods[0].id,homeFood.id,'first personal food retains its saved identifier');
assert.equal(personalFoods[1].kcal,newerFood.kcal,'newer personal food nutrition is not silently discarded');
assert.equal(personalFoods[1].notes,newerFood.notes,'user-authored food notes must survive');
assert.notEqual(personalFoods[0].id,personalFoods[1].id,'both personal food revisions must have unique IDs');
assert.ok(personalFoods.every(f=>f.id.length<=200),'personal food conflict identifiers must fit the v3 backup schema');
assert.ok(backup.validFoods(personalFoods),'personal-food migration must remain compatible with v3 full backup');
const orderedFood=journal.mergeLegacySnapshots({
  'foods.html':{kalori_food_library_v1:JSON.stringify([newerFood])},
  'profile.html':{kalori_food_library_v1:JSON.stringify([{notes:newerFood.notes,kcal:newerFood.kcal,name:newerFood.name,id:newerFood.id}])}
});
assert.equal(JSON.parse(orderedFood.kalori_food_library_v1).length,1,
  'personal food property order alone cannot generate duplicate revisions');
const longFoodId='personal-'.padEnd(200,'y');
const longFoodCopies=journal.mergeLegacySnapshots({
  'foods.html':{kalori_food_library_v1:JSON.stringify([{...homeFood,id:longFoodId}])},
  'profile.html':{kalori_food_library_v1:JSON.stringify([{...newerFood,id:longFoodId}])}
});
assert.ok(backup.validFoods(JSON.parse(longFoodCopies.kalori_food_library_v1)),
  'revisions of 200-character food IDs must remain importable into v3 backup');
// Android may mark LEGACY_DONE only if every captured page and every present
// legacy key was handled. Normal non-strict merges remain compatible with
// pre-existing callers that inspect incomplete snapshots.
const pages=['index.html','meal-builder.html','foods.html','history.html','profile.html','barcode.html'];
const fullCapture=Object.fromEntries(pages.map(name=>[name,{}]));
assert.deepEqual(journal.mergeLegacySnapshots(fullCapture,{strict:true}),{},
  'six genuinely empty legacy origins are a valid complete Android capture');
fullCapture['index.html']={[journal.KEY]:JSON.stringify({entries:[oldEntry],water:{}})};
fullCapture['foods.html']={kalori_food_library_v1:JSON.stringify([homeFood])};
assert.deepEqual(journal.mergeLegacySnapshots(fullCapture,{strict:true}),journal.mergeLegacySnapshots(fullCapture),
  'complete valid legacy capture must migrate without changing stored source content');
assert.throws(()=>journal.mergeLegacySnapshots({'index.html':fullCapture['index.html']},{strict:true}),
  'an incomplete captured set must not be certified as fully migrated');
const malformedJournal={...fullCapture,'index.html':{[journal.KEY]:'{bad-json'}};
assert.equal(journal.mergeLegacySnapshots(malformedJournal)[journal.KEY],undefined,'previous lenient behavior silently skipped a corrupt journal');
assert.throws(()=>journal.mergeLegacySnapshots(malformedJournal,{strict:true}),
  'a corrupt legacy journal must block Android completion instead of being silently discarded');
const invalidJournal={...fullCapture,'index.html':{[journal.KEY]:JSON.stringify({entries:[{...oldEntry,kcal:-1}],water:{}})}};
assert.throws(()=>journal.mergeLegacySnapshots(invalidJournal,{strict:true}),
  'semantically invalid journal entries must block an incomplete migration');
const invalidFoods={...fullCapture,'foods.html':{kalori_food_library_v1:JSON.stringify([homeFood,{id:'damaged-food',name:'Bozuk besin',kcal:null}])}};
assert.throws(()=>journal.mergeLegacySnapshots(invalidFoods,{strict:true}),
  'invalid personal foods must not be dropped while claiming migration success');
const unsafeFoodNutrition={...fullCapture,'foods.html':{kalori_food_library_v1:JSON.stringify([{...homeFood,kcal:1500}])}};
assert.throws(()=>journal.mergeLegacySnapshots(unsafeFoodNutrition,{strict:true}),
  'Android import must enforce the same calorie bounds as the v3 backup schema');
const unsafeFoodNotes={...fullCapture,'foods.html':{kalori_food_library_v1:JSON.stringify([{...homeFood,notes:42}])}};
assert.throws(()=>journal.mergeLegacySnapshots(unsafeFoodNotes,{strict:true}),
  'malformed personal annotations must be detected before Android marks migration done');
const invalidProfile={...fullCapture,'profile.html':{kalori_profile_v1:'{bad-json'}};
assert.throws(()=>journal.mergeLegacySnapshots(invalidProfile,{strict:true}),
  'malformed personal profile must prevent false Android migration completion');
const hiddenInvalidProfile={...fullCapture,
  'profile.html':{kalori_profile_v1:JSON.stringify({nickname:'Ayhan',measurements:[]})},
  'history.html':{kalori_profile_v1:'{broken-secondary-copy'}};
assert.throws(()=>journal.mergeLegacySnapshots(hiddenInvalidProfile,{strict:true}),
  'a later corrupted profile copy must not be silently bypassed after selecting the preferred profile');
const hiddenInvalidPlan={...fullCapture,
  'meal-builder.html':{kalori_daily_plans_v1:JSON.stringify({})},
  'history.html':{kalori_daily_plans_v1:'{broken-secondary-copy'}};
assert.throws(()=>journal.mergeLegacySnapshots(hiddenInvalidPlan,{strict:true}),
  'a later damaged menu plan must be diagnosed even when an earlier usable copy exists');
assert.match(java,/KaloriJournal\.mergeLegacySnapshots\(copies,\{strict:true\}\)/,
  'Android must invoke the fail-closed strict legacy import rather than the lenient helper');
// Execute the exact restore JavaScript assembled inside the Java WebView
// bridge. A failed second write must roll back the first; otherwise the next
// Android launch can see a misleading, partially migrated diary.
const restoreSource=java.match(/private void restoreLegacyStorage\(WebView browser\)\{[\s\S]*?String script=([\s\S]*?);\s*browser\.evaluateJavascript\(script,result->/);
assert.ok(restoreSource,'Android restore script must remain testable');
const restoreLiterals=[...restoreSource[1].matchAll(/"((?:\\.|[^"\\])*)"/g)];
const restoreTemplate=restoreLiterals.map(part=>JSON.parse('"'+part[1]+'"')).join('');
assert.match(restoreTemplate,/JSON\.parse\(\),saved=/,'restore inserts the captured JSON through the quoted payload');
const runRestore=(copies,storage)=>vm.runInNewContext(
  restoreTemplate.replace('JSON.parse(),saved=',`JSON.parse(${JSON.stringify(JSON.stringify(copies))}),saved=`),
  {localStorage:storage,KaloriJournal:journal},{timeout:1000});
const backing=new Map();
let attemptedWrites=0;
const failingTarget={getItem:k=>backing.get(k)??null,setItem(k,v){if(++attemptedWrites===2)throw Error('disk full');backing.set(k,v)},removeItem:k=>backing.delete(k)};
assert.equal(runRestore(fullCapture,failingTarget),false,'second-key quota failure must cancel the migration');
assert.equal(backing.size,0,'a failed Android migration must roll back the first successfully written key');
const successTarget=new Map();
const successStore={getItem:k=>successTarget.get(k)??null,setItem:(k,v)=>successTarget.set(k,v),removeItem:k=>successTarget.delete(k)};
assert.equal(runRestore(fullCapture,successStore),true,'complete strict source copies must migrate successfully');
assert.equal(successTarget.get(journal.KEY),journal.mergeLegacySnapshots(fullCapture,{strict:true})[journal.KEY],
  'successful Android restore preserves the exact merged journal data');
// A valid HTTPS-origin journal may contain entirely different (newer) meals.
// Skipping it while declaring the old journal migrated permanently hides the
// user's earlier meals. Detect this conflict without overwriting either side.
const newerOnlyJournal=JSON.stringify({entries:[{id:'newer-only',day:'2026-11-30',food:'Akşam yemeği',kcal:250}],water:{}});
const conflictingTarget=new Map([[journal.KEY,newerOnlyJournal]]);
const conflictingStorage={getItem:k=>conflictingTarget.get(k)??null,
  setItem:(k,v)=>conflictingTarget.set(k,v),removeItem:k=>conflictingTarget.delete(k)};
assert.equal(runRestore(fullCapture,conflictingStorage),false,
  'Android migration must not certify old meal history while a conflicting newer journal occupies the destination');
assert.equal(conflictingTarget.get(journal.KEY),newerOnlyJournal,
  'the newer journal must not be overwritten when older meals are still pending');
assert.equal(conflictingTarget.has('kalori_food_library_v1'),false,
  'on conflict Android must not begin a partial food/profile migration');
const protectedStore=new Map([[journal.KEY,'newer-journal-must-stay']]);
assert.equal(runRestore(fullCapture,{getItem:k=>protectedStore.get(k)??null,setItem:(k,v)=>protectedStore.set(k,v),removeItem:k=>protectedStore.delete(k)}),false);
assert.equal(protectedStore.get(journal.KEY),'newer-journal-must-stay','Android cannot overwrite an existing HTTPS-origin journal');
const identicalSaved=journal.mergeLegacySnapshots(fullCapture,{strict:true})[journal.KEY];
const alreadyMigrated=new Map([[journal.KEY,identicalSaved]]);
assert.equal(runRestore(fullCapture,{getItem:k=>alreadyMigrated.get(k)??null,setItem:(k,v)=>alreadyMigrated.set(k,v),removeItem:k=>alreadyMigrated.delete(k)}),true,
  'a byte-identical previous journal migration must be safely reusable on retry');
assert.equal(alreadyMigrated.get(journal.KEY),identicalSaved,'idempotent retry cannot rewrite existing journal bytes');
const raced=new Map();let foodReads=0;
const raceStore={getItem(k){if(k==='kalori_food_library_v1'&&++foodReads===2)raced.set(k,'concurrent-newer-food');return raced.get(k)??null},
  setItem:(k,v)=>raced.set(k,v),removeItem:k=>raced.delete(k)};
assert.equal(runRestore(fullCapture,raceStore),false,'a concurrent destination write must abort the Android migration');
assert.equal(raced.get('kalori_food_library_v1'),'concurrent-newer-food','a concurrently written personal library must never be overwritten');
assert.equal(raced.has(journal.KEY),false,'a failed concurrent migration must roll back its earlier journal write');
const concurrentJournal=new Map();let concurrentWrites=0;
const changedDuringRollback={getItem:k=>concurrentJournal.get(k)??null,
  setItem(k,v){if(++concurrentWrites===2)throw Error('second write blocked');concurrentJournal.set(k,v);
    if(k===journal.KEY)concurrentJournal.set(k,'other-tab-newer-journal');},
  removeItem:k=>concurrentJournal.delete(k)};
assert.equal(runRestore(fullCapture,changedDuringRollback),false,'a failed concurrent update must never be reported as a successful migration');
assert.equal(concurrentJournal.get(journal.KEY),'other-tab-newer-journal',
  'rollback must not erase another tab’s newer journal value');
const unreadableTarget=new Map();
assert.equal(runRestore(fullCapture,{getItem(){throw Error('storage denied')},setItem:(k,v)=>unreadableTarget.set(k,v),removeItem:k=>unreadableTarget.delete(k)}),false);
assert.equal(unreadableTarget.size,0,'a storage read failure must stop migration before the first write');
assert.deepEqual(journal.mergeLegacySnapshots({}),{});
console.log('PASS: HTTPS asset origin, legacy key migration and non-overwriting local storage guards.');
