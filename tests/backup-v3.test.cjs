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
function oldFingerprint(value){
  let hash=2166136261;
  for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619);
  return value.length+':'+(hash>>>0).toString(16);
}
const source=storage();
const saved=backup.capture(source);
assert.equal(saved.format,'kalori_backup_v3');
assert.equal(saved.version,3);
for(const name of Object.keys(first))assert.deepEqual(saved[name],first[name],name+' included in one export');
assert.equal(backup.validBundle(saved),true);
// JSON.parse accepts out-of-range exponent notation and produces Infinity.
// A historical nested annotation is intentionally retained by v3, so blindly
// accepting that number causes JSON.stringify during restore/export to turn
// the original 1e400 provenance into null while still claiming success.
// Reject only the malformed source, not valid large finite annotations.
for(const [label,malformed] of [
  ['profile', {...saved,profile:{...first.profile,importDetails:{fromOldApp:{weight:JSON.parse('1e400')}}}}],
  ['foods', {...saved,foods:first.foods.map((x,i)=>i?x:{...x,legacy:{tag:-Infinity}})}],
  ['plans', {...saved,plans:{'2026-11-29':{...first.plans['2026-11-29'],
    oldRecipe:{sourceMacro:JSON.parse('-1e400')}}}}],
  ['bp', {...saved,bp:{records:[{...first.bp.records[0],annotations:{oldResult:Infinity}}]}}]
]){
  assert.equal(backup.validBundle(malformed),false,
    label+' nested nonfinite source number must not become a restorable v3 bundle');
  const destination=storage(second),before=bytes(destination);
  assert.throws(()=>backup.restore(destination,malformed),/invalid|incomplete/i,
    label+' malformed backup must fail BEFORE creating a restore transaction');
  assert.deepEqual(bytes(destination),before,label+' rejection must preserve all six personal sections');
  assert.equal(destination.getItem(backup.TRANSACTION_KEY),null,
    label+' rejection must not install a recovery marker');
}
const malformedHistoricalV2={format:'kalori_backup_v2',version:2,
  journal:first.journal,
  bp:{records:[{...first.bp.records[0],oldAnnotation:{value:JSON.parse('1e400')}}]},
  period:first.period};
assert.equal(backup.validBundle(malformedHistoricalV2),false,
  'v2 partial restore must not silently convert an older private note number into null');
const v2Destination=storage(second),v2Before=bytes(v2Destination);
assert.throws(()=>backup.restore(v2Destination,malformedHistoricalV2),/invalid|incomplete/i);
assert.deepEqual(bytes(v2Destination),v2Before,
  'rejected v2 note must preserve all existing user data');
assert.equal(v2Destination.getItem(backup.TRANSACTION_KEY),null);
const historicalProfileRaw=JSON.stringify(first.profile).replace('"measurements":',
  '"sourceAnnotation":{"oldQuantity":1e400},"measurements":');
const malformedProfileSource=storage(first);
malformedProfileSource.setItem(backup.KEYS.profile,historicalProfileRaw);
assert.throws(()=>backup.capture(malformedProfileSource),/invalid|verification|protected/i,
  'export must not silently turn a broken old profile annotation into null');
assert.equal(malformedProfileSource.getItem(backup.KEYS.profile),historicalProfileRaw,
  'failed export must preserve original invalid personal profile JSON byte-for-byte');
assert.equal(malformedProfileSource.getItem(backup.TRANSACTION_KEY),null);
// JSON.parse('1e-400') is a *finite* zero. The v3 finite-number validator
// cannot recover the original nonzero exponent after the source has been
// parsed. A backup of an old private profile/food/menu annotation would
// otherwise silently change its source quantity into a genuine numeric 0.
for(const [section,raw] of [
  ['profile',JSON.stringify(first.profile).replace('"measurements":',
    '"sourceAnnotation":{"historicalMass":1e-400},"measurements":')],
  ['foods',JSON.stringify(first.foods).replace('"source":"user"',
    '"oldMacro":{"amount":-1e-400},"source":"user"')],
  ['plans',JSON.stringify(first.plans).replace('"version":2',
    '"oldRecipe":{"uncertainAmount":1.000e-400},"version":2')]
]){
  const unrounded=storage(first);
  unrounded.setItem(backup.KEYS[section],raw);
  const before=bytes(unrounded);
  assert.throws(()=>backup.capture(unrounded),/invalid|underflow|protected|unsafe/i,
    'v3 export must not silently certify an underflowed nonzero '+section+' annotation as 0');
  assert.deepEqual(bytes(unrounded),before,
    'rejected '+section+' export must preserve all six original private data bytes');
  assert.equal(unrounded.getItem(backup.TRANSACTION_KEY),null,
    'unsafe source numbers must not leave a restore marker');
}
// Historical BP/period rows may contain unknown nested source annotations.
// Their core measurements pass health-record validation even if JSON.parse
// rounded a nonzero 1e-400 number to a genuine zero. Export must not certify
// that as a lossless six-section JSON backup, and restore must not overwrite
// the original source bytes with a new health snapshot.
for(const section of ['bp','period']){
  const raw=JSON.stringify(first[section]).replace('"note":""',
    '"oldSource":{"measured":-1e-400},"note":""');
  const unrounded=storage(first);
  unrounded.setItem(backup.KEYS[section],raw);
  const before=bytes(unrounded);
  assert.throws(()=>backup.capture(unrounded),/underflow|invalid|protected|unsafe/i,
    'export must preserve nonzero historical '+section+' source annotation');
  assert.deepEqual(bytes(unrounded),before,
    'rejected '+section+' export must not mutate original personal data');
  assert.equal(unrounded.getItem(backup.TRANSACTION_KEY),null);
  assert.throws(()=>backup.restore(unrounded,saved),/underflow|invalid|protected|unsafe/i,
    'restore must not erase underflowed historical '+section+' source evidence');
  assert.deepEqual(bytes(unrounded),before,
    'rejected '+section+' restore must leave all six personal sections intact');
  assert.equal(unrounded.getItem(backup.TRANSACTION_KEY),null);
}
const unsafeLiveProfile=storage(first);
unsafeLiveProfile.setItem(backup.KEYS.profile,JSON.stringify(first.profile).replace('"measurements":',
  '"oldMeasurement":{"source":1e-400},"measurements":'));
const unsafeLiveBefore=bytes(unsafeLiveProfile);
assert.throws(()=>backup.restore(unsafeLiveProfile,saved),/underflow|invalid|protected/i,
  'valid new v3 restore must never overwrite an underflowed live profile annotation');
assert.deepEqual(bytes(unsafeLiveProfile),unsafeLiveBefore,
  'rejected restore leaves all six live sections byte-for-byte intact');
assert.equal(unsafeLiveProfile.getItem(backup.TRANSACTION_KEY),null,
  'unsafe live data must be discovered before opening the restore marker');
