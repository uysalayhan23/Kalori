const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const source=name=>fs.readFileSync(path.join(root,name),'utf8');
const inline=(name,part)=>[...source(name).matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .map(m=>m[1]).find(script=>script.includes(part));

class Element {
  constructor(){this.value='';this.textContent='';this.children=[];this.events={};this.attributes={};this.style={};this.hidden=false;this.disabled=false;this.focused=false;this.scrolled=false;}
  setAttribute(name,value){this.attributes[name]=value;}
  replaceChildren(...children){this.children=children;}
  append(...children){this.children.push(...children);}
  addEventListener(name,handler){this.events[name]=handler;}
  click(){return (this.onclick||this.events.click)?.({preventDefault(){}});}
  focus(){this.focused=true;}
  scrollIntoView(){this.scrolled=true;}
  reset(){}
}
const makeContext=(foods)=>{
  const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)};
  const memory=new Map();
  const ctx={
    document:{getElementById:get,createElement:()=>new Element()},
    localStorage:{getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value)},
    KaloriFoodCatalog:{foods},KaloriPackagedFoods:[],KaloriFoodQuality:(require('../food-quality.js'),globalThis.KaloriFoodQuality),
    KaloriFoodSearch:require('../food-search.js'),
    KaloriFoodNutrition:{format:x=>String(x),describe:()=>'',details:()=>new Element()},
    KaloriJournal:{read:()=>({entries:[],water:{}})},
    Date,Math,JSON,Number,String,Set,Map,URLSearchParams,console,confirm:()=>true,
    Option:class{constructor(text,value){this.text=text;this.value=value;}},
    location:{search:''},setTimeout:()=>1,clearTimeout:()=>{},
    AbortController:class{constructor(){this.signal={};}abort(){}},fetch:()=>{throw Error('Typing should not reach network')}
  };
  ctx.globalThis=ctx;
  return {ctx,get,memory};
};

const sample=Array.from({length:20},(_,i)=>({id:'seed-'+i,name:'Örnek yiyecek '+String(i).padStart(2,'0'),category:'Örnek',kcal:100+i,source:'user'}));
const foods=makeContext(sample);
const foodInline=inline('foods.html','kalori_food_library_v1');
assert.ok(foodInline,'food UI controller is available');
vm.runInNewContext(foodInline,foods.ctx,{timeout:5000});
assert.equal(foods.get('results').children.length,1,'only selected food detail is visible');
assert.equal(foods.get('resultSelect').children.length,21,'all twenty items are accessible in one dropdown');
const first=foods.get('results').children[0];
assert.equal(first.attributes.role,'listitem','screen readers identify results as a list');
const actions=first.children[1].children;
assert.match(actions[0].attributes['aria-label'],/Örnek yiyecek 00 işlemleri/);
assert.match(actions[1].attributes['aria-label'],/Örnek yiyecek 00 kaydını düzenle/);
assert.match(actions[2].attributes['aria-label'],/Örnek yiyecek 00 kaydını sil/);
foods.get('resultSelect').value='seed-15';foods.get('resultSelect').events.change();
assert.equal(foods.get('results').children.length,1,'changing a native selection replaces the single card');
assert.match(foods.get('results').children[0].children[0].children[0].textContent,/Örnek yiyecek 15/);

const pendingFoods=makeContext(sample);
pendingFoods.memory.set('kalori_restore_pending_v1','pending');
vm.runInNewContext(foodInline,pendingFoods.ctx,{timeout:5000});
pendingFoods.get('name').value='Ev çorbası';pendingFoods.get('cat').value='Ev yemekleri';pendingFoods.get('kcal').value='40';
pendingFoods.get('editor').events.submit({preventDefault(){}});
assert.equal(pendingFoods.memory.has('kalori_food_library_v1'),false,'custom food edits cannot write during pending restore');
assert.match(pendingFoods.get('status').textContent,/korunuyor/);

// Another tab can begin the combined-v3 restore after the first marker read,
// while this tab's personal-food storage write is in progress. A completed
// setItem is not proof the entire save is safe to acknowledge.
const racedFoods=makeContext(sample);
const racedSetItem=racedFoods.ctx.localStorage.setItem;
racedFoods.ctx.localStorage.setItem=(key,value)=>{
  racedSetItem(key,value);
  if(key==='kalori_food_library_v1')racedFoods.memory.set('kalori_restore_pending_v1','pending-other-tab');
};
vm.runInNewContext(foodInline,racedFoods.ctx,{timeout:5000});
racedFoods.get('name').value='Yarışta eklenen çorba';racedFoods.get('cat').value='Ev yemekleri';racedFoods.get('kcal').value='45';
racedFoods.get('editor').events.submit({preventDefault(){}});
assert.equal(racedFoods.memory.get('kalori_restore_pending_v1'),'pending-other-tab',
  'a simultaneous combined restore marker must not be overwritten or cleared');
assert.ok(JSON.parse(racedFoods.memory.get('kalori_food_library_v1')).some(food=>food.name==='Yarışta eklenen çorba'),
  'a raced save must not roll back bytes that another tab may already have observed');
assert.doesNotMatch(racedFoods.get('status').textContent,/Kaydedildi/i,
  'do not claim the personal food was safely saved if a combined restore began during storage write');
assert.match(racedFoods.get('status').textContent,/geri yükleme|bekliyor|korunuyor/i,
  'the interrupted editor must explain that a restore may be in progress');

