const assert=require('node:assert/strict');
require('../food-catalog.js');require('../usda-foods.js');require('../packaged-foods.js');require('../food-quality.js');
const s=require('../food-search.js');
const all=[...KaloriFoodCatalog.foods,...KaloriUSDAFoods.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods)];
const visible=s.dailyFoods(all);
assert(visible.length>=35); // Catalogue size is not a UI limit; bounded paging is tested separately.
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

// Round 42: named everyday foods, exact source measures and category shortcuts.
for(const [q,id,g] of [['peynirli omlet','usda-2707208',65],['domatesli omlet','usda-2707229',75],['kıymalı lahana sarması','usda-2706620',103],['kefir','usda-2705394',244],['trabzon hurması','usda-2709259',170],['ayva','usda-168163',92],['kuru erik','usda-2709211',8],['kavun','usda-169092',69],['haşlanmış pırasa','usda-168426',124],['uskumru','usda-2706264',140],['kayısı reçeli','usda-170645',20],['yeşil zeytin','usda-2710089',4],['taze sıkılmış portakal suyu','usda-2709187',86],['çubuk kraker büyük boy','off-8690504117858',80]]){
 const f=s.dailySearch(visible,q)[0];assert(f,q+' bulunamadı');assert.equal(f.id,id,q);const p=s.dailyPortions(f)[0];assert.equal(p.grams,g,q);assert.equal(s.dailyAmount(f,p.sourceLabel,2),Math.round(g*200)/100,q);
}
for(const [q,category] of [['Süt ürünleri','Süt ürünleri'],['Market ürünleri','Paketli market ürünleri'],['Paketli market ürünleri','Paketli market ürünleri'],['Temel gıda','Temel gıda'],['Kahvaltılık','Kahvaltılık']]){
 const hits=s.dailySearch(visible,q,200);assert(hits.length>=2,q);assert(hits.every(f=>s.dailyCategory(f)===category),q);
}
assert.deepEqual(s.dailySearch(visible,'menemen').map(f=>f.id),[]);
assert.deepEqual(s.dailySearch(visible,'kaşar peyniri').map(f=>f.id).sort(),['label-8690347010958','label-8690347210419'],'genuine kaşar with exact barcode required');
assert(visible.filter(f=>f.id.startsWith('usda-')).every(f=>s.dailyPortions(f).length),'every daily general food has a weighed source portion');
assert(!visible.some(f=>KaloriFoodQuality.isQuarantined(f)));
console.log('PASS: round 42 meal variety, source portions, truthful recipe identity and categories');

