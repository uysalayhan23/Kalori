const assert=require('node:assert/strict');
const fs=require('node:fs');
require('../food-catalog.js');require('../usda-foods.js');require('../packaged-foods.js');require('../food-quality.js');
const s=require('../food-search.js'),j=require('../journal-data.js');require('../health-records.js');const backup=require('../full-backup.js');
const rows=s.dailyFoods([...KaloriFoodCatalog.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods]);
assert.equal(rows.length,436);assert.equal(rows.filter(f=>s.dailyPortions(f).length).length,427);
assert.equal(KaloriFoodCatalog.foods.length,11);assert.equal(KaloriFoodCatalog.quarantined.length,195);
assert(!rows.some(f=>f.id.startsWith('recipe-prnt-')||f.verification==='published_recipe'));
assert(!/recipe-prnt-|theipna\.org|publishedRecipes/.test(fs.readFileSync('food-catalog.js','utf8')));
// Synthetic historical snapshot, not a distributed nutrition record.
const entry={id:'legacy-test',day:'2026-11-29',food:'Eski tarif kaydı',foodId:'recipe-prnt-test-2025',portion:'100 g',kcal:123,protein:4,fat:null,carbs:null,source:'PRNT Türk yemekleri rehberi'};
function disk(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
const a=disk();j.write(a,{entries:[entry],water:{}});const raw=a.getItem(j.KEY);const saved=backup.capture(a);assert.deepEqual(saved.journal.entries[0],entry);const b=disk();backup.restore(b,saved);assert.equal(b.getItem(j.KEY),raw);assert.deepEqual(j.read(a).entries[0],entry);
console.log('PASS release catalogue, absent PRNT payload, legacy journal and v3 restore');
