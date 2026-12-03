const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const manifest=fs.readFileSync(path.join(root,'android/app/src/main/AndroidManifest.xml'),'utf8');
const gradle=fs.readFileSync(path.join(root,'android/app/build.gradle.kts'),'utf8');
const top=fs.readFileSync(path.join(root,'android/build.gradle.kts'),'utf8');
const settings=fs.readFileSync(path.join(root,'android/settings.gradle.kts'),'utf8');
const properties=fs.readFileSync(path.join(root,'android/gradle.properties'),'utf8');
const java=fs.readFileSync(path.join(root,'android/app/src/main/java/com/kalori/journal/MainActivity.java'),'utf8');
assert.match(manifest,/<manifest\b/);
assert.match(manifest,/android:name="\.MainActivity"/);
assert.match(manifest,/android:exported="true"/);
assert.match(manifest,/android:allowBackup="false"/);
assert.match(manifest,/android:usesCleartextTraffic="false"/);
assert.match(gradle,/compileSdk\s*=\s*35/);
assert.match(gradle,/minSdk\s*=\s*26/);
assert.match(gradle,/targetSdk\s*=\s*35/);
assert.match(gradle,/versionCode\s*=\s*6/);
assert.match(gradle,/androidx\.webkit:webkit:1\.12\.1/);
assert.match(properties,/android\.useAndroidX=true/);
assert.match(gradle,/JavaVersion\.VERSION_17/);
assert.match(gradle,/assets\.srcDir\(generatedKaloriWebAssets\)/);
assert.match(gradle,/dependsOn\(syncKaloriWebAssets\)/);
assert.match(gradle,/tasks\.matching\s*\{\s*it\.name\s*==\s*"lintVitalAnalyzeRelease"\s*\|\|\s*\n?\s*it\.name\s*==\s*"generateReleaseLintVitalReportModel"\s*\}\.configureEach\s*\{\s*dependsOn\(syncKaloriWebAssets\)\s*\}/,
 'Both release lint consumers must explicitly depend on the generated asset Sync task');
assert.match(manifest,/android:icon="@drawable\/kalori_icon"/);
const installedIcon=fs.readFileSync(path.join(root,'android/app/src/main/res/drawable/kalori_icon.png'));
const originalIcon=fs.readFileSync(path.join(root,'icon-192.png'));
assert.ok(installedIcon.equals(originalIcon),'Android launcher icon must match bundled app icon');
for(const filename of ['index.html','history.html','journal-data.js','full-backup.js','packaged-foods.js','usda-foods.js','usda-nutrients.json','food-nutrition-ui.js','food-quality.js'])
  assert.ok(gradle.includes('"'+filename+'"'),filename+' missing from generated assets');
assert.match(top,/com\.android\.application/);
assert.match(settings,/include\(":app"\)/);
assert.match(java,/view\.saveState\(webState\)/);
assert.match(java,/view\.restoreState\(previous\)/);
assert.match(java,/if\(stream==null\)throw new IOException/);
assert.match(java,/try\(OutputStream stream=/);
assert.match(java,/finishFileChooser\(uri==null\?null:new Uri\[\]\{uri\}\)/,
 'selected SAF URI must complete the outstanding file chooser');
assert.match(java,/if\(uploadCallback!=null\)finishFileChooser\(null\);/,
 'cancel/recreation must release the pending chooser');
assert.match(java,/uploadCallback=null;\s*if\(callback==null\)return;\s*try\{callback\.onReceiveValue\(result\);\}\s*catch\(RuntimeException/,
 'callback cleanup must happen before WebView callback execution and survive stale renderer failures');
assert.ok(java.indexOf('stream.write(json.getBytes')<java.indexOf('JSON yedeği kaydedildi.'),'success notification must follow write');
assert.match(java,/boolean saved=false/);
assert.ok(java.indexOf('saved=true;')>java.indexOf('catch(Exception error){android.util.Log.e("Kalori","Backup export failed"'),'success flag must follow stream close and error handling');
assert.match(java,/if\(saved\)Toast\.makeText\(this,"JSON yedeği kaydedildi\./);
assert.ok(java.indexOf('if(saved)Toast.makeText')>java.indexOf('catch(Exception error){android.util.Log.e("Kalori","Backup export failed"'),'success must be shown after try-with-resources completes');
console.log('PASS: manifest, Gradle asset wiring, file selection and backup write ordering contracts.');

assert.match(gradle,/versionName\s*=\s*"1\.0\.0"/);
