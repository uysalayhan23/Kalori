const assert=require('node:assert/strict');
const journal=require('../journal-data.js');
const health=require('../health-records.js');
const backup=require('../full-backup.js');
const oldJournal={entries:[{id:'meal-1',day:'2026-11-29',food:'Yumurta',kcal:75}],water:{'2026-11-29':2}};
const newJournal={entries:[{id:'meal-2',day:'2026-11-20',food:'Çorba',kcal:null}],water:{'2026-11-20':1}};
const oldBP={records:[{id:'bp-1',day:'2026-11-01',time:'08:15',sys:120,dia:79,pulse:70,note:'Ölçüm'}]};
const newBP={records:[{id:'bp-2',day:'2026-11-20',time:'11:50',sys:115,dia:75,pulse:null,note:''}]};
const oldPeriod={records:[{id:'period-1',start:'2026-10-01',end:'2026-10-06',flow:'Orta',note:''}]};
const newPeriod={records:[{id:'period-2',start:'2026-11-12',end:'',flow:'Hafif',note:'Kişisel not'}]};

function storageOf(j=oldJournal,b=oldBP,p=oldPeriod){
  const map=new Map();
  if(j!==null)map.set(journal.KEY,JSON.stringify(j));
  if(b!==null)map.set(health.KEYS.bp,JSON.stringify(b));
  if(p!==null)map.set(health.KEYS.period,JSON.stringify(p));
  let fail=null;
  const store={
    getItem(key){return map.has(key)?map.get(key):null},
    setItem(key,value){if(fail?.(key,value))throw Error('Quota unavailable');map.set(key,String(value))},
    removeItem(key){map.delete(key)},
    failWhen(fn){fail=fn},
    map
  };
  return store;
}
const stateOf=store=>[journal.KEY,health.KEYS.bp,health.KEYS.period].map(key=>store.getItem(key));
const compound={format:backup.FORMAT,version:backup.VERSION,journal:newJournal,bp:newBP,period:newPeriod};
assert.equal(backup.validBundle(compound),true);
assert.equal(backup.identify(compound),'combined');
assert.equal(backup.identify(oldJournal),'legacy');

// Round trip of all mandatory diaries; missing data stay genuinely empty.
const source=storageOf();
const exported=backup.capture(source);
assert.equal(exported.format,'kalori_backup_v2');
assert.deepEqual(exported.journal,oldJournal);
assert.deepEqual(exported.bp,oldBP);
assert.deepEqual(exported.period,oldPeriod);
const target=storageOf(newJournal,newBP,newPeriod);
const restored=backup.restore(target,JSON.parse(JSON.stringify(exported)),backup.snapshot(target));
assert.equal(restored.kind,'combined');
assert.deepEqual(journal.read(target),oldJournal);
assert.deepEqual(health.read(target,'bp'),oldBP);
assert.deepEqual(health.read(target,'period'),oldPeriod);
assert.equal(target.getItem(backup.TRANSACTION_KEY),null,'pending marker removed only on completed restore');

// Prior nutrition-only backups must preserve both existing optional health journals.
const oldRestore=storageOf(newJournal,oldBP,oldPeriod);
const healthBefore=[oldRestore.getItem(health.KEYS.bp),oldRestore.getItem(health.KEYS.period)];
const legacy=backup.restore(oldRestore,oldJournal,backup.snapshot(oldRestore));
assert.equal(legacy.kind,'legacy');
assert.deepEqual(journal.read(oldRestore),oldJournal);
assert.deepEqual([oldRestore.getItem(health.KEYS.bp),oldRestore.getItem(health.KEYS.period)],healthBefore);

