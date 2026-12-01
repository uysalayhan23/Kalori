#!/usr/bin/env python3
"""Execute MainActivity result-handler behavior against disposable Android test stubs."""
import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("stubcheck", ROOT/"tools/check_android_java_stubs.py")
stubcheck = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stubcheck)

HARNESS = r'''
package com.kalori.journal;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.webkit.WebResourceRequest;
import android.webkit.WebBackForwardList;
import android.webkit.WebHistoryItem;
import android.webkit.WebSettings;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Arrays;

public final class ActivityBehaviorHarness {
 static class MigrationPrefs implements SharedPreferences {
   String pending="{}",durablePending="{}",failKey="";
   boolean throwCommit=false;
   boolean failReadPending=false;
   boolean failReadDone=false;
   boolean failReadCaptureDone=false;
   boolean captureComplete=false,migrationComplete=false;
   boolean durableCaptureComplete=false,durableMigrationComplete=false;
   int commits=0,applies=0;
   public boolean getBoolean(String key,boolean defaultValue){
      if("complete".equals(key)&&failReadDone)throw new ClassCastException("corrupt migration completion type");
      if("capture_complete".equals(key)&&failReadCaptureDone)throw new ClassCastException("corrupt capture completion type");
      return "capture_complete".equals(key)?captureComplete:"complete".equals(key)?migrationComplete:defaultValue;
   }
   public String getString(String key,String fallback){
     if("pending_json".equals(key)&&failReadPending)throw new ClassCastException("corrupt migration preference type");
     return "pending_json".equals(key)?pending:fallback;
   }
   public boolean contains(String key){return false;}
   public Editor edit(){return new Editor(){
     String key,value;Boolean flag;
     public Editor putBoolean(String k,boolean b){key=k;flag=b;return this;}
     public Editor putString(String k,String v){key=k;value=v;return this;}
     public Editor remove(String k){return this;}
     private void save(){if("pending_json".equals(key))pending=value;
       if("capture_complete".equals(key))captureComplete=flag;
       if("complete".equals(key))migrationComplete=flag;}
     public boolean commit(){
       commits++;save(); // Android changes memory before attempting disk I/O.
       if(key.equals(failKey)){
         if(throwCommit)throw new IllegalStateException("preference disk unavailable");
         return false;
       }
       if("pending_json".equals(key))durablePending=pending;
       if("capture_complete".equals(key))durableCaptureComplete=captureComplete;
       if("complete".equals(key))durableMigrationComplete=migrationComplete;
       return true;
     }
     // Mimic apply's optimistic in-memory success with a failed disk flush.
     public void apply(){applies++;save();}
   };}
 }
 static class ProbeWebView extends WebView {
   int navigations=0,reloads=0,clears=0,evaluations=0;
   boolean throwOnEvaluate=false;
   boolean throwOnLoadUrl=false;
   boolean throwOnDisableFileAccess=false,javascriptDisabled=false;
   boolean throwOnStopLoading=false,throwOnRemoveBridge=false,throwOnDestroy=false;
   boolean throwOnPause=false,throwOnResume=false;
   boolean throwOnCanGoBack=false,throwOnGoBack=false,hasHistory=false;
   boolean throwOnClearHistory=false,throwOnReload=false;
   int backNavigations=0;
   String[] backHistory;
   int backCurrentIndex=0;
   boolean delayJavascript=false,throwOnGetUrl=false;
   ValueCallback<String> pendingJavascriptCallback;
   String pendingJavascriptResult;
   int pauses=0,resumes=0;
   int removeBridgeCalls=0,destroyCalls=0;
   String lastUrl,divertDuringCapture,divertDuringRestore;
   Runnable beforeCaptureCallback;
   ProbeWebView(android.app.Activity a){super(a);}
   final WebSettings probeSettings=new WebSettings(){
     @Override public void setAllowFileAccess(boolean allowed){
       if(!allowed && throwOnDisableFileAccess)
         throw new IllegalStateException("WebView renderer detached before file-origin access disabled");
     }
     @Override public void setJavaScriptEnabled(boolean enabled){
       if(!enabled)javascriptDisabled=true;
     }
   };
   @Override public WebSettings getSettings(){return probeSettings;}
   @Override public void evaluateJavascript(String script,ValueCallback<String> callback){
     evaluations++;
     if(throwOnEvaluate)throw new IllegalStateException("WebView renderer detached");
     if(divertDuringCapture!=null && script.contains("JSON.stringify(data)"))
       lastUrl=divertDuringCapture; // Main-frame navigation races the delayed JS callback.
     if(divertDuringRestore!=null && script.contains("KaloriJournal.mergeLegacySnapshots"))
       lastUrl=divertDuringRestore; // Back/navigation races successful HTTPS restore.
     if(beforeCaptureCallback!=null && script.contains("JSON.stringify(data)"))beforeCaptureCallback.run();
     String result=script.contains("JSON.stringify(data)")?"\"{}\"":"true";
     if(delayJavascript){pendingJavascriptCallback=callback;pendingJavascriptResult=result;return;}
     callback.onReceiveValue(result);
   }
   void deliverJavascript(){
     ValueCallback<String> callback=pendingJavascriptCallback;
     String result=pendingJavascriptResult;
     pendingJavascriptCallback=null;pendingJavascriptResult=null;
     if(callback==null)throw new AssertionError("expected a pending asynchronous JS callback");
     callback.onReceiveValue(result);
   }
   @Override public void loadUrl(String url){
     if(throwOnLoadUrl)throw new IllegalStateException("WebView renderer detached before legacy page transition");
     navigations++;lastUrl=url;
   }
   @Override public String getUrl(){
     if(throwOnGetUrl)throw new IllegalStateException("renderer detached before asynchronous JS response");
     return lastUrl;
   }
   @Override public void reload(){
     if(throwOnReload)throw new IllegalStateException("renderer detached before HTTPS reload");
     reloads++;
   }
   @Override public void clearHistory(){
     if(throwOnClearHistory)throw new IllegalStateException("renderer detached before history cleanup");
     clears++;
   }
   @Override public void stopLoading(){
     if(throwOnStopLoading)throw new IllegalStateException("WebView renderer already detached");
   }
   @Override public void removeJavascriptInterface(String name){
     removeBridgeCalls++;
     if(throwOnRemoveBridge)throw new IllegalStateException("WebView bridge renderer dead");
   }
   @Override public void destroy(){
     destroyCalls++;
     if(throwOnDestroy)throw new IllegalStateException("WebView teardown failed");
   }
   @Override public void onPause(){
     pauses++;
     if(throwOnPause)throw new IllegalStateException("WebView renderer died during backgrounding");
   }
   @Override public void onResume(){
     resumes++;
     if(throwOnResume)throw new IllegalStateException("WebView renderer died during foregrounding");
   }
   @Override public boolean canGoBack(){
     if(throwOnCanGoBack)throw new IllegalStateException("WebView renderer died during back-history lookup");
     return hasHistory;
   }
   @Override public WebBackForwardList copyBackForwardList(){
     if(backHistory==null)return null;
     return new WebBackForwardList(){
       @Override public int getSize(){return backHistory.length;}
       @Override public int getCurrentIndex(){return backCurrentIndex;}
       @Override public WebHistoryItem getItemAtIndex(int index){
         if(index<0||index>=backHistory.length)return null;
         return new WebHistoryItem(){@Override public String getUrl(){return backHistory[index];}};
       }
     };
   }
   @Override public void goBack(){
     if(throwOnGoBack)throw new IllegalStateException("WebView renderer died during back navigation");
     backNavigations++;
     if(backHistory!=null && backCurrentIndex>0){
       backCurrentIndex--;
       lastUrl=backHistory[backCurrentIndex];
     }
   }
 }
 static void runMigration(MainActivity activity,String method,ProbeWebView browser)throws Exception{
   Method m=MainActivity.class.getDeclaredMethod(method,WebView.class);
   m.setAccessible(true);m.invoke(activity,browser);
 }
 static CheckActivity migrationActivity(MigrationPrefs prefs,ProbeWebView[] web)throws Exception{
   CheckActivity a=new CheckActivity();web[0]=new ProbeWebView(a);
   web[0].lastUrl="file:///android_asset/index.html";
   set(a,"view",web[0]);set(a,"migrationPrefs",prefs);return a;
 }
 static CheckActivity capturedMigrationActivity(MigrationPrefs prefs,ProbeWebView[] web)throws Exception{
   // A normal HTTPS restore starts only AFTER all six old file origins
   // have been durably captured. Keep capture-phase tests separate.
   prefs.captureComplete=true;
   return migrationActivity(prefs,web);
 }
 static class CheckActivity extends MainActivity {
   int opened=0,closed=0;
   int finishes=0;
   @Override public void finish(){finishes++;}
   boolean throwOnInitialContentView=false;
   @Override public void setContentView(Object content){
     if(throwOnInitialContentView)throw new IllegalStateException("renderer detached during initial content view");
   }
   int printRequests=0;
   boolean failWrite=false,failClose=false;
   boolean failPrefsLookup=false;
   boolean denyPickerLaunch=false;
   boolean denyExternalLaunch=false;
   int externalLaunches=0;
   int launchedPickers=0;
   MigrationPrefs startupPrefs;
   public void preserve(android.os.Bundle target){onSaveInstanceState(target);}
   public void pauseActivity(){onPause();}
   public void resumeActivity(){onResume();}
   ByteArrayOutputStream contents=new ByteArrayOutputStream();
   public void handle(int request,int result,Intent intent){onActivityResult(request,result,intent);}
   @Override public void startActivityForResult(Intent intent,int request){
     launchedPickers++;
     if(denyPickerLaunch)throw new SecurityException("document provider requires unavailable permission");
   }
   @Override public void startActivity(Intent intent){
     externalLaunches++;
     if(denyExternalLaunch)throw new SecurityException("policy denied external HTTPS handler");
   }
   @Override public SharedPreferences getSharedPreferences(String name,int mode){
     if(failPrefsLookup)throw new IllegalStateException("migration preference file unreadable");
     return startupPrefs;
   }
   @Override public Object getSystemService(String name){
     if(android.content.Context.PRINT_SERVICE.equals(name))return new android.print.PrintManager(){
       @Override public void print(String job,android.print.PrintDocumentAdapter adapter,android.print.PrintAttributes attributes){
         printRequests++;
       }
     };
     return null;
   }
   @Override public ContentResolver getContentResolver(){
      return new ContentResolver(){
         @Override public OutputStream openOutputStream(Uri uri,String mode){
            opened++;
            return new OutputStream(){
               public void write(int b)throws IOException {
                  if(failWrite)throw new IOException("failed write");
                  contents.write(b);
               }
               public void close()throws IOException {
                  closed++;
                  if(failClose)throw new IOException("failed close");
               }
            };
         }
      };
   }
 }
 // WebView's @JavascriptInterface runs on another thread; runOnUiThread
 // queues the picker/print work. Rotation can destroy that Activity before
 // the queued Runnable executes. The disposed Activity must not reopen a
 // picker or retain private v3 backup bytes after onDestroy clears them.
 static class QueuedActivity extends CheckActivity {
   java.util.List<Runnable> uiQueue=new java.util.ArrayList<>();
   @Override public void runOnUiThread(Runnable task){uiQueue.add(task);}
   void flush(){for(Runnable task:new java.util.ArrayList<>(uiQueue))task.run();uiQueue.clear();}
 }
 // SAF ContentProviders are permitted to leave the prior trailing bytes
 // when mode "w" is requested. An existing, larger JSON must never be
 // followed by stale bytes after the app reports a successful export.
 static class ExistingDocumentActivity extends CheckActivity {
   byte[] documentBytes=new byte[256];
   String openedMode="";
   int cursor=0;
   ExistingDocumentActivity(){Arrays.fill(documentBytes,(byte)'X');}
   @Override public ContentResolver getContentResolver(){return new ContentResolver(){
     @Override public OutputStream openOutputStream(Uri uri,String mode){
       openedMode=mode;
       if("wt".equals(mode))documentBytes=new byte[0];
       cursor=0;
       return new OutputStream(){@Override public void write(int value){
         if(cursor==documentBytes.length)documentBytes=Arrays.copyOf(documentBytes,cursor+1);
         documentBytes[cursor++]=(byte)value;
       }};
     }
   };}
 }
 static void set(MainActivity activity,String name,Object value)throws Exception{
   Field field=MainActivity.class.getDeclaredField(name);field.setAccessible(true);field.set(activity,value);
 }
 static Object get(MainActivity activity,String name)throws Exception{
   Field field=MainActivity.class.getDeclaredField(name);field.setAccessible(true);return field.get(activity);
 }
 static void check(boolean condition,String message){if(!condition)throw new AssertionError(message);}
 static Intent document(){
    return documentWithScheme("content");
 }
 static Intent documentWithScheme(String scheme){
    return new Intent("document"){@Override public Uri getData(){return new Uri(){
      @Override public String getScheme(){return scheme;}
    };}};
 }
 static Intent unreadableDocument(){
   // A corrupt/untrusted document-provider result can throw while the
   // Activity parses its URI. The old records and picker callback survive.
   return new Intent("document"){@Override public Uri getData(){
     throw new IllegalStateException("SAF result URI could not be unmarshalled");
   }};
 }
 static Intent unreadableSchemeDocument(){
   return new Intent("document"){@Override public Uri getData(){return new Uri(){
     @Override public String getScheme(){
       throw new IllegalStateException("corrupt provider URI scheme parcel");
     }
   };}};
 }
 static Intent oneShotSchemeDocument(){
   return new Intent("document"){@Override public Uri getData(){return new Uri(){
     int reads=0;
     @Override public String getScheme(){
       if(++reads>1)throw new IllegalStateException("provider URI became unreadable after first scheme read");
       return "content";
     }
   };}};
 }
 public static void main(String[] args)throws Exception{
   CheckActivity a=new CheckActivity();
   // Android SharedPreferences.getBoolean throws ClassCastException when an
   // older/corrupt preference holds a String. The initial Activity setup must
   // not crash before its protected restoreLegacyStorage() path even starts.
   for(String malformedKey:new String[]{"complete","capture_complete","preference_file"}){
     MigrationPrefs broken=new MigrationPrefs();
     broken.pending="{\"index.html\":{\"kalori_journal_v1\":\"precious records\"}}";
     broken.durablePending=broken.pending;
     broken.failReadDone="complete".equals(malformedKey);
     broken.failReadCaptureDone="capture_complete".equals(malformedKey);
     CheckActivity startup=new CheckActivity();
     startup.startupPrefs=broken;
     startup.failPrefsLookup="preference_file".equals(malformedKey);
     WebView.loadedUrls.clear();WebView.lastDataHtml=null;
     startup.onCreate(null);
     check(WebView.loadedUrls.isEmpty(),"unreadable "+malformedKey+" must not select either migration origin");
     check(WebView.lastDataHtml!=null && WebView.lastDataHtml.contains("Eski kayıt"),
       "unreadable "+malformedKey+" should display an accessible, static Turkish recovery notice");
     check(Boolean.FALSE.equals(android.webkit.WebSettings.javascriptEnabled) &&
       Boolean.FALSE.equals(android.webkit.WebSettings.fileAccessEnabled) &&
       Boolean.FALSE.equals(android.webkit.WebSettings.contentAccessEnabled) &&
       Boolean.TRUE.equals(android.webkit.WebSettings.networkBlocked),
       "unreadable "+malformedKey+" recovery notice must not access script, network or local files");
     check(broken.commits==0&&broken.durablePending.equals(broken.pending),
       "startup preference read error must not write, clear or certify old nutrition/health records");
   }
   // A corrupted migration preference already requires a fail-closed static
   // recovery notice. If its WebView renderer dies AFTER accepting that
   // notice HTML, onCreate must not crash or open either data origin.
   // The old private records and migration flags must stay untouched.
   MigrationPrefs brokenNoticePrefs=new MigrationPrefs();
   brokenNoticePrefs.pending="{\"index.html\":{\"kalori_journal_v1\":\"private original\"}}";
   brokenNoticePrefs.durablePending=brokenNoticePrefs.pending;
   brokenNoticePrefs.failReadDone=true;
   CheckActivity brokenNotice=new CheckActivity();brokenNotice.startupPrefs=brokenNoticePrefs;
   WebView.loadedUrls.clear();
   WebView.throwOnRecoveryNoticeLoad=true;
   int noticesBeforeRendererFailure=Toast.messages.size();
   try{brokenNotice.onCreate(null);}
   finally{WebView.throwOnRecoveryNoticeLoad=false;}
   check(brokenNotice.finishes==1 && WebView.loadedUrls.isEmpty() &&
     Boolean.FALSE.equals(android.webkit.WebSettings.javascriptEnabled) &&
     Boolean.FALSE.equals(android.webkit.WebSettings.fileAccessEnabled) &&
     Boolean.FALSE.equals(android.webkit.WebSettings.contentAccessEnabled) &&
     Boolean.TRUE.equals(android.webkit.WebSettings.networkBlocked) &&
     brokenNoticePrefs.commits==0 &&
     brokenNoticePrefs.pending.equals(brokenNoticePrefs.durablePending) &&
     Toast.messages.size()>noticesBeforeRendererFailure &&
     Toast.messages.get(Toast.messages.size()-1).contains("yeniden aç"),
     "renderer failure in static migration recovery notice must close safely and preserve private records");
   // A WebView renderer can die while Android is still configuring its
   // initial DOM storage setting, before loadUrl's existing guarded block.
   // Never crash or open an editable legacy origin after this setup failure;
   // all three durable migration states must remain untouched and retryable.
   for(int state=0;state<3;state++){
     MigrationPrefs initial=new MigrationPrefs();
     initial.captureComplete=state>=1;initial.migrationComplete=state==2;
     CheckActivity failedSetup=new CheckActivity();failedSetup.startupPrefs=initial;
     WebView.loadedUrls.clear();
     int beforeSetupNotice=Toast.messages.size();
     android.webkit.WebSettings.throwOnInitialDomStorage=true;
     try{failedSetup.onCreate(null);}
     finally{android.webkit.WebSettings.throwOnInitialDomStorage=false;}
     check(failedSetup.finishes==1 && WebView.loadedUrls.isEmpty() &&
       Boolean.FALSE.equals(android.webkit.WebSettings.javascriptEnabled) &&
       Boolean.FALSE.equals(android.webkit.WebSettings.fileAccessEnabled) &&
       initial.commits==0 && initial.captureComplete==(state>=1) &&
       initial.migrationComplete==(state==2) &&
       Toast.messages.size()>beforeSetupNotice &&
       Toast.messages.get(Toast.messages.size()-1).contains("yeniden aç"),
       "renderer failure during initial WebView settings must safely close without editing personal origins; state="+state);
   }
   // Renderer failures may occur after WebSettings configuration as well:
   // installing the native bridge/client or attaching the WebView.  These
   // failures precede the existing guarded loadUrl and must be fail-closed.
   for(String stage:new String[]{"bridge","client","content"}){
     for(int state=0;state<3;state++){
       MigrationPrefs initial=new MigrationPrefs();
       initial.captureComplete=state>=1;initial.migrationComplete=state==2;
       initial.pending="{\"index.html\":{\"kalori_journal_v1\":\"private record\"}}";
       initial.durablePending=initial.pending;
       CheckActivity failedSetup=new CheckActivity();failedSetup.startupPrefs=initial;
       WebView.loadedUrls.clear();
       int beforeSetupNotice=Toast.messages.size();
       WebView.throwOnInitialBridge="bridge".equals(stage);
       WebView.throwOnInitialClient="client".equals(stage);
       failedSetup.throwOnInitialContentView="content".equals(stage);
       try{failedSetup.onCreate(null);}
       finally{WebView.throwOnInitialBridge=false;WebView.throwOnInitialClient=false;}
       check(failedSetup.finishes==1 && WebView.loadedUrls.isEmpty() &&
         Boolean.FALSE.equals(android.webkit.WebSettings.javascriptEnabled) &&
         Boolean.FALSE.equals(android.webkit.WebSettings.fileAccessEnabled) &&
         initial.commits==0 && initial.captureComplete==(state>=1) &&
         initial.migrationComplete==(state==2) &&
         initial.pending.equals(initial.durablePending) &&
         Toast.messages.size()>beforeSetupNotice &&
         Toast.messages.get(Toast.messages.size()-1).contains("yeniden aç"),
         "renderer failure during initial "+stage+" must preserve legacy data and safely finish; state="+state);
     }
   }
   for(int state=0;state<3;state++){
     MigrationPrefs working=new MigrationPrefs();
     working.captureComplete=state>=1;working.migrationComplete=state==2;
     CheckActivity startup=new CheckActivity();startup.startupPrefs=working;
     WebView.loadedUrls.clear();WebView.lastDataHtml=null;
     startup.onCreate(null);
     check(WebView.loadedUrls.size()==1,"valid migration state must open exactly one home page");
     check(WebView.loadedUrls.get(0).equals(state==0?
       "file:///android_asset/index.html":"https://appassets.androidplatform.net/assets/index.html"),
       "normal unfinished/captured/completed migration origin must be unchanged");
     check(working.commits==0&&WebView.lastDataHtml==null,
       "valid startup must not rewrite preferences or display an error page");
   }
   // Renderer teardown can happen after the Activity has configured the
   // initial editor but before WebView accepts its first loadUrl(). This is
   // not a corrupt journal: the app must close the unsafe editor, preserve
   // every migration flag and explain how to reopen it, for all three states.
   for(int state=0;state<3;state++){
     MigrationPrefs startupData=new MigrationPrefs();
     startupData.captureComplete=state>=1;startupData.migrationComplete=state==2;
     CheckActivity initialLoadFailure=new CheckActivity();
     initialLoadFailure.startupPrefs=startupData;
     WebView.throwOnInitialLoad=true;
     int previousToastCount=Toast.messages.size();
     try{initialLoadFailure.onCreate(null);}
     finally{WebView.throwOnInitialLoad=false;}
     check(initialLoadFailure.finishes==1 &&
       Boolean.FALSE.equals(android.webkit.WebSettings.javascriptEnabled) &&
       Boolean.FALSE.equals(android.webkit.WebSettings.fileAccessEnabled) &&
       startupData.commits==0 &&
       startupData.migrationComplete==(state==2) && startupData.captureComplete==(state>=1) &&
       Toast.messages.size()>previousToastCount &&
       Toast.messages.get(Toast.messages.size()-1).contains("yeniden aç"),
       "failed initial WebView load must safely close editor, keep old records and show Turkish retry notice state="+state);
   }
   MigrationPrefs completedWithOldCorruption=new MigrationPrefs();
   completedWithOldCorruption.migrationComplete=true;
   completedWithOldCorruption.failReadCaptureDone=true;
   CheckActivity completedStartup=new CheckActivity();completedStartup.startupPrefs=completedWithOldCorruption;
   WebView.loadedUrls.clear();WebView.lastDataHtml=null;
   completedStartup.onCreate(null);
   check(WebView.loadedUrls.size()==1 &&
     "https://appassets.androidplatform.net/assets/index.html".equals(WebView.loadedUrls.get(0)),
     "already-complete migration must not need obsolete capture flag to open current records");
   // Android can ask an Activity to save state just as its WebView renderer
   // has disappeared. saveState() may throw; that must not crash Kalori or
   // turn an unrelated lifecycle event into a nutrition-record loss.
   MigrationPrefs rendererLostPrefs=new MigrationPrefs();
   rendererLostPrefs.migrationComplete=true;
   CheckActivity rendererLost=new CheckActivity();
   rendererLost.startupPrefs=rendererLostPrefs;
   rendererLost.onCreate(null);
   WebView.throwOnSave=true;
   rendererLost.preserve(new android.os.Bundle());
   WebView.throwOnSave=false;
   check(rendererLostPrefs.commits==0 && rendererLostPrefs.migrationComplete,
     "failed WebView state save must not rewrite durable migration flags or personal records");
   // Android may background/reopen the Activity after the renderer has
   // disappeared. WebView.onPause/onResume can then throw before Activity's
   // superclass lifecycle executes, taking the nutrition diary down with it.
   CheckActivity interruptedLifecycle=new CheckActivity();
   ProbeWebView detachedLifecycle=new ProbeWebView(interruptedLifecycle);
   detachedLifecycle.throwOnPause=true;
   detachedLifecycle.throwOnResume=true;
   MigrationPrefs lifecyclePrefs=new MigrationPrefs();
   lifecyclePrefs.migrationComplete=true;
   set(interruptedLifecycle,"migrationPrefs",lifecyclePrefs);
   set(interruptedLifecycle,"view",detachedLifecycle);
   interruptedLifecycle.pauseActivity();
   interruptedLifecycle.resumeActivity();
   check(detachedLifecycle.pauses==1 && detachedLifecycle.resumes==1 && lifecyclePrefs.commits==0,
     "dead renderer lifecycle must not crash Activity or alter durable migration/personal records");
   detachedLifecycle.throwOnPause=false;
   detachedLifecycle.throwOnResume=false;
   interruptedLifecycle.pauseActivity();
   interruptedLifecycle.resumeActivity();
   check(detachedLifecycle.pauses==2 && detachedLifecycle.resumes==2,
     "healthy resumed WebView must still receive future lifecycle calls");
   // Android's Back gesture can race a WebView renderer crash. Neither
   // reading history nor navigating it may take down the Activity; fall back
   // to native Back, without writing migration flags or personal records.
   CheckActivity backActivity=new CheckActivity();
   ProbeWebView backBrowser=new ProbeWebView(backActivity);
   MigrationPrefs backPrefs=new MigrationPrefs();
   backPrefs.migrationComplete=true;
   set(backActivity,"migrationPrefs",backPrefs);
   set(backActivity,"view",backBrowser);
   int beforeFallbacks=android.app.Activity.backFallbacks;
   backBrowser.throwOnCanGoBack=true;
   backActivity.onBackPressed();
   check(android.app.Activity.backFallbacks==beforeFallbacks+1 &&
     backBrowser.backNavigations==0 && backPrefs.commits==0,
     "renderer failure while checking WebView back history must use native Back safely");
   backBrowser.throwOnCanGoBack=false;
   backBrowser.hasHistory=true;
   backBrowser.lastUrl="https://appassets.androidplatform.net/assets/foods.html";
   backBrowser.backHistory=new String[]{
     "https://appassets.androidplatform.net/assets/index.html",
     "https://appassets.androidplatform.net/assets/foods.html"};
   backBrowser.backCurrentIndex=1;
   backBrowser.throwOnGoBack=true;
   backActivity.onBackPressed();
   check(android.app.Activity.backFallbacks==beforeFallbacks+2 &&
     backBrowser.backNavigations==0 && backPrefs.commits==0,
     "renderer failure during WebView back navigation must use native Back safely");
   backBrowser.throwOnGoBack=false;
   backActivity.onBackPressed();
   check(android.app.Activity.backFallbacks==beforeFallbacks+2 &&
     backBrowser.backNavigations==1,
     "healthy WebView navigation should remain in-app and not finish the Activity");
   backBrowser.hasHistory=false;
   backActivity.onBackPressed();
   check(android.app.Activity.backFallbacks==beforeFallbacks+3,
     "empty WebView history should preserve native Back fallback");
   // While the six old file-origin pages are being captured, Back can reopen
   // a page whose snapshot was ALREADY committed. A user can then edit that
   // stale page after capture, and the eventual HTTPS restore would certify
   // the earlier snapshot instead of the newly entered personal record.
   // Native Back safely exits; relaunch repeats capture from durable sources.
   CheckActivity pendingCaptureBack=new CheckActivity();
   ProbeWebView pendingCaptureBrowser=new ProbeWebView(pendingCaptureBack);
   MigrationPrefs pendingCapturePrefs=new MigrationPrefs();
   set(pendingCaptureBack,"migrationPrefs",pendingCapturePrefs);
   set(pendingCaptureBack,"view",pendingCaptureBrowser);
   set(pendingCaptureBack,"legacyNavigationAllowed",true);
   set(pendingCaptureBack,"legacyPageIndex",2);
   pendingCaptureBrowser.hasHistory=true;
   pendingCaptureBrowser.lastUrl="file:///android_asset/foods.html";
   pendingCaptureBrowser.backHistory=new String[]{
     "file:///android_asset/index.html",
     "file:///android_asset/meal-builder.html",
     "file:///android_asset/foods.html"};
   pendingCaptureBrowser.backCurrentIndex=2;
   int beforePendingCaptureFallbacks=android.app.Activity.backFallbacks;
   pendingCaptureBack.onBackPressed();
   check(pendingCaptureBrowser.backNavigations==0 &&
     android.app.Activity.backFallbacks==beforePendingCaptureFallbacks+1 &&
     pendingCapturePrefs.commits==0,
     "Back during legacy capture must not reopen a committed older diary source");
   // After six legacy file-origin snapshots have been durably captured, but
   // before HTTPS restoration has completed, the same live WebView can still
   // have old file:// entries behind the new HTTPS page. Back can traverse
   // history without shouldOverrideUrlLoading, reopening stale personal data.
   CheckActivity capturedBack=new CheckActivity();
   ProbeWebView capturedBackBrowser=new ProbeWebView(capturedBack);
   MigrationPrefs capturedBackPrefs=new MigrationPrefs();
   capturedBackPrefs.captureComplete=true;
   set(capturedBack,"migrationPrefs",capturedBackPrefs);
   set(capturedBack,"view",capturedBackBrowser);
   set(capturedBack,"legacyNavigationAllowed",false);
   capturedBackBrowser.hasHistory=true;
   capturedBackBrowser.lastUrl="https://appassets.androidplatform.net/assets/foods.html";
   capturedBackBrowser.backHistory=new String[]{
     "file:///android_asset/index.html", "https://appassets.androidplatform.net/assets/foods.html"};
   capturedBackBrowser.backCurrentIndex=1;
   int beforeCapturedFallbacks=android.app.Activity.backFallbacks;
   capturedBack.onBackPressed();
   check(capturedBackBrowser.backNavigations==0 &&
     android.app.Activity.backFallbacks==beforeCapturedFallbacks+1 && capturedBackPrefs.commits==0,
     "Back must never reopen a stale file-origin diary after capture completes");
   capturedBackBrowser.backHistory=new String[]{
     "file:///android_asset/profile.html",
     "https://appassets.androidplatform.net/assets/index.html",
     "https://appassets.androidplatform.net/assets/foods.html"};
   capturedBackBrowser.backCurrentIndex=2;
   capturedBack.onBackPressed();
   check(capturedBackBrowser.backNavigations==1 && capturedBackBrowser.backCurrentIndex==1,
     "Back may return between HTTPS pages even if older file pages remain deeper in history");
   capturedBack.onBackPressed();
   check(capturedBackBrowser.backNavigations==1 &&
     android.app.Activity.backFallbacks==beforeCapturedFallbacks+2,
     "subsequent Back must stop exactly before the stale file-origin entry");
   capturedBackBrowser.backHistory=new String[]{
     "https://appassets.androidplatform.net/assets/index.html",
     "https://appassets.androidplatform.net/assets/foods.html"};
   capturedBackBrowser.lastUrl="https://appassets.androidplatform.net/assets/foods.html";
   capturedBackBrowser.backCurrentIndex=1;
   capturedBack.onBackPressed();
   check(capturedBackBrowser.backNavigations==2 &&
     android.app.Activity.backFallbacks==beforeCapturedFallbacks+2,
     "HTTPS-only Back remains usable without altering migration markers");
   capturedBackBrowser.lastUrl="https://appassets.androidplatform.net/assets/foods.html";
   capturedBackBrowser.backCurrentIndex=1;
   capturedBackBrowser.backHistory=new String[]{
     "https://example.org/external", "https://appassets.androidplatform.net/assets/foods.html"};
   capturedBack.onBackPressed();
   check(capturedBackBrowser.backNavigations==2 &&
     android.app.Activity.backFallbacks==beforeCapturedFallbacks+3,
     "Back must not open an unrelated HTTPS origin inside the private diary WebView");
   capturedBackBrowser.backHistory=null;
   capturedBack.onBackPressed();
   check(capturedBackBrowser.backNavigations==2 &&
     android.app.Activity.backFallbacks==beforeCapturedFallbacks+4 && capturedBackPrefs.commits==0,
     "missing WebView history evidence must fail closed without touching personal records");
   // Android may recreate an Activity using WebView navigation history saved
   // while a legacy file:// page was still open. Migration may meanwhile
   // finish on disk, so blindly restoring that stale file-origin history
   // strands the user on an obsolete origin instead of HTTPS journal data.
   android.os.Bundle.savedWebState=new android.os.Bundle();
   WebView.restoredStateReturn=new android.webkit.WebBackForwardList();
   WebView.restoredStateUrl="file:///android_asset/foods.html";
   CheckActivity staleStateActivity=new CheckActivity();
   staleStateActivity.startupPrefs=new MigrationPrefs();
   staleStateActivity.startupPrefs.migrationComplete=true;
   WebView.loadedUrls.clear();
   staleStateActivity.onCreate(new android.os.Bundle());
   check(WebView.loadedUrls.size()==1 &&
     "https://appassets.androidplatform.net/assets/index.html".equals(WebView.loadedUrls.get(0)),
     "completed migration must discard saved file:// WebView history and reopen HTTPS records");
   // A normal saved HTTPS screen should still be restored in place.
   WebView.restoredStateUrl="https://appassets.androidplatform.net/assets/foods.html";
   WebView.restoredHistory=new String[]{"file:///android_asset/index.html", "https://appassets.androidplatform.net/assets/foods.html"};
   CheckActivity mixedOriginHistory=new CheckActivity();
   mixedOriginHistory.startupPrefs=new MigrationPrefs();
   mixedOriginHistory.startupPrefs.migrationComplete=true;
   WebView.loadedUrls.clear();
   mixedOriginHistory.onCreate(new android.os.Bundle());
   check(WebView.loadedUrls.size()==1 &&
     "https://appassets.androidplatform.net/assets/index.html".equals(WebView.loadedUrls.get(0)),
     "completed migration must reject mixed file/HTTPS saved Back history even when current page is HTTPS");
   WebView.restoredHistory=new String[]{"https://appassets.androidplatform.net/assets/index.html", "https://appassets.androidplatform.net/assets/foods.html"};
   CheckActivity goodStateActivity=new CheckActivity();
   goodStateActivity.startupPrefs=new MigrationPrefs();
   goodStateActivity.startupPrefs.migrationComplete=true;
   WebView.loadedUrls.clear();
   goodStateActivity.onCreate(new android.os.Bundle());
   check(WebView.loadedUrls.isEmpty(),
     "completed migration should preserve legitimate HTTPS saved navigation history");
   // Android can hand back an unreadable WebView saved-state bundle after a
   // renderer failure or OS-driven recreation. Navigation state is disposable;
   // a restoreState exception must not hide the durable HTTPS nutrition log.
   WebView.throwOnRestore=true;
   CheckActivity corruptRestore=new CheckActivity();
   MigrationPrefs corruptRestorePrefs=new MigrationPrefs();
   corruptRestorePrefs.migrationComplete=true;
   corruptRestore.startupPrefs=corruptRestorePrefs;
   WebView.loadedUrls.clear();
   corruptRestore.onCreate(new android.os.Bundle());
   WebView.throwOnRestore=false;
   check(WebView.loadedUrls.size()==1 &&
     "https://appassets.androidplatform.net/assets/index.html".equals(WebView.loadedUrls.get(0)),
     "bad saved WebView state must reopen the trusted HTTPS journal without crashing");
   check(corruptRestorePrefs.commits==0 && corruptRestorePrefs.migrationComplete,
     "corrupt navigation state must not change old data or migration flags");
   android.os.Bundle.throwOnGetWebState=true;
   CheckActivity unreadableBundle=new CheckActivity();
   MigrationPrefs unreadableBundlePrefs=new MigrationPrefs();
   unreadableBundlePrefs.migrationComplete=true;
   unreadableBundle.startupPrefs=unreadableBundlePrefs;
   WebView.loadedUrls.clear();
   unreadableBundle.onCreate(new android.os.Bundle());
   android.os.Bundle.throwOnGetWebState=false;
   check(WebView.loadedUrls.size()==1 &&
     "https://appassets.androidplatform.net/assets/index.html".equals(WebView.loadedUrls.get(0)),
     "unreadable saved Bundle must safely reopen HTTPS records");
   check(unreadableBundlePrefs.commits==0,
     "reading a corrupt saved Bundle must never rewrite migration state");
   android.os.Bundle.savedWebState=null;
   WebView.restoredStateReturn=null;
   WebView.restoredStateUrl=null;
   WebView.restoredHistory=null;
   // Android may reject an external HTTPS ACTION_VIEW with a security policy
   // exception even when a browser exists. Tapping an attribution/source
   // link must not crash the nutrition journal or navigate its WebView away.
   CheckActivity blockedExternal=new CheckActivity();
   blockedExternal.startupPrefs=new MigrationPrefs();
   blockedExternal.startupPrefs.migrationComplete=true;
   blockedExternal.onCreate(null);
   blockedExternal.denyExternalLaunch=true;
   int priorExternalToast=Toast.messages.size();
   WebResourceRequest externalRequest=new WebResourceRequest(){
     public Uri getUrl(){return new Uri(){
       @Override public String getScheme(){return "https";}
       @Override public String toString(){return "https://example.org/source";}
     };}
     public boolean isForMainFrame(){return true;}
   };
   check(WebView.lastWebViewClient.shouldOverrideUrlLoading(null,externalRequest),
     "external HTTPS navigation must remain outside the private journal WebView");
   check(blockedExternal.externalLaunches==1 && Toast.messages.size()>priorExternalToast &&
     Toast.messages.get(Toast.messages.size()-1).contains("bağlantı"),
     "denied HTTPS handler must explain the failure in Turkish without crashing");
   blockedExternal.denyExternalLaunch=false;
   check(WebView.lastWebViewClient.shouldOverrideUrlLoading(null,externalRequest) &&
     blockedExternal.externalLaunches==2,
     "a later permitted external link should remain retryable");
   // Once old file-origin records have migrated, an in-page link to an
   // android_asset URL must not reopen the obsolete, separately stored diary.
   // Android's special android_asset path may bypass general file-access
   // restrictions, so the navigation decision itself must reject it.
   WebResourceRequest oldOriginRequest=new WebResourceRequest(){
     public Uri getUrl(){return new Uri(){
       @Override public String getScheme(){return "file";}
       @Override public String toString(){return "file:///android_asset/foods.html";}
     };}
     public boolean isForMainFrame(){return true;}
   };
   check(WebView.lastWebViewClient.shouldOverrideUrlLoading(null,oldOriginRequest),
     "completed HTTPS migration must block navigation back to the obsolete file origin");
   CheckActivity capturedOldOrigin=new CheckActivity();
   capturedOldOrigin.startupPrefs=new MigrationPrefs();
   capturedOldOrigin.startupPrefs.captureComplete=true;
   capturedOldOrigin.onCreate(null);
   check(WebView.lastWebViewClient.shouldOverrideUrlLoading(null,oldOriginRequest),
     "durably captured legacy pages must remain blocked while HTTPS restore is still pending");
   CheckActivity capturingOldOrigin=new CheckActivity();
   capturingOldOrigin.startupPrefs=new MigrationPrefs();
   capturingOldOrigin.onCreate(null);
   // Initial six-page capture is driven by native loadUrl(), never by
   // user-initiated links. An old page can contain normal cross-page links;
   // once a source was captured, following one can expose its stale editor.
   // New entries made there would be absent from the durable snapshot later
   // certified as the HTTPS diary. Fail closed for all user file:// links,
   // including a previous page, a future page, and the current page.
   set(capturingOldOrigin,"legacyPageIndex",2);
   for(String legacyUrl:new String[]{
     "file:///android_asset/index.html",
     "file:///android_asset/foods.html",
     "file:///android_asset/profile.html"
   }){
     WebResourceRequest link=new WebResourceRequest(){
       public Uri getUrl(){return new Uri(){
         @Override public String getScheme(){return "file";}
         @Override public String toString(){return legacyUrl;}
       };}
       public boolean isForMainFrame(){return true;}
     };
     check(WebView.lastWebViewClient.shouldOverrideUrlLoading(null,link),
       "user link must not reopen/cross a legacy file-origin editor during six-page capture: "+legacyUrl);
   }
   check(capturingOldOrigin.startupPrefs.commits==0,
     "blocked legacy link must never alter captured raw sources or migration flags");
   // A WebView navigation callback can race a renderer teardown or receive
   // an unreadable parcel. Broken request/URI metadata must not crash the
   // Android Activity or navigate away from the trusted private origin.
   int linksBeforeBroken=blockedExternal.externalLaunches;
   int brokenLinkToasts=Toast.messages.size();
   WebResourceRequest brokenNavigation=new WebResourceRequest(){
     public Uri getUrl(){throw new IllegalStateException("stale renderer navigation metadata");}
     public boolean isForMainFrame(){return true;}
   };
   check(WebView.lastWebViewClient.shouldOverrideUrlLoading(null,brokenNavigation),
     "unreadable WebView navigation request must be blocked without crashing");
   WebResourceRequest brokenScheme=new WebResourceRequest(){
     public Uri getUrl(){return new Uri(){
       @Override public String toString(){return "https://example.org/source";}
       @Override public String getScheme(){throw new SecurityException("URI parcel unreadable");}
     };}
     public boolean isForMainFrame(){return true;}
   };
   check(WebView.lastWebViewClient.shouldOverrideUrlLoading(null,brokenScheme),
     "unreadable HTTPS scheme must not crash or open an unverified target");
   check(blockedExternal.externalLaunches==linksBeforeBroken &&
     Toast.messages.size()>brokenLinkToasts,
     "corrupt navigation metadata must not launch an external app and must explain retry in Turkish");
   // The same stale renderer can deliver a resource interception request
   // whose URI accessor fails. This callback runs off the UI thread:
   // it must not crash the Activity while recovering the private journal.
   check(WebView.lastWebViewClient.shouldInterceptRequest(null,brokenNavigation)==null,
     "stale WebView asset request must fail closed without crashing the renderer");
   check(WebView.lastWebViewClient.shouldInterceptRequest(null,null)==null,
     "missing WebView asset request must not abort the app asset loader");
   WebView.lastWebViewClient.onPageFinished(null,null);
   check(blockedExternal.externalLaunches==linksBeforeBroken,
     "a null finished page from a stale renderer must not trigger navigation");
   // A SAF picker can exist yet reject launch with a SecurityException. A
   // failed external Activity must not strand file import or retain private
   // backup bytes; both requests must work again after the restriction ends.
   CheckActivity deniedPicker=new CheckActivity();
   deniedPicker.startupPrefs=new MigrationPrefs();
   deniedPicker.startupPrefs.migrationComplete=true;
   deniedPicker.denyPickerLaunch=true;
   deniedPicker.onCreate(null);
   final int[] deniedFileResponses={0};
   boolean fileHandled=WebView.lastChromeClient.onShowFileChooser(null,value->{
     deniedFileResponses[0]++;
     check(value==null,"denied SAF file chooser must return no URI");
   },new android.webkit.WebChromeClient.FileChooserParams());
   check(fileHandled&&deniedFileResponses[0]==1&&get(deniedPicker,"uploadCallback")==null,
     "cancelled SAF input must return handled when its callback was explicitly resolved");
   check(Toast.messages.get(Toast.messages.size()-1).contains("Dosya seçimi"),
     "denied SAF import should explain how to retry in Turkish");
   deniedPicker.denyPickerLaunch=false;
   final int[] retriedFileResponses={0};
   check(WebView.lastChromeClient.onShowFileChooser(null,value->{
     retriedFileResponses[0]++;
     check(value==null,"retry cancellation must return no URI");
   },new android.webkit.WebChromeClient.FileChooserParams()),
     "file picker must launch normally after a denied provider is fixed");
   deniedPicker.handle(301,0,null);
   check(retriedFileResponses[0]==1&&get(deniedPicker,"uploadCallback")==null,
     "file import must be retryable after SAF provider permission failure");

   // Two file inputs can request SAF almost simultaneously. A single Android
   // request code cannot distinguish the first provider's result from the
   // second if a new picker replaces the pending callback. The first private
   // JSON must never be delivered to a different input/restore request.
   CheckActivity overlappingPicker=new CheckActivity();
   overlappingPicker.startupPrefs=new MigrationPrefs();
   overlappingPicker.startupPrefs.migrationComplete=true;
   overlappingPicker.onCreate(null);
   final int[] firstResults={0},secondResults={0};
   check(WebView.lastChromeClient.onShowFileChooser(null,value->{
     firstResults[0]++;check(value!=null&&value.length==1,
       "original SAF selection must reach the original WebView input");
   },new android.webkit.WebChromeClient.FileChooserParams()),
     "first SAF JSON picker should launch normally");
   check(overlappingPicker.launchedPickers==1 && get(overlappingPicker,"uploadCallback")!=null,
     "first SAF picker must remain pending until its own selection");
   check(WebView.lastChromeClient.onShowFileChooser(null,value->{
     secondResults[0]++;check(value==null,"overlapping input must receive no stale provider URI");
   },new android.webkit.WebChromeClient.FileChooserParams()) &&
     overlappingPicker.launchedPickers==1 && firstResults[0]==0 && secondResults[0]==1,
     "second SAF request must not replace a pending callback or start another indistinguishable picker");
   check(WebView.lastChromeClient.onShowFileChooser(null,value->{
     throw new IllegalStateException("second input renderer detached");
   },new android.webkit.WebChromeClient.FileChooserParams()) &&
     overlappingPicker.launchedPickers==1 && firstResults[0]==0,
     "throwing second input callback must never cancel the original pending SAF selection");
   overlappingPicker.handle(301,-1,document());
   check(firstResults[0]==1 && secondResults[0]==1 && get(overlappingPicker,"uploadCallback")==null,
     "first provider result must reach only the original input; a later input remains safely cancelled");

   CheckActivity deniedBackup=new CheckActivity();
   deniedBackup.startupPrefs=new MigrationPrefs();
   deniedBackup.startupPrefs.migrationComplete=true;
   deniedBackup.denyPickerLaunch=true;
   deniedBackup.onCreate(null);
   String sixSectionBackup="{\"format\":\"kalori_backup_v3\",\"version\":3,"+
      "\"journal\":{\"entries\":[],\"water\":{}},\"bp\":{},\"period\":{},"+
      "\"profile\":{},\"foods\":[],\"plans\":{}}";
   Method saveBackup=WebView.lastJavascriptInterface.getClass().getDeclaredMethod("saveBackup",String.class);
   saveBackup.setAccessible(true);
   saveBackup.invoke(WebView.lastJavascriptInterface,sixSectionBackup);
   check(deniedBackup.launchedPickers==1&&get(deniedBackup,"pendingBackup")==null&&deniedBackup.opened==0,
     "SAF SecurityException must release pending private v3 backup without writing or crashing");
   check(Toast.messages.get(Toast.messages.size()-1).contains("Dosya kaydetme ekranı açılamadı"),
     "denied SAF backup should explain the failed picker in Turkish");
   deniedBackup.denyPickerLaunch=false;
   saveBackup.invoke(WebView.lastJavascriptInterface,sixSectionBackup);
   check(deniedBackup.launchedPickers==2&&sixSectionBackup.equals(get(deniedBackup,"pendingBackup")),
     "v3 backup must launch on retry after a provider permission failure");
   deniedBackup.handle(302,0,null);
   check(get(deniedBackup,"pendingBackup")==null,"backup cancellation after retry must release bytes");

   QueuedActivity retired=new QueuedActivity();
   retired.startupPrefs=new MigrationPrefs();retired.startupPrefs.migrationComplete=true;
   retired.onCreate(null);
   Object retiredBridge=WebView.lastJavascriptInterface;
   Method retiredSave=retiredBridge.getClass().getDeclaredMethod("saveBackup",String.class);
   Method retiredPrint=retiredBridge.getClass().getDeclaredMethod("printReport",String.class,String.class);
   retiredSave.setAccessible(true);retiredPrint.setAccessible(true);
   retiredSave.invoke(retiredBridge,sixSectionBackup);
   retiredPrint.invoke(retiredBridge,"<h1>Private health report</h1>","Kalori-Tansiyon");
   check(retired.uiQueue.size()==2,"bridge jobs must be queued before Activity destruction");
   retired.onDestroy();
   retired.flush();
   check(retired.launchedPickers==0 && get(retired,"pendingBackup")==null && get(retired,"printView")==null,
     "queued bridge jobs must not relaunch document picker, retain private backup or create PDF after destruction");
   retiredSave.invoke(retiredBridge,sixSectionBackup);
   retiredPrint.invoke(retiredBridge,"<h1>Private health report</h1>","Kalori-Tansiyon");
   check(retired.uiQueue.isEmpty(),
     "stale JavaScript bridge must not enqueue new work holding private data on a destroyed Activity");
   QueuedActivity active=new QueuedActivity();
   active.startupPrefs=new MigrationPrefs();active.startupPrefs.migrationComplete=true;
   active.onCreate(null);
   Object activeBridge=WebView.lastJavascriptInterface;
   Method activeSave=activeBridge.getClass().getDeclaredMethod("saveBackup",String.class);
   activeSave.setAccessible(true);activeSave.invoke(activeBridge,sixSectionBackup);
   active.flush();
   check(active.launchedPickers==1 && sixSectionBackup.equals(get(active,"pendingBackup")),
     "living Activity must still launch SAF picker and retain backup only until result");
   active.handle(302,0,null);
   check(get(active,"pendingBackup")==null,"living Activity cancellation must release backup bytes");
   // HTML handed to the PDF bridge is rendered in a separate WebView. Even
   // with JavaScript and network blocked, its default content:// access can
   // silently embed local provider data in a health PDF. The report renderer
   // must never resolve file:// or content:// subresources.
   Method activePrint=activeBridge.getClass().getDeclaredMethod("printReport",String.class,String.class);
   activePrint.setAccessible(true);
   activePrint.invoke(activeBridge,
     "<img src='content://private.provider/medical'><img src='file:///sdcard/records'>",
     "Kalori-Tansiyon");
   active.flush();
   check(get(active,"printView")!=null,
     "health PDF must still prepare in a living Activity");
   check(Boolean.FALSE.equals(android.webkit.WebSettings.contentAccessEnabled) &&
     Boolean.FALSE.equals(android.webkit.WebSettings.fileAccessEnabled) &&
     Boolean.FALSE.equals(android.webkit.WebSettings.javascriptEnabled) &&
     Boolean.TRUE.equals(android.webkit.WebSettings.networkBlocked),
     "PDF report WebView must block local content/file sources as well as JavaScript and network");
   // WebView may report the same completed document more than once. A single
   // PDF button tap must not open duplicate system print dialogs, even when
   // onPageFinished is delivered twice for the same renderer.
   WebView printed=(WebView)get(active,"printView");
   // A new WebView can complete its initial about:blank page, or receive a
   // redirected/non-report completion, before the actual private HTML body
   // finishes. Printing on that event yields a blank or unrelated report.
   WebView.lastWebViewClient.onPageFinished(printed,"about:blank");
   WebView.lastWebViewClient.onPageFinished(printed,"https://unrelated.example/empty");
   check(active.printRequests==0,
     "health PDF must not print before its trusted report URL completes");
   WebView.lastWebViewClient.onPageFinished(printed,"https://appassets.androidplatform.net/assets/print/");
   WebView.lastWebViewClient.onPageFinished(printed,"https://appassets.androidplatform.net/assets/print/");
   check(active.printRequests==1,
     "one health PDF request must launch only one print dialog despite duplicate page-finished callbacks");
   activePrint.invoke(activeBridge,"<h1>Yeni dönem raporu</h1>","Kalori-Adet-Takvimi");
   active.flush();
   printed=(WebView)get(active,"printView");
   WebView.lastWebViewClient.onPageFinished(printed,"https://appassets.androidplatform.net/assets/print/");
   check(active.printRequests==2,"a new explicit PDF request must still open its own print dialog");

   // A detached PDF renderer may throw during destroy while the person
   // requests the next blood-pressure/period PDF. Its stale failure must
   // not permanently block subsequent explicit printing of private data.
   ProbeWebView detachedPdf=new ProbeWebView(active);
   detachedPdf.throwOnDestroy=true;
   set(active,"printView",detachedPdf);
   activePrint.invoke(activeBridge,"<h1>Tansiyon geçmişi</h1>","Kalori-Tansiyon");
   active.flush();
   WebView recoveredPdf=(WebView)get(active,"printView");
   check(detachedPdf.destroyCalls==1 && recoveredPdf!=null && recoveredPdf!=detachedPdf,
     "old detached PDF renderer must not prevent a new explicit PDF export");
   WebView.lastWebViewClient.onPageFinished(recoveredPdf,"https://appassets.androidplatform.net/assets/print/");
   check(active.printRequests==3,
     "recovered PDF renderer must launch exactly one new print dialog");

   // A damaged WebView renderer can schedule the private HTML navigation
   // and THEN throw from loadDataWithBaseURL. The bridge has already told
   // the person PDF preparation failed. A late onPageFinished must not open
   // a surprise system print dialog exposing the superseded private report.
   CheckActivity failedPdfLoad=new CheckActivity();
   failedPdfLoad.startupPrefs=new MigrationPrefs();
   failedPdfLoad.startupPrefs.migrationComplete=true;
   failedPdfLoad.onCreate(null);
   Object failedPdfBridge=WebView.lastJavascriptInterface;
   Method failedPdfPrint=failedPdfBridge.getClass().getDeclaredMethod("printReport",String.class,String.class);
   failedPdfPrint.setAccessible(true);
   int destroyedBefore=WebView.destroyedPdfCount;
   WebView.throwAfterPdfLoad=true;
   failedPdfPrint.invoke(failedPdfBridge,"<p>Eski hassas tansiyon notu</p>","Kalori-Tansiyon");
   WebView.throwAfterPdfLoad=false;
   WebView failedRenderer=WebView.lastConstructed;
   check(get(failedPdfLoad,"printView")==null && WebView.destroyedPdfCount==destroyedBefore+1,
     "failed PDF HTML load must retire and destroy renderer holding private report bytes");
   WebView.lastWebViewClient.onPageFinished(failedRenderer,"https://appassets.androidplatform.net/assets/print/");
   check(failedPdfLoad.printRequests==0,
     "delayed page-finished from failed private report must never open a surprise print dialog");
   failedPdfPrint.invoke(failedPdfBridge,"<p>Yeni doğrulanmış tansiyon raporu</p>","Kalori-Tansiyon");
   WebView validRenderer=WebView.lastConstructed;
   WebView.lastWebViewClient.onPageFinished(validRenderer,"https://appassets.androidplatform.net/assets/print/");
   check(failedPdfLoad.printRequests==1,
     "subsequent deliberate PDF request must still print exactly once after a failed load");

   final int[] responses={0};
   ValueCallback<Uri[]> callback=value->{responses[0]++;check(value==null,"cancel should return null");};
   set(a,"uploadCallback",callback);
   a.handle(301,0,null);
   check(responses[0]==1,"picker callback not called on cancellation");
   check(get(a,"uploadCallback")==null,"picker callback not released");

   // A WebView upload callback can become stale after navigation or a
   // renderer failure. Its exception must never crash the Activity or keep
   // the old callback installed, preventing all later SAF imports.
   final int[] brokenPickerResponses={0};
   set(a,"uploadCallback",(ValueCallback<Uri[]>)value->{brokenPickerResponses[0]++;throw new IllegalStateException("renderer gone");});
   a.handle(301,-1,document());
   check(brokenPickerResponses[0]==1,"stale upload callback invoked once");
   check(get(a,"uploadCallback")==null,"throwing upload callback must release pending picker");
   check(Toast.messages.get(Toast.messages.size()-1).contains("Dosya seçimi"),
     "failed callback must tell the user to select the import file again");

   // A third-party document-handler result can carry a non-SAF file or
   // network URI. Never hand an untrusted scheme to WebView's file chooser.
   for(String scheme:new String[]{"file","https"}){
     final int[] unsafeImports={0};
     set(a,"uploadCallback",(ValueCallback<Uri[]>)value->{
       unsafeImports[0]++;check(value==null,"non-SAF "+scheme+" must not reach WebView input");
     });
     a.handle(301,-1,documentWithScheme(scheme));
     check(unsafeImports[0]==1&&get(a,"uploadCallback")==null,
       "non-SAF import "+scheme+" must cancel pending picker without retaining callback");
     check(Toast.messages.get(Toast.messages.size()-1).toLowerCase(java.util.Locale.ROOT).contains("güvenli"),
       "invalid SAF import URI should explain to select a safe document");
   }
   final int[] unreadableImportResponses={0};
   set(a,"uploadCallback",(ValueCallback<Uri[]>)value->{
     unreadableImportResponses[0]++;
     check(value==null,"unreadable SAF URI must cancel import without exposing any file");
   });
   a.handle(301,-1,unreadableDocument());
   check(unreadableImportResponses[0]==1 && get(a,"uploadCallback")==null,
     "unreadable SAF import result must not crash or strand file chooser callback");
   check(Toast.messages.get(Toast.messages.size()-1).contains("Belge"),
     "unreadable SAF import should show a Turkish document retry notice");
   // Some third-party SAF providers return a non-null Uri whose getScheme()
   // itself throws. Do not crash before cancelling the WebView input callback.
   final int[] brokenSchemeImports={0};
   set(a,"uploadCallback",(ValueCallback<Uri[]>)value->{
     brokenSchemeImports[0]++;check(value==null,"unreadable Uri scheme cannot reach WebView");
   });
   a.handle(301,-1,unreadableSchemeDocument());
   check(brokenSchemeImports[0]==1&&get(a,"uploadCallback")==null,
     "unreadable SAF import URI scheme must cancel chooser and preserve retry");
   final int[] oneShotImports={0};
   set(a,"uploadCallback",(ValueCallback<Uri[]>)value->{
     oneShotImports[0]++;check(value!=null&&value.length==1,
       "verified SAF URI must not be examined again after validation");
   });
   a.handle(301,-1,oneShotSchemeDocument());
   check(oneShotImports[0]==1&&get(a,"uploadCallback")==null,
     "a one-shot verified SAF import URI must remain importable");
   // Some document handlers return RESULT_OK but no Intent/URI. This is not
   // a user cancellation: the app must explain that the import did not run.
   final int[] emptyImportResponses={0};
   set(a,"uploadCallback",(ValueCallback<Uri[]>)value->{
     emptyImportResponses[0]++;check(value==null,"empty SAF result cannot supply a document");
   });
   int importNotices=Toast.messages.size();
   a.handle(301,-1,null);
   check(emptyImportResponses[0]==1 && get(a,"uploadCallback")==null &&
     Toast.messages.size()>importNotices && Toast.messages.get(Toast.messages.size()-1).contains("Belge"),
     "RESULT_OK without import URI must report failed selection and release WebView callback");
   final int[] safeImports={0};
   set(a,"uploadCallback",(ValueCallback<Uri[]>)value->{
     safeImports[0]++;check(value!=null&&value.length==1&&"content".equals(value[0].getScheme()),
       "legitimate SAF content import must still reach WebView");
   });
   a.handle(301,-1,document());
   check(safeImports[0]==1&&get(a,"uploadCallback")==null,
     "legitimate SAF import callback must complete and release state");

   set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
   a.handle(302,0,null);
   check(get(a,"pendingBackup")==null,"cancel must release backup");
   check(a.opened==0,"cancel must not open output");

   // A malformed ACTION_CREATE_DOCUMENT result must not allow an arbitrary
   // file:// or https:// destination for private nutrition/health backup.
   for(String scheme:new String[]{"file","https"}){
     set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
     a.handle(302,-1,documentWithScheme(scheme));
     check(a.opened==0&&get(a,"pendingBackup")==null,
       "backup must reject non-content scheme "+scheme+" before writing private records");
     check(Toast.messages.get(Toast.messages.size()-1).toLowerCase(java.util.Locale.ROOT).contains("güvenli"),
       "unsafe backup destination must show useful message");
   }
   set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
   int writesBeforeUnreadableResult=a.opened;
   a.handle(302,-1,unreadableDocument());
   check(a.opened==writesBeforeUnreadableResult && get(a,"pendingBackup")==null,
     "unreadable SAF export result must not crash, write to another destination, or retain private JSON");
   check(Toast.messages.get(Toast.messages.size()-1).contains("Belge"),
     "unreadable SAF export should explain safe retry in Turkish");
   set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
   int writesBeforeBrokenScheme=a.opened;
   a.handle(302,-1,unreadableSchemeDocument());
   check(a.opened==writesBeforeBrokenScheme&&get(a,"pendingBackup")==null,
     "unreadable SAF export URI scheme must never crash or write private backup");
   set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
   a.handle(302,-1,oneShotSchemeDocument());
   check(a.opened==writesBeforeBrokenScheme+1&&get(a,"pendingBackup")==null,
     "a previously checked content export URI must not be re-read before writing");

   // The document provider may claim RESULT_OK but forget the URI entirely.
   // Silently releasing pending JSON leaves the user believing an export may
   // exist even though no bytes were written to any SAF document.
   set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
   int exportNotices=Toast.messages.size(),writesBeforeEmptyResult=a.opened;
   a.handle(302,-1,new Intent("empty"));
   check(get(a,"pendingBackup")==null && a.opened==writesBeforeEmptyResult &&
     Toast.messages.size()>exportNotices && Toast.messages.get(Toast.messages.size()-1).contains("Belge"),
     "RESULT_OK without backup URI must report no export and release private JSON");

   int priorNormalExports=a.opened;
   set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
   a.handle(302,-1,document());
   check(Toast.messages.get(Toast.messages.size()-1).contains("kaydedildi"),"backup success toast missing");
   check(a.opened==priorNormalExports+1 && a.closed==priorNormalExports+1,
     "successful backup must close stream");
   check(a.contents.size()>0,"backup must write bytes");
   check(get(a,"pendingBackup")==null,"backup must release payload");

   ExistingDocumentActivity existing=new ExistingDocumentActivity();
   String newJson="{\"entries\":[],\"water\":{}}";
   set(existing,"pendingBackup",newJson);
   existing.handle(302,-1,document());
   check("wt".equals(existing.openedMode),
     "backup must request explicit truncation; SAF mode w can retain stale tail bytes");
   check(newJson.equals(new String(existing.documentBytes,StandardCharsets.UTF_8)),
     "a shorter replacement backup must not contain prior document trailing bytes");

   a.failWrite=true;
   set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
   a.handle(302,-1,document());
   check(Toast.messages.get(Toast.messages.size()-1).contains("kaydedilemedi"),"write failure must show error, not success");
   check(a.opened==priorNormalExports+2 && a.closed==priorNormalExports+2,
     "failed write must close stream");
   check(get(a,"pendingBackup")==null,"write failure must release payload");

   a.failWrite=false;a.failClose=true;
   set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
   a.handle(302,-1,document());
   check(Toast.messages.get(Toast.messages.size()-1).contains("kaydedilemedi"),"close failure must show error, not success");
   check(a.opened==priorNormalExports+3 && a.closed==priorNormalExports+3,
     "close failure must be attempted");
   check(get(a,"pendingBackup")==null,"close failure must release payload");

   final int[] reopenedResponses={0};
   set(a,"uploadCallback",(ValueCallback<Uri[]>)value->{reopenedResponses[0]++;check(value==null,"reopened chooser cancel must be null");});
   a.handle(301,0,null);
   check(reopenedResponses[0]==1,"reopened picker must complete after first cancellation");
   check(get(a,"uploadCallback")==null,"reopened picker must clear callback");

   final int[] destroyedResponses={0};
   set(a,"uploadCallback",(ValueCallback<Uri[]>)value->{destroyedResponses[0]++;check(value==null,"destroy must cancel picker");});
   set(a,"pendingBackup","{\"entries\":[],\"water\":{}}");
   a.onDestroy();
   check(destroyedResponses[0]==1,"destroy must cancel pending picker");
   check(get(a,"uploadCallback")==null,"destroy must clear picker callback");
   check(get(a,"pendingBackup")==null,"destroy must clear pending backup");

   CheckActivity staleDestroy=new CheckActivity();
   final int[] staleCancelResponses={0};
   set(staleDestroy,"uploadCallback",(ValueCallback<Uri[]>)value->{staleCancelResponses[0]++;throw new IllegalStateException("renderer gone during destroy");});
   set(staleDestroy,"pendingBackup","{\"entries\":[],\"water\":{}}");
   staleDestroy.onDestroy();
   check(staleCancelResponses[0]==1,"destroy must attempt cancelling a stale file chooser once");
   check(get(staleDestroy,"uploadCallback")==null&&get(staleDestroy,"pendingBackup")==null,
     "destroy must release privacy-sensitive pending state even when callback throws");

   // Android can detach a WebView renderer before Activity teardown. A
   // failing stopLoading/removeJavascriptInterface/destroy must not stop
   // cleanup of the other PDF renderer or crash Activity destruction.
   CheckActivity brokenTeardown=new CheckActivity();
   ProbeWebView deadMain=new ProbeWebView(brokenTeardown),privatePdf=new ProbeWebView(brokenTeardown);
   deadMain.throwOnStopLoading=true;
   deadMain.throwOnRemoveBridge=true;
   privatePdf.throwOnDestroy=true;
   set(brokenTeardown,"view",deadMain);set(brokenTeardown,"printView",privatePdf);
   brokenTeardown.onDestroy();
   check(deadMain.removeBridgeCalls==1 && deadMain.destroyCalls==1 && privatePdf.destroyCalls==1 &&
     get(brokenTeardown,"view")==null && get(brokenTeardown,"printView")==null,
     "broken main renderer must not prevent private PDF renderer cleanup or retain WebView references");

   CheckActivity recreated=new CheckActivity();
   recreated.handle(302,-1,document());
   check(recreated.opened==0,"recreated Activity must not write missing backup");
   check(Toast.messages.get(Toast.messages.size()-1).contains("yeniden"),"recreated Activity must warn user");
   ProbeWebView[] web=new ProbeWebView[1];
   // An in-page HTTPS navigation can race the six old file-origin captures.
   // Even if the empty/partial merged script reports true, the Activity
   // must never mark migration complete without a durable capture marker.
   MigrationPrefs prematureRestorePrefs=new MigrationPrefs();
   CheckActivity prematureRestore=migrationActivity(prematureRestorePrefs,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   runMigration(prematureRestore,"restoreLegacyStorage",web[0]);
   check(!prematureRestorePrefs.migrationComplete && prematureRestorePrefs.commits==0 && web[0].reloads==0,
     "unfinished six-origin capture must not be certified complete by premature HTTPS navigation");
   MigrationPrefs unreadableCaptureMarker=new MigrationPrefs();
   CheckActivity unreadableCaptureRestore=capturedMigrationActivity(unreadableCaptureMarker,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   unreadableCaptureMarker.failReadCaptureDone=true;
   runMigration(unreadableCaptureRestore,"restoreLegacyStorage",web[0]);
   check(!unreadableCaptureMarker.migrationComplete && unreadableCaptureMarker.commits==0 && web[0].reloads==0,
     "unreadable durable capture marker must fail closed before HTTPS restore");
   unreadableCaptureMarker.failReadCaptureDone=false;
   runMigration(unreadableCaptureRestore,"restoreLegacyStorage",web[0]);
   check(unreadableCaptureMarker.migrationComplete && web[0].reloads==1,
     "the saved six-page capture must remain safely retryable when its marker becomes readable");
   // A genuine evaluateJavascript callback arrives AFTER its initiating
   // method returned. If a WebView renderer detaches before getUrl(), the
   // origin check can throw on the UI thread outside the initiating try/catch.
   // Never crash, certify empty old data, or strand retry guards for this
   // last-ditch source-integrity check.
   MigrationPrefs asyncCapturePrefs=new MigrationPrefs();
   CheckActivity asyncCaptureActivity=migrationActivity(asyncCapturePrefs,web);
   set(asyncCaptureActivity,"legacyCaptureBusy",true);
   web[0].delayJavascript=true;
   runMigration(asyncCaptureActivity,"readLegacyStorage",web[0]);
   web[0].throwOnGetUrl=true;
   web[0].deliverJavascript();
   check(!((Boolean)get(asyncCaptureActivity,"legacyCaptureBusy")) &&
     asyncCapturePrefs.commits==0 && web[0].navigations==0 &&
     asyncCapturePrefs.durablePending.equals("{}"),
     "detached renderer in async legacy callback must not crash, commit, or strand capture");
   web[0].throwOnGetUrl=false;web[0].delayJavascript=false;
   runMigration(asyncCaptureActivity,"readLegacyStorage",web[0]);
   check(asyncCapturePrefs.commits==1 && web[0].navigations==1,
     "legacy capture must retry after an asynchronous renderer error");

   // After a JS capture callback has durably saved one old-origin snapshot,
   // the renderer can detach before the NEXT old file page is opened.
   // A thrown loadUrl is outside the initiating evaluateJavascript try/catch.
   // The Activity must close rather than strand the user on an already-
   // captured page where new diary edits would be omitted from the transfer.
   MigrationPrefs detachedNextPrefs=new MigrationPrefs();
   CheckActivity detachedNextActivity=migrationActivity(detachedNextPrefs,web);
   web[0].delayJavascript=true;
   runMigration(detachedNextActivity,"readLegacyStorage",web[0]);
   web[0].throwOnLoadUrl=true;
   web[0].deliverJavascript();
   check(!"{}".equals(detachedNextPrefs.durablePending) &&
     !detachedNextPrefs.durableCaptureComplete && !detachedNextPrefs.migrationComplete &&
     web[0].navigations==0 && detachedNextActivity.finishes==1 && web[0].javascriptDisabled,
     "failed next-origin load must close the stale editor without losing the saved source copy");

   // More serious: the final file-origin snapshot and capture_complete can
   // already be committed when the HTTPS load throws. Leaving the old page
   // editable would lose any new records added after that final snapshot.
   MigrationPrefs detachedHttpsPrefs=new MigrationPrefs();
   CheckActivity detachedHttpsActivity=migrationActivity(detachedHttpsPrefs,web);
   set(detachedHttpsActivity,"legacyPageIndex",5);
   web[0].lastUrl="file:///android_asset/barcode.html";
   web[0].delayJavascript=true;
   runMigration(detachedHttpsActivity,"readLegacyStorage",web[0]);
   web[0].throwOnLoadUrl=true;
   web[0].deliverJavascript();
   check(!"{}".equals(detachedHttpsPrefs.durablePending) &&
     detachedHttpsPrefs.durableCaptureComplete && !detachedHttpsPrefs.migrationComplete &&
     web[0].navigations==0 && detachedHttpsActivity.finishes==1 && web[0].javascriptDisabled,
     "failed HTTPS transition must close the stale legacy editor after durable capture");
   MigrationPrefs detachedSettingsPrefs=new MigrationPrefs();
   CheckActivity detachedSettingsActivity=migrationActivity(detachedSettingsPrefs,web);
   set(detachedSettingsActivity,"legacyPageIndex",5);
   web[0].lastUrl="file:///android_asset/barcode.html";
   web[0].delayJavascript=true;
   runMigration(detachedSettingsActivity,"readLegacyStorage",web[0]);
   web[0].throwOnDisableFileAccess=true;
   web[0].deliverJavascript();
   check(detachedSettingsPrefs.durableCaptureComplete && !detachedSettingsPrefs.migrationComplete &&
     web[0].navigations==0 && detachedSettingsActivity.finishes==1 && web[0].javascriptDisabled,
     "failed legacy file-access shutdown must close stale editor and preserve durable last snapshot");

   MigrationPrefs asyncRestorePrefs=new MigrationPrefs();
   CheckActivity asyncRestoreActivity=capturedMigrationActivity(asyncRestorePrefs,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   web[0].delayJavascript=true;
   runMigration(asyncRestoreActivity,"restoreLegacyStorage",web[0]);
   web[0].throwOnGetUrl=true;
   web[0].deliverJavascript();
   check(!((Boolean)get(asyncRestoreActivity,"migrationInProgress")) &&
     asyncRestorePrefs.commits==0 && !asyncRestorePrefs.migrationComplete && web[0].reloads==0,
     "detached renderer in async HTTPS callback must not crash or certify migration");
   web[0].throwOnGetUrl=false;web[0].delayJavascript=false;
   runMigration(asyncRestoreActivity,"restoreLegacyStorage",web[0]);
   check(asyncRestorePrefs.migrationComplete && web[0].reloads==1,
     "HTTPS restore must retry after asynchronous renderer origin failure");

   MigrationPrefs detachedKickoffPrefs=new MigrationPrefs();
   CheckActivity detachedKickoffActivity=capturedMigrationActivity(detachedKickoffPrefs,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   web[0].throwOnGetUrl=true;
   runMigration(detachedKickoffActivity,"restoreLegacyStorage",web[0]);
   check(!((Boolean)get(detachedKickoffActivity,"migrationInProgress")) &&
     detachedKickoffPrefs.commits==0 && !detachedKickoffPrefs.migrationComplete,
     "renderer failure reading initial HTTPS URL must not crash or claim successful restore");
   web[0].throwOnGetUrl=false;
   runMigration(detachedKickoffActivity,"restoreLegacyStorage",web[0]);
   check(detachedKickoffPrefs.migrationComplete,
     "initial HTTPS URL read should be safely retryable on the same Activity");

   // If the renderer disappears before evaluateJavascript starts, Android may
   // throw synchronously rather than invoke the callback. Capture/restore
   // must preserve the old records and release their retry guards.
   MigrationPrefs captureEvaluateFailed=new MigrationPrefs();
   CheckActivity captureEvaluateActivity=migrationActivity(captureEvaluateFailed,web);
   set(captureEvaluateActivity,"legacyCaptureBusy",true);
   web[0].throwOnEvaluate=true;
   runMigration(captureEvaluateActivity,"readLegacyStorage",web[0]);
   check(!((Boolean)get(captureEvaluateActivity,"legacyCaptureBusy")) &&
      captureEvaluateFailed.commits==0 && web[0].navigations==0,
      "synchronous legacy JS failure must not crash, commit or strand capture busy guard");
   web[0].throwOnEvaluate=false;
   runMigration(captureEvaluateActivity,"readLegacyStorage",web[0]);
   check(captureEvaluateFailed.commits==1 && web[0].navigations==1,
      "same Activity must allow a later legacy snapshot retry after JS failure");
   MigrationPrefs restoreEvaluateFailed=new MigrationPrefs();
   CheckActivity restoreEvaluateActivity=capturedMigrationActivity(restoreEvaluateFailed,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   web[0].throwOnEvaluate=true;
   runMigration(restoreEvaluateActivity,"restoreLegacyStorage",web[0]);
   check(!((Boolean)get(restoreEvaluateActivity,"migrationInProgress")) &&
      restoreEvaluateFailed.commits==0 && web[0].reloads==0,
      "synchronous HTTPS restore JS failure must not crash, mark complete or strand the retry guard");
   web[0].throwOnEvaluate=false;
   runMigration(restoreEvaluateActivity,"restoreLegacyStorage",web[0]);
   check(restoreEvaluateFailed.migrationComplete && web[0].reloads==1,
      "same Activity must permit recovery retry when renderer becomes available");
   // A malformed/wrong-typed SharedPreferences pending_json can throw during
   // getString. It must neither crash restore nor silently replace the old
   // snapshots with an empty object; retry the unchanged copy when readable.
   MigrationPrefs unreadablePending=new MigrationPrefs();unreadablePending.failReadPending=true;
   CheckActivity unreadableActivity=capturedMigrationActivity(unreadablePending,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   runMigration(unreadableActivity,"restoreLegacyStorage",web[0]);
   check(!((Boolean)get(unreadableActivity,"migrationInProgress")) &&
     unreadablePending.commits==0 && web[0].reloads==0 && unreadablePending.durablePending.equals("{}"),
     "unreadable pending snapshots must fail closed, without crash, mutation or false success");
   unreadablePending.failReadPending=false;
   runMigration(unreadableActivity,"restoreLegacyStorage",web[0]);
   check(unreadablePending.migrationComplete && web[0].reloads==1,
     "same Activity must retry safely once migration preferences become readable");
   MigrationPrefs unreadableDone=new MigrationPrefs();unreadableDone.failReadDone=true;
   CheckActivity unreadableDoneActivity=capturedMigrationActivity(unreadableDone,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   runMigration(unreadableDoneActivity,"restoreLegacyStorage",web[0]);
   check(!((Boolean)get(unreadableDoneActivity,"migrationInProgress")) &&
     unreadableDone.commits==0 && web[0].reloads==0,
     "unreadable completed flag must not crash or falsely certify migration");
   unreadableDone.failReadDone=false;
   runMigration(unreadableDoneActivity,"restoreLegacyStorage",web[0]);
   check(unreadableDone.migrationComplete && web[0].reloads==1,
     "completion-flag read error must recover on the same Activity after safe retry");
   MigrationPrefs pendingFailed=new MigrationPrefs();pendingFailed.failKey="pending_json";
   CheckActivity pendingActivity=migrationActivity(pendingFailed,web);
   runMigration(pendingActivity,"readLegacyStorage",web[0]);
   check(web[0].navigations==0,"failed durable snapshot must not advance to next legacy page");
   check(pendingFailed.durablePending.equals("{}"),"failed capture must not replace committed prior copy");
   MigrationPrefs pendingSaved=new MigrationPrefs();
   CheckActivity savedActivity=migrationActivity(pendingSaved,web);
   runMigration(savedActivity,"readLegacyStorage",web[0]);
   check(pendingSaved.commits==1 && web[0].navigations==1,
     "successful durable snapshot must allow the next legacy page");
   MigrationPrefs switched=new MigrationPrefs();
   CheckActivity switchedActivity=migrationActivity(switched,web);
   web[0].divertDuringCapture="file:///android_asset/foods.html";
   runMigration(switchedActivity,"readLegacyStorage",web[0]);
   check(switched.commits==0 && web[0].navigations==0 && ((Integer)get(switchedActivity,"legacyPageIndex"))==0,
     "navigating away while a capture callback is pending must not store a snapshot under the wrong origin");
   check(switched.durablePending.equals("{}"),
     "a moved WebView must preserve prior captured copies instead of certifying a different page as index");
   MigrationPrefs indexChanged=new MigrationPrefs();
   CheckActivity indexActivity=migrationActivity(indexChanged,web);
   web[0].beforeCaptureCallback=()->{
     try{set(indexActivity,"legacyPageIndex",1);}
     catch(Exception error){throw new RuntimeException(error);}
   };
   runMigration(indexActivity,"readLegacyStorage",web[0]);
   check(indexChanged.commits==0 && web[0].navigations==0 && indexChanged.durablePending.equals("{}"),
     "a stale captured index must not be relabeled as another page during its delayed callback");
   MigrationPrefs captureFailed=new MigrationPrefs();captureFailed.failKey="capture_complete";
   CheckActivity captureActivity=migrationActivity(captureFailed,web);
   set(captureActivity,"legacyPageIndex",5);
   web[0].lastUrl="file:///android_asset/barcode.html";
   runMigration(captureActivity,"readLegacyStorage",web[0]);
   check(web[0].navigations==0 && !captureFailed.captureComplete && !captureFailed.durableCaptureComplete,
     "failed capture-complete commit must not switch to HTTPS origin");
   check(((Integer)get(captureActivity,"legacyPageIndex"))==5 && !"{}".equals(captureFailed.durablePending),
     "failed final capture marker must keep the current legacy page and its committed snapshot retryable");
   captureFailed.failKey="";
   runMigration(captureActivity,"readLegacyStorage",web[0]);
   check(captureFailed.durableCaptureComplete && web[0].navigations==1 &&
     "https://appassets.androidplatform.net/assets/index.html".equals(web[0].lastUrl),
     "same Activity must recover the last legacy capture after storage becomes writable");
   MigrationPrefs captureThrown=new MigrationPrefs();captureThrown.failKey="capture_complete";captureThrown.throwCommit=true;
   CheckActivity thrownCaptureActivity=migrationActivity(captureThrown,web);
   set(thrownCaptureActivity,"legacyPageIndex",5);
   web[0].lastUrl="file:///android_asset/barcode.html";
   runMigration(thrownCaptureActivity,"readLegacyStorage",web[0]);
   check(web[0].navigations==0 && !captureThrown.captureComplete,
     "exception during capture-complete commit must fail closed without crashing");
   check(((Integer)get(thrownCaptureActivity,"legacyPageIndex"))==5 && !"{}".equals(captureThrown.durablePending),
     "throwing final capture marker must keep the same old page and durable data available for retry");
   MigrationPrefs doneFailed=new MigrationPrefs();doneFailed.failKey="complete";
   CheckActivity doneActivity=capturedMigrationActivity(doneFailed,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   runMigration(doneActivity,"restoreLegacyStorage",web[0]);
   check(web[0].reloads==0 && web[0].clears==0 && !doneFailed.migrationComplete && !doneFailed.durableMigrationComplete,
     "failed durable migration completion must not reload or certify restored data");
   MigrationPrefs doneThrown=new MigrationPrefs();doneThrown.failKey="complete";doneThrown.throwCommit=true;
   CheckActivity thrownDoneActivity=capturedMigrationActivity(doneThrown,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   runMigration(thrownDoneActivity,"restoreLegacyStorage",web[0]);
   check(web[0].reloads==0 && !doneThrown.migrationComplete,
     "exception during final completion commit must fail closed without crashing");
   MigrationPrefs doneSaved=new MigrationPrefs();
   CheckActivity completeActivity=capturedMigrationActivity(doneSaved,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   runMigration(completeActivity,"restoreLegacyStorage",web[0]);
   check(doneSaved.commits==1 && doneSaved.migrationComplete && web[0].reloads==1 && web[0].clears==1,
     "successful durable completion may reload and clear legacy navigation");
   // A WebView renderer may detach after the HTTPS script succeeded and the
   // final migration flag was durably committed, but before cleanup/reload.
   // This late failure must not crash the Activity or undo the durable proof;
   // a subsequent launch reopens the trusted HTTPS origin.
   MigrationPrefs clearDetached=new MigrationPrefs();
   CheckActivity clearDetachedActivity=capturedMigrationActivity(clearDetached,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   web[0].throwOnClearHistory=true;
   web[0].delayJavascript=true;
   runMigration(clearDetachedActivity,"restoreLegacyStorage",web[0]);
   web[0].deliverJavascript(); // Actual WebView callbacks are asynchronous.
   check(clearDetached.durableMigrationComplete && web[0].reloads==0 &&
     !((Boolean)get(clearDetachedActivity,"migrationInProgress")),
     "detached history cleanup after durable HTTPS restore must remain retriable on restart");
   check(Toast.messages.get(Toast.messages.size()-1).contains("ekran yenilenemedi"),
     "detached history cleanup must tell the user that the restored records need a safe restart");
   MigrationPrefs reloadDetached=new MigrationPrefs();
   CheckActivity reloadDetachedActivity=capturedMigrationActivity(reloadDetached,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   web[0].throwOnReload=true;
   web[0].delayJavascript=true;
   runMigration(reloadDetachedActivity,"restoreLegacyStorage",web[0]);
   web[0].deliverJavascript();
   check(reloadDetached.durableMigrationComplete && web[0].clears==1 &&
     !((Boolean)get(reloadDetachedActivity,"migrationInProgress")),
     "detached HTTPS reload after durable restore must not crash or roll back completion");
   check(Toast.messages.get(Toast.messages.size()-1).contains("ekran yenilenemedi"),
     "detached HTTPS reload must explain the successful migration and retry path");
   MigrationPrefs restoreMoved=new MigrationPrefs();
   CheckActivity movedActivity=capturedMigrationActivity(restoreMoved,web);
   web[0].lastUrl="https://appassets.androidplatform.net/assets/index.html";
   web[0].divertDuringRestore="file:///android_asset/history.html";
   runMigration(movedActivity,"restoreLegacyStorage",web[0]);
   check(!restoreMoved.migrationComplete && restoreMoved.commits==0 && web[0].reloads==0 && web[0].clears==0,
     "delayed successful restore response after navigation must not certify legacy migration or reload old origin");
   check(!((Boolean)get(movedActivity,"migrationInProgress")),
     "discarded navigation-raced restore callback must release the migration retry guard");
   MigrationPrefs wrongOrigin=new MigrationPrefs();
   CheckActivity wrongActivity=capturedMigrationActivity(wrongOrigin,web);
   runMigration(wrongActivity,"restoreLegacyStorage",web[0]);
   check(wrongOrigin.commits==0 && web[0].reloads==0 && !wrongOrigin.migrationComplete,
     "a legacy file-origin page must never be allowed to report HTTPS migration completion");
   // Android may deliver a previously queued page-finished signal after a
   // WebView is retired or its Activity is destroyed. This signal must not
   // execute private-data migration JavaScript in the stale renderer.
   MigrationPrefs retiredCapturePrefs=new MigrationPrefs();
   CheckActivity retiredCapture=new CheckActivity();retiredCapture.startupPrefs=retiredCapturePrefs;
   retiredCapture.onCreate(null);
   android.webkit.WebViewClient retiredCaptureClient=WebView.lastWebViewClient;
   ProbeWebView currentCapture=new ProbeWebView(retiredCapture),oldCapture=new ProbeWebView(retiredCapture);
   currentCapture.lastUrl="file:///android_asset/index.html";
   oldCapture.lastUrl=currentCapture.lastUrl;
   set(retiredCapture,"view",currentCapture);
   retiredCaptureClient.onPageFinished(oldCapture,oldCapture.lastUrl);
   check(oldCapture.evaluations==0 && !((Boolean)get(retiredCapture,"legacyCaptureBusy")),
     "retired legacy renderer must not execute storage capture or strand the active capture guard");
   retiredCaptureClient.onPageFinished(currentCapture,currentCapture.lastUrl);
   check(currentCapture.evaluations==1,
     "valid active legacy renderer must still capture the source storage");
   MigrationPrefs destroyedRestorePrefs=new MigrationPrefs();
   destroyedRestorePrefs.captureComplete=true;
   CheckActivity destroyedRestore=new CheckActivity();destroyedRestore.startupPrefs=destroyedRestorePrefs;
   destroyedRestore.onCreate(null);
   android.webkit.WebViewClient destroyedRestoreClient=WebView.lastWebViewClient;
   ProbeWebView lateHttps=new ProbeWebView(destroyedRestore);
   lateHttps.lastUrl="https://appassets.androidplatform.net/assets/index.html";
   set(destroyedRestore,"view",lateHttps);
   destroyedRestore.onDestroy();
   destroyedRestoreClient.onPageFinished(lateHttps,lateHttps.lastUrl);
   check(lateHttps.evaluations==0 && destroyedRestorePrefs.commits==0 &&
     !destroyedRestorePrefs.migrationComplete,
     "destroyed Activity must not run stale HTTPS private-data restore JavaScript");
   System.out.println("PASS: corrupt migration-startup preferences, legacy retries, denied SAF launches, SAF picker/backup, write errors and recreation.");
 }
}
'''

