const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'barcode.html'),'utf8');
class El{constructor(){this.value='';this.textContent='';this.children=[];this.events={};}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}addEventListener(n,f){this.events[n]=f;}click(){return this.events.click();}}
const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new El());return nodes.get(id);};
let requests=0,writes=0;
const ctx=vm.createContext({document:{getElementById:get,createElement:()=>new El()},fetch:async()=>{requests++;throw Error('offline');},localStorage:{getItem:()=>null,setItem:()=>{writes++;}},AbortController,setTimeout,clearTimeout,console});
for(const m of html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)){
 if(m[1]&&!m[1].includes('kalori-nav'))vm.runInContext(fs.readFileSync(path.join(root,m[1]),'utf8'),ctx);
 else if(m[2].includes('const search=async'))vm.runInContext(m[2],ctx);
}
(async()=>{
 for(const [code,kcal] of [['8693374254364',171],['8694918036095',130],['8690635070022',134],['8690504034506',506]]){
  get('barcode').value=code;await get('search').click();
  assert.equal(requests,0,'local barcode must not contact network: '+code);
  const panel=get('result').children[0];assert.ok(panel,'offline result '+code);
  assert.ok(panel.children.some(x=>x.textContent.includes(kcal+' kcal')));
  assert.equal(get('search').disabled,false);
 }
 get('barcode').value='8691316520119';await get('search').click();
 assert.equal(requests,0);assert.ok(get('result').children[0]?.children.some(x=>x.textContent.includes('35 kcal / 100 ml')));
 assert.ok(get('result').children[0]?.children.some(x=>x.textContent.includes('1000 ml')));
 assert.ok(!get('result').children[0]?.children.some(x=>x.textContent.includes('1000 g')));
 get('barcode').value='8691316521079';await get('search').click();
 assert.equal(requests,0);assert.ok(get('result').children[0]?.children.some(x=>x.textContent.includes('30 kcal / 100 ml')));
 assert.ok(get('result').children[0]?.children.some(x=>x.textContent.includes('170 ml')));
 get('barcode').value='8690120070148';await get('search').click();
 assert.equal(requests,0);assert.ok(get('result').children[0]?.children.some(x=>x.textContent.includes('Yağ: 31.1 g')));
 assert.ok(get('result').children[0]?.children.some(x=>x.textContent.includes('700 g')));
 get('barcode').value='08693374254364';await get('search').click();
 assert.equal(requests,0,'GTIN-14 zero padding must resolve existing EAN-13 offline');
 assert.ok(get('result').children[0]?.children.some(x=>x.textContent.includes('171 kcal')));
 get('barcode').value='08690574114528';await get('search').click();
 assert.equal(requests,0,'padded quarantine identity must never contact network');
 assert.equal(get('result').children.length,0);
 assert.equal(writes,0,'catalogue preview must not duplicate personal records');
 get('barcode').value='8690574114528';await get('search').click();assert.equal(get('result').children.length,0);assert.equal(requests,0);
 get('barcode').value='8693374254365';await get('search').click();assert.equal(requests,0);
 get('barcode').value='012345678905';await get('search').click();assert.equal(requests,1);assert.equal(get('result').children.length,0);
 // A second representation of the same identity is ambiguous, even if its nutrition looks valid.
 const original=ctx.KaloriFoodCatalog;
 const known=original.foods.find(f=>f.barcode==='8693374254364');
 ctx.KaloriFoodCatalog={...original,foods:[...original.foods,{...known,id:'conflict',barcode:'08693374254364'}]};
 get('barcode').value='8693374254364';await get('search').click();
 assert.equal(get('result').children.length,0);assert.match(get('message').textContent,/doğrulanamadı/);assert.equal(requests,1);
 ctx.KaloriFoodCatalog=original;
 // A delayed online reply must not replace a newer local hit or unlock stale UI.
 let complete;
 ctx.fetch=()=>{requests++;return new Promise(resolve=>{complete=resolve;});};
 get('barcode').value='012345678905';const old=get('search').click();
 get('barcode').value='08693374254364';await get('search').click();
 assert.equal(get('search').disabled,false);
 const current=get('result').children[0];const message=get('message').textContent;
 complete({ok:true,json:async()=>({status:1,product:{product_name:'Stale',nutriments:{'energy-kcal_100g':10}}})});await old;
 assert.equal(get('result').children.length,1);assert.equal(get('result').children[0],current);assert.equal(get('message').textContent,message);assert.equal(writes,0);
 console.log('PASS: 3 producer + 1 audited OFF offline, padded GTIN, padded quarantine, collision, delayed response, checksum, unknown network fallback, no writes');
})().catch(e=>{console.error(e);process.exitCode=1;});