// Historical source IDs/measurements above the IEEE-754 integer precision
// boundary can be valid JSON but round silently during JSON.parse. Export
// and replacement restore must not certify a rounded provenance record.
for(const [section,raw] of [
  ['profile',JSON.stringify(first.profile).replace('"measurements":',
    '"oldSource":{"receiptId":9007199254740993},"measurements":')],
  ['foods',JSON.stringify(first.foods).replace('"source":"user"',
    '"oldSource":{"receiptId":9.007199254740993e15},"source":"user"')],
  ['plans',JSON.stringify(first.plans).replace('"version":2',
    '"oldSource":{"receiptId":-9.007199254740993e15},"version":2')],
  ['bp',JSON.stringify(first.bp).replace('"note":""',
    '"oldSource":{"receiptId":9007199254740993e0},"note":""')],
  ['period',JSON.stringify(first.period).replace('"note":""',
    '"oldSource":{"receiptId":-9007199254740993},"note":""')]
]){
  const unsafe=storage(first),prefix=section+' unsafe raw source number';
  unsafe.setItem(backup.KEYS[section],raw);
  const originals=bytes(unsafe);
  assert.throws(()=>backup.capture(unsafe),/precision|invalid|protected|unsafe/i,
    prefix+' must abort export instead of rounding a source ID');
  assert.deepEqual(bytes(unsafe),originals,prefix+' export must preserve all raw sections');
  assert.equal(unsafe.getItem(backup.TRANSACTION_KEY),null);
  assert.throws(()=>backup.restore(unsafe,saved),/precision|invalid|protected|unsafe/i,
    prefix+' must block otherwise-valid v3 replacement BEFORE writing marker');
  assert.deepEqual(bytes(unsafe),originals,prefix+' restore must preserve all raw sections');
  assert.equal(unsafe.getItem(backup.TRANSACTION_KEY),null);
}
for(const token of ['9007199254740992','9.007199254740992e15','9007199254740994e0','1e308','-1e308']){
  const allowed=storage(first),raw=JSON.stringify(first.profile).replace('"measurements":',
    '"oldSource":{"receiptId":'+token+'},"measurements":');
  allowed.setItem(backup.KEYS.profile,raw);
  assert.doesNotThrow(()=>backup.capture(allowed),
    'exactly representable or valid large source number '+token+' must survive');
  assert.equal(allowed.getItem(backup.KEYS.profile),raw,
    'valid raw source number remains untouched');
}
// Capture has a final finiteNestedNumbers bundle check, but restore also
// overwrites the *existing* six personal sections. A historical unknown
// 1e400 annotation remains parseable as Infinity and passes the permissive
// profile/food/plan/health core validators; accepting it silently destroys
// the raw source evidence even though an export would fail closed.
for(const [section,raw] of [
  ['profile',JSON.stringify(first.profile).replace('"measurements":',
    '"oldSource":{"quantity":1e400},"measurements":')],
  ['foods',JSON.stringify(first.foods).replace('"source":"user"',
    '"oldSource":{"macro":-1e400},"source":"user"')],
  ['plans',JSON.stringify(first.plans).replace('"version":2',
    '"oldSource":{"portion":1e400},"version":2')],
  ['bp',JSON.stringify(first.bp).replace('"note":""',
    '"oldSource":{"reading":1e400},"note":""')],
  ['period',JSON.stringify(first.period).replace('"note":""',
    '"oldSource":{"reading":-1e400},"note":""')]
]){
  const target=storage(first);
  target.setItem(backup.KEYS[section],raw);
  const before=bytes(target);
  assert.throws(()=>backup.restore(target,saved),/nonfinite|invalid|protected|unsafe/i,
    'restore must reject existing historical '+section+' nonfinite annotation');
  assert.deepEqual(bytes(target),before,
    'rejected '+section+' restore must preserve all six live sections exactly');
  assert.equal(target.getItem(backup.TRANSACTION_KEY),null,
    'rejected '+section+' restore must not install recovery marker');
}
for(const [section,raw] of [
  ['profile',JSON.stringify(first.profile).replace('"measurements":',
    '"oldSource":{"quantity":1e308},"measurements":')],
  ['bp',JSON.stringify(first.bp).replace('"note":""',
    '"oldSource":{"reading":-1e308},"note":""')]
]){
  const target=storage(first);
  target.setItem(backup.KEYS[section],raw);
  assert.equal(backup.restore(target,saved).kind,'combined',
    'legitimate finite '+section+' source annotation must not block requested restore');
  assert.equal(target.getItem(backup.TRANSACTION_KEY),null);
}
// JSON.parse keeps the final value for duplicate member names, even when
// the second spelling uses a Unicode escape. A historical BP/period note,
// personal-food name or plan revision would be silently replaced in a
// supposedly complete six-section export (or overwritten by restore).
for(const [section,raw] of [
  ['profile',JSON.stringify(first.profile).replace('"nickname":"Ayhan"',
    String.raw`"nickname":"Ayhan","nick\u006eame":"Sahte profil"`)],
  ['foods',JSON.stringify(first.foods).replace('"name":"Ev yoğurdu"',
    String.raw`"name":"Ev yoğurdu","na\u006de":"Yanlış yiyecek"`)],
  ['plans',JSON.stringify(first.plans).replace('"version":2',
    String.raw`"version":2,"ver\u0073ion":0`)],
  ['bp',JSON.stringify(first.bp).replace('"note":""',
    String.raw`"note":"Özel not","no\u0074e":""`)],
  ['period',JSON.stringify(first.period).replace('"note":""',
    String.raw`"note":"Özel adet notu","no\u0074e":""`)]
]){
  const ambiguous=storage(first),before=bytes(ambiguous);
  ambiguous.setItem(backup.KEYS[section],raw);
  const protectedBytes=bytes(ambiguous);
  assert.throws(()=>backup.capture(ambiguous),/duplicate|invalid|protected|ambiguous/i,
    section+' export must not certify silently overwritten duplicate JSON members');
  assert.deepEqual(bytes(ambiguous),protectedBytes,
    section+' rejected export preserves all six raw personal sections');
  assert.equal(ambiguous.getItem(backup.TRANSACTION_KEY),null);
  assert.throws(()=>backup.restore(ambiguous,saved),/duplicate|invalid|protected|ambiguous/i,
    section+' restore must not overwrite ambiguous live private source');
  assert.deepEqual(bytes(ambiguous),protectedBytes,
    section+' rejected restore preserves all six raw personal sections');
  assert.equal(ambiguous.getItem(backup.TRANSACTION_KEY),null);
}
// A historical crash-recovery marker can hold the ONLY before-snapshot
// evidence for a private section. A duplicate property inside that snapshot
// must not be normalized by JSON.parse and then declared safely recovered.
const duplicateProfileRaw=JSON.stringify(first.profile).replace('"nickname":"Ayhan"',
  String.raw`"nickname":"Özgün","nick\u006eame":"Son yazan"`);
const ambiguousMarkerStore=storage(first);
ambiguousMarkerStore.setItem(backup.KEYS.profile,duplicateProfileRaw);
const duplicateMarker={version:1,keys:['profile'],
  before:{profile:duplicateProfileRaw},
  next:{profile:oldFingerprint(JSON.stringify(first.profile))}};
const duplicateMarkerRaw=JSON.stringify(duplicateMarker);
ambiguousMarkerStore.setItem(backup.TRANSACTION_KEY,duplicateMarkerRaw);
assert.throws(()=>backup.recoverPending(ambiguousMarkerStore),
  /duplicate|invalid|protected|ambiguous/i,
  'recovery must not discard a marker containing ambiguous private before evidence');
assert.equal(ambiguousMarkerStore.getItem(backup.TRANSACTION_KEY),duplicateMarkerRaw,
  'ambiguous historical marker remains intact for fail-closed recovery');
assert.equal(ambiguousMarkerStore.getItem(backup.KEYS.profile),duplicateProfileRaw);
// Duplicate fields on the marker itself are equally ambiguous: JSON.parse
// would keep only the final keys list and discard the earlier recovery scope.
const duplicateMarkerTopLevel=storage(first);
const ambiguousMarkerRaw=JSON.stringify({version:1,keys:['profile'],
  before:{profile:JSON.stringify(first.profile)},
  next:{profile:oldFingerprint(JSON.stringify(second.profile))}}).replace(
  '"keys":["profile"]',String.raw`"keys":["journal"],"ke\u0079s":["profile"]`);
duplicateMarkerTopLevel.setItem(backup.TRANSACTION_KEY,ambiguousMarkerRaw);
assert.throws(()=>backup.recoverPending(duplicateMarkerTopLevel),/duplicate|invalid|protected/i,
  'duplicate marker keys must never narrow original crash-recovery ownership');
assert.equal(duplicateMarkerTopLevel.getItem(backup.TRANSACTION_KEY),ambiguousMarkerRaw,
  'ambiguous marker remains byte-for-byte for explicit recovery');
// Identical member names in DIFFERENT objects and duplicate-looking text
// inside a quoted string are normal historical annotations, not collisions.
const safelyRepeated=storage(first);
safelyRepeated.setItem(backup.KEYS.profile,JSON.stringify({...first.profile,
  sourceAnnotation:{literal:String.raw`{"note":1,"no\u0074e":2}`,
    old:[{note:'birinci'},{note:'ikinci'}]}}));
assert.equal(backup.capture(safelyRepeated).profile.sourceAnnotation.old[1].note,'ikinci');
// Quoted values, actual source zero and representable small values must not
// acquire a false underflow rejection. Only raw JSON numeric tokens matter.
const safeNumbers=storage(first);
safeNumbers.setItem(backup.KEYS.profile,JSON.stringify({
  ...first.profile,sourceAnnotation:{literal:'1e-400',quoted:'eski "1e-400"',zero:0,tiny:1e-308}
}).replace('"zero":0','"zero":0,"negativeZero":-0'));
assert.equal(backup.capture(safeNumbers).profile.sourceAnnotation.literal,'1e-400');
assert.equal(backup.capture(safeNumbers).profile.sourceAnnotation.quoted,'eski "1e-400"');
assert.equal(backup.capture(safeNumbers).profile.sourceAnnotation.tiny,1e-308);
const veryLargeFinite={...saved,profile:{...first.profile,
  importDetails:{measurements:[1e308,-1e308]}}};
assert.equal(backup.validBundle(veryLargeFinite),true,
  'legitimate finite historical metadata and unknown extensible fields remain supported');
// An explicit export timestamp is part of the file's source information. A
// malformed date must not be accepted as a trustworthy complete six-section
// backup, since restore would overwrite every existing personal section.
// Missing timestamps remain compatible with historical v2/v3 files.
for(const badTimestamp of [null,{},'not-a-date','2026-02-30T12:00:00.000Z',
  '2026-11-29T99:00:00.000Z',
  // JavaScript Date.parse accepts +/-23:59 even though real local UTC offsets
  // cannot exceed 14 hours. A v3 export with a fake time-zone claim must not
  // certify six personal sections as a legitimate backed-up snapshot.
  '2026-11-29T09:15:00+23:59','2026-11-29T09:15:00-14:01',
  // Real time zones extend at most UTC-12 in the west. The timestamp
  // validator currently treats impossible -13/-14 as symmetric with +14.
  '2026-11-29T09:15:00-13:00','2026-11-29T09:15:00-14:00',
  '2026-11-29T09:15:00+14:30']){
  const invalidTimestamp={...saved,exportedAt:badTimestamp};
  assert.equal(backup.validBundle(invalidTimestamp),false,
    'invalid explicit export timestamp must fail bundle verification');
  const target=storage(second),before=bytes(target);
  assert.throws(()=>backup.restore(target,invalidTimestamp),/invalid|incomplete/i,
    'invalid timestamp must be rejected before any personal data is overwritten');
  assert.deepEqual(bytes(target),before,'all six personal sections must be untouched');
  assert.equal(target.getItem(backup.TRANSACTION_KEY),null,
    'no restore marker should be installed for invalid source metadata');
}
assert.equal(backup.validBundle({...saved,exportedAt:undefined}),true,
  'v3 legacy backup without an export timestamp must remain readable');
assert.equal(backup.validBundle({...saved,exportedAt:'2026-11-29T09:15:00Z'}),true,
  'historical ISO timestamps without milliseconds must remain readable');
assert.equal(backup.validBundle({...saved,exportedAt:'2026-11-29T09:15:00+14:00'}),true,
  'a genuine maximum UTC offset remains valid for Pacific historical exports');
assert.equal(backup.validBundle({...saved,exportedAt:'2026-11-29T09:15:00-12:00'}),true,
  'the westernmost real UTC-12 source timestamp remains valid');
for(const badWest of ['2026-11-29T09:15:00-13:00','2026-11-29T09:15:00-14:00']){
  const historicalV2={format:'kalori_backup_v2',version:2,exportedAt:badWest,
    journal:first.journal,bp:first.bp,period:first.period};
  assert.equal(backup.validBundle(historicalV2),false,
    'v2 must not accept a fictitious west-of-UTC-12 source time zone: '+badWest);
}
// A file labeled v3 with a seventh personal-data section must not be
// silently treated as our six-section schema. Otherwise restore reports
// success but simply discards records the supplied file explicitly contains.
const extraPersonal={...saved,hydrationNotes:[{day:'2026-11-29',note:'Su takibi hakkında not'}]};
assert.equal(backup.validBundle(extraPersonal),false,
  'unknown extra personal sections must fail closed instead of being silently discarded');
