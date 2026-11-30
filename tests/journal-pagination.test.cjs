const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const journal=require('../journal-data.js');
const health=require('../health-records.js');
const backup=require('../full-backup.js');

const root=path.join(__dirname,'..');
const page=name=>fs.readFileSync(path.join(root,name),'utf8');
const script=html=>[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1])
  .find(source=>source.includes('KaloriJournal.read(localStorage)'));
const homeHTML=page('index.html'),historyHTML=page('history.html');
assert.match(homeHTML,/\.entry strong\{[^}]*overflow-wrap:anywhere/,'long bilingual USDA names wrap inside a narrow Android screen');
assert.match(historyHTML,/\.record strong\{[^}]*overflow-wrap:anywhere/,'long bilingual history names wrap on mobile');
assert.ok(homeHTML.indexOf('id="waterAdd"')<homeHTML.indexOf('id="entries"'),'one-tap water controls stay above lengthy meal lists');
assert.ok(homeHTML.indexOf('id="waterCard"')<homeHTML.indexOf('id="journal"'),'compact water card must remain ahead of the potentially long meal list');
assert.match(homeHTML,/id="waterAdd"[^>]*aria-label="250 mililitre su ekle"/,'250 ml button has an explicit screen reader label');
assert.match(homeHTML,/id="waterAdd500"[^>]*aria-label="500 mililitre su ekle"/,'500 ml button has an explicit screen reader label');
assert.match(homeHTML,/id="waterLegacyNote"[^>]*aria-live="polite"/,'selected-day water status must be announced accessibly');
assert.match(homeHTML,/<details[^>]*id="waterWeekDetails"/,'weekly history is collapsed to protect the compact home screen');
assert.match(homeHTML,/id="waterWeekDays"[^>]*role="list"/,'screen readers can navigate the seven daily water records');
const localDate=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const today=localDate(new Date());
const longDay=Array.from({length:25},(_,i)=>({id:'meal-'+i,day:today,food:'Yiyecek '+i,meal:'Öğle',time:String(10+Math.floor(i/60)).padStart(2,'0')+':'+String(i%60).padStart(2,'0'),kcal:100}));
const priorDays=Array.from({length:80},(_,i)=>{const d=new Date();d.setDate(d.getDate()-i-1);
  return {id:'past-'+i,day:localDate(d),food:'Eski öğün',meal:'Kahvaltı',time:'09:00',kcal:90};});
const original={entries:[...longDay,...priorDays],water:{}};

class Element{
  constructor(){this.value='';this.textContent='';this.children=[];this.events={};this.style={};this.hidden=false;this.files=[];this.focused=false;}
  append(...items){this.children.push(...items)}
  replaceChildren(...items){this.children=items;this.replaceCalls=(this.replaceCalls||0)+1}
  addEventListener(name,handler){this.events[name]=handler}
  click(){return this.events.click?.({preventDefault(){}})}
  focus(){this.focused=true}
  scrollIntoView(){}
  setAttribute(){}
  reset(){}
  get childNodes(){return this.children}
  get childElementCount(){return this.children.length}
}
function mount(html){
  const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)};
  const map=new Map([[journal.KEY,JSON.stringify(original)]]);
  const listeners=new Map();
  const localStorage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
  const ctx={document:{getElementById:get,createElement:()=>new Element()},localStorage,
    KaloriJournal:journal,KaloriHealthRecords:health,KaloriFullBackup:backup,
    KaloriFoodPackaged:[],KaloriPackagedFoods:[],KaloriFoodQuality:{warning:()=>null},
    Date,Math,Number,String,Map,Set,JSON,console,confirm:()=>true,
    Option:class{constructor(text,value){this.text=text;this.value=value}},
    addEventListener:(name,handler)=>listeners.set(name,handler),crypto:{randomUUID:()=> 'test'},setTimeout:()=>{}};
  ctx.globalThis=ctx;
  vm.runInNewContext(script(html),ctx,{timeout:2500});
  return {get,map,localStorage,fire:(name,event)=>listeners.get(name)?.(event)};
}

