const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'kalori-nav.js'),'utf8');
new Function(source);
const expected=[
  ['index.html','Bugün'],
  ['meal-builder.html','Öğün ekle'],
  ['foods.html','Yiyecekler'],
  ['tracking.html','Takip'],
  ['profile.html','Profil']
];
for(const name of ['index.html','meal-builder.html','foods.html','barcode.html','history.html','profile.html','tracking.html','blood-pressure.html','period-tracker.html']){
  assert.match(fs.readFileSync(path.join(root,name),'utf8'),/<script src="kalori-nav\.js"><\/script>/,name+' missing shared navigation');
  const links=[];
  const body={appendChild(el){this.navigation=el;}};
  const doc={body,querySelector(){return null;},createElement(tag){
    const el={tag,attributes:{},children:[],setAttribute(k,v){this.attributes[k]=v;},appendChild(c){this.children.push(c);}};
    if(tag==='a')links.push(el);
    return el;
  }};
  vm.runInNewContext(source,{document:doc,location:{pathname:'/android_asset/'+name}},{timeout:1000});
  assert.equal(body.navigation.className,'kh-tabbar');
  assert.equal(links.length,5);
  assert.deepEqual(links.map(a=>a.href),expected.map(item=>item[0]));
  assert.deepEqual(links.map(a=>a.attributes['aria-label']),expected.map(item=>item[1]));
  const selected=name==='barcode.html'?'foods.html':['history.html','blood-pressure.html','period-tracker.html'].includes(name)?'tracking.html':name;
  assert.deepEqual(links.filter(a=>a.attributes['aria-current']==='page').map(a=>a.href),[selected]);
}
console.log('PASS: five accessible bottom tabs, single active destination on all nine pages.');
