const assert=require('node:assert/strict');
const journal=require('../journal-data.js');
const health=require('../health-records.js');
const backup=require('../full-backup.js');

const first={
  journal:{entries:[{id:'meal-a',day:'2026-11-29',food:'Yumurta',kcal:75}],water:{'2026-11-29':3},waterServings:{'2026-11-29':[250,500]}},
  bp:{records:[{id:'bp-a',day:'2026-11-29',time:'09:00',sys:120,dia:80,pulse:70,note:''}]},
  period:{records:[{id:'period-a',start:'2026-11-20',end:'2026-11-24',flow:'Orta',note:''}]},
  profile:{nickname:'Ayhan',mode:'tr',diet:'mixed',avoid:'fındık',height:'185',weight:'108',measurements:[{date:'2026-11-29',height:'185',weight:'108'}]},
  foods:[{id:'user-one',name:'Ev yoğurdu',category:'Ev yemekleri',kcal:70,source:'user'},{id:'delete-seed-one',deleted:'seed-one',name:'Eski yiyecek',category:'Örnek',kcal:60}],
  plans:{'2026-11-29':{version:2,lines:[{meal:'Kahvaltı',id:'user-one',grams:150}]}}
};
const second={
  journal:{entries:[],water:{}},bp:{records:[]},period:{records:[]},
  profile:{nickname:'Baska',mode:'all',diet:'vegan',avoid:'',height:'',weight:'',measurements:[]},
  foods:[{id:'user-two',name:'Başka yiyecek',category:'Ev',kcal:200}],
  plans:{'2026-11-28':{version:0,lines:[]}}
};
function storage(initial=first){
  const map=new Map(Object.entries(backup.KEYS).map(([name,key])=>[key,JSON.stringify(initial[name])]));
  let reject=null;
  return {map,getItem:key=>map.get(key)??null,setItem(key,value){if(reject?.(key,value))throw Error('disk full');map.set(key,String(value))},removeItem:key=>map.delete(key),fail:fn=>reject=fn};
}
const keys=()=>Object.values(backup.KEYS);
const bytes=s=>keys().map(k=>s.getItem(k));
const source=storage();
const saved=backup.capture(source);
assert.equal(saved.format,'kalori_backup_v3');
assert.equal(saved.version,3);
for(const name of Object.keys(first))assert.deepEqual(saved[name],first[name],name+' included in one export');
assert.equal(backup.validBundle(saved),true);
// An export reads six independent storage keys. If another tab updates a
// section while those reads are in progress, the exported file must not mix
// records from two different points in time and claim a successful snapshot.
const changingSource=storage(first);
let journalWasRead=false,changedMidExport=false;
const newerJournal=JSON.stringify(second.journal);
const changingStore={
  getItem(key){
    const result=changingSource.getItem(key);
    if(key===journal.KEY)journalWasRead=true;
    if(key===health.KEYS.bp&&journalWasRead&&!changedMidExport){
      changedMidExport=true;
      changingSource.setItem(journal.KEY,newerJournal);
    }
    return result;
  },
  setItem:(key,value)=>changingSource.setItem(key,value),
  removeItem:key=>changingSource.removeItem(key)
};
assert.throws(()=>backup.capture(changingStore),/changed during backup export/i,
  'cross-tab writes during a six-section export must fail instead of creating a torn personal backup');
assert.equal(changingSource.getItem(journal.KEY),newerJournal,
  'a failed export must not undo or overwrite the other tab’s new meal records');
assert.equal(changingSource.getItem(backup.TRANSACTION_KEY),null,
  'a read-only backup must not leave a restore marker');
const destination=storage(second);
const restored=backup.restore(destination,JSON.parse(JSON.stringify(saved)),backup.snapshot(destination));
assert.equal(restored.kind,'combined');
assert.equal(restored.restoredKeys.length,6);
assert.deepEqual(bytes(destination),bytes(source),'all records, edits and deletion markers restored');
assert.equal(destination.getItem(backup.TRANSACTION_KEY),null);