const extraDestination=storage(second),extraBefore=bytes(extraDestination);
assert.throws(()=>backup.restore(extraDestination,extraPersonal),/invalid|incomplete|unsupported|unknown/i,
  'restoring a v3 file with unrecognized personal data may not report a complete restore');
assert.deepEqual(bytes(extraDestination),extraBefore,
  'a rejected extra-section backup must leave all six live personal sections untouched');
assert.equal(extraDestination.getItem(backup.TRANSACTION_KEY),null,
  'a rejected extra-section backup must not start a recovery transaction');
// A malformed unlabeled multi-section backup can still look like a valid
// historical journal, because journal.valid permits arbitrary metadata.
// Treating it as journal-only silently drops supplied BP/period/profile/food/
// menu sections while reporting a successful restore.
const unlabeledCombined={...first.journal,bp:first.bp,period:first.period,
  profile:first.profile,foods:first.foods,plans:first.plans};
assert.equal(journal.valid(unlabeledCombined),true,
  'the ambiguous backup truly matches the old journal-only shape');
assert.throws(()=>backup.identify(unlabeledCombined),/invalid|ambiguous|incomplete/i,
  'a backup containing identifiable personal sections must never be downgraded to journal-only');
const unlabeledDestination=storage(second),unlabeledBefore=bytes(unlabeledDestination);
assert.throws(()=>backup.restore(unlabeledDestination,unlabeledCombined),/invalid|ambiguous|incomplete/i,
  'an ambiguous backup must refuse to restore just one of the supplied personal sections');
assert.deepEqual(bytes(unlabeledDestination),unlabeledBefore,
  'rejecting an unlabeled multi-section backup must preserve every live section');
assert.equal(backup.identify({...first.journal,historicalNote:{handwritten:true}}),'legacy',
  'unrelated journal-only metadata is still compatible with genuine old backups');
// Profile measurements and saved menu dates must use actual calendar days.
// Regex-only validation used to accept February 30 and month 13 in a v3
// backup, which would become inaccessible from real Android date pickers.
for(const impossibleDay of ['2026-02-30','2025-02-29','2026-04-31','2026-13-01']){
  assert.equal(backup.validProfile({...first.profile,measurements:[{...first.profile.measurements[0],date:impossibleDay}]}),false,
    'v3 profile must reject an impossible measurement date: '+impossibleDay);
  assert.equal(backup.validPlans({[impossibleDay]:first.plans['2026-11-29']}),false,
    'v3 saved menu must reject an impossible date key: '+impossibleDay);
}
assert.equal(backup.validProfile({...first.profile,measurements:[{date:'2024-02-29',height:'185',weight:'108'}]}),true,
  'valid leap-day measurements must survive old v3 backups');
assert.equal(backup.validPlans({'2024-02-29':first.plans['2026-11-29']}),true,
  'valid leap-day saved menus must stay compatible');
// HTML type=number fields accept ordinary decimal/exponent notation. JSON
// Number() also accepts hexadecimal, octal and binary strings, which would
// survive v3 restore as invisible/invalid input values in profile.html.
for(const invalidHeight of ['0xB9','0b10111001','0o271']){
  const nonDecimal={...first.profile,height:invalidHeight};
  assert.equal(backup.validProfile(nonDecimal),false,
    'v3 profile must reject non-decimal height notation: '+invalidHeight);
  assert.equal(backup.validBundle({...saved,profile:nonDecimal}),false,
    'non-decimal profile measurements must not become restorable v3 bundles');
}
assert.equal(backup.validProfile({...first.profile,height:'1.85e2'}),true,
  'ordinary HTML numeric exponent notation remains supported');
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
// Another tab can save a meal AFTER the six-key snapshot comparison, while
// expensive bundle validation or the final restore-marker check is running.
// Export must not report a successful full backup missing that late meal.
const lateSource=storage(first),lateJournal=JSON.stringify({...first.journal,
  entries:[...first.journal.entries,{id:'late-meal',day:'2026-11-30',food:'Yeni öğün',kcal:85}]});
let markerChecks=0,lateMealSaved=false;
const lateExportStore={
  getItem(key){
    const value=lateSource.getItem(key);
    if(key===backup.TRANSACTION_KEY&&++markerChecks===2){
      lateMealSaved=true;
      lateSource.setItem(journal.KEY,lateJournal);
    }
    return value;
  },
  setItem:(key,value)=>lateSource.setItem(key,value),
  removeItem:key=>lateSource.removeItem(key)
};
assert.throws(()=>backup.capture(lateExportStore),/changed during backup export/i,
  'a late cross-tab meal must not be excluded from a supposedly complete v3 backup');
assert.equal(lateMealSaved,true,'late-write fixture must run after the initial snapshot comparison');
assert.equal(lateSource.getItem(journal.KEY),lateJournal,
  'a late export conflict must preserve the other tab’s new meal');
assert.equal(lateSource.getItem(backup.TRANSACTION_KEY),null,
  'failed export must not open or retain a transaction');
// Two cross-tab writes can change one section A -> B -> A between the
// baseline and final six-key snapshots. An export must not read transient B
// as its meal section while the other five sections come from stable A.
// This test's adapter exposes B only on the section's second read, exactly
// when the current capture assembles its bundle.
const abaSource=storage(first);
const transientJournal=JSON.stringify({...first.journal,
  entries:[...first.journal.entries,{id:'transient-meal',day:'2026-11-30',food:'Geçici öğün',kcal:90}]});
let abaJournalReads=0;
const abaStore={
  getItem(key){
    const stable=abaSource.getItem(key);
    if(key===journal.KEY&&++abaJournalReads===2)return transientJournal;
    return stable;
  },
  setItem:(key,value)=>abaSource.setItem(key,value),
  removeItem:key=>abaSource.removeItem(key)
};
assert.throws(()=>backup.capture(abaStore),/changed during backup export/i,
  'an ABA between snapshot reads must not export a transient meal with five older sections');
assert.deepEqual(bytes(abaSource),bytes(storage(first)),
  'rejecting a transient snapshot must preserve every stored original record');
const destination=storage(second);
const restored=backup.restore(destination,JSON.parse(JSON.stringify(saved)),backup.snapshot(destination));
assert.equal(restored.kind,'combined');
assert.equal(restored.restoredKeys.length,6);
assert.deepEqual(bytes(destination),bytes(source),'all records, edits and deletion markers restored');
assert.equal(destination.getItem(backup.TRANSACTION_KEY),null);

// Before creating the write-ahead marker, restore validates six live
// sections. A second tab can add a meal while the last plan section is read,
// after the initial snapshot but before this restore has written ANY data.
// Installing a stale marker now makes recoverPending see a legitimate newer
// meal as a conflict and leave a permanent restore-pending lock. Fail before
// opening a transaction; preserve the newly recorded meal and all sections.
const changedWhileValidating=storage(second);
const mealDuringValidation=JSON.stringify({entries:[{id:'validation-meal',
  day:'2026-11-30',food:'Diğer sekmenin yeni öğünü',kcal:142}],water:{}});
let planValidationReads=0,mealInjectedDuringValidation=false;
const validationRaceStorage={
  getItem(key){
    const original=changedWhileValidating.getItem(key);
    if(key===backup.KEYS.plans&&++planValidationReads===2){
      changedWhileValidating.setItem(journal.KEY,mealDuringValidation);
      mealInjectedDuringValidation=true;
    }
    return original;
  },
  setItem:(key,value)=>changedWhileValidating.setItem(key,value),
  removeItem:key=>changedWhileValidating.removeItem(key)
};
assert.throws(()=>backup.restore(validationRaceStorage,saved),/changed|pending|conflict|concurrent/i,
  'a newer meal saved during restore validation must abort the stale restore');
assert.equal(mealInjectedDuringValidation,true,'the test must race after the initial snapshot');
assert.equal(changedWhileValidating.getItem(journal.KEY),mealDuringValidation,
  'the newer meal must never be overwritten by the stale restore');
assert.equal(changedWhileValidating.getItem(backup.TRANSACTION_KEY),null,
  'a restore that has not touched any user section must not strand a pending marker');
for(const name of Object.keys(backup.KEYS).filter(name=>name!=='journal'))
  assert.equal(changedWhileValidating.getItem(backup.KEYS[name]),JSON.stringify(second[name]),
    'untouched '+name+' records must remain byte-identical after validation race');

// A write may land in the tiny gap AFTER our marker is persisted but BEFORE
// the very first section write check. This restore has not touched a personal
// section, so it must retire its own stale marker instead of leaving all
// future journal writes blocked behind a recovery that cannot be performed.
const changedAtMarker=storage(second);
const markerRaceStore={
  getItem:key=>changedAtMarker.getItem(key),
  setItem(key,value){
    changedAtMarker.setItem(key,value);
    if(key===backup.TRANSACTION_KEY)
      changedAtMarker.setItem(journal.KEY,mealDuringValidation);
  },
  removeItem:key=>changedAtMarker.removeItem(key)
};
assert.throws(()=>backup.restore(markerRaceStore,saved),/changed|pending|conflict|concurrent/i,
  'a newer meal inserted after marker creation must abort the stale restore');
assert.equal(changedAtMarker.getItem(journal.KEY),mealDuringValidation,
  'a post-marker competing meal must never be overwritten');
assert.equal(changedAtMarker.getItem(backup.TRANSACTION_KEY),null,
  'before the first section write a stale restore must release only its own marker');
for(const name of Object.keys(backup.KEYS).filter(name=>name!=='journal'))
  assert.equal(changedAtMarker.getItem(backup.KEYS[name]),JSON.stringify(second[name]),
    'a post-marker aborted restore must preserve untouched '+name+' bytes');

// An adapter can really delete the completed marker and then throw while
// notifying the caller. All six restored sections are already committed and
// its own marker is gone. Calling this a failed restore sends users into a
// misleading retry that may overwrite a newer meal saved after the first
// successful restore. Exact post-delete readback must identify this case.
const markerDeletedThenThrew=storage(second);
let deleteThenThrowOnce=true;
const removedThenFailedAdapter={
  getItem:key=>markerDeletedThenThrew.getItem(key),
  setItem:(key,value)=>markerDeletedThenThrew.setItem(key,value),
  removeItem(key){
    markerDeletedThenThrew.removeItem(key);
    if(key===backup.TRANSACTION_KEY&&deleteThenThrowOnce){
      deleteThenThrowOnce=false;
      throw Error('storage reported failure after deleting marker');
    }
  }
};
assert.deepEqual(backup.restore(removedThenFailedAdapter,saved).restoredKeys,Object.keys(backup.KEYS),
  'a complete six-section restore with a verified deleted own marker must not falsely report failure');