// Round 43: product-specific source-backed portions, not generic recipes.
for(const [q,id,g,kcal] of [['simit','label-8690612515041',100,287],['trakya kaşar peyniri','label-8690347010958',45,333],['hindi füme','off-8697471724379',10,92.2],['ince yulaf ezmesi','off-8690526039503',30,360],['ballı hardallı patlak','off-8690526004822',34,460]]){
 const f=s.dailySearch(visible,q)[0];assert.equal(f?.id,id,q);assert.equal(f.kcal,kcal);const p=s.dailyPortions(f)[0];assert.equal(p?.grams,g,q);assert.match(p.sourceReference,/^https:\/\//);assert.equal(s.dailyAmount(f,p.sourceLabel,2),g*2);
}
const genuine=visible.find(f=>f.id==='label-8690347010958');
assert.equal(genuine.carbs,null,'sugar cannot substitute for total carbohydrate');
assert.equal(s.dailyFoods([{...genuine,kcal:1}]).length,0,'forged label data rejected');
assert.equal(s.dailyPortions({...genuine,kcal:1}).length,0);
assert.equal(s.dailyPortions({...genuine,portions:[{label:'1 dilim',grams:999} ]})[0].grams,45,'canonical source portion cannot be overwritten');
assert.equal(s.dailyPortions({...visible.find(f=>f.id==='off-8697471724379'),kcal:1}).length,0,'changed OFF nutrition cannot inherit an exact label portion');
console.log('PASS: round 43 manufacturer product identity and three measured packaged foods');

// Round 44: specific Turkish ready meals, whole/half packaging, and everyday ingredients.
for(const [q,id,g,kcal] of [
 ['nohutlu bulgur pilavı','label-8693374254364',250,171],
 ['tada etli nohut','label-8694918036095',250,130],
 ['tat barbunya pilaki','label-8690635070022',200,134],
 ['sarımsak','usda-2709786',3,143],
 ['maydanoz','usda-2709796',1,36],
 ['dereotu','usda-172233',1,43],
 ['haşlanmış enginar','usda-168386',120,53],
 ['haşlanmış havuç','usda-170394',46,35],
 ['kırmızı tatlı biber','usda-2709801',120,31],
 ['ızgara alabalık','usda-2706304',90,199],
 ['pirinç çorbası','usda-2709146',245,51],
 ['haşlanmış tavuk göğsü','usda-171478',95,151]
]) {
 const f=s.dailySearch(visible,q,30)[0];assert.equal(f?.id,id,q);assert.equal(f.kcal,kcal,q);
 const p=s.dailyPortions(f)[0];assert.equal(p?.grams,g,q);assert.equal(s.dailyAmount(f,p.sourceLabel,2),g*2,q);
 if(id.startsWith('label-')){assert.equal(f.verification,'manufacturer_declared');assert.match(p.sourceReference,/^https:\/\//);assert(s.dailyPortions(f).every(p=>p.grams<=Number.parseInt(f.quantity)));assert.equal(s.dailyPortions({...f,kcal:f.kcal+1}).length,0);}
}
assert.deepEqual(s.dailySearch(visible,'menemen').map(f=>f.id),[]);
assert.deepEqual(s.dailySearch(visible,'ayran').map(f=>f.id).sort(),['label-8691316520119','label-8691316521079'],'only independently verified ml label is allowed');
console.log('PASS: round 44 named foods, exact measurements, branded meal and gram conversion guard');

// Round 45: generic USDA soups, not falsely named Turkish regional recipes.
for(const [id,title,kcal,g] of [
 ['usda-2707123','Köfteli çorba (genel tarif)',52,245],
 ['usda-2707457','Etli fasulye çorbası (genel tarif)',84,255],
 ['usda-2707463','Etli mercimek çorbası (genel tarif)',78,255],
 ['usda-2709718','Bal kabağı çorbası (genel tarif)',72,245],
 ['usda-2710115','Dana etli çorba (genel tarif)',47,245],
 ['usda-2710116','Etli sebze çorbası (genel tarif)',44,245]
]){
 const f=visible.find(f=>f.id===id);assert.ok(f,id);assert.equal(s.dailyLabel(f),title);assert.equal(f.kcal,kcal);
 assert.equal(f.source,'USDA FNDDS 2021-2023');assert.equal(f.sourceReference,'https://fdc.nal.usda.gov/food-details/'+f.fdcId+'/nutrients');
 const p=s.dailyPortions(f)[0];assert.equal(p.sourceLabel,'1 cup');assert.equal(p.grams,g);assert.equal(s.dailyAmount(f,p.sourceLabel,2),2*g);
}
console.log('PASS: six source-backed generic soups with exact source weights');

// Round 45 stage 4: preserve actual measured source food identities.
for(const [id,title,kcal,g,measure] of [
 ['usda-2709388','Haşlanmış patates (kabuksuz, yağ eklenmemiş)',93,170,'1 medium'],
 ['usda-169229','Haşlanmış patlıcan (tuzsuz)',35,99,'cup (1" cubes)'],
 ['usda-173330','Dana etli yahni (konserve, genel ürün)',99,196,'cup (1 serving)']
]){const f=visible.find(x=>x.id===id);assert.ok(f,id);assert.equal(s.dailyLabel(f),title);assert.equal(f.kcal,kcal);const p=s.dailyPortions(f)[0];assert.equal(p.grams,g);assert.equal(p.sourceLabel,measure);assert.equal(s.dailyAmount(f,measure,2),g*2);}
// A supplier's actual net weight is not a recommended serving. Preserve the raw OFF record.
const tadibu=visible.find(f=>f.id==='off-8690585810068');assert.equal(tadibu.quantity,'');
const tadibuMeasure=s.dailyPortions(tadibu)[0];assert.equal(tadibuMeasure?.grams,330);assert.match(tadibuMeasure.label,/tam ambalaj/);assert.equal(s.dailyAmount(tadibu,tadibuMeasure.sourceLabel,0.5),165);assert.equal(s.dailyPortions({...tadibu,kcal:554}).length,0);assert.equal(s.dailyPortions({...tadibu,quantity:'999 g'}).length,0);
console.log('PASS: stage 4 source measures, exact supplier package weight, no inferred serving');
// Stage 5: exact source/GTIN matched net quantities, explicit opt-in only.
for(const [id,g,kcal] of [['off-8681630310015',315,615],['off-8692971434407',400,189]]){
 const f=visible.find(x=>x.id===id);assert.ok(f,id);assert.equal(f.kcal,kcal);
 const m=s.dailyPortions(f)[0];assert.equal(m?.grams,g,id);assert.match(m.label,/tam ambalaj/);assert.match(m.sourceReference,/^https:\/\//);
 assert.equal(s.defaultDailyPortion(f),null);assert.equal(s.dailyAmount(f,m.sourceLabel,.5),g/2);assert.equal(s.dailyPortions({...f,fat:f.fat+.1}).length,0);
}
for(const f of visible){const ps=s.dailyPortions(f);assert.equal(s.defaultDailyPortion(f)?.sourceLabel??null,ps.find(p=>!s.isPackageMeasure(p))?.sourceLabel??null);}
console.log('PASS: stage 5 two verified packages and explicit-only default across catalog');
// Stage 5 user-approved, independently corroborated Banada label correction.
const banadaRaw=KaloriPackagedFoods.find(x=>x.id==='off-8690120070148');
assert.equal(banadaRaw.fat,31,'retain original OFF snapshot');
const banada=s.dailySearch(visible,'banada')[0];
assert.equal(banada.id,banadaRaw.id);assert.equal(banada.fat,31.1);assert.equal(banada.kcal,537);assert.equal(banada.protein,6.5);assert.equal(banada.carbs,55.4);
assert.equal(banada.basis,'per_100g');assert.match(banada.sourceReference,/migros\.com\.tr/);
const bm=s.dailyPortions(banada)[0];assert.equal(bm.grams,700);assert.match(bm.label,/tam ambalaj/);assert.equal(s.defaultDailyPortion(banada),null);assert.equal(s.dailyAmount(banada,bm.sourceLabel,.5),350);
assert.equal(s.dailyPortions({...banada,fat:31}).length,0);
assert.equal(s.dailyFoods([{...banadaRaw,kcal:500}])[0].fat,31,'unmatched snapshot must not be corrected');
assert.equal(s.dailyFoods([banada])[0].fat,31.1,'idempotent catalogue normalization');
console.log('PASS: Banada exact GTIN and source label correction, raw snapshot unchanged, explicit package opt-in');

// Round 45 stage 6: exact local USDA identities and the supplier's matching net package.
for(const [id,title,kcal,measure,g] of [
 ['usda-2707231','Domatesli omlet veya çırpılmış yumurta (yağ miktarı belirtilmemiş)',165,'1 cup',135],
 ['usda-2706730','Sebzeli dana şiş (patatessiz, genel tarif)',122,'1 shishkabob',202],
 ['usda-2709556','Patates çorbası (genel tarif)',90,'1 cup',255]
]){
 const f=visible.find(f=>f.id===id);assert.ok(f,id);assert.equal(s.dailyLabel(f),title);assert.equal(f.kcal,kcal);assert.equal(f.source,'USDA FNDDS 2021-2023');assert.equal(f.sourceReference,'https://fdc.nal.usda.gov/food-details/'+f.fdcId+'/nutrients');
 const p=s.dailyPortions(f).find(x=>x.sourceLabel===measure);assert.ok(p,id);assert.equal(p.grams,g);assert.equal(s.dailyAmount(f,measure,2),2*g);assert(f.portions.some(x=>x.label===measure&&x.grams===g));
}
const nutzilla=visible.find(f=>f.id==='off-8681630361017');assert.ok(nutzilla);assert.deepEqual([nutzilla.kcal,nutzilla.protein,nutzilla.fat,nutzilla.carbs],[566,10,45,23]);
const nm=s.dailyPortions(nutzilla)[0];assert.ok(nm);assert.equal(nm.grams,315);assert.match(nm.label,/tam ambalaj/);assert.match(nm.sourceReference,/partner\.chipper\.com\.tr/);assert.equal(s.defaultDailyPortion(nutzilla),null);assert.equal(s.dailyAmount(nutzilla,nm.sourceLabel,.5),157.5);assert.equal(s.dailyPortions({...nutzilla,kcal:565}).length,0);assert.equal(s.dailyPortions({...nutzilla,quantity:'999 g'}).length,0);
assert.deepEqual(s.dailySearch(visible,'menemen').map(f=>f.id),[]);assert(s.dailySearch(visible,'ayran').every(f=>f.basis==='per_100ml'),'do not mix volume and mass');
console.log('PASS: stage 6 exact USDA recipes, Nutzilla source matched package, no invented unit conversion');
// Stage 7: explicit manufacturer volume basis, independently sourced GTIN.
const ayran=visible.find(f=>f.id==='label-8691316520119');
assert.ok(ayran,'verified Eker 1 L must be searchable');
assert.equal(ayran.basis,'per_100ml');assert.equal(ayran.kcal,35);
assert.equal(ayran.protein,2);assert.equal(ayran.fat,2.1);assert.equal(ayran.carbs,2.1);
const ayranMeasures=s.dailyPortions(ayran);
assert.deepEqual(ayranMeasures.map(p=>p.milliliters),[1000]);
assert(ayranMeasures.every(p=>p.grams===undefined&&s.isPackageMeasure(p)));
assert.equal(s.defaultDailyPortion(ayran),null);
assert.equal(s.dailyAmount(ayran,ayranMeasures[0].sourceLabel,.2),200);
assert.equal(s.dailyPortions({...ayran,basis:'per_100g'}).length,0);
assert.equal(s.dailyPortions({...ayran,kcal:36}).length,0);
assert.equal(s.dailyPortions({...ayran,portions:[{grams:999} ]})[0].milliliters,1000);
assert.equal(KaloriFoodQuality.amountNutrient(ayran,'kcal',200,'ml'),70);
assert.equal(KaloriFoodQuality.amountNutrient(ayran,'kcal',200,'g'),null);

// Stage 10: source-backed general dishes, no implied regional recipe identity.
for (const [id,title,kcal,measure,grams] of [
 ['usda-2706659','Kuzu etli pirinçli yaprak sarma (genel tarif)',271,'1 roll',21],
 ['usda-2709856','Pişmiş taze fasulye (yağ eklenmiş, yağ türü belirtilmemiş)',64,'1 cup',145],
 ['usda-2710051','Peynirli domates soslu patlıcan (genel tarif)',90,'1 cup',198]
]) {
 const f=visible.find(x=>x.id===id);assert.ok(f,id);assert.equal(s.dailyLabel(f),title);assert.equal(f.kcal,kcal);assert.equal(f.source,'USDA FNDDS 2021-2023');assert.equal(f.basis,'per_100g');assert.equal(f.sourceReference,'https://fdc.nal.usda.gov/food-details/'+f.fdcId+'/nutrients');
 assert(f.portions.some(p=>p.label===measure&&p.grams===grams));assert.equal(s.dailyPortions(f).find(p=>p.sourceLabel===measure)?.grams,grams);assert.equal(s.dailyAmount(f,measure,2),grams*2);
 assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);
}
console.log('PASS: stage10 three exact USDA source identities and measures');
// Stage13: distinct verified 170 ml cup, not one of the ambiguous 200 ml variants.
const cup170=visible.find(f=>f.id==='label-8691316521079');
assert.ok(cup170,'verified Eker 170 ml must appear');
assert.deepEqual([cup170.basis,cup170.kcal,cup170.protein,cup170.fat,cup170.carbs],['per_100ml',30,2,1.5,2.1]);
assert.equal(s.dailyPortions(cup170)[0].milliliters,170);
assert.equal(s.defaultDailyPortion(cup170),null);
assert.equal(s.dailyAmount(cup170,'label:8691316521079:whole',.5),85);
assert.equal(KaloriFoodQuality.amountNutrient(cup170,'kcal',170,'ml'),51);
assert.equal(KaloriFoodQuality.amountNutrient(cup170,'kcal',170,'g'),null);
assert.equal(s.dailyPortions({...cup170,fat:2.1}).length,0);
for(const [id,kcal,measure,g] of [['usda-2709759',34,'1 cup',245],['usda-2708416',144,'1 cup, cooked',200]]){
 const f=visible.find(f=>f.id===id);assert.ok(f,id);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert(f.portions.some(p=>p.label===measure&&p.grams===g));assert.equal(s.dailyAmount(f,measure,1),g);
}
console.log('PASS: Stage13 exact volume product and two USDA records');
// Stage14: exact FNDDS identities and source portions, no regional-recipe equivalence.
for(const [id,name,title,kcal,measure,g] of [
 ['usda-2709947','Okra, fresh, cooked, fat added','Pişmiş taze bamya (yağ eklenmiş)',59,'1 cup',165],
 ['usda-2709114','Rice, white, with vegetables and gravy, no added fat','Sebzeli soslu beyaz pirinç (ilave yağ yok, genel tarif)',95,'1 cup',256]
]){
 const f=visible.find(x=>x.id===id);assert.ok(f,id);assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(f.kcal,kcal);assert.equal(f.source,'USDA FNDDS 2021-2023');assert.equal(f.basis,'per_100g');assert.equal(f.sourceReference,'https://fdc.nal.usda.gov/food-details/'+f.fdcId+'/nutrients');assert.ok(f.portions.some(p=>p.label===measure&&p.grams===g));assert.equal(s.dailyAmount(f,measure,2),2*g);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);
}
console.log('PASS Stage14 exact USDA identities and portions');
// Stage15: source-specific stuffed pepper and lentil curry, not a regional recipe claim.
for(const [id,name,title,kcal,measure,g] of [
 ['usda-2709072','Stuffed pepper, with meat','Etli biber dolması (pirinç içeriği belirtilmemiş, genel tarif)',198,'1/2 pepper with filling',149],
 ['usda-2707432','Lentil curry with rice','Körili mercimek ve pirinç (genel tarif)',118,'1 cup',200]
]){
 const f=visible.find(x=>x.id===id);assert.ok(f,id);assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(f.kcal,kcal);assert.equal(f.source,'USDA FNDDS 2021-2023');assert.equal(f.basis,'per_100g');assert.equal(f.sourceReference,'https://fdc.nal.usda.gov/food-details/'+f.fdcId+'/nutrients');assert.ok(f.portions.some(p=>p.label===measure&&p.grams===g));assert.equal(s.dailyAmount(f,measure,2),2*g);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);
}
console.log('PASS Stage15 exact USDA identities and portions');
// Stage16: exact source-based additions and no ambiguous visible names.
for (const [id,name,title,kcal,g] of [
 ['usda-2707415','Chickpeas, from dried, fat added','Pişmiş nohut (kuru nohuttan, yağ eklenmiş)',211,185],
 ['usda-2709902','Cauliflower, fresh, cooked with oil','Pişmiş taze karnabahar (sıvı yağ ile)',52,160]
]) {
 const f=visible.find(x=>x.id===id); assert.ok(f,id); assert.equal(f.name,name); assert.equal(s.dailyLabel(f),title); assert.equal(f.kcal,kcal); assert.equal(f.basis,'per_100g'); assert.equal(f.source,'USDA FNDDS 2021-2023'); assert.ok(f.portions.some(p=>p.label==='1 cup'&&p.grams===g)); assert.equal(s.dailyAmount(f,'1 cup',1),g); assert.equal(s.dailySearch(visible,title)[0].id,id);
}
const stage16Names=new Map(); for(const f of visible){const key=s.normalize(s.dailyLabel(f)); assert(!stage16Names.has(key),`ambiguous visible name: ${key}: ${stage16Names.get(key)} / ${f.id}`); stage16Names.set(key,f.id);}
console.log('PASS Stage16 exact USDA identities and normalized visible-label uniqueness');
// Stage17: exact identities, independently corroborated full package; no implied serving.
for(const [id,name,title,kcal,g] of [
 ['usda-2707394','Beans and tomatoes, fat added','Domatesli fasulye (yağ eklenmiş, genel tarif)',142,260],
 ['usda-2707424','Lentils, from dried, fat added','Pişmiş mercimek (kuru mercimekten, yağ eklenmiş)',166,185]
]){
 const f=visible.find(x=>x.id===id);assert.ok(f,id);assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert.equal(f.source,'USDA FNDDS 2021-2023');assert.ok(f.portions.some(p=>p.label==='1 cup'&&p.grams===g));assert.equal(s.dailyAmount(f,'1 cup',1),g);assert.equal(s.dailySearch(visible,title)[0].id,id);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);
}
const cok=visible.find(f=>f.id==='off-8690504121541');assert.ok(cok);assert.deepEqual([cok.kcal,cok.protein,cok.fat,cok.carbs],[547,5.5,30,62]);const cm=s.dailyPortions(cok)[0];assert.ok(cm);assert.equal(cm.grams,950);assert.match(cm.label,/tam ambalaj/);assert.equal(s.defaultDailyPortion(cok),null);assert.equal(s.dailyAmount(cok,cm.sourceLabel,.5),475);assert.equal(s.dailyPortions({...cok,quantity:'900 g'}).length,0);assert.equal(s.dailyPortions({...cok,fat:31}).length,0);
console.log('PASS Stage17 source identity, explicit 950g package and negative checks');
// Stage18: exact source identities, source measures and unambiguous selection.
for (const [id,name,title,kcal,g] of [
 ['usda-2709618','Spinach, fresh, cooked with oil','Pişmiş taze ıspanak (sıvı yağ ile)',63,185],
 ['usda-2709688','Peas and carrots, fresh, cooked, fat added','Pişmiş taze bezelye ve havuç (yağ eklenmiş)',89,165]
]) {
 const f=visible.find(x=>x.id===id);assert.ok(f,id);assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert.equal(f.source,'USDA FNDDS 2021-2023');assert.ok(f.portions.some(p=>p.label==='1 cup'&&p.grams===g));assert.equal(s.dailyAmount(f,'1 cup',1),g);assert.equal(s.dailySearch(visible,title)[0].id,id);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);
}

