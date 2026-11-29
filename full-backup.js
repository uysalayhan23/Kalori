/* Offline combined nutrition, water, blood-pressure and period backup.
 * Versioned restore uses a local write-ahead record and never accepts partial bundles.
 */
(function(root){
  'use strict';
  const journal=root.KaloriJournal,health=root.KaloriHealthRecords;
  if(!journal||!health)throw Error('Kalori backup dependencies unavailable');
  const FORMAT='kalori_backup_v2',VERSION=2,TRANSACTION_KEY='kalori_restore_pending_v1';
  const KEYS=Object.freeze({journal:journal.KEY,bp:health.KEYS.bp,period:health.KEYS.period});
  const entries=Object.entries(KEYS);
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
  function validBundle(value){
    return record(value)&&value.format===FORMAT&&value.version===VERSION&&
      journal.valid(value.journal)&&health.validData('bp',value.bp)&&health.validData('period',value.period);
  }
  function identify(value){
    if(validBundle(value))return 'combined';
    if(record(value)&&!own(value,'format')&&journal.valid(value))return 'legacy';
    throw Error('Invalid or incomplete Kalori backup');
  }
  function snapshot(storage){
    const state={};for(const [name,key] of entries)state[name]=storage.getItem(key);
    return state;
  }
  const same=(before,actual,keys)=>keys.every(name=>before[name]===actual[name]);
  // FNV is a compact accidental-concurrent-change guard, not a cryptographic signature.
  function fingerprint(value){
    if(value===null)return null;
    let hash=2166136261;
    for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619);
    return value.length+':'+(hash>>>0).toString(16);
  }
  function markerValid(marker){
    if(!record(marker)||marker.version!==1||!Array.isArray(marker.keys)||
       !marker.keys.length||!record(marker.before)||!record(marker.next))return false;
    const seen=new Set();
    for(const name of marker.keys){
      if(!own(KEYS,name)||seen.has(name)||!own(marker.before,name)||!own(marker.next,name))return false;
      seen.add(name);
      if(marker.before[name]!==null&&typeof marker.before[name]!=='string')return false;
      if(typeof marker.next[name]!=='string')return false;
    }
    return true;
  }
  function recoverPending(storage){
    const raw=storage.getItem(TRANSACTION_KEY);
    if(raw===null)return false;
    const marker=JSON.parse(raw);
    if(!markerValid(marker))throw Error('Pending restore marker is invalid; data protected');
    // Check every key before touching any; never overwrite another tab's newer data.
    for(const name of marker.keys){
      const current=storage.getItem(KEYS[name]),old=marker.before[name];
      if(current!==old&&fingerprint(current)!==marker.next[name])
        throw Error('Pending restore conflicts with newer changes');
    }
    for(const name of [...marker.keys].reverse()){
      const key=KEYS[name],old=marker.before[name],current=storage.getItem(key);
      if(current===old)continue;
      if(old===null)storage.removeItem(key);
      else storage.setItem(key,old); // A failed write must never delete the surviving value.
    }
    storage.removeItem(TRANSACTION_KEY);
    return true;
  }
  function capture(storage){
    recoverPending(storage);
    const data={format:FORMAT,version:VERSION,exportedAt:new Date().toISOString(),
      journal:journal.read(storage),bp:health.read(storage,'bp'),period:health.read(storage,'period')};
    if(!validBundle(data))throw Error('Backup verification failed');
    return data;
  }
  function restore(storage,value,expected){
    recoverPending(storage);
    const kind=identify(value),keys=kind==='legacy'?['journal']:['journal','bp','period'];
    const before=snapshot(storage);
    if(expected&&!same(expected,before,keys))throw Error('Records changed since backup selection');
    // Inspect all records we will overwrite, even if incoming backup is valid.
    for(const name of keys){
      if(name==='journal')journal.read(storage);
      else health.read(storage,name);
    }
    const data=kind==='legacy'?{journal:value}:{journal:value.journal,bp:value.bp,period:value.period};
    const serialized={};for(const name of keys)serialized[name]=JSON.stringify(data[name]);
    const marker={version:1,keys,before:{},next:{}};
    for(const name of keys){marker.before[name]=before[name];marker.next[name]=fingerprint(serialized[name]);}
    // If there is no room to keep a recovery marker, refuse to touch any records.
    storage.setItem(TRANSACTION_KEY,JSON.stringify(marker));
    let applied=false;
    try{
      for(const name of keys){
        if(storage.getItem(KEYS[name])!==before[name])throw Error('Records changed during restore');
        storage.setItem(KEYS[name],serialized[name]);applied=true;
      }
      storage.removeItem(TRANSACTION_KEY);
    }catch(error){
      if(applied){
        try{recoverPending(storage)}
        catch(rollback){throw Error('Restore failed and automatic rollback is pending: '+rollback.message)}
      }else storage.removeItem(TRANSACTION_KEY);
      throw error;
    }
    return {kind,journal:data.journal,restoredKeys:keys.slice()};
  }
  const api=Object.freeze({FORMAT,VERSION,KEYS,TRANSACTION_KEY,validBundle,identify,snapshot,capture,restore,recoverPending});
  root.KaloriFullBackup=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
