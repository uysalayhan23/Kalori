const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const journal=require('../journal-data.js');
const health=require('../health-records.js');
const backup=require('../full-backup.js');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const inline=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes('KaloriJournal.read(localStorage)'));
assert.ok(inline);
assert.ok(html.indexOf('src="full-backup.js"')<html.indexOf('KaloriFullBackup.recoverPending'));
class El {
  constructor(){this.value='';this.textContent='';this.children=[];this.events={};this.files=[];this.hidden=false;}
  addEventListener(type,fn){this.events[type]=fn}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  get childNodes(){return this.children}
  setAttribute(){}
  reset(){}
  click(){return this.events.click?.({preventDefault(){}})}
}
const backing=new Map();
const original={entries:[{id:'old-food',day:'2026-11-29',food:'Yumurta',kcal:75}],water:{'2026-11-29':2}};
const originalBP={records:[{id:'old-bp',day:'2026-11-01',time:'09:00',sys:125,dia:85,pulse:null,note:''}]};
const originalPeriod={records:[{id:'old-period',start:'2026-11-11',end:'2026-11-15',flow:'Orta',note:''}]};
for(const [key,value] of [[journal.KEY,original],[health.KEYS.bp,originalBP],[health.KEYS.period,originalPeriod]])backing.set(key,JSON.stringify(value));
const store={getItem:key=>backing.get(key)??null,setItem:(key,value)=>backing.set(key,value),removeItem:key=>backing.delete(key)};
const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,new El());return elements.get(id)};
const document={getElementById:get,createElement:()=>new El()};
let exported;
const ctx={document,localStorage:store,KaloriJournal:journal,KaloriHealthRecords:health,KaloriFullBackup:backup,
  KaloriAndroid:{saveBackup:json=>{exported=JSON.parse(json)}},
  Date,Number,String,Map,Set,Math,confirm:()=>true,console,addEventListener:()=>{},
  crypto:{randomUUID:()=> 'backup-ui'},location:{protocol:'file:'},setTimeout:()=>{},URL:{createObjectURL:()=>'',revokeObjectURL(){}},Blob:class{}};
ctx.globalThis=ctx;
vm.runInNewContext(inline,ctx,{timeout:2000});
(async()=>{
  get('export').click();
  assert.ok(exported,'Android bridge must receive a generated JSON payload');
  assert.equal(exported.format,'kalori_backup_v2');
  assert.deepEqual(exported.journal,original);
  assert.deepEqual(exported.bp,originalBP);
  assert.deepEqual(exported.period,originalPeriod);

  const changed={format:backup.FORMAT,version:2,
    journal:{entries:[{id:'new-food',day:'2026-11-20',food:'Çorba',kcal:null}],water:{}},
    bp:{records:[{id:'new-bp',day:'2026-11-20',time:'11:00',sys:118,dia:77,pulse:70,note:''}]},
    period:{records:[{id:'new-period',start:'2026-11-20',end:'',flow:'Hafif',note:''}]}};
  const before=[journal.KEY,health.KEYS.bp,health.KEYS.period].map(k=>store.getItem(k));
  get('restoreFile').files=[{size:50,text:async()=>JSON.stringify({...changed,bp:{records:[{...changed.bp.records[0],dia:140}]}})}];
  await get('restore').click();
  assert.deepEqual([journal.KEY,health.KEYS.bp,health.KEYS.period].map(k=>store.getItem(k)),before,'invalid health data must not alter any other diary');
  assert.match(get('feedback').textContent,/korundu/);

  get('restoreFile').files=[{size:50,text:async()=>JSON.stringify(changed)}];
  await get('restore').click();
  assert.equal(journal.read(store).entries[0].id,'new-food');
  assert.equal(health.read(store,'bp').records[0].id,'new-bp');
  assert.equal(health.read(store,'period').records[0].id,'new-period');
  assert.match(get('feedback').textContent,/Yedek geri yüklendi/);

  // A legacy file must not erase recently restored sensitive records.
  get('restoreFile').files=[{size:50,text:async()=>JSON.stringify(original)}];
  await get('restore').click();
  assert.deepEqual(journal.read(store),original);
  assert.equal(health.read(store,'bp').records[0].id,'new-bp');
  assert.equal(health.read(store,'period').records[0].id,'new-period');
  console.log('PASS: Android full JSON export, malformed health block, complete restore and legacy food-only health preservation in UI.');
})().catch(error=>{console.error(error);process.exitCode=1});
