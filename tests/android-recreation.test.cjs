const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const java=fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/com/kalori/journal/MainActivity.java'),'utf8');
assert.match(java,/void onSaveInstanceState\(Bundle outState\)/);
assert.match(java,/view\.saveState\(webState\)/);
assert.doesNotMatch(java,/outState\.putString\([^\n]*pendingBackup/);
assert.match(java,/Uri selected=resultCode==RESULT_OK\?readSafResultUri\(data\):null;/,
 'recreated Activity must read an external SAF result through the guarded URI reader');
assert.match(java,/if\(selected!=null && json==null\)/,
 'a recovered Activity with no pending backup must explain why the chosen document is not written');
assert.match(java,/Uygulama yeniden açıldığı için yedekleme tamamlanamadı/);
assert.match(java,/else if\(resultCode==RESULT_OK\)\{\s*Toast\.makeText\(this,"Dosya seçimi/);
assert.match(java,/private void finishFileChooser\(Uri\[\] result\)/);
assert.match(java,/uploadCallback=null;\s*if\(callback==null\)return;\s*try\{callback\.onReceiveValue\(result\);\}/,
 'callback must be cleared before invoking a potentially invalidated WebView renderer');
assert.match(java,/if\(uploadCallback!=null\)finishFileChooser\(null\);/,
 'destroy must not leave a stale import callback in a recreated Activity');
assert.match(java,/pendingBackup=null/);
assert.match(java,/view\.removeJavascriptInterface\("KaloriAndroid"\)/);
assert.match(java,/if\(stream==null\)throw new IOException/);
assert.ok(java.indexOf('stream.write(json.getBytes')<java.indexOf('"JSON yedeği kaydedildi."'));
console.log('PASS: recreated Activity cancels lost picker/backup with feedback; backup content not saved to Bundle.');
