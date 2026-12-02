const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'..','barcode.html'),'utf8');
const inline=[...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .map(match=>match[1]).find(text=>text.includes('Open Food Facts'));
assert.ok(inline,'barcode scanner script available');

class Element {
  constructor(){this.value='';this.textContent='';this.children=[];this.events={};this.disabled=false;this.className='';}
  addEventListener(name,listener){this.events[name]=listener;}
  replaceChildren(...children){this.children=children;}
  append(...children){this.children.push(...children);}
  click(){return this.events.click?.({preventDefault(){}});}
}

const nodes=new Map();
const get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
const backing=new Map();
const localStorage={getItem:key=>backing.get(key)??null,setItem:(key,value)=>backing.set(key,value)};
const responders=new Map();
const fetch=url=>new Promise((resolve,reject)=>{
  const code=url.match(/\/product\/(\d+)/)?.[1];
  assert.ok(code,'barcode included in source lookup');
  responders.set(code,{resolve,reject});
});
vm.runInNewContext(inline,{document:{getElementById:get,createElement:()=>new Element()},
  fetch,localStorage,KaloriFoodQuality:(require('../food-quality.js'),globalThis.KaloriFoodQuality),AbortController:class{constructor(){this.signal={};}abort(){}},
  setTimeout:()=>1,clearTimeout:()=>{},Date,JSON,Math,Number,String,Array,Object,console},{timeout:3000});

const product=(code,name,kcal)=>({ok:true,json:async()=>({status:1,product:{product_name_tr:name,
  nutriments:{'energy-kcal_100g':kcal,proteins_100g:0,fat_100g:0,carbohydrates_100g:0}}})});
const drain=()=>new Promise(resolve=>setImmediate(resolve));

(async()=>{
  // Synthetic EAN-13 numbers below each have valid GS1 check digits; only
  // the explicitly rejected sample near the bottom intentionally does not.
  const a='8691234567807',b='8691234567814';
  get('barcode').value=a;
  const first=get('search').click();
  assert.ok(responders.has(a));
  // Although the search button is disabled, Enter in the input dispatches
  // search() again; two OFF requests may complete in either order.
  get('barcode').value=b;
  get('barcode').events.keydown({key:'Enter',preventDefault(){}});
  assert.ok(responders.has(b),'input Enter starts the second request');
  responders.get(b).resolve(product(b,'Güncel ürün B',150));
  await drain();
  assert.equal(get('result').children.length,1,'newer product preview appears');
  responders.get(a).resolve(product(a,'Eski ürün A',290));
  await first;
  await drain();
  assert.equal(get('result').children.length,1,
    'late first response must not append a second stale product after latest search');
  const add=get('result').children[0].children.at(-1);
  add.click();
  const saved=JSON.parse(backing.get('kalori_food_library_v1')||'[]');
  assert.equal(saved.length,1);
  assert.equal(saved[0].id,'user-off-'+b,'latest preview must save its own barcode, never stale A');
  assert.equal(saved[0].name,'Güncel ürün B');
  assert.equal(saved[0].kcal,150,'source value comes from correct product only');
  // An obsolete failed fetch must not overwrite the current search's loading
  // message or re-enable the button while a newer request is still pending.
  const c='8691234567821',d='8691234567838';
  get('barcode').value=c;
  const third=get('search').click();
  get('barcode').value=d;
  get('barcode').events.keydown({key:'Enter',preventDefault(){}});
  assert.ok(responders.has(d));
  responders.get(c).reject(Error('stale network error'));
  await third;
  await drain();
  assert.equal(get('search').disabled,true,
    'old error must not unlock the button while the newer barcode is loading');
  assert.match(get('message').textContent,/aranıyor/i,
    'old error must not replace the newer request status with a misleading failure');
  responders.get(d).resolve(product(d,'Yeni ürün D',85));
  await drain();
  assert.equal(get('search').disabled,false,'latest lookup returns the button to normal');
  assert.equal(get('result').children.length,1,'latest lookup has only one result');
  // If the second, superseding input is invalid, its early return must still
  // unlock the button: the old request is now stale and cannot clean it up.
  const e='8691234567845';
  get('barcode').value=e;
  const fifth=get('search').click();
  assert.equal(get('search').disabled,true);
  get('barcode').value='123';
  get('barcode').events.keydown({key:'Enter',preventDefault(){}});
  assert.equal(get('search').disabled,false,
    'a superseding invalid barcode must not leave the search button disabled forever');
  responders.get(e).resolve(product(e,'Eski ürün E',90));
  await fifth;
  await drain();
  assert.equal(get('result').children.length,0,'stale E result cannot reappear after invalid new input');

  get('barcode').value='8691234567891'; // Invalid EAN-13 check digit.
  const invalidChecksumLookup=get('search').click();
  assert.equal(responders.has('8691234567891'),false,
    'syntactically numeric but checksum-invalid GTIN must never be sent to OFF');
  await invalidChecksumLookup;
  assert.equal(get('result').children.length,0);
  assert.match(get('message').textContent,/geçerli|kontrol/i);
  get('barcode').value='123456789'; // Nine digits are not a GTIN length.
  const invalidLengthLookup=get('search').click();
  assert.equal(responders.has('123456789'),false,'GTIN accepts 8, 12, 13 or 14 digits only');
  await invalidLengthLookup;

  // An OFF community response must not convert blank or boolean nutrition
  // into real zero kcal; these are unknown values with no saveable preview.
  const blankEnergyCode='012345678905'; // Valid UPC-A / GTIN-12.
  get('barcode').value=blankEnergyCode;
  const blankLookup=get('search').click();
  responders.get(blankEnergyCode).resolve(product(blankEnergyCode,'Beyaz peynir','   '));
  await blankLookup;
  assert.equal(get('result').children.length,0,'whitespace kcal is not an observed 0-kcal value');
  assert.match(get('message').textContent,/kalori.*eksik/i);

  const falseEnergyCode='86912341'; // Valid EAN-8 / GTIN-8.
  get('barcode').value=falseEnergyCode;
  const falseLookup=get('search').click();
  responders.get(falseEnergyCode).resolve(product(falseEnergyCode,'Yoğurt',false));
  await falseLookup;
  assert.equal(get('result').children.length,0,'boolean kcal is unknown, not zero');

  const fallbackCode='08691234567890'; // Valid GTIN-14.
  get('barcode').value=fallbackCode;
  const fallbackLookup=get('search').click();
  responders.get(fallbackCode).resolve({ok:true,json:async()=>({status:1,product:{
    product_name_tr:'  ',product_name:'Anadolu sütü',brands:'50 g',
    nutriments:{'energy-kcal_100g':64,proteins_100g:3.2,fat_100g:3.5,carbohydrates_100g:4.5}
  }})});
  await fallbackLookup;
  assert.equal(get('result').children.length,1,'sourced fallback name should be visible when Turkish name is blank');
  get('result').children[0].children.at(-1).click();
  const savedAfterFallback=JSON.parse(backing.get('kalori_food_library_v1'));
  assert.equal(savedAfterFallback.length,2,'a new sourced barcode must preserve previously saved offline food');
  const fallbackSaved=savedAfterFallback.find(item=>item.barcode===fallbackCode);
  assert.equal(fallbackSaved?.name,'Anadolu sütü','source name falls back to nonblank original label');
  assert.equal(fallbackSaved?.brand,'','a package size alone is not evidence of a food brand');
  console.log('PASS: concurrent barcode lookups cannot save an older product under a newer preview.');
})().catch(error=>{console.error(error);process.exitCode=1;});
