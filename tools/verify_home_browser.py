"""Chromium targeted fixture: real nav/CSS, minimal recovered DOM contract, not full app."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
NAV=(ROOT/'kalori-nav.js').read_text(); CSS=(ROOT/'kalori-ui.css').read_text()
HOME='''<main class="kh-home"><section id="today" class="card"><input id="day" type="date" value="2024-02-29"><div class="kh-primary-action"><a href="meal-builder.html">＋ Öğün ekle</a><a href="barcode.html">Barkod ara</a></div></section><section id="waterCard" class="card">Su</section></main>'''
BUILDER='''<main><select id="meal"><option>Kahvaltı</option><option>Öğle</option><option>Akşam</option><option>Ara öğün</option><option>Atıştırmalık</option></select><details><summary>Tarih ve saati değiştir</summary><input id="day" type="date" value="2026-12-02"></details></main>'''
def load(page, path, fragment, body, scale, raw=None):
    page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+CSS+'</style>'+body)
    page.evaluate('''() => {window.__writes=[]; window.__changes=0; const d=document.querySelector('#day');d.addEventListener('change',()=>window.__changes++);}''')
    page.evaluate('([code,path,hash,raw])=>{const location={pathname:path,hash};const localStorage={getItem:()=>raw,setItem:(k,v)=>window.__writes.push([k,v])};eval(code)}',[NAV,path,fragment,raw])
    page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width in (320,360,390,430):
      for scale in (100,200):
        page=browser.new_page(viewport={'width':width,'height':740},is_mobile=True,has_touch=True)
        load(page,'/index.html','',HOME,scale)
        quick=page.locator('#khQuickMeals a'); assert quick.count()==5,'missing quick meal links'
        assert 'day=2024-02-29' in quick.nth(0).get_attribute('href')
        page.locator('#day').fill('2024-03-01'); assert 'day=2024-03-01' in quick.nth(2).get_attribute('href')
        assert 'meal=Ak%C5%9Fam' in quick.nth(2).get_attribute('href')
        assert 'day=2024-03-01' in page.locator('.kh-tabbar a').nth(1).get_attribute('href')
        assert page.locator('#khQuickLinks a').count()==0
        page.locator('#khQuickSettings summary').click(); page.get_by_label('Su takibi',exact=True).check(); assert page.locator('#khQuickLinks a').count()==1
        assert page.evaluate('window.__writes.every(x=>x[0]==="kalori_ui_quick_links_v1")')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),'overflow'
        for link in quick.all():
          b=link.bounding_box(); assert b['width']>=44 and b['height']>=44,b
        fragment=quick.nth(2).get_attribute('href').split('#',1)[1]
        page.locator('#day').fill(''); assert page.locator('#khQuickMeals a[href]').count()==0
        assert page.locator('.kh-tabbar a').nth(1).get_attribute('aria-disabled')=='true'
        load(page,'/index.html','',HOME,scale,'["bp"]'); assert page.locator('#khQuickLinks a').all_text_contents()==['Tansiyon takibi']
        load(page,'/index.html','',HOME,scale,'broken-json'); page.locator('#khQuickSettings summary').click();page.get_by_label('Su takibi',exact=True).check();assert page.evaluate('window.__writes')==[]
        assert 'eski tercihler korunuyor' in page.locator('#khQuickSettings [role=status]').inner_text()
        load(page,'/meal-builder.html','#'+fragment,BUILDER,scale)
        assert page.locator('#day').input_value()=='2024-03-01';assert page.locator('#meal').input_value()=='Akşam';assert page.evaluate('window.__changes')==1
        assert page.locator('details').get_attribute('open') is not None;assert page.evaluate('window.__writes')==[]
        for invalid in ('#day=2024-02-30&meal=evil','#day=2024-02-29&day=2025-01-01&meal=Ak%C5%9Fam','#day=2024-02-29&meal=evil','#day=2024-02-29&meal=Ak%C5%9Fam&x=1'):
          load(page,'/meal-builder.html',invalid,BUILDER,scale);assert page.locator('#day').input_value()=='2026-12-02';assert page.evaluate('window.__changes')==0
        print(f'PASS fixture {width}px {scale}%: links/date/meal/invalid/privacy/layout',flush=True);page.close()
    browser.close()
