package com.kalori.journal;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebBackForwardList;
import android.webkit.WebHistoryItem;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.Context;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.print.PrintAttributes;
import android.print.PrintManager;
import java.io.OutputStream;
import java.io.IOException;
import android.widget.Toast;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;
import org.json.JSONArray;
import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {
    private WebView view;
    private WebView printView;
    private static final int FILE_PICKER_REQUEST=301;
    private static final int BACKUP_SAVE_REQUEST=302;
    private static final int MAX_BACKUP_BYTES=10_000_000;
    private String pendingBackup;
    private ValueCallback<Uri[]> uploadCallback;
    // A JavaScript bridge call may queue work on the UI thread just before
    // rotation destroys this Activity. Discard work targeting the dead owner.
    private volatile boolean activityDestroyed;
    private static final String ASSET_ORIGIN = "https://appassets.androidplatform.net/assets/";
    private static final String PRINT_REPORT_URL = ASSET_ORIGIN+"print/";
    private static final String LEGACY_ORIGIN = "file:///android_asset/";
    private static final String[] LEGACY_PAGES = {
        "index.html", "meal-builder.html", "foods.html", "profile.html", "history.html", "barcode.html"
    };
    private static final String LEGACY_PREFS = "kalori_legacy_migration_v1";
    private static final String LEGACY_PENDING = "pending_json";
    private static final String LEGACY_CAPTURE_DONE = "capture_complete";
    private static final String LEGACY_DONE = "complete";
    private static final String[] LEGACY_KEYS = {
        "kalori_journal_v1", "kalori_food_library_v1", "kalori_profile_v1", "kalori_daily_plans_v1"
    };
    private static final String WEBVIEW_STATE = "kalori_webview_state";
    private SharedPreferences migrationPrefs;
    private boolean migrationInProgress;
    private boolean legacyCaptureBusy;
    private boolean legacyNavigationAllowed;
    private int legacyPageIndex;
    private boolean trustedSavedHistory(WebView browser){
        // Migration may have completed between saving and restoring Activity
        // navigation. A currently trusted HTTPS page does not prove its Back
        // stack lacks earlier file:// origins with separate, stale storage.
        WebBackForwardList history=browser.copyBackForwardList();
        if(history==null || history.getSize()<1)return false;
        for(int i=0;i<history.getSize();i++){
            WebHistoryItem item=history.getItemAtIndex(i);
            if(item==null || item.getUrl()==null || !item.getUrl().startsWith(ASSET_ORIGIN))return false;
        }
        return true;
    }
    private boolean trustedBackTarget(WebView browser){
        // Back navigates WebView's existing history; it need not pass through
        // shouldOverrideUrlLoading(). Immediately after the sixth legacy
        // capture, the new HTTPS page can still have old file:// entries
        // underneath it until restore succeeds and clears that history.
        // During the initial six-page capture, every prior file-origin page
        // has already had its snapshot persisted. Back would expose it for
        // new edits that the eventual HTTPS restore could silently miss.
        // Let native Back exit; restarting retries the unchanged old sources.
        if(legacyNavigationAllowed)return false;
        WebBackForwardList history=browser.copyBackForwardList();
        if(history==null)return false;
        int index=history.getCurrentIndex();
        if(index<1 || index>=history.getSize())return false;
        WebHistoryItem current=history.getItemAtIndex(index);
        WebHistoryItem previous=history.getItemAtIndex(index-1);
        String url=browser.getUrl();
        return current!=null && previous!=null && url!=null &&
            url.startsWith(ASSET_ORIGIN) && url.equals(current.getUrl()) &&
            previous.getUrl()!=null && previous.getUrl().startsWith(ASSET_ORIGIN);
    }
    private void backupError(String message) {
        if(activityDestroyed)return;
        runOnUiThread(()->{
            if(!activityDestroyed)Toast.makeText(MainActivity.this,message,Toast.LENGTH_LONG).show();
        });
    }
    private void finishFileChooser(Uri[] result){
        ValueCallback<Uri[]> callback=uploadCallback;
        // Release before invoking WebView code: a stale renderer callback may
        // throw, but must not retain a dead chooser or abort Activity cleanup.
        uploadCallback=null;
        if(callback==null)return;
        try{callback.onReceiveValue(result);}
        catch(RuntimeException error){
            android.util.Log.e("Kalori","File chooser callback failed",error);
            Toast.makeText(this,"Dosya seçimi tamamlanamadı. Lütfen yeniden deneyin.",Toast.LENGTH_LONG).show();
        }
    }
    private Uri readSafResultUri(Intent data){
        if(data==null){
            Toast.makeText(this,"Belge konumu alınamadı. Dosya işlemi tamamlanmadı; yeniden deneyin.",Toast.LENGTH_LONG).show();
            return null;
        }
        try{
            Uri selected=data.getData();
            if(selected==null){
                // A provider may report RESULT_OK without actually returning
                // a document. Do not silently imply that export/import worked.
                Toast.makeText(this,"Belge konumu alınamadı. Dosya işlemi tamamlanmadı; yeniden deneyin.",Toast.LENGTH_LONG).show();
                return null;
            }
            // SAF handlers are outside our process. Validate their returned
            // URI once, under the same exception boundary as getData(): even
            // Uri.getScheme() can throw after a malformed parcel is returned.
            // A second getScheme() call after validation may also fail if the
            // provider supplied a broken implementation, so callers only use
            // this already-checked content URI.
            if(!"content".equalsIgnoreCase(selected.getScheme())){
                Toast.makeText(this,"Güvenli belge konumu seçilemedi. Lütfen yeniden deneyin.",Toast.LENGTH_LONG).show();
                return null;
            }
            return selected;
        }
        catch(RuntimeException error){
            // SAF providers are external Activities. A malformed result must
            // not crash our Activity or leave the WebView input callback
            // waiting forever for a document that cannot be read.
            android.util.Log.e("Kalori","Document picker result URI unreadable",error);
            Toast.makeText(this,"Belge konumu okunamadı. Lütfen yeniden deneyin.",Toast.LENGTH_LONG).show();
            return null;
        }
    }
    private boolean commitMigrationFlag(String key){
        try{
            if(migrationPrefs.edit().putBoolean(key,true).commit())return true;
        }catch(RuntimeException error){
            android.util.Log.e("Kalori","Legacy migration marker could not be committed",error);
        }
        // Android SharedPreferences can update memory before a failed disk
        // commit. Keep the current process in the safe, retriable state too.
        try{migrationPrefs.edit().putBoolean(key,false).apply();}
        catch(RuntimeException error){
            android.util.Log.e("Kalori","Legacy migration marker rollback failed",error);
        }
        return false;
    }
    private void stopLegacyCaptureAfterNavigationError(WebView browser,RuntimeException error){
        // A snapshot may already be durably committed when the renderer dies
        // before the next file-origin/HTTPS navigation. Never leave an old
        // page editable after its last capture: newer records on that page
        // would otherwise be absent from the eventual HTTPS restore.
        android.util.Log.e("Kalori","Legacy capture navigation failed",error);
        legacyNavigationAllowed=false;
        try{browser.getSettings().setJavaScriptEnabled(false);}
        catch(RuntimeException disabledError){
            android.util.Log.e("Kalori","Legacy editor could not be disabled",disabledError);
        }
        try{browser.getSettings().setAllowFileAccess(false);}
        catch(RuntimeException disabledError){
            android.util.Log.e("Kalori","Legacy editor file access could not be disabled",disabledError);
        }
        Toast.makeText(this,"Eski kayıtlar korundu, ancak sayfa açılamadı. Uygulamayı yeniden açın.",Toast.LENGTH_LONG).show();
        finish(); // A fresh Activity resumes from the durable migration flags.
    }
    private void readLegacyStorage(WebView browser){
        final int capturedPage=legacyPageIndex;
        final String expectedUrl=LEGACY_ORIGIN+LEGACY_PAGES[capturedPage];
        try{String script="(function(){var data={},failed=false;var keys=['kalori_journal_v1','kalori_food_library_v1','kalori_profile_v1','kalori_daily_plans_v1'];"+
                "for(var i=0;i<keys.length;i++){try{var value=localStorage.getItem(keys[i]);if(value!==null)data[keys[i]]=value;}catch(error){failed=true;}}"+
                "if(failed)return JSON.stringify({__kaloriMigrationError:true});"+
                "return JSON.stringify(data);})()";
        browser.evaluateJavascript(script,result->{
            if(browser!=view || migrationPrefs==null)return;
            // The WebView may navigate via Back or a link while the JS
            // callback is pending. Never label a different origin's data as
            // the page captured at invocation time.
            // The renderer can detach AFTER evaluateJavascript returns, so
            // this asynchronous callback is outside the initiating try/catch.
            // If its URL is unreadable, fail closed and release the retry
            // guard without certifying an empty or misattributed snapshot.
            final String currentUrl;
            try{currentUrl=browser.getUrl();}
            catch(RuntimeException error){
                legacyCaptureBusy=false;
                android.util.Log.e("Kalori","Legacy capture origin unreadable",error);
                Toast.makeText(this,"Eski sayfa adresi okunamadı. Veriler korunuyor; yeniden açıp tekrar deneyin.",Toast.LENGTH_LONG).show();
                return;
            }
            if(capturedPage!=legacyPageIndex || !expectedUrl.equals(currentUrl)){
                legacyCaptureBusy=false;
                Toast.makeText(this,"Eski kayıtlar okunurken sayfa değişti. Veriler korunuyor; yeniden açıp aktarımı tekrar deneyin.",Toast.LENGTH_LONG).show();
                return;
            }
            String payload;
            try {
                Object decoded=new JSONArray("["+result+"]").get(0);
                if(!(decoded instanceof String))throw new IllegalArgumentException("Migration response not text");
                payload=(String)decoded;
                JSONObject legacy=new JSONObject(payload);
                if(Boolean.TRUE.equals(legacy.opt("__kaloriMigrationError")))throw new IllegalStateException("Legacy origin unreadable");
                if(payload.getBytes(StandardCharsets.UTF_8).length>MAX_BACKUP_BYTES)throw new IllegalArgumentException("Migration too large");
                for(String key:LEGACY_KEYS){
                    Object value=legacy.opt(key);
                    if(value!=null && !(value instanceof String))throw new IllegalArgumentException("Invalid migration value");
                }
            } catch(Exception error){
                android.util.Log.e("Kalori","Legacy migration read failed",error);
                Toast.makeText(this,"Eski kayıtlar okunamadı. Veriler korunuyor; uygulamayı yeniden açıp tekrar deneyin.",Toast.LENGTH_LONG).show();
                legacyCaptureBusy=false;
                return; // Do not certify an empty capture after a failed read.
            }
            try {
                JSONObject copies=new JSONObject(migrationPrefs.getString(LEGACY_PENDING,"{}"));
                copies.put(LEGACY_PAGES[capturedPage],new JSONObject(payload));
                // Do not leave this file origin before the captured copy is
                // durably saved; apply() cannot report a disk-write failure.
                if(!migrationPrefs.edit().putString(LEGACY_PENDING,copies.toString()).commit())
                    throw new IOException("Legacy snapshot could not be committed");
            } catch(Exception error){
                android.util.Log.e("Kalori","Legacy migration snapshot failed",error);
                Toast.makeText(this,"Eski kayıtlar saklanamadı. Veriler korunuyor; uygulamayı yeniden açıp tekrar deneyin.",Toast.LENGTH_LONG).show();
                legacyCaptureBusy=false;
                return; // A failed preference write must never advance the page.
            }
            legacyCaptureBusy=false;
            if(capturedPage+1<LEGACY_PAGES.length){
                try{
                    legacyPageIndex=capturedPage+1;
                    browser.loadUrl(LEGACY_ORIGIN+LEGACY_PAGES[legacyPageIndex]);
                }catch(RuntimeException error){
                    legacyPageIndex=capturedPage;
                    stopLegacyCaptureAfterNavigationError(browser,error);
                }
            } else {
                // Keep the last old-origin page retryable until the durable
                // capture-complete marker actually commits. Advancing the
                // index first leaves onPageFinished unable to retry after an
                // out-of-space or transient SharedPreferences failure.
                if(!commitMigrationFlag(LEGACY_CAPTURE_DONE)){
                    Toast.makeText(this,"Eski kayıtların aktarım hazırlığı kaydedilemedi. Veriler korunuyor; yeniden deneyin.",Toast.LENGTH_LONG).show();
                    return;
                }
                legacyPageIndex=LEGACY_PAGES.length;
                legacyNavigationAllowed=false;
                try{
                    browser.getSettings().setAllowFileAccess(false);
                    browser.loadUrl(ASSET_ORIGIN+"index.html");
                }catch(RuntimeException error){
                    stopLegacyCaptureAfterNavigationError(browser,error);
                }
            }
        });}
        catch(RuntimeException error){
            // A renderer may disappear before evaluateJavascript accepts a
            // task. No callback follows this synchronous failure, so a
            // retained busy guard would strand old local data until restart.
            legacyCaptureBusy=false;
            android.util.Log.e("Kalori","Legacy JavaScript capture could not start",error);
            Toast.makeText(this,"Eski kayıtlar okunamadı. Veriler korunuyor; uygulamayı yeniden açıp tekrar deneyin.",Toast.LENGTH_LONG).show();
        }
    }
    private void restoreLegacyStorage(WebView browser){
        if(migrationInProgress)return;
        try{
            if(migrationPrefs.getBoolean(LEGACY_DONE,false))return;
            // A premature in-page navigation to the HTTPS app is not proof
            // that the other five file-origin snapshots were captured.
            // Never mark migration complete from an empty/partial pending
            // payload before the durable six-page capture marker exists.
            if(!migrationPrefs.getBoolean(LEGACY_CAPTURE_DONE,false))return;
        }catch(RuntimeException error){
            // Wrong-typed or unreadable legacy preferences must not crash
            // the restore; never treat an unreadable completion bit as done.
            android.util.Log.e("Kalori","Legacy migration state unreadable",error);
            Toast.makeText(this,"Eski aktarım durumu okunamadı. Veriler korunuyor; yeniden deneyin.",Toast.LENGTH_LONG).show();
            return;
        }
        final String restoreUrl;
        try{restoreUrl=browser.getUrl();}
        catch(RuntimeException error){
            android.util.Log.e("Kalori","Legacy restore origin unreadable",error);
            Toast.makeText(this,"Aktarım sayfası okunamadı. Eski kayıtlar korunuyor; yeniden deneyin.",Toast.LENGTH_LONG).show();
            return;
        }
        if(restoreUrl==null || !restoreUrl.startsWith(ASSET_ORIGIN))return;
        migrationInProgress=true;
        try{
            final String payload=migrationPrefs.getString(LEGACY_PENDING,"{}");
            if(payload==null)throw new IllegalStateException("Legacy migration pending copy missing");
            final String quoted=JSONObject.quote(payload);
            String script="(function(){var written=[];try{var copies=JSON.parse("+quoted+"),saved=KaloriJournal.mergeLegacySnapshots(copies,{strict:true});"+
                "var keys=['kalori_journal_v1','kalori_food_library_v1','kalori_profile_v1','kalori_daily_plans_v1'],plan=[],validated=[];"+
                "for(var i=0;i<keys.length;i++){var key=keys[i],value=saved[key];"+
                "if(typeof value==='string'){var existing=localStorage.getItem(key);"+
                "if(existing===null)plan.push({key:key,value:value});"+
                "else if(existing!==value)throw Error('Legacy conflicts with HTTPS data');"+
                "validated.push({key:key,value:value});}}"+
                "for(var j=0;j<plan.length;j++){var next=plan[j];"+
                "if(localStorage.getItem(next.key)!==null)throw Error('Destination changed');"+
                // Track the intended write before invoking storage: some
                // providers may commit the bytes and then throw, and the
                // rollback must not forget that partially applied key.
                "written.push(next);localStorage.setItem(next.key,next.value);}"+
                "for(var k=0;k<validated.length;k++){var check=validated[k];"+
                "if(localStorage.getItem(check.key)!==check.value)throw Error('Destination changed after write');}"+
                "return true;}catch(error){for(var k=written.length-1;k>=0;k--){try{var item=written[k];"+
                "if(localStorage.getItem(item.key)===item.value)localStorage.removeItem(item.key);}"+
                "catch(ignore){}}return false;}})()";
        browser.evaluateJavascript(script,result->{
            if(browser!=view)return;
            migrationInProgress=false;
            // Back/navigation can move the WebView while the asynchronous
            // HTTPS restore script is running. Its old success reply must
            // not certify another page as migrated or reload a legacy URL.
            final String currentUrl;
            try{currentUrl=browser.getUrl();}
            catch(RuntimeException error){
                android.util.Log.e("Kalori","Legacy restore result origin unreadable",error);
                Toast.makeText(this,"Aktarım sayfası okunamadı. Eski veriler korunuyor; yeniden deneyin.",Toast.LENGTH_LONG).show();
                return;
            }
            if(!restoreUrl.equals(currentUrl)){
                Toast.makeText(this,"Aktarım sırasında sayfa değişti. Eski veriler korunuyor; uygulamayı yeniden açıp tekrar deneyin.",Toast.LENGTH_LONG).show();
                return;
            }
            if("true".equals(result)){
                if(!commitMigrationFlag(LEGACY_DONE)){
                    Toast.makeText(this,"Aktarımın tamamlandığı kaydedilemedi. Eski veriler korunuyor; yeniden deneyin.",Toast.LENGTH_LONG).show();
                    return;
                }
                // The renderer can detach after the async restore reply and
                // after the durable completion flag was committed. The
                // initiating evaluateJavascript try/catch is no longer on
                // the stack: late history cleanup/reload errors must not
                // crash the Activity or roll back successfully restored data.
                try{
                    browser.clearHistory();
                    browser.reload();
                }catch(RuntimeException error){
                    android.util.Log.e("Kalori","HTTPS migration view refresh failed",error);
                    Toast.makeText(this,"Kayıt aktarımı tamamlandı, ancak ekran yenilenemedi. Uygulamayı yeniden açın.",Toast.LENGTH_LONG).show();
                }
            } else {
                Toast.makeText(this,"Kayıt aktarımı tamamlanamadı. Eski veriler silinmedi.",Toast.LENGTH_LONG).show();
            }
        });}
        catch(RuntimeException error){
            migrationInProgress=false;
            android.util.Log.e("Kalori","Legacy JavaScript restore could not start",error);
            Toast.makeText(this,"Eski kayıtların aktarımı başlatılamadı. Veriler korunuyor; yeniden deneyin.",Toast.LENGTH_LONG).show();
        }
    }
    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        final boolean migrationDone;
        final boolean captureDone;
        try {
            migrationPrefs=getSharedPreferences(LEGACY_PREFS,MODE_PRIVATE);
            migrationDone=migrationPrefs.getBoolean(LEGACY_DONE,false);
            captureDone=!migrationDone && migrationPrefs.getBoolean(LEGACY_CAPTURE_DONE,false);
        } catch(RuntimeException error){
            // A wrong-typed/corrupt SharedPreferences entry may throw before
            // any WebView is loaded. Do not guess which storage origin owns
            // personal data or silently mark a migration as complete.
            android.util.Log.e("Kalori","Legacy migration startup state unreadable",error);
            try{
                view=new WebView(this);
                view.getSettings().setJavaScriptEnabled(false);
                view.getSettings().setAllowFileAccess(false);
                view.getSettings().setAllowContentAccess(false);
                view.getSettings().setBlockNetworkLoads(true);
                setContentView(view);
                view.loadDataWithBaseURL("about:blank",
                    "<!doctype html><html lang='tr'><head><meta name='viewport' content='width=device-width, initial-scale=1'></head>"+
                    "<body style='font:18px/1.5 sans-serif;max-width:36em;margin:32px auto;padding:0 20px'>"+
                    "<h1>Eski kayıtlar korunuyor</h1><p>Aktarım durumu okunamadığı için kayıtlar açılmadı. " +
                    "Verileriniz silinmedi veya değiştirilmedi.</p><p>Lütfen uygulamayı kapatıp yeniden açın.</p></body></html>",
                    "text/html","UTF-8",null);
            }catch(RuntimeException noticeError){
                // A detached renderer can also fail while the static
                // recovery notice is being created. Close this Activity
                // instead of crashing or opening an unverified data origin.
                android.util.Log.e("Kalori","Migration recovery notice unavailable",noticeError);
                Toast.makeText(this,"Eski kayıtlar korunuyor. Uygulamayı yeniden açın.",Toast.LENGTH_LONG).show();
                finish();
                return;
            }
            Toast.makeText(this,"Eski kayıtların aktarım durumu okunamadı. Veriler korunuyor; yeniden deneyin.",Toast.LENGTH_LONG).show();
            return;
        }
        // Only the initial, unfinished capture needs these six file-origin
        // pages. Android assets may still be special-cased when generic file
        // access is off; navigation to the stale origin must be forbidden once
        // the HTTPS diary is authoritative (or the capture is complete).
        legacyNavigationAllowed=!migrationDone&&!captureDone;
        view = new WebView(this);
        try{
            view.getSettings().setJavaScriptEnabled(true);
            view.getSettings().setUserAgentString(WebSettings.getDefaultUserAgent(this)+" Kalori/0.3.0 (+https://github.com/uysalayhan23/Kalori)");
            view.getSettings().setDomStorageEnabled(true);
            view.getSettings().setAllowFileAccess(!migrationDone && !captureDone);
            view.getSettings().setAllowContentAccess(true);
            view.getSettings().setAllowFileAccessFromFileURLs(false);
            view.getSettings().setAllowUniversalAccessFromFileURLs(false);
            view.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            view.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        }catch(RuntimeException error){
            // Renderer failure during setup precedes the guarded loadUrl().
            // Never leave a partially configured legacy editor available for
            // edits that cannot be certified by the durable HTTPS migration.
            stopLegacyCaptureAfterNavigationError(view,error);
            return;
        }
        try{
        // WebView bridge/client attachment may also fail after the initial
        // settings were accepted. None of these steps may leave an editable
        // legacy-origin page alive outside the durable capture sequence.
        view.addJavascriptInterface(new Object() {
            @JavascriptInterface public void saveBackup(String json) {
                if(activityDestroyed)return;
                if(json==null || json.length()>MAX_BACKUP_BYTES || json.getBytes(StandardCharsets.UTF_8).length>MAX_BACKUP_BYTES){
                    backupError("Yedek 10 MB sınırını aşıyor veya boş.");
                    return;
                }
                try {
                    JSONObject value=new JSONObject(json);
                    Object version=value.opt("version");
                    // The web UI exports a six-section v3 bundle. The old
                    // top-level entries/water check rejected every valid
                    // Android export before the document picker even opened.
                    if(!"kalori_backup_v3".equals(value.opt("format")) ||
                       !(version instanceof Number) || ((Number)version).doubleValue()!=3 ||
                       !(value.opt("journal") instanceof JSONObject) ||
                       !(value.opt("bp") instanceof JSONObject) ||
                       !(value.opt("period") instanceof JSONObject) ||
                       !(value.opt("profile") instanceof JSONObject) ||
                       !(value.opt("foods") instanceof JSONArray) ||
                       !(value.opt("plans") instanceof JSONObject)){
                        backupError("Yedek verisi geçerli değil.");return;
                    }
                    JSONObject journal=(JSONObject)value.opt("journal");
                    if(!(journal.opt("entries") instanceof JSONArray) ||
                       !(journal.opt("water") instanceof JSONObject)){
                        backupError("Yedek verisi geçerli değil.");return;
                    }
                } catch(Exception error){backupError("Yedek verisi okunamadı.");return;}
                runOnUiThread(()->{
                    if(activityDestroyed)return;
                    if(pendingBackup!=null){backupError("Önce açık yedekleme işlemini tamamlayın.");return;}
                    pendingBackup=json;
                    Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/json");
                    intent.putExtra(Intent.EXTRA_TITLE,"kalori-kayitlarim.json");
                    try {startActivityForResult(intent,BACKUP_SAVE_REQUEST);}
                    catch(RuntimeException error){
                        // A present SAF handler can also reject launch with a
                        // permission/security error. Do not crash or retain
                        // private nutrition and health backup bytes.
                        pendingBackup=null;
                        android.util.Log.e("Kalori","Backup document picker could not launch",error);
                        Toast.makeText(MainActivity.this,"Dosya kaydetme ekranı açılamadı.",Toast.LENGTH_LONG).show();
                    }
                });
            }
            @JavascriptInterface public void printReport(String html,String name){
                if(activityDestroyed)return;
                if(html==null || html.isEmpty() || html.getBytes(StandardCharsets.UTF_8).length>3_000_000){
                    backupError("PDF raporu çok büyük veya boş.");return;
                }
                final String jobName="Kalori-Tansiyon".equals(name)?"Kalori-Tansiyon":"Kalori-Adet-Takvimi";
                runOnUiThread(()->{
                    if(activityDestroyed)return;
                    WebView printable=null;
                    try{
                        // A previous health-report renderer may have detached
                        // after its print dialog closed. Its destroy() can
                        // throw; retire its reference first, then let the
                        // new user-initiated report proceed independently.
                        WebView previousPrintView=printView;
                        printView=null;
                        if(previousPrintView!=null){
                            try{previousPrintView.destroy();}
                            catch(RuntimeException error){
                                android.util.Log.e("Kalori","Previous PDF renderer destroy failed",error);
                            }
                        }
                        printable=new WebView(MainActivity.this);
                        printable.getSettings().setJavaScriptEnabled(false);
                        printable.getSettings().setBlockNetworkLoads(true);
                        // A printable HTML body must never load a private
                        // content provider or a local file as an image/CSS
                        // subresource. Network blocking alone does not
                        // disable Android's content:// and file:// access.
                        printable.getSettings().setAllowContentAccess(false);
                        printable.getSettings().setAllowFileAccess(false);
                        printable.getSettings().setAllowFileAccessFromFileURLs(false);
                        printable.getSettings().setAllowUniversalAccessFromFileURLs(false);
                        // WebView can dispatch the same completion more than once.
                        // Each user-triggered report must launch at most one print job.
                        final boolean[] printStarted={false};
                        printable.setWebViewClient(new WebViewClient(){
                            @Override public void onPageFinished(WebView loaded,String url){
                                // A fresh renderer can finish its provisional
                                // about:blank page before the HTML report. Do
                                // not launch system printing for that page or
                                // any unexpected navigation from this WebView.
                                if(loaded!=printView || printStarted[0] || !PRINT_REPORT_URL.equals(url))return;
                                printStarted[0]=true;
                                try{
                                    PrintManager manager=(PrintManager)getSystemService(Context.PRINT_SERVICE);
                                    if(manager==null)throw new IllegalStateException("Print service missing");
                                    manager.print(jobName,loaded.createPrintDocumentAdapter(jobName),new PrintAttributes.Builder().build());
                                }catch(Exception error){
                                    android.util.Log.e("Kalori","Print dialog unavailable",error);
                                    Toast.makeText(MainActivity.this,"PDF kaydetme ekranı açılamadı.",Toast.LENGTH_LONG).show();
                                }
                            }
                        });
                        printView=printable;
                        printable.loadDataWithBaseURL(PRINT_REPORT_URL,html,"text/html","UTF-8",null);
                    }catch(Exception error){
                        // A renderer may accept private HTML/navigation and
                        // THEN throw. Retire it before a delayed onPageFinished
                        // can unexpectedly print a report we just said failed.
                        // Also destroy partially configured private renderers.
                        if(printView==printable)printView=null;
                        if(printable!=null){
                            try{printable.stopLoading();}
                            catch(RuntimeException stopError){
                                android.util.Log.e("Kalori","Failed PDF renderer stop unavailable",stopError);
                            }
                            try{printable.destroy();}
                            catch(RuntimeException destroyError){
                                android.util.Log.e("Kalori","Failed PDF renderer destroy unavailable",destroyError);
                            }
                        }
                        android.util.Log.e("Kalori","Print report failed",error);
                        Toast.makeText(MainActivity.this,"PDF raporu hazırlanamadı.",Toast.LENGTH_LONG).show();
                    }
                });
            }
        },"KaloriAndroid");
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
                // Android returns both ACTION_OPEN_DOCUMENT results under the
                // same request code. Replacing an unfinished callback would
                // hand the first document (possibly a private v3 backup) to
                // a different input that did not select it. Leave the first
                // picker and its callback intact; cancel only the new request.
                if(uploadCallback!=null){
                    if(callback!=null){
                        try{callback.onReceiveValue(null);}
                        catch(RuntimeException error){
                            android.util.Log.e("Kalori","Overlapping file input callback failed",error);
                        }
                    }
                    Toast.makeText(MainActivity.this,"Önce açık dosya seçimini tamamlayın.",Toast.LENGTH_LONG).show();
                    // We resolved the new callback with null ourselves, so
                    // WebChromeClient must report handled to avoid a second
                    // default cancellation by the WebView implementation.
                    return true;
                }
                if(callback==null)return false;
                uploadCallback=callback;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                try { startActivityForResult(intent,FILE_PICKER_REQUEST);return true; }
                catch(RuntimeException error){
                    // SecurityException (for a protected document handler) is
                    // possible even when the chooser exists. Cancel the
                    // WebView callback so import remains retryable.
                    android.util.Log.e("Kalori","Import document picker could not launch",error);
                    finishFileChooser(null);
                    Toast.makeText(MainActivity.this,"Dosya seçimi açılamadı. Lütfen yeniden deneyin.",Toast.LENGTH_LONG).show();
                    return true; // callback already resolved with null
                }
            }
        });
        final WebViewAssetLoader assetLoader=new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        view.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request){
                // A renderer may detach while an asset request is in flight.
                // This callback can execute off the main thread, so neither
                // a malformed request nor an asset-loader exception may
                // crash the personal diary or trigger UI-only error handling.
                try{
                    if(request==null)return null;
                    Uri uri=request.getUrl();
                    return uri==null?null:assetLoader.shouldInterceptRequest(uri);
                }catch(RuntimeException error){
                    android.util.Log.e("Kalori","WebView asset request unreadable",error);
                    return null;
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                // The renderer or a malformed navigation parcel can throw
                // while Android supplies the URI, string or scheme. A bad
                // request must not crash the personal diary or launch a
                // browser for an origin that was never verified.
                final Uri uri;
                final String target;
                final boolean permittedExternal;
                try{
                    uri=request.getUrl();
                    target=uri.toString();
                    if(target.startsWith(ASSET_ORIGIN))return false;
                    // The six old file origins are opened only by our native
                    // loadUrl() capture sequence (which does not call this
                    // override). User links between old pages could reopen
                    // a source whose snapshot was already committed, making
                    // new meal edits silently vanish in the HTTPS restore.
                    // Block even same-page links during capture; native
                    // retries and the six-source snapshot loop still work.
                    if(legacyNavigationAllowed && target.startsWith(LEGACY_ORIGIN)){
                        Toast.makeText(MainActivity.this,"Eski kayıtlar aktarılıyor. Lütfen bekleyin.",Toast.LENGTH_LONG).show();
                        return true;
                    }
                    permittedExternal=request.isForMainFrame() && "https".equals(uri.getScheme());
                }catch(RuntimeException error){
                    android.util.Log.e("Kalori","WebView navigation metadata unreadable",error);
                    Toast.makeText(MainActivity.this,"Bağlantı adresi okunamadı. Lütfen yeniden deneyin.",Toast.LENGTH_LONG).show();
                    return true;
                }
                if (permittedExternal) {
                    try {startActivity(new Intent(Intent.ACTION_VIEW,uri));}
                    catch(android.content.ActivityNotFoundException error){
                        android.util.Log.w("Kalori","No HTTPS handler");
                        Toast.makeText(MainActivity.this,"Dış bağlantı açılamadı. Daha sonra yeniden deneyin.",Toast.LENGTH_LONG).show();
                    }
                    catch(RuntimeException error){
                        // A configured browser may exist but Android security
                        // policy can deny launching it. Keep private journal
                        // navigation on its trusted origin without crashing.
                        android.util.Log.e("Kalori","External HTTPS handler unavailable",error);
                        Toast.makeText(MainActivity.this,"Dış bağlantı açılamadı. Daha sonra yeniden deneyin.",Toast.LENGTH_LONG).show();
                    }
                }
                return true;
            }
            @Override public void onPageFinished(WebView browser,String url){
                // A failed renderer may report a missing navigation URL.
                // A queued callback from a retired WebView or destroyed
                // Activity must never execute migration JavaScript against
                // private data or block the active six-origin capture.
                if(activityDestroyed || browser==null || browser!=view || url==null)return;
                if(legacyPageIndex<LEGACY_PAGES.length && url.equals(LEGACY_ORIGIN+LEGACY_PAGES[legacyPageIndex])){
                    if(!legacyCaptureBusy){legacyCaptureBusy=true;readLegacyStorage(browser);}
                    return;
                }
                if(url.startsWith(ASSET_ORIGIN))restoreLegacyStorage(browser);
            }
        });
        setContentView(view);
        }catch(RuntimeException error){
            // A detached renderer can fail while installing the native
            // bridge, WebView clients or the Activity content. Close the
            // partially configured editor without updating any migration
            // marker or dropping records from the six old storage origins.
            stopLegacyCaptureAfterNavigationError(view,error);
            return;
        }
        try{
            if(!migrationDone){
                view.loadUrl(captureDone?ASSET_ORIGIN+"index.html":LEGACY_ORIGIN+LEGACY_PAGES[0]);
            }else{
                // The saved WebView history can predate the durable migration
                // flag (for example during Activity recreation). Never restore
                // an obsolete file:// page after HTTPS becomes authoritative.
                boolean validRestoredHistory=false;
                try{
                    Bundle previous=savedInstanceState==null?null:savedInstanceState.getBundle(WEBVIEW_STATE);
                    if(previous!=null){
                        validRestoredHistory=view.restoreState(previous)!=null &&
                            view.getUrl()!=null && view.getUrl().startsWith(ASSET_ORIGIN) &&
                            trustedSavedHistory(view);
                    }
                }catch(RuntimeException error){
                    // Bundle deserialization and WebView renderer restoration may
                    // both fail. Navigation state is disposable, not personal
                    // records: reopen the durable HTTPS journal instead.
                    android.util.Log.e("Kalori","WebView navigation restore failed",error);
                }
                if(!validRestoredHistory){
                    view.loadUrl(ASSET_ORIGIN+"index.html");
                }
            }
        }catch(RuntimeException error){
            // The very first loadUrl() can also throw after the new WebView
            // has been installed. Never crash or leave the legacy editor
            // accepting edits that a future HTTPS restore would not capture.
            stopLegacyCaptureAfterNavigationError(view,error);
        }
    }
    @Override protected void onSaveInstanceState(Bundle outState) {
        if(view!=null){
            try{
                Bundle webState=new Bundle();
                view.saveState(webState);
                outState.putBundle(WEBVIEW_STATE,webState);
            }catch(RuntimeException error){
                // WebView state is disposable navigation history. If its
                // renderer dies during Activity recreation, fall back to a
                // trusted start page; never abort lifecycle or touch storage.
                android.util.Log.e("Kalori","WebView navigation state unavailable",error);
            }
        }
        super.onSaveInstanceState(outState);
    }
    @Override protected void onPause() {
        // Android may background an Activity after the WebView renderer has
        // already detached. Navigation state is disposable; a renderer error
        // must not abort Activity lifecycle or touch durable user records.
        if(view!=null){
            try{view.onPause();}
            catch(RuntimeException error){android.util.Log.e("Kalori","WebView pause failed",error);}
        }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if(view!=null){
            try{view.onResume();}
            catch(RuntimeException error){android.util.Log.e("Kalori","WebView resume failed",error);}
        }
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==BACKUP_SAVE_REQUEST){
            String json=pendingBackup;pendingBackup=null;
            Uri selected=resultCode==RESULT_OK?readSafResultUri(data):null;
            if(selected!=null && json==null){
                Toast.makeText(this,"Uygulama yeniden açıldığı için yedekleme tamamlanamadı. Lütfen yeniden deneyin.",Toast.LENGTH_LONG).show();
            }
            if(selected!=null && json!=null){
                // readSafResultUri already validated this content URI in a
                // guarded single read. Do not re-query a possibly bad parcel.
                boolean saved=false;
                // SAF providers may leave stale trailing bytes in mode "w".
                // Explicit truncation keeps a shorter replacement JSON valid.
                try(OutputStream stream=getContentResolver().openOutputStream(selected,"wt")){
                    if(stream==null)throw new IOException("No output stream");
                    stream.write(json.getBytes(StandardCharsets.UTF_8));
                }
                catch(Exception error){android.util.Log.e("Kalori","Backup export failed",error);Toast.makeText(this,"Yedek kaydedilemedi. Farklı bir dosya konumu deneyin.",Toast.LENGTH_LONG).show();return;}
                saved=true;
                if(saved)Toast.makeText(this,"JSON yedeği kaydedildi.",Toast.LENGTH_SHORT).show();
            }
            return;
        }
        if(requestCode!=FILE_PICKER_REQUEST)return;
        if(uploadCallback!=null){
            Uri uri=resultCode==RESULT_OK?readSafResultUri(data):null;
            // readSafResultUri has already validated the SAF content scheme.
            // Never re-query a malformed Uri or pass untrusted schemes here.
            finishFileChooser(uri==null?null:new Uri[]{uri});
        } else if(resultCode==RESULT_OK){
            Toast.makeText(this,"Dosya seçimi uygulama yeniden açıldığı için tamamlanamadı. Tekrar seçin.",Toast.LENGTH_LONG).show();
        }
    }
    @Override public void onBackPressed() {
        if(view!=null){
            try{
                if(view.canGoBack() && trustedBackTarget(view)){
                    view.goBack();
                    return;
                }
            }catch(RuntimeException error){
                // A detached renderer may throw both when querying history
                // and when following it. Keep the native Back gesture usable;
                // no private journal or migration state is changed here.
                android.util.Log.e("Kalori","WebView back navigation unavailable",error);
            }
        }
        super.onBackPressed();
    }
    @Override public void onDestroy() {
        activityDestroyed=true;
        pendingBackup=null;
        if(uploadCallback!=null)finishFileChooser(null);
        // A renderer can detach just before Activity destruction: any one
        // WebView shutdown operation may throw. Retire both references first
        // so a stale callback cannot restart sensitive work, then try every
        // cleanup independently. An invalid main renderer must not leave a
        // separate private health PDF renderer alive or abort onDestroy().
        WebView view=this.view,printing=printView;
        this.view=null;printView=null;
        if(view!=null){
            try{view.stopLoading();}
            catch(RuntimeException error){android.util.Log.e("Kalori","WebView stop failed during teardown",error);}
            try{view.removeJavascriptInterface("KaloriAndroid");}
            catch(RuntimeException error){android.util.Log.e("Kalori","WebView bridge removal failed",error);}
            try{view.destroy();}
            catch(RuntimeException error){android.util.Log.e("Kalori","WebView destroy failed",error);}
        }
        if(printing!=null){
            try{printing.destroy();}
            catch(RuntimeException error){android.util.Log.e("Kalori","Private PDF renderer destroy failed",error);}
        }
        super.onDestroy();
    }
}