// One day may contain many individual foods; show eight per page, never an endless feed.
const home=mount(homeHTML);
assert.equal(home.get('count').textContent,25,'daily summary counts ALL records');
assert.equal(home.get('entries').children.length,8,'home shows at most eight records');
assert.equal(home.get('journalPageInfo').textContent,'1 / 4');
const insightsDraws=home.get('history').replaceCalls;
home.get('journalNextPage').click();
assert.equal(home.get('journalPageInfo').textContent,'2 / 4');
assert.equal(home.get('entries').children.length,8);
assert.equal(home.get('history').replaceCalls,insightsDraws,'paging a long day must not recompute every historical summary');
for(let i=0;i<2;i++)home.get('journalNextPage').click();
assert.equal(home.get('entries').children.length,1,'last home page shows only remaining records');
assert.equal(home.get('journalNextPage').disabled,true);
home.get('prevDay').click();
assert.equal(home.get('journalPageInfo').textContent,'1 / 1','changing date resets pagination');
assert.equal(home.get('journalPager').hidden,true,'no useless pager for single meal');
assert.ok(home.get('history').children.length<=8,'collapsed home insights cannot render sixty days of paragraphs');

// Native date input allows every historical day without thousands of dropdown options.
assert.match(historyHTML,/<input[^>]*id="day"[^>]*type="date"/);
const history=mount(historyHTML);
assert.equal(history.get('day').value,today);
assert.equal(history.get('entries').children.length,8);
assert.equal(history.get('historyPageInfo').textContent,'1 / 4');
history.get('historyNextPage').click();
assert.equal(history.get('historyPageInfo').textContent,'2 / 4');
for(let i=0;i<2;i++)history.get('historyNextPage').click();
assert.equal(history.get('entries').children.length,1);
assert.equal(history.get('historyNextPage').disabled,true);
history.get('day').value=priorDays[0].day;history.get('day').events.change();
assert.equal(history.get('historyPageInfo').textContent,'1 / 1','history resets to first page after selecting date');
assert.equal(history.get('historyPager').hidden,true);
assert.equal(history.get('entries').children.length,1);
// A second PWA browser tab can add a meal while this screen remains open.
// The history and its summary/chart must not keep showing a stale snapshot.
history.get('day').value=today;history.get('day').events.change();
const externallyAdded={id:'external-new',day:today,food:'Yeni eşzamanlı öğün',meal:'Öğle',time:'20:10',kcal:300};
const externallyUpdated={entries:[...original.entries,externallyAdded],water:{}};
history.map.set(journal.KEY,JSON.stringify(externallyUpdated));
history.fire('storage',{key:journal.KEY});
assert.equal(history.get('historyCount').textContent,'26 öğün kaydı',
  'history view must refresh when another tab writes the journal');
assert.equal(history.get('historyPageInfo').textContent,'1 / 4',
  'external updates must preserve selected day but keep the current page valid');
assert.match(history.get('chart').children.at(-1).children[2].textContent,/2[.]?800 kcal/,
  'the seven-day energy chart must recompute after external journal changes');
history.map.set(journal.KEY,'{invalid-json');
history.fire('storage',{key:journal.KEY});
assert.equal(history.get('storageError').hidden,false,
  'unreadable external updates must be disclosed instead of shown as an empty day');
assert.equal(history.get('historyCount').textContent,'26 öğün kaydı',
  'a corrupt other-tab write must not erase the last successfully rendered history');
history.map.set(journal.KEY,JSON.stringify(externallyUpdated));
history.fire('storage',{key:journal.KEY});
assert.equal(history.get('storageError').hidden,true,'history recovers when storage is readable again');
history.get('day').value=priorDays[0].day;history.get('day').events.change();
assert.equal(history.get('entries').children.length,1);
history.map.set(journal.KEY,JSON.stringify({...externallyUpdated,entries:[...externallyUpdated.entries,{id:'external-past',day:priorDays[0].day,food:'Geriye dönük öğün',meal:'Öğle',time:'13:00',kcal:210}]}));
history.fire('storage',{key:journal.KEY});
assert.equal(history.get('day').value,priorDays[0].day,'an update in another tab must not hijack selected history date');
assert.equal(history.get('entries').children.length,2,'the selected historical date refreshes in place');
history.map.delete(journal.KEY);
history.fire('storage',{key:'unrelated-preferences'});
assert.equal(history.get('entries').children.length,2,'changes to unrelated keys must not rewrite the history view');
history.fire('storage',{key:null});
assert.equal(history.get('historyCount').textContent,'0 öğün kaydı',
  'clearing local storage in another tab must refresh history without preserving phantom meals');
assert.equal(history.get('entries').children.length,1,'empty journal displays a single readable empty-state message');
console.log('PASS: home/history capped at 8 entries, 25-entry paging, date switching, native calendar and compact insights for long histories.');
