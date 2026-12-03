const assert=require('node:assert/strict');
require('../food-catalog.js');require('../packaged-foods.js');require('../food-quality.js');require('../usda-foods.js');
const s=require('../food-search.js'),q=KaloriFoodQuality,code='8690565100530',raw=KaloriPackagedFoods.find(f=>f.barcode===code),snapshot=JSON.stringify(raw),id='label-'+code;
const label=KaloriFoodCatalog.foods.find(f=>f.id===id);
assert.ok(label,'Stage34 requires separately versioned producer record');
assert.equal(label.sourceVersion,'pinar-8690565100530-2026-12-03-v1');
assert.equal(label.supersedesSourceId,raw.id);
assert.deepEqual([label.kcal,label.protein,label.fat,label.carbs,label.basis,label.quantity],[60,3,3.3,4.5,'per_100ml','1000 ml']);
assert.deepEqual([raw.kcal,raw.protein,raw.fat,raw.carbs],[64,3.3,3.5,4.8]);
assert(q.isQuarantined(raw));assert(q.blocksAmount(raw));assert(q.blocksAmount({...raw,barcode:'0'+code}));
assert.deepEqual(q.resolveLocalBarcodeRows([raw,label]),[label]);
assert.deepEqual(q.resolveLocalBarcodeRows([label,raw]),[label]);
for(const rows of [[label,{...raw,kcal:65}],[label,{...raw,id:'user-'+raw.id}],[label,raw,{...raw,id:'collision'}],[raw],[label,{...raw,barcode:'0'+code}]])assert.equal(q.resolveLocalBarcodeRows(rows).length,rows.length,'unexpected source must not be hidden');
assert.equal(JSON.stringify(raw),snapshot);
const all=[...KaloriFoodCatalog.foods,...q.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods];const daily=s.dailyFoods(all);
assert.equal(daily.filter(f=>f.barcode===code).length,1);assert.equal(s.dailySearch(daily,'pınar tam yağlı süt')[0]?.id,id);
assert.equal(s.dailyFoods([{...label,sourceVersion:'forged'}]).length,0);assert.equal(s.dailyFoods([{...label,supersedesSourceId:'other'}]).length,0);
assert.equal(s.dailyPortions({...label,sourceVersion:undefined}).length,0);
const portion=s.dailyPortions(label)[0];assert.equal(portion.milliliters,1000);assert.equal(portion.grams,undefined);assert.equal(s.defaultDailyPortion(label),null);assert.equal(s.dailyAmount(label,portion.sourceLabel,.25),250);
for(const [ml,expected] of [[100,[60,3,3.3,4.5]],[200,[120,6,6.6,9]],[250,[150,7.5,8.25,11.25]],[1000,[600,30,33,45]]])for(const [i,key] of ['kcal','protein','fat','carbs'].entries()){assert.ok(Math.abs(q.amountNutrient(label,key,ml,'ml')-expected[i])<1e-9);assert.equal(q.amountNutrient(label,key,ml,'g'),null);}
assert.equal(new Set(daily.map(f=>f.id)).size,daily.length);assert.equal(new Set(daily.map(f=>s.normalize(s.dailyLabel(f)))).size,daily.length);
console.log('PASS exact version/identity, raw immutability, ambiguous-source rejection, unit guards, package and catalogue uniqueness');
// Version metadata must survive the real six-section v3 backup and restore.
const journal=require('../journal-data.js');require('../health-records.js');const backup=require('../full-backup.js');
const historical={id:'old-pinar-backup',day:'2026-12-01',food:'Pinar Süt 1 lt',foodId:raw.id,portion:'100 g',kcal:64,protein:3.3,fat:3.5,carbs:4.8,source:raw.source};
const current={id:'new-pinar-backup',day:'2026-12-03',food:'Pınar Tam yağlı UHT süt 1 L',foodId:label.id,portion:'250 ml',measuredVolumeMl:250,nutritionBasis:'per_100ml',kcal:150,protein:7.5,fat:8.25,carbs:11.25,source:label.source,sourceVersion:label.sourceVersion,supersedesSourceId:raw.id,sourceReference:label.sourceReference,barcode:code};
function storage(){const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key)};}
const source=storage(),destination=storage();
journal.write(source,{entries:[historical,current],water:{}});
const before=source.getItem(journal.KEY),bundle=backup.capture(source);
assert.equal(bundle.version,3);assert.deepEqual(bundle.journal.entries,[historical,current]);
assert.equal(source.getItem(journal.KEY),before);
backup.restore(destination,JSON.parse(JSON.stringify(bundle)));
assert.deepEqual(journal.read(destination).entries,[historical,current]);
assert.equal(destination.getItem(backup.TRANSACTION_KEY),null);
console.log('PASS v3 backup/restore preserves old and new Pınar snapshots and source version');
