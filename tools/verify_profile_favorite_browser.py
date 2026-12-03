"""Chromium fixture: UI integration with a contract double, not full app acceptance."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
NAV=(ROOT/'kalori-nav.js').read_text(); CSS=(ROOT/'kalori-ui.css').read_text(); SEARCH=(ROOT/'food-search.js').read_text()
BODY='''<main><section><div><input id="foodSearch"><select id="food"><option value="">Seç</option><option value="egg">Yumurta</option></select></div><div><select id="portionPreset"><option value="50">50 g</option></select></div><input id="grams" value="100"><input id="day" type="date" value="2026-12-02"><select id="meal"><option>Kahvaltı</option></select></section></main>'''
SETUP='''([code,searchCode])=>{const location={pathname:'/meal-builder.html',hash:''};const marker='kalori_restore_pending_v1',key='kalori_profile_v1';let data=new Map([[key,JSON.stringify({measurements:[],nickname:'Test',favoriteFoodIds:['egg']})]]);window.writes=[];const localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{writes.push(k);data.set(k,v)}};window.external=(k,v)=>{v===null?data.delete(k):data.set(k,v);window.dispatchEvent(new Event('storage'))};window.profileRaw=()=>data.get(key);window.KaloriFullBackup={readProfileSnapshot(s){if(s.getItem(marker)!==null)throw Error('pending');const raw=s.getItem(key),value=raw===null?{measurements:[]}:JSON.parse(raw);if(!Array.isArray(value.measurements))throw Error('invalid');return {raw,value}},writeProfileSnapshot(s,raw,value){if(s.getItem(marker)!==null||s.getItem(key)!==raw)throw Error('stale');const next=JSON.stringify(value);s.setItem(key,next);return next}};window.KaloriFoodCatalog={foods:[{id:'egg',name:'Yumurta'}]};window.KaloriJournal={read:()=>({entries:[]})};eval(searchCode);eval(code)}'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in (320,360,390,430):
  for scale in (100,200):
   page=b.new_page(viewport={'width':width,'height':740},is_mobile=True,has_touch=True)
   page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+CSS+'</style>'+BODY);page.evaluate(SETUP,[NAV,SEARCH]);page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
   assert page.locator('#khFavoriteFoods button').all_text_contents()==['Yumurta'],'profile favorites not loaded'
   page.locator('#food').select_option('egg');page.locator('#khFavoriteToggle').click();assert page.evaluate('JSON.parse(profileRaw()).favoriteFoodIds')==[];assert page.evaluate('JSON.parse(profileRaw()).nickname')=='Test';assert page.evaluate('writes')==['kalori_profile_v1']
   page.evaluate('external("kalori_profile_v1",JSON.stringify({measurements:[],favoriteFoodIds:["egg"]}))');assert page.locator('#khFavoriteFoods button').count()==1
   page.evaluate('external("kalori_restore_pending_v1","pending")');assert page.locator('#khFavoriteFoods button').count()==0;assert page.locator('#khFavoriteToggle').is_disabled()
   page.evaluate('external("kalori_profile_v1",JSON.stringify({measurements:[]}))');page.evaluate('external("kalori_restore_pending_v1",null)');assert page.locator('#khFavoriteFoods button').count()==0
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');print(f'PASS profile favorite fixture {width}px {scale}%',flush=True);page.close()
 b.close()
