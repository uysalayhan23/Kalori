const assert=require('node:assert/strict');
const api=require('../food-search.js');
const f=(name,brand='')=>({name,brand});
const foods=[f('Yumurta, haşlanmış'),f('Yumurta, tavada'),f('Yumurta'),f('Süt'),f('Sulu köfte'),f('Su'),f('Çay, şekersiz'),f('Yoğurt, sade'),f('Bisküvi','Ülker')];
assert.equal(api.normalize('ÇİĞ KÖFTE, yağsız'),'cig kofte yag siz'.replace('yag siz','yagsiz'));
assert.deepEqual(api.search(foods,'su').map(x=>x.name).slice(0,2),['Su','Sulu köfte']);
assert.deepEqual(api.search(foods,'haslanmis yumurta').map(x=>x.name),['Yumurta, haşlanmış']);
assert.equal(api.search(foods,'2 adet yumurta',1)[0]?.name,'Yumurta','quantity should not hide a normal food');
assert.equal(api.search(foods,'2 yumurta',1)[0]?.name,'Yumurta','standalone count should find the ingredient, not a numbered recipe');
assert.equal(api.search(foods,'bir bardak su',1)[0]?.name,'Su','drinking water must be findable with a serving phrase');
assert.equal(api.search(foods,'su 250 ml',1)[0]?.name,'Su','trailing measurement should not hide plain water');
assert.equal(api.search(foods,'250ml su',1)[0]?.name,'Su','compact volume should resolve to water');
assert.equal(api.search(foods,'1,5 litre su',1)[0]?.name,'Su','decimal liters should resolve to water without inventing a volume');
assert.equal(api.search(foods,'1.5 bardak su',1)[0]?.name,'Su','decimal cups should not block water');
assert.equal(api.search(foods,'1/2 su bardağı su',1)[0]?.name,'Su','fractional cups must not be treated as food names');
assert.equal(api.search(foods,'1 büyük yumurta',1)[0]?.name,'Yumurta','size descriptors paired with count are not food names');
assert.equal(api.search(foods,'1 büyük boy yumurta',1)[0]?.name,'Yumurta','a natural size phrase must not hide eggs');
assert.equal(api.search(foods,'yarım dilim yoğurt',1)[0]?.name,'Yoğurt, sade','spelled fraction plus portion should simplify without a gram assumption');
assert.equal(api.search(foods,'1,5 kase yoğurt',1)[0]?.name,'Yoğurt, sade','decimal Turkish portion should simplify correctly');
assert.equal(api.foodQuery('yarım yağlı süt'),'yarim yagli sut','fat-content words must not be mistaken for serving fractions');
// A fat percentage describes the FOOD, not a portion count. Removing 2 from
// "2% süt" selects whole milk instead of the sourced 2% reduced-fat record.
const milkPercent=[{name:'Milk, whole',language:'en',id:'usda-whole',kcal:61},
  {name:'Milk, reduced fat (2%)',language:'en',id:'usda-2705386',kcal:50}];
assert.equal(api.foodQuery('2% süt'),'2 sut','leading fat percentage must survive amount simplification');
assert.equal(api.foodQuery('%2 süt'),'2 sut','Turkish percent prefix must survive amount simplification');
assert.equal(api.foodQuery('1 bardak %2 süt'),'2 sut','remove serving amount but retain the milk fat percentage');
assert.equal(api.foodQuery('2 bardak %2 süt'),'2 sut','a serving amount equal to the fat percentage must still be stripped');
assert.equal(api.foodQuery('2% süt 2 adet'),'2 sut','a trailing amount equal to the percentage must still be stripped');
assert.equal(api.foodQuery('2% süt 2 bardak'),'2 sut','a trailing volume equal to the percentage must still be stripped');
assert.equal(api.foodQuery('3,25% süt'),'3 25 sut','fractional fat percentage must retain its component decimals for sourced matching');
assert.equal(api.foodQuery('3.25% milk'),'3 25 milk','English point-decimal percentage must not become 325 percent');
for(const query of ['2% süt','%2 süt','2% milk','1 bardak %2 süt','2 bardak %2 süt','2% süt 2 adet'])
  assert.equal(api.search(milkPercent,query,1)[0]?.name,'Milk, reduced fat (2%)',
    'fat percentage must not silently fall back to whole milk: '+query);
assert.equal(api.foodQuery('su 250ml'),'su','compact trailing volume should be removed from product search only');
assert.equal(api.foodQuery('1,5 litre su'),'su','search must not turn decimal liters into the product name');
assert.equal(api.search(foods,'sulu köfte',1)[0]?.name,'Sulu köfte','portion simplification must not strip food words');
assert.equal(api.search(foods,'ulker biskuvi')[0].name,'Bisküvi');
assert.equal(api.search(foods,'yogurt')[0].name,'Yoğurt, sade');
assert.equal(api.search(foods,'yumrta')[0].name,'Yumurta');
assert.deepEqual(api.search(foods,'xxx'),[]);
assert.equal(api.search(foods,'',3).length,3);
const english=[
  {name:'Eggplant, cooked, boiled',language:'en'},
  {name:'Egg, whole, boiled or poached',language:'en'},
  {name:'Egg, whole, raw',language:'en'},
  {name:'Chicken, meat, cooked',language:'en'},
  {name:'Water, tap',language:'en'},
  {name:'Watercress, raw',language:'en'},
  {name:'Milk, whole',language:'en'},
  {name:'Milkshake, chocolate',language:'en'},
  {name:'Rice, cooked',language:'en'},
  {name:'Zucchini, raw',language:'en'},
  {name:'Pumpkin, raw',language:'en'},
  {name:'Beef, cooked',language:'en'},
  {name:'Lamb, cooked',language:'en'},
  {name:'Barkodlu ürün',barcode:'8691234567890',language:'tr'}
];
const unchanged=JSON.stringify(english);
assert.deepEqual(api.search(english,'haşlanmış yumurta').map(x=>x.name),['Egg, whole, boiled or poached']);
assert.deepEqual(api.search(english,'çiğ yumurta').map(x=>x.name),['Egg, whole, raw']);
assert.deepEqual(api.search(english,'pişmiş tavuk').map(x=>x.name),['Chicken, meat, cooked']);
assert.deepEqual(api.search(english,'su').map(x=>x.name),['Water, tap']);
assert.deepEqual(api.search(english,'süt').map(x=>x.name),['Milk, whole']);
assert.deepEqual(api.search(english,'pirinç').map(x=>x.name),['Rice, cooked']);
assert.deepEqual(api.search(english,'kabak').map(x=>x.name).sort(),['Pumpkin, raw','Zucchini, raw']);
assert.ok(api.search(english,'et').some(x=>x.name==='Beef, cooked'));
assert.ok(api.search(english,'et').some(x=>x.name==='Lamb, cooked'));
assert.deepEqual(api.search(english,'yumrta').map(x=>x.name),['Egg, whole, raw','Egg, whole, boiled or poached']);
assert.equal(api.search(english,'8691234567890')[0].name,'Barkodlu ürün');
assert.equal(JSON.stringify(english),unchanged,'search must never modify imported source records');
// Everyday Turkish beverages and foods must resolve to the actual sourced food,
// not an alcoholic drink or an absent result when the USDA catalog has a record.
const common=[
  {name:'Olive oil',language:'en'},
  {name:'Oil, olive, salad or cooking',language:'en'},
  {name:'Ice cream, vanilla',language:'en'},
  {name:'Ice cream, NFS',language:'en'},
  {name:'Ice cream cake',language:'en'},
  {name:'Vodka and soda',language:'en'},
  {name:'Beverages, carbonated, club soda',language:'en'},
  {name:'Beverages, GEROLSTEINER, naturally sparkling mineral water',language:'en'}
];
const bottled=[{name:'Water, bottled, plain',language:'en'},{name:'Water, tap',language:'en'}];
assert.equal(api.search(bottled,'şişe su',1)[0]?.name,'Water, bottled, plain','actual bottled source record should be searchable in Turkish');
assert.notEqual(api.search([...foods,{name:'Salad, garden',language:'en'}],'salata',1)[0]?.name,'Salatalık','salad query must not recommend cucumber first');
assert.equal(api.search([{name:'Salatalık'},{name:'Ahtapot salatası'},{name:'Salad dressing, coleslaw',language:'en'}],'salata',1)[0]?.name,'Ahtapot salatası',
  'a salad query must not prioritize cucumber or high-calorie salad dressing');
assert.equal(api.search(common,'zeytinyağı',1)[0]?.name,'Olive oil');
assert.equal(api.search(common,'zeytin yağı',1)[0]?.name,'Olive oil');
assert.equal(api.search(common,'2 yemek kaşığı zeytinyağı',1)[0]?.name,'Olive oil','common tablespoon quantities must find official oil');
assert.equal(api.search(common,'1 tatlı kaşığı zeytin yağı',1)[0]?.name,'Olive oil','dessert spoon phrase must find official oil');
assert.equal(api.search(common,'100g zeytinyağı',1)[0]?.name,'Olive oil','compact grams must find official oil');
assert.equal(api.search(common,'dondurma',1)[0]?.name,'Ice cream, NFS',
  'plain ice cream should precede ice cream cake');
assert.equal(api.search(common,'maden suyu',1)[0]?.name,common[7].name);
assert.equal(api.search(common,'gazlı su',1)[0]?.name,'Beverages, carbonated, club soda');
assert.equal(api.search(common,'sade soda',1)[0]?.name,'Beverages, carbonated, club soda');
assert.equal(api.search(common,'soda',1)[0]?.name,'Beverages, carbonated, club soda',
  'plain soda must rank before alcoholic soda drinks');
