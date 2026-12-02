"""Chromium DOM flow with real catalogue and scripts, isolated in-memory storage."""
from pathlib import Path
import json,re,shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':360,'height':740},has_touch=True,service_workers='block')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    html=(ROOT/'meal-builder.html').read_text()
    scripts=list(re.finditer(r'<script\b([^>]*)>(.*?)</script>',html,re.S))
    page.set_content(re.sub(r'<script\b[^>]*>.*?</script>|<link\b[^>]*>','',html,flags=re.S))
    page.add_style_tag(content=(ROOT/'kalori-ui.css').read_text())
    page.evaluate("""()=>{const map=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)}});} """)
    for m in scripts:
        src=re.search(r'src="([^"]+)"',m[1]);code=(ROOT/src[1]).read_text() if src else m[2]
        if 'navigator.serviceWorker.register' in code:continue
        page.add_script_tag(content=code)
    assert not errors,errors
    for title,query,grams,count,kcal in [('Haşlanmış yumurta','yumurta',50,2,155),('Elma','elma',200,1,61),('Mandalina','mandalina',88,2,53),('Portakal','portakal',131,1,47),('Muz','muz',118,1,89)]:
        page.locator('#foodSearch').fill(query)
        buttons=page.locator('#quickMatches button');assert buttons.count()>0,query
        assert buttons.first.inner_text()==title,(query,buttons.first.inner_text())
        buttons.first.click()
        assert page.locator('#portionCount').input_value()=='1'
        assert page.locator('#grams').input_value()==str(grams)
        assert not page.locator('#gramFields').is_visible()
        if count==2:page.locator('#portionUp').click()
        assert page.locator('#grams').input_value()==str(grams*count)
        page.locator('#add').click()
        row=page.locator('#items .row').last.inner_text()
        assert title in row and f'{count} adet' in row,row
        print('PASS',title,count,grams*count,row.replace('\n',' / '),flush=True)
    page.locator('#save').click()
    raw=page.evaluate("localStorage.getItem('kalori_journal_v1')")
    # Read authoritative storage through the shipped journal implementation.
    entries=page.evaluate('KaloriJournal.read(localStorage).entries')
    assert len(entries)==5,entries
    assert [x['kcal'] for x in entries]==[155,122,93.28,61.57,105.02],entries
    assert entries[0]['foodId']=='usda-173424' and '2 adet' in entries[0]['portion']
    print('PASS: explicit meal save, all five entries, exact energy and source identities',flush=True)
    assert not errors,errors
    browser.close()
