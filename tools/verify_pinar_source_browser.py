"""Stage34 real Chromium (in-memory, mocked storage/network, no native acceptance)."""
from pathlib import Path
import re,shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
exec((ROOT/'tools/verify_touch_targets_browser.py').read_text().split('with sync_playwright() as p:')[0])
ID='label-8690565100530'; KEY='label:8690565100530:whole'; VERSION='pinar-8690565100530-2026-12-03-v1'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=b.new_page(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,'barcode.html')
 page.evaluate('()=>{window.requests=0;window.fetch=async()=>{requests++;throw Error("offline")}}')
 for code in ['8690565100530','08690565100530']:
  page.locator('#barcode').fill(code);page.locator('#search').click();out=page.locator('#result').inner_text();assert '60 kcal / 100 ml' in out and '1000 ml' in out and VERSION in out and '64 kcal' not in out and '1000 g' not in out,out
  assert page.evaluate('requests')==0
 print('PASS 2 exact/padded barcode offline, source version, package ml',flush=True)
 page.locator('#barcode').fill('8690565100547');page.locator('#search').click();assert page.locator('#result').inner_text()=='';assert page.evaluate('requests')==1
 page.evaluate('()=>{KaloriPackagedFoods=[...KaloriPackagedFoods,{...KaloriPackagedFoods.find(f=>f.barcode==="8690565100530"),id:"conflict"}]}');page.locator('#barcode').fill('8690565100530');page.locator('#search').click();assert 'doğrulanamadı' in page.locator('#message').inner_text();assert page.evaluate('requests')==1
 print('PASS distinct carton GTIN and additional conflicting row never resolve to milk',flush=True)
 load(page,'meal-builder.html');page.evaluate('()=>KaloriJournal.write(localStorage,{entries:[{id:"old-pinar",day:"2026-12-01",food:"Pinar Süt 1 lt",foodId:"off-8690565100530",portion:"100 g",kcal:64,protein:3.3,fat:3.5,carbs:4.8,source:"Open Food Facts"}],water:{}})');before=page.evaluate('()=>KaloriJournal.read(localStorage).entries[0]')
 page.locator('#foodSearch').fill('pınar tam yağlı süt');page.locator('#food').select_option(ID);assert 'ml' in page.locator('#amountLabel').inner_text();assert page.locator('#grams').input_value()==''
 for ml,kcal in [(100,60),(250,150),(1000,600)]:
  if ml==1000:page.locator('#portionPreset').select_option(KEY);assert page.locator('#grams').input_value()=='1000'
  else:page.locator('#grams').fill(str(ml))
  page.locator('#add').click();assert f'{kcal:.1f} kcal' in page.locator('#total').inner_text();page.locator('#save').click();rows=page.evaluate('()=>KaloriJournal.read(localStorage).entries');assert rows[0]==before and rows[-1]['kcal']==kcal and rows[-1]['measuredVolumeMl']==ml and rows[-1]['sourceVersion']==VERSION and rows[-1]['supersedesSourceId']=='off-8690565100530' and rows[-1]['nutritionBasis']=='per_100ml';assert abs(rows[-1]['fat']-3.3*ml/100)<1e-9
 print('PASS 3 real new meals, exact historical snapshot unchanged, version persisted',flush=True)
 load(page,'foods.html');page.locator('#search').fill('pınar tam yağlı süt');page.locator('#resultSelect').select_option(ID);assert '60 kcal / 100 ml' in page.locator('#results').inner_text();page.locator('#results details.kh-nutrient-details summary').click();page.locator('#results .kh-source-portion').first.wait_for(state='visible');assert '1.000 ml' in page.locator('#results').inner_text();assert 'Ham OFF' in page.locator('#results').inner_text();assert not errors,errors
 print('PASS library details and source transition notice',flush=True);b.close()
