const assert=require('node:assert/strict');
const api=require('../health-records.js');
const mem=()=>{
  const values=new Map();
  return {values,getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v)};
};
const bp=(id,extra={})=>({id,day:'2026-11-29',time:'08:40',sys:120,dia:80,pulse:70,note:'İyi',...extra});
const period=(id,extra={})=>({id,start:'2026-11-24',end:'2026-11-28',flow:'Orta',note:'',...extra});

assert.equal(api.dateOk('2024-02-29'),true);
for(const bad of ['2025-02-29','2026-13-10','2026-00-05','2026-11-31','not-a-date'])assert.equal(api.dateOk(bad),false);
assert.equal(api.periodDays('2026-11-24','2026-11-28'),5);
assert.equal(api.periodDays('2026-11-28','2026-11-24'),null);
assert.equal(api.validRecord('bp',bp('a')),true);
assert.equal(api.validRecord('bp',bp('a',{sys:70,dia:90})),false);
assert.equal(api.validRecord('bp',bp('a',{pulse:0})),false);
assert.equal(api.validRecord('bp',bp('a',{day:'2026-02-30'})),false);
assert.equal(api.validRecord('bp',bp('a',{time:'27:00'})),false);
assert.equal(api.validRecord('period',period('p')),true);
assert.equal(api.validRecord('period',period('p',{end:'2026-11-23'})),false);
assert.equal(api.validRecord('period',period('p',{end:''})),true);
// A JSON backup could contain a falsy non-date such as false or 0. Treating
// that as an intentionally open period would silently misreport the history.
for(const malformedEnd of [false,0]){
  const malformed=period('bad-open',{end:malformedEnd});
  assert.equal(api.validRecord('period',malformed),false,
    'numeric/boolean period end must not masquerade as a user-empty date');
  assert.equal(api.validData('period',{records:[malformed]}),false,
    'a corrupt backup must fail before it becomes an apparently open period');
  assert.throws(()=>api.reportHtml('period',[malformed]),/Invalid/,
    'PDF must never relabel corrupt end dates as a missing user date');
}
assert.equal(api.validRecord('period',period('old-null',{end:null})),true,'old null end remains readable');
const invalidPeriodStorage=mem();
const invalidPeriodJSON=JSON.stringify({records:[period('invalid-from-backup',{end:false})]});
invalidPeriodStorage.setItem(api.KEYS.period,invalidPeriodJSON);
assert.throws(()=>api.read(invalidPeriodStorage,'period'),/invalid/i,
  'a restored v3 period with boolean end cannot be shown as legitimate history');
assert.throws(()=>api.saveRow(invalidPeriodStorage,'period',period('new')),/invalid/i,
  'a malformed existing period must be preserved rather than overwritten by a new entry');
assert.equal(invalidPeriodStorage.getItem(api.KEYS.period),invalidPeriodJSON,
  'failed validation must leave imported bytes untouched for recovery');
assert.equal(api.validRecord('period',period('p',{flow:'Riskli'})),false);
const store=mem();
assert.equal(api.read(store,'bp').records.length,0);
// A newly generated BP/period ID can collide with an older imported record
// (or a frozen clock/random source). The create path must never silently
// interpret that as an edit and overwrite existing personal health history.
const collision=mem();
api.saveRow(collision,'bp',bp('same-id'));
const protectedBp=collision.getItem(api.KEYS.bp);
assert.throws(()=>api.createRow(collision,'bp',bp('same-id',{sys:200})),
 error=>error.code==='DUPLICATE_ID','a new BP ID collision must fail without replacing a saved measurement');
assert.equal(collision.getItem(api.KEYS.bp),protectedBp,'rejected duplicate BP leaves original JSON unchanged');
api.saveRow(collision,'period',period('same-period'));
const protectedPeriod=collision.getItem(api.KEYS.period);
assert.throws(()=>api.createRow(collision,'period',period('same-period',{start:'2026-12-11',end:'2026-12-13'})),
 error=>error.code==='DUPLICATE_ID','a new period ID collision must fail without replacing a saved cycle');
