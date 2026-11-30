const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const java=fs.readFileSync(path.join(root,'android/app/src/main/java/com/kalori/journal/MainActivity.java'),'utf8');
const manifest=fs.readFileSync(path.join(root,'android/app/src/main/AndroidManifest.xml'),'utf8');
const journal=require('../journal-data.js');
assert.match(java,/void onSaveInstanceState\(Bundle outState\)/);
assert.match(java,/view\.saveState\(webState\)/);
assert.match(java,/view\.restoreState\(previous\)/);
assert.match(java,/copyBackForwardList\(\)/,
 'restored HTTPS screen must not hide obsolete file-origin pages in Back history');
assert.match(java,/getItemAtIndex\(/,
 'every restored history entry must be checked before accepting saved navigation');
assert.match(java,/private boolean trustedBackTarget\(WebView browser\)/,
 'live Back navigation must separately validate its target after legacy capture');
assert.match(java,/history\.getCurrentIndex\(\)/,
 'Back must validate the current history index before using a prior entry');
assert.match(java,/if\(view\.canGoBack\(\) && trustedBackTarget\(view\)\)/,
 'Back must not bypass file-origin to HTTPS migration history protection');
assert.match(java,/validRestoredHistory=view\.restoreState\(previous\)!=null/,
 'a saved WebView state is still attempted on normal recreation');
assert.match(java,/catch\(RuntimeException error\)\{[\s\S]*?WebView navigation restore failed/,
 'unreadable WebView saved navigation history must not crash Activity creation');
assert.match(java,/if\(!validRestoredHistory\)\{\s*view\.loadUrl\(ASSET_ORIGIN\+"index\.html"\)/,
 'an invalid or unreadable saved history must reopen the trusted HTTPS journal');
assert.match(java,/view\.getUrl\(\)!=null\s*&&\s*view\.getUrl\(\)\.startsWith\(ASSET_ORIGIN\)/,
 'an old file-origin saved page must not be trusted after HTTPS migration');
assert.match(java,/view\.loadUrl\(ASSET_ORIGIN\+"index\.html"\)/,
 'a non-HTTPS saved page must fall back to the safe HTTPS home');
assert.match(java,/migrationPrefs\.getBoolean\(LEGACY_DONE,false\)/);
assert.match(java,/getString\(LEGACY_PENDING,"\{\}"\)/);
assert.match(java,/existing===null\)plan\.push\(\{key:key,value:value\}\)/);
assert.match(java,/existing!==value\)throw Error\('Legacy conflicts with HTTPS data'\)/);
assert.match(java,/view\.onPause\(\)/);
assert.match(java,/view\.onResume\(\)/);
assert.match(java,/view\.stopLoading\(\)/);
assert.match(java,/view\.removeJavascriptInterface\("KaloriAndroid"\)/);
assert.match(java,/private void finishFileChooser\(Uri\[\] result\)/,
 'file chooser completion must use the hardened callback cleanup');
assert.match(java,/uploadCallback=null;\s*if\(callback==null\)return;\s*try\{callback\.onReceiveValue\(result\);\}\s*catch\(RuntimeException/,
 'stale renderer callback exceptions must not abort Activity cleanup');
assert.match(java,/if\(uploadCallback!=null\)finishFileChooser\(null\);/,
 'destroying the WebView must cancel and release a pending import callback');
assert.match(java,/pendingBackup=null/);
assert.doesNotMatch(java,/outState\.putString\([^\n]*pendingBackup/);
assert.match(manifest,/android:allowBackup="false"/);
assert.match(manifest,/android:usesCleartextTraffic="false"/);
const row={id:'persist-1',day:'2026-10-12',food:'Öğün',kcal:null};
let raw=null;
const storage={getItem(key){return key===journal.KEY?raw:null},setItem(k,v){raw=v}};
journal.write(storage,journal.add(journal.read(storage),row));
const afterRestart=journal.read(storage);
assert.equal(afterRestart.entries.length,1);
assert.equal(afterRestart.entries[0].food,'Öğün');
assert.equal(afterRestart.entries[0].kcal,null);
console.log('PASS: WebView restore/pause/resume/cleanup, manifest privacy and journal restart persistence.');
