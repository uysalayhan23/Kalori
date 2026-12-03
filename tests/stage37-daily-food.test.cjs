const assert=require('node:assert/strict');
require('../food-catalog.js');require('../packaged-foods.js');require('../food-quality.js');require('../usda-foods.js');
const s=require('../food-search.js'),q=KaloriFoodQuality;
const all=s.dailyFoods([...KaloriFoodCatalog.foods,...q.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods]);
const expected=[[2709320, "Apple juice, 100%", "%100 elma suyu (genel ürün)", 48, "1 juice box/pouch (6.75 fl oz)", 209, "İçecek", "1 kaynak kutusu/poşeti (209 g)"], [2709176, "Grapefruit juice, 100%, freshly squeezed", "Taze sıkılmış greyfurt suyu (%100)", 39, "Juice of 1 grapefruit", 196, "İçecek", "1 greyfurttan elde edilen su"], [2709188, "Orange juice, 100%, canned, bottled or in a carton", "%100 portakal suyu (ambalajlı genel ürün)", 47, "1 juice box/pouch (6.75 fl oz)", 209, "İçecek", "1 kaynak kutusu/poşeti (209 g)"], [2706287, "Fish, salmon, grilled", "Izgara somon", 259, "1 small/regular fillet", 140, "Yemek", "1 küçük/orta fileto"], [2710104, "Zucchini, pickled", "Kabak turşusu (genel USDA ürünü)", 35, "1 cup", 170, "Yemek", "1 kaynak fincanı"]];
for(const [n,name,title,kcal,measure,grams,category,label] of expected){
 const id='usda-'+n, raw=KaloriUSDAFoods.foods.find(f=>f.id===id),f=all.find(f=>f.id===id);
 assert.equal(raw.name,name);assert.equal(raw.kcal,kcal);assert.equal(raw.basis,'per_100g');assert.equal(raw.source,'USDA FNDDS 2021-2023');assert.equal(raw.sourceReference,'https://fdc.nal.usda.gov/food-details/'+n+'/nutrients');assert.ok(raw.portions.some(p=>p.label===measure&&p.grams===grams));
 assert.ok(f,id+' must be visible');assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyCategory(f),category);assert.equal(s.dailySearch(all,title)[0].id,id);
 const portion=s.dailyPortions(f)[0];assert.equal(portion.grams,grams);assert.equal(portion.label,label);assert.equal(portion.milliliters,undefined);assert.equal(s.dailyAmount(f,measure,2),grams*2);
 assert.equal(s.dailyPortions({...f,name:'Unrelated'}).length,0);assert.equal(s.dailyPortions({...f,portions:[{label:measure,grams:999}]}).length,0);
 assert.equal(s.dailyPortions({...f,basis:'per_100ml'}).length,0);
}
assert.equal(new Set(all.map(f=>f.id)).size,all.length);assert.equal(new Set(all.map(f=>s.normalize(s.dailyLabel(f)))).size,all.length);
for(const code of ['8695077105011','8695077004369','8695077000873','8690787261033','8690787251010','8695077007018','8695077124685','8690771130109','8690526069500']){const f=all.find(f=>f.id==='off-'+code);assert.ok(f,code);assert.equal(s.dailyPortions(f).length,0,code+' unresolved');}
console.log('PASS five exact USDA records, three liquid mass measurements (no inferred ml), nine unresolved products unchanged');
