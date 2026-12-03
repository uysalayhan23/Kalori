"""Real Chromium volume-unit regression. In-memory sources; not Android device acceptance."""
from pathlib import Path
import re,shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
exec((ROOT/'tools/verify_touch_targets_browser.py').read_text().split('with sync_playwright() as p:')[0])
ID='label-8691316520119'; key='label:8691316520119:whole'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=b.new_page(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,'meal-builder.html')
 page.evaluate("()=>KaloriJournal.write(localStorage,{entries:[{id:'historic-g',day:'2026-12-01',food:'Eski gram kaydı',portion:'50 g',kcal:111}],water:{}})")
 before=page.evaluate('()=>KaloriJournal.read(localStorage).entries[0]')
 page.locator('#foodSearch').fill('ayran');page.locator('#food').select_option(ID)
 assert 'ml' in page.locator('#amountLabel').inner_text();assert page.locator('#grams').input_value()=='';assert page.locator('#portionPreset').input_value()==''
 page.locator('#add').click();assert 'geçerli miktar' in page.locator('#message').inner_text();assert not page.locator('#total').inner_text()
 # Manual volume: 200 ml must be exactly 70 kcal, not converted to mass.
 page.locator('#grams').fill('200');page.locator('#add').click();assert '70.0 kcal' in page.locator('#total').inner_text();page.locator('#save').click()
 rows=page.evaluate('()=>KaloriJournal.read(localStorage).entries');assert rows[0]==before;assert rows[-1]['measuredVolumeMl']==200 and rows[-1]['nutritionBasis']=='per_100ml';assert rows[-1]['portion']=='200 ml';assert rows[-1]['kcal']==70 and rows[-1]['protein']==4 and rows[-1]['fat']==4.2 and rows[-1]['carbs']==4.2
 print('PASS manual 200 ml, 70 kcal; old mass entry unchanged',flush=True)
 # Explicit net package selection (not a recommended serving).
 page.locator('#portionPreset').select_option(key);page.locator('#portionCount').fill('0.5');assert page.locator('#grams').input_value()=='500';assert 'ml' in page.locator('#portionSource').inner_text();page.locator('#add').click();page.locator('#save').click();rows=page.evaluate('()=>KaloriJournal.read(localStorage).entries');assert rows[-1]['measuredVolumeMl']==500 and rows[-1]['kcal']==175 and rows[-1]['fat']==10.5 and '500 ml' in rows[-1]['portion'];assert rows[0]==before
 print('PASS explicit half bottle 500 ml, 175 kcal, 10.5 g fat',flush=True)
 # Switching to mass resets unit, ordinary source portion still works.
 page.locator('#foodSearch').fill('haşlanmış yumurta');page.locator('#food').select_option('usda-173424');assert 'gram' in page.locator('#amountLabel').inner_text();assert page.locator('#grams').input_value()=='50';page.locator('#add').click();page.locator('#save').click();rows=page.evaluate('()=>KaloriJournal.read(localStorage).entries');assert '50 g' in rows[-1]['portion'] and 'measuredVolumeMl' not in rows[-1];assert rows[0]==before
 print('PASS mass after volume, original egg amount and historic record',flush=True)
 assert not errors,errors;page.close()
 page=b.new_page(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,service_workers='block');page.on('pageerror',lambda e:errors.append(str(e)));load(page,'foods.html')
 page.locator('#search').fill('ayran');page.locator('#resultSelect').select_option(ID);assert '35 kcal / 100 ml' in page.locator('#results').inner_text();assert '100 g' not in page.locator('#results').inner_text();page.locator('#results details.kh-nutrient-details summary').click();page.locator('#results .kh-source-portion').first.wait_for(state='visible');assert '1.000 ml' in page.locator('#results').inner_text();assert page.locator('#results .kh-source-portion').first.get_attribute('href')=='meal-builder.html?foodId='+ID
 page.locator('summary').filter(has_text='Porsiyon hesabı ve özel kayıtlar').click();page.locator('#portionSearch').fill('ayran');page.locator('#portionFood').select_option(ID);assert 'ml' in page.locator('#portionAmountLabel').inner_text();assert page.locator('#grams').input_value()=='';page.locator('#grams').fill('200');assert '70,0 kcal' in page.locator('#calc').inner_text();page.locator('#portionSearch').fill('haşlanmış yumurta');assert page.locator('#grams').input_value()=='';assert 'g' in page.locator('#portionAmountLabel').inner_text();assert not errors,errors
 print('PASS food detail and calculator, no mass URL and no carry-over across units',flush=True);b.close()