// The old combined v2 backup must not erase any newer profile, custom food or plan.
const v2={format:'kalori_backup_v2',version:2,journal:first.journal,bp:first.bp,period:first.period};
const older=storage(second),untouched=bytes(older).slice(3);
assert.equal(backup.identify(v2),'combined');
assert.deepEqual(backup.restore(older,v2).restoredKeys,['journal','bp','period']);
assert.deepEqual(bytes(older).slice(3),untouched);
const legacy=storage(second),legacyOptional=bytes(legacy).slice(1);
backup.restore(legacy,first.journal);
assert.deepEqual(bytes(legacy).slice(1),legacyOptional,'legacy meal-only restore preserves all other records');

// Malformed bundles are rejected before any write; missing personal sections are never assumed empty.
for(const invalid of [
  {...saved,foods:undefined},
  {...saved,foods:[{id:'user-x',name:'',kcal:12}]},
  {...saved,foods:[...first.foods,first.foods[0]]},
  {...saved,profile:{...first.profile,measurements:[{date:'bad',height:'185',weight:'108'}]}},
  {...saved,profile:{...first.profile,diet:'unknown'}},
  {...saved,journal:{...first.journal,waterServings:{'2026-11-29':[-500]}}},
  {...saved,plans:{'2026-11-29':{version:0,lines:[{meal:'Kahvaltı',id:'user-one',grams:-10}]}}},
  {...saved,version:4}
]){
  const target=storage(second),before=bytes(target);
  assert.throws(()=>backup.restore(target,invalid),/Invalid|incomplete/);
  assert.deepEqual(bytes(target),before);
  assert.equal(target.getItem(backup.TRANSACTION_KEY),null);
}

// Corruption in ANY section blocks export and prevents overwrite of otherwise healthy records.
const corrupted=storage();corrupted.map.set(backup.KEYS.foods,'{broken');
assert.throws(()=>backup.capture(corrupted));
const oldBytes=bytes(corrupted);
assert.throws(()=>backup.restore(corrupted,saved));
assert.deepEqual(bytes(corrupted),oldBytes);

// Selecting a backup then changing personal records elsewhere must cancel the restore.
const concurrent=storage(second),selected=backup.snapshot(concurrent);
concurrent.setItem(backup.KEYS.profile,JSON.stringify(first.profile));
const changed=bytes(concurrent);
assert.throws(()=>backup.restore(concurrent,saved,selected),/changed/);
assert.deepEqual(bytes(concurrent),changed);

// Later-section write failure must roll back all preceding sections.
const quota=storage(second),original=bytes(quota);
let failOnce=true;
quota.fail((key)=>key===backup.KEYS.foods&&failOnce?(failOnce=false,true):false);
assert.throws(()=>backup.restore(quota,saved),/disk full/);
assert.deepEqual(bytes(quota),original);
assert.equal(quota.getItem(backup.TRANSACTION_KEY),null);

// Simulated crash during rollback: no section may be left half-restored on next launch.
const crashed=storage(second),crashBefore=bytes(crashed);
let failProfile=true,failJournalRollback=true;
crashed.fail((key,value)=>{
  if(key===backup.KEYS.profile&&value===JSON.stringify(first.profile)&&failProfile){failProfile=false;return true;}
  if(key===journal.KEY&&value===JSON.stringify(second.journal)&&failJournalRollback){failJournalRollback=false;return true;}
  return false;
});
assert.throws(()=>backup.restore(crashed,saved),/rollback is pending/);
const pending=JSON.parse(crashed.getItem(backup.TRANSACTION_KEY));
assert.equal(pending.keys.length,6);
// A different tab can start a restore *after* recoverPending's first check
// but while this tab is collecting/validating six sections. Never overwrite
// that tab's write-ahead marker, or its crash recovery becomes impossible.
const parallelTarget=storage(second),parallelBefore=bytes(parallelTarget);
const foreignMarker=JSON.stringify(pending);
let injectedForeignMarker=false;
const overlappingRestore={
  getItem(key){
    const result=parallelTarget.getItem(key);
    if(key===backup.KEYS.plans&&!injectedForeignMarker){
      injectedForeignMarker=true;
      parallelTarget.setItem(backup.TRANSACTION_KEY,foreignMarker);
    }
    return result;
  },
  setItem:(key,value)=>parallelTarget.setItem(key,value),
  removeItem:key=>parallelTarget.removeItem(key)
};
assert.throws(()=>backup.restore(overlappingRestore,saved),/restore pending|concurrent restore/i,
  'a concurrently created restore marker must block, not be overwritten by, another restore');
