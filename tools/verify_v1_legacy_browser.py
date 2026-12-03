"""Release-specific Chromium regression for a synthetic archived meal and plan.
In-memory page and storage; not a native Android migration test.
"""
from pathlib import Path
import json, shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
DAY='2026-11-29'; RID='recipe-prnt-test-2025'
entry=dict(id='v1-legacy-test',day=DAY,meal='Kahvaltı',food='Eski tarif kaydı',foodId=RID,portion='100 g',kcal=123,protein=4,fat=None,carbs=None,source='PRNT Türk yemekleri rehberi')
raw=json.dumps(dict(entries=[entry],water={}),ensure_ascii=False,separators=(',',':'))
plans=json.dumps({DAY:dict(version=0,lines=[dict(meal='Kahvaltı',id=RID,grams=100)])},ensure_ascii=False,separators=(',',':'))
# Only synthetic data; raw snapshots are set before inline application scripts.
js='()=>{localStorage.setItem("kalori_journal_v1",'+json.dumps(raw)+');localStorage.setItem("kalori_daily_plans_v1",'+json.dumps(plans)+')}'
loader=(ROOT/'tools/verify_touch_targets_browser.py').read_text().split('with sync_playwright() as p:')[0].replace(' for m in scripts:', ' page.evaluate('+repr(js)+')\n for m in scripts:')
ns={'__file__':str(ROOT/'tools/verify_touch_targets_browser.py')};exec(loader,ns);load=ns['load']
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=b.new_page(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 load(page,'history.html');page.locator('#day').fill(DAY);page.locator('#day').dispatch_event('change');assert 'Eski tarif kaydı' in page.locator('#entries').inner_text() and '123 kcal' in page.locator('#entries').inner_text();assert page.evaluate('(raw)=>localStorage.getItem(KaloriJournal.KEY)===raw',raw)
 load(page,'meal-builder.html');page.locator('details').filter(has_text='İsteğe bağlı menü fikirleri').evaluate('(e)=>e.open=true');page.evaluate('(d)=>{const e=document.querySelector("#day");e.value=d;e.dispatchEvent(new Event("change"))}',DAY)
 assert 'Plan satırı korunuyor; enerji bilinmiyor' in page.locator('#menu').inner_text();assert page.evaluate('(raw)=>localStorage.getItem("kalori_daily_plans_v1")===raw',plans);assert page.evaluate('(raw)=>localStorage.getItem(KaloriJournal.KEY)===raw',raw)
 page.locator('#foodSearch').fill('menemen');assert not page.locator('#food option').evaluate_all('(els)=>els.map(x=>x.value).filter(Boolean)');assert not errors,errors
 print('PASS legacy meal history and missing plan warning; journal and plan raw bytes unchanged; PRNT unavailable for new selection',flush=True);b.close()
