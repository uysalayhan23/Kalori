"""Targeted Chromium fixture with exact catalog/quality/nav/CSS, not full app."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
NAV=(ROOT/'kalori-nav.js').read_text();CSS=(ROOT/'kalori-ui.css').read_text();CAT=(ROOT/'food-catalog.js').read_text();QUALITY=(ROOT/'food-quality.js').read_text();SEARCH=(ROOT/'food-search.js').read_text();PACKAGED=(ROOT/'packaged-foods.js').read_text()
BODY='''<main><section><div><input id="foodSearch"><select id="food"><option value="">Seç</option><option value="off-8690504117858">Güncel</option><option value="off-8680908020014">Şüpheli</option></select></div><div><select id="portionPreset"><option value="50">50 g</option></select></div><input id="grams" value="100"><input id="day" type="date" value="2026-12-02"><select id="meal"><option>Kahvaltı</option></select></section></main>'''
SETUP='''([catalog,quality,nav,searchCode,packaged])=>{const location={pathname:'/meal-builder.html',hash:''};eval(catalog);eval(quality);const seed=KaloriFoodCatalog.quarantined[0].id;eval(packaged);eval(searchCode);const profile={measurements:[],favoriteFoodIds:[seed,'off-8690504117858','off-8680908020014']};const raw=JSON.stringify(profile);window.writes=[];const localStorage={getItem:()=>null,setItem:(...a)=>writes.push(a)};window.KaloriFullBackup={readProfileSnapshot:()=>({raw,value:profile}),writeProfileSnapshot:()=>{throw Error('unexpected write')}};window.KaloriJournal={read:()=>({entries:[{foodId:seed,day:'2026-12-02'},{foodId:'off-8680908020014',day:'2026-12-02'},{foodId:'off-8690504117858',day:'2026-12-02'}]})};window.profileBefore=()=>raw;eval(nav)}'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in (320,360,390,430):
  for scale in (100,200):
   page=b.new_page(viewport={'width':width,'height':740},is_mobile=True,has_touch=True)
   page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+CSS+'</style>'+BODY);page.evaluate(SETUP,[CAT,QUALITY,NAV,SEARCH,PACKAGED]);page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
   assert page.locator('#khRecentFoods button').all_text_contents()==['Çubuk kraker büyük boy (Ülker)']
   assert page.locator('#khFavoriteFoods button').all_text_contents()==['Çubuk kraker büyük boy (Ülker)']
   page.locator('#food').select_option('off-8680908020014');assert page.locator('#khFavoriteToggle').is_disabled()
   assert page.evaluate('writes.length')==0 and page.evaluate('JSON.parse(profileBefore()).favoriteFoodIds.length')==3
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');print(f'PASS quarantine fixture {width}px {scale}%',flush=True);page.close()
 b.close()
