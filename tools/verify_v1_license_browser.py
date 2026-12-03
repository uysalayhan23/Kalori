"""Real Chromium: existing source disclosure contains the offline notices.
Not a native Android or live network/website check.
"""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
loader=(ROOT/'tools/verify_touch_targets_browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(ROOT/'tools/verify_touch_targets_browser.py')};exec(loader,ns)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=b.new_page(viewport={'width':320,'height':740},has_touch=True,is_mobile=True,service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 ns['load'](page,'foods.html');d=page.locator('details').filter(has=page.locator('summary',has_text='Veri kaynakları hakkında'));d.locator('summary').click()
 for label,url in [('ODbL 1.0','https://opendatacommons.org/licenses/odbl/1-0/'),('DbCL 1.0','https://opendatacommons.org/licenses/dbcl/1-0/'),('CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/')]:
  a=d.get_by_role('link',name=label,exact=True);assert a.is_visible();assert a.get_attribute('href')==url
 assert 'off-reuse.json' in d.inner_text();assert not errors,errors
 print('PASS existing disclosure, three visible licence URIs, offline text; no page errors');b.close()
