const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
for(const [file,fields,kind] of [
  ['blood-pressure.html',['sys','dia','pulse','day','time','note'],'bp'],
  ['period-tracker.html',['start','end','flow','note'],'period']
]){
  const html=read(file);
  assert.match(html,new RegExp('data-kalori-kind="'+kind+'"'));
  for(const id of ['recordForm','status','save','cancel','records','count','from','to','clearFilter','print','prevPage','nextPage','pageInfo',...fields])assert.match(html,new RegExp('id="'+id+'"'),file+' missing '+id);
  assert.match(html,/src="health-records\.js"/);
  assert.match(html,/src="health-ui\.js"/);
  assert.match(html,/src="kalori-nav\.js"/);
  assert.match(html,/PDF olarak kaydet/);
  if(kind==='bp')assert.match(html,/id="bpHistoryChart"/,'BP history needs a compact trend graphic');
  else assert.match(html,/id="periodDates"/,'period history needs a bottom date list');
}
const hub=read('tracking.html');
for(const dest of ['history.html','blood-pressure.html','period-tracker.html'])assert.ok(hub.includes('href="'+dest+'"'));
const ui=read('health-ui.js');
assert.match(ui,/api\.saveRow\(localStorage/);
assert.match(ui,/api\.removeRow\(localStorage/);
assert.match(ui,/api\.reportHtml/);
assert.match(ui,/KaloriAndroid\?\.printReport/);
assert.doesNotMatch(ui,/\.innerHTML\s*=/,'user-entered health data must only render as text');
const gradle=read('android/app/build.gradle.kts');
for(const filename of ['tracking.html','blood-pressure.html','period-tracker.html','health-records.js','health-ui.js'])assert.ok(gradle.includes('"'+filename+'"'));
const native=read('android/app/src/main/java/com/kalori/journal/MainActivity.java');
assert.match(native,/@JavascriptInterface public void printReport/);
assert.match(native,/createPrintDocumentAdapter/);
assert.match(native,/setBlockNetworkLoads\(true\)/);
assert.match(native,/PrintManager/);
console.log('PASS: health screens, tracking hub, assets, native print bridge and DOM-safe rendering.');
