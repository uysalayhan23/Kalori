const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const api=require('../health-records.js');
const code=fs.readFileSync(path.join(__dirname,'../health-ui.js'),'utf8');
function screen(kind,options={}){
  const values=new Map(options.initialEntries||[]),nodes=new Map(),printed=[],browserPrinted=[],frames=[],prompts=[],timers=[];
  const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  function element(tag){
    return {tag,children:[],listeners:{},attributes:{},style:{},hidden:false,value:'',textContent:'',className:'',
      addEventListener(event,fn){this.listeners[event]=fn;},
      dispatch(event,extra={}){assert.ok(this.listeners[event],tag+' missing '+event);this.listeners[event]({preventDefault(){},...extra});},
      replaceChildren(...children){this.children=children;},
      append(...children){this.children.push(...children);},appendChild(child){this.children.push(child);},
      setAttribute(name,value){this.attributes[name]=value;},scrollIntoView(){},focus(){document.activeElement=this;},remove(){this.removed=true;},
      contentDocument:{URL:'about:srcdoc'},
      contentWindow:{focus(){},print(){browserPrinted.push(tag);}},
      reset(){for(const node of nodes.values())if(node!==this&&node.value!==undefined)node.value='';}
    };
  }
  for(const id of ['recordForm','records','status','day','time','sys','dia','pulse','note','start','end','flow','save','cancel','count','from','to','clearFilter','print','prevPage','nextPage','pageInfo','bpHistoryChart','bpChartEmpty','periodDates'])nodes.set(id,element(id));
  const document={body:{dataset:{kaloriKind:kind},appendChild(frame){frames.push(frame);}},getElementById:id=>nodes.get(id),createElement:element,createElementNS:(_ns,tag)=>element(tag)};
  const window={listeners:{},addEventListener(event,fn){this.listeners[event]=fn;},dispatch(event,details){this.listeners[event]?.(details);}};
  const bridge={printReport:(html,title)=>{
    if(options.nativePrintError)throw options.nativePrintError;
    printed.push({html,title});
  }};
  const sourceApi=options.afterReport?{...api,reportHtml(...args){const html=api.reportHtml(...args);options.afterReport(storage);return html;}}:api;
  const context={document,window,localStorage:storage,KaloriHealthRecords:sourceApi,KaloriAndroid:options.browserPrint?undefined:bridge,
    confirm:message=>{prompts.push(message);options.onConfirm?.(storage);return options.confirmResult!==false;},
    Date:options.Date||Date,Math:options.Math||Math,TextEncoder:options.TextEncoder||TextEncoder,
    setTimeout:(fn,ms)=>{timers.push({fn,ms});},globalThis:null};
  context.globalThis=context;
  vm.runInNewContext(code,context,{timeout:1000});
  return {nodes,document,window,printed,browserPrinted,frames,prompts,timers,storage,click:id=>nodes.get(id).dispatch('click'),change:id=>nodes.get(id).dispatch('change'),
    submit:()=>nodes.get('recordForm').dispatch('submit'),get:id=>nodes.get(id)};
}
{
  const bp={records:[
    {id:'old',day:'2026-11-20',time:'08:00',sys:130,dia:85,pulse:null,note:'Grafikte görünmeyen özel not'},
    {id:'new',day:'2026-11-30',time:'09:00',sys:124,dia:79,pulse:null,note:'Diğer özel not'}
  ]};
  const s=screen('bp',{initialEntries:[[api.KEYS.bp,JSON.stringify(bp)]]});
  const graph=s.get('bpHistoryChart');
  assert.equal(graph.children.filter(x=>x.tag==='polyline').length,2,'two BP trends show systolic and diastolic');
  assert.doesNotMatch(JSON.stringify(graph.children),/özel not/,'graph never copies private notes');
  s.storage.setItem('kalori_restore_pending_v1','{"phase":"restoring"}');s.window.dispatch('storage',{key:'kalori_restore_pending_v1'});
  assert.equal(graph.children.length,0,'pending restore hides any historical health trend');
}
{
  const period={records:[
    {id:'p1',start:'2026-10-20',end:'2026-10-24',flow:'Orta',note:'Özel tarih notu'},
    {id:'p2',start:'2026-11-20',end:'',flow:'',note:'Gizli not'}
  ]};
  const s=screen('period',{initialEntries:[[api.KEYS.period,JSON.stringify(period)]]});
  const dates=s.get('periodDates');
  assert.equal(dates.children.length,2,'all two periods appear in the compact bottom date list');
  assert.match(dates.children[0].textContent,/2026-11-20.*Bitiş kaydedilmedi/);
  assert.doesNotMatch(JSON.stringify(dates.children),/Gizli not|Özel tarih notu/,'date overview excludes private notes');
}
{
  // A v3 multi-section restore writes health sections one by one while its
  // durable transaction marker is present. Opening Health mid-restore must
  // not display a half-applied BP list as if it were the finished history;
  // the very same stored bytes must become visible after recovery completes.
  const original={records:[{id:'patient-old',day:'2026-11-28',time:'09:30',sys:121,dia:81,pulse:71,note:'Önceki ölçüm'}]};
  const raw=JSON.stringify(original),marker='kalori_restore_pending_v1';
  const s=screen('bp',{initialEntries:[[api.KEYS.bp,raw],[marker,'{"phase":"restoring"}']]});
  assert.equal(s.get('records').children.length,0,
    'an unfinished v3 recovery must not present temporarily restored health entries as canonical');
  assert.equal(s.get('print').disabled,true,
    'a partially restored health history must not expose a printable report action');
  assert.match(s.get('status').textContent,/yedek|geri yükleme|kurtarma/i,
    'the user needs a clear Turkish recovery instruction instead of a misleading empty history');
  assert.equal(s.storage.getItem(api.KEYS.bp),raw,'the suspended view must leave all original BP bytes intact');
  s.storage.removeItem(marker);
  s.window.dispatch('storage',{key:marker});
  assert.equal(s.get('records').children.length,1,
    'completion of v3 recovery should automatically reopen the now-stable history');
  assert.equal(s.get('print').disabled,false,'confirmed history may again be exported');
  assert.equal(s.storage.getItem(api.KEYS.bp),raw,'resuming the UI must not rewrite health values');
}
{
  // Cross-tab StorageEvent delivery can lag behind a durable restore marker.
  // An explicit PDF tap must not leave the superseded private edit note and
  // rows visible once that same tap has detected the pending transaction.
  const s=screen('bp');
  s.get('day').value='2026-11-30';s.get('time').value='08:15';
  s.get('sys').value='120';s.get('dia').value='80';
  s.get('note').value='Gizli eski hasta notu';s.submit();
  s.get('records').children[0].children[1].children[0].dispatch('click');
  assert.equal(s.get('note').value,'Gizli eski hasta notu');
  const original=s.storage.getItem(api.KEYS.bp),marker='kalori_restore_pending_v1';
  s.storage.setItem(marker,'{"phase":"restoring"}');
  s.click('print'); // event not delivered yet
  assert.equal(s.get('note').value,'','PDF tap detecting restore must hide stale private edit note');
  assert.equal(s.get('records').children.length,0,'PDF tap detecting restore must hide transitional records');
  assert.equal(s.get('print').disabled,true,'restore-detected screen must disable PDF until recovery');
  assert.equal(s.storage.getItem(api.KEYS.bp),original,'privacy cleanup must not alter health bytes');
  s.storage.removeItem(marker);s.window.dispatch('storage',{key:marker});
  assert.equal(s.get('records').children.length,1,'confirmed recovery reopens original health history');
}
{
  // Pending browser srcdoc contains the complete sensitive report; a user
  // retrying PDF after restore starts must retire it even if StorageEvent is
  // still queued and the original iframe has not fired onload.
  const s=screen('period',{browserPrint:true});
  s.get('start').value='2026-11-01';s.get('end').value='2026-11-04';
  s.get('note').value='Eski hassas adet notu';s.submit();
  s.click('print');const frame=s.frames[0];
  assert.match(frame.srcdoc,/Eski hassas adet notu/);
  s.storage.setItem('kalori_restore_pending_v1','{"phase":"restoring"}');
  s.click('print'); // no storage event yet
  assert.equal(frame.removed,true,'observed restore must retire pending private srcdoc on PDF tap');
  frame.onload();assert.equal(s.browserPrinted.length,0,'cancelled report cannot print after its delayed load');
  assert.equal(s.get('records').children.length,0,'observed restore must hide transitional period rows');
}
{
  const s=screen('period',{browserPrint:true});
  s.get('start').value='2026-11-20';s.get('end').value='2026-11-23';s.submit();
  s.click('print');
  assert.equal(s.frames.length,1);
  s.frames[0].onload();
  assert.equal(s.browserPrinted.length,1,'unchanged valid browser PDF must still reach print dialog');
  // Browsers can dispatch load again for the same iframe (e.g. delayed
  // navigation/load notifications). A single user request must never open
  // a second print dialog or revive an already-settled report.
  s.frames[0].onload();
  assert.equal(s.browserPrinted.length,1,
    'a duplicate iframe load must not open a second personal health PDF print dialog');
}
{
  // The browser can suppress a srcdoc iframe's load event (renderer failure,
  // stalled navigation, or privacy setting). Without a bounded failure path,
  // the pending PDF guard permanently rejects every later explicit retry.
  const s=screen('bp',{browserPrint:true});
  s.get('day').value='2026-11-30';s.get('time').value='09:00';
  s.get('sys').value='120';s.get('dia').value='80';s.submit();
  s.click('print');
  assert.equal(s.frames.length,1);
  const stalled=s.frames[0];
  const timeout=s.timers.find(timer=>timer.ms>=10000&&timer.ms<=30000);
  assert.ok(timeout,'a stalled browser PDF iframe must have a bounded retry timeout');
  timeout.fn();
  assert.equal(stalled.removed,true,'the stalled personal-health PDF frame must be retired');
  assert.equal(s.browserPrinted.length,0,'the stalled report must never print');
  assert.match(s.get('status').textContent,/PDF|yazdır|yeniden|tekrar|süre/i,
    'a stalled report needs a clear Turkish retry message');
  s.click('print');
  assert.equal(s.frames.length,2,'a stalled report must not permanently block a later explicit PDF export');
  stalled.onload();
  assert.equal(s.browserPrinted.length,0,'a late load of the cancelled report must never print');
  s.frames[1].onload();
  assert.equal(s.browserPrinted.length,1,'the new valid PDF request must remain printable');
}
{
  // Appending an iframe creates its initial about:blank document before its
  // srcdoc report is ready. Some browsers can deliver the old load first.
  // Printing that document loses the real health PDF and can prematurely
  // release the double-tap guard. Only about:srcdoc may print.
  const s=screen('bp',{browserPrint:true});
  s.get('day').value='2026-11-29';s.get('time').value='11:00';
  s.get('sys').value='120';s.get('dia').value='80';s.submit();
  s.click('print');
  assert.equal(s.frames.length,1);
  const frame=s.frames[0];
  frame.contentDocument.URL='about:blank';
  frame.onload();
  assert.equal(s.browserPrinted.length,0,
    'the preliminary about:blank load must not print an empty health PDF');
  s.click('print');
  assert.equal(s.frames.length,1,
    'the blank load must not release the pending-report lock');
  frame.contentDocument.URL='about:srcdoc';
  frame.onload();
  assert.equal(s.browserPrinted.length,1,
    'only the completed srcdoc report is printable');
}
{
  // Unexpected iframe navigation should not turn into a personal-health PDF
  // print request. The denied frame must release the lock for a new action.
  const s=screen('period',{browserPrint:true});
  s.get('start').value='2026-11-20';s.get('end').value='2026-11-23';s.submit();
  s.click('print');
  const frame=s.frames[0];
  frame.contentDocument.URL='https://unexpected.example/report';
  frame.onload();
  assert.equal(s.browserPrinted.length,0,
    'a navigated foreign document must never print as the current health report');
  assert.equal(frame.removed,true,'unexpected frame must be retired');
  s.click('print');
  assert.equal(s.frames.length,2,
    'a cancelled unsafe frame must not permanently lock health PDF export');
}
{
  // Browser srcdoc loads asynchronously. Rapidly tapping PDF twice before
  // the first load used to create two independent frames/print dialogs for
  // the same sensitive period history. Only one request may be in flight.
  const s=screen('period',{browserPrint:true});
  s.get('start').value='2026-11-20';s.get('end').value='2026-11-23';s.submit();
  s.click('print');s.click('print');
  assert.equal(s.frames.length,1,
    'double-tapping browser PDF before iframe load must not create a second sensitive report');
  s.frames[0].onload();
  assert.equal(s.browserPrinted.length,1,'a double tap must open only one print dialog');
  // Once the first print has been dispatched, an intentional later click is
  // a new request and must remain possible.
  s.click('print');
  assert.equal(s.frames.length,2,'a later explicit print request should still work');
}
{
  // A report rejected while v3 restore is pending is permanently cancelled.
  // A later duplicate load callback after recovery must not resurrect that
  // old print job, even when the current journal bytes happen to match.
  const s=screen('period',{browserPrint:true});
  s.get('start').value='2026-11-20';s.get('end').value='2026-11-23';s.submit();
  s.click('print');
  const frame=s.frames[0],key='kalori_restore_pending_v1';
  s.storage.setItem(key,'{"phase":"restoring"}');
  frame.onload();
  assert.equal(s.browserPrinted.length,0,'pending restore must block the old PDF');
  assert.equal(frame.removed,true,'blocked old PDF frame must be removed');
  s.storage.removeItem(key);
  frame.onload();
  assert.equal(s.browserPrinted.length,0,
    'a delayed duplicate load must not revive a cancelled personal health PDF');
  s.click('print');
  assert.equal(s.frames.length,2,
    'after cancelled restore-time report the browser print lock must allow a fresh request');
  s.frames[1].onload();
  assert.equal(s.browserPrinted.length,1,'the new post-recovery PDF request must print');
}
{
  // Browser fallback loads srcdoc asynchronously. Another tab can edit a
  // health measurement after the initial snapshot and before iframe.onload;
  // printing the previously generated PDF would silently omit that edit.
  const s=screen('bp',{browserPrint:true});
  s.get('day').value='2026-11-29';s.get('time').value='11:00';
  s.get('sys').value='120';s.get('dia').value='80';s.get('note').value='İlk değer';s.submit();
  s.click('print');
  assert.equal(s.frames.length,1,'browser PDF path must create the printable iframe');
  const olderHtml=s.frames[0].srcdoc;
  s.get('records').children[0].children[1].children[0].dispatch('click');
  assert.equal(s.get('note').value,'İlk değer');
  const previous=api.read(s.storage,'bp').records[0];
  api.saveRow(s.storage,'bp',{...previous,sys:145,note:'Başka sekmede değişti'});
  s.frames[0].onload();
  assert.equal(s.browserPrinted.length,0,'async browser PDF must not print stale health values');
  assert.equal(s.get('note').value,'',
    'async browser PDF conflict must not expose an old private Edit note before StorageEvent');
  assert.equal(api.read(s.storage,'bp').records[0].sys,145,'new health value must be preserved');
  assert.match(s.get('status').textContent,/değiş|yeniden|tekrar|güncel/i);
  assert.doesNotMatch(olderHtml,/Başka sekmede değişti/,'the PDF iframe truly contains the older snapshot');
}
{
  // Another tab may delete a sensitive health history while the browser PDF
  // srcdoc iframe is still loading. Hiding the list is insufficient: the
  // detached old report remains in the DOM until a late load or 15s timeout.
  const s=screen('bp',{browserPrint:true});
  s.get('day').value='2026-11-28';s.get('time').value='10:00';
  s.get('sys').value='122';s.get('dia').value='81';
  s.get('note').value='Silinmesi istenen özel PDF notu';s.submit();
  s.click('print');
  assert.equal(s.frames.length,1,'fixture creates one printable private iframe');
  const pending=s.frames[0];
  assert.match(pending.srcdoc,/Silinmesi istenen özel PDF notu/);
  s.storage.removeItem(api.KEYS.bp);
  s.window.dispatch('storage',{key:api.KEYS.bp});
  assert.equal(pending.removed,true,
    'cross-tab deletion must immediately retire the hidden sensitive PDF without waiting 15 seconds');
  pending.onload();
  assert.equal(s.browserPrinted.length,0,'a cancelled old PDF must never print on a delayed iframe load');
  assert.equal(s.storage.getItem(api.KEYS.bp),null,'PDF cancellation cannot recreate deleted health storage');
  assert.match(s.get('status').textContent,/pdf|değiş|yeniden|iptal/i,'cancelled print needs a readable retry explanation');
}
{
  // The same pending private frame must be retired when a six-section
  // restore begins, not merely hidden from the list until its onload fires.
  const s=screen('period',{browserPrint:true});
  s.get('start').value='2026-11-20';s.get('end').value='2026-11-23';
  s.get('note').value='Yedeğe girecek hassas not';s.submit();
  s.click('print');
  const stale=s.frames[0];
  s.window.dispatch('storage',{key:'unrelated-user-setting'});
  assert.notEqual(stale.removed,true,'unrelated storage updates must not cancel a valid pending PDF');
  const marker='kalori_restore_pending_v1';
  s.storage.setItem(marker,'{"phase":"restoring"}');
  s.window.dispatch('storage',{key:marker});
  assert.equal(stale.removed,true,'restore start must immediately dispose of in-flight private PDF');
  s.storage.removeItem(marker);
  s.window.dispatch('storage',{key:marker});
  stale.onload();
  assert.equal(s.browserPrinted.length,0,'the cancelled pre-restore PDF must not revive after marker removal');
  s.click('print');
  s.frames[1].onload();
  assert.equal(s.browserPrinted.length,1,'a fresh PDF request remains available after verified restore completion');
}
{
  // A printed browser PDF srcdoc remains attached for up to 60 seconds.
  // Another tab's delete must retire the already-printed private HTML now,
  // even after onload has cleared the pending-print cancellation callback.
  for(const kind of ['bp','period']){
    const s=screen(kind,{browserPrint:true});
    if(kind==='bp'){
      s.get('day').value='2026-11-30';s.get('time').value='08:40';
      s.get('sys').value='120';s.get('dia').value='80';
    }else{
      s.get('start').value='2026-11-20';s.get('end').value='2026-11-24';
    }
    s.get('note').value='Silinen eski PDF özel notu';s.submit();
    s.click('print');
    const frame=s.frames[0];frame.onload();
    assert.equal(s.browserPrinted.length,1,'the browser has already received a valid report');
    assert.notEqual(frame.removed,true,'fixture retains printed HTML pending delayed cleanup');
    s.window.dispatch('storage',{key:'unrelated-preference'});
    assert.notEqual(frame.removed,true,'unrelated preference changes must not prematurely retire a valid print');
    s.click('print');
    const laterFrame=s.frames[1];laterFrame.onload();
    assert.equal(s.browserPrinted.length,2,'a second explicit user print remains possible');
    s.storage.removeItem(api.KEYS[kind]);
    s.window.dispatch('storage',{key:api.KEYS[kind]});
    assert.equal(frame.removed,true,kind+' deletion must immediately remove the printed private srcdoc');
    assert.equal(laterFrame.removed,true,kind+' deletion must also retire additional completed report copies');
    assert.equal(s.storage.getItem(api.KEYS[kind]),null,'PDF cleanup cannot rewrite personal records');
  }
}
{
  // A combined restore can start after PDF HTML was created, but before the
  // browser fires iframe.onload and opens its print dialog.
  const s=screen('period',{browserPrint:true});
  s.get('start').value='2026-11-20';s.get('end').value='2026-11-23';s.submit();
  s.click('print');
  assert.equal(s.frames.length,1);
  s.storage.setItem('kalori_restore_pending_v1','{"version":1}');
  s.frames[0].onload();
  assert.equal(s.browserPrinted.length,0,'async browser PDF must not print during a v3 restore');
  assert.match(s.get('status').textContent,/geri yükleme|kurtarma|yedek/i);
}
{
  // Storage events are not fired in the same document that writes localStorage.
  // After deleting or editing one's OWN health record, the previous printed
  // PDF iframe must not keep that superseded private note in the DOM for 60s.
  for(const kind of ['bp','period']){
    const s=screen(kind,{browserPrint:true});
    if(kind==='bp'){
      s.get('day').value='2026-11-30';s.get('time').value='12:00';
      s.get('sys').value='120';s.get('dia').value='80';
    }else{
      s.get('start').value='2026-11-20';s.get('end').value='2026-11-22';
    }
    s.get('note').value='Kendi işlemimle silinecek hassas not';s.submit();
    s.click('print');const oldFrame=s.frames[0];oldFrame.onload();
    assert.match(oldFrame.srcdoc,/Kendi işlemimle silinecek hassas not/);
    assert.equal(oldFrame.removed,undefined,'printed frame remains attached before local mutation');
    s.get('records').children[0].children[1].children[1].dispatch('click');
    assert.equal(api.read(s.storage,kind).records.length,0);
    assert.equal(oldFrame.removed,true,
      'same-tab '+kind+' deletion must immediately retire obsolete private PDF HTML');
  }
  // Changing a note while the first iframe is still loading must cancel the
  // pending report, and a late onload must not print its older private text.
  const editing=screen('bp',{browserPrint:true});
  editing.get('day').value='2026-11-30';editing.get('time').value='12:30';
  editing.get('sys').value='123';editing.get('dia').value='80';
  editing.get('note').value='Eski özel not';editing.submit();
  editing.click('print');const pending=editing.frames[0];
  editing.get('records').children[0].children[1].children[0].dispatch('click');
  editing.get('note').value='Güncel özel not';editing.submit();
  assert.equal(pending.removed,true,'same-tab edit must cancel pending PDF before it prints stale private data');
  pending.onload();
  assert.equal(editing.browserPrinted.length,0,'late onload of cancelled own-edit PDF must never print');
  assert.equal(api.read(editing.storage,'bp').records[0].note,'Güncel özel not');
}
{
  // Android's fallback ID generator can repeat when clock/randomness are
  // constrained. A new measurement with that ID must never overwrite the
  // older imported record; it is not an authorized edit.
  class FixedClock extends Date {static now(){return 123456;}}
  const fixedMath=Object.create(Math);fixedMath.random=()=>0;
  const s=screen('bp',{Date:FixedClock,Math:fixedMath});
  const duplicateId='k'+FixedClock.now().toString(36);
  const previous={id:duplicateId,day:'2026-11-28',time:'08:00',sys:118,dia:78,pulse:65,note:'Eski kayıt'};
  const previousRaw=JSON.stringify({records:[previous]});
  s.storage.setItem(api.KEYS.bp,previousRaw);
  s.get('day').value='2026-11-29';s.get('time').value='11:00';
  s.get('sys').value='150';s.get('dia').value='90';s.get('pulse').value='75';s.get('note').value='Yeni ölçüm';
  s.submit();
  assert.equal(s.storage.getItem(api.KEYS.bp),previousRaw,
    'a new health form must not silently overwrite an imported measurement on ID collision');
  assert.match(s.get('status').textContent,/kimlik|tekrar|korun|değişt/i,
    'duplicate ID failure needs understandable feedback');
}
{
  const s=screen('bp');
  s.get('day').value='2026-11-29';s.get('time').value='09:30';s.get('sys').value='120';s.get('dia').value='80';s.get('pulse').value='70';s.get('note').value='Evde';
  s.get('sys').value='70';s.submit();
  assert.equal(api.read(s.storage,'bp').records.length,0,'invalid blood pressure is rejected');
  s.get('sys').value='120';
  s.submit();
  assert.equal(api.read(s.storage,'bp').records.length,1);
  assert.equal(s.get('count').textContent,'1 / 1 kayıt');
  assert.equal(s.get('status').textContent,'Kayıt kaydedildi.');
  s.click('print');assert.equal(s.printed.length,1);assert.match(s.printed[0].html,/Evde/);
  const first=s.get('records').children[0];first.children[1].children[0].dispatch('click');
  assert.equal(s.get('sys').value,120);
  s.get('sys').value='125';s.submit();
  assert.equal(api.read(s.storage,'bp').records.length,1,'edit should not duplicate');
  assert.equal(api.read(s.storage,'bp').records[0].sys,125);
  const edited=s.get('records').children[0];edited.children[1].children[0].dispatch('click');
  api.saveRow(s.storage,'bp',api.read(s.storage,'bp').records[0]&&{...api.read(s.storage,'bp').records[0],sys:127});
  s.get('sys').value='130';s.submit();
  assert.equal(api.read(s.storage,'bp').records[0].sys,127,'an edited measurement cannot overwrite a newer tab change');
  assert.match(s.get('status').textContent,/başka bir sekmede/);
  s.click('cancel');
  const staleDelete=s.get('records').children[0];
  api.saveRow(s.storage,'bp',{...api.read(s.storage,'bp').records[0],sys:128});
  staleDelete.children[1].children[1].dispatch('click');
  assert.equal(api.read(s.storage,'bp').records.length,1,'a stale delete must not erase a newer measurement');
  assert.match(s.get('status').textContent,/başka bir sekmede/);
  s.get('from').value='2026-12-01';s.change('from');assert.equal(s.get('count').textContent,'0 / 1 kayıt');
  s.click('clearFilter');assert.equal(s.get('count').textContent,'1 / 1 kayıt');
  s.get('records').children[0].children[1].children[1].dispatch('click');
  assert.equal(api.read(s.storage,'bp').records.length,0);
  assert.equal(s.get('print').disabled,true);
}
{
  const s=screen('period');
  s.get('start').value='2026-11-24';s.get('end').value='2026-11-28';s.get('flow').value='Orta';s.get('note').value='Günlük';
  s.submit();
  assert.equal(api.read(s.storage,'period').records.length,1);
  assert.match(s.get('records').children[0].children[0].children[1].textContent,/5 gün/);
  s.click('print');assert.match(s.printed[0].html,/Adet takvimi kayıtlarım/);
  s.get('start').value='2026-11-27';s.get('end').value='2026-11-30';s.get('flow').value='Orta';s.submit();
  assert.equal(api.read(s.storage,'period').records.length,1,'overlapping cycle should not persist');
  assert.match(s.get('status').textContent,/çakışıyor/);
  s.get('start').value='2026-12-24';s.get('end').value='2026-12-28';s.submit();
  assert.equal(api.read(s.storage,'period').records.length,2);
  s.get('from').value='2026-11-26';s.get('to').value='2026-11-27';s.change('from');s.change('to');
  assert.equal(s.get('count').textContent,'1 / 2 kayıt','a period spanning the filter window must be visible');
  s.click('clearFilter');
}
{
  // Old but valid period journals can omit the optional end date entirely.
  // HTMLInputElement.value stringifies undefined; editing such a record must
  // show an empty date, not "undefined" (which blocks a legitimate edit).
  const old={id:'historic-no-end',start:'2026-11-20',flow:'Hafif',note:'Eski not',
    importDetails:{source:'kişisel eski yedek'}};
  assert.equal(api.validRecord('period',old),true,'the optional end date is validly omitted');
  const original=JSON.stringify({records:[old]});
  const s=screen('period',{initialEntries:[[api.KEYS.period,original]]});
  let inputValue='';
  Object.defineProperty(s.get('end'),'value',{
    get(){return inputValue;},set(value){inputValue=String(value);}
  });
  s.get('records').children[0].children[1].children[0].dispatch('click');
  assert.equal(s.storage.getItem(api.KEYS.period),original,
    'opening an old period record must never rewrite its source data');
  assert.equal(s.get('end').value,'',
    'the omitted optional period end must render as a blank native date input, not undefined');
  s.get('note').value='Düzenlenmiş eski not';s.submit();
  const updated=api.read(s.storage,'period').records[0];
  assert.equal(updated.note,'Düzenlenmiş eski not','an old open-ended cycle must remain editable');
  assert.equal(updated.end,'','editing an open cycle must not invent a completion date');
  assert.deepEqual(updated.importDetails,old.importDetails,'historical metadata must survive an edit');
}
{
  const s=screen('bp');
  s.get('day').value='2026-11-29';s.get('time').value='08:40';
  s.get('sys').value='120';s.get('dia').value='80';s.get('pulse').value='70';s.get('note').value='İlk ölçüm';
  s.submit();
  api.saveRow(s.storage,'bp',{id:'external-new',day:'2026-11-30',time:'14:00',sys:135,dia:85,pulse:68,note:'Başka sekme ölçümü'});
  // A storage event can be delayed. Printing must read the CURRENT durable
  // journal, not a cached screen snapshot from before the other tab's save.
  s.click('print');
  assert.equal(s.printed.length,1);
  assert.match(s.printed[0].html,/Toplam 2 kayıt/,'PDF must include the latest BP entries');
  assert.match(s.printed[0].html,/Başka sekme ölçümü/,'PDF cannot omit an external-tab measurement');
  s.storage.setItem(api.KEYS.bp,'{broken');
  s.click('print');
  assert.equal(s.printed.length,1,'unreadable health storage must not print a stale personal report');
  assert.match(s.get('status').textContent,/okunamadı|açılamadı|kontrol/i);
}
{
  const s=screen('period');
  s.get('start').value='2026-11-20';s.get('end').value='2026-11-24';s.get('flow').value='Hafif';s.get('note').value='Kişisel dönem';s.submit();
  const key='kalori_restore_pending_v1';
  s.storage.setItem(key,'{"version":1,"keys":["period"]}');
  s.click('print');
  assert.equal(s.printed.length,0,'a combined v3 recovery transaction must prevent exporting potentially partial period records');
  assert.match(s.get('status').textContent,/geri yükleme|kurtarma|yedek/i,'the user needs a clear retry warning');
  s.storage.removeItem(key);s.click('print');
  assert.equal(s.printed.length,1,'PDF export can resume after the backup recovery marker clears');
}
{
  const s=screen('bp');
  s.get('day').value='2026-11-29';s.get('time').value='10:00';s.get('sys').value='123';s.get('dia').value='81';s.get('pulse').value='72';s.get('note').value='Eşzamanlı';s.submit();
  const key='kalori_restore_pending_v1',originalGet=s.storage.getItem.bind(s.storage);
  let interleaved=false;
  s.storage.getItem=keyRead=>{
    const value=originalGet(keyRead);
    if(keyRead===api.KEYS.bp&&!interleaved){interleaved=true;s.storage.setItem(key,'{"version":1,"keys":["bp"]}');}
    return value;
  };
  s.click('print');
  assert.equal(interleaved,true,'test must inject an active recovery after the initial guard and during health snapshot read');
  assert.equal(s.printed.length,0,'recovery starting during BP snapshot must not export a potentially partial report');
  assert.match(s.get('status').textContent,/geri yükleme|kurtarma|yedek/i);
}
{
  const s=screen('bp',{afterReport:storage=>storage.setItem('kalori_restore_pending_v1','{"version":1,"keys":["bp"]}')});
  s.get('day').value='2026-11-29';s.get('time').value='11:15';s.get('sys').value='120';s.get('dia').value='80';s.get('pulse').value='65';s.get('note').value='PDF hazırlığı';s.submit();
  s.click('print');
  assert.equal(s.printed.length,0,'v3 recovery starting while formatting the printable HTML must also block partial PDF export');
  assert.match(s.get('status').textContent,/geri yükleme|kurtarma|yedek/i);
}
{
  // A second tab may edit a BP measurement while a long history is being
  // formatted. No v3 restore is involved, so the restore-marker guard alone
  // must not allow an outdated clinical history to be printed as current.
  const s=screen('bp',{afterReport:storage=>{
    const current=api.read(storage,'bp').records[0];
    api.saveRow(storage,'bp',{...current,sys:149,note:'Başka sekmede güncellendi'});
  }});
  s.get('day').value='2026-11-29';s.get('time').value='10:30';
  s.get('sys').value='120';s.get('dia').value='80';s.get('pulse').value='69';
  s.get('note').value='Eski ölçüm';s.submit();
  s.click('print');
  assert.equal(s.printed.length,0,
    'health report must not print an obsolete BP snapshot when another tab updates during formatting');
  assert.equal(api.read(s.storage,'bp').records[0].sys,149,
    'PDF collision rejection must preserve the external-tab measurement');
  assert.match(s.get('status').textContent,/değiş|yeniden|tekrar|güncel/i,
    'PDF collision requires a clear refresh/retry message');
}
{
  // A cross-tab edit can occur *during* reportHtml, after the 27th round's
  // initial fresh read but before the PDF's final raw-snapshot check. The
  // click detects that conflict without any StorageEvent yet. It must also
  // retire the superseded sensitive Edit note and any earlier printed srcdoc
  // still attached for 60s, not merely refresh the visible history list.
  for(const kind of ['bp','period']){
    let changeDuringReport=false;
    const s=screen(kind,{browserPrint:true,afterReport:storage=>{
      if(!changeDuringReport)return;
      const current=api.read(storage,kind).records[0];
      const next=kind==='bp'?{...current,sys:143,note:'Güncel özel not'}:
        {...current,flow:'Yoğun',note:'Güncel özel not'};
      api.saveRow(storage,kind,next);
    }});
    if(kind==='bp'){
      s.get('day').value='2026-11-30';s.get('time').value='10:40';
      s.get('sys').value='122';s.get('dia').value='82';
    }else{
      s.get('start').value='2026-11-20';s.get('end').value='2026-11-24';
      s.get('flow').value='Orta';
    }
    s.get('note').value='Eski gizli not';s.submit();
    s.click('print');const previousFrame=s.frames[0];previousFrame.onload();
    assert.equal(s.browserPrinted.length,1,'fixture must leave one completed browser PDF frame');
    s.get('records').children[0].children[1].children[0].dispatch('click');
    assert.equal(s.get('note').value,'Eski gizli not');
    changeDuringReport=true;
    s.click('print'); // external write happens during HTML formatting; no StorageEvent
    assert.equal(s.browserPrinted.length,1,'source conflict must not print superseded data');
    assert.equal(s.get('note').value,'',kind+' PDF conflict must retire the stale private edit note immediately');
    assert.equal(s.get('cancel').hidden,true,kind+' must end the superseded edit session');
    assert.equal(previousFrame.removed,true,kind+' must retire the previously printed private iframe');
    assert.equal(api.read(s.storage,kind).records[0].note,'Güncel özel not',
      'UI privacy cleanup cannot change the other tab\'s durable health record');
  }
}
{
  // A new unrelated row also invalidates a PDF snapshot, but does not make
  // the user's unsaved draft for an unchanged *different* row stale. Keep
  // that draft while retiring the previously printed browser report.
  let addUnrelated=false;
  const s=screen('bp',{browserPrint:true,afterReport:storage=>{
    if(addUnrelated)api.createRow(storage,'bp',{
      id:'external-unrelated',day:'2026-11-30',time:'16:10',sys:137,dia:87,pulse:null,note:'Ayrı kayıt'
    });
  }});
  s.get('day').value='2026-11-29';s.get('time').value='09:00';
  s.get('sys').value='122';s.get('dia').value='82';s.get('note').value='İlk kayıt';s.submit();
  s.click('print');const oldFrame=s.frames[0];oldFrame.onload();
  s.get('records').children[0].children[1].children[0].dispatch('click');
  s.get('note').value='Kaydedilmemiş geçerli taslak';
  addUnrelated=true;s.click('print');
  assert.equal(s.get('note').value,'Kaydedilmemiş geçerli taslak',
    'an unrelated row addition must not discard an unsaved edit of an unchanged record');
  assert.equal(s.get('cancel').hidden,false,'the unchanged record must remain editable');
  assert.equal(oldFrame.removed,true,'even an unrelated source change invalidates the old printed PDF');
  assert.equal(api.read(s.storage,'bp').records.length,2,'neither existing nor other-tab rows may be modified by refresh');
}
{
  // Android rejects HTML larger than 3 MB at MainActivity.printReport.
  // The page must not announce a successful print when a valid long history
  // cannot be accepted by its native bridge. UTF-8, not JS char length, counts.
  const s=screen('bp');
  const rows=Array.from({length:4000},(_,index)=>({
    id:'long-note-'+index,day:'2026-11-29',time:'10:30',
    sys:120,dia:80,pulse:70,note:'ö'.repeat(500)
  }));
  assert.equal(api.validData('bp',{records:rows}),true,'a long health journal is valid data');
  const report=api.reportHtml('bp',rows);
  assert.ok(Buffer.byteLength(report,'utf8')>3_000_000,'fixture must exceed Android PDF bridge byte limit');
  s.storage.setItem(api.KEYS.bp,JSON.stringify({records:rows}));
  s.click('print');
  assert.equal(s.printed.length,0,'oversized report must never be dispatched to the rejecting Android bridge');
  assert.match(s.get('status').textContent,/büyük|boyut|böl|fazla|3\s*MB/i,
    'Android should explain why printing did not start rather than claiming success');
  assert.equal(api.read(s.storage,'bp').records.length,4000,'all records must remain untouched');
}
{
  // Encoding a multi-megabyte PDF is synchronous work after the initial
  // freshness guard. Android must not receive a stale sensitive report if a
  // second tab updates the record while the encoder is running.
  let currentScreen,intervened=false;
  class InterleavedEncoder extends TextEncoder {
    encode(html){
      const bytes=super.encode(html);
      const row=api.read(currentScreen.storage,'bp').records[0];
      api.saveRow(currentScreen.storage,'bp',{...row,sys:148,note:'Taze ölçüm'});
      intervened=true;
      return bytes;
    }
  }
  currentScreen=screen('bp',{TextEncoder:InterleavedEncoder});
  const s=currentScreen;
  s.get('day').value='2026-11-29';s.get('time').value='15:00';
  s.get('sys').value='120';s.get('dia').value='80';s.get('note').value='Eski ölçüm';s.submit();
  s.get('records').children[0].children[1].children[0].dispatch('click');
  assert.equal(s.get('note').value,'Eski ölçüm');
  s.click('print');
  assert.equal(intervened,true,'the injected edit must run during Android PDF UTF-8 size checking');
  assert.equal(s.printed.length,0,'native Android bridge must not receive a stale BP report');
  assert.equal(s.get('note').value,'',
    'native PDF encode race must retire a superseded private edit note without waiting for StorageEvent');
  assert.equal(api.read(s.storage,'bp').records[0].sys,148,'fresh BP value must remain stored');
  assert.match(s.get('status').textContent,/değiş|yeniden|tekrar|güncel/i);
}
{
  // A combined v3 restore may also begin during the same encoding window.
  let currentScreen;
  class RestoreDuringEncode extends TextEncoder {
    encode(html){
      currentScreen.storage.setItem('kalori_restore_pending_v1','{"version":1}');
      return super.encode(html);
    }
  }
  currentScreen=screen('period',{TextEncoder:RestoreDuringEncode});
  const s=currentScreen;
  s.get('start').value='2026-11-20';s.get('end').value='2026-11-24';s.submit();
  s.click('print');
  assert.equal(s.printed.length,0,'Android must not print a health section while combined restore starts');
  assert.match(s.get('status').textContent,/geri yükleme|kurtarma|yedek/i);
}
{
  // An Android print bridge can synchronously reject the handoff (for
  // example, PrintManager access failure). The page must handle the error
  // without escaping the click handler or claiming that PDF started.
  const s=screen('bp',{nativePrintError:new Error('PrintManager unavailable')});
  s.get('day').value='2026-11-29';s.get('time').value='16:30';
  s.get('sys').value='122';s.get('dia').value='82';s.submit();
  assert.doesNotThrow(()=>s.click('print'),'native PDF rejection must not crash the health page');
  assert.equal(s.printed.length,0);
  assert.match(s.get('status').textContent,/yazdır|PDF|açılam|tekrar|kontrol/i,
    'a failed Android PDF handoff needs explicit retry feedback');
  assert.equal(api.read(s.storage,'bp').records.length,1,'failed printing cannot change a personal health record');
}
{
  // A v3 restore can start inside the final localStorage.setItem. The health
  // API intentionally rejects the ambiguous save/delete without overwriting
  // the restore marker, but an old UI message claims "Kayıt korunuyor" even
  // when the write was already applied before the marker appeared.
  const s=screen('bp');
  s.get('day').value='2026-11-29';s.get('time').value='17:00';
  s.get('sys').value='124';s.get('dia').value='84';s.submit();
  const originalSet=s.storage.setItem.bind(s.storage);
  s.storage.setItem=(key,value)=>{
    originalSet(key,value);
    if(key===api.KEYS.bp)originalSet('kalori_restore_pending_v1','{"phase":"restoring"}');
  };
  s.get('records').children[0].children[1].children[1].dispatch('click');
  assert.equal(api.read(s.storage,'bp').records.length,0,
    'fixture proves delete can be applied even though the health API throws pending-restore');
  assert.ok(s.storage.getItem('kalori_restore_pending_v1'));
  assert.match(s.get('status').textContent,/belirsiz|kurtarma|geri yükleme/i,
    'ambiguous delete must prompt restore recovery before claiming record safety');
  assert.doesNotMatch(s.get('status').textContent,/kayıt korunuyor/i,
    'a post-write restore collision cannot safely claim the deleted record survived');
}
{
  const s=screen('period');
  const originalSet=s.storage.setItem.bind(s.storage);
  s.storage.setItem=(key,value)=>{
    originalSet(key,value);
    if(key===api.KEYS.period)originalSet('kalori_restore_pending_v1','{"phase":"restoring"}');
  };
  s.get('start').value='2026-11-23';s.get('end').value='2026-11-27';s.submit();
  assert.equal(api.read(s.storage,'period').records.length,1,'post-write restore fixture stores the in-flight period');
  assert.ok(s.storage.getItem('kalori_restore_pending_v1'));
  assert.match(s.get('status').textContent,/belirsiz|kurtarma|geri yükleme/i,
    'ambiguous save must explain recovery, not just generic device storage failure');
}
{
  // A combined restore can start in another tab after a sensitive Edit form
  // opened, with the StorageEvent still queued. A confirmed Delete rejected
  // by the pending restore must not leave the old private BP note/list alive.
  const s=screen('bp');
  s.get('day').value='2026-12-01';s.get('time').value='10:25';
  s.get('sys').value='124';s.get('dia').value='83';
  s.get('note').value='Özel tansiyon açıklaması';s.submit();
  const raw=s.storage.getItem(api.KEYS.bp);
  s.get('records').children[0].children[1].children[0].dispatch('click');
  assert.equal(s.get('note').value,'Özel tansiyon açıklaması');
  const marker='{"phase":"restoring"}';
  s.storage.setItem('kalori_restore_pending_v1',marker);
  s.get('records').children[0].children[1].children[1].dispatch('click');
  assert.equal(s.get('note').value,'','confirmed Delete detecting pending restore must retire stale private BP Edit note');
  assert.equal(s.get('records').children.length,0,
    'pending restore must hide cached BP rows before delayed StorageEvent');
  assert.equal(s.get('print').disabled,true,'pending restore must disable BP PDF');
  assert.equal(s.document.activeElement,s.get('records'),'TalkBack focus must return to protected BP history');
  assert.equal(s.storage.getItem(api.KEYS.bp),raw,'rejected Delete must not touch raw BP records');
  assert.equal(s.storage.getItem('kalori_restore_pending_v1'),marker,'UI cleanup must preserve recovery marker');
}
{
  // The same race occurs on a *valid* period Save, not just on the
  // already-covered invalid-form path: the API rejects the write, but the
  // old private Edit note must be hidden before StorageEvent arrives.
  const s=screen('period');
  s.get('start').value='2026-11-15';s.get('end').value='2026-11-18';
  s.get('note').value='Özel adet açıklaması';s.submit();
  const raw=s.storage.getItem(api.KEYS.period);
  s.get('records').children[0].children[1].children[0].dispatch('click');
  assert.equal(s.get('note').value,'Özel adet açıklaması');
  const marker='{"phase":"restoring"}';
  s.storage.setItem('kalori_restore_pending_v1',marker);
  s.get('note').value='Güncellenmemiş hassas taslak';
  s.submit();
  assert.equal(s.get('note').value,'','valid Save detecting pending restore must retire stale private period Edit note');
  assert.equal(s.get('records').children.length,0,
    'pending restore must hide cached period rows before delayed StorageEvent');
  assert.equal(s.get('print').disabled,true,'pending restore must disable period PDF');
  assert.equal(s.document.activeElement,s.get('records'),'TalkBack focus must return to protected period history');
  assert.equal(s.storage.getItem(api.KEYS.period),raw,'rejected Save must not touch raw period records');
  assert.equal(s.storage.getItem('kalori_restore_pending_v1'),marker,'UI cleanup must preserve recovery marker');
}
{
  // Repeated identical screen-reader labels leave the user unable to tell
  // which sensitive measurement/cycle is about to be edited or deleted.
  const s=screen('bp');
  for(const [time,sys] of [['08:00',120],['09:00',135]]){
    s.get('day').value='2026-11-29';s.get('time').value=time;
    s.get('sys').value=String(sys);s.get('dia').value='80';s.submit();
  }
  const buttons=s.get('records').children.map(item=>item.children[1].children);
  for(const [edit,del] of buttons){
    assert.match(edit.attributes['aria-label']||'',/tansiyon|ölçüm/i,'edit button must identify the BP row');
    assert.match(del.attributes['aria-label']||'',/sil/i,'delete button must identify the BP row');
  }
  assert.notEqual(buttons[0][1].attributes['aria-label'],buttons[1][1].attributes['aria-label'],
    'two different BP rows need distinguishable delete labels');
  const p=screen('period');
  p.get('start').value='2026-11-20';p.get('end').value='2026-11-24';p.submit();
  assert.match(p.get('records').children[0].children[1].children[1].attributes['aria-label']||'',/adet.*sil/i,
    'period history delete button must identify the cycle');
}
{
  // Separate home readings may legitimately have identical date, time and
  // pressures; previously both actions had identical TalkBack labels. A
  // screen-reader user then cannot distinguish which row will be deleted.
  const s=screen('bp');
  for(let i=0;i<2;i++){
    s.get('day').value='2026-11-29';s.get('time').value='08:00';
    s.get('sys').value='120';s.get('dia').value='80';s.submit();
  }
  const bpLabels=s.get('records').children.map(item=>item.children[1].children[1].attributes['aria-label']);
  assert.equal(api.read(s.storage,'bp').records.length,2,'two physically distinct equal-value readings are stored');
  assert.notEqual(bpLabels[0],bpLabels[1],
    'identical BP date/time/value rows must still have distinguishable accessible delete actions');
  // Old imported period histories may contain overlapping/identical dates.
  // They remain readable rather than being automatically dropped or merged.
  const historicPeriods={records:[
    {id:'old-a',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'Kayıt A'},
    {id:'old-b',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'Kayıt B'}
  ]};
  const p=screen('period',{initialEntries:[[api.KEYS.period,JSON.stringify(historicPeriods)]]});
  const periodLabels=p.get('records').children.map(item=>item.children[1].children[1].attributes['aria-label']);
  assert.notEqual(periodLabels[0],periodLabels[1],
    'equal-date historical periods must have distinct TalkBack delete labels without changing the records');
  assert.deepEqual(api.read(p.storage,'period'),historicPeriods,
    'making historical periods accessible must never rewrite or deduplicate old health data');
}
{
  // A distinct screen-reader label on the button is not sufficient when the
  // destructive confirmation itself says only "Bu kaydı silmek...". Include
  // the displayed row position and BP values so an accidental tap can be
  // recognized before an irreversible deletion is confirmed.
  const s=screen('bp');
  for(let i=0;i<2;i++){
    s.get('day').value='2026-11-29';s.get('time').value='08:00';
    s.get('sys').value='120';s.get('dia').value='80';s.submit();
  }
  s.get('records').children[1].children[1].children[1].dispatch('click');
  assert.match(s.prompts.at(-1)||'',/2\. kayıt.*2026-11-29.*08:00.*120\/80/i,
    'a destructive BP confirmation must identify the exact visible row and measurement');
  assert.equal(api.read(s.storage,'bp').records.length,1,'confirmed delete still removes only one distinct BP row');
  const historicPeriods={records:[
    {id:'period-old-a',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'A'},
    {id:'period-old-b',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'B'}
  ]};
  const p=screen('period',{initialEntries:[[api.KEYS.period,JSON.stringify(historicPeriods)]]});
  p.get('records').children[1].children[1].children[1].dispatch('click');
  assert.match(p.prompts.at(-1)||'',/2\. kayıt.*2026-11-20.*2026-11-24/i,
    'a historical overlapping period must have a specific destructive confirmation');
  assert.deepEqual(api.read(p.storage,'period').records,[historicPeriods.records[0]],
    'confirming one historical period must preserve the other record exactly');
}
{
  // A successful delete redraws the entire list, removing the focused
  // button. Keyboard/TalkBack focus must land on a still-present control or
  // list container, including when the last entry is removed. Cancelling a
  // confirmation must leave focus on the original action instead.
  const s=screen('bp');
  s.get('day').value='2026-11-29';s.get('time').value='09:00';
  s.get('sys').value='120';s.get('dia').value='80';s.submit();
  const remove=s.get('records').children[0].children[1].children[1];
  remove.focus();
  assert.equal(s.document.activeElement,remove,'fixture focuses the real delete action');
  remove.dispatch('click');
  assert.equal(api.read(s.storage,'bp').records.length,0,'successful deletion still removes only the chosen row');
  assert.equal(s.document.activeElement,s.get('records'),
    'delete must put accessibility focus on the refreshed list instead of leaving it on a detached button');
  assert.equal(s.get('records').tabIndex,-1,'the list must be programmatically focusable');
  const cancelled=screen('period',{confirmResult:false});
  cancelled.get('start').value='2026-11-20';cancelled.submit();
  const cancelledAction=cancelled.get('records').children[0].children[1].children[1];
  cancelledAction.focus();cancelledAction.dispatch('click');
  assert.equal(cancelled.document.activeElement,cancelledAction,
    'cancelled deletion must not steal focus from the original action');
}
{
  // localStorage.clear() in another tab dispatches a storage event with a
  // null key. After clearing personal data, the visible health history and
  // printable report must not keep exposing stale blood-pressure/period rows.
  for(const kind of ['bp','period']){
    const row=kind==='bp'
      ?{id:'bp-private',day:'2026-11-28',time:'09:30',sys:122,dia:82,pulse:70,note:'Özel ölçüm'}
      :{id:'period-private',start:'2026-11-20',end:'2026-11-23',flow:'Orta',note:'Özel adet notu'};
    const key=api.KEYS[kind],raw=JSON.stringify({records:[row]});
    const s=screen(kind,{initialEntries:[[key,raw]]});
    assert.equal(s.get('records').children.length,1,'saved health history is initially displayed');
    s.storage.removeItem(key);
    s.window.dispatch('storage',{key:null});
    assert.equal(s.get('records').children.length,1,'the cleared view must show its single empty-state message');
    assert.equal(s.get('records').children[0].tag,'p',
      'a cross-tab localStorage.clear() must immediately hide erased private '+kind+' records');
    assert.equal(s.get('print').disabled,true,'erased '+kind+' records must not remain exportable');
    assert.equal(s.get('count').textContent,'0 / 0 kayıt','the record count must follow cleared storage');
    assert.equal(s.storage.getItem(key),null,'the health UI must never recreate cleared raw data');
  }
}
{
  // A cross-tab clear removes the source record, but the edit form is a
  // second sensitive presentation. Clearing only the list/PDF leaves the
  // deleted BP/period note visible in editable controls indefinitely.
  for(const kind of ['bp','period']){
    const row=kind==='bp'
      ?{id:'editable-bp',day:'2026-11-28',time:'10:20',sys:131,dia:89,pulse:71,note:'Gizli tansiyon notu'}
      :{id:'editable-period',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'Gizli adet notu'};
    const key=api.KEYS[kind],raw=JSON.stringify({records:[row]});
    const s=screen(kind,{initialEntries:[[key,raw]]});
    s.get('records').children[0].children[1].children[0].dispatch('click');
    assert.equal(s.get('note').value,row.note,'fixture enters edit mode with a private note');
    s.storage.removeItem(key);
    s.window.dispatch('storage',{key:null});
    assert.equal(s.get('note').value,'',kind+' cross-tab deletion must clear the old private edit note');
    assert.equal(s.get('cancel').hidden,true,'deleted '+kind+' record must not remain in edit mode');
    assert.equal(s.get('records').children[0].tag,'p','deleted '+kind+' row must remain absent from the list');
    assert.equal(s.storage.getItem(key),null,'clearing a stale edit may not repopulate deleted source data');
  }
}
{
  // A pending six-section restore is also a private-data transition. An
  // in-flight edit of the old health snapshot must not survive visibly in
  // the form while the list is hidden and the restored section is unstable.
  const row={id:'edit-old',day:'2026-11-28',time:'08:00',sys:120,dia:80,pulse:70,note:'Eski hassas ölçüm'};
  const raw=JSON.stringify({records:[row]});
  const s=screen('bp',{initialEntries:[[api.KEYS.bp,raw]]});
  s.get('records').children[0].children[1].children[0].dispatch('click');
  assert.equal(s.get('note').value,row.note);
  s.storage.setItem('kalori_restore_pending_v1','{"phase":"restoring"}');
  s.window.dispatch('storage',{key:'kalori_restore_pending_v1'});
  assert.equal(s.get('records').children.length,0,'pending restore hides transitional history');
  assert.equal(s.get('note').value,'','pending restore must also hide the old private edit note');
  assert.equal(s.get('cancel').hidden,true,'pending restore must cancel the stale edit session');
  assert.equal(s.storage.getItem(api.KEYS.bp),raw,'canceling only the UI edit never changes historical storage');
}
{
  // A single-row deletion by another tab emits a named-key storage event,
  // whereas an unrelated new measurement should not erase an unsaved edit.
  const original={id:'row-to-edit',day:'2026-11-28',time:'12:00',sys:118,dia:78,pulse:68,note:'Özgün not'};
  const s=screen('bp',{initialEntries:[[api.KEYS.bp,JSON.stringify({records:[original]})]]});
  s.get('records').children[0].children[1].children[0].dispatch('click');
  s.get('note').value='Kaydedilmemiş yeni not';
  api.saveRow(s.storage,'bp',{id:'different-row',day:'2026-11-29',time:'13:00',sys:125,dia:83,pulse:69,note:'Diğer tab'});
  s.window.dispatch('storage',{key:api.KEYS.bp});
  assert.equal(s.get('note').value,'Kaydedilmemiş yeni not','an unrelated new BP entry must preserve an unsaved edit');
  assert.equal(s.get('cancel').hidden,false,'a still-valid row stays editable');
  api.removeRow(s.storage,'bp',original.id,original);
  s.window.dispatch('storage',{key:api.KEYS.bp});
  assert.equal(s.get('note').value,'','another-tab deletion of the edited row must clear its private form');
  assert.equal(s.get('cancel').hidden,true,'the deleted row must no longer be offered for stale edits');
  assert.equal(api.read(s.storage,'bp').records.length,1,'only the external deletion and addition determine source health data');
}
{
  // Another tab can replace the *same* record (including removal of its
  // private note) while this tab is editing it. A matching ID is not proof
  // that the old private form remains authorized to display that snapshot.
  for(const kind of ['bp','period']){
    const original=kind==='bp'
      ?{id:'shared-edit',day:'2026-11-28',time:'09:30',sys:120,dia:80,pulse:70,note:'Eski gizli not'}
      :{id:'shared-edit',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'Eski gizli not'};
    const s=screen(kind,{initialEntries:[[api.KEYS[kind],JSON.stringify({records:[original]})]]});
    s.get('records').children[0].children[1].children[0].dispatch('click');
    assert.equal(s.get('note').value,'Eski gizli not');
    api.saveRow(s.storage,kind,{...original,note:'Yeni özel not'},original);
    s.window.dispatch('storage',{key:api.KEYS[kind]});
    assert.equal(s.get('note').value,'',kind+' externally replaced record must retire its stale private note');
    assert.equal(s.get('cancel').hidden,true,kind+' externally replaced record must exit stale edit mode');
    assert.equal(api.read(s.storage,kind).records[0].note,'Yeni özel not','external revision must remain untouched');
  }
}
{
  // Cross-tab StorageEvent delivery is asynchronous. A user can explicitly
  // tap PDF *after* another tab replaced the very BP/period row they are
  // editing, but *before* the event reaches this tab. PDF fetches the fresh
  // source and must also retire the superseded sensitive edit form.
  for(const kind of ['bp','period']){
    const original=kind==='bp'
      ?{id:'delayed-event',day:'2026-11-28',time:'09:30',sys:120,dia:80,pulse:70,note:'Gizli eski not'}
      :{id:'delayed-event',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'Gizli eski not'};
    const s=screen(kind,{initialEntries:[[api.KEYS[kind],JSON.stringify({records:[original]})]]});
    s.get('records').children[0].children[1].children[0].dispatch('click');
    assert.equal(s.get('note').value,'Gizli eski not');
    api.saveRow(s.storage,kind,{...original,note:'Yeni kaynak notu'},original);
    s.click('print'); // storage event deliberately not delivered yet
    assert.equal(s.get('note').value,'',kind+' fresh PDF read must hide a superseded private edit note before StorageEvent');
    assert.equal(s.get('cancel').hidden,true,kind+' fresh PDF read must cancel stale edit session');
    assert.equal(s.printed.length,1,kind+' PDF may still print the latest verified source');
    assert.match(s.printed[0].html,/Yeni kaynak notu/,kind+' PDF must use the new source note');
    assert.equal(api.read(s.storage,kind).records[0].note,'Yeni kaynak notu','privacy cleanup must not change the source');
  }
  const unchanged={id:'still-editable',day:'2026-11-28',time:'09:30',sys:120,dia:80,pulse:70,note:'Özgün not'};
  const s=screen('bp',{initialEntries:[[api.KEYS.bp,JSON.stringify({records:[unchanged]})]]});
  s.get('records').children[0].children[1].children[0].dispatch('click');
  s.get('note').value='Kaydedilmemiş kendi notum';
  api.createRow(s.storage,'bp',{id:'unrelated-external',day:'2026-11-29',time:'10:30',sys:125,dia:85,pulse:null,note:'Başka satır'});
  s.click('print'); // event for unrelated row also delayed
  assert.equal(s.get('note').value,'Kaydedilmemiş kendi notum','a fresh PDF read must preserve a draft when its exact source row is unchanged');
  assert.equal(s.get('cancel').hidden,false,'the still-valid edit remains available');
  assert.match(s.printed[0].html,/Başka satır/,'PDF includes the new independent record');
}
{
  // A StorageEvent from another tab is queued, not delivered synchronously.
  // Clicking an already-rendered Edit button must not copy the old private
  // BP/period note back into the form after that exact row was replaced.
  for(const kind of ['bp','period']){
    const original=kind==='bp'
      ?{id:'delayed-edit',day:'2026-11-28',time:'09:30',sys:120,dia:80,pulse:70,note:'Eski hassas not'}
      :{id:'delayed-edit',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'Eski hassas not'};
    const s=screen(kind,{initialEntries:[[api.KEYS[kind],JSON.stringify({records:[original]})]]});
    const staleEditButton=s.get('records').children[0].children[1].children[0];
    api.saveRow(s.storage,kind,{...original,note:'Yeni kaynak notu'},original);
    staleEditButton.dispatch('click'); // no StorageEvent yet
    assert.equal(s.get('note').value,'',kind+' Edit tap must not resurface an externally superseded private note');
    assert.equal(s.get('cancel').hidden,true,kind+' Edit tap must not start a stale editing session');
    assert.equal(s.document.activeElement,s.get('records'),kind+' stale Edit button must return keyboard focus to refreshed history');
    assert.equal(api.read(s.storage,kind).records[0].note,'Yeni kaynak notu',kind+' stale-tap cleanup must not write health storage');
    const deleted=screen(kind,{initialEntries:[[api.KEYS[kind],JSON.stringify({records:[original]})]]});
    const deletedButton=deleted.get('records').children[0].children[1].children[0];
    api.removeRow(deleted.storage,kind,original.id,original);
    deletedButton.dispatch('click');
    assert.equal(deleted.get('note').value,'',kind+' Edit tap must not reveal a note from an already-deleted row');
    assert.equal(deleted.get('cancel').hidden,true,kind+' deleted row cannot enter stale edit mode');
    assert.equal(deleted.document.activeElement,deleted.get('records'),kind+' deleted Edit button must not strand keyboard focus');

    const pending=screen(kind,{initialEntries:[[api.KEYS[kind],JSON.stringify({records:[original]})]]});
    const pendingButton=pending.get('records').children[0].children[1].children[0];
    const raw=pending.storage.getItem(api.KEYS[kind]);
    pending.storage.setItem('kalori_restore_pending_v1','{"phase":"restoring"}');
    pendingButton.dispatch('click');
    assert.equal(pending.get('note').value,'',kind+' Edit tap during restore must not reveal pre-restore notes');
    assert.equal(pending.get('records').children.length,0,kind+' restore-in-progress must hide transitional rows');
    assert.equal(pending.storage.getItem(api.KEYS[kind]),raw,kind+' UI guard leaves source bytes unmodified');

    const unchanged=screen(kind,{initialEntries:[[api.KEYS[kind],JSON.stringify({records:[original]})]]});
    const validButton=unchanged.get('records').children[0].children[1].children[0];
    const other=kind==='bp'
      ?{id:'unrelated',day:'2026-11-29',time:'10:15',sys:125,dia:80,pulse:70,note:'İkinci satır'}
      :{id:'unrelated',start:'2026-11-26',end:'2026-11-29',flow:'Hafif',note:'İkinci satır'};
    api.createRow(unchanged.storage,kind,other);
    validButton.dispatch('click');
    assert.equal(unchanged.get('note').value,original.note,kind+' unrelated new row must not block legitimate Edit');
    assert.equal(unchanged.get('cancel').hidden,false,kind+' unchanged row stays editable despite delayed event');
  }
}
{
  // An imported BP/period record may carry nested historical annotations.
  // JSON.parse creates fresh annotation objects after any other-tab write.
  // An unrelated new row must not discard the user's unsaved, valid edit
  // just because the identical annotation is no longer reference-equal.
  for(const kind of ['bp','period']){
    const original=kind==='bp'
      ?{id:'annotated-edit',day:'2026-11-28',time:'09:30',sys:120,dia:80,pulse:70,note:'Özgün özel not'}
      :{id:'annotated-edit',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'Özgün özel not'};
    original.importDetails={origin:{section:'legacy-health',sequence:[1,{v:'kaynak'}]}};
    const key=api.KEYS[kind],raw=JSON.stringify({records:[original]});
    const s=screen(kind,{initialEntries:[[key,raw]]});
    s.get('records').children[0].children[1].children[0].dispatch('click');
    s.get('note').value='Kaydedilmemiş özel taslağım';
    const unrelated=kind==='bp'
      ?{id:'second',day:'2026-11-29',time:'10:00',sys:125,dia:82,pulse:null,note:'Başka ölçüm'}
      :{id:'second',start:'2026-11-27',end:'2026-11-30',flow:'Hafif',note:'Başka dönem'};
    api.createRow(s.storage,kind,unrelated);
    const changedRaw=s.storage.getItem(key);
    s.window.dispatch('storage',{key});
    assert.equal(s.get('note').value,'Kaydedilmemiş özel taslağım',
      kind+' unchanged annotated source row must retain its valid unsaved edit after an unrelated StorageEvent');
    assert.equal(s.get('cancel').hidden,false,kind+' same annotated row stays editable');
    assert.equal(s.storage.getItem(key),changedRaw,kind+' draft protection never rewrites personal source bytes');
    s.click('print');
    assert.equal(s.get('note').value,'Kaydedilmemiş özel taslağım',
      kind+' an explicit PDF refresh must also retain unchanged annotated edits');
    assert.equal(s.printed.length,1,kind+' verified current health history is still printable');
    s.submit();
    const updated=api.read(s.storage,kind).records.find(row=>row.id==='annotated-edit');
    assert.equal(updated.note,'Kaydedilmemiş özel taslağım',kind+' annotated row must remain savable');
    assert.deepEqual(updated.importDetails,original.importDetails,kind+' imported metadata must be preserved exactly');
    assert.equal(api.read(s.storage,kind).records.length,2,kind+' unrelated row must survive the draft save');

    const stale=screen(kind,{initialEntries:[[key,raw]]});
    stale.get('records').children[0].children[1].children[0].dispatch('click');
    const revised={...original,importDetails:{origin:{section:'corrected-source',sequence:[1,{v:'kaynak'}]}}};
    api.saveRow(stale.storage,kind,revised,original);
    stale.window.dispatch('storage',{key});
    assert.equal(stale.get('note').value,'',kind+' changed nested source evidence must still retire the stale sensitive edit');
    assert.equal(stale.get('cancel').hidden,true,kind+' changed nested evidence must exit obsolete edit mode');
    assert.deepEqual(api.read(stale.storage,kind).records[0].importDetails,revised.importDetails,
      kind+' cancelling stale editing must never rewrite changed imported evidence');
  }
}
{
  // A user can submit an invalid edited measurement while the other tab's
  // StorageEvent is still queued. Invalid local values must not bypass the
  // source check and leave a superseded private note exposed indefinitely.
  for(const kind of ['bp','period']){
    const original=kind==='bp'?
      {id:'invalid-stale',day:'2026-12-01',time:'09:45',sys:121,dia:81,pulse:70,note:'Eski özel tansiyon notu'}:
      {id:'invalid-stale',start:'2026-11-20',end:'2026-11-23',flow:'Orta',note:'Eski özel adet notu'};
    const key=api.KEYS[kind],raw=JSON.stringify({records:[original]});
    const stale=screen(kind,{initialEntries:[[key,raw]]});
    stale.get('records').children[0].children[1].children[0].dispatch('click');
    stale.get('note').value='Geçersiz eski hassas taslak';
    if(kind==='bp')stale.get('sys').value='70';
    else stale.get('end').value='2026-11-19';
    api.saveRow(stale.storage,kind,{...original,note:'Diğer sekmenin yeni özel notu'},original);
    const revisedRaw=stale.storage.getItem(key);
    stale.submit(); // invalid input and queued cross-tab StorageEvent
    assert.equal(stale.get('note').value,'',kind+' invalid Save must retire superseded sensitive edit note');
    assert.equal(stale.get('cancel').hidden,true,kind+' invalid Save cannot retain expired Edit mode');
    assert.equal(stale.document.activeElement,stale.get('records'),kind+' stale invalid Save restores TalkBack focus');
    assert.equal(stale.storage.getItem(key),revisedRaw,kind+' invalid Save must preserve current raw record');
    assert.match(stale.get('records').children[0].children[0].children.at(-1).textContent,/Diğer sekmenin yeni özel notu/);

    const unrelated=screen(kind,{initialEntries:[[key,raw]]});
    unrelated.get('records').children[0].children[1].children[0].dispatch('click');
    unrelated.get('note').value='Kaydedilmemiş kişisel taslağım';
    if(kind==='bp')unrelated.get('sys').value='70';
    else unrelated.get('end').value='2026-11-19';
    const other=kind==='bp'?
      {id:'other-invalid-save',day:'2026-11-30',time:'10:00',sys:130,dia:85,pulse:null,note:'İlgisiz ölçüm'}:
      {id:'other-invalid-save',start:'2026-11-27',end:'2026-11-29',flow:'Hafif',note:'İlgisiz dönem'};
    api.createRow(unrelated.storage,kind,other);
    unrelated.submit();
    assert.equal(unrelated.get('note').value,'Kaydedilmemiş kişisel taslağım',kind+' unrelated insertion cannot discard invalid private draft');
    assert.equal(unrelated.get('cancel').hidden,false,kind+' unrelated insertion keeps edit active');

    const restoring=screen(kind,{initialEntries:[[key,raw]]});
    restoring.get('records').children[0].children[1].children[0].dispatch('click');
    if(kind==='bp')restoring.get('sys').value='70';
    else restoring.get('end').value='2026-11-19';
    restoring.storage.setItem('kalori_restore_pending_v1','{"phase":"restoring"}');
    restoring.submit();
    assert.equal(restoring.get('note').value,'',kind+' invalid Save must hide pre-restore private note');
    assert.equal(restoring.get('records').children.length,0,kind+' invalid Save must not display transitional restore history');
    assert.equal(restoring.storage.getItem(key),raw,kind+' recovery must preserve raw original history');
  }
}
{
  // StorageEvent may be delivered after the user presses Save. The health
  // storage layer then rejects the replaced row with STALE_EDIT, but the
  // screen must also retire the superseded private Edit note immediately.
  for(const kind of ['bp','period']){
    const original=kind==='bp'?{id:'save-stale',day:'2026-12-01',time:'09:30',sys:122,dia:82,pulse:69,note:'Özel eski tansiyon notu'}:
      {id:'save-stale',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'Özel eski adet notu'};
    const key=api.KEYS[kind];
    const s=screen(kind,{initialEntries:[[key,JSON.stringify({records:[original]})]]});
    s.get('records').children[0].children[1].children[0].dispatch('click');
    assert.equal(s.get('cancel').hidden,false,kind+' edit is open before competing save');
    s.get('note').value='Kaydedilmemiş eski özel taslak';
    api.saveRow(s.storage,kind,{...original,note:'Yeni başka sekme özel notu'},original);
    const freshRaw=s.storage.getItem(key);
    s.submit(); // StorageEvent from the other tab has NOT arrived.
    assert.equal(s.get('note').value,'',kind+' rejected stale Save must remove superseded private Edit note');
    assert.equal(s.get('cancel').hidden,true,kind+' stale Save must leave the expired edit mode');
    assert.equal(s.storage.getItem(key),freshRaw,kind+' stale Save must not overwrite the other tab');
    assert.match(s.get('records').children[0].children[0].children.at(-1).textContent,/Yeni başka sekme özel notu/,
      kind+' stale Save must show the current source note in refreshed history');
    assert.equal(s.document.activeElement,s.get('records'),kind+' stale Save must restore keyboard/TalkBack focus');

    const removed=screen(kind,{initialEntries:[[key,JSON.stringify({records:[original]})]]});
    removed.get('records').children[0].children[1].children[0].dispatch('click');
    removed.get('note').value='Silinmiş kaydın eski hassas taslağı';
    api.removeRow(removed.storage,kind,original.id,original);
    removed.submit(); // Still no cross-tab StorageEvent.
    assert.equal(removed.get('note').value,'',kind+' deleted-row Save must retire old private note');
    assert.equal(removed.get('cancel').hidden,true,kind+' deleted-row Save cannot stay in Edit mode');
    assert.equal(removed.get('print').disabled,true,kind+' deleted-row Save refreshes the empty history');
    assert.equal(api.read(removed.storage,kind).records.length,0,kind+' deleted source is never resurrected');

    const unrelated=screen(kind,{initialEntries:[[key,JSON.stringify({records:[original]})]]});
    unrelated.get('records').children[0].children[1].children[0].dispatch('click');
    unrelated.get('note').value='Geçerli kaydedilmemiş özel notum';
    const other=kind==='bp'?{id:'unrelated-save',day:'2026-11-30',time:'10:00',sys:130,dia:86,pulse:72,note:'Başka ölçüm'}:
      {id:'unrelated-save',start:'2026-11-27',end:'2026-11-30',flow:'Hafif',note:'Başka dönem'};
    api.createRow(unrelated.storage,kind,other);
    unrelated.submit();
    const retained=api.read(unrelated.storage,kind);
    assert.equal(retained.records.length,2,kind+' a valid Save must preserve the unrelated external record');
    assert.equal(retained.records.find(row=>row.id===original.id).note,'Geçerli kaydedilmemiş özel notum',
      kind+' a valid Save after unrelated changes must retain the local draft');
  }
}
{
  // Native confirm() can hold the UI interaction while a competing tab
  // replaces or deletes this exact private row. Cancelling must not leave
  // its superseded edit note exposed until an asynchronous StorageEvent.
  for(const kind of ['bp','period']){
    const original=kind==='bp'?
      {id:'cancel-race',day:'2026-12-01',time:'10:30',sys:122,dia:82,pulse:null,note:'Eski hassas tansiyon notu'}:
      {id:'cancel-race',start:'2026-11-21',end:'2026-11-25',flow:'Orta',note:'Eski hassas adet notu'};
    const key=api.KEYS[kind],raw=JSON.stringify({records:[original]});
    const s=screen(kind,{initialEntries:[[key,raw]],confirmResult:false,onConfirm:storage=>{
      api.saveRow(storage,kind,{...original,note:'Yeni sekmenin güncel notu'},original);
    }});
    const actions=s.get('records').children[0].children[1].children;
    actions[0].dispatch('click');
    assert.equal(s.get('note').value,original.note);
    actions[1].focus();actions[1].dispatch('click');
    assert.equal(s.get('note').value,'',kind+' cancelled stale Sil must retire the old private edit note');
    assert.equal(s.get('cancel').hidden,true,kind+' cancelled stale Sil must exit expired edit mode');
    assert.equal(s.document.activeElement,s.get('records'),kind+' replaced Sil action must return TalkBack focus to live history');
    assert.equal(api.read(s.storage,kind).records[0].note,'Yeni sekmenin güncel notu',kind+' cancelling Sil must not alter current storage');
    assert.match(s.get('records').children[0].children[0].children.at(-1).textContent,/Yeni sekmenin güncel notu/,
      kind+' cancelled stale Sil must show current source history without waiting for StorageEvent');

    const retained=screen(kind,{initialEntries:[[key,raw]],confirmResult:false,onConfirm:storage=>{
      const unrelated=kind==='bp'?
        {id:'other-after-confirm',day:'2026-12-01',time:'11:45',sys:125,dia:85,pulse:null,note:'Ayrı ölçüm'}:
        {id:'other-after-confirm',start:'2026-11-27',end:'2026-11-29',flow:'Hafif',note:'Ayrı adet kaydı'};
      api.createRow(storage,kind,unrelated);
    }});
    const stableActions=retained.get('records').children[0].children[1].children;
    stableActions[0].dispatch('click');retained.get('note').value='Geçerli kaydedilmemiş taslağım';
    stableActions[1].focus();stableActions[1].dispatch('click');
    assert.equal(retained.get('note').value,'Geçerli kaydedilmemiş taslağım',
      kind+' unrelated cross-tab insertion during cancelled Sil cannot discard valid draft');
    assert.equal(retained.document.activeElement,stableActions[1],
      kind+' cancelled unchanged Sil must not steal TalkBack focus');
    assert.equal(retained.get('cancel').hidden,false,kind+' original edit remains active');
    retained.submit();
    assert.equal(api.read(retained.storage,kind).records.find(item=>item.id===original.id).note,'Geçerli kaydedilmemiş taslağım',
      kind+' a cancelled delete leaves the still-current draft savable');

    const marker='kalori_restore_pending_v1';
    const restoring=screen(kind,{initialEntries:[[key,raw]],confirmResult:false,onConfirm:storage=>{
      storage.setItem(marker,'{"phase":"restoring"}');
    }});
    const restoreActions=restoring.get('records').children[0].children[1].children;
    restoreActions[0].dispatch('click');restoreActions[1].dispatch('click');
    assert.equal(restoring.get('note').value,'',kind+' cancelled Sil must hide pre-restore private note');
    assert.equal(restoring.get('records').children.length,0,kind+' restore during confirmation must hide transitional rows');
    assert.equal(restoring.storage.getItem(key),raw,kind+' UI recovery cleanup must not rewrite raw personal source');
  }
}
{
  // A delayed StorageEvent also races an old Sil button while an Edit form is
  // open. The storage layer rejects the old row with STALE_EDIT, but simply
  // reloading the list leaves its superseded private note on the screen.
  // Both the edit draft and keyboard/TalkBack focus must be retired before
  // the user can mistake it for the latest BP/period record.
  for(const kind of ['bp','period']){
    const original=kind==='bp'?
      {id:'delete-race',day:'2026-12-01',time:'09:30',sys:124,dia:84,pulse:70,note:'Eski tansiyon özel notu'}:
      {id:'delete-race',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:'Eski adet özel notu'};
    const key=api.KEYS[kind];
    const s=screen(kind,{initialEntries:[[key,JSON.stringify({records:[original]})]]});
    const buttons=s.get('records').children[0].children[1].children;
    buttons[0].dispatch('click');
    s.get('note').value='Kaydedilmemiş eski gizli taslak';
    api.saveRow(s.storage,kind,{...original,note:'Başka sekmenin güncel özel notu'},original);
    const latestRaw=s.storage.getItem(key);
    buttons[1].focus();buttons[1].dispatch('click'); // No StorageEvent delivered yet.
    assert.equal(s.get('note').value,'',kind+' rejected stale Sil must clear superseded private Edit note');
    assert.equal(s.get('cancel').hidden,true,kind+' stale Sil must leave obsolete edit session');
    assert.equal(s.document.activeElement,s.get('records'),kind+' stale Sil must restore TalkBack/keyboard focus');
    assert.equal(s.storage.getItem(key),latestRaw,kind+' stale Sil must not overwrite a competing edit');
    assert.match(s.get('records').children[0].children[0].children.at(-1).textContent,/Başka sekmenin güncel özel notu/,
      kind+' the refreshed history must display the new source note');

    const deleted=screen(kind,{initialEntries:[[key,JSON.stringify({records:[original]})]]});
    const oldButtons=deleted.get('records').children[0].children[1].children;
    oldButtons[0].dispatch('click');
    deleted.get('note').value='Silinen kaydın hassas taslağı';
    api.removeRow(deleted.storage,kind,original.id,original);
    oldButtons[1].dispatch('click'); // Stale Sil after another tab has deleted it.
    assert.equal(deleted.get('note').value,'',kind+' deleted source must retire the obsolete Edit note');
    assert.equal(deleted.get('cancel').hidden,true,kind+' deleted source must close stale edit');
    assert.equal(api.read(deleted.storage,kind).records.length,0,kind+' stale Sil must never resurrect deleted data');

    // If the other tab changed a DIFFERENT row, the user's current edit is
    // still valid. Its unsaved private draft must not be thrown away just
    // because a stale Sil action refreshed the containing list.
    const other=kind==='bp'?
      {id:'other-race',day:'2026-11-30',time:'10:00',sys:130,dia:85,pulse:75,note:'Başka tansiyon notu'}:
      {id:'other-race',start:'2026-11-27',end:'2026-11-29',flow:'Hafif',note:'Başka adet notu'};
    const independent=screen(kind,{initialEntries:[[key,JSON.stringify({records:[original,other]})]]});
    const editIndex=kind==='bp'?0:1,removeIndex=1-editIndex;
    const oldDelete=independent.get('records').children[removeIndex].children[1].children[1];
    independent.get('records').children[editIndex].children[1].children[0].dispatch('click');
    independent.get('note').value='Kaydedilmemiş geçerli özel taslak';
    api.saveRow(independent.storage,kind,{...other,note:'Yeni başka satır notu'},other);
    oldDelete.dispatch('click'); // Delayed StorageEvent, stale different row.
    assert.equal(independent.get('note').value,'Kaydedilmemiş geçerli özel taslak',
      kind+' stale Sil on a different row must preserve this valid edit draft');
    assert.equal(independent.get('cancel').hidden,false,kind+' still-current original edit remains open');
    independent.submit();
    assert.equal(api.read(independent.storage,kind).records.find(row=>row.id===original.id).note,
      'Kaydedilmemiş geçerli özel taslak',kind+' preserved draft must remain savable');
    assert.equal(api.read(independent.storage,kind).records.find(row=>row.id===other.id).note,
      'Yeni başka satır notu',kind+' competing other-row change must not be overwritten');
  }
}
{
  // Another tab can supersede a private BP/period note while its StorageEvent
  // is still queued. A date-filter/history-pagination action must not
  // re-render the *cached* note or leave a pending browser-PDF srcdoc alive.
  for(const kind of ['bp','period']){
    const key=api.KEYS[kind];
    const original=kind==='bp'?{id:'filter-stale',day:'2026-12-01',time:'10:15',sys:123,dia:81,pulse:null,note:'Eski özel tansiyon notu'}:
      {id:'filter-stale',start:'2026-11-18',end:'2026-11-21',flow:'Orta',note:'Eski özel adet notu'};
    const s=screen(kind,{browserPrint:true,initialEntries:[[key,JSON.stringify({records:[original]})]]});
    s.get('records').children[0].children[1].children[0].dispatch('click');
    s.click('print');
    const oldFrame=s.frames[0];
    assert.match(oldFrame.srcdoc,/Eski özel/,'baseline browser report includes source note');
    api.saveRow(s.storage,kind,{...original,note:'Yeni özel kaynak notu'},original);
    s.click('clearFilter'); // no cross-tab StorageEvent has arrived
    assert.equal(s.get('note').value,'',kind+' filter action must retire superseded private edit note');
    assert.equal(s.get('cancel').hidden,true,kind+' filter action must retire stale Edit session');
    assert.equal(oldFrame.removed,true,kind+' filter action must retire stale browser-PDF srcdoc');
    assert.match(s.get('records').children[0].children[0].children.at(-1).textContent,/Yeni özel kaynak notu/,
      kind+' filter action must draw the latest durable note');
    oldFrame.onload();
    assert.equal(s.browserPrinted.length,0,kind+' delayed old iframe load must never print superseded health report');
  }
  // Unrelated localStorage writes must not steal a still-current draft or
  // invalidate a valid pending browser report when the user filters history.
  const original={id:'filter-current',day:'2026-12-01',time:'10:15',sys:125,dia:83,pulse:null,note:'Geçerli özel not'};
  const s=screen('bp',{browserPrint:true,initialEntries:[[api.KEYS.bp,JSON.stringify({records:[original]})]]});
  s.get('records').children[0].children[1].children[0].dispatch('click');
  s.get('note').value='Kaydedilmemiş taslak';
  s.click('print');const frame=s.frames[0];
  s.storage.setItem('kalori_profile_v1','{"other":"tab"}');
  s.change('from');
  assert.equal(s.get('note').value,'Kaydedilmemiş taslak','unrelated change must preserve current draft');
  assert.equal(frame.removed,undefined,'unrelated storage must not cancel valid pending browser PDF');
  for(const kind of ['bp','period']){
    const rows=Array.from({length:7},(_,i)=>kind==='bp'
      ?{id:'page-'+i,day:'2026-12-0'+(i+1),time:'10:00',sys:120+i,dia:80,pulse:null,note:'Özel sayfa '+i}
      :{id:'page-'+i,start:'2026-11-'+String(i+1).padStart(2,'0'),end:'',flow:'Orta',note:'Özel sayfa '+i});
    const s=screen(kind,{initialEntries:[[api.KEYS[kind],JSON.stringify({records:rows})]]});
    assert.equal(s.get('nextPage').disabled,false,kind+' fixture has a second page');
    s.get('records').children[0].children[1].children[0].dispatch('click');
    const latest=rows[6];
    api.saveRow(s.storage,kind,{...latest,note:'Yeni sayfa notu'},latest);
    s.click('nextPage'); // delayed StorageEvent while user pages history
    assert.equal(s.get('note').value,'',kind+' paging must retire superseded edit note');
    assert.equal(s.get('cancel').hidden,true,kind+' paging must close stale Edit mode');
    assert.equal(s.get('pageInfo').textContent,'2 / 2',kind+' paging remains functional after live refresh');
  }
  const restoring=screen('period',{browserPrint:true,initialEntries:[[api.KEYS.period,JSON.stringify({records:[
    {id:'filter-restore',start:'2026-11-20',end:'2026-11-22',flow:'Orta',note:'Eski kurtarma notu'}
  ]})]]});
  restoring.get('records').children[0].children[1].children[0].dispatch('click');
  restoring.click('print');const restoringFrame=restoring.frames[0];
  restoring.storage.setItem('kalori_restore_pending_v1','{"phase":"restoring"}');
  restoring.change('to'); // marker event not yet delivered
  assert.equal(restoring.get('note').value,'','date filter must hide an in-progress restore edit');
  assert.equal(restoring.get('records').children.length,0,'date filter must not reveal transitional health rows');
  assert.equal(restoringFrame.removed,true,'date filter must retire pre-restore browser PDF');
}
{
  // A second tab can leave an unreadable BP/period section before delivering
  // StorageEvent. An explicit PDF retry must retire the old private Edit
  // note and a previously printed iframe, even when its fresh read throws.
  for(const kind of ['bp','period']){
    const original=kind==='bp'
      ?{id:'unreadable-private',day:'2026-12-01',time:'11:10',sys:121,dia:81,pulse:null,note:'Eski gizli ölçüm notu'}
      :{id:'unreadable-private',start:'2026-11-20',end:'2026-11-23',flow:'Orta',note:'Eski gizli dönem notu'};
    const key=api.KEYS[kind];
    const s=screen(kind,{browserPrint:true,initialEntries:[[key,JSON.stringify({records:[original]})]]});
    s.get('records').children[0].children[1].children[0].dispatch('click');
    s.click('print');const oldFrame=s.frames[0];oldFrame.onload();
    assert.equal(s.browserPrinted.length,1,'fixture creates prior private browser report');
    assert.match(s.get('note').value,/Eski gizli/,'fixture leaves private Edit note active');
    s.storage.setItem(key,'{unreadable');
    s.click('print'); // delayed StorageEvent, fresh storage read throws
    assert.equal(s.get('note').value,'',kind+' unreadable PDF source must clear obsolete private note');
    assert.equal(s.get('cancel').hidden,true,kind+' unreadable PDF source must close stale edit mode');
    assert.equal(oldFrame.removed,true,kind+' unreadable PDF source must retire old sensitive srcdoc');
    assert.equal(s.get('records').children.length,0,kind+' unreadable health source must hide cached history');
    assert.equal(s.document.activeElement,s.get('records'),kind+' privacy refresh returns TalkBack focus to history');
    assert.equal(s.storage.getItem(key),'{unreadable',kind+' must preserve the raw corrupt source for recovery');
    assert.match(s.get('status').textContent,/okunamadı|depolama/i);
  }
}
console.log('PASS: simulated health UI saves, stale edits, period overlaps and range filters, deletes and Android PDF bridge.');
