/* Shared journal structure and atomic storage. Browser global + CommonJS for offline tests. */
(function(root){
  'use strict';
  const KEY='kalori_journal_v1';
  function calendarDay(day){
    if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
    const date=new Date(day+'T12:00:00Z');
    return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===day;
  }
  function unsafeJsonNumericUnderflow(raw){
    // JSON.parse silently turns nonzero source measurements such as 1e-400
    // into 0. Inspect the raw JSON number token before parsing it; otherwise
    // migration/read can certify a fabricated *real zero* in private history.
    // Large literal integers may also round to an entirely different ID:
    // 9007199254740993 becomes 9007199254740992. Preserve the old source
    // instead of certifying that changed private provenance as recovered.
    // Quoted text (including escaped quotes) is never a numeric JSON token.
    // Compare the exact base-ten meaning of the source spelling to the
    // shortest decimal spelling of JSON.parse's Number. Neither spelling is
    // expanded (1e308 remains small), and BigInt is not required by old
    // Android WebViews. Only values actually rounded during parse differ.
    function decimalValue(token){
      const parts=/^(-?)(?:0|([1-9]\d*))(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(token);
      if(!parts)return null;
      const whole=parts[2]||'0',fraction=parts[3]||'';
      const significant=(whole+fraction).replace(/^0+/,'');
      if(!significant)return '0'; // Negative zero is still exactly zero.
      const trimmed=significant.replace(/0+$/,'');
      const exponent=Number(parts[4]||0)-fraction.length+significant.length-trimmed.length;
      return (parts[1]||'')+trimmed+'@'+String(exponent);
    }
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
      if(Number.isFinite(Number(token))&&
        decimalValue(token)!==decimalValue(String(Number(token))))return true;
      i=number.lastIndex-1;
    }
    return false;
  }
  function duplicateJsonMembers(raw){
    // JSON.parse silently keeps the LAST occurrence of a repeated member
    // name. A malformed old source could therefore lose a water entry or
    // nested private note while still passing every parsed-data validator.
    // Scan valid raw JSON iteratively and compare decoded names per object;
    // JSON string escapes and names in separate objects remain unambiguous.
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
          scope.keys.add(key);scope.expectKey=false;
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
    // JSON.parse accepts 1e400 as Infinity, but JSON.stringify silently
    // replaces it with null. Unknown legacy meal provenance and private
    // journal metadata must survive migration/write without that data loss.
    // Walk iteratively so historical deeply nested JSON does not overflow
    // the call stack; shared object references do not require rechecking.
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
  function valid(data){
    if(!data||typeof data!=='object'||Array.isArray(data)||!Array.isArray(data.entries)||!data.water||typeof data.water!=='object'||Array.isArray(data.water))return false;
    if(data.entries.length>100000)return false;
    const ids=new Set();
    for(const e of data.entries){
      if(!e||typeof e!=='object'||Array.isArray(e)||typeof e.id!=='string'||!e.id||e.id.length>160||ids.has(e.id)||!calendarDay(e.day)||typeof e.food!=='string'||!e.food.trim()||e.food.length>300)return false;
      ids.add(e.id);
      // New explicit volume metadata is optional for older journal snapshots.
      if(e.measuredVolumeMl!==undefined||e.nutritionBasis==='per_100ml'){if(e.nutritionBasis!=='per_100ml'||typeof e.measuredVolumeMl!=='number'||!Number.isFinite(e.measuredVolumeMl)||e.measuredVolumeMl<0.1||e.measuredVolumeMl>10000)return false;}
      for(const k of ['kcal','protein','fat','carbs'])if(e[k]!=null&&(typeof e[k]!=='number'||!Number.isFinite(e[k])||e[k]<0||e[k]>10000))return false;
    }
    // Historical water values are counts of individual button presses.
    // Fractions are malformed source history, not ml; never accept or round
    // them into invented whole glasses during restore or Android migration.
    for(const [day,v] of Object.entries(data.water))if(!calendarDay(day)||!Number.isSafeInteger(v)||v<0||v>1000)return false;
    // Legacy "water" values are glass counts of unknown size. New measured
    // servings stay separate; never silently convert historical glasses to ml.
    if(data.waterServings!==undefined){
      if(!data.waterServings||typeof data.waterServings!=='object'||Array.isArray(data.waterServings)||Object.keys(data.waterServings).length>36500)return false;
      for(const [day,servings] of Object.entries(data.waterServings)){
        if(!calendarDay(day)||!Array.isArray(servings)||servings.length>1000||
          !servings.every(v=>Number.isSafeInteger(v)&&v>0&&v<=5000))return false;
      }
    }
    return finiteNestedNumbers(data);
  }
  function read(storage){
    // The home screen recovers v3 transactions first, but history and meal
    // screens also call this shared reader directly. Never expose a journal
    // section that may be only one of six partially restored private sections.
    if(storage.getItem('kalori_restore_pending_v1')!==null)
      throw Error('Combined restore pending; journal snapshot protected');
    const raw=storage.getItem(KEY);
    if(raw!==null&&unsafeJsonNumericUnderflow(raw))throw Error('Journal unsafe numeric precision or underflow');
    const value=raw===null?{entries:[],water:{}}:JSON.parse(raw);
    if(raw!==null&&duplicateJsonMembers(raw))throw Error('Journal duplicate JSON member; raw source protected');
    if(!valid(value))throw Error('Journal invalid');
    if(storage.getItem('kalori_restore_pending_v1')!==null)
      throw Error('Combined restore pending; journal snapshot protected');
    return value;
  }
  function write(storage,value){
    if(!valid(value))throw Error('Journal invalid');
    if(storage.getItem('kalori_restore_pending_v1')!=null)throw Error('Combined restore pending; open the home screen to recover before writing');
    const expected=JSON.stringify(value);
    let writeFailed=false,writeError;
    try{storage.setItem(KEY,expected)}catch(error){writeFailed=true;writeError=error}
    // Web Storage has no atomic compare-and-swap: another tab (or a restore)
    // can replace the snapshot before this call returns. Report uncertainty
    // without undoing a newer writer's private journal data. A provider can
    // commit exact bytes before throwing; recheck once even in that case so
    // callers don't accidentally retry and duplicate saved meal/water events.
    if(storage.getItem('kalori_restore_pending_v1')!=null||storage.getItem(KEY)!==expected||
       storage.getItem('kalori_restore_pending_v1')!=null){
      if(writeFailed)throw writeError;
      throw Error('STALE_ACTION');
    }
    return value;
  }
  function add(data,entry){return {...data,entries:[...data.entries,entry]}}
  function remove(data,id){return {...data,entries:data.entries.filter(e=>e.id!==id)}}
  function water(data,day,delta){const count=data.water[day]||0;return {...data,water:{...data.water,[day]:Math.min(1000,Math.max(0,count+delta))}}}
  function waterSummary(data,day){return {ml:(data.waterServings?.[day]||[]).reduce((total,ml)=>total+ml,0),legacyGlasses:data.water[day]||0}}
  function waterWeek(data,selectedDay){
    if(!calendarDay(selectedDay))return null;
    const date=new Date(selectedDay+'T12:00:00Z');
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==selectedDay)return null;
    date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
    const days=[];
    for(let i=0;i<7;i++){
      const current=new Date(date.getTime());current.setUTCDate(date.getUTCDate()+i);
      const day=current.toISOString().slice(0,10);
      days.push({day,...waterSummary(data,day)});
    }
    return {start:days[0].day,end:days[6].day,days,
      mlTotal:days.reduce((sum,d)=>sum+d.ml,0),legacyGlassesTotal:days.reduce((sum,d)=>sum+d.legacyGlasses,0)};
  }
  function addWaterMl(data,day,ml){
    if(!calendarDay(day)||!Number.isSafeInteger(ml)||ml<=0||ml>5000)throw Error('Invalid water amount or day');
    const servings=data.waterServings?.[day]||[];
    if(servings.length>=1000)throw Error('Invalid water log length');
    return {...data,waterServings:{...(data.waterServings||{}),[day]:[...servings,ml]}};
  }
  function undoWater(data,day){
    const servings=data.waterServings?.[day];
    if(servings?.length){const next={...data.waterServings};if(servings.length===1)delete next[day];else next[day]=servings.slice(0,-1);return {...data,waterServings:next}}
    return water(data,day,-1);
  }
  // Optional cross-tab API. Never claim synchronization without a real lock manager.
  // Legacy read/write remain unchanged until all screen mutations are migrated.
  async function lockedUpdate(storage,locks,change){
    if(!locks||typeof locks.request!=='function')throw Error('Journal cross-tab lock unavailable');
    if(typeof change!=='function')throw TypeError('change must be a function');
    return locks.request('kalori_journal_v1_write',{mode:'exclusive'},()=>{
      // Older screens still use unlocked Web Storage writes. A Web Lock only
      // serializes its participating callers, so reject any snapshot replaced
      // while reading or transforming rather than erase the older tab's meal.
      const beforeRaw=storage.getItem(KEY);
      const before=read(storage);
      if(storage.getItem(KEY)!==beforeRaw)throw Error('STALE_ACTION');
      const next=change(before);
      if(next&&typeof next.then==='function')throw TypeError('Async transform cannot run in localStorage transaction');
      if(storage.getItem(KEY)!==beforeRaw)throw Error('STALE_ACTION');
      write(storage,next);
      return next;
    });
  }
  async function lockedRestore(storage,locks,backup,expectedRaw){
    if(!valid(backup))throw Error('Invalid journal backup');
    if(!locks||typeof locks.request!=='function')throw Error('Journal cross-tab lock unavailable');
    return locks.request('kalori_journal_v1_write',{mode:'exclusive'},()=>{
      const actual=storage.getItem(KEY);
      if(actual!==expectedRaw)throw Error('Journal changed before restore');
      if(actual!==null)read(storage); // Do not overwrite an unreadable journal.
      // Even validation can race a legacy unlocked writer; keep their raw
      // records untouched if the checked restore baseline has disappeared.
      if(storage.getItem(KEY)!==actual)throw Error('Journal changed before restore');
      write(storage,backup);
      return backup;
    });
  }
  // Android 0.1.0 used file:// pages. Those pages may each have different storage
  // origins. Merge valid copies without overwriting new-origin records.
  // A JSON record's object key order is not part of its meaning, including
  // nested provenance. Distinguish arrays from objects and preserve array
  // order so real edits are retained, while reserialized duplicates do not
  // become additional historical meals or personal foods.
  function legacyRevision(value){
    // JSON.parse accepts nesting that a recursive mapper cannot walk without
    // RangeError. Keep this migration comparison iterative: old copies can be
    // deeply nested yet valid, and their original bytes must never be lost.
    const parts=[],pending=[{value}];
    while(pending.length){
      const step=pending.pop();
      if(Object.prototype.hasOwnProperty.call(step,'token')){
        parts.push(step.token);continue;
      }
      const current=step.value;
      if(current&&typeof current==='object'){
        const isArray=Array.isArray(current);
        parts.push(isArray?'[':'{');
        pending.push({token:isArray?']':'}'});
        if(isArray){
          for(let i=current.length-1;i>=0;i--){
            pending.push({value:current[i]});
            if(i>0)pending.push({token:','});
          }
        }else{
          const keys=Object.keys(current).sort();
          for(let i=keys.length-1;i>=0;i--){
            pending.push({value:current[keys[i]]});
            pending.push({token:':'});
            pending.push({token:JSON.stringify(keys[i])});
            if(i>0)pending.push({token:','});
          }
        }
      }else parts.push(JSON.stringify(current));
    }
    return parts.join('');
  }
  function mergeLegacySnapshots(snapshots,options){
    const strict=options?.strict===true;
    if(!snapshots||typeof snapshots!=='object'||Array.isArray(snapshots)){
      if(strict)throw Error('Legacy capture invalid');
      return {};
    }
    const pages=['index.html','meal-builder.html','foods.html','history.html','profile.html','barcode.html'];
    if(strict&&pages.some(page=>!Object.prototype.hasOwnProperty.call(snapshots,page)||
      !snapshots[page]||typeof snapshots[page]!=='object'||Array.isArray(snapshots[page])))
      throw Error('Legacy capture incomplete');
    const originals=pages.map(page=>snapshots[page]).filter(page=>page&&typeof page==='object'&&!Array.isArray(page));
    const parsed=(source,key)=>{
      if(!Object.prototype.hasOwnProperty.call(source,key))return null;
      try{
        if(typeof source[key]!=='string')throw Error('Legacy value not text');
        if(strict&&unsafeJsonNumericUnderflow(source[key]))throw Error('Unsafe numeric precision or underflow');
        const data=JSON.parse(source[key]);
        if(strict&&duplicateJsonMembers(source[key]))throw Error('Legacy duplicate JSON member');
        // Profile, personal-food and saved-menu validators allow unknown
        // historical annotations. Those fields can contain 1e400 from raw
        // legacy JSON: JSON.parse makes Infinity and stringify erases it as
        // null. Never certify an irreversible origin migration with that loss.
        if(strict&&key!==KEY&&!finiteNestedNumbers(data))throw Error('Legacy nonfinite nested source');
        if(strict&&data===null)throw Error('Legacy value null');
        return data;
      }catch(error){if(strict)throw Error('Legacy '+key+' unreadable');return null}
    };
    const merged={};
    let foundJournal=false;
    const journal={entries:[],water:{}};
    const seenIds=new Set();
    const legacyRevisions=new Map();
    const legacyGlassCounts=new Map();
    const explicitGlassRevisions=[];
    let measuredWaterRevision=null;
    let migrationSuffix=0;
    let journalMetadata=null;
    const explicitMealRevisions=[];
    for(const source of originals){
      const data=parsed(source,KEY);
      if(data===null)continue;
      if(!valid(data)){if(strict)throw Error('Legacy journal invalid');continue;}
      foundJournal=true;
      // Meals can be deleted as well as added. A complete origin [A] next to
      // [] (or [A,B] next to [A]) may be a deliberate deletion, not an old
      // copy that should be unioned back into HTTPS history. When one whole
      // source is a proper subset of another, preserve the original stores
      // and refuse to certify strict Android migration. Truly absent journal
      // keys and unrelated per-origin meals remain backward compatible.
      const revisions=data.entries.map(legacyRevision);
      if(strict){
        const current=new Set(revisions);
        for(const earlier of explicitMealRevisions){
          const currentInsideEarlier=[...current].every(revision=>earlier.has(revision));
          const earlierInsideCurrent=[...earlier].every(revision=>current.has(revision));
          // [A,B] versus [B,C] can reflect an old A deletion followed by a
          // new C addition. The shared B is evidence of divergent complete
          // histories, not proof that the union is safe. Disjoint per-origin
          // additions and reordered identical snapshots remain compatible.
          const overlap=[...current].some(revision=>earlier.has(revision));
          if(currentInsideEarlier!==earlierInsideCurrent||
            (overlap&&!currentInsideEarlier&&!earlierInsideCurrent))
            throw Error('Legacy meal deletion conflict between page origins');
        }
        explicitMealRevisions.push(current);
      }
      // v3 explicitly permits historical top-level journal metadata beyond
      // entries/water/waterServings. Rebuilding only the known fields silently
      // discarded legitimate private notes during file:// -> HTTPS migration.
      // These snapshots have no revisions for arbitrary fields: preserve the
      // first exact values, but refuse strict migration if other origins have
      // conflicting values OR omit one. Never guess which private edit wins.
      const metadata=new Map();
      for(const [key,value] of Object.entries(data)){
        if(key==='entries'||key==='water'||key==='waterServings')continue;
        metadata.set(key,legacyRevision(value));
        if(journalMetadata===null){
          // Define an own data key even for historical "__proto__" metadata;
          // ordinary assignment would change the destination's prototype.
          Object.defineProperty(journal,key,{value,writable:true,enumerable:true,configurable:true});
        }
      }
      if(journalMetadata!==null&&strict&&
        (metadata.size!==journalMetadata.size||
          [...metadata].some(([key,revision])=>journalMetadata.get(key)!==revision)))
        throw Error('Legacy journal metadata conflict between page origins');
      if(journalMetadata===null)journalMetadata=metadata;
      if(strict){
        // Each origin owns a complete historical glass-count snapshot.
        // An explicitly empty map beside a populated map can mean the user
        // undid the final glass; blindly unioning revives that deletion.
        // Truly disjoint day histories remain safe independent additions.
        // The old Geri al button leaves {day:0} after undoing the final
        // glass. An older origin that never stored that day has the same
        // actual zero-glass history: there is no positive event to revive.
        // Compare only positive day counts for deletion ambiguity, while
        // preserving the original zero-valued key in the merged snapshot.
        // A positive count versus absent/zero still fails closed below.
        const current=new Set(Object.entries(data.water)
          .filter(([,count])=>count>0).map(([day])=>day));
        for(const earlier of explicitGlassRevisions){
          const currentInsideEarlier=[...current].every(day=>earlier.has(day));
          const earlierInsideCurrent=[...earlier].every(day=>current.has(day));
          const overlap=[...current].some(day=>earlier.has(day));
          if(currentInsideEarlier!==earlierInsideCurrent||
             (overlap&&!currentInsideEarlier&&!earlierInsideCurrent))
            throw Error('Legacy unknown-volume water deletion conflict between page origins');
        }
        explicitGlassRevisions.push(current);
      }
      for(let entryIndex=0;entryIndex<data.entries.length;entryIndex++){
        const entry=data.entries[entryIndex];
        // Identical page-origin snapshots are duplicates. Distinct edits may
        // reuse the same legacy ID, so strict migration must keep the old
        // stores unresolved; non-strict historical analysis preserves each
        // revision with a safe new ID. Normalize nested source metadata too.
        const revision=revisions[entryIndex];
        const known=legacyRevisions.get(entry.id);
        if(known?.has(revision))continue;
        // The ID denotes one meal, even when an older page origin still has
        // its previous nutrition values. Different revisions sharing that ID
        // may be an edit, not two meals. Strict migration cannot re-ID both
        // and silently double the user's calorie history; leave the original
        // file-origin snapshots available for explicit recovery instead.
        if(strict&&known)throw Error('Legacy meal revision conflict between page origins');
        if(journal.entries.length>=100000){if(strict)throw Error('Legacy journal too large');continue;}
        if(known)known.add(revision);
        else legacyRevisions.set(entry.id,new Set([revision]));
        let stored=entry;
        if(seenIds.has(entry.id)){
          let id;
          do{
            const suffix='~legacy-'+(++migrationSuffix);
            id=entry.id.slice(0,160-suffix.length)+suffix;
          }while(seenIds.has(id));
          stored={...entry,id};
        }
        seenIds.add(stored.id);journal.entries.push(stored);
      }
      for(const [day,count] of Object.entries(data.water)){
        // Historical unknown-volume glasses are mutable aggregates: a user
        // can undo a glass. Unlike append-only measured-water logs, differing
        // counts for the same date have no safe max/prefix reconciliation.
        // In strict Android migration, preserve both old origins for review
        // instead of silently resurrecting a glass the user may have deleted.
        if(strict&&legacyGlassCounts.has(day)&&legacyGlassCounts.get(day)!==count)
          throw Error('Legacy unknown-volume water conflict: '+day);
        legacyGlassCounts.set(day,count);
        journal.water[day]=Math.max(journal.water[day]||0,count);
      }
      // undoWater() removes a day's key when its final measured serving is
      // undone. A second complete waterServings:{} snapshot can therefore
      // mean an intentional deletion, not an older origin lacking a log.
      // Compare the entire explicit log across origins in strict migration;
      // checking only dates present in BOTH copies would resurrect that 250 ml.
      // The field itself may be absent from truly older journal versions.
      if(strict&&data.waterServings!==undefined){
        const revision=legacyRevision(data.waterServings);
        if(measuredWaterRevision!==null&&measuredWaterRevision!==revision)
          throw Error('Legacy measured water conflict between page origins');
        measuredWaterRevision=revision;
      }
      // Copies of the same legacy origin may duplicate the same serving log.
      // A shorter prefix is NOT necessarily stale: undoWater() deletes the
      // last measured serving. Selecting the longer snapshot in strict mode
      // can resurrect an intentionally deleted 250/500 ml record. Require
      // identical day histories when both origins carry the day; ambiguous
      // edits remain in their original file:// stores for safe recovery.
      for(const [day,servings] of Object.entries(data.waterServings||{})){
        const previous=journal.waterServings?.[day];
        if(strict&&previous&&
          (previous.length!==servings.length||previous.some((ml,i)=>ml!==servings[i])))
          throw Error('Legacy measured water conflict: '+day);
        if(!previous||servings.length>previous.length){
          if(!journal.waterServings)journal.waterServings={};
          journal.waterServings[day]=servings.slice();
        }
      }
    }
    if(foundJournal){
      if(!valid(journal)){if(strict)throw Error('Merged legacy journal invalid');}
      else merged[KEY]=JSON.stringify(journal);
    }
    const foods=[];const foodIds=new Set(),foodRevisions=new Map();let foundFoods=false,foodMigrationSuffix=0;
    const conflictingFoodIds=new Set();
    const explicitFoodRevisions=[];
    for(const source of [snapshots['foods.html'],snapshots['meal-builder.html'],...originals].filter(Boolean)){
      const data=parsed(source,'kalori_food_library_v1');
      if(data===null)continue;
      if(!Array.isArray(data)){if(strict)throw Error('Legacy foods invalid');continue;}
      // A page carries one COMPLETE personal-food library. Checking items
      // separately cannot detect duplicate IDs inside that source; quietly
      // deduplicating or assigning a new ID would certify malformed v3 data
      // as a successful, irreversible Android origin migration.
      if(strict&&(typeof root.KaloriFullBackup?.validFoods!=='function'||
        !root.KaloriFullBackup.validFoods(data)))throw Error('Legacy foods incompatible with v3');
      const revisions=new Set();
      foundFoods=true;
      for(const item of data){
        if(!item||typeof item.id!=='string'||typeof item.name!=='string'||!Number.isFinite(item.kcal)){
          if(strict)throw Error('Legacy food item invalid');
          continue;
        }
        const revision=legacyRevision(item);
        revisions.add(revision);
        const known=foodRevisions.get(item.id);
        if(known?.has(revision))continue;
        // Distinct complete origins can reuse a food ID for different foods.
        // Keeping both with a ~legacy suffix is safe for the library itself,
        // but a saved menu plan refers only to that bare ID. It cannot say
        // which revision it originally selected, so strict migration must
        // reject any plan referring to such an ambiguous ID.
        if(strict&&known)conflictingFoodIds.add(item.id);
        // The preferred foods.html snapshot is visited again in originals.
        // Check the 20,000-record v3 limit only for a NEW revision: an exact
        // duplicate cannot consume another slot or block safe migration of
        // an otherwise valid maximum-sized personal food library.
        if(foods.length>=20000){if(strict)throw Error('Legacy food library too large');continue;}
        if(known)known.add(revision);
        else foodRevisions.set(item.id,new Set([revision]));
        let stored=item;
        if(foodIds.has(item.id)){
          let id;
          do{
            const suffix='~legacy-'+(++foodMigrationSuffix);
            id=item.id.slice(0,200-suffix.length)+suffix;
          }while(foodIds.has(id));
          // This invented migration ID may already be named by an original
          // menu plan (or by a genuine food in a later origin). Never retarget
          // that old plan to this unrelated, renamed nutrition record.
          if(strict)conflictingFoodIds.add(id);
          stored={...item,id};
        }
        foodIds.add(stored.id);foods.push(stored);
      }
      if(strict){
        // Personal-food libraries are complete per-origin snapshots, not
        // append-only batches. [A,B] versus [A], just like [A] versus [],
        // may mean that B was deleted on one page. A strict subset cannot be
        // safely unioned and certified as migrated. Missing keys are ignored;
        // disjoint, independently created foods can still be merged.
        for(const previous of explicitFoodRevisions){
          const currentIsSubset=[...revisions].every(revision=>previous.has(revision));
          const previousIsSubset=[...previous].every(revision=>revisions.has(revision));
          // Shared food B alongside conflicting A/C may be a deliberate
          // deletion+addition. Never resurrect a deleted item by unioning
          // two overlapping but divergent complete private libraries.
          const overlap=[...revisions].some(revision=>previous.has(revision));
          if(currentIsSubset!==previousIsSubset||
            (overlap&&!currentIsSubset&&!previousIsSubset))
            throw Error('Legacy food library conflict between page origins');
        }
        explicitFoodRevisions.push(revisions);
      }
    }
    if(foundFoods)merged.kalori_food_library_v1=JSON.stringify(foods);
    // Preferred profile/menu copies are selected below. In strict Android
    // migration, inspect EVERY origin: a corrupt or valid-but-different
    // nonpreferred page cannot be discarded after another page is selected.
    // Unlike meal entries, profile and daily-plan snapshots have no common
    // record IDs/revisions with which to reconcile divergent edits safely.
    // Refuse to mark this migration complete and leave all six old origins
    // available for recovery. Identical snapshots with reordered keys are OK.
    const personalRevisions=new Map();
    if(strict)for(const source of originals){
      for(const key of ['kalori_profile_v1','kalori_daily_plans_v1']){
        const value=parsed(source,key);
        if(value!==null&&(!value||typeof value!=='object'||Array.isArray(value)))
          throw Error('Legacy '+key+' invalid');
        // A syntactically valid object can still contain malformed profile
        // measurements or menu quantities. The next v3 backup would refuse
        // those records, so never certify a successful Android migration.
        if(value!==null){
          const validator=key==='kalori_profile_v1'?'validProfile':'validPlans';
          if(typeof root.KaloriFullBackup?.[validator]!=='function'||
            !root.KaloriFullBackup[validator](value))throw Error('Legacy '+key+' incompatible with v3');
          if(key==='kalori_daily_plans_v1'&&conflictingFoodIds.size&&
            Object.values(value).some(plan=>plan.lines.some(line=>conflictingFoodIds.has(line.id))))
            throw Error('Legacy food-plan conflict between page origins');
          const revision=legacyRevision(value);
          if(personalRevisions.has(key)&&personalRevisions.get(key)!==revision)
            throw Error('Legacy '+key+' conflict between page origins');
          personalRevisions.set(key,revision);
        }
      }
    }
    for(const key of ['kalori_profile_v1','kalori_daily_plans_v1']){
      const preferred=key==='kalori_profile_v1'?snapshots['profile.html']:snapshots['meal-builder.html'];
      const copies=[preferred,...originals].filter(Boolean);
      for(const source of copies){
        const value=parsed(source,key);
        if(value===null)continue;
        if(!value||typeof value!=='object'||Array.isArray(value)){
          if(strict)throw Error('Legacy '+key+' invalid');
          continue;
        }
        merged[key]=JSON.stringify(value);break;
      }
    }
    return merged;
  }
  const api={KEY,valid,read,write,add,remove,water,waterSummary,waterWeek,addWaterMl,undoWater,lockedUpdate,lockedRestore,mergeLegacySnapshots};
  root.KaloriJournal=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
