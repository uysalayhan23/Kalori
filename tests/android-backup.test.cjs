const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const java=fs.readFileSync(path.join(root,'android/app/src/main/java/com/kalori/journal/MainActivity.java'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const journal=require('../journal-data.js');
require('../health-records.js');
const backup=require('../full-backup.js');
assert.match(java,/Intent\.ACTION_CREATE_DOCUMENT/);
assert.match(java,/Intent\.ACTION_OPEN_DOCUMENT/);
assert.match(java,/BACKUP_SAVE_REQUEST=302/);
assert.match(java,/Uri selected=resultCode==RESULT_OK\?readSafResultUri\(data\):null;/,
  'SAF result URI must be read once through the guarded provider boundary');
assert.match(java,/if\(selected!=null && json!=null\)/,
  'only a validated SAF URI and live pending JSON may enter native export');
assert.match(java,/private Uri readSafResultUri\(Intent data\)/,
  'malformed external picker results must be caught without crashing Android');
assert.match(java,/pendingBackup=null;/);
assert.match(java,/openOutputStream\(selected,"wt"\)/,
  'SAF export must request truncation so a shorter JSON cannot retain an old file suffix');
assert.match(java,/if\(stream==null\)throw new IOException/);
assert.match(java,/Yedek kaydedilemedi/);
assert.match(java,/JSON yedeği kaydedildi/);
assert.match(java,/setAllowUniversalAccessFromFileURLs\(false\)/);
assert.match(java,/setAllowFileAccessFromFileURLs\(false\)/);
assert.match(java,/setAllowContentAccess\(true\)/);
assert.match(html,/journalUnreadable\)\{/);
assert.match(html,/KaloriAndroid\.saveBackup\(json\)/);
assert.match(html,/KaloriFullBackup\.capture\(localStorage\)/);
assert.match(html,/KaloriFullBackup\.identify\(restored\)/);
assert.match(html,/KaloriFullBackup\.restore\(localStorage,restored,beforeRestore\)/);
assert.match(html,/if\(!confirm\(note\+/);
// The Android JS bridge receives the COMPLETE v3 bundle, not the historical
// top-level {entries,water} shape. A mismatch prevents real device export.
const storage={getItem:()=>null,removeItem:()=>{},setItem:()=>{}};
const payload=backup.capture(storage);
assert.equal(backup.validBundle(payload),true,'the exported offline v3 bundle is valid');
assert.equal(payload.version,3);
assert.ok(!Object.hasOwn(payload,'entries')&&!Object.hasOwn(payload,'water'),
  'v3 stores meals/water under journal, never as top-level fields');
assert.deepEqual(Object.keys(payload).filter(key=>['journal','bp','period','profile','foods','plans'].includes(key)).sort(),
  ['bp','foods','journal','period','plans','profile'],'the native bridge must accept all six personal record blocks');
const nativeExport=java.split('@JavascriptInterface public void saveBackup(String json) {')[1]
  ?.split('@JavascriptInterface public void printReport(String html,String name)')[0];
assert.ok(nativeExport,'Android export bridge must exist');
assert.match(nativeExport,/"kalori_backup_v3"\.equals\(value\.opt\("format"\)\)/,'the bridge must recognize real v3 format');
assert.match(nativeExport,/version instanceof Number/,'the bridge must check version type');
assert.match(nativeExport,/value\.opt\("journal"\) instanceof JSONObject/,'native export recognizes the journal block');
assert.match(nativeExport,/journal\.opt\("entries"\) instanceof JSONArray/,'native export checks entries inside journal');
assert.match(nativeExport,/journal\.opt\("water"\) instanceof JSONObject/,'native export checks water inside journal');
for(const key of ['bp','period','profile','plans'])assert.match(nativeExport,new RegExp('value\\.opt\\("'+key+'"\\) instanceof JSONObject'),
  'v3 personal block missing from native validation: '+key);
assert.match(nativeExport,/value\.opt\("foods"\) instanceof JSONArray/,'native export checks personal food library');
assert.doesNotMatch(nativeExport,/value\.opt\("entries"\)|value\.opt\("water"\)/,
  'native export must not require the obsolete top-level journal format');
for(const script of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new Function(script[1]);
const entry={id:'test',day:'2026-10-12',food:'Meyve',kcal:null};
const data={entries:[entry],water:{'2026-10-12':1}};
assert.equal(journal.valid(data),true);
assert.equal(journal.valid({...data,entries:[{...entry,kcal:-1}]}),false);
assert.equal(journal.valid({...data,water:{'2026-10-12':-1}}),false);
console.log('PASS: Android document picker contracts, backup guards and JSON validation.');
