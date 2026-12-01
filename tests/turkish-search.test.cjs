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

// A fresh lime is a real, separately measured FNDDS fruit. Turkish users
// searching for "misket limonu" must not receive lemon or a lime drink.
const lime=foodSearch.search(official,'misket limonu',1)[0];
assert.equal(lime?.id,'usda-2709170',
  'Turkish misket limonu must find the sourced whole lime, not its juice');
assert.equal(lime.name,'Lime, raw');
assert.equal(lime.source,'USDA FNDDS 2021-2023');
assert.equal(lime.kcal,30);
assert.deepEqual([lime.protein,lime.carbs,lime.fat],[0.7,10.5,0.2]);
assert.deepEqual(lime.portions,[
  {grams:8,label:'1 slice or wedge'},
  {grams:15,label:'Quantity not specified'},
  {grams:200,label:'1 cup'},
  {grams:65,label:'1 fruit'}
]);
assert.equal(foodSearch.search(official,'1 adet misket limonu',1)[0]?.id,lime.id,
  'a Turkish count must select the original food without inventing grams');
assert.ok(foodSearch.displayLabel(lime).startsWith('Çiğ misket limonu ('),
  'Turkish users should see the verified fruit name');
assert.ok(foodSearch.displayLabel(lime).includes(lime.name));

// The actual FNDDS raw passion fruit has its own measured nutrition and source
// portion sizes. Turkish searches must find the fruit, not infer its juice.
const passion=foodSearch.search(official,'çarkıfelek meyvesi',1)[0];
assert.equal(passion?.id,'usda-2709248',
  'Turkish çarkıfelek meyvesi must find the sourced whole passion fruit');
assert.equal(passion.name,'Passion fruit, raw');
assert.equal(passion.source,'USDA FNDDS 2021-2023');
assert.equal(passion.kcal,97);
assert.deepEqual([passion.protein,passion.carbs,passion.fat],[2.2,23.4,0.7]);
assert.deepEqual(passion.portions,[
  {grams:118,label:'Quantity not specified'},
  {grams:236,label:'1 cup'},
  {grams:18,label:'1 fruit'}
]);
assert.equal(foodSearch.search(official,'marakuya',1)[0]?.id,passion.id,
  'marakuya is another Turkish name for the same source fruit');
assert.equal(foodSearch.search(official,'1 adet çarkıfelek meyvesi',1)[0]?.id,passion.id,
  'a Turkish count may locate the original record but must not invent grams');
assert.equal(foodSearch.search(official,'çarkıfelek suyu',1).length,0,
  'an unsourced Turkish juice query must not select the raw fruit');
assert.ok(foodSearch.displayLabel(passion).startsWith('Çiğ çarkıfelek meyvesi ('),
  'show the sourced fruit with its Turkish identity');
assert.ok(foodSearch.displayLabel(passion).includes(passion.name),
  'original English source name remains visible');

// Actual FNDDS kiwi is a raw fruit with its own source portion weights.
// "Kivi meyvesi" and "taze kivi" are unambiguous common Turkish names, but
// must not inherit kiwi-strawberry juice drink or a guessed serving size.
const kiwi=foodSearch.search(official,'kivi meyvesi',1)[0];
assert.equal(kiwi?.id,'usda-2709239',
  'Turkish kivi meyvesi must find the original measured USDA whole kiwi');
assert.equal(kiwi.name,'Kiwi fruit, raw');
assert.equal(kiwi.source,'USDA FNDDS 2021-2023');
assert.equal(kiwi.kcal,64);
assert.deepEqual([kiwi.protein,kiwi.carbs,kiwi.fat],[1.06,14,0.44]);
assert.deepEqual(kiwi.portions,[
  {grams:180,label:'1 cup'},
  {grams:7,label:'1 slice'},
  {grams:75,label:'1 fruit'},
  {grams:75,label:'Quantity not specified'}
]);
assert.equal(foodSearch.search(official,'taze kivi',1)[0]?.id,kiwi.id);
assert.equal(foodSearch.search(official,'1 adet kivi meyvesi',1)[0]?.id,kiwi.id);
assert.equal(foodSearch.search(official,'kivi suyu',1).length,0,
  'whole fruit nutrition must not be misattributed to an unsourced juice');
assert.ok(foodSearch.displayLabel(kiwi).startsWith('Çiğ kivi ('),
  'verified Turkish kiwi name should be visible alongside original source');
assert.ok(foodSearch.displayLabel(kiwi).includes(kiwi.name));

// Turkish "dut" means mulberry, not the English prefix of "Dutch" meat,
// cocoa or baby food. The unmodified SR Legacy raw fruit is already shipped.
const mulberry=foodSearch.search(official,'dut',1)[0];
assert.equal(mulberry?.id,'usda-169913',
  'bare Turkish dut must select the real source mulberry, not Dutch brand loaf');
