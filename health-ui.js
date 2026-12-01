/* Simple, optional and device-local health journals. */
(function(){
  'use strict';
  const api=globalThis.KaloriHealthRecords;
  const kind=document.body&&document.body.dataset.kaloriKind;
  if(!api||!['bp','period'].includes(kind))return;
  const $=id=>document.getElementById(id);
  const form=$('recordForm'),records=$('records'),status=$('status');
  const isBP=kind==='bp';
  const dayNow=()=>{
    const d=new Date();
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  };
  const timeNow=()=>{
    const d=new Date();
    return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  };
  let data={records:[]},editing='',editBaseline,blocked=false,page=0;
  let browserPrintPending=false,cancelPendingBrowserPrint=null;
  const printedBrowserFrames=new Set();
  const perPage=6;
  // Same-tab writes do not emit StorageEvent in their own document. Retire
  // printable private HTML on *local* edits/deletes as well as external
  // changes; otherwise a deleted note remains in srcdoc for up to 60s.
  function retireBrowserReports(){
    const printCancelled=cancelPendingBrowserPrint?.()===true;
    for(const frame of printedBrowserFrames)frame.remove();
    printedBrowserFrames.clear();
    return printCancelled;
  }
  const feedback=(message,error=false)=>{status.textContent=message;status.className=error?'kh-error':'kh-success';};
  const restorePending=()=>{
    try{return localStorage.getItem('kalori_restore_pending_v1')!==null;}
    catch(error){return false;}
  };
  const uncertainRestoreWrite=()=>feedback('Yedek geri yüklemesi sırasında kayıt işleminin sonucu belirsiz. Ana ekranı açıp kurtarmayı tamamla, sonra kayıtlarını kontrol et. Aynı işlemi hemen tekrarlama.',true);
  function sameSourceRow(first,second){
    // Imported health rows may include deeply nested source annotations.
    // A shallow comparison rejects unchanged objects after localStorage
    // JSON.parse, while recursive comparisons may overflow the call stack.
    const pending=[[first,second]];
    while(pending.length){
      const [left,right]=pending.pop();
      if(left===right)continue;
      if(!left||!right||typeof left!=='object'||typeof right!=='object'||
        Array.isArray(left)!==Array.isArray(right))return false;
      const leftKeys=Object.keys(left).sort(),rightKeys=Object.keys(right).sort();
      if(leftKeys.length!==rightKeys.length)return false;
      for(let index=0;index<leftKeys.length;index++){
        if(leftKeys[index]!==rightKeys[index])return false;
        pending.push([left[leftKeys[index]],right[rightKeys[index]]]);
      }
    }
    return true;
  }
  function reload(){
    try{
      // The v3 restore marker can survive a crash while the six personal
      // sections are only partly written. A page opened in that interval
      // must not display temporary health rows as the finished history.
      // Check on both sides of the read so a racing restore cannot leak a
      // mixed snapshot into the visible list.
      const recovering=()=>localStorage.getItem('kalori_restore_pending_v1')!==null;
      if(recovering()){
        data={records:[]};blocked=true;
        feedback('Yedek geri yüklemesi tamamlanmadı. Ana ekranı açıp kurtarmayı tamamla, sonra sağlık kayıtlarını kontrol et.',true);
        render();return;
      }
      const current=api.read(localStorage,kind);
      if(recovering()){
        data={records:[]};blocked=true;
        feedback('Yedek geri yüklemesi tamamlanmadı. Ana ekranı açıp kurtarmayı tamamla, sonra sağlık kayıtlarını kontrol et.',true);
        render();return;
      }
      data=current;blocked=false;feedback('');
    }
    catch(error){blocked=true;feedback('Kayıtlar açılamadı. Var olan veriler korunuyor; cihaz depolamasını kontrol et.',true);}
    render();
  }
  function reset(){
    editing='';editBaseline=undefined;form.reset();
    if(isBP){$('day').value=dayNow();$('time').value=timeNow();}
    else $('start').value=dayNow();
    $('save').textContent=isBP?'Ölçümü kaydet':'Günleri kaydet';
    $('cancel').hidden=true;
  }
  function retireSupersededEdit(){
    if(!editing)return;
    const current=data.records.find(row=>row.id===editing);
    // The latest source can be read on a PDF tap before its StorageEvent
    // arrives. Never leave an old private note visible once this exact row
    // has been replaced, while preserving drafts for unrelated new rows.
    if(blocked||!current||!editBaseline||!sameSourceRow(current,editBaseline))reset();
  }
  function refreshAfterPdfConflict(){
    // A PDF's final raw-data comparison can discover a newer health row
    // before its cross-tab StorageEvent arrives. Refreshing the list alone
    // leaves the older private Edit note and previously printed srcdoc in
    // this document; retire both on every observed report-source conflict.
    retireBrowserReports();
    reload();
    retireSupersededEdit();
  }
  function blockUnreadablePdfSource(){
    // The storage read may fail before the other tab's StorageEvent arrives.
    // An old private Edit note and a previously printed iframe are now
    // untrustworthy even if the latest raw bytes cannot be decoded. Keep
    // those bytes untouched for recovery, but never render cached details.
    retireBrowserReports();
    blocked=true;data={records:[]};reset();render();
    try{records.tabIndex=-1;records.focus();}catch(error){}
  }
  function suspendAfterRestoreCollision(){
    // A valid Save or confirmed Delete may first discover an in-progress
    // v3 restore through the storage API, before the other tab's StorageEvent.
    // The write outcome is uncertain; neither the cached history nor an
    // old private Edit note can remain visible as completed health data.
    retireBrowserReports();reset();reload();
    try{records.tabIndex=-1;records.focus();}catch(error){}
    uncertainRestoreWrite();
  }
  function refreshBeforeHistoryNavigation(){
    // Date filters and paging can be tapped before another tab's StorageEvent
    // arrives. Rendering the cached history here would revive a superseded
    // private note, even after the other tab has removed its source row.
    const previous=data.records,wasBlocked=blocked,wasEditing=!!editing;
    reload(); // checks restore marker before/after reading durable health rows
    if(wasBlocked||blocked||!sameSourceRow(previous,data.records))retireBrowserReports();
    retireSupersededEdit();
    if(wasEditing&&!editing&&!blocked)
      feedback('Bu kayıt başka bir sekmede değiştirildi veya silindi. Güncel listeden yeniden seç.',true);
  }
  function button(label,kindName,onClick,accessibleLabel){
    const el=document.createElement('button');
    el.type='button';el.textContent=label;el.className=kindName;
    if(accessibleLabel)el.setAttribute('aria-label',accessibleLabel);
    el.addEventListener('click',onClick);
    return el;
  }
  function edit(row){
    // An already-rendered Edit button can be clicked before another tab's
    // StorageEvent arrives. Re-read the durable source before copying any
    // cached private note into an editable field; a restore can also start
    // in this gap. Never re-open a replaced or deleted health snapshot.
    reload();
    const current=data.records.find(item=>item.id===row.id);
    if(blocked||!current||!sameSourceRow(current,row)){
      retireBrowserReports();
      reset();
      if(!blocked)feedback('Bu kayıt başka bir sekmede değiştirildi veya silindi. Güncel listeden yeniden seç.',true);
      // reload replaced the button the user just activated. Keep keyboard
      // and TalkBack focus on the refreshed history, not a detached control.
      try{records.tabIndex=-1;records.focus();}catch(error){}
      return;
    }
    row=current;
    editing=row.id;editBaseline={...row};
    const fields=isBP?['day','time','sys','dia','pulse','note']:['start','end','flow','note'];
    // Older valid cycle records may omit optional fields entirely. Native
    // input.value turns undefined into the literal "undefined", preventing
    // the user from editing an otherwise valid historical record.
    for(const field of fields)$(field).value=row[field]==null?'':row[field];
    $('save').textContent='Değişiklikleri kaydet';$('cancel').hidden=false;
    form.scrollIntoView({behavior:'smooth',block:'start'});
    $(isBP?'sys':'start').focus();
    feedback('Kaydı düzenliyorsun.');
  }
  function remove(row,actionLabel){
    // The confirmation must identify the same row as the TalkBack action.
    // Two genuine measurements (or imported cycles) can share all dates and
    // displayed values; a generic question cannot distinguish a wrong tap.
    if(!confirm(actionLabel+' kaydı silinsin mi?')){
      // The native confirmation can stay open while another tab replaces
      // this private source row. A cancelled delete does not call the stale
      // storage API, so its delayed StorageEvent would otherwise leave the
      // superseded Edit note (and printable srcdoc) visible indefinitely.
      // Preserve focus and unsaved drafts when the row really is unchanged.
      let superseded=false;
      try{
        if(restorePending())superseded=true;
        else{
          const fresh=api.read(localStorage,kind);
          superseded=restorePending()||!sameSourceRow(fresh.records.find(item=>item.id===row.id),row);
        }
      }catch(error){superseded=true;}
      if(superseded){
        retireBrowserReports();reload();retireSupersededEdit();
        try{records.tabIndex=-1;records.focus();}catch(error){}
        if(!blocked)feedback('Bu kayıt başka bir sekmede değiştirildi veya silindi. Güncel listeden yeniden seç.',true);
      }
      return;
    }
    try{
      data=api.removeRow(localStorage,kind,row.id,row);
      retireBrowserReports();
      if(editing===row.id)reset();
      render();feedback('Kayıt silindi.');
      // Rendering removes the focused Sil button. Return keyboard/TalkBack
      // focus to the updated list, including when it became empty. Focus
      // failure must not turn an already-completed deletion into an error.
      try{records.tabIndex=-1;records.focus();}catch(error){}
    }
    catch(error){
      // A storage provider can persist the write and then throw. Neither a
      // stale completed PDF nor a pending report is safe in that ambiguity.
      retireBrowserReports();
      if(restorePending())suspendAfterRestoreCollision();
      else if(error.code==='STALE_EDIT'){
        // A stale Sil click can be observed before the other tab's StorageEvent.
        // The deletion is correctly rejected, but its obsolete Edit form may
        // still show a private note from the changed/deleted source row.
        reload();retireSupersededEdit();
        try{records.tabIndex=-1;records.focus();}catch(focusError){}
        feedback('Bu kayıt başka bir sekmede değiştirildi veya silindi. Liste güncellendi; silmek istersen yeniden seç.',true);
      }else feedback('Silme işleminin sonucu doğrulanamadı. Kayıtlarını yeniden açıp kontrol et.',true);
    }
  }
  function renderHistoryOverview(visible){
    if(isBP){
      const graph=$('bpHistoryChart'),empty=$('bpChartEmpty');
      if(!graph||!empty)return;
      graph.replaceChildren();
      if(blocked||!visible.length){graph.hidden=true;empty.hidden=false;return;}
      // Only the newest 24 source measurements are graphed. Never include
      // private notes, and never extrapolate clinical thresholds or values.
      const points=visible.slice(0,24).reverse();
      const allValues=points.flatMap(row=>[row.sys,row.dia]);
      const low=Math.max(0,Math.min(...allValues)-10),high=Math.max(...allValues)+10;
      const height=Math.max(1,high-low),ns='http://www.w3.org/2000/svg';
      const x=index=>36+index*608/Math.max(1,points.length-1);
      const y=value=>180-(value-low)*155/height;
      for(const [key,color] of [['sys','#285feb'],['dia','#ba4876']]){
        const line=document.createElementNS(ns,'polyline');
        line.setAttribute('points',points.map((row,index)=>x(index)+','+y(row[key])).join(' '));
        line.setAttribute('fill','none');line.setAttribute('stroke',color);
        line.setAttribute('stroke-width','3');line.setAttribute('stroke-linejoin','round');
        graph.appendChild(line);
        points.forEach((row,index)=>{
          const circle=document.createElementNS(ns,'circle');
          circle.setAttribute('cx',String(x(index)));circle.setAttribute('cy',String(y(row[key])));
          circle.setAttribute('r','4.5');circle.setAttribute('fill',color);
          const title=document.createElementNS(ns,'title');
          title.textContent=row.day+' '+row.time+' · '+(key==='sys'?'Büyük: ':'Küçük: ')+row[key]+' mmHg';
          circle.appendChild(title);graph.appendChild(circle);
        });
      }
      graph.hidden=false;empty.hidden=true;
    }else{
      const dates=$('periodDates');if(!dates)return;
      dates.replaceChildren();
      if(blocked)return;
      // Limit visible rows without inventing end dates or exposing notes.
      for(const row of visible.slice(0,60)){
        const item=document.createElement('li');
        item.textContent=row.start+' → '+(row.end||'Bitiş kaydedilmedi');
        dates.appendChild(item);
      }
    }
  }
  function render(){
    records.replaceChildren();
    const start=$('from').value,end=$('to').value;
    const visible=data.records.filter(row=>{
      const beginning=isBP?row.day:row.start;
      const ending=isBP?row.day:(row.end||row.start);
      return (!start||ending>=start)&&(!end||beginning<=end);
    }).sort((a,b)=>{
      const first=isBP?b.day+' '+b.time:b.start;
      const second=isBP?a.day+' '+a.time:a.start;
      return first.localeCompare(second);
    });
    const pages=Math.max(1,Math.ceil(visible.length/perPage));page=Math.min(page,pages-1);
    $('pageInfo').textContent=page+1+' / '+pages;
    $('prevPage').disabled=page===0;$('nextPage').disabled=page>=pages-1;
    $('count').textContent=visible.length+' / '+data.records.length+' kayıt';
    $('print').disabled=blocked||!data.records.length;
    renderHistoryOverview(visible);
    if(blocked)return;
    if(!visible.length){
      const empty=document.createElement('p');empty.className='kh-empty';
      empty.textContent=data.records.length?'Bu tarih aralığında kayıt yok.':'Henüz kayıt yok. Yukarıdan ilk kaydını ekleyebilirsin.';
      records.appendChild(empty);return;
    }
    for(const [index,row] of visible.slice(page*perPage,(page+1)*perPage).entries()){
      const item=document.createElement('article');item.className='kh-record';
      const info=document.createElement('div');info.className='kh-record-info';
      const heading=document.createElement('strong');
      heading.textContent=isBP?row.day+' · '+row.time:row.start+(row.end?' → '+row.end:' · Bitiş belirtilmedi');
      const main=document.createElement('p');
      main.textContent=isBP?row.sys+' / '+row.dia+' mmHg'+(row.pulse===null?'':' · Nabız '+row.pulse):
        (row.end?api.periodDays(row.start,row.end)+' gün':'Bitiş kaydedilmedi')+(row.flow?' · '+row.flow:'');
      info.append(heading,main);
      if(row.note){const note=document.createElement('small');note.textContent=row.note;info.appendChild(note);}
      const actions=document.createElement('div');actions.className='kh-record-actions';
      const rowLabel=isBP?'Tansiyon '+row.day+' '+row.time+' '+row.sys+'/'+row.dia+' mmHg':
        'Adet '+row.start+(row.end?' - '+row.end:' (bitiş kaydedilmedi)');
      // Different imported or newly measured rows can have identical dates
      // and visible values. Include the result ordinal in TalkBack actions so
      // users can distinguish which sensitive record they will edit/delete.
      const actionLabel=(page*perPage+index+1)+'. kayıt: '+rowLabel;
      actions.append(button('Düzenle','secondary',()=>edit(row),actionLabel+' kaydını düzenle'),
        button('Sil','danger',()=>remove(row,actionLabel),actionLabel+' kaydını sil'));
      item.append(info,actions);records.appendChild(item);
    }
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(blocked){feedback('Veriler okunamadığı için yeni kayıt yapılmadı; önce depolamayı kontrol et.',true);return;}
    const id=editing||(globalThis.crypto?.randomUUID?.()||'k'+Date.now().toString(36)+Math.random().toString(36).slice(2,10));
    const row=isBP?{
      id,day:$('day').value,time:$('time').value,sys:Number($('sys').value),dia:Number($('dia').value),
      pulse:$('pulse').value===''?null:Number($('pulse').value),note:$('note').value
    }:{id,start:$('start').value,end:$('end').value,flow:$('flow').value,note:$('note').value};
    if(!api.validRecord(kind,row)){
      if(editing){
        // A malformed local edit can otherwise return before the stale-row
        // guard in saveRow runs. On a delayed cross-tab StorageEvent or v3
        // restore, keep no superseded private note in the Edit form.
        reload();retireSupersededEdit();
        if(!editing){
          retireBrowserReports();
          try{records.tabIndex=-1;records.focus();}catch(focusError){}
          if(!blocked)feedback('Bu kayıt başka bir sekmede değiştirildi veya silindi. Güncel listeden yeniden seç.',true);
          return;
        }
      }
      feedback(isBP?'Ölçüm değerlerini kontrol et. Büyük tansiyon, küçük tansiyondan yüksek olmalı.':'Tarihleri kontrol et. Bitiş günü başlangıçtan önce olamaz.',true);
      return;
    }
    try{data=editing?api.saveRow(localStorage,kind,row,editBaseline):api.createRow(localStorage,kind,row);retireBrowserReports();reset();render();feedback('Kayıt kaydedildi.');}
    catch(error){
      retireBrowserReports();
      if(restorePending())suspendAfterRestoreCollision();
      else if(error.code==='PERIOD_OVERLAP')feedback('Seçtiğin günler başka bir adet dönemiyle çakışıyor. Mevcut dönemi düzenleyebilirsin.',true);
      else if(error.code==='STALE_EDIT'){
        // A rejected Save can be the first observable sign of a cross-tab
        // replacement. Its StorageEvent may still be queued; leaving the
        // old Edit form visible exposes the superseded private note.
        reload();retireSupersededEdit();
        if(!editing){
          try{records.tabIndex=-1;records.focus();}catch(focusError){}
          feedback('Bu kayıt başka bir sekmede değiştirildi veya silindi. Güncel listeden yeniden seç.',true);
        }else feedback('Kayıtlar başka sekmede değişti. Taslağın korunuyor; güncel listeyi kontrol edip yeniden kaydet.',true);
      }
      else if(error.code==='DUPLICATE_ID')feedback('Kayıt kimliği zaten kullanılıyor. Önceki kayıtlar korunuyor; tekrar dene.',true);
      else feedback('Kayıt işleminin sonucu doğrulanamadı. Cihaz depolamasını ve mevcut kayıtlarını kontrol et.',true);
    }
  });
  $('cancel').addEventListener('click',()=>{reset();feedback('Düzenleme iptal edildi.');});
  $('from').addEventListener('change',()=>{refreshBeforeHistoryNavigation();page=0;render();});
  $('to').addEventListener('change',()=>{refreshBeforeHistoryNavigation();page=0;render();});
  $('clearFilter').addEventListener('click',()=>{refreshBeforeHistoryNavigation();$('from').value='';$('to').value='';page=0;render();});
  $('prevPage').addEventListener('click',()=>{refreshBeforeHistoryNavigation();if(page>0){page--;render();}});
  $('nextPage').addEventListener('click',()=>{refreshBeforeHistoryNavigation();page++;render();});
  $('print').addEventListener('click',()=>{
    // A browser can delay the restore marker's removal StorageEvent too.
    // An explicit retry may safely re-read the now-completed history.
    if(blocked){
      if(restorePending())return;
      reload();if(blocked)return;
    }
    const retryRecovery=()=>{
      // A StorageEvent from the restoring tab can arrive after this click.
      // Once the durable marker is observed, discard the stale edit note,
      // temporary rows and any in-flight private srcdoc immediately.
      retireBrowserReports();reset();reload();
      feedback('Yedek geri yüklemesi tamamlanmadı. Ana ekranı açıp kurtarmayı tamamla, ardından PDF çıktısını tekrar dene.',true);
    };
    if(restorePending()){retryRecovery();return;}
    // srcdoc loads asynchronously. A double tap must not create two live
    // personal-health iframes and two independent browser print dialogs.
    if(browserPrintPending){feedback('PDF hazırlanıyor. Yazdırma ekranının açılmasını bekle.');return;}
    let fresh,html,reportRaw;
    try{
      // A v3 restore can leave health sections temporarily inconsistent while
      // its write-ahead recovery marker exists. Never export a partial PDF;
      // unlike unreadable storage this is retryable after home recovery.
      const recoveryPending=()=>localStorage.getItem('kalori_restore_pending_v1')!==null;
      if(recoveryPending()){retryRecovery();return;}
      // Keep the exact underlying health snapshot, not only its parsed rows.
      // A second tab may change the journal while a long PDF is formatted,
      // even without a combined v3 restore marker.
      reportRaw=localStorage.getItem(api.KEYS[kind]);
      // The storage event from another tab may not have arrived yet. Export
      // the latest validated records, never a stale on-screen snapshot.
      fresh=api.read(localStorage,kind);
      // Another tab may begin recovery during the storage read itself.
      if(recoveryPending()){retryRecovery();return;}
      if(fresh.records.length)html=api.reportHtml(kind,fresh.records);
      // Report formatting can take time for a long history. Recheck just
      // before handing its snapshot to the native PDF/print bridge.
      if(recoveryPending()){retryRecovery();return;}
      if(localStorage.getItem(api.KEYS[kind])!==reportRaw){
        refreshAfterPdfConflict();
        feedback('Kayıtlar PDF hazırlanırken başka sekmede değişti. Listeyi kontrol edip PDF çıktısını yeniden dene.',true);
        return;
      }
    }catch(error){
      blockUnreadablePdfSource();
      feedback('PDF için kayıtlar okunamadı. Eski rapor hazırlanmadı; depolamayı kontrol et.',true);
      return;
    }
    data=fresh;retireSupersededEdit();render();
    if(!fresh.records.length){feedback('PDF için kaydedilmiş kayıt bulunamadı.',true);return;}
    if(typeof globalThis.KaloriAndroid?.printReport==='function'){
      // MainActivity rejects UTF-8 HTML larger than 3,000,000 bytes. The
      // generated report can exceed that limit with many valid long notes;
      // never tell the user printing started when Android will reject it.
      let byteLength;
      try{byteLength=new TextEncoder().encode(html).byteLength;}
      catch(error){feedback('PDF boyutu kontrol edilemedi. Kayıtların korunuyor; tekrar dene.',true);return;}
      if(byteLength>3_000_000){
        feedback('PDF raporu Android yazdırma sınırını (3 MB) aşıyor. Yazdırma başlatılmadı; tüm kayıtların korunuyor. Ana ekrandan tam JSON yedeği oluşturabilirsin.',true);
        return;
      }
      // UTF-8 encoding can be costly for a large history. A concurrent tab
      // may modify a measurement or begin v3 restore after the initial PDF
      // snapshot guard, while its HTML size is being calculated. Recheck at
      // the final native handoff; do not export the superseded health data.
      try{
        if(localStorage.getItem('kalori_restore_pending_v1')!==null){
          retryRecovery();
          return;
        }
        if(localStorage.getItem(api.KEYS[kind])!==reportRaw){
          refreshAfterPdfConflict();
          feedback('Kayıtlar PDF hazırlanırken başka sekmede değişti. Listeyi kontrol edip PDF çıktısını yeniden dene.',true);
          return;
        }
      }catch(error){
        blockUnreadablePdfSource();
        feedback('PDF gönderilmeden önce kayıtlar yeniden doğrulanamadı. Kayıtlar korunuyor; tekrar dene.',true);
        return;
      }
      try{
        globalThis.KaloriAndroid.printReport(html,isBP?'Kalori-Tansiyon':'Kalori-Adet-Takvimi');
      }catch(error){
        feedback('Android PDF yazdırma ekranı açılamadı. Kayıtların korunuyor; tekrar deneyebilirsin.',true);
        return;
      }
      feedback('Yazdırma ekranında “PDF olarak kaydet” seçeneğini seç.');return;
    }
    // The browser's print-to-PDF option is used when outside the Android shell.
    const frame=document.createElement('iframe');
    frame.setAttribute('title','Yazdırılabilir kayıt raporu');
    frame.style.cssText='position:absolute;width:1px;height:1px;left:-9999px;border:0';
    // The printable iframe's load event is not guaranteed to fire exactly
    // once. A second load must neither reopen a print dialog nor revive a
    // report that was cancelled when restore/another-tab data changed.
    let frameSettled=false;
    const retirePendingFrame=()=>{
      if(frameSettled)return false;
      frameSettled=true;browserPrintPending=false;cancelPendingBrowserPrint=null;
      frame.remove();return true;
    };
    // A storage event can invalidate a pending srcdoc before onload fires.
    // Retire the old private HTML immediately, not after a 15s timeout.
    cancelPendingBrowserPrint=retirePendingFrame;
    frame.onload=()=>{
      if(frameSettled)return;
      // appendChild() first creates about:blank. Its initial load may arrive
      // before srcdoc has navigated to the actual printable report. Printing
      // it produces an empty PDF and settles the request before the real
      // health record arrives. Keep the request pending for that first load.
      let loadedUrl;
      try{loadedUrl=frame.contentDocument?.URL;}
      catch(error){loadedUrl=null;}
      if(loadedUrl==='about:blank')return;
      if(loadedUrl!=='about:srcdoc'){
        retirePendingFrame();
        feedback('PDF raporu güvenli olarak açılamadı. Kayıtlar korunuyor; tekrar deneyebilirsin.',true);
        return;
      }
      frameSettled=true;browserPrintPending=false;cancelPendingBrowserPrint=null;
      try{
        // srcdoc loads later than the initial click. A v3 restore or another
        // tab's health edit may begin while the iframe is being prepared.
        // Never print an out-of-date sensitive health snapshot.
        if(localStorage.getItem('kalori_restore_pending_v1')!==null){
          retryRecovery();
          frame.remove();return;
        }
        if(localStorage.getItem(api.KEYS[kind])!==reportRaw){
          refreshAfterPdfConflict();
          feedback('Kayıtlar PDF hazırlanırken başka sekmede değişti. Listeyi kontrol edip PDF çıktısını yeniden dene.',true);
          frame.remove();return;
        }
        frame.contentWindow.focus();frame.contentWindow.print();
      }catch(error){feedback('Yazdırma ekranı açılamadı. Kayıtlar korunuyor.',true);frame.remove();return;}
      // Some browsers keep the iframe alive while their print dialog is
      // preparing. Track each completed report so a later cross-tab erase or
      // v3 restore can retire *all* previously printed private HTML at once.
      printedBrowserFrames.add(frame);
      setTimeout(()=>{printedBrowserFrames.delete(frame);frame.remove();},60000);
    };
    browserPrintPending=true;
    try{
      document.body.appendChild(frame);frame.srcdoc=html;
      // Some browsers never dispatch srcdoc.onload after a renderer failure
      // or blocked navigation. Without a deadline the pending flag permanently
      // disables future user-initiated PDF exports, even though no sensitive
      // report was printed. Retire only this stalled frame, allow a retry,
      // and ignore any late load callback from the cancelled report.
      setTimeout(()=>{
        if(!retirePendingFrame())return;
        feedback('PDF raporu zamanında açılamadı. Kayıtların korunuyor; tekrar deneyebilirsin.',true);
      },15000);
    }
    catch(error){retirePendingFrame();feedback('PDF hazırlanamadı. Kayıtlar korunuyor; tekrar deneyebilirsin.',true);}
  });
  window.addEventListener('storage',event=>{
    // A different tab's localStorage.clear() publishes key === null. Refresh
    // private health records too, so cleared data cannot remain on-screen.
    // The edit form holds a separate copy of a private note. Merely hiding
    // the list leaves that deleted or temporarily restored note exposed.
    if(event.key===null)reset();
    if(event.key===null||event.key===api.KEYS[kind]||event.key==='kalori_restore_pending_v1'){
      const printCancelled=retireBrowserReports();
      reload();
      // Both event delivery and an explicit PDF refresh must apply this
      // same per-row privacy guard; events can be delayed by the browser.
      retireSupersededEdit();
      if(printCancelled&&!blocked)
        feedback('Sağlık kayıtları başka sekmede değişti. Bekleyen PDF iptal edildi; yeniden deneyebilirsin.',true);
    }
  });
  reset();reload();
})();