assert.equal(collision.getItem(api.KEYS.period),protectedPeriod,'rejected period collision leaves original JSON unchanged');
assert.equal(api.createRow(collision,'bp',bp('new-safe-id')).records.length,2,'distinct new health ID must save normally');
api.saveRow(store,'bp',bp('a'));
api.saveRow(store,'bp',bp('b',{pulse:null}));
api.saveRow(store,'bp',bp('a',{sys:124}));
assert.equal(api.read(store,'bp').records.length,2,'update replaces instead of duplicating');
assert.equal(api.read(store,'bp').records[0].sys,124);
api.saveRow(store,'period',period('one'));
assert.equal(api.read(store,'period').records.length,1,'health categories are independent');
assert.throws(()=>api.saveRow(store,'period',period('overlap',{start:'2026-11-28',end:'2026-12-01'})),
  error=>error.code==='PERIOD_OVERLAP','inclusive period dates must never overlap');
assert.throws(()=>api.saveRow(store,'period',period('within',{start:'2026-11-25',end:'2026-11-26'})),
  error=>error.code==='PERIOD_OVERLAP','a period wholly inside another is a duplicate');
assert.equal(api.read(store,'period').records.length,1,'conflicting saves do not touch old data');
api.saveRow(store,'period',period('two',{start:'2026-12-01',end:'2026-12-04'}));
assert.equal(api.read(store,'period').records.length,2,'distinct cycles remain allowed');
assert.throws(()=>api.saveRow(store,'period',period('one',{start:'2026-11-26',end:'2026-12-02'})),
  error=>error.code==='PERIOD_OVERLAP','editing must not create an overlap');
api.saveRow(store,'period',period('one',{start:'2026-11-22',end:'2026-11-25'}));
assert.equal(api.read(store,'period').records[0].start,'2026-11-22','non-conflicting edit persists');
api.saveRow(store,'period',period('open',{start:'2027-01-05',end:''}));
api.saveRow(store,'period',period('later',{start:'2027-02-05',end:'2027-02-09'}));
assert.equal(api.read(store,'period').records.length,4,'missing end cannot block all later cycles');
assert.throws(()=>api.saveRow(store,'period',period('same-open-day',{start:'2027-01-05',end:''})),
  error=>error.code==='PERIOD_OVERLAP','open start day still cannot be repeated');

const historic=mem();
historic.setItem(api.KEYS.period,JSON.stringify({records:[period('legacy-1'),period('legacy-2',{start:'2026-11-25',end:'2026-11-26'})]}));
assert.equal(api.read(historic,'period').records.length,2,'older overlapping data stays readable and exportable');
const editBase=bp('edit');
api.saveRow(store,'bp',editBase);
api.saveRow(store,'bp',bp('edit',{sys:125}));
assert.throws(()=>api.saveRow(store,'bp',bp('edit',{sys:130}),editBase),
  error=>error.code==='STALE_EDIT','older editor cannot overwrite a more recent edit');
assert.equal(api.read(store,'bp').records.find(r=>r.id==='edit').sys,125);
const fresh=api.read(store,'bp').records.find(r=>r.id==='edit');
api.saveRow(store,'bp',bp('edit',{sys:130}),fresh);
assert.equal(api.read(store,'bp').records.find(r=>r.id==='edit').sys,130);
assert.throws(()=>api.removeRow(store,'bp','edit',fresh),
  error=>error.code==='STALE_EDIT','a stale row delete must not erase a newer measurement');
assert.equal(api.read(store,'bp').records.find(r=>r.id==='edit').sys,130);
api.removeRow(store,'bp','edit');
assert.throws(()=>api.saveRow(store,'bp',bp('edit',{sys:135}),fresh),
  error=>error.code==='STALE_EDIT','deleted measurements cannot be resurrected by another open tab');
assert.equal(api.read(store,'bp').records.some(r=>r.id==='edit'),false);
api.removeRow(store,'bp','a');
assert.deepEqual(api.read(store,'bp').records.map(x=>x.id),['b']);

