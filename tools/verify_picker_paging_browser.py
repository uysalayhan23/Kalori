"""Real Chromium, local in-memory sources. No native or service worker claim."""
from pathlib import Path
import shutil, json, time
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
loader=(ROOT/'tools/verify_touch_targets_browser.py').read_text().split('with sync_playwright() as p:')[0]
# Synthetic records are personal test fixtures only. Store byte identity is checked.
seed=[dict(id=f'user-pager-{i:03}',name=f'Pager deneme {i:03}',category='Test',kcal=100+i%7,source='user',basis='per_100g',verification='user_declared') for i in range(305)]
seed[-1].update(basis='per_100ml',category='İçecek',kcal=34)
raw=json.dumps(seed,ensure_ascii=False,separators=(',',':'))
js='()=>localStorage.setItem("kalori_food_library_v1",'+json.dumps(raw)+')'
loader=loader.replace(' for m in scripts:', ' page.evaluate('+repr(js)+')\n for m in scripts:')
ns={'__file__':str(ROOT/'tools/verify_touch_targets_browser.py')};exec(loader,ns);load=ns['load']
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']); errors=[]
 for name,search,select,prefix,status in [('meal-builder.html','foodSearch','food','mealSearch','foodSearchStatus'),('foods.html','portionSearch','portionFood','portion','portionSearchStatus')]:
  page=b.new_page(viewport={'width':320,'height':740},has_touch=True,is_mobile=True,service_workers='block');page.on('pageerror',lambda e:errors.append(str(e)));load(page,name)
  if name=='foods.html':page.locator('details').filter(has_text='Porsiyon hesabı ve özel kayıtlar').evaluate('(e)=>e.open=true')
  assert page.locator('#'+prefix+'Next').count()==1,name+' has no next-page control'
  def options():return page.locator('#'+select+' option').evaluate_all('(els)=>els.map(e=>e.value).filter(Boolean)')
  def collect(expected):
   seen=[]
   while True:
    cur=options();assert 1<=len(cur)<=40,(name,len(cur));seen+=cur;assert len(seen)<=len(expected)
    if page.locator('#'+prefix+'Next').is_disabled():break
    page.locator('#'+prefix+'Next').click()
   assert seen==expected,(name,len(seen),len(expected),set(expected)-set(seen));return seen
  if name=='foods.html':
   ids=page.evaluate('''()=>KaloriFoodSearch.dailyFoods([...KaloriFoodCatalog.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods,...JSON.parse(localStorage.getItem('kalori_food_library_v1'))]).map(f=>f.id)''');collect(ids);print('PASS calculator unfiltered',len(ids),flush=True)
  else:
   page.locator('#'+search).fill('yemek');ids=page.evaluate('''()=>KaloriFoodSearch.dailySearch([...KaloriFoodCatalog.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods],'yemek',10000).map(f=>f.id)''');collect(ids);print('PASS meal category',len(ids),flush=True)
  page.locator('#'+search).fill('Pager deneme');expected=[x['id'] for x in seed];collect(expected)
  assert '305' in page.locator('#'+status).inner_text()
  tail=expected[-1];page.locator('#'+select).select_option(tail);page.locator('#grams').fill('250')
  if name=='meal-builder.html':
   assert 'ml' in page.locator('#amountLabel').inner_text();page.locator('#add').click();page.locator('#save').click();entry=page.evaluate('()=>KaloriJournal.read(localStorage).entries.at(-1)');assert entry['foodId']==tail and entry['kcal']==85 and entry['measuredVolumeMl']==250,entry
  else:
   assert 'ml' in page.locator('#portionAmountLabel').inner_text();assert '85,0 kcal' in page.locator('#calc').inner_text();page.locator('#'+select).select_option(expected[-2]);assert page.locator('#grams').input_value()=='';assert 'Gramaj' in page.locator('#portionAmountLabel').inner_text()
  page.locator('#'+prefix+'Prev').click();assert page.locator('#'+prefix+'Next').is_enabled();assert expected[-1] not in options()
  if name=='meal-builder.html':assert page.locator('#food').input_value()=='' and page.locator('#grams').input_value()==''
  page.locator('#'+search).fill('menemen');assert not options();assert page.locator('#'+prefix+'Pager').is_hidden()
  page.locator('#'+search).fill('asla bulunamaz 837291');assert not options();assert page.locator('#'+prefix+'Pager').is_hidden()
  if name=='meal-builder.html':assert page.locator('#addUnknown').is_visible()
  page.locator('#'+search).fill('Pager deneme');assert options()==expected[:40]
  for width in [320,360,390,430]:
   page.set_viewport_size({'width':width,'height':740})
   for scale in [100,200]:
    page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(name,width,scale)
    for direction in ['Prev','Next']:
     r=page.locator('#'+prefix+direction).bounding_box();assert r and r['width']>=44 and r['height']>=44,(name,width,scale,r)
  assert page.evaluate("localStorage.getItem('kalori_food_library_v1')")==raw
  assert not errors,errors;print('PASS',name,'305/305 filtered identities; max 40, tail volume, reverse/reset/empty, 16 touch checks, byte-identical personal data',flush=True);page.close()
 b.close()