const softDrinks=[{name:'Soft drink, cola, diet',language:'en'},{name:'Soft drink, NFS',language:'en'},{name:'Soft drink, cola',language:'en'}];
assert.equal(api.search(softDrinks,'gazoz',1)[0]?.name,'Soft drink, NFS','generic soda should prioritize the source generic drink rather than diet cola');
const safeDrinks=[{name:'Rum and cola',language:'en'},{name:'Soft drink, cola',language:'en'},{name:'Vodka and cola',language:'en'}];
assert.equal(api.search(safeDrinks,'kola',1)[0]?.name,'Soft drink, cola','Turkish cola must not resolve to an alcoholic mixture');
assert.equal(api.search(safeDrinks,'1 şişe kola',1)[0]?.name,'Soft drink, cola','bottle query must resolve to source cola without guessing bottle mass');
assert.equal(api.search([{name:'Potato, french fries, NFS',language:'en'}],'patates kızartması',1)[0]?.name,'Potato, french fries, NFS');
assert.equal(api.search([{name:'Apple juice, 100%',language:'en'}],'elma suyu',1)[0]?.name,'Apple juice, 100%');
// Test source matches against exact names actually present in the shipped USDA
// dataset. A translated query must not silently create a Turkish recipe or
// promote a nearby ingredient into an equivalent prepared dish.
const familiarSources=[
  ['mercimek çorbası','Soup, lentil'],
  ['2 kase mercimek çorbası','Soup, lentil'],
  ['çorbası mercimek','Soup, lentil'],
  ['Türk kahvesi','Coffee, Turkish'],
  ['filtre kahve','Coffee, brewed'],
  ['çay','Tea, hot, leaf, black'],
  ['limonata','Lemonade, fruit juice drink'],
  ['portakal suyu','Orange juice, 100%, NFS'],
  ['pirinçli yaprak sarma','Grape leaves stuffed with rice'],
  ['pirinçli etsiz biber dolması','Stuffed pepper, with rice, meatless']
];
require('../usda-foods.js');
const official=globalThis.KaloriUSDAFoods.foods;
// The existing measured raw spinach, lettuce and watermelon are meaningful
// Turkish food searches.  "Taze ıspanak" must not silently select cooked
// spinach with added oil (63 kcal/100g) when raw is 27 kcal/100g; a bare
// fresh-lettuce/watermelon search should not return an empty catalog.
for(const [query,id,name,kcal,macros,grams,turkish] of [
  ['taze ıspanak','usda-2709614','Spinach, raw',27,[2.85,2.41,0.62],[10,13,50,0.6,25],'Çiğ ıspanak'],
  ['taze marul','usda-2709789','Lettuce, raw',20,[0.92,3.69,0.1],[8,539,70,18,35],'Çiğ marul'],
  ['taze karpuz','usda-2709270','Watermelon, raw',30,[0.61,7.55,0.15],[6000,325,5200,432,78,15,3200,15,218,155,1300],'Çiğ karpuz']
]){
  const original=official.find(food=>food.id===id);
  assert.ok(original&&original.name===name&&original.kcal===kcal,
    `${query}: authentic USDA FNDDS raw source record, without invented calories`);
  const snapshot=JSON.stringify(original);
  const found=api.search(official,query,1)[0];
  assert.equal(found?.id,id,`${query}: source whole raw produce, not oil-cooked food or missing result`);
  assert.equal(found.name,name,`${query}: original English food name is immutable`);
  assert.equal(found.source,'USDA FNDDS 2021-2023');
  assert.deepEqual([found.protein,found.carbs,found.fat],macros);
  assert.deepEqual(found.portions.map(portion=>portion.grams),grams,
    `${query}: actual source portion grams are immutable`);
  assert.ok(api.displayLabel(found).startsWith(turkish+' ('),
    `${query}: show Turkish raw qualifier alongside original USDA source name`);
  assert.equal(api.search(official,`1 adet ${query}`,1)[0]?.id,id,
    `${query}: a counted query does not invent a serving size`);
  assert.equal(JSON.stringify(original),snapshot,`${query}: do not mutate raw source food`);
}
assert.notEqual(api.search(official,'ıspanak yağlı pişmiş',1)[0]?.id,'usda-2709614',
  'explicitly oil-cooked spinach must not masquerade as the raw food');
assert.equal(api.search(official,'Spinach, fresh, cooked with oil',1)[0]?.id,'usda-2709618',
  'the real 63 kcal/100g oil-cooked spinach must stay searchable by its original source title');
// A Turkish request for *fresh* okra, green beans, corn or asparagus must
// surface the authentic raw USDA source; "fresh" in oil-cooked recipes is
// not evidence that a prepared dish has the nutrition of the raw produce.
for(const [query,id,name,kcal,macros,grams] of [
  ['taze bamya','usda-169260','Okra, raw',33,[1.93,7.45,0.19],[100,95]],
  ['taze fasulye','usda-2709769','Green beans, raw',40,[1.97,7.41,0.28],[55,100,6]],
  ['taze mısır','usda-2709783','Corn, raw',86,[3.27,18.7,1.35],[105,75,150]],
  ['taze kuşkonmaz','usda-2709767','Asparagus, raw',20,[2.2,3.88,0.12],[4,68,16,135]]
]){
  const original=official.find(food=>food.id===id);
  assert.ok(original,`${query}: shipped USDA source exists`);
  const before=JSON.stringify(original);
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,id,`${query}: raw USDA food precedes oil-cooked recipes`);
  assert.equal(result.name,name,`${query}: original source English name remains`);
  assert.equal(result.kcal,kcal,`${query}: original USDA energy`);
  assert.deepEqual([result.protein,result.carbs,result.fat],macros,
    `${query}: source macronutrients are not approximations`);
  assert.deepEqual(result.portions.map(portion=>portion.grams),grams,
    `${query}: original source portion grams are preserved`);
  assert.equal(JSON.stringify(original),before,`${query}: no raw food modification`);
  assert.equal(api.search(official,`1 adet ${query}`,1)[0]?.id,id,
    `${query}: a count in query must not invent a gram weight`);
}
assert.notEqual(api.search(official,'bamya yağda pişmiş',1)[0]?.id,'usda-169260',
  'explicit oil-cooked okra must remain distinct from the raw source');
// The shipped USDA catalogue has independently measured *raw* globe
// artichoke, leek, Brussels sprouts and radish. Turkish 'taze' searches
// currently return nothing although real source portions exist. The globe
// artichoke must never inherit the nutrition of Jerusalem artichokes, and
// fresh Brussels sprouts must never borrow calories from a fat-added dish.
for(const [query,id,name,kcal,macros,grams,turkish] of [
  ['taze enginar','usda-169205','Artichokes, (globe or french), raw',47,[3.27,10.51,0.15],[128,162],'Çiğ enginar'],
  ['taze pırasa','usda-169246','Leeks, (bulb and lower leaf-portion), raw',61,[1.5,14.15,0.3],[89,89,6],'Çiğ pırasa'],
  ['taze brüksel lahanası','usda-2709772','Brussels sprouts, raw',43,[3.38,8.95,0.3],[45,20,90],'Çiğ Brüksel lahanası'],
  ['taze turp','usda-169276','Radishes, raw',16,[0.68,3.4,0.1],[116,9,4.5,1,2,58],'Çiğ turp']
]){
  const original=official.find(food=>food.id===id);
  assert.ok(original&&original.name===name&&original.kcal===kcal,
    `${query}: original USDA raw source exists without inferred nutrition`);
  const before=JSON.stringify(original);
  const found=api.search(official,query,1)[0];
  assert.equal(found?.id,id,`${query}: raw source must not be replaced by cooked or missing food`);
  assert.equal(found.name,name,`${query}: unchanged English source name`);
  assert.deepEqual([found.protein,found.carbs,found.fat],macros,
    `${query}: original source macros remain exact`);
  assert.deepEqual(found.portions.map(portion=>portion.grams),grams,
    `${query}: preserve real source gram portions`);
  assert.ok(api.displayLabel(found).startsWith(turkish+' ('),
    `${query}: comprehensible Turkish label retains source English title`);
  assert.equal(api.search(official,`1 adet ${query}`,1)[0]?.id,id,
    `${query}: counted query must not invent portion weight`);
  assert.equal(JSON.stringify(original),before,`${query}: no mutation of authentic USDA source`);
}
assert.equal(api.search(official,'Jerusalem-artichokes, raw',1)[0]?.id,'usda-169236',
  'real Jerusalem artichokes must stay distinct from raw globe artichokes');
assert.equal(api.search(official,'Brussels sprouts, fresh, cooked, fat added',1)[0]?.id,'usda-2709884',
  'fat-added cooked Brussels sprouts remain a separate real source');
// The shipped USDA archive contains real, differently prepared cucumber
// pickles, but none is discoverable from the Turkish word "turşu". A generic
// request must remain NFS, while a cucumber request offers labelled source
// variants; never assume sugar, dill, salt or a Turkish recipe.
for(const [query,id,name,kcal] of [
  ['turşu','usda-2710097','Pickles, NFS',14],
  ['ekşi salatalık turşusu','usda-169379','Pickles, cucumber, sour',11],
  ['tatlı salatalık turşusu','usda-169378','Pickles, cucumber, sweet (includes bread and butter pickles)',91],
  ['dereotlu salatalık turşusu','usda-168558','Pickles, cucumber, dill or kosher dill',12]
]){
  const match=api.search(official,query,1)[0];
  assert.equal(match?.id,id,`${query}: choose the exact sourced pickle and preparation`);
  assert.equal(match.name,name,`${query}: retain the original USDA name`);
  assert.equal(match.kcal,kcal,`${query}: retain kcal/100g without estimating a recipe`);
  assert.match(match.source,/^USDA (FNDDS|SR Legacy) /);
  assert.ok(match.portions.some(p=>p.grams>0),`${query}: retain source portion grams`);
  assert.ok(api.displayLabel(match).includes(name),`${query}: preserve source identity in Turkish UI`);
}
const cucumberPickles=api.search(official,'salatalık turşusu',20).map(food=>food.id);
assert.ok(cucumberPickles.includes('usda-169379'),'plain cucumber pickles must offer sour source without assuming it');
assert.ok(cucumberPickles.includes('usda-169378'),'plain cucumber pickles must offer sweet source without silently omitting it');
assert.equal(api.search(official,'1 adet turşu',1)[0]?.id,'usda-2710097',
  'a counted pickle query must not invent a gram weight');
