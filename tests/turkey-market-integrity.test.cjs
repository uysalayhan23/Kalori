/* Independent Turkey-first food-list regression: never infer current shop stock. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const journal=require('../journal-data.js');
const health=require('../health-records.js');
const backup=require('../full-backup.js');

const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'foods.html'),'utf8');
const actualPackaged={};actualPackaged.globalThis=actualPackaged;
vm.runInNewContext(fs.readFileSync(path.join(root,'packaged-foods.js'),'utf8'),actualPackaged);
assert.ok(actualPackaged.KaloriPackagedFoods.length>0,'Turkey catalog must ship sourced offline packaged foods');
const expectedReportedMarkets=stores=>{
  const chunks=String(stores||'').split(/[,;|]/).map(segment=>segment.toLocaleLowerCase('tr')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/\s+/g,' ').trim());
  return [
    ['BİM',/^bim(?: market(?:ler(?:i)?)?)?$/],
    ['A101',/^a101(?: market(?:ler(?:i)?)?)?$/],
    ['ŞOK',/^sok(?: market(?:ler(?:i)?)?)?$/],
    ['Migros',/^migros(?: jet)?(?: market(?:ler(?:i)?)?)?$/],
    ['Anpa Gross',/^anpa gross(?: market(?:ler(?:i)?)?)?$/]
  ].filter(([,pattern])=>chunks.some(chunk=>pattern.test(chunk))).map(([market])=>market);
};
for(const record of actualPackaged.KaloriPackagedFoods){
  assert.equal(record.source,'Open Food Facts','a packaged product must retain the original data provider');
  assert.equal(record.verification,'community_reported','OFF crowd reports must not be presented as verified market inventory');
  assert.equal(record.store,'','an offline OFF catalog must never promote historical reports to a confirmed sales place');
  assert.equal(record.sourceReference,'https://world.openfoodfacts.org/product/'+record.barcode,
    'each item must keep the exact original barcode citation');
  assert.ok(Number.isFinite(record.kcal)&&record.kcal>=0,'source nutrition cannot be generated from missing numbers');
  assert.ok(typeof record.basis==='string'&&record.basis.includes('verify'),
    'mass/volume basis uncertainty must remain explicit');
  assert.ok(Array.isArray(record.reportedMarketTags),'market tags are derived only from the source reportedStores text');
  if(!String(record.reportedStores||'').trim())
    assert.deepEqual(Array.from(record.reportedMarketTags),[],
      'an OFF item with no source store report may not acquire a market tag from its brand');
  assert.equal(new Set(record.reportedMarketTags).size,record.reportedMarketTags.length,
    'repeated market spellings in a community report must not duplicate a market option');
  assert.deepEqual(Array.from(record.reportedMarketTags),expectedReportedMarkets(record.reportedStores),
    'every imported market tag must follow an exact OFF community-reported store token');
  for(const chain of record.reportedMarketTags)
    assert.ok(['BİM','A101','ŞOK','Migros','Anpa Gross'].includes(chain),'unknown retailer tag must not masquerade as a supported Turkish chain');
}
const inline=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .map(match=>match[1]).find(script=>script.includes('kalori_food_library_v1'));
assert.ok(inline,'the food library must retain an executable offline food flow');

// Exact shipped reviewed product identities, controlled retailer metadata for negative cases.
const fixture=(barcode,reportedStores,extra={})=>({...actualPackaged.KaloriPackagedFoods.find(f=>f.barcode===barcode),reportedStores,...extra});
const sourceRecords=[
 fixture('8690504034506','BİM'),
 fixture('8690526063508','Migros'),
 fixture('8690504028536','Şok'),
 fixture('8690526044873','A101'),
 fixture('8690504121541','',{store:'BİM'}),
 fixture('8690766086473','Bibim, Minibim'),
 fixture('8690766009205','',{reportedMarketTags:['BİM']}),
 fixture('8690526095226','Migros',{reportedMarketTags:['BİM']})
];
const oldPersonal=[{id:'user-original',name:'Eskiden kaydettiğim ürün',brand:'Ülker',store:'BİM',category:'Kendi tarifim',kcal:130,source:'user',notes:'Eski market notumu koru'}];
const history={entries:[{id:'meal-legacy',day:'2026-11-29',food:'Eskiden kaydettiğim ürün',kcal:130}],
  water:{'2026-11-29':2},waterServings:{'2026-11-29':[250]}};
const snapshots={
  [backup.KEYS.journal]:JSON.stringify(history),
  [backup.KEYS.bp]:JSON.stringify({records:[]}),
  [backup.KEYS.period]:JSON.stringify({records:[]}),
  [backup.KEYS.profile]:JSON.stringify({nickname:'Türk kullanıcı',mode:'tr',diet:'mixed',measurements:[]}),
  [backup.KEYS.foods]:JSON.stringify(oldPersonal),
  [backup.KEYS.plans]:JSON.stringify({})
};
const data=new Map(Object.entries(snapshots)),writes=[];
const storage={getItem:key=>data.get(key)??null,setItem(key,value){writes.push(key);data.set(key,String(value));},removeItem:key=>data.delete(key)};
const originals=JSON.stringify(sourceRecords),preexisting=Object.fromEntries(data);
class Element {
  constructor(){this.children=[];this.value='';this.textContent='';this.events={};this.className='';this.disabled=false;this.style={};this.attributes={};}
  replaceChildren(...children){this.children=children;}
  append(...children){this.children.push(...children);}
  addEventListener(type,callback){this.events[type]=callback;}
  setAttribute(name,value){this.attributes[name]=value;}
  focus(){}scrollIntoView(){}
  click(){return this.events.click?.({preventDefault(){}});}
}
const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
const context={
  document:{getElementById:get,createElement:()=>new Element()},localStorage:storage,
  KaloriFoodCatalog:{foods:[]},KaloriPackagedFoods:sourceRecords,KaloriUSDAFoods:{foods:[]},
  KaloriFoodQuality:(require('../food-quality.js'),globalThis.KaloriFoodQuality),
  KaloriFoodNutrition:{format:n=>String(n),describe:()=>'',details:()=>new Element()},
  KaloriFoodSearch:require('../food-search.js'),
  KaloriFoodDiscovery:{search:()=>{throw Error('market filter must never trigger online lookup');}},
  Option:class{constructor(text,value){this.text=text;this.value=value;}},
  Date,Math,Number,String,Set,JSON,URLSearchParams,console,confirm:()=>true,
  location:{search:''},globalThis:null
};
context.globalThis=context;
vm.runInNewContext(inline,context,{timeout:5000});

// The five user-requested Turkish chains are UI discoverable, with source ambiguity stated plainly.
assert.match(html,/<label[^>]+for="market"/,'the market picker needs a real accessible label');
assert.match(html,/<label[^>]+for="brandFilter"/,'the Turkish-brand picker needs a real accessible label');
for(const market of ['BİM','A101','ŞOK','Migros','Anpa Gross'])
  assert.ok(html.includes(market),'missing local market '+market);
assert.match(html,/id="market"[^>]*aria-describedby="marketNotice"|aria-describedby="marketNotice"[^>]*id="market"/i,
  'the market control must associate its community-reported caveat for screen readers');
assert.match(html,/id="localCount"[^>]*(?:role="status"|aria-live)|(?:role="status"|aria-live)[^>]*id="localCount"/i,
  'dynamic search counts must be announced accessibly');
assert.match(html,/<p[^>]*id="marketNotice"[^>]*>[^<]*(?:topluluk|bildirim|Open Food Facts)/i,
  'OFF markets are historical community reports, not verified live stock');

const shown=()=>get('resultSelect').children.slice(1).map(option=>option.text||'');
function selectMarket(name){
  get('market').value=name;
  assert.equal(typeof get('market').events.change,'function','changing market must redraw the list');
  get('market').events.change();
}
for(const [market,name] of [['BİM','Albeni'],['A101','Acı baharatlı çubuk kraker'],
  ['ŞOK','Sütlü çikolatalı gofret'],['Migros','Fındık kremalı gofret']]){
  selectMarket(market);
  assert.equal(shown().length,market==='Migros'?2:1,market+' must match only exact OFF reportedStores tokens, never precomputed conflicting tags');
  assert.ok(shown().some(x=>x.startsWith(name)),market+' shows the correct sourced product, with its brand');
}
selectMarket('BİM');
assert.equal(shown().some(name=>/Çokokrem|Eskiden kaydettiğim ürün|Rulokat|Çizi|Hoşbeş/.test(name)),false,
  'manufacturer, personal store, substring and forged/stale market tags must never invent OFF chain evidence');
selectMarket('Anpa Gross');
assert.deepEqual(shown(),[],'Anpa Gross without a sourced product must remain honest and empty');
assert.match(get('localCount').textContent,/kayıt yok|kaydı yok|ürün yok|eşleşen/i,
  'the empty-state text must explain the lack of documented products');

selectMarket('');
get('brandFilter').value='Ülker';
assert.equal(typeof get('brandFilter').events.change,'function','brand picker must filter the list');
get('brandFilter').events.change();
assert.ok(shown().some(name=>/Ülker Dido/.test(name)),'the selected Turkish brand must be visible');
assert.ok(!shown().some(name=>/Eti Burçak/.test(name)),'unrelated brands must be excluded');

assert.equal(writes.length,0,'local discovery and market/brand switches must never write personal records');
assert.equal(JSON.stringify(sourceRecords),originals,'market UX cannot rewrite OFF product fields, source URLs or kcal');
for(const [key,raw] of Object.entries(preexisting))
  assert.equal(data.get(key),raw,'the original v3 section bytes must remain unchanged: '+key);
const captured=backup.capture(storage);
assert.equal(captured.format,'kalori_backup_v3');
assert.equal(captured.version,3);
assert.equal(backup.validBundle(captured),true,'Turkish market UI must leave existing six-section backups valid');
assert.equal(captured.foods[0].store,'BİM','historical user-entered store notes must survive v3 export');
assert.equal(captured.journal.water['2026-11-29'],2,'old water glasses stay separate from measured ml');
assert.deepEqual(captured.journal.waterServings['2026-11-29'],[250],'new water ml remains exact');
assert.equal(captured.journal.entries[0].food,'Eskiden kaydettiğim ürün','old food log is byte-preserved');
console.log('PASS: Turkey-first retailers use only OFF community reports; five markets, Turkish brands, source and v3 history stay safe.');
