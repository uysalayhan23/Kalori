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
for(const [query,expected] of [['humus','Hummus, plain'],['tahin','Tahini']])
  assert.equal(api.search(official,query,1)[0]?.name,expected,'sourced Turkish pantry ingredient: '+query);
for(const query of ['pide','kısır'])
  assert.equal(api.search(official,query,1).length,0,'do not turn a Turkish dish into American pie or corn by typo correction: '+query);
require('../food-catalog.js');
const combined=[...globalThis.KaloriFoodCatalog.foods,...official];
assert.equal(api.search(combined,'pide',1)[0]?.name,'Pide, kıymalı','safe local approximate recipe stays searchable when no identical USDA source exists');
assert.equal(api.search(combined,'kısır',1)[0]?.name,'Kısır','safe local approximate recipe stays searchable without an invented USDA match');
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