// Turkey's cooking herbs already have original USDA SR Legacy measured
// sources. Turkish lookups currently miss the distinct fresh/dried rosemary,
// crumbled bay leaf and ground sage entirely. Never substitute a brewed tea
// for a ground spice or invent an unspecified herb preparation/portion.
for(const [query,id,name,kcal] of [
  ['taze biberiye','usda-173473','Rosemary, fresh',131],
  ['kuru biberiye','usda-171333','Spices, rosemary, dried',331],
  ['defne yaprağı','usda-170917','Spices, bay leaf',313],
  ['öğütülmüş adaçayı','usda-170935','Spices, sage, ground',315]
]){
  const record=api.search(official,query,1)[0];
  assert.equal(record?.id,id,`source-backed Turkish herb search: ${query}`);
  assert.equal(record.name,name,`original USDA English herb name for ${query}`);
  assert.equal(record.kcal,kcal,`unmodified source kcal/100g for ${query}`);
  assert.equal(record.source,'USDA SR Legacy 2018',`official herb provenance for ${query}`);
  assert.ok(record.portions.some(portion=>Number.isFinite(portion.grams)&&portion.grams>0),
    `original USDA measured portion grams for ${query}`);
  assert.ok(api.displayLabel(record).includes(name),`show English source next to Turkish herb name: ${query}`);
}
const rosemaryTypes=api.search(official,'biberiye',10).map(food=>food.id);
assert.ok(rosemaryTypes.includes('usda-173473')&&rosemaryTypes.includes('usda-171333'),
  'unqualified rosemary must offer both real fresh and dried sources, without assuming preparation');
// Real, distinct USDA SR Legacy seasoning sources are present already, but
// Turkish names can return nothing or -- for muskat -- muskrat meat/wine.
// Do not turn a fresh herb into a dried spice or a nutmeg into nutmeg butter.
for(const [query,id,name,kcal] of [
  ['karabiber','usda-170931','Spices, pepper, black',251],
  ['toz karabiber','usda-170931','Spices, pepper, black',251],
  ['kuru kekik','usda-170938','Spices, thyme, dried',276],
  ['taze kekik','usda-173470','Thyme, fresh',101],
  ['taze kişniş','usda-169997','Coriander (cilantro) leaves, raw',23],
  ['kuru kişniş yaprağı','usda-170921','Spices, coriander leaf, dried',279],
  ['kişniş tohumu','usda-170922','Spices, coriander seed',298],
  ['toz karanfil','usda-171321','Spices, cloves, ground',274],
  ['öğütülmüş muskat','usda-171326','Spices, nutmeg, ground',525],
  ['muskat','usda-171326','Spices, nutmeg, ground',525],
  ['muskat yağı','usda-172335','Oil, nutmeg butter',884]
]){
  const match=api.search(official,query,1)[0];
  assert.equal(match?.id,id,`${query}: source seasoning, not unrelated meat/wine or preparation`);
  assert.equal(match.name,name,`${query}: retain original English source food name`);
  assert.equal(match.kcal,kcal,`${query}: retain sourced kcal/100g`);
  assert.match(match.source,/^USDA SR Legacy /);
  assert.ok(match.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0),
    `${query}: retain actual USDA source portion weights`);
  assert.ok(api.displayLabel(match).includes(name),`${query}: show original English identity`);
}
assert.equal(api.search(official,'1 çay kaşığı kuru kekik',1)[0]?.id,'usda-170938',
  'a teaspoon in a search does not authorize a fabricated gram conversion');
assert.equal(api.search(official,'2 çay kaşığı karabiber',1)[0]?.id,'usda-170931',
  'search should find the sourced ingredient without converting its serving');
assert.notEqual(api.search(official,'muskat yağı',1)[0]?.id,'usda-171326',
  'an explicitly requested nutmeg oil is not the ground nutmeg spice');
assert.deepEqual(new Set(api.search(official,'kekik',10).map(f=>f.id)),
  new Set(['usda-170938','usda-173470']),
  'unqualified thyme must offer real fresh AND dried source choices, not guess the preparation');
assert.ok(api.search(official,'kişniş',10).some(f=>f.id==='usda-170922'),
  'unqualified coriander should offer the real seed among source choices');
assert.ok(api.search(official,'kişniş',10).some(f=>f.id==='usda-169997'),
  'unqualified coriander should also offer the real fresh leaf source');
assert.equal(api.search(official,'karanfil',1)[0]?.id,'usda-171321',
  'generic spice lookup should show its explicitly ground source, not fabricate a whole clove');
// Turkish nane is neither English "cane" syrup nor "nance" fruit. The
// shipped USDA catalogue has two distinct fresh mint species and dried
// spearmint; source kcal/portions must remain distinct rather than guessing
// a single nane energy value or assigning a bundle/teaspoon gram weight.
for(const [id,name,kcal] of [
  ['usda-172239','Spearmint, dried',285],
  ['usda-173474','Peppermint, fresh',70],
  ['usda-173475','Spearmint, fresh',44]
]){
  const food=official.find(item=>item.id===id);
  assert.equal(food?.name,name,'original USDA mint source record exists: '+id);
  assert.equal(food.kcal,kcal,'original USDA mint source nutrition remains unchanged: '+id);
  assert.equal(food.source,'USDA SR Legacy 2018','mint must remain source-backed: '+id);
  assert.ok(food.portions.some(portion=>Number.isFinite(portion.grams)&&portion.grams>0),
    'original mint source portions must survive: '+id);
  assert.ok(api.displayLabel(food).includes(name),'mint label must preserve English source name: '+id);
}
const genericMint=api.search(official,'nane',10).map(food=>food.id);
for(const id of ['usda-172239','usda-173474','usda-173475']){
  assert.ok(genericMint.includes(id),'generic Turkish nane must show distinct fresh/dried source: '+id);
}
assert.equal(api.search(official,'kuru nane',1)[0]?.id,'usda-172239',
  'explicit dried mint must select the original dried spearmint, not fresh or candy');
for(const id of ['usda-173474','usda-173475']){
  assert.ok(api.search(official,'taze nane',10).some(food=>food.id===id),
    'explicit fresh mint must expose both original fresh sources: '+id);
}
assert.ok(api.search(official,'1 demet nane',10).some(food=>food.id==='usda-173475'),
  'a bundle in a Turkish query must find a source food without inventing bundle grams');
assert.equal(api.search(official,'mint julep',1)[0]?.id,'usda-2710643',
  'the original mint cocktail must remain separately searchable in English');
// Turkey's 'hurma' (date) and 'cennet/Trabzon hurması' (persimmon)
// are DIFFERENT sourced fruits; fresh/dried and Medjool/Deglet Noor
// are also different original FDC foods. Do not infer interchangeable
// energy values or a gram amount from a Turkish serving phrase.
for(const [query,id,name,kcal] of [
  ['hurma','usda-2709203','Date',282],
  ['Medjool hurma','usda-168191','Dates, medjool',277],
  ['Deglet Noor hurma','usda-171726','Dates, deglet noor',282],
  ['cennet hurması','usda-2709259','Persimmon, raw',70],
  ['Trabzon hurması','usda-2709259','Persimmon, raw',70],
  ['kuru cennet hurması','usda-2709209','Persimmon, dried',374],
  ['kuru Trabzon hurması','usda-2709209','Persimmon, dried',374],
  ['kimyon','usda-170923','Spices, cumin seed',375],
  ['tarçın','usda-171320','Spices, cinnamon, ground',247],
  ['zerdeçal','usda-172231','Spices, turmeric, ground',312],
  ['kırmızı toz biber','usda-171329','Spices, paprika',282],
  ['toz kırmızı biber','usda-171329','Spices, paprika',282]
]){
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,id,`${query}: use the exact source fruit/spice and preparation`);
  assert.equal(result.name,name,`${query}: do not change original USDA name`);
  assert.equal(result.kcal,kcal,`${query}: preserve source kcal/100g`);
  assert.match(result.source,/^USDA (FNDDS|SR Legacy) /);
  assert.ok(result.portions.some(p=>p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: retain source-weight portions; do not fabricate grams`);
  assert.ok(api.displayLabel(result).includes(name),`${query}: show English source identity`);
}
assert.equal(api.search(official,'2 adet cennet hurması',1)[0]?.id,'usda-2709259',
  'serving phrase must not convert the amount into a made-up gram weight');
assert.equal(api.search(official,'kuru cennet hurması',1)[0]?.id,'usda-2709209',
  'dried persimmon must not inherit raw persimmon kcal');
assert.notEqual(api.search(official,'kırmızı biber',1)[0]?.id,'usda-171329',
  'raw red pepper must not be silently treated as ground paprika spice');
// Everyday Turkish seed/nut searches are absent even though the ORIGINAL
// USDA archive already contains exact generic, salted, unsalted and boiled
// products. Distinct preparation/source energy and measured gram portions
// must survive; do not invent an unspecified Turkish package or recipe.
for(const [query,id,name,kcal] of [
  ['kabak çekirdeği','usda-2707579','Pumpkin seeds, NFS',574],
  ['tuzlu kabak çekirdeği','usda-2707580','Pumpkin seeds, salted',567],
  ['tuzsuz kabak çekirdeği','usda-2707581','Pumpkin seeds, unsalted',574],
  ['yer fıstığı','usda-2707512','Peanuts, NFS',587],
  ['haşlanmış yer fıstığı','usda-2707513','Peanuts, boiled',318],
  ['tuzlu kavrulmuş yer fıstığı','usda-2707515','Peanuts, roasted, salted',599],
  ['tuzsuz kavrulmuş yer fıstığı','usda-2707516','Peanuts, roasted, unsalted',599],
  ['susam','usda-2707586','Sesame seeds',631],
  ['chia tohumu','usda-2707590','Chia seeds',486],
  ['keten tohumu','usda-169414','Seeds, flaxseed',534]
]){
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,id,`${query}: identify the existing source seed/nut and preparation`);
  assert.equal(result.name,name,`${query}: original English source name unchanged`);
  assert.equal(result.kcal,kcal,`${query}: exact USDA kcal/100g, never guessed`);
  assert.match(result.source,/^USDA (FNDDS|SR Legacy) /);
  assert.ok(result.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: preserve a labelled source gram portion`);
  assert.ok(api.displayLabel(result).includes(name),`${query}: retain original English source in Turkish display`);
}
assert.equal(api.search(official,'1 avuç tuzsuz kabak çekirdeği',1)[0]?.id,'usda-2707581',
  'portion text must filter, not fabricate a handful gram equivalent');