// Explicitly malformed or omitted health records must never silently overwrite valid ones.
for(const invalid of [
  {...compound,bp:null},
  {...compound,period:{records:[{...newPeriod.records[0],flow:'Geçersiz'}]}},
  {...compound,journal:{entries:[],water:[]}},
  {...compound,version:3},
  {...compound,format:'bad'},
  {format:backup.FORMAT,version:2,journal:newJournal,bp:newBP},
  {...compound,bp:{records:[{...newBP.records[0],sys:50,dia:80}]}}
]){
  const unchanged=storageOf();const before=stateOf(unchanged);
  assert.throws(()=>backup.restore(unchanged,invalid));
  assert.deepEqual(stateOf(unchanged),before);
  assert.equal(unchanged.getItem(backup.TRANSACTION_KEY),null);
}

// An unreadable existing health record cannot be overwritten by a valid incoming file.
const corrupt=storageOf();corrupt.map.set(health.KEYS.bp,'{broken');
const corruptBefore=stateOf(corrupt);
assert.throws(()=>backup.restore(corrupt,compound));
assert.deepEqual(stateOf(corrupt),corruptBefore);

// A concurrent change between selecting a file and pressing Restore blocks a stale write.
const race=storageOf();const expected=backup.snapshot(race);
race.setItem(health.KEYS.bp,JSON.stringify(newBP));
const raceBefore=stateOf(race);
assert.throws(()=>backup.restore(race,compound,expected),/changed/);
assert.deepEqual(stateOf(race),raceBefore);

// Failure while writing the second diary rolls back the first and retains old bytes.
const quota=storageOf();const quotaBefore=stateOf(quota);
let rejectOnce=true;
quota.failWhen((key)=>key===health.KEYS.bp&&rejectOnce?(rejectOnce=false,true):false);
assert.throws(()=>backup.restore(quota,compound),/Quota unavailable/);
assert.deepEqual(stateOf(quota),quotaBefore,'all 3 original diary values survive a partial write');
assert.equal(quota.getItem(backup.TRANSACTION_KEY),null);

// If write-ahead marker cannot fit, the restore must never begin.
const noRoom=storageOf();const noRoomBefore=stateOf(noRoom);
noRoom.failWhen(key=>key===backup.TRANSACTION_KEY);
assert.throws(()=>backup.restore(noRoom,compound),/Quota unavailable/);
assert.deepEqual(stateOf(noRoom),noRoomBefore);

// If power/storage fails during rollback, marker allows recovery on a later launch.
const pending=storageOf();const pendingBefore=stateOf(pending);
let denyNewBP=true,denyOldJournal=true;
const oldJSON=JSON.stringify(oldJournal);
pending.failWhen((key,value)=>{
  if(key===health.KEYS.bp&&denyNewBP){denyNewBP=false;return true}
  if(key===journal.KEY&&value===oldJSON&&denyOldJournal){denyOldJournal=false;return true}
  return false;
});
assert.throws(()=>backup.restore(pending,compound),/automatic rollback is pending/);
assert.ok(pending.getItem(backup.TRANSACTION_KEY));
assert.throws(()=>journal.write(pending,oldJournal),/restore pending/,'meal writes blocked until recovery finishes');
assert.throws(()=>health.write(pending,'bp',oldBP),/restore pending/,'BP writes blocked until recovery finishes');
assert.throws(()=>health.write(pending,'period',oldPeriod),/restore pending/,'period writes blocked until recovery finishes');
pending.failWhen(null);
assert.equal(backup.recoverPending(pending),true);
assert.deepEqual(stateOf(pending),pendingBefore);
assert.equal(pending.getItem(backup.TRANSACTION_KEY),null);

// New installations have no diary records. New bundle remains valid and reversible.
const empty=storageOf(null,null,null);
assert.equal(backup.capture(empty).journal.entries.length,0);
backup.restore(empty,compound);
assert.deepEqual(journal.read(empty),newJournal);
assert.deepEqual(health.read(empty,'bp'),newBP);
assert.deepEqual(health.read(empty,'period'),newPeriod);

console.log('PASS: combined backup round-trip, legacy preserve-health, invalid-data fail-close, stale compare, partial-write rollback, crash recovery and empty-store restore.');
