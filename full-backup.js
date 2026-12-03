/* Offline combined nutrition, water, health, preferences and personal food backup.
 * Versioned restore uses a local write-ahead record and never accepts partial bundles.
 */
(function(root){
  'use strict';
  const journal=root.KaloriJournal,health=root.KaloriHealthRecords;
  if(!journal||!health)throw Error('Kalori backup dependencies unavailable');
  const FORMAT='kalori_backup_v3',VERSION=3,PREVIOUS_FORMAT='kalori_backup_v2',TRANSACTION_KEY='kalori_restore_pending_v1';
  const KEYS=Object.freeze({journal:journal.KEY,bp:health.KEYS.bp,period:health.KEYS.period,
    profile:'kalori_profile_v1',foods:'kalori_food_library_v1',plans:'kalori_daily_plans_v1'});
  const entries=Object.entries(KEYS);
  const V2_FIELDS=new Set(['format','version','exportedAt','journal','bp','period']);
  const V3_FIELDS=new Set(['format','version','exportedAt',...Object.keys(KEYS)]);
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
  function unsafeJsonNumericUnderflow(raw){
    // JSON.parse silently turns a nonzero 1e-400 source number into 0.
    // Check raw private profile/foods/plans JSON before parsing it: unknown
    // historical annotations must not be exported as invented real zeroes.
    // Quoted strings and escaped quotes are never numeric JSON tokens.
    const number=/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    let quoted=false,escaped=false;
    for(let i=0;i<raw.length;i++){
      const char=raw[i];
      if(quoted){
        if(escaped)escaped=false;
        else if(char==='\\')escaped=true;
        else if(char==='"')quoted=false;
        continue;
      }
      if(char==='"'){quoted=true;continue;}
      if(char!=='-'&&(char<'0'||char>'9'))continue;
      number.lastIndex=i;
      const match=number.exec(raw);
      if(!match)continue;
      const token=match[0],significand=token.split(/[eE]/,1)[0];
      if(Number(token)===0&&/[1-9]/.test(significand))return true;
      i=number.lastIndex-1;
    }
    return false;
  }
  function unsafeJsonNumericPrecision(raw){
    // JSON.parse('9007199254740993') silently rounds an otherwise-valid
    // historical source identifier to 9007199254740992. Compare the source
    // decimal token with the shortest decimal spelling of the parsed number.
    // Normalization uses strings, never BigInt (older Android WebViews).
    const number=/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    const normalized=token=>{
      const m=/^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(token);
      if(!m)return null;
      let digits=(m[2]+(m[3]||'')).replace(/^0+/,'');
      if(!digits)return '0';
      let exponent=Number(m[4]||0)-(m[3]||'').length;
      while(digits.endsWith('0')){digits=digits.slice(0,-1);exponent++;}
      return (m[1]||'')+digits+'e'+exponent;
    };
    let quoted=false,escaped=false;
    for(let i=0;i<raw.length;i++){
      const char=raw[i];
      if(quoted){
        if(escaped)escaped=false;
        else if(char==='\\')escaped=true;
        else if(char==='"')quoted=false;
        continue;
      }
      if(char==='"'){quoted=true;continue;}
      if(char!=='-'&&(char<'0'||char>'9'))continue;
      number.lastIndex=i;
      const match=number.exec(raw);
      if(!match)continue;
      const token=match[0],value=Number(token);
      if(Number.isFinite(value)&&normalized(token)!==normalized(String(value)))return true;
      i=number.lastIndex-1;
    }
    return false;
  }
  function duplicateJsonMembers(raw){
    // JSON.parse silently keeps the LAST occurrence of a duplicated member,
    // even when its spelling differs only by a Unicode escape. That would
    // lose historical private notes/annotations during backup or recovery.
    // Scan the original bytes, tracking each object's decoded property names
    // independently; iteration also supports deeply nested legacy metadata.
    const scopes=[];
    for(let i=0;i<raw.length;i++){
      const char=raw[i];
      if(char==='"'){
        const start=i;
        while(++i<raw.length){
          if(raw[i]==='\\'){i++;continue;}
          if(raw[i]==='"')break;
        }
        const scope=scopes[scopes.length-1];
        if(scope?.kind==='object'&&scope.expectKey){
          const key=JSON.parse(raw.slice(start,i+1));
          if(scope.keys.has(key))return true;
          scope.keys.add(key);
          scope.expectKey=false;
        }
      }else if(char==='{')scopes.push({kind:'object',expectKey:true,keys:new Set()});
      else if(char==='[')scopes.push({kind:'array'});
      else if(char==='}'||char===']')scopes.pop();
      else if(char===','){
        const scope=scopes[scopes.length-1];
        if(scope?.kind==='object')scope.expectKey=true;
      }
    }
    return false;
  }
  function finiteNestedNumbers(value){
    // JSON.parse('1e400') produces Infinity; JSON.stringify would turn that
    // source number into null while claiming a complete personal backup.
    // Preserve unknown historical annotations without allowing silent loss.
    // Iteration supports deeply nested legacy metadata without stack overflow.
    const pending=[value],seen=new WeakSet();
    while(pending.length){
      const current=pending.pop();
      if(typeof current==='number'&&!Number.isFinite(current))return false;
      if(current&&typeof current==='object'&&!seen.has(current)){
        seen.add(current);
        for(const child of Object.values(current))pending.push(child);
      }
    }
    return true;
  }
  const day=v=>{
    if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
    const parsed=new Date(v+'T12:00:00Z');
    return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===v;
  };
  function validExportTimestamp(value){
    // Early v2/v3 bundles may lack this optional metadata, but an explicit
    // invalid value must not certify a damaged file for a six-section restore.
    if(value===undefined)return true;
    if(typeof value!=='string'||value.length>40)return false;
    const match=/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
    const offsetHours=match?.[6]===undefined?0:Number(match[6]);
    const offsetMinutes=match?.[7]===undefined?0:Number(match[7]);
    // Date.parse accepts offsets such as +23:59, although an actual UTC
    // time-zone offset reaches at most +14:00 east or -12:00 west. Do not
    // accept fictitious -13:00/-14:00 source metadata merely because the
    // numeric magnitude is no greater than the eastern limit. A supplied
    // source date with an impossible zone cannot certify a personal backup.
    const limit=match?.[5]==='-'?12:14;
    return !!match&&day(match[1])&&Number(match[2])<=23&&Number(match[3])<=59&&
      Number(match[4])<=59&&offsetMinutes<=59&&
      (offsetHours<limit||(offsetHours===limit&&offsetMinutes===0))&&
      Number.isFinite(Date.parse(value));
  }
  const boundedString=(v,max)=>v===undefined||(typeof v==='string'&&v.length<=max);
  const decimalQuantity=v=>typeof v==='number'||(typeof v==='string'&&
    /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim()));
  const quantity=(v,min,max)=>v===undefined||v===''||(decimalQuantity(v)&&
    Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max);
  const validFavoriteFoodIds=value=>Array.isArray(value)&&value.length<=100&&new Set(value).size===value.length&&value.every(id=>typeof id==='string'&&id.length>0&&id.length<=200);
  function validProfile(value){
    if(!record(value)||!Array.isArray(value.measurements)||value.measurements.length>365||
      !boundedString(value.nickname,40)||!boundedString(value.avoid,250)||
      (value.mode!==undefined&&!['all','tr'].includes(value.mode))||
      (value.diet!==undefined&&!['mixed','vegetarian','vegan'].includes(value.diet))||
      !quantity(value.height,40,250)||!quantity(value.weight,2,400)||
      (value.favoriteFoodIds!==undefined&&!validFavoriteFoodIds(value.favoriteFoodIds)))return false;
    return value.measurements.every(m=>record(m)&&day(m.date)&&
      quantity(m.height,40,250)&&quantity(m.weight,2,400));
  }
  function validFoods(value){
    if(!Array.isArray(value)||value.length>20000)return false;
    const ids=new Set();
    for(const item of value){
      if(!record(item)||typeof item.id!=='string'||!item.id||item.id.length>200||ids.has(item.id)||
        typeof item.name!=='string'||!item.name.trim()||item.name.length>120||
        !Number.isFinite(item.kcal)||item.kcal<0||item.kcal>1000||
        !boundedString(item.category,120)||!boundedString(item.brand,80)||!boundedString(item.store,80)||
        !boundedString(item.notes,500)||!boundedString(item.replaces,200)||!boundedString(item.deleted,200))return false;
      // Personal volume declarations are separate from verified catalogue records.
      if(item.basis==='per_100ml'&&!(item.source==='user'&&item.verification==='user_declared'&&item.id.startsWith('user-')&&!item.barcode&&!item.sourceReference&&!item.portions&&!item.quantity&&!item.replaces&&!item.deleted))return false;
      if(item.verification==='user_declared'&&item.basis!=='per_100ml'&&item.basis!=='per_100g')return false;
      for(const key of ['protein','fat','carbs'])if(item[key]!=null&&
        (!Number.isFinite(item[key])||item[key]<0||item[key]>100))return false;
      ids.add(item.id);
    }
    return true;
  }
  function validPlans(value){
    if(!record(value)||Object.keys(value).length>4000)return false;
    for(const [date,plan] of Object.entries(value)){
      if(!day(date)||!record(plan)||!Number.isSafeInteger(plan.version)||plan.version<0||
        plan.version>1000000||!Array.isArray(plan.lines)||plan.lines.length>100)return false;
      for(const line of plan.lines)if(!record(line)||!['Kahvaltı','Öğle','Akşam','Ara öğün','Atıştırmalık'].includes(line.meal)||
        typeof line.id!=='string'||!line.id||line.id.length>200||!Number.isFinite(line.grams)||
        line.grams<=0||line.grams>10000)return false;
    }
    return true;
  }
  function validBundle(value){
    if(!record(value)||!journal.valid(value.journal)||!health.validData('bp',value.bp)||
       !health.validData('period',value.period)||!validExportTimestamp(value.exportedAt)||
       !finiteNestedNumbers(value))return false;
    if(value.format===PREVIOUS_FORMAT&&value.version===2){
      // v2 defined only the nutrition/water and two health sections. A file
      // labeled v2 but explicitly carrying profile, personal foods or plans
      // is ambiguous: restoring only the three v2 keys would silently ignore
      // those supplied personal records. Fail closed rather than claiming a
      // partial import succeeded. Genuine historical v2 backups still work.
      return Object.keys(value).every(name=>V2_FIELDS.has(name));
    }
    // A v3 file with unrecognized top-level sections might contain personal
    // records belonging to a newer or damaged format. Silently restoring only
    // the six recognized sections would claim complete recovery while losing
    // the explicit extra data. Reject it without modifying the destination.
    if(Object.keys(value).some(name=>!V3_FIELDS.has(name)))return false;
    return value.format===FORMAT&&value.version===VERSION&&
      validProfile(value.profile)&&validFoods(value.foods)&&validPlans(value.plans);
  }
  function identify(value){
    if(validBundle(value))return 'combined';
    if(record(value)&&!own(value,'format')&&journal.valid(value)){
      // A historical journal-only backup has entries/water but NO bundled
      // health, profile, food or menu sections. Because journal.valid accepts
      // unknown metadata, an unlabeled damaged v2/v3 combined file otherwise
      // masquerades as a legacy journal: restore would silently ignore those
      // additional personal sections while reporting success. Fail closed.
      if(['journal','bp','period','profile','foods','plans'].some(name=>own(value,name)))
        throw Error('Ambiguous unlabeled multi-section backup; personal records protected');
      return 'legacy';
    }
    throw Error('Invalid or incomplete Kalori backup');
  }
  function snapshot(storage){
    const state={};for(const [name,key] of entries)state[name]=storage.getItem(key);
    return state;
  }
  function readPersonal(storage,name,empty,validator){
    const raw=storage.getItem(KEYS[name]);
    if(raw===null)return empty();
    if(unsafeJsonNumericUnderflow(raw)||unsafeJsonNumericPrecision(raw))
      throw Error('Stored '+name+' contains unsafe numeric precision or underflow; records protected');
    const value=JSON.parse(raw);
    if(duplicateJsonMembers(raw))throw Error('Stored '+name+' contains duplicate JSON members; records protected');
    // The core personal validators deliberately preserve unknown legacy
    // annotations. A nested 1e400 parses as Infinity and would be silently
    // discarded when restore overwrites this otherwise valid live section.
    if(!finiteNestedNumbers(value))throw Error('Stored '+name+' contains nonfinite source numbers; records protected');
    if(!validator(value))throw Error('Stored '+name+' data is invalid; existing records protected');
    return value;
  }
  function readProfileSnapshot(storage){
    if(storage.getItem(TRANSACTION_KEY)!==null)throw Error('Restore pending');
    const raw=storage.getItem(KEYS.profile);
    const value=readPersonal({getItem:()=>raw},'profile',()=>({nickname:'',mode:'all',diet:'mixed',avoid:'',height:'',weight:'',measurements:[]}),validProfile);
    if(storage.getItem(KEYS.profile)!==raw||storage.getItem(TRANSACTION_KEY)!==null)throw Error('Profile changed');
    return {raw,value};
  }
  function writeProfileSnapshot(storage,expectedRaw,value){
    const current=readProfileSnapshot(storage);
    if(current.raw!==expectedRaw||!validProfile(value)||!finiteNestedNumbers(value))throw Error('Invalid or stale profile');
    const next=JSON.stringify(value);
    if(storage.getItem(KEYS.profile)!==expectedRaw||storage.getItem(TRANSACTION_KEY)!==null)throw Error('Profile changed');
    try{storage.setItem(KEYS.profile,next)}catch(error){
      if(storage.getItem(TRANSACTION_KEY)!==null||storage.getItem(KEYS.profile)!==next)throw error;
    }
    if(storage.getItem(TRANSACTION_KEY)!==null||storage.getItem(KEYS.profile)!==next||storage.getItem(TRANSACTION_KEY)!==null)throw Error('Profile write uncertain');
    return next;
  }
  function readHealthForBackup(storage,type){
    // Health rows may contain historical nested source annotations that are
    // intentionally preserved outside the strict BP/period core fields.
    // health.read validates the core values after JSON.parse, but an unknown
    // 1e-400 source number has already become a fabricated real zero by then.
    // Refuse a "complete" export/restore instead of losing those raw bytes.
    const raw=storage.getItem(KEYS[type]);
    if(raw!==null&&(unsafeJsonNumericUnderflow(raw)||unsafeJsonNumericPrecision(raw)||duplicateJsonMembers(raw)))
      throw Error('Stored '+type+' contains unsafe numeric precision/underflow or duplicate JSON members; records protected');
    // Reuse the precise raw bytes inspected above; a second storage read
    // would reopen a cross-tab race between validation and JSON parsing.
    const value=health.read({getItem:key=>key===KEYS[type]?raw:storage.getItem(key)},type);
    if(!finiteNestedNumbers(value))throw Error('Stored '+type+' contains nonfinite source numbers; records protected');
    return value;
  }
  const same=(before,actual,keys)=>keys.every(name=>before[name]===actual[name]);
  // Compact accidental-concurrent-change guards, not cryptographic signatures.
  // Older interrupted restores contain only the original one-way FNV32;
  // preserve their exact format so their historical records remain recoverable.
  // New restores independently hash both forward and reverse character order
  // to avoid a single 32-bit collision silently discarding another tab's data.
  function fingerprint(value){
    if(value===null)return null;
    let hash=2166136261,guard=0x9e3779b9;
    for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619);
    for(let i=value.length-1;i>=0;i--)guard=Math.imul(guard^value.charCodeAt(i),2246822519);
    return value.length+':'+(hash>>>0).toString(16)+':'+(guard>>>0).toString(16);
  }
  function matchesFingerprint(value,expected){
    if(value===null||typeof expected!=='string')return false;
    const calculated=fingerprint(value);
    // Released marker-v1 files used only the first 32-bit digest. We cannot
    // reconstruct extra evidence for those interrupted historical restores.
    return expected.includes(':',expected.indexOf(':')+1)?calculated===expected:
      calculated.slice(0,calculated.lastIndexOf(':'))===expected;
  }
  function recoverableProfile(value){
    if(validProfile(value))return true;
    // Transaction ownership predates the stricter UTC calendar-day check.
    // Those older writes accepted YYYY-MM-DD-shaped dates such as Feb 30.
    // Allow only this historical date discrepancy, validating every other
    // profile field against today's schema without changing stored bytes.
    if(!record(value)||!Array.isArray(value.measurements)||
      value.measurements.some(m=>!record(m)||typeof m.date!=='string'||
        !/^\d{4}-\d{2}-\d{2}$/.test(m.date)))return false;
    // Older releases used Number() alone and accepted hexadecimal/binary/
    // octal quantity strings. They are not valid for NEW backups because
    // Android number inputs cannot edit them, but historical rollback must
    // still preserve their old raw JSON. Normalize a copy only for checking.
    const legacyNumber=v=>typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))?Number(v):v;
    const normalized={...value,height:legacyNumber(value.height),weight:legacyNumber(value.weight),
      measurements:value.measurements.map(m=>({...m,date:'2000-01-01',
        height:legacyNumber(m.height),weight:legacyNumber(m.weight)}))};
    return validProfile(normalized);
  }
  function recoverablePlans(value){
    if(validPlans(value))return true;
    // Owned restore markers also predate the real-calendar-day check on
    // saved menu keys. Only relax that historical key check during rollback;
    // each menu's version, meal IDs and gram quantities remain strictly
    // validated. Nothing here changes the old JSON we write back.
    if(!record(value)||Object.keys(value).length>4000)return false;
    return Object.entries(value).every(([date,plan])=>
      /^\d{4}-\d{2}-\d{2}$/.test(date)&&validPlans({'2000-01-01':plan}));
  }
  function recoverableLegacyJournal(value){
    if(journal.valid(value))return true;
    // Both owner-less and later owner-bearing markers predate the stricter
    // real-calendar-day and integral legacy-glass rules. Recover those old
    // journal bytes without rounding unknown-volume glasses or treating a
    // parseable but broken meal/measured-water history as valid rollback data.
    const oldDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d);
    if(!record(value)||!Array.isArray(value.entries)||value.entries.length>100000||
      !record(value.water))return false;
    const ids=new Set();
    for(const meal of value.entries){
      if(!record(meal)||typeof meal.id!=='string'||!meal.id||meal.id.length>160||
        ids.has(meal.id)||!oldDay(meal.day)||typeof meal.food!=='string'||
        !meal.food.trim()||meal.food.length>300)return false;
      ids.add(meal.id);
      for(const name of ['kcal','protein','fat','carbs'])if(meal[name]!=null&&
        (typeof meal[name]!=='number'||!Number.isFinite(meal[name])||
          meal[name]<0||meal[name]>10000))return false;
    }
    for(const [date,count] of Object.entries(value.water))if(!oldDay(date)||
      typeof count!=='number'||!Number.isFinite(count)||count<0||count>1000)return false;
    if(value.waterServings!==undefined){
      if(!record(value.waterServings)||Object.keys(value.waterServings).length>36500)return false;
      for(const [date,servings] of Object.entries(value.waterServings)){
        if(!oldDay(date)||!Array.isArray(servings)||servings.length>1000||
          !servings.every(ml=>Number.isSafeInteger(ml)&&ml>0&&ml<=5000))return false;
      }
    }
    return true;
  }
  function recoverableLegacyPeriod(value){
    if(health.validData('period',value))return true;
    // Old health records treated 0/false as an omitted end date. Normalize
    // only a temporary copy to check all the remaining historical fields.
    if(!record(value)||!Array.isArray(value.records))return false;
    return health.validData('period',{...value,records:value.records.map(row=>
      record(row)&&(row.end===false||row.end===0)?{...row,end:null}:row)});
  }
  function validStoredSection(name,raw,legacyMarker){
    // The write-ahead record is recoverable only when its old values are
    // readable as the same six sections that a normal restore may replace.
    // A damaged marker must not turn a valid live section into broken JSON.
    if(raw===null)return true;
    try{
      if(unsafeJsonNumericPrecision(raw))return false;
      const value=JSON.parse(raw);
      if(duplicateJsonMembers(raw))return false;
      // Older v1 markers predate calendar/quantity and period-end
      // strictness; preserve those historical bytes. Even a legacy marker
      // must NOT restore a parseable but invalid meal/health/personal section
      // over currently readable records.
      if(legacyMarker)return name==='journal'?recoverableLegacyJournal(value):
        name==='bp'?health.validData(name,value):
        name==='period'?recoverableLegacyPeriod(value):
        name==='profile'?recoverableProfile(value):
        name==='foods'?validFoods(value):recoverablePlans(value);
      // Transaction ownership also predates strict period-end validation:
      // older open periods could store 0/false. Only a marker rollback may
      // restore those exact bytes; new v3 bundles still reject them.
      return name==='journal'?recoverableLegacyJournal(value):
        name==='bp'?health.validData(name,value):
        name==='period'?recoverableLegacyPeriod(value):
        name==='profile'?recoverableProfile(value):
        name==='foods'?validFoods(value):recoverablePlans(value);
    }catch{return false}
  }
  function markerValid(marker){
    if(!record(marker)||marker.version!==1||!Array.isArray(marker.keys)||
       !marker.keys.length||!record(marker.before)||!record(marker.next)||
       (marker.transactionId!==undefined&&
        (typeof marker.transactionId!=='string'||!marker.transactionId||marker.transactionId.length>120)))return false;
    // Future or damaged restore markers may carry additional personal-data
    // evidence at top level. Never delete that marker after recovering only
    // the known sections; historical v1 markers use precisely these fields.
    if(Object.keys(marker).some(name=>
      !['version','transactionId','keys','before','next'].includes(name)))return false;
    const seen=new Set();
    for(const name of marker.keys){
      if(!own(KEYS,name)||seen.has(name)||!own(marker.before,name)||!own(marker.next,name))return false;
      seen.add(name);
      if(marker.before[name]!==null&&typeof marker.before[name]!=='string')return false;
      if(typeof marker.next[name]!=='string'||
        !/^(?:0|[1-9]\d*):[0-9a-f]{1,8}(?::[0-9a-f]{1,8})?$/.test(marker.next[name]))return false;
      if(!validStoredSection(name,marker.before[name],marker.transactionId===undefined))return false;
    }
    // A marker may be the ONLY surviving evidence of a future personal-data
    // section after an interrupted restore. Never discard its unlisted
    // before/next snapshots while claiming complete recovery of known keys.
    // All historic v1 markers wrote one before and next value per listed key.
    if(Object.keys(marker.before).length!==seen.size||Object.keys(marker.next).length!==seen.size)
      return false;
    return true;
  }
  function recoverPending(storage){
    const raw=storage.getItem(TRANSACTION_KEY);
    if(raw===null)return false;
    const marker=JSON.parse(raw);
    if(duplicateJsonMembers(raw))throw Error('Pending restore marker contains duplicate JSON members; data protected');
    if(!markerValid(marker))throw Error('Pending restore marker is invalid; data protected');
    if(storage.getItem(TRANSACTION_KEY)!==raw)
      throw Error('Concurrent recovery marker changed; records protected');
    // Check every key before touching any; never overwrite another tab's newer data.
    for(const name of marker.keys){
      const current=storage.getItem(KEYS[name]),old=marker.before[name];
      if(current!==old&&!matchesFingerprint(current,marker.next[name]))
        throw Error('Pending restore conflicts with newer changes');
    }
    for(const name of [...marker.keys].reverse()){
      if(storage.getItem(TRANSACTION_KEY)!==raw)
        throw Error('Concurrent recovery marker changed; records protected');
      const key=KEYS[name],old=marker.before[name],current=storage.getItem(key);
      if(current===old)continue;
      // Another tab may have updated a later key after the preflight pass.
      // Recheck it when actually applying each rollback, before any write.
      if(!matchesFingerprint(current,marker.next[name]))
        throw Error('Pending restore conflicts with newer changes');
      if(old===null)storage.removeItem(key);
      else storage.setItem(key,old); // A failed write must never delete the surviving value.
    }
    if(storage.getItem(TRANSACTION_KEY)!==raw)
      throw Error('Concurrent recovery marker changed; records protected');
    // A tab can also edit a section that this reverse-ordered loop has
    // already checked or restored. A final six-section snapshot is required
    // before claiming success and disposing of the only recovery evidence.
    for(const name of marker.keys){
      if(storage.getItem(KEYS[name])!==marker.before[name])
        throw Error('Pending restore changed during recovery; newer records protected');
    }
    if(storage.getItem(TRANSACTION_KEY)!==raw)
      throw Error('Concurrent recovery marker changed; records protected');
    try{storage.removeItem(TRANSACTION_KEY)}
    catch(error){
      // An adapter may delete our marker and then throw while notifying its
      // caller. If the marker is really gone, finish the same six-section
      // readback below before accepting recovery; otherwise preserve the
      // error and the pending/foreign recovery marker without guessing.
      if(storage.getItem(TRANSACTION_KEY)!==null)throw error;
    }
    // Storage adapters can silently fail to persist a removal. Until the
    // write-ahead marker is observably gone, recovery is still pending and
    // a caller must never treat it as completed.
    if(storage.getItem(TRANSACTION_KEY)!==null)
      throw Error('Pending restore marker cleanup did not persist; recovery remains pending');
    // A newer tab can write while the marker is being removed, after the
    // pre-cleanup snapshot was checked. Do not claim that all sections were
    // recovered if they now differ; without our marker, never risk a rollback
    // that might erase the other tab's newer personal records.
    for(const name of marker.keys){
      if(storage.getItem(KEYS[name])!==marker.before[name])
        throw Error('Pending restore changed during recovery completion; newer records protected');
    }
    if(storage.getItem(TRANSACTION_KEY)!==null)
      throw Error('Concurrent restore started during recovery completion');
    return true;
  }
  function capture(storage){
    recoverPending(storage);
    // Six separate localStorage reads are not one atomic snapshot. Abort if
    // another tab edits any section while the export is being assembled.
    const before=snapshot(storage);
    // A section can briefly change A -> B -> A between the baseline and
    // final snapshots. Reading B into the exported bundle would silently
    // mix two valid but different moments even though both snapshots equal
    // A. Validate EACH read used to build the bundle against the baseline.
    const sectionNames=new Map(entries.map(([name,key])=>[key,name]));
    const checkedStorage={getItem(key){
      const actual=storage.getItem(key),name=sectionNames.get(key);
      if(name!==undefined&&actual!==before[name])throw Error('Records changed during backup export');
      return actual;
    }};
    const data={format:FORMAT,version:VERSION,exportedAt:new Date().toISOString(),
      journal:journal.read(checkedStorage),bp:readHealthForBackup(checkedStorage,'bp'),period:readHealthForBackup(checkedStorage,'period'),
      profile:readPersonal(checkedStorage,'profile',()=>({nickname:'',mode:'all',diet:'mixed',avoid:'',height:'',weight:'',measurements:[]}),validProfile),
      foods:readPersonal(checkedStorage,'foods',()=>[],validFoods),plans:readPersonal(checkedStorage,'plans',()=>({}),validPlans)};
    if(!same(before,snapshot(storage),Object.keys(KEYS)))throw Error('Records changed during backup export');
    if(!validBundle(data))throw Error('Backup verification failed');
    // A second tab can initiate a restore after our initial recoverPending
    // check, before updating the six sections. Never export a snapshot while
    // its recovery transaction is active, even if values still compare equal.
    if(storage.getItem(TRANSACTION_KEY)!==null)
      throw Error('Concurrent restore pending; backup export aborted');
    // Bundle verification and the marker read above also take time. Another
    // tab may save a new meal after our first six-key comparison, leaving a
    // valid but already incomplete JSON export. Re-read every section at the
    // completion boundary; this is a best-effort guard, not an atomic lock.
    if(!same(before,snapshot(storage),Object.keys(KEYS)))
      throw Error('Records changed during backup export');
    if(storage.getItem(TRANSACTION_KEY)!==null)
      throw Error('Concurrent restore pending; backup export aborted');
    return data;
  }
  function restore(storage,value,expected){
    recoverPending(storage);
    const kind=identify(value),keys=kind==='legacy'?['journal']:
      value.version===2?['journal','bp','period']:Object.keys(KEYS);
    const before=snapshot(storage);
    if(expected&&!same(expected,before,keys))throw Error('Records changed since backup selection');
    // Inspect all records we will overwrite, even if incoming backup is valid.
    for(const name of keys){
      if(name==='journal')journal.read(storage);
      else if(name==='bp'||name==='period')readHealthForBackup(storage,name);
      else readPersonal(storage,name,
        name==='profile'?()=>({nickname:'',mode:'all',diet:'mixed',avoid:'',height:'',weight:'',measurements:[]}):name==='foods'?()=>[]:()=>({}),
        name==='profile'?validProfile:name==='foods'?validFoods:validPlans);
    }
    const data=kind==='legacy'?{journal:value}:value;
    const serialized={};for(const name of keys)serialized[name]=JSON.stringify(data[name]);
    // Two restores with identical source/target records otherwise produce
    // byte-identical markers, so raw equality alone cannot prove ownership.
    // This is an internal write-ahead ID; older v1 markers remain readable.
    const transactionId=root.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
    const marker={version:1,transactionId,keys,before:{},next:{}};
    for(const name of keys){marker.before[name]=before[name];marker.next[name]=fingerprint(serialized[name]);}
    // If there is no room to keep a recovery marker, refuse to touch any records.
    // A different tab may have started its restore during our snapshot or
    // validation. Its write-ahead marker belongs to that operation; never
    // replace it with ours and silently destroy its crash-recovery path.
    if(storage.getItem(TRANSACTION_KEY)!==null)
      throw Error('Concurrent restore pending; records protected');
    // Live-section validation takes six independent storage reads. A different
    // tab may save a meal after the initial snapshot but before this restore
    // has written anything. If we install a marker using that stale snapshot,
    // the first write guard then fails and recovery mistakes the newer meal
    // for an unowned change, stranding every journal write behind our marker.
    // Abort BEFORE creating a transaction when this pre-write race is visible.
    if(!same(before,snapshot(storage),keys))
      throw Error('Records changed during restore validation; records protected');
    const markerRaw=JSON.stringify(marker);
    try{storage.setItem(TRANSACTION_KEY,markerRaw)}
    catch(error){
      // A storage adapter may persist our marker BEFORE reporting failure.
      // Recover only if it still belongs to this transaction: recoverPending
      // checks all six original/next byte fingerprints and marker ownership
      // again before removing anything. A foreign marker or changed records
      // must remain intact for safe later recovery, never be overwritten.
      if(storage.getItem(TRANSACTION_KEY)===markerRaw){
        try{recoverPending(storage)}
        catch(rollback){throw Error('Restore failed and automatic rollback is pending: '+rollback.message)}
      }
      throw error;
    }
    let markerCleanupStarted=false,writeAttempted=false;
    try{
      for(const name of keys){
        // A second tab can replace our marker after the initial check. Never
        // write records on behalf of an operation whose recovery ownership
        // has changed.
        if(storage.getItem(TRANSACTION_KEY)!==markerRaw)
          throw Error('Concurrent restore took over the recovery marker');
        if(storage.getItem(KEYS[name])!==before[name])throw Error('Records changed during restore');
        // Mark an ATTEMPT before setItem: it may persist a section and then
        // throw. Only an operation that has not attempted ANY personal write
        // may safely retire a stale marker without rolling anything back.
        writeAttempted=true;
        storage.setItem(KEYS[name],serialized[name]);
      }
      if(storage.getItem(TRANSACTION_KEY)!==markerRaw)
        throw Error('Concurrent restore took over the recovery marker');
      // Earlier sections can change in another tab while later sections are
      // still being written. Do not report a complete six-section restore or
      // discard its recovery marker unless every applied value still matches.
      // Web Storage does not offer an atomic cross-key compare-and-swap.
      for(const name of keys){
        if(storage.getItem(KEYS[name])!==serialized[name])
          throw Error('Records changed after restore write');
      }
      if(storage.getItem(TRANSACTION_KEY)!==markerRaw)
        throw Error('Concurrent restore took over the recovery marker');
      markerCleanupStarted=true;
      storage.removeItem(TRANSACTION_KEY);
      // A no-op marker removal would otherwise return a false success while
      // every later write is blocked by the still-pending restore.
      if(storage.getItem(TRANSACTION_KEY)!==null)
        throw Error('Restore marker cleanup did not persist');
    }catch(error){
      // Only the owner of the marker may recover it. Even the FIRST setItem
      // can have persisted bytes before an adapter reports a write error;
      // treating a thrown call as "no writes applied" would discard the
      // marker and silently leave a mixed six-section restore behind.
      const currentMarker=storage.getItem(TRANSACTION_KEY);
      if(!writeAttempted&&currentMarker===markerRaw){
        // Another tab may have written after we installed our marker but
        // before our FIRST section write. We have touched no personal data;
        // rolling back from a stale snapshot would erase the newer record,
        // and retaining our marker would block every later write. Retire
        // only this transaction's marker, then report the stale restore.
        if(storage.getItem(TRANSACTION_KEY)!==markerRaw)
          throw Error('Concurrent restore marker changed; foreign recovery protected');
        try{storage.removeItem(TRANSACTION_KEY)}
        catch(cleanup){
          if(storage.getItem(TRANSACTION_KEY)!==null)
            throw Error('Stale restore marker cleanup is pending: '+cleanup.message);
        }
        if(storage.getItem(TRANSACTION_KEY)!==null)
          throw Error('Stale restore marker cleanup did not persist');
        throw error;
      }
      if(currentMarker!==markerRaw){
        // removeItem can DELETE our fully written marker and only then throw.
        // The operation is already committed, and a false failure would
        // invite users to restore again over newer records. Accept this very
        // narrow case only after exact six-section readback; the normal
        // post-cleanup checks below still guard concurrent writes/markers.
        if(!markerCleanupStarted||currentMarker!==null)
          throw Error('Concurrent restore marker changed; foreign recovery protected: '+error.message);
        for(const name of keys)if(storage.getItem(KEYS[name])!==serialized[name])
          throw Error('Records changed during restore marker cleanup; newer records protected');
      }else{
        try{recoverPending(storage)}
        catch(rollback){throw Error('Restore failed and automatic rollback is pending: '+rollback.message)}
        throw error;
      }
    }
    // Removing our marker does not lock out another WebView tab. Verify the
    // post-cleanup state before claiming all six sections were restored. At
    // this point our marker is already gone: preserve any newer writer's
    // records/marker and report the race without attempting unsafe rollback.
    if(storage.getItem(TRANSACTION_KEY)!==null)
      throw Error('Concurrent restore started during restore completion');
    for(const name of keys){
      if(storage.getItem(KEYS[name])!==serialized[name])
        throw Error('Records changed during restore completion');
    }
    if(storage.getItem(TRANSACTION_KEY)!==null)
      throw Error('Concurrent restore started during restore completion');
    return {kind,journal:data.journal,restoredKeys:keys.slice()};
  }
  const api=Object.freeze({FORMAT,VERSION,KEYS,TRANSACTION_KEY,validBundle,validProfile,validFoods,validPlans,identify,snapshot,capture,restore,recoverPending,readProfileSnapshot,writeProfileSnapshot});
  root.KaloriFullBackup=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
