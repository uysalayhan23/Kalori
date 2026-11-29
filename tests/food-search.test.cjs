const assert=require('node:assert/strict');
const api=require('../food-search.js');
const f=(name,brand='')=>({name,brand});
const foods=[f('Yumurta, haşlanmış'),f('Yumurta, tavada'),f('Yumurta'),f('Süt'),f('Sulu köfte'),f('Su'),f('Çay, şekersiz'),f('Yoğurt, sade'),f('Bisküvi','Ülker')];
assert.equal(api.normalize('ÇİĞ KÖFTE, yağsız'),'cig kofte yag siz'.replace('yag siz','yagsiz'));
assert.deepEqual(api.search(foods,'su').map(x=>x.name).slice(0,2),['Su','Sulu köfte']);
assert.deepEqual(api.search(foods,'haslanmis yumurta').map(x=>x.name),['Yumurta, haşlanmış']);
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
assert.equal(api.search(common,'zeytinyağı',1)[0]?.name,'Olive oil');
assert.equal(api.search(common,'zeytin yağı',1)[0]?.name,'Olive oil');
assert.equal(api.search(common,'dondurma',1)[0]?.name,'Ice cream, NFS',
  'plain ice cream should precede ice cream cake');
assert.equal(api.search(common,'maden suyu',1)[0]?.name,common[7].name);
assert.equal(api.search(common,'gazlı su',1)[0]?.name,'Beverages, carbonated, club soda');
assert.equal(api.search(common,'sade soda',1)[0]?.name,'Beverages, carbonated, club soda');
assert.equal(api.search(common,'soda',1)[0]?.name,'Beverages, carbonated, club soda',
  'plain soda must rank before alcoholic soda drinks');
require('../usda-foods.js');
const official=globalThis.KaloriUSDAFoods.foods;
for(const [query,expected] of [
  ['zeytinyağı','Olive oil'],['dondurma','Ice cream, NFS'],
  ['gazlı su','Beverages, carbonated, club soda'],['soda','Beverages, carbonated, club soda']
])assert.equal(api.search(official,query,1)[0]?.name,expected,'official USDA first result: '+query);
console.log('PASS: ranked Turkish accent-insensitive, word-order-independent, typo-fallback offline food search.');