assert.equal(api.search(official,'Flaxseed oil',1)[0]?.id,'usda-2710185',
  'the distinct sourced flaxseed oil must remain searchable');
// Kestane, Antep fıstığı and ay çekirdeği are familiar Turkish food searches,
// yet the shipped USDA data already has distinct measured generic/salted
// records. Do not substitute an unspecified seed for a salt-qualified one.
for(const [query,id,name,kcal] of [
  ['kestane','usda-2707499','Chestnuts',245],
  ['Antep fıstığı','usda-2707527','Pistachio nuts, NFS',572],
  ['ay çekirdeği','usda-2707585','Sunflower seeds, NFS',582],
  ['ayçiçeği çekirdeği','usda-2707585','Sunflower seeds, NFS',582],
  ['tuzlu Antep fıstığı','usda-2707528','Pistachio nuts, salted',576],
  ['tuzsuz Antep fıstığı','usda-2707530','Pistachio nuts, unsalted',582],
  ['tuzlu ay çekirdeği','usda-2707583','Sunflower seeds, plain, salted',575],
  ['tuzsuz ay çekirdeği','usda-2707582','Sunflower seeds, plain, unsalted',582]
]){
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,id,`${query}: the exact source ingredient and salt qualifier must be found`);
  assert.equal(result.name,name,`${query}: retain the source English identity`);
  assert.equal(result.kcal,kcal,`${query}: retain source kcal/100 g without calculation`);
  assert.match(result.source,/^USDA (FNDDS|SR Legacy) /);
  assert.ok(result.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: show only measured USDA source portion grams`);
  assert.ok(api.displayLabel(result).includes(name),`${query}: Turkish presentation must show source identity`);
}
assert.equal(api.search(official,'1 avuç tuzsuz Antep fıstığı',1)[0]?.id,'usda-2707530',
  'a user serving expression is a search filter, not an invented gram weight');
assert.equal(api.search(official,'Sunflower seeds, flavored',1)[0]?.id,'usda-2707584',
  'distinct original flavored seeds remain independently searchable');
// Turkish herb and vegetable searches currently hide genuine measured USDA
// ingredients. They must not collapse into unrelated fuzzy food matches or
// treat a dried herb as a fresh sprig with the same grams/kcal.
for(const [query,id,name,kcal] of [
  ['maydanoz','usda-2709796','Parsley, raw',36],
  ['dereotu','usda-172233','Dill weed, fresh',43],
  ['roka','usda-169387','Arugula, raw',25],
  ['enginar','usda-2709766','Artichoke',53],
  ['kuru maydanoz','usda-170930','Spices, parsley, dried',292],
  ['kuru dereotu','usda-171322','Spices, dill weed, dried',253]
]){
  const source=api.search(official,query,1)[0];
  assert.equal(source?.id,id,`${query}: genuine USDA herb/vegetable source, not an unrelated product`);
  assert.equal(source.name,name,`${query}: source English name must remain intact`);
  assert.equal(source.kcal,kcal,`${query}: source kcal/100 g must not be inferred`);
  assert.ok(source.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0),
    `${query}: original source portion weights must remain intact`);
}
// Familiar Turkish greens and vegetables are absent from the current
// translation index despite exact, measured USDA sources in this catalogue.
// Return the actual RAW record visibly identified as such; never invent a
// cooked recipe, estimated kcal or household weight for a bare Turkish name.
for(const [query,id,name,kcal] of [
  ['pazı','usda-2709574','Chard, raw',19],
  ['bamya','usda-169260','Okra, raw',33],
  ['semizotu','usda-169274','Purslane, raw',20],
  ['kuşkonmaz','usda-2709767','Asparagus, raw',20]
]){
  const source=api.search(official,query,1)[0];
  assert.equal(source?.id,id,`${query}: use the actual raw USDA vegetable, not an unrelated result`);
  assert.equal(source.name,name,`${query}: the original source name remains unchanged`);
  assert.equal(source.kcal,kcal,`${query}: keep source kcal/100 g rather than inventing nutrition`);
  assert.match(source.source,/^USDA (FNDDS|SR Legacy) /);
  assert.ok(source.portions.some(p=>p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: preserve a labelled USDA portion with its original measured grams`);
  assert.ok(api.displayLabel(source).includes(name),`${query}: Turkish display must retain the English source`);
}
for(const [query,id] of [
  ['1 demet pazı','usda-2709574'],
  ['2 adet bamya','usda-169260'],
  ['1 avuç semizotu','usda-169274'],
  ['kuşkonmaz 100 g','usda-2709767'],
  ['çiğ pazı','usda-2709574'],
  ['çiğ bamya','usda-169260']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: a serving/explicit raw phrase must find its source without inventing grams`);
// Source-specific Turkish root/stalk, raw/dried herb and squash identities:
// bare source terms currently return nothing, or a prepared salad above the
// actually measured ingredient. Neither a celeriac root nor a basil spice
// can silently be replaced with the stalk/fresh herb's different nutrition.
for(const [query,id,name,kcal] of [
  ['kereviz','usda-170400','Celeriac, raw',42],
  ['kereviz kökü','usda-170400','Celeriac, raw',42],
  ['kereviz sapı','usda-2709778','Celery, raw',17],
  ['balkabağı','usda-168448','Pumpkin, raw',26],
  ['bal kabağı','usda-168448','Pumpkin, raw',26],
  ['yeşil soğan','usda-2709794','Onions, green, raw',32],
  ['taze soğan','usda-2709794','Onions, green, raw',32],
  ['fesleğen','usda-2709780','Basil, raw',23],
  ['kuru fesleğen','usda-171317','Spices, basil, dried',233],
  ['zencefil','usda-169231','Ginger root, raw',80]
]){
  const source=api.search(official,query,1)[0];
  assert.equal(source?.id,id,`${query}: exact genuine USDA root/green/herb source first`);
  assert.equal(source.name,name,`${query}: preserve original English source identity`);
  assert.equal(source.kcal,kcal,`${query}: use published kcal/100g, never derived values`);
  assert.match(source.source,/^USDA (FNDDS|SR Legacy) /);
  assert.ok(source.portions.some(p=>p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: original explicitly labelled source portion and gram weight required`);
  assert.ok(api.displayLabel(source).includes(name),`${query}: Turkish label must retain exact source name`);
}
for(const [query,id] of [
  ['1 demet taze soğan','usda-2709794'],
  ['çiğ kereviz','usda-170400'],
  ['100 g balkabağı','usda-168448'],
  ['1 demet fesleğen','usda-2709780'],
  ['2 dilim zencefil','usda-169231']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: search wording/quantity is not an invented household gram conversion`);
// Genuine fruit and grain records are also shipped offline but invisible to
// everyday Turkish queries. A fresh sweet cherry must not stand in for a sour
// cherry, a dry cherry, coconut milk, or an uncooked quinoa grain. All ID,
// kcal and source grams below are read from the ORIGINAL USDA source file.
for(const [query,id,name,kcal] of [
  ['ayva','usda-168163','Quinces, raw',57],
  ['böğürtlen','usda-2709273','Blackberries, raw',43],
  ['ahududu','usda-2709281','Raspberries, raw',57],
  ['kiraz','usda-2709231','Cherries, raw',71],
  ['vişne','usda-173954','Cherries, sour, red, raw',50],
  ['kuru kiraz','usda-2709199','Cherries, dried',333],
  ['hindistan cevizi','usda-2707500','Coconut, fresh',354],
  ['pişmiş kinoa','usda-168917','Quinoa, cooked',120],
  ['kuru kinoa','usda-168874','Quinoa, uncooked',368]
]){
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,id,`${query}: genuine source fruit/grain must be first`);
  assert.equal(result.name,name,`${query}: original source identity unchanged`);
  assert.equal(result.kcal,kcal,`${query}: exact kcal/100g from source, not guessed`);
  assert.match(result.source,/^USDA (FNDDS|SR Legacy) /);
  assert.ok(result.portions.some(p=>p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: use labelled source portion gram weights only`);
  assert.ok(api.displayLabel(result).includes(name),`${query}: keep original English name visible`);
}
for(const [query,id] of [
  ['1 adet ayva','usda-168163'],
  ['2 avuç böğürtlen','usda-2709273'],
  ['100 g vişne','usda-173954'],
  ['1 kase pişmiş kinoa','usda-168917']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: quantities only filter food names, never infer a serving weight`);
for(const [query,id] of [
  ['Coconut milk','usda-2705413'],
  ['Cherries, sour, red, canned, light syrup pack, solids and liquids','usda-173956'],
  ['Quinoa, fat added','usda-2708401']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: source preparation and variant remain independently reachable`);
for(const [query,id] of [
  ['Celery juice','usda-2709811'],['Onions, green, cooked','usda-2709953'],
  ['Spices, basil, dried','usda-171317'],['Ginger root, pickled','usda-2710082']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: explicitly different preparation remains independently searchable`);
for(const [query,id] of [
  ['1 demet maydanoz','usda-2709796'],
  ['2 dal dereotu','usda-172233'],
  ['yarım demet roka','usda-169387']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: a serving phrase finds the real source without guessing its gram weight`);
// Fresh Turkish cabbage, beetroot, cauliflower and green summer squash are
// the measured USDA raw foods, not pickles or oil-cooked dishes. The source
// FDC IDs, macros and real gram portions must remain untouched.
for(const [query,id,name,kcal,macros,grams] of [
  ['taze kabak','usda-2709808','Summer squash, green, raw',17,[1.21,3.11,0.32],[115,10,58,200]],
  ['taze karnabahar','usda-2709777','Cauliflower, raw',25,[1.92,4.97,0.28],[110,55,13,13]],
  ['taze lahana','usda-169975','Cabbage, raw',25,[1.28,5.8,0.1],[89,70,1248,33,908,23,714,15]],
  ['taze pancar','usda-2709770','Beets, raw',43,[1.61,9.56,0.17],[135,68,80]]
]){
  const original=official.find(food=>food.id===id),before=JSON.stringify(original);
  const source=api.search(official,query,1)[0];
  assert.equal(source?.id,id,`${query}: fresh should select original raw USDA food, not cooked or pickled`);
  assert.equal(source.name,name,`${query}: retain original English source name`);
  assert.deepEqual([source.kcal,source.protein,source.carbs,source.fat],[kcal,...macros],
    `${query}: retain source energy and macros`);
  assert.deepEqual(source.portions.map(portion=>portion.grams),grams,
    `${query}: preserve real source gram portions; never guess a unit weight`);
  assert.equal(JSON.stringify(original),before,`${query}: never mutate USDA catalogue`);
}
for(const [query,id] of [
  ['1 adet taze kabak','usda-2709808'],['taze yeşil kabak','usda-2709808'],
  ['1 kase taze karnabahar','usda-2709777'],['2 kase taze lahana','usda-169975'],
  ['1 porsiyon taze pancar','usda-2709770']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: a size/serving query must not invent grams or choose a cooked source`);
for(const [name,id] of [
  ['Summer squash, yellow or green, fresh, cooked with oil','usda-2709997'],
  ['Cabbage, japanese style, fresh, pickled','usda-169890'],
  ['Beets, fresh, cooked, fat added','usda-2709875']
])assert.equal(api.search(official,name,1)[0]?.id,id,
  `${name}: the distinct original cooked/pickled food must stay findable`);

// A fresh/raw Turkish ingredient must not resolve to a different measured
// oil-cooked USDA dish.  These are genuine offline source records, and no
// serving quantities, nutrients, or gram weights may be inferred from words.
for(const [query,id,name,kcal,protein,carbs,fat,grams] of [
  ['taze mantar','usda-2709793','Mushrooms, raw',31,2.9,4.13,0.35,[18,35,6,70]],
  ['taze bezelye','usda-2709797','Green peas, raw',81,5.42,14.4,0.4,[145,73]],
  ['taze roka','usda-169387','Arugula, raw',25,2.58,3.65,0.66,[2,10]],
  ['taze maydanoz','usda-2709796','Parsley, raw',36,2.97,6.33,0.79,[1,4,60]]
]){
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,id,`${query}: raw ingredient, not oil-cooked USDA food`);
  assert.equal(result.name,name,`${query}: original English source title`);
  assert.deepEqual([result.kcal,result.protein,result.carbs,result.fat],
    [kcal,protein,carbs,fat],`${query}: original USDA source nutrients`);
  assert.deepEqual(result.portions.map(p=>p.grams),grams,
    `${query}: preserve sourced real gram weights, including unknown-size portions`);
  assert.ok(api.displayLabel(result).includes(name),`${query}: expose source English identity`);
}
for(const [query,id] of [
  ['1 kase taze mantar','usda-2709793'],
  ['2 kase taze bezelye','usda-2709797'],
  ['1 demet taze roka','usda-169387'],
  ['1 demet taze maydanoz','usda-2709796']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: quantity words narrow the search without guessing portion grams`);
for(const [query,id] of [
  ['Mushrooms, fresh, cooked with oil','usda-2709941'],
  ['Green peas, fresh, cooked with oil','usda-2709966'],
  ['Mushrooms, raw','usda-2709793']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: distinct cooked preparation must remain searchable unchanged`);
// Dry fruit is not nutritionally interchangeable with fresh fruit: the
// shipped FNDDS/SR archive includes distinct measured raisins, dried
// apricots, prunes, figs and fresh figs, but their everyday Turkish names
// currently return no USDA hit. Never derive kcal or grams from fresh fruit.
for(const [query,id,name,kcal] of [
  ['kuru üzüm','usda-2709212','Raisins',299],
  ['kuru kayısı','usda-2709197','Apricot, dried',241],
  ['kuru erik','usda-2709211','Prune, dried',240],
  ['kuru incir','usda-174665','Figs, dried, uncooked',249],
  ['incir','usda-173021','Figs, raw',74]
]){
  const source=api.search(official,query,1)[0];
  assert.equal(source?.id,id,`${query}: select the genuine dry/fresh USDA fruit, not a missing result`);
  assert.equal(source.name,name,`${query}: preserve the unmodified English food title`);
  assert.equal(source.kcal,kcal,`${query}: keep the measured source kcal/100 g`);
  assert.match(source.source,/^USDA (FNDDS|SR Legacy) /);
  assert.ok(source.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: labelled source portion weights, never a guessed serving`);
  assert.ok(api.displayLabel(source).includes(name),`${query}: Turkish presentation retains the English source`);
}
for(const [query,id] of [
  ['1 avuç kuru üzüm','usda-2709212'],
  ['2 adet kuru kayısı','usda-2709197'],
  ['üzüm kurusu','usda-2709212'],
  ['kayısı kurusu','usda-2709197']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `${query}: common dry-fruit phrasing/amount remains a food lookup, not inferred grams`);
assert.equal(api.search(official,'üzüm',1)[0]?.id,'usda-2709237',
  'bare fresh grapes must not be silently replaced with raisins');
assert.equal(api.search(official,'kayısı',1)[0]?.id,'usda-2709221',
  'bare fresh apricot must not be silently replaced with dried apricot');
assert.equal(api.search(official,'erik',1)[0]?.id,'usda-2709265',
  'bare fresh plum must not be silently replaced with prunes');
// Five ordinary Turkish vegetable names currently yield no USDA result,
// although the shipped archive has real ingredient records and source grams.
// Do not offer an unrelated recipe ("turp" once fuzzy-matched Türk kahvesi)
// or manufacture a Turkish recipe, mass, or generic cooked/raw equivalence.
for(const [query,id,name,kcal] of [
  ['pırasa','usda-169246','Leeks, (bulb and lower leaf-portion), raw',61],
  ['pancar','usda-2709770','Beets, raw',43],
  ['turp','usda-2709803','Radish',16],
  ['bezelye','usda-2709797','Green peas, raw',81],
  ['lahana','usda-169975','Cabbage, raw',25]
]){
  const source=api.search(official,query,1)[0];
  assert.equal(source?.id,id,`${query}: real USDA vegetable should be accessible instead of an unrelated food or empty result`);
  assert.equal(source.name,name,`${query}: retain the exact USDA raw/unspecified description`);
  assert.equal(source.kcal,kcal,`${query}: nutrition must be from the actual source`);
  assert.match(source.source,/^USDA (FNDDS|SR Legacy) /);
  assert.ok(source.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: an authentic labelled source gram portion must remain`);
  assert.ok(api.displayLabel(source).includes(source.name),`${query}: show the English source alongside Turkish presentation`);
}
assert.equal(api.search(official,'pancar suyu',1)[0]?.id,'usda-2709682',
  'explicit beet juice is not interchangeable with raw beets');
assert.equal(api.search(official,'kırmızı lahana',1)[0]?.id,'usda-2709775',
  'red cabbage is distinct from unqualified raw cabbage');
assert.equal(api.search(official,'pişmiş pırasa',1)[0]?.id,'usda-168535',
  'explicit cooked leek remains a separate sourced food');
// Plain Turkish staple searches must not advertise a corn dog or lentil curry
// as the foundational food when the original FNDDS provides an exact raw /
// unspecified-preparation record with measured source portions. No invented
// kcal or recipe equivalences are allowed.
for(const [query,expectedId,expectedName,expectedKcal] of [
  ['mısır','usda-2709783','Corn, raw',86],
  ['mercimek','usda-2707423','Lentils, NFS',166]
]){
  const source=api.search(official,query,1)[0];
  assert.equal(source?.id,expectedId,`${query}: whole/unspecified food must precede unrelated recipe`);
  assert.equal(source.name,expectedName,`${query}: keep original USDA FNDDS source name`);
  assert.equal(source.kcal,expectedKcal,`${query}: source kcal/100g must not be inferred`);
  assert.match(source.source,/^USDA FNDDS/);
  assert.ok(source.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: at least one original source gram portion must survive`);
  assert.ok(api.displayLabel(source).includes(expectedName),'display must retain exact source name');
}
assert.equal(api.search(official,'corn dog',1)[0]?.id,'usda-2707044',
  'explicit corn dog is still a different and accessible sourced recipe');
assert.equal(api.search(official,'lentil curry',1)[0]?.id,'usda-2707431',
  'explicit lentil curry is still a different and accessible sourced recipe');
assert.equal(api.search(official,'mercimek çorbası',1)[0]?.id,'usda-2707462',
  'explicit lentil soup continues to use the original sourced recipe');
// The one-word Turkish ingredient queries must not prefer a flavored milk
// or a prepared salad solely because those English product titles start with
// the singular translated token. Both whole foods are already in our actual
// FNDDS archive, with distinct nutrition and measured source portion grams.
for(const [query,id,name,kcal] of [
  ['çilek','usda-2709283','Strawberries, raw',36],
  ['somon','usda-2706285','Fish, salmon, NFS',274]
]){
  const found=api.search(official,query,1)[0];
  assert.equal(found?.id,id,`${query}: simple food should precede prepared milk/salad products`);
  assert.equal(found.name,name,`${query}: original USDA food label is preserved`);
  assert.equal(found.kcal,kcal,`${query}: source nutrition must not be estimated`);
  assert.match(found.source,/^USDA FNDDS/);
  assert.ok(found.portions.some(p=>p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: a real labelled FNDDS gram portion remains available`);
}
assert.equal(api.search(official,'strawberry milk',1)[0]?.id,'usda-2705495',
  'explicit flavored strawberry milk search must still find the actual milk product');
assert.equal(api.search(official,'salmon salad',1)[0]?.id,'usda-2706826',
  'explicit salmon salad search must retain the actual prepared recipe');
assert.equal(api.search(official,'ızgara somon',1)[0]?.id,'usda-2706287',
  'explicit grilled salmon still selects the sourced cooked fish, not a generic raw assumption');
// The shipped USDA catalog contains basic grapes, eggplant and chickpeas,
// but bare Turkish searches currently select grape juice, a high-fat dip
// and chickpea flour respectively. These have substantially different real
// 100 g energy values and cannot be silently treated as the whole food.
for(const [query,id,name,kcal] of [
  ['üzüm','usda-2709237','Grapes, raw',83],
  ['patlıcan','usda-2709785','Eggplant, raw',25],
  ['nohut','usda-2707414','Chickpeas, NFS',211]
]){
  const found=api.search(official,query,1)[0];
  assert.equal(found?.id,id,`${query}: ordinary ingredient must precede its juice/dip/flour`);
  assert.equal(found.name,name,`${query}: original USDA food name must remain unchanged`);
  assert.equal(found.kcal,kcal,`${query}: nutrition must use the authentic source number`);
  assert.match(found.source,/^USDA FNDDS/);
  assert.ok(found.portions.some(p=>p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: source-labelled gram portions must remain intact`);
  assert.ok(api.displayLabel(found).includes(found.name),
    `${query}: human-readable Turkish label must retain the exact English source name`);
}
assert.equal(api.search([{id:'user-grape',name:'Üzüm',source:'user',kcal:null},...official],'üzüm',1)[0]?.id,'user-grape',
  'an exact personal grape entry with unknown energy must remain ahead of sourced alternatives');
for(const [query,id] of [
  ['üzüm suyu','usda-2709325'],
  ['eggplant dip','usda-2710049'],
  ['nohut unu','usda-174288']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  `explicit ${query} must still access its actual distinct source product`);
// Four everyday Turkish single-word ingredients have official generic/raw
// records, yet old prefix ranking favors onion dip, dried Asian mushrooms,
// oat milk and bean cake. These are nutritionally distinct actual foods.
for(const [query,id,name,kcal] of [
  ['soğan','usda-2709795','Onions, raw',38],
  ['mantar','usda-2709793','Mushrooms, raw',31],
  ['yulaf','usda-2708489','Oats, raw',379],
  ['fasulye','usda-2707347','Beans, NFS',189]
]){
  const found=api.search(official,query,1)[0];
  assert.equal(found?.id,id,`${query}: basic source food should precede a dip, drink or prepared recipe`);
  assert.equal(found.name,name,`${query}: the original USDA source name must not change`);
  assert.equal(found.kcal,kcal,`${query}: no nutritional data may be fabricated`);
  assert.match(found.source,/^USDA FNDDS/);
  assert.ok(found.portions.some(p=>p.grams>0&&p.label!=='Quantity not specified'),
    `${query}: real USDA portion gram weights must be retained`);
  assert.ok(api.displayLabel(found).includes(name),`${query}: translated display retains original source name`);
}
assert.equal(api.search(official,'yulaf sütü',1)[0]?.id,'usda-2705412',
  'explicit oat milk query still locates the real sourced liquid, not raw oats');
assert.equal(api.search(official,'onion dip',1)[0]?.id,'usda-2705622',
  'explicit onion dip must stay accessible instead of being renamed raw onion');
assert.equal(api.search(official,'mushroom soup',1)[0]?.id,'usda-172901',
  'an explicit prepared mushroom soup must stay available');
assert.equal(api.search(official,'bean cake',1)[0]?.id,'usda-2707409',
  'an explicit prepared bean product must stay available');
// Basic Turkish food names currently rank a high-calorie oil/paste/juice over
// the source's actual ingredient (e.g. "zeytin" -> 900 kcal olive oil rather
// than 116 kcal olives). Exact source names, kcal and source serving grams
// should be the first sourced result without rewriting nutritional records.
const basicIngredients=[
  ['badem','usda-2707485','Almonds, NFS',598],
  ['ceviz','usda-2707531','Walnuts, excluding honey roasted',730],
  ['fındık','usda-2707502','Hazelnuts',628],
  ['zeytin','usda-2710088','Olives, NFS',116],
  ['domates','usda-2709719','Tomatoes, raw',20],
  ['havuç','usda-2709660','Carrots, raw',44],
  ['patates püresi','usda-2709492','Potato, mashed, NFS',114]
];
for(const [query,expectedId,name,kcal] of basicIngredients){
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,expectedId,'basic ingredient must not be substituted by oil, juice or prepared recipe: '+query);
  assert.equal(result.name,name,'USDA original food name stays unchanged: '+query);
  assert.equal(result.kcal,kcal,'never fabricate basic ingredient kcal: '+query);
  assert.match(result.source,/^USDA FNDDS/,'real source provenance required: '+query);
  assert.ok(result.portions.some(portion=>Number.isFinite(portion.grams)&&portion.grams>0),
    'actual source gram portions must remain visible: '+query);
  assert.ok(api.displayLabel(result).includes(result.name),
    'localized search label must keep the original USDA name: '+query);
}
// A bare Turkish staple is not an American snack or a special species:
// corn dog (250), rice cake (392), or eel (273). FNDDS already includes
// an actual raw corn, generic cooked rice and unspecified-fish record.
for(const [query,id,name,kcal] of [
  ['mısır','usda-2709783','Corn, raw',86],
  ['pirinç','usda-2708402','Rice, cooked, NFS',129],
  ['balık','usda-2706224','Fish, NFS',238]
]){
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,id,`unqualified ${query} must not select a prepared snack/special species`);
  assert.equal(result.name,name,`the USDA source title remains exact for ${query}`);
  assert.equal(result.kcal,kcal,`the original kcal/100g remains unchanged for ${query}`);
  assert.match(result.source,/^USDA FNDDS /);
  assert.ok(result.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0),`published gram measures for ${query}`);
}
assert.equal(api.search(official,'mısır yağı',1)[0]?.id,'usda-2710183',
  'explicit Turkish corn-oil query must still find the real 900-kcal source, not raw corn');
assert.equal(api.search(official,'pirinç pilavı',1)[0]?.id,'usda-2709077',
  'explicit rice pilaf stays its own cooked prepared dish');
for(const [query,id] of [
  ['corn dog','usda-2707044'],['rice cake','usda-2708162'],['fish eel','usda-2706247']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  'explicit English source search must not disappear due to generic Turkish mapping: '+query);
// Source catalogue includes unqualified chicken, unspecified raw pepper and
// raw cauliflower. A bare Turkish lookup currently produces chicken feet,
// a branded fiber soy drink, or no match instead of those original records.
for(const [query,id,name,kcal] of [
  ['tavuk','usda-2705929','Chicken, NS as to part and cooking method, NS as to skin eaten',164],
  ['biber','usda-2709799','Peppers, raw, NFS',27],
  ['karnabahar','usda-2709777','Cauliflower, raw',25]
]){
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,id,`bare ${query} must prefer its source ingredient over unrelated foods`);
  assert.equal(result.name,name,`original USDA name for ${query}`);
  assert.equal(result.kcal,kcal,`original USDA energy for ${query}`);
  assert.match(result.source,/^USDA FNDDS /);
  assert.ok(result.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0),`original gram measures for ${query}`);
  assert.ok(api.displayLabel(result).includes(name),`preserve original English title for ${query}`);
}
// Turkish mantı is not automatically equivalent to USDA generic dumplings.
// Its old approximate Turkish recipe is retained only in quarantine.
assert.deepEqual(api.search(official,'mantı',3),[],
  'the word mantı must not fuzzily turn into an unrelated branded beverage');
require('../food-catalog.js');
assert.deepEqual(api.search([...globalThis.KaloriFoodCatalog.foods,...official],'mantı',1),[],
  'unlicensed recipe is absent; no false substitute');
assert.equal(api.search(globalThis.KaloriFoodCatalog.quarantined,'mantı',1)[0]?.name,'Mantı, yoğurtlu',
  'original recipe remains in quarantine without USDA misattribution');
for(const [query,id] of [
  ['chicken feet','usda-2706085'],['peppers hot raw','usda-2709798']
])assert.equal(api.search(official,query,1)[0]?.id,id,
  'explicit source-name search must still find its exact original record: '+query);
// These staple Turkish ingredient queries currently place grape juice,
// onion dip and cheese dip above the actual whole food. The source foods
// already exist with distinct FNDDS identities, energy and gram measures.
for(const [query,expectedId,expectedName,expectedKcal] of [
  ['üzüm','usda-2709237','Grapes, raw',83],
  ['soğan','usda-2709795','Onions, raw',38],
  ['peynir','usda-2705704','Cheese, NFS',381]
]){
  const found=api.search(official,query,1)[0];
  assert.equal(found?.id,expectedId,`whole food must precede juice/dips for ${query}`);
  assert.equal(found.name,expectedName,`source identity stays exact for ${query}`);
  assert.equal(found.kcal,expectedKcal,`source energy stays exact for ${query}`);
  assert.match(found.source,/^USDA FNDDS /);
  assert.ok(found.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0),`real gram measure for ${query}`);
}
assert.equal(api.search(official,'üzüm suyu',1)[0]?.id,'usda-2709325',
  'explicit juice must stay grape juice rather than whole grapes');
assert.equal(api.search(official,'onion dip',1)[0]?.id,'usda-2705622',
  'explicit English onion dip must remain available');
assert.equal(api.search(official,'cheese dip',1)[0]?.id,'usda-2705786',
  'explicit cheese dip must remain available');
const personalAlmond={id:'user-almond',name:'Badem',source:'user',kcal:null,language:'tr'};
assert.equal(api.search([personalAlmond,...official],'badem',1)[0],personalAlmond,
  'a private exact food must not be buried by the USDA translation');
assert.equal(api.search(official,'zeytin yağı',1)[0]?.name,'Olive oil',
  'explicit olive oil must still find oil rather than whole olives');
assert.equal(api.search(official,'ceviz yağı',1)[0]?.name,'Walnut oil',
  'explicit walnut oil must remain distinct from whole walnuts');
assert.equal(api.search(official,'badem yağı',1)[0]?.name,'Almond oil',
  'explicit almond oil must remain distinct from whole almonds');
assert.equal(api.search(official,'fındık yağı',1)[0]?.name,'Oil, hazelnut',
  'explicit hazelnut oil must remain distinct from actual hazelnuts');
// Ordinary bread queries must resolve to actual bread, not a sandwich with
// different per-100g nutrition. Preserve source-specific types and portion
// weights; plain "ekmek" must not assume the flour used was white or wheat.
const sourcedBreads=[
  ['ekmek','usda-2707591','Bread, NS as to major flour',267],
  ['beyaz ekmek','usda-2707598','Bread, white',267],
  ['beyaz ekmeği','usda-2707598','Bread, white',267],
  ['2 dilim beyaz ekmek','usda-2707598','Bread, white',267],
  ['tam buğday ekmeği','usda-2707709','Bread, whole wheat',254],
  ['1 dilim tam buğday ekmeği','usda-2707709','Bread, whole wheat',254],
  ['tam buğday ekmek','usda-2707709','Bread, whole wheat',254],
  ['çavdar ekmeği','usda-2707755','Bread, rye',259],
  ['çavdar ekmek','usda-2707755','Bread, rye',259],
  ['1 dilim çavdar ekmeği','usda-2707755','Bread, rye',259]
];
for(const [query,expectedId,expectedName,expectedKcal] of sourcedBreads){
  const result=api.search(official,query,1)[0];
  assert.equal(result?.id,expectedId,`original USDA bread source must be first for ${query}; no substitute sandwich`);
  assert.equal(result.name,expectedName,`no renamed/guessed source for ${query}`);
  assert.equal(result.kcal,expectedKcal,`USDA bread energy must stay unchanged for ${query}`);
  assert.ok(result.portions.some(portion=>portion.grams>0)&&/^USDA FNDDS/.test(result.source),
    `original measured source portions required for ${query}`);
  assert.match(api.displayLabel(result),/(?:Ekmek|ekmek|ekmeği)/,`source label stays understandable for ${query}`);
}
// Common Turkish milk forms currently return no USDA result (or an unrelated
// sweetened light milk drink). The FNDDS catalogue actually contains exact,
// distinct whole/skim/lactose-free/dry-milk source records. An incorrect
// source here changes kcal/100g substantially, so prefer explicit records.
const wholeMilk=official.find(food=>food.id==='usda-2705385'&&food.name==='Milk, whole');
const skimMilk=official.find(food=>food.id==='usda-2705388'&&food.name==='Milk, fat free (skim)');
const dryMilk=official.find(food=>food.id==='usda-2705585'&&food.name==='Milk, dry, not reconstituted');
const lactoseFreeMilk=official.filter(food=>/^Milk, lactose free,/.test(food.name));
assert.ok(wholeMilk&&wholeMilk.kcal===61&&skimMilk&&skimMilk.kcal===34&&dryMilk&&dryMilk.kcal===362,
  'verified FNDDS source nutrition for whole, skim and unreconstituted dry milk');
assert.equal(lactoseFreeMilk.length,4,'four genuinely different FNDDS lactose-free milk compositions exist');
for(const query of ['tam yağlı süt','tam yagli sut'])
  assert.equal(api.search(official,query,1)[0]?.id,wholeMilk.id,
    'whole-fat milk must not silently fall back to a source-free food: '+query);
for(const query of ['yağsız süt','yagsiz sut'])
  assert.equal(api.search(official,query,1)[0]?.id,skimMilk.id,
    'skim milk must not be replaced by whole milk with nearly twice its energy: '+query);
for(const query of ['laktozsuz süt','laktozsuz sut']){
  const found=api.search(official,query,10);
  assert.ok(found.length>=4,'lactose-free milk search must find the original sourced options: '+query);
  assert.ok(lactoseFreeMilk.every(food=>found.some(result=>result.id===food.id)),
    'show all four original fat-specific lactose-free variants, without assuming a fat percentage: '+query);
}
for(const query of ['süt tozu','sut tozu'])
  assert.equal(api.search(official,query,1)[0]?.id,dryMilk.id,
    'dry milk powder must not be confused with ready-to-drink reconstituted milk: '+query);
// An unqualified "yoğurt" must not default to a sweetened tube, and a plain
// yogurt request must not fuzzy-match "sade" to "made" in a fruit smoothie.
// These are different USDA foods and have different sourced energy values.
const genericYogurt=official.find(food=>food.id==='usda-2705414'&&food.name==='Yogurt, NFS');
const plainYogurt=official.find(food=>food.id==='usda-2705417'&&food.name==='Yogurt, NS as to type of milk, plain');
assert.ok(genericYogurt&&plainYogurt&&genericYogurt.kcal===94&&plainYogurt.kcal===63,
  'source records for generic and plain yogurt must remain unchanged');
assert.equal(api.search(official,'yoğurt',1)[0]?.id,genericYogurt.id,
  'generic yogurt must rank before a yogurt tube or flavored recipe');
for(const query of ['sade yoğurt','yoğurt sade','1 kase sade yoğurt'])
  assert.equal(api.search(official,query,1)[0]?.id,plainYogurt.id,
    'plain yogurt must not become a strawberry banana smoothie via fuzzy matching: '+query);
assert.equal(api.search(official,'sade soda',1)[0]?.name,'Beverages, carbonated, club soda',
  'adding a verified plain-food adjective must preserve sourced club-soda search');
// A diet cola has a real source record. "Rum and diet cola" is a different,
// alcoholic food (60 kcal/100g) and must never be the first non-alcoholic
// cola suggestion merely because its English word order matches the query.
const dietCola=official.find(food=>food.id==='usda-2710542'&&food.name==='Soft drink, cola, diet');
assert.ok(dietCola&&dietCola.kcal===2&&/^USDA FNDDS/.test(dietCola.source),
  'a verified non-alcoholic USDA FNDDS diet-cola source must be present');
for(const query of ['diyet kola','kola diyet','light kola','kola light','diet cola','cola diet'])
  assert.equal(api.search(official,query,1)[0]?.id,dietCola.id,
    'non-alcoholic diet cola must rank before alcoholic rum/vodka/whiskey cocktails: '+query);
for(const query of ['diyet kola','light kola','diet cola']){
  const suggestions=api.search(official,query,20);
  assert.ok(suggestions.length>0&&suggestions.every(food=>
    /^Soft drink, cola,/.test(food.name)&&/diet/.test(food.name)),
  'diet cola suggestions must not mix alcoholic cocktails into subsequent meal choices: '+query);
}
// 'Coca-Cola Zero' is not equivalent to USDA 'NOS Zero': the latter is a
// guarana energy drink made by the same company. A one-letter fuzzy match
// kola->cola plus the shared brand would falsify the food and calorie source.
const nosEnergyDrink=official.find(food=>food.id==='usda-174809');
assert.ok(nosEnergyDrink&&/NOS Zero, energy drink/.test(nosEnergyDrink.name)&&nosEnergyDrink.kcal===4,
  'the real USDA entry is NOS energy drink, not Coca-Cola Zero');
for(const query of ['kola zero','zero kola','cola zero','zero cola','Coca-Cola Zero'])
  assert.deepEqual(api.search(official,query,5),[],
    'a zero-cola brand search must not fabricate an USDA brand match to a guarana energy drink: '+query);
const userZeroCola={id:'user-zero-cola',name:'Kola Zero',language:'tr',source:'user',kcal:null};
assert.equal(api.search([nosEnergyDrink,userZeroCola],'kola zero',1)[0]?.id,userZeroCola.id,
  'existing personal Zero Cola must remain findable without inventing its nutrition');
assert.equal(api.search(official,'NOS Zero energy drink',1)[0]?.id,nosEnergyDrink.id,
  'an explicit search for the actual NOS product must remain available');
assert.equal(api.search(official,nosEnergyDrink.name,1)[0]?.id,nosEnergyDrink.id,
  'the unchanged full USDA source title must always retrieve its own record');
assert.equal(api.search(official,'Coca-Cola Company NOS Zero',1)[0]?.id,nosEnergyDrink.id,
  'an explicit NOS brand/manufacturer query must not be mistaken for an ambiguous Cola Zero search');
for(const [query,expectedId] of [['Rum and diet cola','usda-2710661'],
  ['Vodka and diet cola','usda-2710667'],['Whiskey and diet cola','usda-2710658']])
  assert.equal(api.search(official,query,1)[0]?.id,expectedId,
    'explicit alcoholic cocktail searches must still find their own unchanged USDA source: '+query);
const milkTwoPercent=official.find(food=>food.id==='usda-2705386'&&food.name==='Milk, reduced fat (2%)');
assert.ok(milkTwoPercent&&milkTwoPercent.kcal===50,'the real USDA 2% milk source is present without invented nutrition');
const sourcedPlainTwoPercentMilk=official.filter(food=>food.name==='Milk, reduced fat (2%)'||
  /^Milk, reduced fat, fluid, 2% milkfat(?:,|$)/.test(food.name));
assert.ok(sourcedPlainTwoPercentMilk.length>=2,'USDA provides both plain FNDDS and SR Legacy 2% milk sources');
for(const query of ['2% süt','%2 süt','süt %2','2% milk','1 bardak %2 süt','2 bardak %2 süt','2% süt 2 adet']){
  const found=api.search(official,query,1)[0];
  assert.ok(sourcedPlainTwoPercentMilk.some(food=>food.id===found?.id),
    'sourced plain 2% milk must rank before custards/puddings or whole milk: '+query);
  assert.ok(found.source.startsWith('USDA ')&&Number.isFinite(found.kcal),
    'search must expose original source and its numeric nutrition, not invent a new entry');
}
const sourcedWholeThreeQuarterMilk=official.filter(food=>/^Milk, whole, 3\.25% milkfat(?:,|$)/.test(food.name));
assert.ok(sourcedWholeThreeQuarterMilk.length>=2,'actual USDA SR Legacy 3.25% whole milk entries are present');
for(const query of ['3,25% süt','%3,25 süt','3.25% milk']){
  const found=api.search(official,query,1)[0];
  assert.ok(sourcedWholeThreeQuarterMilk.some(food=>food.id===found?.id),
    'decimal fat percentage must identify actual USDA 3.25% whole milk, not 325%: '+query);
}
assert.ok(official.some(food=>/^Milk, producer, fluid, 3\.7% milkfat/.test(food.name)),
  'a real 3.7% milk is present to exercise the unsafe percent-prefix case');
for(const query of ['3% süt','3% milk','süt %3'])
  assert.deepEqual(api.search(official,query,3),[],
    'query 3% milk must never silently match source 3.7% or 3.25% milk: '+query);
// Protecting source percentages must also preserve Turkish phrase aliases:
// "100% elma suyu" is a juice source, not an unsearchable three-word product.
for(const [query,expectedId] of [
  ['100% portakal suyu','usda-2709186'],
  ['%100 portakal suyu','usda-2709186'],
  ['portakal suyu %100','usda-2709186'],
  ['1 bardak %100 portakal suyu','usda-2709186'],
  ['%100 elma suyu','usda-2709320'],
  ['elma suyu %100','usda-2709320'],
  ['1 bardak %100 elma suyu','usda-2709320'],
  ['üzüm suyu','usda-2709325'],
  ['%100 üzüm suyu','usda-2709325'],
  ['nar suyu','usda-2709330'],
  ['%100 nar suyu','usda-2709330']
]){
  const found=api.search(official,query,1)[0];
  assert.equal(found?.id,expectedId,'percent-qualified Turkish juice must find its real USDA 100% source: '+query);
  assert.ok(found.source.startsWith('USDA ')&&Number.isFinite(found.kcal),'100% juice nutrition must remain USDA-sourced');
}
for(const [query,expected] of [['humus','Hummus, plain'],['tahin','Tahini']])
  assert.equal(api.search(official,query,1)[0]?.name,expected,'sourced Turkish pantry ingredient: '+query);
for(const query of ['pide','kısır'])
  assert.equal(api.search(official,query,1).length,0,'do not turn a Turkish dish into American pie or corn by typo correction: '+query);
require('../food-catalog.js');
const combined=[...globalThis.KaloriFoodCatalog.foods,...official];
for(const [query,name] of [['pide','Pide, kıymalı'],['kısır','Kısır']]){
  assert.deepEqual(api.search(combined,query,1),[], 'unverified recipe is excluded from active search: '+query);
  assert.equal(api.search(globalThis.KaloriFoodCatalog.quarantined,query,1)[0]?.name,name,'original recipe retained in quarantine: '+query);
}
const lentil=official.find(f=>f.name==='Soup, lentil');
const beforeDisplay=JSON.stringify(lentil);
assert.match(api.displayLabel(lentil),/^Mercimek çorbası.*Soup, lentil/,'friendly Turkish label retains the original USDA name');
assert.match(api.displayLabel(official.find(f=>f.name==='Coffee, Turkish')),/^Türk kahvesi.*Coffee, Turkish/);
assert.match(api.displayLabel(official.find(f=>f.name==='Lemonade, fruit juice drink')),/^Limonata.*Lemonade, fruit juice drink/);
assert.equal(JSON.stringify(lentil),beforeDisplay,'translated display must not change source nutrition, grams or names');
// Journal rows hold a saved copy of the food name and metadata. Translate the
// presentation only when both the original USDA identity and source match.
const storedUSDA={id:'meal-1',food:'Soup, lentil',foodId:lentil.id,source:lentil.source,portion:'185 g',kcal:72.55,protein:4.5,sourceReference:'unchanged'};
const storedSnapshot=JSON.stringify(storedUSDA);
assert.match(api.displayJournalEntry(storedUSDA),/^Mercimek çorbası.*\(Soup, lentil\)$/,'saved USDA food is human-readable with the original source title');
assert.equal(JSON.stringify(storedUSDA),storedSnapshot,'journal display must not mutate any saved source, nutrition or portion data');
assert.equal(api.displayJournalEntry({...storedUSDA,source:'personal'}),'Soup, lentil','unverified journal sources must never be translated');
assert.equal(api.displayJournalEntry({...storedUSDA,foodId:'manual-1'}),'Soup, lentil','old custom records must preserve their own names');
assert.equal(api.displayJournalEntry({...storedUSDA,food:'Soup, lentil (homemade)'}),'Soup, lentil (homemade)','source translations require an exact original name');
assert.equal(api.displayJournalEntry({food:'Soup, lentil'}),'Soup, lentil','old entries without provenance remain unchanged');
assert.equal(api.displayJournalEntry({food:'toString',foodId:lentil.id,source:lentil.source}),'toString','inherited object property names must not produce false USDA translations');
assert.equal(api.displayJournalEntry({food:'Türkçe özel yemeğim',foodId:lentil.id,source:lentil.source}),'Türkçe özel yemeğim','customized display names remain intact even with a USDA identity');
assert.equal(api.displayLabel({id:'user-1',name:'Soup, lentil',source:'user',kcal:999}),'Soup, lentil','personal names must not be replaced by USDA translations');
assert.equal(api.displayLabel({id:'usda-1',name:'Soup, lentil',source:'estimate'}),'Soup, lentil','unverified nutrition must never be presented as a translated USDA source');
for(const query of ['humus','tahin']){
  const record=api.search(official,query,1)[0];
  assert.match(api.displayLabel(record),/^(Sade humus|Tahin).*\(.*\)$/,'new sourced Turkish ingredient labels include the original USDA name');
}
for(const [query,expected] of familiarSources){
  const food=api.search(official,query,1)[0];
  assert.equal(food?.name,expected,'real USDA recipe or drink for Turkish search: '+query);
  assert.match(food.source,/^USDA (FNDDS|SR Legacy) /,'no fabricated food source: '+query);
  assert.ok(Number.isFinite(food.kcal),'source nutrition must be present: '+query);
  assert.ok(food.portions.some(p=>Number.isFinite(p.grams)&&p.grams>0),'source mass portions must exist: '+query);
}
for(const query of ['tarhana çorbası','boza','şalgam suyu','karnıyarık'])
  assert.equal(api.search(official,query,1).length,0,'do not claim an absent USDA regional recipe: '+query);
for(const [query,expected] of [
  ['zeytinyağı','Olive oil'],['dondurma','Ice cream, NFS'],
  ['gazlı su','Beverages, carbonated, club soda'],['soda','Beverages, carbonated, club soda'],
  ['şişe su','Water, bottled, plain'],['gazoz','Soft drink, NFS'],
  ['1,5 litre şişe su','Water, bottled, plain'],['2 yemek kaşığı zeytinyağı','Olive oil'],
  ['kola','Soft drink, cola'],['1 şişe kola','Soft drink, cola'],
  ['patates kızartması','Potato, french fries, NFS'],['elma suyu','Apple juice, 100%']
])assert.equal(api.search(official,query,1)[0]?.name,expected,'official USDA first result: '+query);
assert.equal(api.search(official,'2 yumurta',1)[0]?.name,'Egg, whole, raw','2 eggs must not resolve to a custard containing 2% milk');
console.log('PASS: ranked Turkish accent-insensitive, word-order-independent, typo-fallback offline food search.');