assert.equal(deleteThenThrowOnce,false,'the cleanup adapter must really throw after persistence');
assert.deepEqual(bytes(markerDeletedThenThrew),bytes(source),
  'a committed-then-throw marker cleanup must preserve all restored section bytes');
assert.equal(markerDeletedThenThrew.getItem(backup.TRANSACTION_KEY),null);
// If a second tab writes a newer meal at that same cleanup boundary, success
// is forbidden and no unsafe rollback may erase the competing record.
const markerDeletedThenChanged=storage(second);
const newerAfterCleanup=JSON.stringify({entries:[{id:'new-after-cleanup',day:'2026-11-30',food:'Yeni öğün',kcal:85}],water:{}});
const changedOnDeleteAdapter={
  getItem:key=>markerDeletedThenChanged.getItem(key),
  setItem:(key,value)=>markerDeletedThenChanged.setItem(key,value),
  removeItem(key){
    markerDeletedThenChanged.removeItem(key);
    if(key===backup.TRANSACTION_KEY){
      markerDeletedThenChanged.setItem(journal.KEY,newerAfterCleanup);
      throw Error('storage reported failure after competing meal');
    }
  }
};
assert.throws(()=>backup.restore(changedOnDeleteAdapter,saved),/changed|concurrent|recovery/i,
  'marker deletion with a competing newer meal must never be treated as a successful restore');
assert.equal(markerDeletedThenChanged.getItem(journal.KEY),newerAfterCleanup,
  'a newer meal written after cleanup must survive without rollback');

// A storage bridge may acknowledge removeItem() but fail to persist deletion
// of the write-ahead marker. Reporting a successful restore here strands all
// subsequent journal writes behind an invisible "restore pending" marker.
const ignoredCleanup=storage(second);
let cleanupBlocked=true;
const ignoredCleanupStore={
  getItem:key=>ignoredCleanup.getItem(key),
  setItem:(key,value)=>ignoredCleanup.setItem(key,value),
  removeItem(key){if(key===backup.TRANSACTION_KEY&&cleanupBlocked)return;
    ignoredCleanup.removeItem(key)}
};
assert.throws(()=>backup.restore(ignoredCleanupStore,saved),/pending|restore|cleanup/i,
  'a restore must never claim success while its write-ahead marker still exists');
assert.ok(ignoredCleanup.getItem(backup.TRANSACTION_KEY),
  'the uncancellable marker must remain intact for later recovery');
cleanupBlocked=false;
assert.equal(backup.recoverPending(ignoredCleanupStore),true,
  'recovery must resume when the marker can finally be deleted');
assert.deepEqual(bytes(ignoredCleanup),bytes(storage(second)),
  'a failed marker cleanup must not lose any of the pre-restore records');

// The old combined v2 backup must not erase any newer profile, custom food or plan.
const v2={format:'kalori_backup_v2',version:2,journal:first.journal,bp:first.bp,period:first.period};
assert.equal(backup.validBundle(v2),true,'old v2 files without timestamps remain supported');
assert.equal(backup.validBundle({...v2,exportedAt:'2026-11-29T12:15:00+03:00'}),true,
  'historical v2 ISO timestamps with local timezone offsets remain supported');
assert.equal(backup.validBundle({...v2,exportedAt:'2026-02-30T12:15:00+03:00'}),false,
  'damaged v2 explicit source metadata must fail the same validation as v3');
assert.equal(backup.validBundle({...v2,exportedAt:'2026-11-29T12:15:00-23:59'}),false,
  'an impossible timezone claim must not certify an old three-section backup');
const v2Extra={...v2,hydrationNotes:[{day:'2026-11-29',note:'Eski su notu'}]};
assert.equal(backup.validBundle(v2Extra),false,
  'a v2 file with an unknown personal section cannot be downgraded to three sections');
const v2ExtraTarget=storage(second),v2ExtraBefore=bytes(v2ExtraTarget);
assert.throws(()=>backup.restore(v2ExtraTarget,v2Extra),/invalid|incomplete|unsupported|unknown/i);
assert.deepEqual(bytes(v2ExtraTarget),v2ExtraBefore,
  'an unsupported v2 personal-data section must never cause a partial restore');
const older=storage(second),untouched=bytes(older).slice(3);
assert.equal(backup.identify(v2),'combined');
assert.deepEqual(backup.restore(older,v2).restoredKeys,['journal','bp','period']);
assert.deepEqual(bytes(older).slice(3),untouched);
// Old v2 backups carry only journal, BP and period. If a purported v2 file
// ALSO explicitly contains new personal sections, silently importing its
// first three sections drops the supplied profile/food/menu records. Refuse
// the ambiguous version label instead of appearing to restore those users'
// data while ignoring it. Genuine three-section v2 remains supported above.
for(const name of ['profile','foods','plans']){
  const mislabeled={...v2,[name]:first[name]};
  const target=storage(second),before=bytes(target);
  assert.equal(backup.validBundle(mislabeled),false,
    'v2 must not silently discard its explicitly supplied '+name+' section');
  assert.throws(()=>backup.restore(target,mislabeled),/Invalid or incomplete/i,
    'v2 with an additional '+name+' section must fail closed');
  assert.deepEqual(bytes(target),before,
    'rejecting an ambiguous version may not modify any personal records');
  assert.equal(target.getItem(backup.TRANSACTION_KEY),null);
}
const legacy=storage(second),legacyOptional=bytes(legacy).slice(1);
backup.restore(legacy,first.journal);
assert.deepEqual(bytes(legacy).slice(1),legacyOptional,'legacy meal-only restore preserves all other records');

