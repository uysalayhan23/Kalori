const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
for(const page of ['meal-builder.html','foods.html']){
  const source=fs.readFileSync(path.join(root,page),'utf8');
  const definition=source.match(/const searchKey=value=>[^\n]+;/)?.[0];
  assert.ok(definition,page+' Turkish search helper missing');
  const searchKey=new Function(`${definition}return searchKey;`)();
  for(const [name,query] of [['Yoğurt, sade','yogurt'],['Ispanak','ispanak'],['ÇİLEK','cilek'],['Köfte','kofte'],['Şeftali','seftali']]){
    assert.ok(searchKey(name).includes(searchKey(query)),page+': '+name+' should match '+query);
  }
}
console.log('PASS: Turkish accent-insensitive food search on catalog and meal builder.');
