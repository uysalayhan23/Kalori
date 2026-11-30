/* Optional, offline-only health journals. No diagnosis, goals or predictions. */
(function(root){
  'use strict';
  const KEYS={bp:'kalori_bp_v1',period:'kalori_period_v1'};
  const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
  const CORE_FIELDS={bp:new Set(['id','day','time','sys','dia','pulse','note']),
    period:new Set(['id','start','end','flow','note'])};
  function dateOk(value){
    if(typeof value!=='string'||!/^(19|20)\d\d-\d\d-\d\d$/.test(value))return false;
    const [y,m,d]=value.split('-').map(Number),check=new Date(Date.UTC(y,m-1,d));
    return check.getUTCFullYear()===y&&check.getUTCMonth()===m-1&&check.getUTCDate()===d;
  }
  const timeOk=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  const safeNote=value=>typeof value==='string'&&value.length<=500;
  const integer=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
  function validRecord(type,record){
    if(!own(KEYS,type)||!record||typeof record!=='object'||Array.isArray(record)||
      typeof record.id!=='string'||!record.id||record.id.length>160)return false;
    if(type==='bp')return dateOk(record.day)&&timeOk(record.time)&&
      integer(record.sys,30,350)&&integer(record.dia,20,250)&&record.sys>record.dia&&
      (record.pulse===null||integer(record.pulse,20,250))&&safeNote(record.note);
    // Legacy open-ended periods may use null/undefined, while the UI uses
    // ''. A falsy number or boolean is not a valid missing date and must not
    // enter v3 backups or be printed as "Bitiş kaydedilmedi".
    const noEnd=record.end===null||record.end===undefined||record.end==='';
    return dateOk(record.start)&&(noEnd||(dateOk(record.end)&&record.end>=record.start))&&
      ['','Hafif','Orta','Yoğun'].includes(record.flow)&&safeNote(record.note);
  }
  function validData(type,data){
    if(!own(KEYS,type)||!data||typeof data!=='object'||Array.isArray(data)||
      !Array.isArray(data.records)||data.records.length>10000)return false;
    const ids=new Set();
    for(const row of data.records){
      if(!validRecord(type,row)||ids.has(row.id))return false;
      ids.add(row.id);
    }
    return true;
  }
  function loaded(storage,type){
    if(!own(KEYS,type))throw TypeError('Unknown record type');
    const raw=storage.getItem(KEYS[type]);
    if(raw===null)return {raw,data:{records:[]}};
    const data=JSON.parse(raw);
    if(!validData(type,data))throw Error('Health records invalid');
    return {raw,data};
  }
  function read(storage,type){return loaded(storage,type).data;}
  function write(storage,type,data,expectedRaw){
    if(!validData(type,data))throw Error('Health records invalid');
    if(storage.getItem('kalori_restore_pending_v1')!=null)throw Error('Combined restore pending; open the home screen to recover before writing');
    // Another tab can update records after saveRow/removeRow read them.
    // Never replace a changed snapshot with a stale copy of the journal.
    if(expectedRaw!==undefined&&storage.getItem(KEYS[type])!==expectedRaw)
      throw recordError('Health records changed during save','STALE_EDIT');
    const savedRaw=JSON.stringify(data);
    let writeError;
    try{storage.setItem(KEYS[type],savedRaw);}
    catch(error){writeError=error;}
    // A restore may begin (or a second tab may replace this journal) while
    // setItem is in progress. Some storage providers also throw *after*
    // committing the exact bytes. Verify the final stored snapshot before
    // reporting failure, otherwise retrying a saved health entry duplicates
    // a measurement. Never roll back another writer or a restore transaction.
    if(storage.getItem('kalori_restore_pending_v1')!=null)
      throw Error('Combined restore pending; open the home screen to recover before writing');
    const actualRaw=storage.getItem(KEYS[type]);
    if(actualRaw!==savedRaw){
      if(writeError&&(expectedRaw===undefined||actualRaw===expectedRaw))throw writeError;
      throw recordError('Health records changed during save','STALE_EDIT');
    }
    return data;
  }
  function recordError(message,code){
    const error=new Error(message);error.code=code;return error;
  }
  function periodOverlaps(first,second){
    // An unspecified end is not proof that every later day belongs to the period.
    return first.start<=(second.end||second.start)&&second.start<=(first.end||first.start);
  }
  function sameRecord(first,second){
    // Valid older JSON can carry nested source annotations. Traversing them
    // recursively overflows the JS call stack before a legitimate BP/period
    // edit, even when JSON.parse/stringify and the stored data remain valid.
    const pending=[[first,second]];
    while(pending.length){
      const [left,right]=pending.pop();
      if(left===right)continue;
      if(!left||!right||typeof left!=='object'||typeof right!=='object'||
        Array.isArray(left)!==Array.isArray(right))return false;
      const leftKeys=Object.keys(left).sort(),rightKeys=Object.keys(right).sort();
      if(leftKeys.length!==rightKeys.length)return false;
      for(let i=0;i<leftKeys.length;i++){
        if(leftKeys[i]!==rightKeys[i])return false;
        pending.push([left[leftKeys[i]],right[rightKeys[i]]]);
      }
    }
    return true;
  }
  function preserveAnnotations(type,original,replacement){
    // Existing and valid imported entries may carry extra source fields.
    // Preserve only unknown fields: a missing known field (such as an open
    // period's end) can be the user's intentional edit and must stay missing.
    const result={...replacement};
    for(const key of Object.keys(original)){
      if(!CORE_FIELDS[type].has(key)&&!own(result,key)){
        // An imported JSON object may have an own "__proto__" key. Bracket
        // assignment would invoke Object.prototype's setter and silently
        // DROP the historical source annotation instead of retaining it.
        // Define an own data property without altering the result prototype.
        Object.defineProperty(result,key,{value:original[key],writable:true,enumerable:true,configurable:true});
      }
    }
    return result;
  }
  function createRow(storage,type,record){
    if(!validRecord(type,record))throw Error('Record invalid');
    const state=loaded(storage,type),original=state.data;
    // A newly generated ID can collide with a historical/imported ID. An
    // insert must never become an implicit edit of a different measurement.
    if(original.records.some(row=>row.id===record.id))
      throw recordError('New record ID already exists; records protected','DUPLICATE_ID');
    if(type==='period'&&original.records.some(row=>periodOverlaps(row,record)))
      throw recordError('Period dates overlap another entry','PERIOD_OVERLAP');
    return write(storage,type,{...original,records:[...original.records,record]},state.raw);
  }
  function saveRow(storage,type,record,editBaseline){
    if(!validRecord(type,record))throw Error('Record invalid');
    const state=loaded(storage,type),original=state.data;
    if(editBaseline!==undefined){
      if(!validRecord(type,editBaseline)||editBaseline.id!==record.id||
        !sameRecord(original.records.find(row=>row.id===record.id),editBaseline)){
        throw recordError('Record was updated or deleted elsewhere','STALE_EDIT');
      }
    }
    if(type==='period'&&original.records.some(row=>row.id!==record.id&&periodOverlaps(row,record))){
      throw recordError('Period dates overlap another entry','PERIOD_OVERLAP');
    }
    const exists=original.records.some(row=>row.id===record.id);
    return write(storage,type,{...original,records:exists?original.records.map(row=>row.id===record.id?preserveAnnotations(type,row,record):row):[...original.records,record]},state.raw);
  }
  function removeRow(storage,type,id,editBaseline){
    const state=loaded(storage,type),original=state.data;
    if(editBaseline!==undefined){
      if(!validRecord(type,editBaseline)||editBaseline.id!==id||
        !sameRecord(original.records.find(row=>row.id===id),editBaseline)){
        throw recordError('Record was updated or deleted elsewhere','STALE_EDIT');
      }
    }
    return write(storage,type,{...original,records:original.records.filter(row=>row.id!==id)},state.raw);
  }
  function periodDays(start,end){
    if(!dateOk(start)||!dateOk(end)||end<start)return null;
    const a=Date.parse(start+'T00:00:00Z'),b=Date.parse(end+'T00:00:00Z');
    return Math.round((b-a)/86400000)+1;
  }
  function escapeHtml(value){
    return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function reportHtml(type,rows){
    if(!own(KEYS,type)||!Array.isArray(rows)||rows.some(row=>!validRecord(type,row)))throw Error('Invalid report');
    const bp=type==='bp',title=bp?'Tansiyon kayıtlarım':'Adet takvimi kayıtlarım';
    const sorted=[...rows].sort((a,b)=>(bp?b.day+' '+b.time:b.start).localeCompare(bp?a.day+' '+a.time:a.start));
    const columns=bp?['Tarih','Saat','Büyük','Küçük','Nabız','Not']:['Başlangıç','Bitiş','Süre','Yoğunluk','Not'];
    const body=sorted.map(row=>{
      const fields=bp?[row.day,row.time,row.sys,row.dia,row.pulse===null?'—':row.pulse,row.note]:
        [row.start,row.end||'Bitiş kaydedilmedi',row.end?periodDays(row.start,row.end)+' gün':'—',row.flow||'—',row.note];
      return '<tr>'+fields.map(field=>'<td>'+escapeHtml(field)+'</td>').join('')+'</tr>';
    }).join('');
    return '<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>'+escapeHtml(title)+
      '</title><style>@page{size:A4;margin:15mm}body{font:12px Arial,sans-serif;color:#182943}h1{font-size:20px}p{color:#52627a}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #dae1ed;padding:8px 5px;text-align:left;overflow-wrap:anywhere}th{background:#eef3fc}tr{break-inside:avoid}footer{margin-top:18px;font-size:10px;color:#52627a}</style></head><body><h1>'+escapeHtml(title)+
      '</h1><p>Toplam '+rows.length+' kayıt · '+new Date().toLocaleDateString('tr-TR')+'</p><table><thead><tr>'+columns.map(x=>'<th>'+x+'</th>').join('')+
      '</tr></thead><tbody>'+body+'</tbody></table><footer>Kişisel kayıt dökümüdür; tıbbi değerlendirme veya tanı içermez. Dosyayı güvenli bir yerde saklayın.</footer></body></html>';
  }
  const api={KEYS,dateOk,timeOk,validRecord,validData,read,write,createRow,saveRow,removeRow,periodDays,escapeHtml,reportHtml};
  root.KaloriHealthRecords=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
