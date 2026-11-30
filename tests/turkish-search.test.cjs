const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
for(const page of ['meal-builder.html','foods.html']){
  const source=fs.readFileSync(path.join(root,page),'utf8');
  const definition=source.match(/const searchKey=value=>[^\n]+;/)?.[0];
  assert.ok(definition,page+' Turkish search helper missing');
  const searchKey=new Function(`${definition}return searchKey;`)();
  for(const [name,query] of [['Yoğurt, sade','yogurt'],['Ispanak','ispanak'],['ÇİLEK','cilek'],['Köfte','kofte'],['Şeftali','seftali']]){
    assert.ok(searchKey(name).includes(searchKey(query)),page+': '+name+' should match '+query);
  }
}
console.log('PASS: Turkish accent-insensitive food search on catalog and meal builder.');

// A real, measured SR Legacy mandarin is already shipped. Turkish users must
// find it without treating an orange drink or a guessed serving as mandarin.
const foodSearch=require('../food-search.js');
require('../usda-foods.js');
const official=globalThis.KaloriUSDAFoods.foods;
const mandarin=foodSearch.search(official,'mandalina',1)[0];
assert.equal(mandarin?.id,'usda-169105','Turkish mandalina should find its original USDA mandarin record');
assert.equal(mandarin.name,'Tangerines, (mandarin oranges), raw');
assert.equal(mandarin.kcal,53);
assert.ok(mandarin.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0));
assert.ok(foodSearch.displayLabel(mandarin).includes(mandarin.name));

// The actual FNDDS whole grapefruit is shipped offline. Turkish greyfurt
// must find it without sending users to juice/grapefruit-flavoured recipes.
const grapefruit=foodSearch.search(official,'greyfurt',1)[0];
assert.equal(grapefruit?.id,'usda-2709165','Turkish greyfurt must find the original USDA whole grapefruit');
assert.equal(grapefruit.name,'Grapefruit, raw');
assert.equal(grapefruit.kcal,42);
assert.ok(grapefruit.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0));
assert.equal(foodSearch.search(official,'1 adet greyfurt',1)[0]?.id,grapefruit.id,
  'a Turkish count is not a new invented portion or food');
assert.ok(foodSearch.displayLabel(grapefruit).includes(grapefruit.name),
  'the original English source name must remain visible');

// Actual FNDDS blueberries have a distinct Turkish whole-fruit name.
// The user must not see an empty result or a blueberry-flavoured drink.
const blueberries=foodSearch.search(official,'yaban mersini',1)[0];
assert.equal(blueberries?.id,'usda-2709275',
  'Turkish yaban mersini must find the sourced FNDDS whole blueberry');
assert.equal(blueberries.name,'Blueberries, raw');
assert.equal(blueberries.kcal,64);
assert.equal(blueberries.portions.length,3);
assert.equal(foodSearch.search(official,'1 kase yaban mersini',1)[0]?.id,blueberries.id,
  'a Turkish bowl phrase must not invent an unsourced portion or recipe');
assert.ok(foodSearch.displayLabel(blueberries).includes(blueberries.name));