assert.equal(mulberry.name,'Mulberries, raw');
assert.equal(mulberry.source,'USDA SR Legacy 2018');
assert.equal(mulberry.kcal,43);
assert.deepEqual([mulberry.protein,mulberry.carbs,mulberry.fat],[1.44,9.8,0.39]);
assert.deepEqual(mulberry.portions,[
  {grams:140,label:'cup'},
  {grams:15,label:'fruit'}
]);
assert.equal(foodSearch.search(official,'taze dut',1)[0]?.id,mulberry.id);
assert.equal(foodSearch.search(official,'1 kase dut',1)[0]?.id,mulberry.id,
  'a user-entered bowl amount must not invent a new sourced gram weight');
assert.deepEqual(foodSearch.search(official,'dut',8).map(food=>food.id),[mulberry.id],
  'English Dutch sausage/cocoa names must not pollute Turkish fruit results');
assert.equal(foodSearch.search(official,'Dutch brand loaf',1)[0]?.id,'usda-173861',
  'the original English source title remains searchable when explicitly requested');
assert.notEqual(foodSearch.search(official,'kuru dut',1)[0]?.id,mulberry.id,
  'dried mulberries must not inherit the raw fruit nutrition');
assert.notEqual(foodSearch.search(official,'dut suyu',1)[0]?.id,mulberry.id,
  'mulberry juice must not inherit the raw fruit nutrition');
assert.ok(foodSearch.displayLabel(mulberry).startsWith('Çiğ dut ('));
assert.ok(foodSearch.displayLabel(mulberry).includes(mulberry.name));

// "Taze" is a common Turkish qualifier for whole fruit, but its generic
// "fresh" alias does not occur in these real USDA FNDDS "..., raw" titles.
// Verify four exact measured source records; no gram/kcal or juice conversion.
for(const [query,sourceId,sourceName,kcal,macros,portions,turkish] of [
  ['taze armut','usda-2709254','Pear, raw',59,[0.37,15.2,0.15],
    [[180,'1 fruit'],[25,'1 slice/chunk'],[180,'Quantity not specified'],[125,'1 cup']],'Çiğ armut'],
  ['taze nar','usda-2709267','Pomegranate, raw',83,[1.67,18.7,1.17],
    [[250,'1 fruit'],[175,'1 cup'],[88,'Quantity not specified']],'Çiğ nar'],
  ['taze şeftali','usda-2709249','Peach, raw',46,[0.91,10.1,0.27],
    [[20,'1 slice/chunk'],[150,'1 fruit'],[155,'1 cup'],[150,'Quantity not specified']],'Çiğ şeftali'],
  ['taze kayısı','usda-2709221','Apricot, raw',48,[1.4,11.1,0.39],
    [[35,'Quantity not specified'],[155,'1 cup'],[10,'1 slice/chunk'],[35,'1 apricot']],'Çiğ kayısı']
]){
  const found=foodSearch.search(official,query,1)[0];
  assert.equal(found?.id,sourceId,`${query} must find the measured USDA raw whole fruit`);
  assert.equal(found.name,sourceName);
  assert.equal(found.source,'USDA FNDDS 2021-2023');
  assert.equal(found.kcal,kcal);
  assert.deepEqual([found.protein,found.carbs,found.fat],macros);
  assert.deepEqual(found.portions,portions.map(([grams,label])=>({grams,label})));
  assert.equal(foodSearch.search(official,`1 adet ${query}`,1)[0]?.id,sourceId,
    'a user-entered count must never invent a portion gram amount');
  assert.ok(foodSearch.displayLabel(found).startsWith(`${turkish} (`));
  assert.ok(foodSearch.displayLabel(found).includes(sourceName));
}
assert.notEqual(foodSearch.search(official,'nar suyu',1)[0]?.id,'usda-2709267',
  'real pomegranate juice must remain separate from whole raw pomegranate');
assert.notEqual(foodSearch.search(official,'kuru kayısı',1)[0]?.id,'usda-2709221',
  'a dried apricot must not receive raw apricot nutrition or grams');

