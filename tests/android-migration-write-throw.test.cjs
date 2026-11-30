const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const journal=require('../journal-data.js');
require('../health-records.js');
require('../full-backup.js');

// Execute MainActivity's exact WebView migration script: a storage provider
// can commit a value and still report an exception to its caller. In that
// case the newly written key must also be included in rollback ownership.
const java=fs.readFileSync(path.join(__dirname,'..','android/app/src/main/java/com/kalori/journal/MainActivity.java'),'utf8');
const extracted=java.match(/private void restoreLegacyStorage\(WebView browser\)\{[\s\S]*?String script=([\s\S]*?);\s*browser\.evaluateJavascript\(script,result->/);
assert.ok(extracted,'Android migration script must be available for execution');
const fragments=[...extracted[1].matchAll(/"((?:\\.|[^"\\])*)"/g)];
const template=fragments.map(piece=>JSON.parse('"'+piece[1]+'"')).join('');
assert.match(template,/JSON\.parse\(\),saved=/);
const copies=Object.fromEntries(['index.html','meal-builder.html','foods.html','profile.html','history.html','barcode.html'].map(page=>[page,{}]));
copies['index.html'].kalori_journal_v1=JSON.stringify({entries:[{id:'old-meal',day:'2026-11-29',food:'Yumurta'}],water:{}});
copies['profile.html'].kalori_profile_v1=JSON.stringify({nickname:'Ayhan',measurements:[]});
const expected=journal.mergeLegacySnapshots(copies,{strict:true});
const keys=Object.keys(expected).filter(key=>typeof expected[key]==='string');
assert.ok(keys.length>=2,'fixture must require multiple persisted keys');
const script=template.replace('JSON.parse(),saved=',`JSON.parse(${JSON.stringify(JSON.stringify(copies))}),saved=`);
const backing=new Map();
let writes=0;
const storage={
  getItem:key=>backing.get(key)??null,
  setItem(key,value){
    backing.set(key,value);
    if(++writes===2)throw Error('Storage provider threw after committing second key');
  },
  removeItem:key=>backing.delete(key)
};
const result=vm.runInNewContext(script,{localStorage:storage,KaloriJournal:journal},{timeout:1000});
assert.equal(result,false,'write-then-throw must not certify a completed migration');
assert.equal(backing.size,0,'every key changed by a failed migration, including a write-then-throw key, must be rolled back');
// A different browser writer can change an earlier target during a later
// storage write. A successful return must reflect the final destination, not
// simply the absence of synchronous exceptions.
const raced=new Map();let racedWrites=0;
const racedStorage={
  getItem:key=>raced.get(key)??null,
  setItem(key,value){
    raced.set(key,value);
    if(++racedWrites===2)raced.set(keys[0],'other-tab-newer-journal');
  },
  removeItem:key=>raced.delete(key)
};
const racedResult=vm.runInNewContext(script,{localStorage:racedStorage,KaloriJournal:journal},{timeout:1000});
assert.equal(racedResult,false,'a changed early destination must not be declared fully migrated');
assert.equal(raced.get(keys[0]),'other-tab-newer-journal','a concurrent writer owns its newer journal value');
console.log('PASS: Android legacy restore reverts committed writes even when setItem subsequently throws.');
