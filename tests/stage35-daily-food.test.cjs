const assert=require('node:assert/strict');
require('../food-catalog.js');require('../packaged-foods.js');require('../food-quality.js');require('../usda-foods.js');
const s=require('../food-search.js'),q=KaloriFoodQuality;
const all=s.dailyFoods([...KaloriFoodCatalog.foods,...q.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods]);
const expected=[[2707355, "White beans, from dried, no added fat", "Pişmiş kuru beyaz fasulye (ilave yağ yok)", 138, "1 cup", 180], [2707361, "Black beans, from dried, no added fat", "Pişmiş kuru siyah fasulye (ilave yağ yok)", 131, "1 cup", 180], [2706245, "Fish, cod, steamed", "Buharda pişmiş morina balığı", 87, "1 small/regular fillet", 140], [2709960, "Green peas, frozen, cooked, no added fat", "Pişmiş dondurulmuş bezelye (ilave yağ yok)", 78, "1 cup", 160], [2709961, "Green peas, canned, cooked, no added fat", "Pişmiş konserve bezelye (ilave yağ yok)", 68, "1 cup", 160], [2709619, "Spinach, fresh, cooked with butter or margarine", "Pişmiş taze ıspanak (tereyağı veya margarin ile)", 55, "1 cup", 185]];
for(const [n,name,title,kcal,measure,grams] of expected){
 const id='usda-'+n, raw=KaloriUSDAFoods.foods.find(f=>f.id===id),f=all.find(f=>f.id===id);
 assert.equal(raw.name,name);assert.equal(raw.kcal,kcal);assert.equal(raw.source,'USDA FNDDS 2021-2023');assert.equal(raw.sourceReference,'https://fdc.nal.usda.gov/food-details/'+n+'/nutrients');assert.ok(raw.portions.some(p=>p.label===measure&&p.grams===grams));
 assert.ok(f,id+' must be visible');assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyPortions(f)[0].grams,grams);assert.equal(s.dailyAmount(f,measure,2),grams*2);assert.equal(s.dailyPortions({...f,portions:[{label:measure,grams:999}]}).length,0);
}
assert.equal(new Set(all.map(f=>f.id)).size,all.length);assert.equal(new Set(all.map(f=>s.normalize(s.dailyLabel(f)))).size,all.length);
for(const code of ['8695077105011','8695077004369','8695077000873','8690787261033','8690787251010','8695077007018','8695077124685','8690771130109','8690526069500']) {const f=all.find(f=>f.id==='off-'+code);assert.ok(f,code);assert.equal(s.dailyPortions(f).length,0,code+' unresolved');}
console.log('PASS six verified USDA records, exact weights and names, 9 unresolved packages still unmeasured');
