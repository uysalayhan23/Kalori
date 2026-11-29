const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('../usda-foods.js');
const search=require('../food-search.js');
const nutrition=require('../food-nutrition-ui.js');
const {foods,sources}=globalThis.KaloriUSDAFoods;
const allNutrients=JSON.parse(fs.readFileSync(path.join(__dirname,'../usda-nutrients.json'),'utf8'));
assert.equal(foods.length,13224,'expected official source archive record count');
assert.deepEqual(sources,['USDA FNDDS 2021-2023','USDA SR Legacy 2018']);
assert.ok(foods.filter(f=>f.portions.length).length>12900);
assert.ok(Object.keys(allNutrients.definitions).length>450);
assert.equal(Object.keys(allNutrients.foods).length,foods.length);
assert.equal(new Set(foods.map(x=>x.id)).size,foods.length,'unique FDC IDs');
for(const f of foods){
  assert.match(f.sourceReference,new RegExp('^https://fdc\\.nal\\.usda\\.gov/food-details/'+f.fdcId+'/nutrients$'));
  assert.equal(f.language,'en');
  assert.equal(f.basis,'per_100g');
  assert.ok(f.kcal>=0&&f.kcal<=1000);
  for(const field of ['protein','carbs','fat','fiber','sugars','sodium','potassium','calcium','iron','vitaminC','cholesterol','saturatedFat']){
    assert.ok(f[field]===null||Number.isFinite(f[field]),'unknown must be null, not NaN');
  }
  for(const p of f.portions){assert.ok(p.grams>0&&Number.isFinite(p.grams));assert.ok(p.label.trim())}
  assert.ok(allNutrients.foods[String(f.fdcId)]);
}
const milk=foods.find(f=>f.name==='Milk, whole'&&f.source.startsWith('USDA FNDDS'));
assert.ok(milk);
assert.equal(milk.kcal,61);
assert.ok(milk.portions.some(p=>p.label==='1 cup'&&p.grams===244));
assert.ok(Number.isFinite(milk.calcium));
assert.ok(Object.keys(allNutrients.foods[String(milk.fdcId)]).length>40);
assert.ok(foods.some(f=>f.name==='Water, tap'&&f.kcal===0&&f.portions.some(p=>p.label==='1 cup'&&p.grams===240)));
assert.ok(foods.some(f=>f.name==='Egg, whole, boiled or poached'));
assert.ok(foods.some(f=>f.name.includes('Chicken, broilers')&&f.source==='USDA SR Legacy 2018'));
const water=search.search(foods,'su',20);
assert.ok(water.some(f=>f.name==='Water, tap'),'Turkish alias must find English water');
const eggs=search.search(foods,'haşlanmış yumurta',30);
assert.ok(eggs.some(f=>f.name.includes('Egg, whole, boiled')),'Turkish two-word aliases must find boiled eggs');
assert.ok(search.search(foods,'süt',30).some(f=>f.name==='Milk, whole'));
assert.equal(search.search(foods,'yumurta',1)[0].name,'Egg, whole, raw','generic egg should prioritize the basic ingredient over egg burritos');
assert.equal(search.search(foods,'su',1)[0].name,'Water, tap','generic water should prioritize tap water over sweetened drinks');
assert.equal(search.search(foods,'şişe su',1)[0]?.name,'Water, bottled, plain','plain bottled water must be matched with its sourced name');
assert.equal(search.search(foods,'1 bardak su',1)[0]?.name,'Water, tap','measured water query should still resolve to sourced water');
assert.ok(search.search(foods,'2 adet yumurta',10).some(x=>x.name==='Egg, whole, raw'),'measured egg query should resolve to eggs');
assert.equal(search.search(foods,'2 yumurta',1)[0]?.name,'Egg, whole, raw','a numeric serving count cannot match recipes with 2% milk');
assert.equal(search.search(foods,'gazoz',1)[0]?.name,'Soft drink, NFS','Turkish generic soft drink must resolve to an official sourced entry');
assert.doesNotMatch(search.search(foods,'salata',1)[0]?.name||'',/salad dressing/i,'salad must not default to high-calorie dressing');
assert.equal(search.search(foods,'süt',1)[0].name,'Milk, whole','generic milk should prioritize plain milk');
assert.ok(search.search(foods,'çiğ yumurta',30).some(f=>f.name==='Egg, whole, raw'));
assert.ok(search.search(foods,'pişmiş tavuk',30).some(f=>f.name.toLowerCase().includes('chicken')&&f.name.toLowerCase().includes('cooked')));
assert.ok(search.search(foods,'yumurta akı',30).some(f=>f.name.toLowerCase().includes('egg')&&f.name.toLowerCase().includes('white')));
assert.ok(search.search(foods,'yumurta sarısı',30).some(f=>f.name.toLowerCase().includes('egg')&&f.name.toLowerCase().includes('yolk')));
assert.equal(search.search(foods,'haşlanmış yumurta',50).some(f=>f.name.toLowerCase().startsWith('eggplant')),false,'eggplant should never match an exact translated egg');
assert.equal(nutrition.format(null),'bilinmiyor');
assert.match(nutrition.describe(milk),/Protein/);
console.log('PASS: 13,224 official USDA foods, sourced portions, raw nutrients, missing-value safety, Turkish queries and provenance.');