// Malformed bundles are rejected before any write; missing personal sections are never assumed empty.
for(const invalid of [
  {...saved,foods:undefined},
  {...saved,foods:[{id:'user-x',name:'',kcal:12}]},
  {...saved,foods:[...first.foods,first.foods[0]]},
  {...saved,profile:{...first.profile,measurements:[{date:'bad',height:'185',weight:'108'}]}},
  {...saved,profile:{...first.profile,measurements:[{date:'2026-02-30',height:'185',weight:'108'}]}},
  {...saved,profile:{...first.profile,diet:'unknown'}},
  {...saved,journal:{...first.journal,waterServings:{'2026-11-29':[-500]}}},
  {...saved,plans:{'2026-11-29':{version:0,lines:[{meal:'Kahvaltı',id:'user-one',grams:-10}]}}},
  {...saved,plans:{'2026-02-30':first.plans['2026-11-29']}},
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
// Some storage adapters can commit a value and then fail while notifying the
// caller. A first-section setItem error must not remove the recovery marker
// without undoing the write: otherwise an interrupted restore silently loses
// the old meals while leaving the other five sections from the old account.
const committedThenFailed=storage(second),preCommittedFailure=bytes(committedThenFailed);
let failAfterJournalWrite=true;
const afterWriteFailureStore={
  getItem:key=>committedThenFailed.getItem(key),
  setItem(key,value){
    committedThenFailed.setItem(key,value);
    if(key===backup.KEYS.journal&&failAfterJournalWrite){
      failAfterJournalWrite=false;
      throw Error('storage failed after journal write');
    }
  },
  removeItem:key=>committedThenFailed.removeItem(key)
};
assert.throws(()=>backup.restore(afterWriteFailureStore,saved),/storage failed after journal write/,
  'a write-then-throw on the FIRST section must surface a failed restore');
assert.deepEqual(bytes(committedThenFailed),preCommittedFailure,
  'a first-section write-then-throw must restore all original meal and personal data');
assert.equal(committedThenFailed.getItem(backup.TRANSACTION_KEY),null,
  'after safe rollback there must be no stale pending marker');

// A Web Storage adapter may persist the write-ahead marker and throw before
// any of the six sections is touched. This failure must not strand the old
// user data behind a permanent pending-restore lock until a future restart.
const markerCommittedThenFailed=storage(second),preMarkerFailure=bytes(markerCommittedThenFailed);
let failAfterMarkerWrite=true;
const afterMarkerWriteFailureStore={
  getItem:key=>markerCommittedThenFailed.getItem(key),
  setItem(key,value){
    markerCommittedThenFailed.setItem(key,value);
    if(key===backup.TRANSACTION_KEY&&failAfterMarkerWrite){
      failAfterMarkerWrite=false;
      throw Error('storage failed after marker write');
    }
  },
  removeItem:key=>markerCommittedThenFailed.removeItem(key)
};
assert.throws(()=>backup.restore(afterMarkerWriteFailureStore,saved),/storage failed after marker write/);
assert.deepEqual(bytes(markerCommittedThenFailed),preMarkerFailure,
  'a failed marker write must leave all six original personal-data sections unchanged');
assert.equal(markerCommittedThenFailed.getItem(backup.TRANSACTION_KEY),null,
  'a committed-then-failed marker write must clear its own pending restore lock');

// If a second tab writes a newer meal after marker persistence but before
// recovery, the failed restore must retain evidence and never roll that meal
// back to an outdated snapshot.
const markerRace=storage(second);
const newerMeal=JSON.stringify({entries:[{id:'newer-meal',day:'2026-11-30',food:'Yeni öğün',kcal:250}],water:{}});
let raceOnce=true;
const afterMarkerRaceStore={
  getItem:key=>markerRace.getItem(key),
  setItem(key,value){
    markerRace.setItem(key,value);
    if(key===backup.TRANSACTION_KEY&&raceOnce){
      raceOnce=false;
      markerRace.setItem(journal.KEY,newerMeal);
      throw Error('storage failed after competing meal write');
    }
  },
  removeItem:key=>markerRace.removeItem(key)
};
assert.throws(()=>backup.restore(afterMarkerRaceStore,saved),/automatic rollback is pending/,
  'a marker write failure concurrent with a new meal must report pending safe recovery');
assert.equal(markerRace.getItem(journal.KEY),newerMeal,
  'a failed marker write must never erase a second tab\'s newer meal');
assert.notEqual(markerRace.getItem(backup.TRANSACTION_KEY),null,
  'conflicting recovery must retain the marker for later safe inspection');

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
// An interrupted transaction's write-ahead marker is itself stored in the
// same fallible Web Storage. A corrupted marker.before must never replace a
// still-readable journal with malformed JSON during automatic recovery.
for(const damagedSection of ['journal','bp','profile']){
  const corruptedMarkerStore=storage(second);
  for(const [key,value] of crashed.map)corruptedMarkerStore.map.set(key,value);
  const tampered={...pending,before:{...pending.before,[damagedSection]:'{broken'}};
  corruptedMarkerStore.setItem(backup.TRANSACTION_KEY,JSON.stringify(tampered));
  const recordsBefore=bytes(corruptedMarkerStore);
  const markerBefore=corruptedMarkerStore.getItem(backup.TRANSACTION_KEY);
  assert.throws(()=>backup.recoverPending(corruptedMarkerStore),/invalid|corrupt|protect/i,
    'malformed '+damagedSection+' rollback content must fail closed before touching records');
  assert.deepEqual(bytes(corruptedMarkerStore),recordsBefore,
    'malformed rollback marker must not destroy a valid '+damagedSection+' section');
  assert.equal(corruptedMarkerStore.getItem(backup.TRANSACTION_KEY),markerBefore,
    'unsafe recovery must retain the marker for inspection instead of clearing it');
}
for(const token of ['9007199254740993','9.007199254740993e15']){
  const unsafeMarkerStore=storage(second);
  for(const [key,value] of crashed.map)unsafeMarkerStore.map.set(key,value);
  const roundedProfile=JSON.stringify(second.profile).replace('"measurements":',
    '"oldSource":{"receiptId":'+token+'},"measurements":');
  const marker={...pending,before:{...pending.before,profile:roundedProfile}};
  const markerRaw=JSON.stringify(marker),original=bytes(unsafeMarkerStore);
  unsafeMarkerStore.setItem(backup.TRANSACTION_KEY,markerRaw);
  assert.throws(()=>backup.recoverPending(unsafeMarkerStore),/invalid|protect/i,
    'unsafe raw numeric rollback '+token+' must not get silently rounded');
  assert.deepEqual(bytes(unsafeMarkerStore),original,
    'invalid numeric rollback must preserve every live section');
  assert.equal(unsafeMarkerStore.getItem(backup.TRANSACTION_KEY),markerRaw,
    'numeric source evidence stays in the original pending marker');
}
// A damaged or future restore marker may explicitly carry an additional
// personal-data section in before/next while its `keys` array still lists
// only the six known sections. Silently rolling back those six and deleting
// the marker discards the sole evidence needed to recover the unknown notes.
// It is safer to keep the marker and all existing records for manual review.
for(const extraField of ['before','next']){
  const unknownSectionStore=storage(second);
  for(const [key,value] of crashed.map)unknownSectionStore.map.set(key,value);
  const unexpected={...pending,[extraField]:{...pending[extraField],
    hydrationNotes:extraField==='before'?'[{"day":"2026-11-30","note":"Hassas su notu"}]':'5:123abc:321cba'}};
  const raw=JSON.stringify(unexpected);
  unknownSectionStore.setItem(backup.TRANSACTION_KEY,raw);
  const original=bytes(unknownSectionStore);
  assert.throws(()=>backup.recoverPending(unknownSectionStore),/invalid|unknown|protect/i,
    'an unlisted personal marker field must never disappear in a reported successful rollback');
  assert.deepEqual(bytes(unknownSectionStore),original,
    'unknown '+extraField+' evidence must block writes to all six live sections');
  assert.equal(unknownSectionStore.getItem(backup.TRANSACTION_KEY),raw,
    'the unreadable future personal section must remain available for recovery review');
}
// A future backup revision may attach a recovery-only personal section at
// marker top level. Discarding that unknown field is also evidence loss.
const extendedMarkerStore=storage(second);
for(const [key,value] of crashed.map)extendedMarkerStore.map.set(key,value);
const extendedMarker={...pending,hydrationNotes:'[{"day":"2026-11-30","note":"Özel not"}]'};
const extendedMarkerRaw=JSON.stringify(extendedMarker);
extendedMarkerStore.setItem(backup.TRANSACTION_KEY,extendedMarkerRaw);
const extendedBefore=bytes(extendedMarkerStore);
assert.throws(()=>backup.recoverPending(extendedMarkerStore),/invalid|unknown|protect/i,
  'unknown top-level marker recovery evidence must fail closed');
assert.deepEqual(bytes(extendedMarkerStore),extendedBefore,
  'unknown marker field must not trigger changes to personal sections');
assert.equal(extendedMarkerStore.getItem(backup.TRANSACTION_KEY),extendedMarkerRaw,
  'unknown marker evidence must not be discarded');
// Old marker-v1 files had no transactionId and were written before the
// stricter real-calendar-day validation. A syntactically intact old profile
// must remain recoverable byte-for-byte even if it could not be newly saved.
const oldCalendarMarkerStore=storage(second);
for(const [key,value] of crashed.map)oldCalendarMarkerStore.map.set(key,value);
const oldProfile=JSON.stringify({...second.profile,measurements:[{date:'2026-02-30',height:'185',weight:'108'}]});
const oldCalendarMarker={...pending,before:{...pending.before,profile:oldProfile}};
delete oldCalendarMarker.transactionId;
oldCalendarMarkerStore.setItem(backup.KEYS.profile,oldProfile);
oldCalendarMarkerStore.setItem(backup.TRANSACTION_KEY,JSON.stringify(oldCalendarMarker));
assert.equal(backup.recoverPending(oldCalendarMarkerStore),true,
  'legacy recovery markers must preserve previously accepted profile bytes');
assert.equal(oldCalendarMarkerStore.getItem(backup.KEYS.profile),oldProfile,
  'a pre-v3-profile-rule value is preserved exactly, not rewritten or discarded');
// Transaction IDs were introduced before the stricter profile calendar-day
// check. An interrupted restore made in that release may therefore have an
// owner ID *and* an old regex-shaped impossible date. Keeping that valid
// historical recovery marker must not strand all six sections after upgrade.
const ownedOldProfileMarkerStore=storage(second);
for(const [key,value] of crashed.map)ownedOldProfileMarkerStore.map.set(key,value);
const ownedOldCalendarMarker={...pending,before:{...pending.before,profile:oldProfile}};
ownedOldProfileMarkerStore.setItem(backup.KEYS.profile,oldProfile);
ownedOldProfileMarkerStore.setItem(backup.TRANSACTION_KEY,JSON.stringify(ownedOldCalendarMarker));
assert.equal(backup.recoverPending(ownedOldProfileMarkerStore),true,
  'an owner-bearing pre-calendar-validation marker must still recover after upgrade');
assert.equal(ownedOldProfileMarkerStore.getItem(backup.KEYS.profile),oldProfile,
  'owned legacy profile bytes must be kept unchanged during recovery');
assert.equal(ownedOldProfileMarkerStore.getItem(backup.TRANSACTION_KEY),null,
  'the successfully recovered owned historical marker must be removed');
// Before the 24th round, the journal accepted finite fractional legacy glass
// counts. Restore markers had transaction IDs well before validation tightened.
// An interrupted owned restore from that version must still roll its exact
// old bytes back; it must not invent a glass count or leave every meal/health
// write blocked by an unrecoverable transaction marker. New backups must
// continue rejecting the malformed fraction.
const oldFractionalWater=JSON.stringify({...second.journal,water:{'2026-11-28':1.5}});
assert.equal(journal.valid(JSON.parse(oldFractionalWater)),false,
  'new journal validation must reject fractions of unknown-size legacy glasses');
assert.equal(backup.validBundle({...saved,journal:JSON.parse(oldFractionalWater)}),false,
  'an imported v3 backup must never certify a fractional legacy glass as valid');
const ownedOldFractionMarkerStore=storage(second);
for(const [key,value] of crashed.map)ownedOldFractionMarkerStore.map.set(key,value);
ownedOldFractionMarkerStore.setItem(backup.TRANSACTION_KEY,JSON.stringify({...pending,
  before:{...pending.before,journal:oldFractionalWater}}));
assert.equal(backup.recoverPending(ownedOldFractionMarkerStore),true,
  'owned restore markers from before strict legacy-glass validation must recover after upgrade');
assert.equal(ownedOldFractionMarkerStore.getItem(backup.KEYS.journal),oldFractionalWater,
  'historical unknown-size water count must be restored byte-for-byte, never rounded or converted to ml');
assert.equal(ownedOldFractionMarkerStore.getItem(backup.TRANSACTION_KEY),null,
  'recovered historical restore marker must not block future personal-data writes');
const ownedDamagedFractionStore=storage(second);
for(const [key,value] of crashed.map)ownedDamagedFractionStore.map.set(key,value);
const damagedOldWater=JSON.stringify({entries:[null],water:{'2026-11-28':1.5}});
const damagedOwnedMarker=JSON.stringify({...pending,
  before:{...pending.before,journal:damagedOldWater}});
ownedDamagedFractionStore.setItem(backup.TRANSACTION_KEY,damagedOwnedMarker);
const beforeDamagedOwned=bytes(ownedDamagedFractionStore);
assert.throws(()=>backup.recoverPending(ownedDamagedFractionStore),/invalid|protect/i,
  'historical fractional water compatibility must not accept malformed meal records');
assert.deepEqual(bytes(ownedDamagedFractionStore),beforeDamagedOwned,
  'an invalid owned rollback marker must not overwrite any healthy personal section');
assert.equal(ownedDamagedFractionStore.getItem(backup.TRANSACTION_KEY),damagedOwnedMarker,
  'invalid owned marker evidence must remain intact for safe inspection');
// Transaction IDs existed before health validation started rejecting falsy
// numeric/boolean period endings. An interrupted owned marker can therefore
// be the last rollback evidence of a legitimate old open-ended period.
// Recover the original bytes, but never admit that representation in a NEW
// six-section import.
for(const formerOpenEnd of [false,0]){
  const oldPeriodRaw=JSON.stringify({records:[{id:'historical-period',start:'2026-11-20',
    end:formerOpenEnd,flow:'Orta',note:'Özel tarihsel not'}]});
  assert.equal(health.validData('period',JSON.parse(oldPeriodRaw)),false,
    'new health validation must not admit a falsy numeric/boolean end date');
  assert.equal(backup.validBundle({...saved,period:JSON.parse(oldPeriodRaw)}),false,
    'new v3 imports must not accept an obsolete period-end representation');
  const historical=storage(second);
  for(const [key,value] of crashed.map)historical.map.set(key,value);
  // The crash snapshot already rolled back its period section; emulate an
  // interrupted pre-rollback state with this transaction's new period bytes.
  historical.setItem(backup.KEYS.period,JSON.stringify(saved.period));
  historical.setItem(backup.TRANSACTION_KEY,JSON.stringify({...pending,
    before:{...pending.before,period:oldPeriodRaw}}));
  assert.equal(backup.recoverPending(historical),true,
    'an owned historical marker with a previously allowed open-ended period must recover');
  assert.equal(historical.getItem(backup.KEYS.period),oldPeriodRaw,
    'historical sensitive period bytes must be preserved exactly');
  assert.equal(historical.getItem(backup.TRANSACTION_KEY),null,
    'successful owned period recovery must retire its own marker');
}
for(const invalidOldPeriod of [
  {records:[{id:'historical-period',start:'2026-11-20',end:true,flow:'Orta',note:''}]},
  {records:[{id:'historical-period',start:'2026-11-20',end:false,flow:'Orta',note:{private:'broken'}}]}
]){
  const historical=storage(second);
  for(const [key,value] of crashed.map)historical.map.set(key,value);
  const marker=JSON.stringify({...pending,before:{...pending.before,period:JSON.stringify(invalidOldPeriod)}});
  historical.setItem(backup.TRANSACTION_KEY,marker);
  const before=bytes(historical);
  assert.throws(()=>backup.recoverPending(historical),/invalid|protect/i,
    'a damaged owned period marker must fail closed even with historical compatibility');
  assert.deepEqual(bytes(historical),before,
    'invalid historical period evidence cannot overwrite any live personal section');
  assert.equal(historical.getItem(backup.TRANSACTION_KEY),marker,
    'damaged recovery evidence must remain for diagnosis');
}
// Older versions used Number() for stored profile quantities and therefore
// accepted non-decimal string notation. Recovery may retain those old bytes,
// even though a NEW v3 restore must reject them for editable Android inputs.
const oldHexProfile=JSON.stringify({...second.profile,height:'0xB9',
  measurements:[{date:'2026-11-28',height:'0xB9',weight:'0x6C'}]});
const ownedOldHexMarkerStore=storage(second);
for(const [key,value] of crashed.map)ownedOldHexMarkerStore.map.set(key,value);
ownedOldHexMarkerStore.setItem(backup.KEYS.profile,oldHexProfile);
ownedOldHexMarkerStore.setItem(backup.TRANSACTION_KEY,JSON.stringify({...pending,
  before:{...pending.before,profile:oldHexProfile}}));
assert.equal(backup.recoverPending(ownedOldHexMarkerStore),true,
  'owned historical markers with previously accepted numeric notation remain recoverable');
assert.equal(ownedOldHexMarkerStore.getItem(backup.KEYS.profile),oldHexProfile,
  'historical non-decimal profile data is preserved byte-for-byte, not silently normalized');
// Plan date keys were also YYYY-MM-DD regex-only when transaction IDs first
// appeared. An interrupted restore from that version must roll back the old
// plan JSON byte-for-byte, even if its day was never a real calendar date.
// Newly imported v3 backups must continue to reject such a day.
const oldPlan=JSON.stringify({'2026-02-30':{version:1,
  lines:[{meal:'Kahvaltı',id:'food-a',grams:125}]}});
assert.equal(backup.validPlans(JSON.parse(oldPlan)),false,
  'a new v3 backup must not accept an impossible calendar day');
const ownedOldPlanMarkerStore=storage(second);
for(const [key,value] of crashed.map)ownedOldPlanMarkerStore.map.set(key,value);
ownedOldPlanMarkerStore.setItem(backup.KEYS.plans,JSON.stringify(first.plans));
ownedOldPlanMarkerStore.setItem(backup.TRANSACTION_KEY,JSON.stringify({...pending,
  before:{...pending.before,plans:oldPlan}}));
assert.equal(backup.recoverPending(ownedOldPlanMarkerStore),true,
  'owner-bearing pre-calendar-validation markers must recover old plan dates');
assert.equal(ownedOldPlanMarkerStore.getItem(backup.KEYS.plans),oldPlan,
  'historical plan bytes must survive rollback without normalizing the date');
assert.equal(ownedOldPlanMarkerStore.getItem(backup.TRANSACTION_KEY),null,
  'successful historical plan recovery must remove its own pending marker');
// The narrow historical allowance concerns only date shape. Out-of-range
// grams or malformed date text cannot become a way to overwrite valid plans.
for(const invalidPlan of [
  JSON.stringify({'2026-02-30':{version:1,lines:[{meal:'Kahvaltı',id:'food-a',grams:-10}]}}),
  JSON.stringify({'2026-2-30':{version:1,lines:[]}})
]){
  const damaged=storage(second);
  for(const [key,value] of crashed.map)damaged.map.set(key,value);
  damaged.setItem(backup.TRANSACTION_KEY,JSON.stringify({...pending,
    before:{...pending.before,plans:invalidPlan}}));
  const before=bytes(damaged),markerRaw=damaged.getItem(backup.TRANSACTION_KEY);
  assert.throws(()=>backup.recoverPending(damaged),/invalid|protect/i,
    'unsafe historical plan marker must be rejected before rollback');
  assert.deepEqual(bytes(damaged),before,
    'rejecting an unsafe plan marker must leave all six live sections intact');
  assert.equal(damaged.getItem(backup.TRANSACTION_KEY),markerRaw,
    'a damaged plan marker must remain available for safe diagnosis');
}
// The compatibility path is ONLY for dates that the earlier release accepted,
// not a reason to trust malformed nutrition/weight measurements or arbitrary
// nested objects in a damaged transaction marker.
const invalidOwnedStore=storage(second);
for(const [key,value] of crashed.map)invalidOwnedStore.map.set(key,value);
const invalidOldProfile=JSON.stringify({...second.profile,weight:'-10',
  measurements:[{date:'2026-02-30',height:'185',weight:'-10'}]});
invalidOwnedStore.setItem(backup.TRANSACTION_KEY,JSON.stringify({...pending,
  before:{...pending.before,profile:invalidOldProfile}}));
const invalidOwnedBefore=bytes(invalidOwnedStore),invalidOwnedMarker=invalidOwnedStore.getItem(backup.TRANSACTION_KEY);
assert.throws(()=>backup.recoverPending(invalidOwnedStore),/invalid|protect/i,
  'owned historical marker compatibility must still reject invalid profile measurements');
assert.deepEqual(bytes(invalidOwnedStore),invalidOwnedBefore,
  'malformed old profile values must not overwrite valid live records');
assert.equal(invalidOwnedStore.getItem(backup.TRANSACTION_KEY),invalidOwnedMarker,
  'invalid owned markers must remain available for safe recovery investigation');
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
// A second tab can replace the marker AFTER our restore writes its own marker.
// If the first section has concurrently changed, the old catch branch must
// never delete the second tab's crash-recovery marker.
const markerTakeover=storage(second);
const concurrentJournal=JSON.stringify(first.journal);
let ownMarkerWritten=false,markerTakeoverDone=false;
const interruptedBySecondRestore={
  getItem(key){
    if(key===backup.KEYS.journal&&ownMarkerWritten&&!markerTakeoverDone){
      markerTakeoverDone=true;
      markerTakeover.setItem(backup.TRANSACTION_KEY,foreignMarker);
      markerTakeover.setItem(journal.KEY,concurrentJournal);
    }
    return markerTakeover.getItem(key);
  },
  setItem(key,value){markerTakeover.setItem(key,value);if(key===backup.TRANSACTION_KEY)ownMarkerWritten=true;},
  removeItem:key=>markerTakeover.removeItem(key)
};
assert.throws(()=>backup.restore(interruptedBySecondRestore,saved),/changed|concurrent|restore/i,
  'a stale restore must abort when another tab takes over its pending marker');
assert.equal(markerTakeover.getItem(backup.TRANSACTION_KEY),foreignMarker,
  'aborting the first restore must NEVER delete the second restore recovery marker');
assert.equal(markerTakeover.getItem(journal.KEY),concurrentJournal,
  'the second tab\'s newly written meal must survive an interrupted restore');
// A foreign marker created after the last section write must also survive the
// successful path; otherwise the first restore falsely reports success and
// erases the second restore's recovery evidence.
const lateTakeover=storage(second);
const takeoverAfterLastWrite={
  getItem:key=>lateTakeover.getItem(key),
  setItem(key,value){
    lateTakeover.setItem(key,value);
    if(key===backup.KEYS.plans)lateTakeover.setItem(backup.TRANSACTION_KEY,foreignMarker);
  },
  removeItem:key=>lateTakeover.removeItem(key)
};
assert.throws(()=>backup.restore(takeoverAfterLastWrite,saved),/concurrent|restore|changed/i,
  'a concurrent marker takeover after writes must not be reported as success');
assert.equal(lateTakeover.getItem(backup.TRANSACTION_KEY),foreignMarker,
  'success-path marker cleanup must not delete the second tab\'s recovery marker');
// A second tab can edit an ALREADY restored section after its write but
// before the sixth section finishes. The pending marker is still ours, so a
// marker-only success check would incorrectly report a complete six-section
// restore and delete all crash-recovery evidence for the mixed snapshot.
const lateSectionEdit=storage(second);
const otherTabJournal=JSON.stringify({entries:[{id:'other-tab-late',day:'2026-11-30',
  food:'Diğer sekmenin öğünü',kcal:120}],water:{}});
const editedAfterEarlierWrite={
  getItem:key=>lateSectionEdit.getItem(key),
  setItem(key,value){
    lateSectionEdit.setItem(key,value);
    if(key===backup.KEYS.plans)lateSectionEdit.setItem(backup.KEYS.journal,otherTabJournal);
  },
  removeItem:key=>lateSectionEdit.removeItem(key)
};
assert.throws(()=>backup.restore(editedAfterEarlierWrite,saved),/changed|concurrent|rollback/i,
  'a late edit to an earlier section must not be reported as a successful complete restore');
assert.equal(lateSectionEdit.getItem(backup.KEYS.journal),otherTabJournal,
  'a failed restore must never roll back another tab\'s newer meal record');
assert.ok(lateSectionEdit.getItem(backup.TRANSACTION_KEY),
  'conflicting restore must retain its write-ahead marker for investigation');
// Marker cleanup is a storage mutation too. A newer tab can write while this
// tab removes its completed marker; the old success path never reread the six
// sections after removal and falsely announced a fully restored account.
const cleanupChanged=storage(second);
const postCleanupJournal=JSON.stringify({entries:[{id:'post-cleanup',day:'2026-11-30',
  food:'Diğer sekmenin yeni kaydı',kcal:130}],water:{}});
const cleanupChangedAdapter={
  getItem:key=>cleanupChanged.getItem(key),
  setItem:(key,value)=>cleanupChanged.setItem(key,value),
  removeItem(key){
    cleanupChanged.removeItem(key);
    if(key===backup.TRANSACTION_KEY)cleanupChanged.setItem(journal.KEY,postCleanupJournal);
  }
};
assert.throws(()=>backup.restore(cleanupChangedAdapter,saved),/changed|concurrent/i,
  'a valid newer meal during marker cleanup must not report a complete restore');
assert.equal(cleanupChanged.getItem(journal.KEY),postCleanupJournal,
  'post-cleanup journal changes belong to the other tab and must survive');
assert.equal(cleanupChanged.getItem(backup.TRANSACTION_KEY),null,
  'a completed prior marker may not be reconstructed after another tab writes');
const cleanupNewMarker=storage(second);
const cleanupNewMarkerAdapter={
  getItem:key=>cleanupNewMarker.getItem(key),
  setItem:(key,value)=>cleanupNewMarker.setItem(key,value),
  removeItem(key){
    cleanupNewMarker.removeItem(key);
    if(key===backup.TRANSACTION_KEY)cleanupNewMarker.setItem(key,foreignMarker);
  }
};
assert.throws(()=>backup.restore(cleanupNewMarkerAdapter,saved),/changed|concurrent|restore/i,
  'a second pending restore created during marker cleanup must block stale success');
assert.equal(cleanupNewMarker.getItem(backup.TRANSACTION_KEY),foreignMarker,
  'post-cleanup marker ownership must remain with the second restore');
// A 32-bit FNV checksum can collide for different, equally long valid meal
// records. The old pending-marker guard mistook the second tab's new meal for
// the in-progress restore's own write and silently rolled that newer data back.
// These names were found by a deterministic xorshift32 collision search.
const collidingMeal=food=>({entries:[{id:'meal-a',day:'2026-11-29',food,kcal:75}],water:{}});
const collisionFirst=collidingMeal('64ojl7y3s3si');
const collisionSecond=collidingMeal('1b40iisflcor');
const collisionRawA=JSON.stringify(collisionFirst),collisionRawB=JSON.stringify(collisionSecond);
const oldMarkerHash=raw=>{
  let hash=2166136261;
  for(let i=0;i<raw.length;i++)hash=Math.imul(hash^raw.charCodeAt(i),16777619);
  return raw.length+':'+(hash>>>0).toString(16);
};
assert.notEqual(collisionRawA,collisionRawB);
assert.equal(oldMarkerHash(collisionRawA),oldMarkerHash(collisionRawB),
  'fixture must represent an actual collision in the previous restore marker');
assert.equal(journal.valid(collisionFirst)&&journal.valid(collisionSecond),true);
const collisionTarget=storage(second);
let injectedCollidingMeal=false;
const collisionStore={
  getItem:key=>collisionTarget.getItem(key),
  setItem(key,value){
    collisionTarget.setItem(key,value);
    if(key===backup.KEYS.journal&&!injectedCollidingMeal){
      injectedCollidingMeal=true;
      collisionTarget.setItem(key,collisionRawB);
      throw Error('newer tab wrote a checksum-colliding meal');
    }
  },
  removeItem:key=>collisionTarget.removeItem(key)
};
assert.throws(()=>backup.restore(collisionStore,{...saved,journal:collisionFirst}),/rollback is pending/i,
  'checksum-colliding concurrent changes must block rollback, not get erased');
assert.equal(collisionTarget.getItem(backup.KEYS.journal),collisionRawB,
  'the second tab’s valid newer meal survives checksum-colliding recovery');
assert.ok(collisionTarget.getItem(backup.TRANSACTION_KEY),
  'the conflicting transaction keeps its recovery marker for a safe retry');
// A recovery started against marker A must likewise not roll back personal
// records using A and then delete a replacement marker B. Crash-recovery
// ownership is checked again after reading the marker and before mutations.
const recoveryTakeoverMap=new Map(crashed.map);
const ownPendingRaw=recoveryTakeoverMap.get(backup.TRANSACTION_KEY);
const replacingPendingRaw=JSON.stringify({...pending,transactionId:'another-tab-recovery'});
let markerReplacedDuringRecovery=false;
const recoveryTakeoverStore={
  getItem(key){
    const value=recoveryTakeoverMap.get(key)??null;
    if(key===backup.TRANSACTION_KEY&&!markerReplacedDuringRecovery){
      markerReplacedDuringRecovery=true;
      recoveryTakeoverMap.set(backup.TRANSACTION_KEY,replacingPendingRaw);
    }
    return value;
  },
  setItem:(key,value)=>recoveryTakeoverMap.set(key,String(value)),
  removeItem:key=>recoveryTakeoverMap.delete(key)
};
assert.ok(ownPendingRaw&&ownPendingRaw!==replacingPendingRaw,
  'recovery marker handoff must represent a different transaction owner');
const oldRecoveryRecords=keys().map(key=>recoveryTakeoverMap.get(key));
assert.throws(()=>backup.recoverPending(recoveryTakeoverStore),/changed|concurrent|recovery/i,
  'recovery must stop if another tab replaces its marker after the initial read');
assert.equal(recoveryTakeoverMap.get(backup.TRANSACTION_KEY),replacingPendingRaw,
  'recovery may never erase another tab\'s crash-recovery marker');
assert.deepEqual(keys().map(key=>recoveryTakeoverMap.get(key)),oldRecoveryRecords,
  'the stale recovery transaction must not roll back any newer section');
const badOwnerMarkerStore=storage(second);
badOwnerMarkerStore.setItem(backup.TRANSACTION_KEY,JSON.stringify({...pending,transactionId:0}));
assert.throws(()=>backup.recoverPending(badOwnerMarkerStore),/invalid/i,
  'a malformed transaction-owner identity must never be used for rollback');
assert.ok(badOwnerMarkerStore.getItem(backup.TRANSACTION_KEY),
  'invalid recovery markers must remain for manual diagnosis instead of erasing records');
// Older released marker-v1 records had no transaction ID. They must remain
// recoverable without a migration or data rewrite.
const legacyMarkerStore=storage(second);
for(const [key,value] of crashed.map)legacyMarkerStore.map.set(key,value);
const oldPending={...pending,next:{...pending.next}};
for(const name of Object.keys(backup.KEYS)){
  oldPending.next[name]=oldMarkerHash(JSON.stringify(saved[name]));
}
delete oldPending.transactionId;
assert.ok(Object.values(oldPending.next).every(value=>value.split(':').length===2),
  'historical recovery fixture must use real previous single-hash fingerprints');
legacyMarkerStore.setItem(backup.TRANSACTION_KEY,JSON.stringify(oldPending));
assert.equal(backup.recoverPending(legacyMarkerStore),true,
  'previously written v1 recovery markers must remain readable');
assert.deepEqual(bytes(legacyMarkerStore),crashBefore,
  'recovering an older marker restores every original record byte-for-byte');
// Pre-transactionId releases validated the six stored sections before
// preparing their write-ahead marker. A damaged *parseable* legacy marker
// must not get a free pass merely because it has an entries/records array:
// that used to replace healthy records with semantically broken JSON.
const invalidLegacySections={
  journal:{entries:[null],water:{}},
  bp:{records:[null]},
  period:{records:[null]},
  profile:{measurements:[null]},
  foods:[null],
  plans:{'2026-11-29':{version:1,lines:[null]}}
};
for(const [section,invalid] of Object.entries(invalidLegacySections)){
  const damaged=storage(second);
  for(const [key,value] of crashed.map)damaged.map.set(key,value);
  damaged.setItem(backup.TRANSACTION_KEY,JSON.stringify({...oldPending,
    before:{...oldPending.before,[section]:JSON.stringify(invalid)}}));
  const before=bytes(damaged),rawMarker=damaged.getItem(backup.TRANSACTION_KEY);
  assert.throws(()=>backup.recoverPending(damaged),/invalid|protect/i,
    'parseable but invalid legacy '+section+' must not pass rollback validation');
  assert.deepEqual(bytes(damaged),before,
    'invalid legacy '+section+' must not overwrite any currently readable section');
  assert.equal(damaged.getItem(backup.TRANSACTION_KEY),rawMarker,
    'unsafe legacy marker must be retained for diagnosis');
}
// Keep genuinely old values that past releases allowed, without rewriting
// their dates, measured water logs or open-ended-period representation.
const historicalJournalRaw=JSON.stringify({entries:[{id:'old-day',day:'2026-02-30',food:'Eski öğün',kcal:50}],
  water:{'2026-02-30':2},waterServings:{'2026-02-30':[250,500]}});
const historicalPeriodRaw=JSON.stringify({records:[{id:'old-period',start:'2026-11-20',end:false,
  flow:'Orta',note:''}]});
const historicalLegacy=storage(second);
for(const [key,value] of crashed.map)historicalLegacy.map.set(key,value);
historicalLegacy.setItem(backup.KEYS.journal,JSON.stringify(saved.journal));
historicalLegacy.setItem(backup.KEYS.period,JSON.stringify(saved.period));
historicalLegacy.setItem(backup.TRANSACTION_KEY,JSON.stringify({...oldPending,
  before:{...oldPending.before,journal:historicalJournalRaw,period:historicalPeriodRaw}}));
assert.equal(backup.recoverPending(historicalLegacy),true,
  'real old regex dates and former open-ended period values must remain recoverable');
assert.equal(historicalLegacy.getItem(backup.KEYS.journal),historicalJournalRaw,
  'historical meal/water bytes must remain unchanged');
assert.equal(historicalLegacy.getItem(backup.KEYS.period),historicalPeriodRaw,
  'historical open-ended period bytes must remain unchanged');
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
// A different tab can change a section *already checked* by reverse-order
// recovery during the very last rollback write. Its newer menu must survive,
// but the transaction must not report complete recovery and erase its marker.
const postRollbackRaceMap=new Map(crashed.map);
const latestPlan=JSON.stringify({'2026-11-30':{version:3,lines:[
  {meal:'Akşam',id:'other-tab-menu',grams:180}]}});
let postRollbackEdit=false;
const postRollbackRaceStore={
  getItem:key=>postRollbackRaceMap.get(key)??null,
  setItem(key,value){
    postRollbackRaceMap.set(key,String(value));
    if(key===backup.KEYS.journal&&!postRollbackEdit){
      postRollbackEdit=true;
      postRollbackRaceMap.set(backup.KEYS.plans,latestPlan);
    }
  },
  removeItem:key=>postRollbackRaceMap.delete(key)
};
assert.throws(()=>backup.recoverPending(postRollbackRaceStore),/changed|newer|concurrent|recovery/i,
  'recovery must recheck ALL six sections before deleting a marker after rollback');
assert.equal(postRollbackRaceMap.get(backup.KEYS.plans),latestPlan,
  'last-moment newer menu data must never be reverted');
assert.ok(postRollbackRaceMap.has(backup.TRANSACTION_KEY),
  'a mixed transaction must keep its recovery marker rather than claiming success');
// Recovery marker cleanup has the same cross-tab race as normal restore
// cleanup: another tab may save a new meal just as the old marker disappears.
// A final snapshot made only BEFORE removeItem misses this concurrent writer
// and falsely reports that all six sections equal the pre-restore values.
const recoveryCleanupMap=new Map(crashed.map);
const postCleanupMeal=JSON.stringify({entries:[{id:'recovery-cleanup-new',day:'2026-11-30',
  food:'Kurtarma sonrasında yeni öğün',kcal:145}],water:{}});
let recoveryCleanupInjected=false;
const recoveryCleanupStore={
  getItem:key=>recoveryCleanupMap.get(key)??null,
  setItem:(key,value)=>recoveryCleanupMap.set(key,String(value)),
  removeItem(key){
    recoveryCleanupMap.delete(key);
    if(key===backup.TRANSACTION_KEY&&!recoveryCleanupInjected){
      recoveryCleanupInjected=true;
      recoveryCleanupMap.set(journal.KEY,postCleanupMeal);
    }
  }
};
assert.throws(()=>backup.recoverPending(recoveryCleanupStore),/changed|newer|concurrent/i,
  'recovery must not claim a fully recovered snapshot if marker cleanup overlaps another tab write');
assert.equal(recoveryCleanupMap.get(journal.KEY),postCleanupMeal,
  'new meal written during recovery cleanup must survive untouched');
assert.equal(recoveryCleanupMap.get(backup.TRANSACTION_KEY),undefined,
  'the finished original marker must not be recreated over a newer writer');
// Web Storage adapters may persist the marker removal and THEN throw. The
// six-section rollback is already complete and its own marker truly absent;
// treating that as a pending failure invites another restore of the same old
// backup over new meals instead of reporting the verified recovery success.
const recoveryDeletedThenThrewMap=new Map(crashed.map);
let recoveryDeleteNotified=false;
const recoveryDeletedThenThrew={
  getItem:key=>recoveryDeletedThenThrewMap.get(key)??null,
  setItem:(key,value)=>recoveryDeletedThenThrewMap.set(key,String(value)),
  removeItem(key){
    recoveryDeletedThenThrewMap.delete(key);
    if(key===backup.TRANSACTION_KEY&&!recoveryDeleteNotified){
      recoveryDeleteNotified=true;
      throw Error('storage reported error after deleting the recovered marker');
    }
  }
};
assert.equal(backup.recoverPending(recoveryDeletedThenThrew),true,
  'verified six-section recovery with a deleted own marker must not falsely report pending failure');
assert.equal(recoveryDeleteNotified,true,'marker removal must actually throw after deleting its key');
assert.deepEqual(keys().map(key=>recoveryDeletedThenThrewMap.get(key)??null),crashBefore,
  'all original six-section bytes must be restored before accepting recovery success');
assert.equal(recoveryDeletedThenThrewMap.has(backup.TRANSACTION_KEY),false,
  'success requires independent readback that the pending marker is absent');
const recoveryChangedThenThrewMap=new Map(crashed.map);
const recoveryChangedThenThrew={
  getItem:key=>recoveryChangedThenThrewMap.get(key)??null,
  setItem:(key,value)=>recoveryChangedThenThrewMap.set(key,String(value)),
  removeItem(key){
    recoveryChangedThenThrewMap.delete(key);
    if(key===backup.TRANSACTION_KEY){
      recoveryChangedThenThrewMap.set(journal.KEY,postCleanupMeal);
      throw Error('marker removed as another tab saved a new meal');
    }
  }
};
assert.throws(()=>backup.recoverPending(recoveryChangedThenThrew),/changed|newer|concurrent/i,
  'post-delete throw must not hide a truly newer competing meal behind false recovery success');
assert.equal(recoveryChangedThenThrewMap.get(journal.KEY),postCleanupMeal,
  'competing meal during marker cleanup survives with exact bytes');
assert.equal(recoveryChangedThenThrewMap.has(backup.TRANSACTION_KEY),false,
  'a deleted old marker is not recreated over the second tab');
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
// A single FNV32 checksum is not a reliable identity check for recovered
// personal JSON. These two VALID and distinct journals have the exact same
// UTF-16 length and FNV1a-32 fingerprint; the strings were independently
// found by a deterministic collision search, not by guessing nutrition data.
const collisionExpected={entries:[{id:'meal',day:'2026-11-30',food:'00qmekk0'}],water:{}};
const collisionNewer={entries:[{id:'meal',day:'2026-11-30',food:'003xn5yb'}],water:{}};
const expectedCollisionRaw=JSON.stringify(collisionExpected);
const newerCollisionRaw=JSON.stringify(collisionNewer);
assert.equal(journal.valid(collisionExpected),true);
assert.equal(journal.valid(collisionNewer),true);
assert.notEqual(expectedCollisionRaw,newerCollisionRaw);
assert.equal(oldFingerprint(expectedCollisionRaw),oldFingerprint(newerCollisionRaw),
  'the test must reproduce a real equal-length 32-bit fingerprint collision');
const collisionSource=storage(second);
let collisionInjected=false;
const collisionAdapter={
  getItem:key=>collisionSource.getItem(key),
  setItem(key,value){
    if(key===backup.KEYS.journal&&!collisionInjected){
      collisionInjected=true;
      // Another tab writes a DIFFERENT valid journal after our marker was
      // created. A 32-bit hash alone mistakes it for our in-flight restore.
      collisionSource.setItem(key,newerCollisionRaw);
      throw Error('write notified after competing journal edit');
    }
    collisionSource.setItem(key,value);
  },
  removeItem:key=>collisionSource.removeItem(key)
};
assert.throws(()=>backup.restore(collisionAdapter,{...saved,journal:collisionExpected}),
  /rollback is pending|conflict|newer/i,
  'a second tab journal with a matching FNV32 must not be rolled back as our own write');
assert.equal(collisionSource.getItem(backup.KEYS.journal),newerCollisionRaw,
  'newer valid meals must survive a 32-bit recovery fingerprint collision');
assert.ok(collisionSource.getItem(backup.TRANSACTION_KEY),
  'the recovery marker must remain for safe investigation when ownership is uncertain');
const collisionMarker=JSON.parse(collisionSource.getItem(backup.TRANSACTION_KEY));
assert.match(collisionMarker.next.journal,/^\d+:[0-9a-f]{1,8}:[0-9a-f]{1,8}$/,
  'new interrupted restores must have two independent compact fingerprint guards');
const malformedFingerprint=storage(second);
malformedFingerprint.setItem(backup.TRANSACTION_KEY,JSON.stringify({...collisionMarker,
  next:{...collisionMarker.next,journal:'75:not-a-fingerprint'}}));
const priorMalformedJournal=malformedFingerprint.getItem(backup.KEYS.journal);
assert.throws(()=>backup.recoverPending(malformedFingerprint),/invalid|protect/i,
  'a damaged fingerprint must be rejected before any personal records are touched');
assert.equal(malformedFingerprint.getItem(backup.KEYS.journal),priorMalformedJournal);
console.log('PASS: v3 full-personal backup, older format migration, validation, corrupt-store protections, concurrent recovery guard and 6-section rollback.');

// Volume metadata must survive a six-section v3 backup and restore without changing mass history.
const volumeFixture=JSON.parse(JSON.stringify(first));
volumeFixture.journal.entries.push({id:'volume-entry',day:'2026-11-29',food:'Ayran 1 L (Eker)',portion:'200 ml',measuredVolumeMl:200,nutritionBasis:'per_100ml',kcal:70,protein:4,fat:4.2,carbs:4.2});
const volumeBundle=backup.capture(storage(volumeFixture));
assert(backup.validBundle(volumeBundle));
const volumeDestination=storage(second);backup.restore(volumeDestination,volumeBundle);
assert.deepEqual(journal.read(volumeDestination),volumeFixture.journal);
for(const bad of [{measuredVolumeMl:'200'},{measuredVolumeMl:0},{nutritionBasis:'per_100g'},{measuredVolumeMl:null}]){const broken=JSON.parse(JSON.stringify(volumeBundle));Object.assign(broken.journal.entries[1],bad);assert(!backup.validBundle(broken));}
console.log('PASS: v3 volume backup round trip and malformed volume rejection.');
