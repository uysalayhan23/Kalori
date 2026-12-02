const assert=require('node:assert/strict');
require('../usda-foods.js');require('../packaged-foods.js');require('../food-quality.js');
const s=require('../food-search.js');
const all=[...KaloriUSDAFoods.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods)];
const visible=s.dailyFoods(all);
assert(visible.length>=35&&visible.length<300);
for(const [q,id,grams] of [['haşlanmış yumurta','usda-173424',50],['yumurta','usda-173424',50],['mandalina','usda-169105',88],['portakal','usda-169097',131],['elma','usda-2709215',200],['muz','usda-173944',118]]){
 const first=s.dailySearch(visible,q,10)[0];assert.equal(first.id,id,q);
 const p=s.dailyPortions(first)[0];assert.equal(p.grams,grams,q);assert.match(p.label,/adet/);
 assert(first.portions.some(x=>x.label===p.sourceLabel&&x.grams===p.grams));
 assert.equal(s.dailyAmount(first,p.sourceLabel,2),grams*2);assert.equal(s.dailyAmount(first,p.sourceLabel,0),null);
 assert(!/\b(raw|egg|apple|fruit|whole|medium|large)\b/i.test(s.dailyLabel(first)));
}
assert.equal(s.dailySearch(visible,'egg',20).length,0);
assert.equal(s.dailySearch(visible,'haşlanmış yumurta suyu',20).length,0);
assert(!visible.some(x=>x.id==='usda-2707153'||x.name==='Tofu'||x.brand==='Heinz'));
assert.equal(s.dailyLabel(all.find(x=>x.id==='usda-173424')),'Haşlanmış yumurta');
assert.equal(s.dailyPortions({id:'usda-173424',name:'Egg, whole, cooked, hard-boiled',portions:[{label:'large',grams:999}]}).length,0,'identity and original source measure required');
// Every published daily source measure must point to an exact weighed source portion.
for(const f of visible.filter(f=>f.id.startsWith('usda-'))){
  assert(s.dailyPortions(f).every(p=>f.portions.some(x=>x.label===p.sourceLabel&&x.grams===p.grams)),f.id);
}
for(const [q,id,g] of [['tavuk çorbası','usda-2707134',245],['sebze çorbası','usda-2710113',245],['soslu köfte','usda-2706467',43],['haşlanmış bamya','usda-169261',80],['tereyağlı pişmiş pirinç','usda-2708405',163],['kola','usda-2710541',372]]){
 const f=s.dailySearch(visible,q)[0];assert.equal(f.id,id,q);assert.equal(s.dailyPortions(f)[0].grams,g,q);
}
console.log('Daily catalogue:',visible.length,'with measured portions:',visible.filter(f=>s.dailyPortions(f).length).length);
console.log('PASS: Turkish daily search, exact source weights, quantity arithmetic, irrelevant queries excluded');
