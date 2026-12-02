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
  const doc={body,getElementById(){return null;},querySelector(){return null;},createElement(tag){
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
// The fixed Android bottom tabs and footer use small normal-size text. They
// must satisfy WCAG 4.5:1 contrast, including when five labels wrap at 320px.
const css=fs.readFileSync(path.join(root,'kalori-ui.css'),'utf8');
const luminance=hex=>{
  const components=hex.slice(1).match(/../g).map(value=>parseInt(value,16)/255)
    .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
  return .2126*components[0]+.7152*components[1]+.0722*components[2];
};
const contrast=(a,b)=>{const [light,dark]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (light+.05)/(dark+.05);};
for(const selector of ['.kh-tabbar a','footer']){
  const escaped=selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const declaration=css.match(new RegExp(escaped+'\\{([^}]*)\\}'));
  assert.ok(declaration,'missing primary navigation/footer style: '+selector);
  const ink=declaration[1].match(/(?:^|;)color:(#[0-9a-f]{6})/i)?.[1];
  assert.ok(ink,'missing text color in '+selector);
  assert.ok(contrast(ink,'#ffffff')>=4.5,
    selector+' normal text must meet 4.5:1 contrast against near-white mobile background; got '+contrast(ink,'#ffffff').toFixed(2));
}
console.log('PASS: five accessible bottom tabs, single active destination on all nine pages.');
