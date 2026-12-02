'use strict';
const assert=require('node:assert/strict');
require('../journal-data.js');require('../health-records.js');const api=require('../full-backup.js');
const key=api.KEYS.profile,marker=api.TRANSACTION_KEY;
function storage(initial={}){const map=new Map(Object.entries(initial));return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)}}
const initial={measurements:[],nickname:'test',legacy:{note:'keep'}},raw=JSON.stringify(initial);
assert.equal(api.validProfile(initial),true);
for(const v of [null,[''],['x','x'],Array.from({length:101},(_,i)=>String(i)),[1],['a'.repeat(201)]])assert.equal(api.validProfile({...initial,favoriteFoodIds:v}),false);
const s=storage({[key]:raw});const snap=api.readProfileSnapshot(s);api.writeProfileSnapshot(s,snap.raw,{...snap.value,favoriteFoodIds:['egg']});
const b=api.capture(s);assert.equal(b.version,3);assert.equal(b.profile.legacy.note,'keep');const t=storage();api.restore(t,b);assert.deepEqual(api.readProfileSnapshot(t).value.favoriteFoodIds,['egg']);
const r=api.readProfileSnapshot(t);api.writeProfileSnapshot(t,r.raw,{measurements:[]});assert.equal(api.capture(t).profile.favoriteFoodIds,undefined);assert.throws(()=>api.writeProfileSnapshot(t,r.raw,r.value));
api.restore(s,b.journal);assert.deepEqual(api.capture(s).profile.favoriteFoodIds,['egg']);
const v2={format:'kalori_backup_v2',version:2,exportedAt:b.exportedAt,journal:b.journal,bp:b.bp,period:b.period};api.restore(s,v2);assert.deepEqual(api.capture(s).profile.favoriteFoodIds,['egg']);
const stale=storage({[key]:raw});stale.setItem(key,JSON.stringify({...initial,nickname:'new'}));assert.throws(()=>api.writeProfileSnapshot(stale,raw,initial));stale.setItem(marker,'pending');assert.throws(()=>api.readProfileSnapshot(stale));stale.removeItem(marker);
for(const bad of ['{"measurements":[],"favoriteFoodIds":[],"favoriteFoodIds":["egg"]}','{"measurements":[],"x":9007199254740993}']){stale.setItem(key,bad);assert.throws(()=>api.readProfileSnapshot(stale));assert.equal(stale.getItem(key),bad)}
const disk=storage({[key]:raw});const set=disk.setItem;disk.setItem=(k,v)=>{set(k,v);throw Error('disk')};assert.equal(api.writeProfileSnapshot(disk,raw,{...initial,favoriteFoodIds:['egg']}),disk.getItem(key));
console.log('PASS profile favorites v3 capture/restore/erase, old versions, stale/pending/invalid raw, write-then-throw');