const staleFoods=makeContext(sample);
vm.runInNewContext(foodInline,staleFoods.ctx,{timeout:5000});
const newerFoods=JSON.stringify([{id:'user-added-elsewhere',name:'Başka sekme yiyeceği',category:'Ev',kcal:80}]);
staleFoods.memory.set('kalori_food_library_v1',newerFoods);
staleFoods.get('name').value='Eski sekmenin yiyeceği';staleFoods.get('cat').value='Ev';staleFoods.get('kcal').value='100';
staleFoods.get('editor').events.submit({preventDefault(){}});
assert.equal(staleFoods.memory.get('kalori_food_library_v1'),newerFoods,'stale foods UI must not erase another tab\'s new food');
assert.match(staleFoods.get('status').textContent,/değişti|yenile/);

require('../usda-foods.js');
const egg=globalThis.KaloriUSDAFoods.foods.find(f=>f.id==='usda-173424');
const builder=makeContext([egg]);
const builderInline=inline('meal-builder.html','const base=');
assert.ok(builderInline,'meal builder controller is available');
vm.runInNewContext(builderInline,builder.ctx,{timeout:5000});
builder.get('food').value=egg.id;builder.get('food').events.change();
assert.equal(builder.get('portionRow').hidden,false);
builder.get('portionPreset').value='large';builder.get('portionPreset').events.change();
assert.equal(builder.get('grams').value,'50');
builder.get('portionUp').click();
assert.equal(builder.get('grams').value,'100');
assert.equal(builder.get('gramFields').hidden,true);
builder.get('portionPreset').value='';builder.get('portionPreset').events.change();
builder.get('grams').value='50';builder.get('gramsUp').click();
assert.equal(builder.get('grams').value,'75');
assert.equal(builder.get('portionPreset').value,'','manual plus button must clear the old portion choice');
builder.get('add').click();
assert.match(builder.get('message').textContent,/öğüne eklendi/,'user receives clear add confirmation');
const remove=builder.get('items').children[0].children[1];
assert.match(remove.attributes['aria-label'],/Haşlanmış yumurta öğünden kaldır/);
remove.click();
assert.match(builder.get('message').textContent,/öğünden çıkarıldı/,'removal is announced');

const css=source('kalori-ui.css');
assert.match(source('meal-builder.html'),/id="portionPreset"[^>]*aria-describedby="portionSource"/,'screen reader must hear source/portion warnings with the picker');
assert.match(css,/\.kh-source-portions\{[^}]*max-height:none;overflow:visible/,'portion details should not hide a second nested scroll on narrow phones');
assert.match(css,/\.kh-source-portions \.kh-source-portion\{[^}]*min-height:48px/,'source portion tap actions must be at least 48 px tall');
assert.match(css,/\.kh-nutrient-details>summary\{[^}]*min-height:44px/,'source detail heading must be keyboard/touch reachable');
assert.match(css,/#portionRow select\{[^}]*min-height:48px/,'native portion picker needs a 48 px touch target');
assert.match(css,/@media\(max-width:420px\)/,'narrow phone-specific layout required');
assert.match(css,/\.kh-food-add\{[^}]*min-height:44px/,'food add target must reach 44px');
assert.match(css,/\.kh-item-actions summary\{[^}]*min-height:44px/,'actions must reach 44px');
assert.match(css,/\.kh-item-actions button\{[^}]*min-height:44px/,'edit/delete must reach 44px');
assert.match(css,/\.kh-tabbar a\{[^}]*white-space:normal/,'five bottom-tab labels must wrap at 320px with 200% font scaling');
assert.match(css,/\.kh-tabbar a\{[^}]*overflow-wrap:anywhere/,'long translated bottom-tab labels must not overlap their neighbors');
assert.match(css,/body\{[^}]*padding-bottom:calc\(136px \+ env\(safe-area-inset-bottom,0px\)\)/,'fixed bottom navigation must reserve space for enlarged two/three-line labels');
assert.match(css,/\.kh-market-filter\{[^}]*border:[^;]+;[^}]*padding:/,'Turkish retailer and brand selectors should have one compact, visible filter panel');
assert.match(css,/\.kh-market-choices\{[^}]*display:grid;[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/,'retailer and brand selectors should be paired at tablet widths');
assert.match(css,/\.kh-market-choice,\.kh-brand-choice\{[^}]*min-height:48px;[^}]*width:100%/,'market and brand controls must be full-width 48px native selectors');
assert.match(css,/\.kh-market-choice:focus-visible,\.kh-brand-choice:focus-visible\{[^}]*outline:3px solid/,'market filters need a strong keyboard focus indicator');
assert.match(css,/@media\(max-width:520px\)\{\.kh-market-choices\{grid-template-columns:1fr\}/,'320px Android screens and 200% text must stack retailer/brand filters without horizontal scroll');
assert.match(css,/\.kh-local-shortcuts\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/,'meal quick Turkish-food searches should use two compact columns on Android phones');
assert.match(css,/\.kh-local-shortcuts\[hidden\]\{display:none!important\}/,'hiding meal quick searches must work despite the author-level grid display');
assert.match(css,/\.kh-local-shortcut\{[^}]*min-width:0;[^}]*min-height:48px!important;[^}]*overflow-wrap:anywhere/,'320px meal shortcut labels must wrap inside 48px accessible tap targets');
assert.match(css,/\.kh-market-link\{[^}]*display:inline-flex;[^}]*min-height:44px/,'market discovery entry point must be touch accessible');
console.log('PASS: accessible native food selector, single detail card, source-aware controls, 44px targets and meal feedback.');