// Historical v1/v3 imports can carry additional JSON metadata. The form
// edits only known measurements; a fresh parse must compare nested metadata
// by value, and saving must not silently discard unknown legacy fields.
const legacyHealth=mem();
const oldMeta={source:{device:'legacy-watch',tags:['manual','archived']},rev:3};
const legacyRow={...bp('legacy-with-meta'),metadata:oldMeta};
legacyHealth.setItem(api.KEYS.bp,JSON.stringify({records:[legacyRow]}));
const shownLegacy=api.read(legacyHealth,'bp').records[0];
const oldBaseline={...shownLegacy}; // The UI makes a shallow clone on edit.
api.saveRow(legacyHealth,'bp',bp('legacy-with-meta',{sys:126}),oldBaseline);
const updatedLegacy=api.read(legacyHealth,'bp').records[0];
assert.equal(updatedLegacy.sys,126,'a real edit of a historical BP row is saved');
assert.deepEqual(updatedLegacy.metadata,oldMeta,'legacy nested metadata survives the known-fields form');
// If another tab truly updates nested metadata, the old editor must still
// fail closed even when the visible BP fields have not changed.
const otherLegacy={...updatedLegacy,metadata:{...oldMeta,rev:4}};
legacyHealth.setItem(api.KEYS.bp,JSON.stringify({records:[otherLegacy]}));
assert.throws(()=>api.saveRow(legacyHealth,'bp',bp('legacy-with-meta',{sys:127}),{...updatedLegacy}),
 error=>error.code==='STALE_EDIT','changed legacy nested metadata is not overwritten by an older tab');
assert.equal(api.read(legacyHealth,'bp').records[0].metadata.rev,4);
const legacyPeriodStore=mem();
const historicPeriod={...period('legacy-period'),extras:{oldCalendar:{source:'imported',flags:[1,2]}}};
legacyPeriodStore.setItem(api.KEYS.period,JSON.stringify({records:[historicPeriod]}));
const periodBaseline={...api.read(legacyPeriodStore,'period').records[0]};
api.saveRow(legacyPeriodStore,'period',period('legacy-period',{flow:'Hafif'}),periodBaseline);
assert.equal(api.read(legacyPeriodStore,'period').records[0].flow,'Hafif');
assert.deepEqual(api.read(legacyPeriodStore,'period').records[0].extras,historicPeriod.extras,
 'editing a legacy menstrual entry preserves nested imported metadata');
// Existing JSON health journals can carry source/import annotations that the
// currently understood schema deliberately accepts. Adding, editing or
// deleting one measurement must not silently discard those older fields.
const annotated=mem();
const originalAnnotations={importOrigin:'legacy-device',clinicalNote:'Own measurement history'};
const originalRowAnnotation={device:'manual-cuff',units:'mmHg'};
annotated.setItem(api.KEYS.bp,JSON.stringify({
  records:[{...bp('historic'),measurementSource:originalRowAnnotation}],
  annotations:originalAnnotations
}));
assert.equal(api.validData('bp',api.read(annotated,'bp')),true,
  'the existing health validator accepts extension fields');
api.createRow(annotated,'bp',bp('new-without-annotation'));
assert.deepEqual(api.read(annotated,'bp').annotations,originalAnnotations,
  'creating a BP entry must not strip accepted journal-level source annotations');
const baselineAnnotated=api.read(annotated,'bp').records[0];
api.saveRow(annotated,'bp',bp('historic',{sys:126}),baselineAnnotated);
assert.deepEqual(api.read(annotated,'bp').records[0].measurementSource,originalRowAnnotation,
  'editing a BP number must preserve existing per-measurement source annotations');
api.removeRow(annotated,'bp','new-without-annotation');
assert.deepEqual(api.read(annotated,'bp').annotations,originalAnnotations,
  'deleting a different measurement must not remove unrelated accepted annotations');
const staleAnnotated=baselineAnnotated;
api.saveRow(annotated,'bp',bp('historic',{sys:127,measurementSource:{device:'different-cuff'}}),
  api.read(annotated,'bp').records[0]);
