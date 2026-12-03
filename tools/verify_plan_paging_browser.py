"""Real Chromium plan replacement paging. Local synthetic storage, no native/SW claim."""
from pathlib import Path
import json, shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
DAY='2026-11-29'; ID='usda-2707134'
seed=[dict(id=f'user-plan-page-{i:03}',name=f'Plan deneme {i:03}',category='Yemek',kcal=100+i%7,source='user',basis='per_100g',verification='user_declared') for i in range(305)]
seed.append(dict(id='user-plan-liquid',name='Plan deneme sıvı',category='Yemek',kcal=34,source='user',basis='per_100ml',verification='user_declared'))
raw=json.dumps(seed,ensure_ascii=False,separators=(',',':'))
plans=json.dumps({DAY:{'version':0,'lines':[{'meal':'Kahvaltı','id':ID,'grams':105}]},'2026-11-28':{'version':0,'lines':[{'meal':'Kahvaltı','id':ID,'grams':50}]}},separators=(',',':'),ensure_ascii=False)
js='()=>{localStorage.setItem("kalori_food_library_v1",'+json.dumps(raw)+');localStorage.setItem("kalori_daily_plans_v1",'+json.dumps(plans)+')}'
loader=(ROOT/'tools/verify_touch_targets_browser.py').read_text().split('with sync_playwright() as p:')[0].replace(' for m in scripts:', ' page.evaluate('+repr(js)+')\n for m in scripts:')
ns={'__file__':str(ROOT/'tools/verify_touch_targets_browser.py')};exec(loader,ns);load=ns['load']
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=b.new_page(viewport={'width':320,'height':740},has_touch=True,is_mobile=True,service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,'meal-builder.html')
 page.locator('details').filter(has_text='İsteğe bağlı menü fikirleri').evaluate('(e)=>e.open=true')
 page.evaluate("(d)=>{const el=document.querySelector('#day');el.value=d;el.dispatchEvent(new Event('change'))}",DAY)
 assert page.locator('#menu .kh-plan-next').count()==1,'menu replacement has no next-page control (120 limit)'
 select=page.locator('#menu select');search=page.locator('#menu .kh-plan-search');prev=page.locator('#menu .kh-plan-prev');nxt=page.locator('#menu .kh-plan-next');status=page.locator('#menu .kh-plan-status')
 def options():return select.locator('option').evaluate_all('(els)=>els.map(e=>e.value)')
 def stored():return page.evaluate("localStorage.getItem('kalori_daily_plans_v1')")
 expected=page.evaluate('''(id)=>KaloriFoodSearch.dailyFoods([...KaloriFoodCatalog.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods,...JSON.parse(localStorage.getItem('kalori_food_library_v1'))].sort((a,b)=>a.name.localeCompare(b.name,'tr'))).filter(f=>f.id!==id&&KaloriFoodSearch.dailyCategory(f)==='Yemek'&&!KaloriFoodQuality.blocksGrams(f)).map(f=>f.id)''',ID)
 assert len(expected)>120
 def collect(expected):
  seen=[]
  while True:
   ids=options();assert ids[0]==ID and select.input_value()==ID and len(ids)<=40,ids
   seen+=ids[1:];assert len(seen)<=len(expected);assert stored()==plans
   if nxt.is_disabled():break
   nxt.click()
  assert seen==expected,(len(seen),len(expected),set(expected)-set(seen));return seen
 collect(expected);print('PASS all eligible alternatives',len(expected),flush=True)
 prev.click();assert nxt.is_enabled() and stored()==plans
 search.fill('Plan deneme');collect([x['id'] for x in seed[:-1]]);assert '305' in status.inner_text();assert 'user-plan-liquid' not in options();print('PASS 305 filtered gram records, liquid excluded, navigation no writes',flush=True)
 search.fill('bulunamaz 918273');assert options()==[ID] and '0' in status.inner_text() and nxt.is_disabled();assert stored()==plans
 search.fill('Plan deneme');assert options()[1:]==[x['id'] for x in seed[:39]];assert prev.is_disabled()
 for width in [320,360,390,430]:
  page.set_viewport_size({'width':width,'height':740})
  for scale in [100,200]:
   page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(width,scale)
   for loc in [prev,nxt,search]:
    r=loc.bounding_box();assert r and r['width']>=44 and r['height']>=44,(width,scale,r)
 print('PASS 24 touch checks, empty and reset',flush=True)
 while not nxt.is_disabled():nxt.click()
 # Reject forged option IDs outside visible list, even if they exist in the catalogue.
 page.evaluate('''()=>{const s=document.querySelector('#menu select');s.append(new Option('forged','user-plan-liquid'));s.value='user-plan-liquid';s.dispatchEvent(new Event('change'))}''');assert stored()==plans
 # Capture detached handlers before a genuine selection.
 page.evaluate("()=>{window.staleSelect=document.querySelector('#menu select');window.staleNext=document.querySelector('#menu .kh-plan-next')}")
 tail=seed[-2]['id'];select.select_option(tail);saved=json.loads(stored());assert saved[DAY]['lines']==[{'meal':'Kahvaltı','id':tail,'grams':105}],saved;assert saved['2026-11-28']==json.loads(plans)['2026-11-28'];assert select.input_value()==tail
 before=stored();page.evaluate("()=>{staleSelect.value='usda-2707134';staleSelect.dispatchEvent(new Event('change'));staleNext.dispatchEvent(new Event('click'))}");assert stored()==before and select.input_value()==tail
 print('PASS exact tail replacement, forged choice and superseded callbacks blocked',flush=True)
 page.evaluate("()=>{window.old=document.querySelector('#menu select');window.oldNext=document.querySelector('#menu .kh-plan-next')}");page.evaluate("()=>{const el=document.querySelector('#day');el.value='2026-11-28';el.dispatchEvent(new Event('change'))}");page.evaluate("()=>{old.dispatchEvent(new Event('change'));oldNext.dispatchEvent(new Event('click'))}");assert stored()==before and select.input_value()==ID
 page.evaluate("()=>localStorage.setItem('kalori_food_library_v1','[]')");search.fill('Plan deneme');select.evaluate("e=>e.dispatchEvent(new Event('change'))");assert stored()==before and 'değişti' in page.locator('#planStatus').inner_text()
 assert not errors,errors;print('PASS date and library revision guards',flush=True);b.close()
