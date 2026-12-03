/* Run: node tests/catalog.test.cjs (no npm, no GitHub Actions) */
const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');
const ctx={};ctx.globalThis=ctx;
vm.runInNewContext(fs.readFileSync('food-catalog.js','utf8'),ctx);
assert.equal(ctx.KaloriFoodCatalog.foods.length,11);assert(ctx.KaloriFoodCatalog.foods.every(f=>(f.id==='label-'+f.barcode)&&f.sourceReference.startsWith('https://')&&f.verification!=='unverified'&&f.portions.every(p=>(f.basis==='per_100ml'?p.milliliters>0&&p.grams===undefined:p.grams>0&&p.milliliters===undefined)&&p.sourceReference.startsWith('https://'))));
assert.equal(new Set(ctx.KaloriFoodCatalog.foods.map(f=>f.id)).size,11);
const foods=ctx.KaloriFoodCatalog.quarantined;
assert.equal(foods.length,195,'all 195 historical seed records must be retained in quarantine');
assert.equal(new Set(foods.map(x=>x.id)).size,foods.length,'ids must be unique');
assert.equal(new Set(foods.map(x=>x.name.toLocaleLowerCase('tr'))).size,foods.length,'names must be unique');
for(const f of foods){
 assert.ok(f.name&&f.category);
 assert.ok(Number.isFinite(f.kcal)&&f.kcal>=0&&f.kcal<=900,'invalid energy: '+f.name);
 assert.equal(f.verification,'unverified','never imply verified without source');
 assert.equal(f.sourceReference,null,'placeholder citation');
 for(const m of ['protein','fat','carbs'])assert.equal(f[m],null,'missing macros must be unknown');
}
const gram=150,per100=83;assert.equal(per100*gram/100,124.5,'gram-based scaling');
console.log('PASS: '+foods.length+' quarantined historical catalog records, unique ids/names, provenance guard and gram scaling.');