def main():
    if not stubcheck.SOURCE.is_file(): raise SystemExit("Missing MainActivity.java")
    javac=stubcheck.shutil.which("javac")
    java=stubcheck.shutil.which("java")
    if not javac or not java: raise SystemExit("NOT RUN: Java toolchain missing")
    with tempfile.TemporaryDirectory(prefix="kalori-activity-behavior-") as tmp:
        root=Path(tmp)
        files=[]
        for name,body in stubcheck.STUBS.items():
            if name=="android/app/Activity.java":
                body=body.replace('public void runOnUiThread(Runnable r){}',
                    'public void runOnUiThread(Runnable r){r.run();}')
                body=body.replace('public void onBackPressed(){}',
                    'public static int backFallbacks=0;public void onBackPressed(){backFallbacks++;}')
            if name=="org/json/JSONArray.java":
                # The migration capture callback uses a JSON-quoted string;
                # the stub supplies a valid empty object for the harness.
                body='package org.json;public class JSONArray {public JSONArray(String s){}public Object get(int i){return "{}";}}'
            if name=="android/webkit/WebView.java":
                # Track what the real Activity chooses to load at startup,
                # without substituting a fake implementation of onCreate().
                body=body.replace('public class WebView {',
                    'public class WebView {public static final java.util.List<String> loadedUrls=new java.util.ArrayList<>();'+
                    'public static String lastDataHtml;public static WebView lastConstructed;'+
                    'public static boolean throwAfterPdfLoad,throwOnInitialLoad,throwOnRecoveryNoticeLoad,throwOnInitialBridge,throwOnInitialClient;public static int destroyedPdfCount;')
                body=body.replace('public WebView(Activity a){}',
                    'public WebView(Activity a){lastConstructed=this;}')
                body=body.replace('public void loadUrl(String u){}',
                    'public void loadUrl(String u){if(throwOnInitialLoad)throw new IllegalStateException("initial WebView renderer detached");loadedUrls.add(u);}')
                body=body.replace('public void loadDataWithBaseURL(String base,String data,String mime,String encoding,String history){}',
                    'public void loadDataWithBaseURL(String base,String data,String mime,String encoding,String history){'+
                    'lastDataHtml=data;'+
                    'if(throwOnRecoveryNoticeLoad && "about:blank".equals(base))'+
                    'throw new IllegalStateException("recovery notice renderer died after accepting HTML");'+
                    'if(throwAfterPdfLoad)throw new IllegalStateException("PDF renderer died after accepting private HTML");}')
                body=body.replace('public void stopLoading(){}public void destroy(){}',
                    'public void stopLoading(){}public void destroy(){destroyedPdfCount++;}')
                body=body.replace('public void addJavascriptInterface(Object obj,String name){}',
                    'public static Object lastJavascriptInterface;public static WebChromeClient lastChromeClient;public static WebViewClient lastWebViewClient;'+
                    'public void addJavascriptInterface(Object obj,String name){if(throwOnInitialBridge)throw new IllegalStateException("bridge renderer detached");lastJavascriptInterface=obj;}')
                body=body.replace('public void setWebChromeClient(WebChromeClient c){}',
                    'public void setWebChromeClient(WebChromeClient c){lastChromeClient=c;}')
                body=body.replace('public void setWebViewClient(WebViewClient c){}',
                    'public void setWebViewClient(WebViewClient c){if(throwOnInitialClient)throw new IllegalStateException("client renderer detached");lastWebViewClient=c;}')
                body=body.replace('public WebBackForwardList restoreState(Bundle b){return null;}',
                    'public static WebBackForwardList restoredStateReturn;public static String restoredStateUrl;'+
                    'public static String[] restoredHistory;'+
                    'public static boolean throwOnRestore;'+
                    'public WebBackForwardList restoreState(Bundle b){if(throwOnRestore)'+
                    'throw new IllegalStateException("WebView renderer gone during restore");return restoredStateReturn;}')
                body=body.replace('public WebBackForwardList copyBackForwardList(){return null;}',
                    'public WebBackForwardList copyBackForwardList(){return new WebBackForwardList(){'+
                    'public int getSize(){return restoredHistory==null?1:restoredHistory.length;}'+
                    'public WebHistoryItem getItemAtIndex(int i){return new WebHistoryItem(){'+
                    'public String getUrl(){return restoredHistory==null?restoredStateUrl:restoredHistory[i];}};}};}')
                body=body.replace('public String getUrl(){return null;}',
                    'public String getUrl(){return restoredStateUrl;}')
                body=body.replace('public Object saveState(Bundle b){return null;}',
                    'public static boolean throwOnSave;public Object saveState(Bundle b){'+
                    'if(throwOnSave)throw new IllegalStateException("WebView renderer gone during save");return null;}')
            if name=="android/os/Bundle.java":
                body=body.replace('public Bundle getBundle(String key){return null;}',
                    'public static Bundle savedWebState;public static boolean throwOnGetWebState;'+
                    'public Bundle getBundle(String key){if(throwOnGetWebState)'+
                    'throw new IllegalStateException("Saved WebView Bundle unreadable");return savedWebState;}')
            if name=="org/json/JSONObject.java":
                # Minimal v3 stub: lets the native bridge reach Android's
                # picker; the real JSON schema is tested separately in JS.
                body=body.replace('public JSONObject(String s){}public Object opt(String key){return null;}',
                    'private final String source;public JSONObject(String s){source=s;}'+
                    'public Object opt(String key){'+
                    'if(source.equals("journal_for_valid_backup")){'+
                    'if(key.equals("entries"))return new JSONArray("[]");'+
                    'if(key.equals("water"))return new JSONObject("{}");return null;}'+
                    'if(!source.contains("\\"kalori_backup_v3\\""))return null;'+
                    'if(key.equals("format"))return "kalori_backup_v3";'+
                    'if(key.equals("version"))return Integer.valueOf(3);'+
                    'if(key.equals("journal"))return new JSONObject("journal_for_valid_backup");'+
                    'if(key.equals("foods"))return new JSONArray("[]");'+
                    'if(key.equals("bp")||key.equals("period")||key.equals("profile")||key.equals("plans"))return new JSONObject("{}");'+
                    'return null;}')
            if name=="android/webkit/WebSettings.java":
                body=body.replace('public class WebSettings {',
                    'public class WebSettings {public static Boolean javascriptEnabled,fileAccessEnabled,contentAccessEnabled,networkBlocked;'+
                    'public static boolean throwOnInitialDomStorage;')
                body=body.replace('public void setJavaScriptEnabled(boolean b){}',
                    'public void setJavaScriptEnabled(boolean b){javascriptEnabled=b;}')
                body=body.replace('public void setDomStorageEnabled(boolean b){}',
                    'public void setDomStorageEnabled(boolean b){if(throwOnInitialDomStorage)'+
                    'throw new IllegalStateException("renderer detached during initial DOM storage setup");}')
                body=body.replace('public void setAllowFileAccess(boolean b){}',
                    'public void setAllowFileAccess(boolean b){fileAccessEnabled=b;}')
                body=body.replace('public void setAllowContentAccess(boolean b){}',
                    'public void setAllowContentAccess(boolean b){contentAccessEnabled=b;}')
                body=body.replace('public void setBlockNetworkLoads(boolean b){}',
                    'public void setBlockNetworkLoads(boolean b){networkBlocked=b;}')
            dest=root/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_text(body,encoding="utf-8")
            files.append(str(dest))
        harness=root/"com/kalori/journal/ActivityBehaviorHarness.java"
        harness.parent.mkdir(parents=True,exist_ok=True)
        harness.write_text(HARNESS,encoding="utf-8")
        command=[javac,"--release","17","-encoding","UTF-8","-d",str(root/"classes"),
                 *files,str(stubcheck.SOURCE),str(harness)]
        build=subprocess.run(command,capture_output=True,text=True)
        if build.returncode:
            print(build.stderr,file=sys.stderr)
            raise SystemExit(build.returncode)
        result=subprocess.run([java,"-cp",str(root/"classes"),
                "com.kalori.journal.ActivityBehaviorHarness"],capture_output=True,text=True)
        if result.stdout:print(result.stdout.strip())
        if result.returncode:
            print(result.stderr,file=sys.stderr)
            raise SystemExit(result.returncode)

if __name__=="__main__": main()