assert.throws(()=>api.saveRow(annotated,'bp',bp('historic',{sys:128}),staleAnnotated),
  error=>error.code==='STALE_EDIT',
  'deeply compared source metadata must still detect a genuine concurrent edit');
const annotatedPeriod=mem();
annotatedPeriod.setItem(api.KEYS.period,JSON.stringify({
  records:[{...period('historic-period'),importDetails:{source:'personal-calendar'}}],
  sourceLabel:'Personal calendar export'
}));
api.saveRow(annotatedPeriod,'period',period('historic-period',{end:undefined}),
  api.read(annotatedPeriod,'period').records[0]);
const adjustedPeriod=api.read(annotatedPeriod,'period');
assert.equal(adjustedPeriod.records[0].end,undefined,
  'preserving unknown fields must not restore a previously removed known period end');
assert.deepEqual(adjustedPeriod.records[0].importDetails,{source:'personal-calendar'},
  'period source annotation must survive an edit');
assert.equal(adjustedPeriod.sourceLabel,'Personal calendar export',
  'period journal-level annotations must survive an edit');

// A historical JSON record can legitimately contain an own "__proto__"
// source annotation. The UI edits only core fields, while JS assignment to
// result['__proto__'] invokes the inherited setter instead of storing that
// older field. No health edit may silently discard it or mutate a prototype.
for(const [kind,oldRow,newRow] of [
  ['bp',JSON.parse('{"id":"special-bp","day":"2026-11-29","time":"08:40","sys":120,"dia":80,"pulse":70,"note":"old","__proto__":{"device":"old-cuff"}}'),bp('special-bp',{sys:127})],
  ['period',JSON.parse('{"id":"special-period","start":"2026-11-24","end":"2026-11-28","flow":"Orta","note":"old","__proto__":{"calendar":"old-phone"}}'),period('special-period',{flow:'Hafif'})]
]){
  const special=mem();
  const original=JSON.stringify({records:[oldRow]});
  special.setItem(api.KEYS[kind],original);
  assert.equal(api.validRecord(kind,oldRow),true,'historical metadata must be valid for '+kind);
  const baseline=api.read(special,kind).records[0];
  api.saveRow(special,kind,newRow,baseline);
  const updated=api.read(special,kind).records[0];
  assert.equal(Object.hasOwn(updated,'__proto__'),true,
    'editing '+kind+' must preserve own historical __proto__ JSON metadata');
  assert.deepEqual(Object.getOwnPropertyDescriptor(updated,'__proto__').value,
    Object.getOwnPropertyDescriptor(oldRow,'__proto__').value,
    'editing '+kind+' must retain the original special-name source metadata');
  assert.equal(Object.getPrototypeOf(updated),Object.prototype,
    'special-name source metadata must not change a parsed health record prototype');
}

// A legacy health export may carry deeply nested source provenance. The
// stored JSON and the v3 validator accept it, so editing an unrelated blood
// pressure value must not crash while comparing the unchanged annotation.
const deepHealth=mem();
let oldSource={device:'personal cuff'};
for(let depth=0;depth<3000;depth++)oldSource={detail:oldSource};
const deepRow={...bp('nested-legacy'),sourceMetadata:oldSource};
deepHealth.setItem(api.KEYS.bp,JSON.stringify({records:[deepRow]}));
assert.equal(api.validData('bp',api.read(deepHealth,'bp')),true,
  'valid historical nested metadata must remain readable');
const deepBaseline=api.read(deepHealth,'bp').records[0];
assert.doesNotThrow(()=>api.saveRow(deepHealth,'bp',bp('nested-legacy',{sys:126}),deepBaseline),
  'editing an old measurement must not overflow the call stack comparing valid annotations');
assert.equal(JSON.stringify(api.read(deepHealth,'bp').records[0].sourceMetadata),JSON.stringify(oldSource),
  'deep but valid source metadata must survive a BP edit');
