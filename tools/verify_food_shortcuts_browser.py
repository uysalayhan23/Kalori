"""Targeted Chromium fixture, not full-app / Android acceptance."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
NAV=(ROOT/'kalori-nav.js').read_text(); CSS=(ROOT/'kalori-ui.css').read_text(); SEARCH=(ROOT/'food-search.js').read_text()
BODY='''<main><section class="kh-builder-selection"><div><label for="foodSearch">Yiyecek ara</label><input id="foodSearch"><select id="food"><option value="">Seç</option><option value="egg">Yumurta</option></select></div><div id="portionRow"><select id="portionPreset"><option value="">Kendim</option><option value="50">1 adet · 50 g</option></select><p id="portionSource">Kaynak</p></div><input id="grams" value="100"><input id="day" type="date" value="2026-12-02"><select id="meal"><option>Kahvaltı</option></select><button id="save">Kaydet</button><a id="viewJournal" hidden>Günlük</a></section></main>'''
SETUP='''([code,raw,marker,searchCode])=>{window.writes=[];window.selected=[];const state=new Map([['kalori_profile_v1',raw===null?null:(raw==='broken'?raw:JSON.stringify({measurements:[],favoriteFoodIds:JSON.parse(raw)}))],['kalori_restore_pending_v1',marker]]); const localStorage={getItem:k=>state.get(k)??null,setItem:(k,v)=>{window.writes.push([k,v]);state.set(k,v)}};const location={pathname:'/meal-builder.html',hash:''};window.KaloriFullBackup={readProfileSnapshot(s){if(s.getItem('kalori_restore_pending_v1')!==null)throw Error('pending');const raw=s.getItem('kalori_profile_v1');return {raw,value:raw===null?{measurements:[]}:JSON.parse(raw)}},writeProfileSnapshot(s,raw,value){if(s.getItem('kalori_restore_pending_v1')!==null||s.getItem('kalori_profile_v1')!==raw)throw Error('stale');const next=JSON.stringify(value);s.setItem('kalori_profile_v1',next);return next}};window.KaloriFoodCatalog={foods:[{id:'egg',name:'Yumurta'},{id:'milk',name:'Süt'},{id:'missing',name:'Eski'}]};window.KaloriJournal={read:()=>({entries:[{foodId:'milk',day:'2026-12-01',time:'09:00'},{foodId:'egg',day:'2026-12-02',time:'08:00'},{foodId:'unknown',day:'2026-12-02',time:'09:00'}]})};const food=document.querySelector('#food'),search=document.querySelector('#foodSearch'),preset=document.querySelector('#portionPreset');search.addEventListener('input',()=>{food.replaceChildren(new Option('Seç',''));for(const f of KaloriFoodCatalog.foods.filter(f=>f.id!=='missing'&&f.name===search.value))food.append(new Option(f.name,f.id));});food.addEventListener('change',()=>{window.selected.push(food.value);document.querySelector('#grams').value='';});preset.addEventListener('change',()=>{document.querySelector('#grams').value=preset.value});eval(searchCode);eval(code)}'''
def load(page,raw=None,marker=None):
    page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+CSS+'</style>'+BODY);page.evaluate(SETUP,[NAV,raw,marker,SEARCH])
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in (320,360,390,430):
  for scale in (100,200):
   page=b.new_page(viewport={'width':width,'height':740},is_mobile=True,has_touch=True)
   load(page);page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
   assert page.locator('#khFoodShortcuts').count()==1,'missing food shortcuts'
   assert page.locator('#khRecentFoods button').all_text_contents()==['Yumurta','Süt']
   page.locator('#khRecentFoods button').nth(1).click();assert page.locator('#food').input_value()=='milk';assert page.locator('#grams').input_value()==''
   page.locator('#khFavoriteToggle').click();assert page.locator('#khFavoriteFoods button').all_text_contents()==['Süt'];assert page.evaluate('writes')==[['kalori_profile_v1','{"measurements":[],"favoriteFoodIds":["milk"]}']]
   page.locator('#khPortionButtons button').first.click();assert page.locator('#grams').input_value()=='50'
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),'overflow'
   for btn in page.locator('#khFoodShortcuts button, #khPortionButtons button').all():
    box=btn.bounding_box();assert box and box['height']>=44,box
   load(page,'["egg","missing"]');assert page.locator('#khFavoriteFoods button').all_text_contents()==['Yumurta','Eski'];page.locator('#khFavoriteFoods button').nth(1).click();assert page.locator('#food').input_value()=='';assert page.evaluate('writes')==[]
   load(page,'broken');page.locator('#food').select_option('egg');assert page.locator('#khFavoriteToggle').is_disabled();assert page.evaluate('writes')==[]
   load(page,None,'pending');assert page.locator('#khRecentFoods button').count()==0;page.locator('#food').select_option('egg');assert page.locator('#khFavoriteToggle').is_disabled();assert page.evaluate('writes')==[]
   page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+CSS+'</style><main><form id="form"><details open><summary>Beslenme tercihlerim</summary><input id="avoid"></details></form></main>');page.evaluate('code=>{const location={pathname:"/profile.html",hash:""};window.submits=0;document.querySelector("#form").addEventListener("submit",e=>{e.preventDefault();window.submits++});eval(code)}',NAV);page.get_by_role('button',name='Beslenme tercihlerini kaydet').click();assert page.evaluate('submits')==1
   print(f'PASS fixture {width}px {scale}%: recent/favorite/portion/restore/layout',flush=True);page.close()
 b.close()