console.log('PASS Stage18 exact source identities, measures and distinct search selection');

// Stage19: explicit source identity, exact source weights, no regional recipe alias.
for(const [id,name,title,kcal,g,category] of [["usda-2707241", "Egg omelet or scrambled egg, with cheese and tomatoes, fat added", "Peynirli domatesli omlet veya çırpılmış yumurta (yağ eklenmiş)", 186, 135, "Kahvaltılık"], ["usda-2709390", "Potato, boiled, from fresh, peel not eaten, made with oil", "Haşlanmış soyulmuş patates (sıvı yağ ile)", 131, 160, "Yemek"], ["usda-2709650", "Broccoli, fresh, cooked with oil", "Pişmiş taze brokoli (sıvı yağ ile)", 67, 160, "Yemek"], ["usda-2709667", "Carrots, fresh, cooked with oil", "Pişmiş taze havuç (sıvı yağ ile)", 76, 160, "Yemek"], ["usda-2709891", "Cabbage, green, cooked with oil", "Pişmiş yeşil lahana (sıvı yağ ile)", 58, 155, "Yemek"], ["usda-2709859", "Green beans, fresh, cooked with oil", "Pişmiş taze fasulye (sıvı yağ ile)", 68, 145, "Yemek"]]){
 const f=visible.find(x=>x.id===id);assert.ok(f,id);assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyCategory(f),category);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert.equal(f.source,'USDA FNDDS 2021-2023');assert.equal(f.sourceReference,'https://fdc.nal.usda.gov/food-details/'+f.fdcId+'/nutrients');assert.ok(f.portions.some(p=>p.label==='1 cup'&&p.grams===g));assert.equal(s.dailyAmount(f,'1 cup',1),g);assert.equal(s.dailySearch(visible,title)[0].id,id);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);assert.equal(s.dailyPortions({...f,portions:[{label:'1 cup',grams:g+1}]}).length,0);
}
// Stage26: exact USDA cooked vegetable identities and portion provenance.
const stage26Rows=[["usda-2709897", "Cauliflower, fresh, cooked, no added fat", "Pişmiş taze karnabahar (ilave yağ yok)", 26, 155, "Sebze"], ["usda-2709944", "Okra, fresh, cooked, no added fat", "Pişmiş taze bamya (ilave yağ yok)", 35, 160, "Sebze"], ["usda-2709524", "Potato, baked, peel eaten", "Fırında patates (kabuğu ile)", 93, 130, "Yemek"], ["usda-2709893", "Cabbage, red, cooked", "Pişmiş kırmızı lahana (genel tarif)", 58, 155, "Sebze"]];
for(const [id,name,title,kcal,g,category] of stage26Rows){
 const f=visible.find(f=>f.id===id);assert.ok(f,'missing Stage26 record '+id);
 assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyCategory(f),category);assert.equal(f.kcal,kcal);
 assert.ok(f.portions.some(p=>p.label==='1 cup'&&p.grams===g));assert.equal(s.dailyAmount(f,'1 cup',1),g);
 assert.equal(s.dailySearch(visible,title)[0].id,id);
}
// Stage27: exact USDA source identity and canonical portion; no inferred conversion.
const stage27Rows=[["usda-2709615", "Spinach, fresh, cooked, no added fat", "Pişmiş taze ıspanak (ilave yağ yok)", 33, 180, "Sebze"], ["usda-2709645", "Broccoli, fresh, cooked, no added fat", "Pişmiş taze brokoli (ilave yağ yok)", 41, 155, "Sebze"], ["usda-2709664", "Carrots, fresh, cooked, no added fat", "Pişmiş taze havuç (ilave yağ yok)", 50, 155, "Sebze"], ["usda-2709852", "Green beans, fresh, cooked, no added fat", "Pişmiş taze fasulye (ilave yağ yok)", 42, 140, "Sebze"], ["usda-2709889", "Cabbage, green, cooked, no added fat", "Pişmiş yeşil lahana (ilave yağ yok)", 32, 150, "Sebze"], ["usda-2709906", "Celery, cooked", "Pişmiş sap kereviz (genel tarif)", 42, 155, "Sebze"], ["usda-2709959", "Green peas, fresh, cooked, no added fat", "Pişmiş taze bezelye (ilave yağ yok)", 84, 160, "Sebze"], ["usda-2709966", "Green peas, fresh, cooked with oil", "Pişmiş taze bezelye (sıvı yağ ile)", 109, 165, "Sebze"], ["usda-2707416", "Chickpeas, from dried, no added fat", "Pişmiş nohut (kuru nohuttan, ilave yağ yok)", 163, 180, "Yemek"], ["usda-2707425", "Lentils, from dried, no added fat", "Pişmiş mercimek (kuru mercimekten, ilave yağ yok)", 115, 180, "Yemek"], ["usda-2707349", "Beans, from dried, NS as to type, no added fat", "Pişmiş kuru fasulye (türü belirtilmemiş, ilave yağ yok)", 139, 180, "Yemek"], ["usda-2709684", "Peas and carrots, fresh, cooked, no added fat", "Pişmiş taze bezelye ve havuç (ilave yağ yok)", 67, 160, "Sebze"]];
for(const [id,name,title,kcal,g,category] of stage27Rows){
 const f=visible.find(f=>f.id===id);assert.ok(f,'missing Stage27 record '+id);
 assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyCategory(f),category);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert.equal(f.source,'USDA FNDDS 2021-2023');assert.equal(f.sourceReference,'https://fdc.nal.usda.gov/food-details/'+f.fdcId+'/nutrients');
 assert.ok(f.portions.some(p=>p.label==='1 cup'&&p.grams===g));assert.equal(s.dailyAmount(f,'1 cup',1),g);assert.equal(s.dailySearch(visible,title)[0].id,id);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);assert.equal(s.dailyPortions({...f,portions:[{label:'1 cup',grams:g+1}]}).length,0);
}
// Stage28: source-specific meats, fish, bread and fruits.
const stage28Rows=[["usda-2707768", "Bread, oatmeal", "Yulaflı ekmek", 269, 25, "Kahvaltılık", "1 small or thin/very thin slice", "1 ince dilim"], ["usda-2707777", "Bread, multigrain", "Çok tahıllı ekmek", 265, 36, "Kahvaltılık", "1 medium or regular slice", "1 orta dilim"], ["usda-2706242", "Fish, cod, grilled", "Izgara morina balığı", 108, 140, "Yemek", "1 small/regular fillet", "1 küçük/orta fileto"], ["usda-2706290", "Fish, salmon, steamed", "Buharda pişmiş somon", 237, 140, "Yemek", "1 small/regular fillet", "1 küçük/orta fileto"], ["usda-2706310", "Fish, tuna, cooked", "Pişmiş ton balığı (genel tarif)", 176, 90, "Yemek", "1 small/regular fillet", "1 küçük/orta fileto"], ["usda-2705841", "Beef, steak, tenderloin", "Dana bonfile (biftek, genel tarif)", 196, 160, "Yemek", "1 regular", "1 kaynak porsiyonu"], ["usda-2705966", "Chicken breast, stewed, skin not eaten", "Suda pişirilmiş tavuk göğsü (derisiz, genel tarif)", 149, 135, "Yemek", "1 cup, cooked, diced", "1 ölçü kabı (pişmiş, doğranmış)"], ["usda-2705968", "Chicken breast, grilled without sauce, skin not eaten", "Izgara tavuk göğsü (derisiz, sossuz)", 176, 135, "Yemek", "1 cup, cooked, diced", "1 ölçü kabı (pişmiş, doğranmış)"], ["usda-2709242", "Mango, raw", "Mango (çiğ)", 60, 165, "Meyve", "1 cup", "1 ölçü kabı (kaynak ölçüsü)"], ["usda-2709260", "Pineapple, raw", "Ananas (çiğ)", 60, 56, "Meyve", "1 slice", "1 dilim"], ["usda-2709273", "Blackberries, raw", "Böğürtlen (çiğ)", 43, 150, "Meyve", "1 cup", "1 ölçü kabı (kaynak ölçüsü)"], ["usda-2709281", "Raspberries, raw", "Ahududu (çiğ)", 57, 150, "Meyve", "1 cup", "1 ölçü kabı (kaynak ölçüsü)"]];
for(const [id,name,title,kcal,g,category,portion,label] of stage28Rows){
 const f=visible.find(f=>f.id===id);assert.ok(f,'missing Stage28 record '+id);
 assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyCategory(f),category);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert.equal(f.source,'USDA FNDDS 2021-2023');
 assert.ok(f.portions.some(p=>p.label===portion&&p.grams===g));assert.equal(s.dailyAmount(f,portion,1),g);assert.equal(s.dailySearch(visible,title)[0].id,id);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);assert.equal(s.dailyPortions({...f,portions:[{label:portion,grams:g+1}]}).length,0);
}
assert.equal(new Set(visible.map(f=>s.normalize(s.dailyLabel(f)))).size,visible.length);
console.log('PASS Stage28 12 exact source identities and measures');
// Stage29: exact USDA breakfast, grain, dairy and edible nut portions.
const stage29Rows=[["usda-2705422", "Yogurt, Greek, whole milk, plain", "Yunan tipi süzme yoğurt (tam yağlı, sade)", 94, 245, "Süt ürünleri", "1 cup", "1 ölçü kabı (kaynak ölçüsü)"], ["usda-2705423", "Yogurt, Greek, low fat milk, plain", "Yunan tipi süzme yoğurt (az yağlı, sade)", 67, 245, "Süt ürünleri", "1 cup", "1 ölçü kabı (kaynak ölçüsü)"], ["usda-2705424", "Yogurt, Greek, nonfat milk, plain", "Yunan tipi süzme yoğurt (yağsız, sade)", 59, 245, "Süt ürünleri", "1 cup", "1 ölçü kabı (kaynak ölçüsü)"], ["usda-2705750", "Cheese, Ricotta", "Ricotta peyniri", 148, 246, "Süt ürünleri", "1 cup", "1 ölçü kabı (kaynak ölçüsü)"], ["usda-2705723", "Cheese, Mozzarella, part skim", "Mozzarella peyniri (kısmen yağsız sütten)", 296, 21, "Süt ürünleri", "1 slice", "1 dilim"], ["usda-2708381", "Oatmeal, regular or quick, made with water, no added fat", "Yulaf lapası (su ile, ilave yağ yok)", 64, 240, "Kahvaltılık", "1 cup, cooked", "1 ölçü kabı (pişmiş)"], ["usda-2708383", "Oatmeal, regular or quick, made with milk, no added fat", "Yulaf lapası (süt ile, ilave yağ yok)", 116, 240, "Kahvaltılık", "1 cup, cooked", "1 ölçü kabı (pişmiş)"], ["usda-2708400", "Quinoa, no added fat", "Pişmiş kinoa (ilave yağ yok)", 120, 170, "Temel gıda", "1 cup, cooked", "1 ölçü kabı (pişmiş)"], ["usda-2708414", "Rice, brown, cooked, no added fat", "Pişmiş esmer pirinç (ilave yağ yok)", 123, 195, "Temel gıda", "1 cup, cooked", "1 ölçü kabı (pişmiş)"], ["usda-2707486", "Almonds, unroasted", "Kavrulmamış badem", 626, 28.35, "Kuruyemiş", "1 oz", "1 kaynak ölçüsü (1 ons)"], ["usda-2707494", "Cashews, unroasted", "Kavrulmamış kaju", 574, 28.35, "Kuruyemiş", "1 oz", "1 kaynak ölçüsü (1 ons)"], ["usda-2707530", "Pistachio nuts, unsalted", "Tuzsuz Antep fıstığı (iç)", 582, 28.35, "Kuruyemiş", "1 oz, without shell", "1 kaynak ölçüsü (1 ons, kabuksuz)"]];
for(const [id,name,title,kcal,g,category,portion,label] of stage29Rows){
 const f=visible.find(f=>f.id===id);assert.ok(f,'missing Stage29 record '+id);
 assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyCategory(f),category);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert.equal(f.source,'USDA FNDDS 2021-2023');
 assert.ok(f.portions.some(p=>p.label===portion&&p.grams===g));assert.equal(s.dailyAmount(f,portion,1),g);assert.equal(s.dailySearch(visible,title)[0].id,id);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);assert.equal(s.dailyPortions({...f,portions:[{label:portion,grams:g+1}]}).length,0);
}
assert.equal(new Set(visible.map(f=>s.normalize(s.dailyLabel(f)))).size,visible.length);
console.log('PASS Stage29 12 exact source identities and edible source measures');
assert.equal(visible.length,436);assert.equal(visible.filter(f=>s.dailyPortions(f).length).length,427);
assert.deepEqual(s.dailySearch(visible,'menemen').map(f=>f.id),[]);
console.log('PASS Stage19 six exact USDA identities, measurements and negative checks');
// Object literals silently shadow duplicate keys; inspect declarations before evaluation.
function assertUniqueDailyKeys(text){
 const section=text.match(/const dailyRecords=Object\.freeze\(\{([\s\S]*?)\n  \}\);/);assert.ok(section,'dailyRecords declaration not found');
 const ids=[...section[1].matchAll(/^\s*["'](usda-\d+)["']\s*:/gm)].map(m=>m[1]);const seen=new Set();for(const id of ids){assert(!seen.has(id),'duplicate source declaration: '+id);seen.add(id);}return seen;
}
const catalogSource=require('node:fs').readFileSync(require('node:path').join(__dirname,'../food-search.js'),'utf8');
assert.throws(()=>assertUniqueDailyKeys(catalogSource.replace('const dailyRecords=Object.freeze({','const dailyRecords=Object.freeze({\n    "usda-2709930":{},')),/duplicate source declaration: usda-2709930/);
assert.equal(assertUniqueDailyKeys(catalogSource).size,visible.filter(f=>f.id.startsWith('usda-')).length);
console.log('PASS Stage19 raw source-key duplication mutation detected');
// V1.0: Stage20–24 published recipe catalogue checks are preserved in the
// immutable Stage40 research archive. Release must exclude these records.
assert(!visible.some(f=>f.verification==='published_recipe'||f.id.startsWith('recipe-prnt-')));
assert.equal(new Set(visible.map(f=>f.id)).size,visible.length);
assert.equal(new Set(visible.map(f=>s.normalize(s.dailyLabel(f)))).size,visible.length);
// Stage25: additive CC0 USDA records while PRNT distribution remains blocked.
const stage25Rows=[['usda-2709872','Beets, fresh, cooked, no added fat','Pişmiş taze pancar (ilave yağ yok)',45,170],['usda-2709937','Mushrooms, fresh, cooked, no added fat','Pişmiş taze mantar (ilave yağ yok)',39,155],['usda-2709941','Mushrooms, fresh, cooked with oil','Pişmiş taze mantar (sıvı yağ ile)',70,160]];
for(const [id,name,title,kcal,g] of stage25Rows){
 const f=visible.find(f=>f.id===id);assert.ok(f,'missing Stage25 record '+id);
 assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(f.kcal,kcal);
 assert.ok(f.portions.some(p=>p.label==='1 cup'&&p.grams===g));assert.equal(s.dailyAmount(f,'1 cup',1),g);
 assert.equal(s.dailySearch(visible,title)[0].id,id);
}
assert.equal(new Set(visible.map(f=>s.normalize(s.dailyLabel(f)))).size,visible.length);
console.log('PASS Stage25 exact USDA identity, measures and energy');

// Stage30: exact source identities, not inferred portions.
const stage30Rows=[["usda-2709165", "Grapefruit, raw", "Greyfurt (çiğ)", 42, 154, "Meyve", "1 half", "Yarım adet"], ["usda-2709246", "Papaya, raw", "Papaya (çiğ)", 43, 40, "Meyve", "1 slice/chunk", "1 dilim/parça"], ["usda-2709254", "Pear, raw", "Armut (çiğ, FNDDS kaynak ölçüsü)", 59, 180, "Meyve", "1 fruit", "1 adet"], ["usda-2709265", "Plum, raw", "Erik (çiğ, FNDDS kaynak ölçüsü)", 46, 75, "Meyve", "1 fruit", "1 adet"], ["usda-2707159", "Egg, whole, fried with butter", "Tereyağında pişmiş yumurta", 182, 55, "Kahvaltılık", "1 egg", "1 adet"], ["usda-2707161", "Egg, whole, fried with cooking spray", "Pişirme spreyi ile tavada yumurta", 149, 50, "Kahvaltılık", "1 egg", "1 adet"], ["usda-2707756", "Bread, rye, toasted", "Çavdar ekmeği (kızartılmış)", 285, 29, "Temel gıda", "1 medium or regular slice", "1 orta dilim"], ["usda-2707533", "Almond butter", "Badem ezmesi (genel ürün)", 641, 16, "Kuruyemiş", "1 tablespoon", "1 yemek kaşığı"]];
for(const [id,name,title,kcal,g,category,portion,label] of stage30Rows){
 const f=visible.find(f=>f.id===id);assert.ok(f,'missing Stage30 record '+id);assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyCategory(f),category);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert.equal(f.source,'USDA FNDDS 2021-2023');
 assert.ok(f.portions.some(p=>p.label===portion&&p.grams===g));assert.equal(s.dailyAmount(f,portion,1),g);assert.equal(s.dailySearch(visible,title)[0].id,id);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);assert.equal(s.dailyPortions({...f,portions:[{label:portion,grams:g+1}]}).length,0);
}
assert.equal(new Set(visible.map(f=>s.normalize(s.dailyLabel(f)))).size,visible.length);
console.log('PASS Stage30 eight exact source identities and measures');

// Stage31: exact source identities, not inferred portions.
const stage31Rows=[["usda-2706303", "Fish, trout, baked or broiled", "Fırında veya ızgarada pişmiş alabalık", 216, 135, "Yemek", "1 large fillet", "1 büyük fileto"], ["usda-2706307", "Fish, trout, steamed", "Buharda pişmiş alabalık", 178, 90, "Yemek", "1 small/regular fillet", "1 küçük/orta fileto"], ["usda-2707710", "Bread, whole wheat, toasted", "Tam buğday ekmeği (kızartılmış)", 279, 33, "Temel gıda", "1 medium or regular slice", "1 orta dilim"], ["usda-2709245", "Nectarine, raw", "Nektarin (çiğ)", 43, 140, "Meyve", "1 fruit", "1 adet"], ["usda-2707582", "Sunflower seeds, plain, unsalted", "Tuzsuz ayçekirdeği (kabuksuz iç)", 582, 28.35, "Kuruyemiş", "1 oz, without shell", "1 kaynak ölçüsü (1 ons, kabuksuz)"]];
for(const [id,name,title,kcal,g,category,portion,label] of stage31Rows){
 const f=visible.find(f=>f.id===id);assert.ok(f,'missing Stage31 record '+id);assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyCategory(f),category);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert.equal(f.source,'USDA FNDDS 2021-2023');
 assert.ok(f.portions.some(p=>p.label===portion&&p.grams===g));assert.equal(s.dailyAmount(f,portion,1),g);assert.equal(s.dailySearch(visible,title)[0].id,id);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);assert.equal(s.dailyPortions({...f,portions:[{label:portion,grams:g+1}]}).length,0);
}
assert.equal(new Set(visible.map(f=>s.normalize(s.dailyLabel(f)))).size,visible.length);
console.log('PASS Stage31 five exact source identities and measures');