const oldDeepBaseline=api.read(deepHealth,'bp').records[0];
const changedDeepJournal=JSON.parse(deepHealth.getItem(api.KEYS.bp));
let changedSource=changedDeepJournal.records[0].sourceMetadata;
for(let depth=0;depth<3000;depth++)changedSource=changedSource.detail;
changedSource.device='new provenance in another tab';
deepHealth.setItem(api.KEYS.bp,JSON.stringify(changedDeepJournal));
assert.throws(()=>api.saveRow(deepHealth,'bp',bp('nested-legacy',{sys:127}),oldDeepBaseline),
  error=>error.code==='STALE_EDIT',
  'iterative comparison must still reject concurrent edits in deeply nested provenance');

// A second Android/PWA tab can write between our first read and the final
// localStorage.setItem. The write must not erase that newer, distinct entry
// or skip its period-overlap validation just because the first read was old.
const race=(kind,oldRows,newRows)=>{
  let raw=JSON.stringify({records:oldRows}),injected=false,writes=0;
  const newRaw=JSON.stringify({records:newRows});
  return {
    getItem(key){
      if(key==='kalori_restore_pending_v1'&&!injected){injected=true;raw=newRaw;return null;}
      return key===api.KEYS[kind]?raw:null;
    },
    setItem(key,value){assert.equal(key,api.KEYS[kind]);writes++;raw=value;},
    snapshot:()=>raw,writes:()=>writes,expected:newRaw
  };
};
const newBp=bp('other-tab',{sys:130});
const racedAdd=race('bp',[bp('existing')],[bp('existing'),newBp]);
assert.throws(()=>api.saveRow(racedAdd,'bp',bp('my-new-row')),
  error=>error.code==='STALE_EDIT','new BP entry must not overwrite another tab added after the initial read');
assert.equal(racedAdd.snapshot(),racedAdd.expected,'newer BP record must survive byte-for-byte');
assert.equal(racedAdd.writes(),0,'a stale BP write must not call setItem');
const racedDelete=race('bp',[bp('existing')],[bp('existing'),newBp]);
assert.throws(()=>api.removeRow(racedDelete,'bp','existing',bp('existing')),
  error=>error.code==='STALE_EDIT','a BP delete must not erase a concurrent BP addition');
assert.equal(racedDelete.snapshot(),racedDelete.expected,'concurrent BP rows must survive failed deletion');
const oldPeriod=[period('existing')],newPeriod=[...oldPeriod,period('other-tab',{start:'2026-12-02',end:'2026-12-05'})];
const racedPeriod=race('period',oldPeriod,newPeriod);
assert.throws(()=>api.saveRow(racedPeriod,'period',period('my-overlap',{start:'2026-12-03',end:'2026-12-06'})),
  error=>error.code==='STALE_EDIT','new period must not replace another tab cycle added after overlap validation');
assert.equal(racedPeriod.snapshot(),racedPeriod.expected,'concurrent menstrual periods remain exact');

// A restore or another tab may intervene *inside* setItem after the final
// prewrite check. Do not acknowledge an entry as saved when the stored bytes
// were already replaced; never roll back that other writer's personal data.
const postWriteOverride=(()=>{
  let raw=null,writes=0;
  const otherRaw=JSON.stringify({records:[bp('other-tab-survives',{sys:142})]});
  return {
    getItem:key=>key===api.KEYS.bp?raw:null,
    setItem(key,value){
      assert.equal(key,api.KEYS.bp);
      writes++;
      raw=value;
      raw=otherRaw;
    },
    snapshot:()=>raw,writes:()=>writes,otherRaw
  };
})();
assert.throws(()=>api.createRow(postWriteOverride,'bp',bp('my-interrupted-bp')),
  error=>error.code==='STALE_EDIT',
  'health writer must not report successful BP save if another tab replaces the bytes during setItem');
assert.equal(postWriteOverride.snapshot(),postWriteOverride.otherRaw,
  'a concurrent health writer must remain byte-exact; no unsafe rollback');