// Turkish users mean an uncooked ingredient by "taze domates", not the
// separate FNDDS "Tomatoes, fresh, cooked" recipe (50 kcal/100g and 3.42g
// fat, versus the real raw tomato's 20 kcal and 0.31g fat). The original
// FNDDS raw cucumber/apple are also present but the generic `fresh` alias
// otherwise returns an empty result. Never infer grams or relabel cooked food.
for(const [query,id,name,kcal,macros,portions,turkish] of [
  ['taze domates','usda-2709719','Tomatoes, raw',20,[0.82,4.04,0.31],
    [[20,'1 slice'],[17,'1 cherry'],[125,'1 whole'],[60,'1 plum tomato'],[180,'1 cup'],
      [90,'Quantity not specified'],[60,'1 Italian tomato'],[8,'1 grape tomato']],'Çiğ domates'],
  ['taze salatalık','usda-2709784','Cucumber, raw',16,[0.62,2.95,0.18],
    [[10,'1 piece/slice'],[60,'Quantity not specified'],[10,'1 stick'],[200,'1 regular'],
      [120,'1 cup'],[65,'1 miniature']],'Çiğ salatalık'],
  ['taze elma','usda-2709215','Apple, raw',61,[0.17,14.8,0.15],
    [[165,'1 small'],[34,'1 single serving package'],[200,'Quantity not specified'],
      [25,'1 slice'],[200,'1 medium'],[295,'1 extra large'],[242,'1 large'],
      [125,'1 cup']],'Çiğ elma']
]){
  const found=foodSearch.search(official,query,1)[0];
  assert.equal(found?.id,id,`${query} must resolve to the original uncooked source, not a cooked recipe`);
  assert.equal(found.name,name);
  assert.equal(found.source,'USDA FNDDS 2021-2023');
  assert.equal(found.kcal,kcal);
  assert.deepEqual([found.protein,found.carbs,found.fat],macros);
  assert.deepEqual(found.portions,portions.map(([grams,label])=>({grams,label})));
  assert.equal(foodSearch.search(official,`1 adet ${query}`,1)[0]?.id,id,
    'user-supplied count must not invent a portion gram weight');
  assert.ok(foodSearch.displayLabel(found).startsWith(`${turkish} (`));
  assert.ok(foodSearch.displayLabel(found).includes(name));
}
assert.equal(foodSearch.search(official,'pişmiş domates',1)[0]?.id,'usda-2709721',
  'explicitly cooked fresh tomato must remain accessible with its original composition');
assert.notEqual(foodSearch.search(official,'salatalık turşusu',1)[0]?.id,'usda-2709784',
  'a pickled cucumber cannot inherit raw cucumber values');
assert.notEqual(foodSearch.search(official,'elma suyu',1)[0]?.id,'usda-2709215',
  'a source apple juice must remain separate from the whole raw fruit');

// "Taze" describes an uncooked ingredient in common Turkish grocery/meal
// searches. The current generic fresh alias instead ranks oil-cooked
// broccoli (67 kcal/3.37g fat) and carrots (76 kcal/3.38g fat) above their
// original *raw* FNDDS records. A fresh banana even returns nothing.
// These are existing source measurements, never inferred portions or kcal.
for(const [query,id,name,kcal,macros,sourcePortions,turkish] of [
  ['taze brokoli','usda-2709643','Broccoli, raw',39,[2.57,6.27,0.34],
    [[45,'Quantity not specified'],[10,'1 floweret'],[10,'1 piece'],[90,'1 cup']],'Çiğ brokoli'],
  ['taze havuç','usda-2709660','Carrots, raw',44,[0.87,9.68,0.24],
    [[80,'1 single serving bag'],[60,'1 regular carrot'],[60,'Quantity not specified'],
      [120,'1 cup'],[5,'1 piece/slice'],[10,'1 baby carrot'],[10,'1 strip/stick']],'Çiğ havuç'],
  ['taze muz','usda-2709224','Banana, raw',97,[0.74,22.7,0.28],
    [[225,'1 cup, mashed'],[126,'1 banana'],[150,'1 cup'],[6,'1 slice'],
      [126,'Quantity not specified'],[15,'1 linear inch']],'Çiğ muz']
]){
  const found=foodSearch.search(official,query,1)[0];
  assert.equal(found?.id,id,`${query} must find the measured raw source, not a cooked-in-oil dish`);
  assert.equal(found.name,name);
  assert.equal(found.source,'USDA FNDDS 2021-2023');
  assert.equal(found.kcal,kcal);
  assert.deepEqual([found.protein,found.carbs,found.fat],macros);
  assert.deepEqual(found.portions,sourcePortions.map(([grams,label])=>({grams,label})));
  assert.equal(foodSearch.search(official,`1 adet ${query}`,1)[0]?.id,id,
    'a serving count must not imply or invent a source gram measurement');
  assert.ok(foodSearch.displayLabel(found).startsWith(`${turkish} (`));
  assert.ok(foodSearch.displayLabel(found).includes(name),
    'show the exact original USDA source name alongside a verified Turkish label');
}
assert.equal(foodSearch.search(official,'Broccoli, fresh, cooked with oil',1)[0]?.id,'usda-2709650',
  'explicit original cooked broccoli remains available as a distinct measured recipe');
assert.equal(foodSearch.search(official,'Carrots, fresh, cooked with oil',1)[0]?.id,'usda-2709667',
  'explicit original oil-cooked carrots remain available');
assert.equal(foodSearch.search(official,'Banana chips',1)[0]?.id,'usda-2709200',
  'source banana chips retain their distinct energy and preparation');