// Stage33: exact source identities, not inferred portions.
const stage33Rows=[["usda-2706261", "Fish, herring", "Ringa balığı (genel tarif)", 245, 90, "Yemek", "1 fillet, any size", "1 fileto"], ["usda-2706268", "Fish, mackerel, canned", "Konserve uskumru (genel ürün)", 156, 135, "Yemek", "1 cup", "1 kaynak fincanı"], ["usda-2707418", "Chickpeas, from canned, no added fat", "Konserve nohut (ilave yağ yok)", 146, 180, "Yemek", "1 cup", "1 kaynak fincanı"], ["usda-2707730", "Bread, pita, whole wheat", "Tam buğday pita ekmeği", 262, 57, "Temel gıda", "1 medium pita", "1 orta adet"], ["usda-2709395", "Potato, boiled, from fresh,  peel eaten, no added fat", "Haşlanmış patates (kabuğu ile, ilave yağ yok)", 93, 170, "Yemek", "1 medium", "1 orta adet"], ["usda-2709875", "Beets, fresh, cooked, fat added", "Pişmiş taze pancar (yağ eklenmiş)", 67, 175, "Yemek", "1 cup", "1 kaynak fincanı"], ["usda-2709903", "Cauliflower, fresh, cooked with butter or margarine", "Pişmiş taze karnabahar (tereyağı veya margarin ile)", 46, 160, "Yemek", "1 cup", "1 kaynak fincanı"], ["usda-2707426", "Lentils, from canned", "Konserve mercimek (genel ürün)", 166, 185, "Yemek", "1 cup", "1 kaynak fincanı"]];
for(const [id,name,title,kcal,g,category,portion,label] of stage33Rows){
 const f=visible.find(f=>f.id===id);assert.ok(f,'missing Stage33 record '+id);assert.equal(f.name,name);assert.equal(s.dailyLabel(f),title);assert.equal(s.dailyCategory(f),category);assert.equal(f.kcal,kcal);assert.equal(f.basis,'per_100g');assert.equal(f.source,'USDA FNDDS 2021-2023');
 assert.ok(f.portions.some(p=>p.label===portion&&p.grams===g));assert.equal(s.dailyAmount(f,portion,1),g);assert.equal(s.dailySearch(visible,title)[0].id,id);assert.equal(s.dailyPortions({...f,name:'unrelated'}).length,0);assert.equal(s.dailyPortions({...f,portions:[{label:portion,grams:g+1}]}).length,0);
}
assert.equal(new Set(visible.map(f=>s.normalize(s.dailyLabel(f)))).size,visible.length);
console.log('PASS Stage33 eight exact source identities and measures');