assert.equal(postWriteOverride.writes(),1,'interrupted BP write is attempted exactly once');

// Web Storage implementations can throw after committing the requested
// bytes. Treating that as a failed edit makes the user retry with a new ID,
// duplicating the BP measurement or period despite the original save.
for(const [kind,row] of [['bp',bp('committed-bp')],['period',period('committed-period')]]){
  const afterCommit=(()=>{
    const values=new Map();let interrupted=false;
    return {
      getItem:key=>values.has(key)?values.get(key):null,
      setItem(key,value){
        values.set(key,value);
        if(key===api.KEYS[kind]&&!interrupted){interrupted=true;throw Error('Storage exception after physical write');}
      }
    };
  })();
  assert.doesNotThrow(()=>api.createRow(afterCommit,kind,row),
    `a fully committed ${kind} save with post-write exception must not appear failed`);
  assert.deepEqual(api.read(afterCommit,kind).records,[row],
    `post-write exception must preserve exactly one ${kind} measurement`);
}
const foreignAfterThrow=(()=>{
  let raw=null;
  const foreign=JSON.stringify({records:[bp('concurrent-bp',{sys:145})]});
  return {
    getItem:key=>key===api.KEYS.bp?raw:null,
    setItem(key,value){raw=value;raw=foreign;throw Error('Interrupted storage write');},
    snapshot:()=>raw,foreign
  };
})();
assert.throws(()=>api.createRow(foreignAfterThrow,'bp',bp('not-acknowledged')),
  error=>error.code==='STALE_EDIT',
  'a post-write exception must not declare success when another tab actually owns the stored bytes');
assert.equal(foreignAfterThrow.snapshot(),foreignAfterThrow.foreign,
  'foreign BP journal bytes cannot be rolled back after a failed write');

const interruptedRestore=(()=>{
  const values=new Map();
  return {
    getItem:key=>values.has(key)?values.get(key):null,
    setItem(key,value){
      values.set(key,value);
      if(key===api.KEYS.period)values.set('kalori_restore_pending_v1','{\"phase\":\"restoring\"}');
    },
    get:key=>values.get(key)
  };
})();
assert.throws(()=>api.createRow(interruptedRestore,'period',period('my-interrupted-period')),
  /restore pending/i,
  'a combined restore started during period setItem must not be acknowledged as a committed user entry');
assert.ok(interruptedRestore.get('kalori_restore_pending_v1'),
  'a health write must never erase a newly started combined restore marker');

const badStorage=mem();
badStorage.setItem(api.KEYS.bp,'{"records":[{"id":"damaged"}]}');
assert.throws(()=>api.read(badStorage,'bp'),/invalid/i);
const before=badStorage.getItem(api.KEYS.bp);
assert.throws(()=>api.saveRow(badStorage,'bp',bp('new')),/invalid/i);
assert.equal(badStorage.getItem(api.KEYS.bp),before,'corrupt records are never silently overwritten');
const quota={getItem:()=>null,setItem:()=>{throw Error('Quota exceeded');}};
assert.throws(()=>api.saveRow(quota,'bp',bp('new')),/Quota/);

const nasty='<script>alert(1)</script> & "sensitive"';
const html=api.reportHtml('bp',[bp('a',{note:nasty}),bp('b',{day:'2026-11-27'})]);
assert.match(html,/<title>Tansiyon kayıtlarım<\/title>/);
assert.match(html,/120/);
assert.match(html,/Toplam 2 kayıt/);
assert.doesNotMatch(html,/<script>/);
assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp;/);
const pdfPeriod=api.reportHtml('period',[period('p',{end:'',note:nasty})]);
assert.match(pdfPeriod,/Bitiş kaydedilmedi/);
assert.match(pdfPeriod,/Adet takvimi kayıtlarım/);
assert.doesNotMatch(pdfPeriod,/<script>/);
assert.throws(()=>api.reportHtml('period',[{invalid:1}]),/Invalid/);
console.log('PASS: health journal validation, nonoverlapping periods, stale-edit protection, independent persistence, escaped print reports.');
