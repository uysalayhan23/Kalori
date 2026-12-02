from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]; NAV=(ROOT/'kalori-nav.js').read_text()
BODY='<main class="kh-profile"><form id="form"><details><summary>Beslenme</summary><input id="avoid"></details></form></main>'
SETUP='''([code,pending,stale,approved])=>{const location={pathname:'/profile.html',hash:''};const legacy='kalori_ui_favorite_foods_v1',marker='kalori_restore_pending_v1',profile='kalori_profile_v1';let data=new Map([[legacy,'["egg"]'],[profile,'{"measurements":[],"favoriteFoodIds":["new"]}']]);if(pending)data.set(marker,'pending');const localStorage={getItem:k=>data.get(k)??null,removeItem:k=>{window.removed.push(k);data.delete(k)}};const confirm=()=>approved;window.removed=[];window.readProfile=()=>data.get(profile);eval(code);if(stale)data.set(legacy,'["newer"]');}'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for pending,stale,approved,expect in [(False,False,True,1),(True,False,True,0),(False,True,True,0),(False,False,False,0)]:
  page=b.new_page();page.set_content(BODY);page.evaluate(SETUP,[NAV,pending,stale,approved]);page.get_by_text('Eski deneme favorileri',exact=True).click();page.get_by_role('button',name='Eski deneme favorilerini sil').click();assert page.evaluate('removed.length')==expect;assert page.evaluate('JSON.parse(readProfile()).favoriteFoodIds')==['new'];page.close();print('PASS explicit legacy cleanup',pending,stale,approved,flush=True)
 b.close()
