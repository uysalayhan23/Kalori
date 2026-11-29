const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const java=fs.readFileSync(path.join(root,'android/app/src/main/java/com/kalori/journal/MainActivity.java'),'utf8');
const gradle=fs.readFileSync(path.join(root,'android/app/build.gradle.kts'),'utf8');
const journal=require('../journal-data.js');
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
assert.match(java,/typeof value==='string'&&localStorage\.getItem\(key\)===null/);
assert.match(java,/putBoolean\(LEGACY_CAPTURE_DONE,true\)/);
assert.match(java,/putBoolean\(LEGACY_DONE,true\)/);
assert.doesNotMatch(java,/\.remove\(LEGACY_PENDING\)/,'raw legacy copies must be retained for recovery');
assert.match(java,/browser\.reload\(\)/);
assert.match(java,/browser\.clearHistory\(\)/,'migration must not leave legacy pages on the Android back stack');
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
assert.deepEqual(journal.mergeLegacySnapshots({}),{});
console.log('PASS: HTTPS asset origin, legacy key migration and non-overwriting local storage guards.');
