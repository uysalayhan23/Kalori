const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'../food-nutrition-ui.js'),'utf8');
class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.events={};this.textContent='';this.isConnected=true;this.open=false;}
  append(...children){this.children.push(...children);}
  addEventListener(name,callback){this.events[name]=callback;}
  async toggle(open){this.open=open;return this.events.toggle?.();}
}
const document={createElement:tag=>new Element(tag)};
let requested=0;
const payload={version:1,definitions:{'1003':{name:'Protein',unit:'g'},'1093':{name:'Sodium',unit:'mg'}},foods:{'2705385':{'1003':3.27,'1093':38,'9999':null}}};
const context={document,fetch:async url=>{
  assert.equal(url,'./usda-nutrients.json','nutrient file must be loaded only from the local app');
  requested++;
  if(requested===1)throw Error('temporary file access failure');
  return {ok:true,json:async()=>payload};
},console};context.globalThis=context;
vm.runInNewContext(source,context,{timeout:2000});
const nutrition=context.KaloriFoodNutrition;
const row={id:'usda-2705385',fdcId:2705385,name:'Milk, whole',source:'USDA FNDDS 2021-2023',sourceReference:'https://fdc.nal.usda.gov/food-details/2705385/nutrients',kcal:61,protein:3.27,portions:[{label:'1 cup',grams:244}]};
assert.match(nutrition.portionLabel(row.portions[0],row),/ABD ölçü kabı.*1 cup/,'USDA cup is explained in Turkish without becoming a Turkish drinking glass');
assert.match(nutrition.portionLabel({label:'1 large egg',grams:50},row),/büyük yumurta.*1 large egg/);
const sourceCan={label:'1 can (12 fl oz)',grams:372};
assert.match(nutrition.portionLabel(sourceCan,row),/kutu.*12 sıvı ons.*1 can \(12 fl oz\)/,'source fluid ounces are explained but never converted to guessed ml');
assert.doesNotMatch(nutrition.portionLabel(sourceCan,row),/\bml\b/i,'source liquid mass cannot be presented as a guessed ml volume');
assert.match(nutrition.portionLabel({label:'1/2 cup',grams:128},row),/1\/2 ABD ölçü kabı.*1\/2 cup/,'fractional source cup must stay an exact fraction, not a guessed household volume');
assert.equal(nutrition.portionLabel(sourceCan,{source:'user'}),sourceCan.label,'personal portion names stay untouched');
const walk=(element,tag)=>[...(element.tagName===tag?[element]:[]),...element.children.flatMap(child=>walk(child,tag))];
(async()=>{
  const card=nutrition.details(row);
  assert.equal(requested,0,'closed details must not load 11MB nutrient data');
  await card.toggle(true);
  assert.equal(requested,1);
  assert.ok(walk(card,'p').some(p=>p.textContent.includes('yeniden açarak tekrar')),'failed load offers retry');
  assert.equal(walk(card,'a').length,2,'source and 1 official portion available despite fetch failure');
  await card.toggle(false);
  await card.toggle(true);
  assert.equal(requested,2,'retry reloads only after another user open');
  assert.equal(walk(card,'tr').length,2,'known numeric measures render, null is not silently zero');
  assert.ok(walk(card,'p').some(p=>p.textContent.includes('2 ölçüm')));
  assert.ok(walk(card,'a').some(a=>a.href==='meal-builder.html?foodId=usda-2705385&grams=244'));
  assert.ok(walk(card,'a').some(a=>/ABD ölçü kabı.*1 cup.*244 g/.test(a.textContent)),'source detail links include Turkish guidance, original USDA quantity and exact mass');
  await card.toggle(false);await card.toggle(true);
  assert.equal(requested,2,'successful nutrient load is cached');
  assert.equal(walk(card,'tr').length,2,'reopening does not append duplicated measurements');

  const second=nutrition.details(row);await second.toggle(true);
  assert.equal(requested,2,'two source foods share the same lazy nutrient data');

  const longPortions=nutrition.details({...row,portions:Array.from({length:16},(_,i)=>({label:'Kaynak porsiyonu '+(i+1),grams:(i+1)*10}))});
  await longPortions.toggle(true);
  const mainPortions=walk(longPortions,'div').find(el=>el.className==='kh-source-portions');
  assert.equal(mainPortions.children.length,6,'long source portions must show only six direct actions at first');
  const expanded=walk(longPortions,'details').find(el=>el!==longPortions);
  assert.ok(expanded,'remaining source portions need a collapsible section');
  assert.equal(expanded.open,false,'long list starts collapsed to avoid endless mobile scroll');
  assert.match(walk(expanded,'summary')[0]?.textContent||'',/10/);
  assert.equal(walk(longPortions,'a').length,17,'all 16 sourced portions must stay available, not discarded');

  const originalPortions=[{label:'Quantity not specified',grams:255},{label:'1 cup',grams:255}];
  const mixed={...row,portions:originalPortions};const preserved=JSON.stringify(mixed);
  const ambiguity=nutrition.details(mixed);await ambiguity.toggle(true);
  assert.equal(walk(ambiguity,'a').filter(a=>a.href?.includes('meal-builder.html')).length,1,'unquantified source entry must not be a one-tap meal action');
  assert.ok(walk(ambiguity,'p').some(p=>/Quantity not specified.*255 g/.test(p.textContent)),'source label and original grams remain visible but read-only');
  assert.equal(JSON.stringify(mixed),preserved,'source portions and weights must remain unchanged');

  const uncertainDrink={id:'off-juice',name:'Meyve suyu',source:'Open Food Facts',quantity:'500 ml',kcal:45,portions:[{label:'1 bottle',grams:500}]};
  const offDetail=nutrition.details(uncertainDrink);await offDetail.toggle(true);
  assert.equal(walk(offDetail,'a').filter(a=>a.href?.includes('meal-builder.html')).length,0,'unverified OFF gram mass cannot be offered as a liquid ml portion');
  assert.ok(walk(offDetail,'p').some(p=>/1 bottle.*500 g/.test(p.textContent)),'OFF original gram mass stays visible for reference');
  assert.ok(walk(offDetail,'p').every(p=>!p.textContent.includes('225 kcal')),'unknown mass/volume nutrition cannot become a fabricated portion calorie');
  const oversized=nutrition.details({...row,portions:[{label:'1 source package',grams:10001}]});await oversized.toggle(true);
  assert.equal(walk(oversized,'a').filter(a=>a.href?.includes('meal-builder.html')).length,0,'source packages larger than the meal entry limit cannot be directly added');
  assert.ok(walk(oversized,'p').some(p=>/1 source package.*10\.001 g/.test(p.textContent)),'oversized source mass stays visible without truncation or conversion');

  const unsafe=nutrition.details({id:'user-1',name:'Ev yemeği',source:'user',kcal:120,sourceReference:'javascript:alert(1)',portions:[]});
  await unsafe.toggle(true);
  assert.equal(walk(unsafe,'a').length,0,'untrusted URL cannot become a clickable link');
  assert.ok(walk(unsafe,'p').some(p=>p.textContent.includes('bilinmiyor')));
  // Personal v3 foods can retain arbitrary legacy metadata, including a
  // copied fdcId. It must not turn homemade food into a different USDA food's
  // nutrient table simply because an ID happens to be present.
  const copiedUSDAId={id:'user-homemade',name:'Ev yemeğim',source:'Kişisel tarif',fdcId:2705385,kcal:320,protein:14,portions:[]};
  const personalCard=nutrition.details(copiedUSDAId);await personalCard.toggle(true);
  assert.equal(walk(personalCard,'tr').length,0,
    'personal recipes must never display another source record’s detailed USDA nutrients');
  assert.ok(walk(personalCard,'p').some(p=>p.textContent.includes('Bu kaynağın sunduğu besin alanları')),
    'personal recipe should show only its own known values, without inferred micronutrients');
  const mismatchedOfficial=nutrition.details({...row,id:'usda-2705384'});
  await mismatchedOfficial.toggle(true);
  assert.equal(walk(mismatchedOfficial,'tr').length,0,
    'mismatched USDA identity and fdcId must never borrow a different official nutrient table');
  const zeroLiquid=nutrition.details({id:'off-water',name:'Su',source:'Open Food Facts',quantity:'500 ml',kcal:0,protein:0,carbs:0,fat:0,portions:[]});
  await zeroLiquid.toggle(true);
  assert.ok(walk(zeroLiquid,'p').some(p=>p.textContent.includes('100 g / 100 ml')),'liquid basis must never be mislabeled as 100 grams');
  assert.ok(walk(zeroLiquid,'p').some(p=>p.textContent.includes('0 kcal')),'invariant zero is explained');
  assert.ok(walk(zeroLiquid,'p').every(p=>!p.textContent.includes('Gram girerek hesaplayabilirsin')),'no false gram guidance for liquid');
  const ambiguousLiquid=nutrition.details({id:'off-cola',name:'Kola',source:'Open Food Facts',quantity:'1 L',kcal:42,portions:[]});
  await ambiguousLiquid.toggle(true);
  assert.ok(walk(ambiguousLiquid,'p').some(p=>p.textContent.includes('doğrulanmadı')),'nonzero liquid units must remain blocked');
  context.KaloriFoodSearch={dailyPortions:()=>[{label:'1 ölçü bardağı',sourceLabel:'1 cup',grams:244}]};
  const measured=nutrition.details(row);await measured.toggle(true);
  assert.ok(walk(measured,'a').some(a=>a.href==='meal-builder.html?foodId=usda-2705385&grams=244&measure=1%20cup'),'preserve exact source measure in meal link');
  assert.ok(walk(measured,'a').some(a=>a.textContent.startsWith('1 ölçü bardağı')));
  console.log('PASS: lazy nutrient detail, local-only loading, retry, cached data, safe links, valid portions, and non-fabricated measurements.');
})().catch(error=>{console.error(error);process.exitCode=1});
