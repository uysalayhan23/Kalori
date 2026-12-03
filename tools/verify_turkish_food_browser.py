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
    for title,query,grams,count,measure in [
        ('Haşlanmış yumurta','yumurta',50,2,'adet'),('Elma','elma',200,1,'adet'),('Mandalina','mandalina',88,2,'adet'),('Portakal','portakal',131,1,'adet'),('Muz','muz',118,1,'adet'),
        ('Peynirli omlet veya çırpılmış yumurta (sıvı yağlı)','peynirli omlet',65,2,'yumurta'),
        ('Kıymalı lahana sarması (dana etli, genel tarif)','kıymalı lahana sarması',103,2,'adet'),
        ('Kayısı reçeli (genel tarif)','kayısı reçeli',20,1,'yemek kaşığı'),
        ('Haşlanmış mısır (tuzsuz)','haşlanmış mısır',103,1,'koçan'),
        ('Kefir (genel ürün)','kefir',244,1,'ölçü bardağı'),
        ('Çubuk kraker büyük boy (Ülker)','çubuk kraker büyük boy',80,1,'paket'),
        ('Trakya tam yağlı kaşar peyniri (Kaanlar)','trakya kaşar',45,1,'porsiyon'),
        ('Fırından simit (dondurulmuş) (SuperFresh)','simit',100,1,'adet'),
        ('Hindi füme (Namet)','hindi füme',10,2,'dilim'),
        ('İnce yulaf ezmesi (Eti Lifalif)','ince yulaf ezmesi',30,1,'porsiyon'),
        ('Ballı hardallı patlak (Eti Gong)','ballı hardallı patlak',34,1,'paket'),
        ('Nohutlu bulgur pilavı (Yayla)','nohutlu bulgur pilavı',250,1,'paket'),
        ('Etli nohut (hazır yemek) (Tada)','tada etli nohut',250,1,'paket'),
        ('Barbunya pilaki (hazır yemek) (Tat)','tat barbunya pilaki',200,1,'× Yarım kutu'),
        ('Haşlanmış enginar (tuzsuz)','haşlanmış enginar',120,1,'adet'),
        ('Izgara alabalık','ızgara alabalık',90,1,'fileto'),
        ('Sarımsak','sarımsak',3,2,'diş'),
        ('Köfteli çorba (genel tarif)','köfteli çorba',245,1,'küçük kase'),
        ('Etli fasulye çorbası (genel tarif)','etli fasulye çorbası',255,1,'küçük kase'),
        ('Etli mercimek çorbası (genel tarif)','etli mercimek çorbası',255,1,'küçük kase'),
        ('Bal kabağı çorbası (genel tarif)','bal kabağı çorbası',245,1,'küçük kase'),
        ('Dana etli çorba (genel tarif)','dana etli çorba',245,1,'küçük kase'),
        ('Etli sebze çorbası (genel tarif)','etli sebze çorbası',245,1,'küçük kase'),
        ('Haşlanmış patates (kabuksuz, yağ eklenmemiş)','haşlanmış patates kabuksuz',170,1,'adet'),
        ('Haşlanmış patlıcan (tuzsuz)','haşlanmış patlıcan',99,1,'ölçü kabı'),
        ('Dana etli yahni (konserve, genel ürün)','dana etli yahni',196,1,'kaynak porsiyonu'),
        ('Kakaolu fındık ezmesi (Abdurrahman Tatlıcı)','abdurrahman tatlıcı',330,1,'kavanoz')]:
        page.locator('#foodSearch').fill(query)
        buttons=page.locator('#quickMatches button');assert buttons.count()>0,query
        assert buttons.first.inner_text()==title,(query,buttons.first.inner_text())
        buttons.first.click()
        assert page.locator('#portionCount').input_value()=='1'
        # Stage25+ policy: a net package is not an automatically suggested serving.
        if page.locator('#portionPreset').input_value()=='':
            assert page.locator('#grams').input_value()==''
            assert page.locator('#gramFields').is_visible()
            matches=page.evaluate('''g=>{const f=KaloriFoodSearch.dailyFoods([...KaloriFoodCatalog.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods]).find(f=>f.id===document.querySelector('#food').value);const p=KaloriFoodSearch.dailyPortions(f).filter(p=>p.grams===g&&KaloriFoodSearch.isPackageMeasure(p));return p.map(x=>x.sourceLabel)}''',grams)
            assert len(matches)==1,(title,matches)
            page.locator('#portionPreset').select_option(matches[0])
        assert page.locator('#grams').input_value()==str(grams),(title,page.locator('#grams').input_value(),grams)
        opts=page.evaluate('''()=>{const f=KaloriFoodSearch.dailyFoods([...KaloriFoodCatalog.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods]).find(f=>f.id===document.querySelector('#food').value);return KaloriFoodSearch.dailyPortions(f).map(p=>[p.sourceLabel,p.label+' ('+p.grams.toLocaleString('tr-TR',{maximumFractionDigits:6})+' g)'])}''')
        actual=page.locator('#portionPreset option').evaluate_all('els=>els.filter(e=>e.value).map(e=>[e.value,e.textContent])')
        assert actual==opts,(query,actual,opts)
        assert not page.locator('#gramFields').is_visible()
        if count==2:page.locator('#portionUp').click()
        assert page.locator('#grams').input_value()==str(grams*count)
        assert f'{grams*count} g' in page.locator('#portionSource').inner_text()
        page.locator('#add').click()
        row=page.locator('#items .row').last.inner_text()
        assert title in row and f'{count} {measure}' in row,row
        print('PASS',title,count,grams*count,row.replace('\n',' / '),flush=True)
    page.locator('#save').click()
    raw=page.evaluate("localStorage.getItem('kalori_journal_v1')")
    # Read authoritative storage through the shipped journal implementation.
    entries=page.evaluate('KaloriJournal.read(localStorage).entries')
    assert len(entries)==32,entries
    assert [x['kcal'] for x in entries]==[155,122,93.28,61.57,105.02,275.6,234.84,48.4,98.88,126.88,322.4,149.85,287,18.44,108,156.4,427.5,325,268,63.6,179.1,8.58,127.4,214.2,198.9,176.4,115.15,107.8,158.1,34.65,194.04,1824.9],entries
    assert entries[0]['foodId']=='usda-173424' and '2 adet' in entries[0]['portion']
    assert [x['foodId'] for x in entries[5:]]==['usda-2707208','usda-2706620','usda-170645','usda-169999','usda-2705394','off-8690504117858','label-8690347010958','label-8690612515041','off-8697471724379','off-8690526039503','off-8690526004822','label-8693374254364','label-8694918036095','label-8690635070022','usda-168386','usda-2706304','usda-2709786','usda-2707123','usda-2707457','usda-2707463','usda-2709718','usda-2710115','usda-2710116','usda-2709388','usda-169229','usda-173330','off-8690585810068'],entries
    print('PASS: explicit meal save, all thirty-two entries (28 existing + 4 new), exact energy and source identities',flush=True)
    assert not errors,errors
    browser.close()
