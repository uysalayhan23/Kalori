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
    KaloriFoodCatalog:{foods},KaloriPackagedFoods:[],KaloriFoodQuality:{warning:()=>'',blocksGrams:()=>false},
    KaloriFoodNutrition:{format:x=>String(x),describe:()=>'',details:()=>new Element()},
    KaloriJournal:{read:()=>({entries:[],water:{}})},
    Date,Math,JSON,Number,String,Set,Map,URLSearchParams,console,confirm:()=>true,
    Option:class{constructor(text,value){this.text=text;this.value=value;}},
    location:{search:''},setTimeout:()=>1,clearTimeout:()=>{},
    AbortController:class{constructor(){this.signal={};}abort(){}},fetch:()=>{throw Error('Typing should not reach network')}
  };
  ctx.globalThis=ctx;
  return {ctx,get};
};

const sample=Array.from({length:20},(_,i)=>({id:'seed-'+i,name:'Örnek yiyecek '+String(i).padStart(2,'0'),category:'Örnek',kcal:100+i,source:'estimate'}));
const foods=makeContext(sample);
const foodInline=inline('foods.html','kalori_food_library_v1');
assert.ok(foodInline,'food UI controller is available');
vm.runInNewContext(foodInline,foods.ctx,{timeout:5000});
assert.equal(foods.get('results').children.length,8);
assert.equal(foods.get('pageInfo').textContent,'1 / 3');
const first=foods.get('results').children[0];
assert.equal(first.attributes.role,'listitem','screen readers identify results as a list');
const actions=first.children[1].children;
assert.match(actions[0].attributes['aria-label'],/Örnek yiyecek 00 işlemleri/);
assert.match(actions[1].attributes['aria-label'],/Örnek yiyecek 00 kaydını düzenle/);
assert.match(actions[2].attributes['aria-label'],/Örnek yiyecek 00 kaydını sil/);
foods.get('nextPage').click();
assert.equal(foods.get('pageInfo').textContent,'2 / 3');
assert.equal(foods.get('results').children.length,8,'next page stays within eight results');
assert.equal(foods.get('results').focused,true,'pagination restores keyboard/screen-reader focus to the changed results');
assert.equal(foods.get('results').scrolled,true,'pagination scrolls results back into view');

const egg={id:'seed-egg',name:'Yumurta, haşlanmış',category:'Yumurta',kcal:143,source:'USDA FNDDS 2021-2023',
  portions:[{label:'1 adet',grams:50}]};
const builder=makeContext([egg]);
const builderInline=inline('meal-builder.html','const base=');
assert.ok(builderInline,'meal builder controller is available');
vm.runInNewContext(builderInline,builder.ctx,{timeout:5000});
builder.get('food').value=egg.id;builder.get('food').events.change();
assert.equal(builder.get('portionRow').hidden,false);
builder.get('portionPreset').value='50';builder.get('portionPreset').events.change();
assert.equal(builder.get('grams').value,'50');
builder.get('gramsUp').click();
assert.equal(builder.get('grams').value,'75');
assert.equal(builder.get('portionPreset').value,'','manual plus button must clear the old portion choice');
builder.get('add').click();
assert.match(builder.get('message').textContent,/öğüne eklendi/,'user receives clear add confirmation');
const remove=builder.get('items').children[0].children[1];
assert.match(remove.attributes['aria-label'],/Yumurta, haşlanmış öğünden kaldır/);
remove.click();
assert.match(builder.get('message').textContent,/öğünden çıkarıldı/,'removal is announced');

const css=source('kalori-ui.css');
assert.match(css,/@media\(max-width:420px\)/,'narrow phone-specific layout required');
assert.match(css,/\.kh-food-add\{[^}]*min-height:44px/,'food add target must reach 44px');
assert.match(css,/\.kh-item-actions summary\{[^}]*min-height:44px/,'actions must reach 44px');
assert.match(css,/\.kh-item-actions button\{[^}]*min-height:44px/,'edit/delete must reach 44px');
console.log('PASS: accessible paginated mobile results, source-aware controls, 44px targets, correct portion edits and clear meal feedback.');