assert.deepEqual(bytes(parallelTarget),parallelBefore,
  'a concurrent restore marker must prevent all unrelated personal-data overwrites');
assert.equal(parallelTarget.getItem(backup.TRANSACTION_KEY),foreignMarker,
  'the first tab’s write-ahead marker must be retained byte-for-byte for crash recovery');
// Backup capture also begins with recoverPending, then spends time reading six
// records. Another tab may install a restore marker in that window without
// changing those records yet. The export cannot pretend the state is settled.
const pendingDuringExport=storage(first),exportBefore=bytes(pendingDuringExport);
let startedOtherRestore=false;
const overlappingCapture={
  getItem(key){
    const value=pendingDuringExport.getItem(key);
    if(key===backup.KEYS.plans&&!startedOtherRestore){
      startedOtherRestore=true;
      pendingDuringExport.setItem(backup.TRANSACTION_KEY,foreignMarker);
    }
    return value;
  },
  setItem:(key,value)=>pendingDuringExport.setItem(key,value),
  removeItem:key=>pendingDuringExport.removeItem(key)
};
assert.throws(()=>backup.capture(overlappingCapture),/restore pending|concurrent restore/i,
  'a backup may not capture settled data while another tab has started a pending restore');
assert.deepEqual(bytes(pendingDuringExport),exportBefore,
  'aborting the overlapping capture must preserve all six live record sections');
assert.equal(pendingDuringExport.getItem(backup.TRANSACTION_KEY),foreignMarker,
  'backup export must leave the concurrent restore marker untouched');
assert.throws(()=>journal.write(crashed,first.journal),/restore pending/);
// A new journal write can land AFTER the recovery preflight but BEFORE its
// reverse-ordered rollback reaches that key. The interrupted restore must not
// erase a newer meal that another browser tab just saved.
const racingMap=new Map(crashed.map);
let planReads=0;
const latestJournal=JSON.stringify({entries:[{id:'other-tab',day:'2026-11-30',food:'Yeni öğün',kcal:90}],water:{}});
const racingStore={
  getItem(key){
    if(key===backup.KEYS.plans&&++planReads===2)racingMap.set(journal.KEY,latestJournal);
    return racingMap.get(key)??null;
  },
  setItem:(key,value)=>racingMap.set(key,String(value)),
  removeItem:key=>racingMap.delete(key)
};
assert.throws(()=>backup.recoverPending(racingStore),/newer changes/,
  'recovery must re-check every key immediately before rolling it back');
assert.equal(racingMap.get(journal.KEY),latestJournal,
  'a concurrent meal entry must survive recovery even if its write lands after preflight');
assert.ok(racingMap.has(backup.TRANSACTION_KEY),
  'conflicting recovery must retain its marker for a safe retry');
crashed.fail(null);
assert.equal(backup.recoverPending(crashed),true);
assert.deepEqual(bytes(crashed),crashBefore);
assert.equal(crashed.getItem(backup.TRANSACTION_KEY),null);

const empty=storage({journal:first.journal,bp:first.bp,period:first.period,profile:first.profile,foods:first.foods,plans:first.plans});
for(const key of [backup.KEYS.profile,backup.KEYS.foods,backup.KEYS.plans])empty.removeItem(key);
const zero=backup.capture(empty);
assert.deepEqual(zero.foods,[]);
assert.deepEqual(zero.plans,{});
assert.deepEqual(zero.profile.measurements,[]);
console.log('PASS: v3 full-personal backup, older format migration, validation, corrupt-store protections, concurrent recovery guard and 6-section rollback.');
