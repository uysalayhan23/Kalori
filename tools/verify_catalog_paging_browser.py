"""In-memory Chromium regression: every local catalogue ID is reachable in bounded pages."""
from pathlib import Path
import time, shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
exec((ROOT/'tools/verify_touch_targets_browser.py').read_text().split('with sync_playwright() as p:')[0])
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    page=b.new_page(viewport={'width':320,'height':740},has_touch=True,is_mobile=True,service_workers='block')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    start=time.perf_counter();load(page,'foods.html');print('load seconds',round(time.perf_counter()-start,3),flush=True)
    ids=page.evaluate('''()=>KaloriFoodSearch.dailyFoods([...KaloriFoodCatalog.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods]).map(f=>f.id)''')
    assert page.locator('#catalogNext').count()==1,'catalogue has no next-page control; only the first records are browsable'
    def options(): return page.locator('#resultSelect option').evaluate_all('(els)=>els.map(e=>e.value).filter(Boolean)')
    seen=[];times=[]
    while True:
        current=options();assert 1<=len(current)<=40,current;seen.extend(current)
        if page.locator('#catalogNext').is_disabled():break
        start=time.perf_counter();page.locator('#catalogNext').click();times.append(time.perf_counter()-start)
        assert len(seen)<=len(ids),'page cycle'
    assert seen==ids,(len(seen),len(ids));assert page.locator('#catalogPrev').is_enabled();assert page.locator('#results .item').count()==1
    tail=seen[-1];page.locator('#resultSelect').select_option(tail);assert tail in page.locator('#results a.kh-food-add').get_attribute('href')
    assert options()==seen[-(len(ids)%40 or 40):]
    page.locator('#catalogPrev').click();assert page.locator('#catalogNext').is_enabled()
    page.locator('#search').fill('menemen');assert not options();assert page.locator('#catalogPager').is_hidden()
    page.locator('#clearFoodFilters').click();assert options()==ids[:40];assert page.locator('#catalogPrev').is_disabled()
    page.locator('details.kh-market-filter').evaluate('(el)=>el.open=true');page.locator('#category').select_option('Yemek')
    filtered=page.evaluate('''()=>KaloriFoodSearch.dailyFoods([...KaloriFoodCatalog.foods,...KaloriFoodQuality.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods]).filter(f=>KaloriFoodSearch.dailyCategory(f)==='Yemek').map(f=>f.id)''')
    seen_filtered=[]
    while True:
        seen_filtered.extend(options());assert len(seen_filtered)<=len(filtered)
        if page.locator('#catalogNext').is_disabled():break
        page.locator('#catalogNext').click()
    assert seen_filtered==filtered
    page.locator('#search').fill('asla eşleşmeyecek kayıt 123456789');assert not options();assert page.locator('#catalogPager').is_hidden();assert page.locator('#results .item').count()==0
    page.locator('#clearFoodFilters').click()
    for width in [320,360,390,430]:
        page.set_viewport_size({'width':width,'height':740})
        for scale in [100,200]:
            page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            for selector in ['#catalogPrev','#catalogNext']:
                r=page.locator(selector).bounding_box();assert r and r['width']>=44 and r['height']>=44,(width,scale,selector,r)
    assert not errors,errors
    print(f'PASS {len(ids)}/{len(ids)} IDs accessible, {len(filtered)}/{len(filtered)} category IDs, max 40 options, last selection, backwards, filter reset, empty, 16 touch checks; page navigation max seconds {max(times):.3f}')
    # Test the old filtered 250 cap using synthetic personal records only.
    stress=b.new_page(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,service_workers='block')
    stress_errors=[];stress.on('pageerror',lambda e:stress_errors.append(str(e)))
    loader=(ROOT/'tools/verify_touch_targets_browser.py').read_text().split('with sync_playwright() as p:')[0]
    js="()=>localStorage.setItem('kalori_food_library_v1',JSON.stringify(Array.from({length:305},(_,i)=>({id:'user-stress-'+i,name:'Test kaydı '+String(i).padStart(3,'0'),category:'Test kategorisi',kcal:10,source:'user',basis:'per_100g',verification:'user_declared'}))))"
    loader=loader.replace(' for m in scripts:', ' page.evaluate('+repr(js)+')\n for m in scripts:')
    namespace={'__file__':str(ROOT/'tools/verify_touch_targets_browser.py')};exec(loader,namespace);namespace['load'](stress,'foods.html')
    saved=stress.evaluate("localStorage.getItem('kalori_food_library_v1')")
    stress.locator('#search').fill('Test kaydı');found=[]
    while True:
        current=stress.locator('#resultSelect option').evaluate_all('(els)=>els.map(e=>e.value).filter(Boolean)');assert 1<=len(current)<=40;found.extend(current);assert len(found)<=305
        if stress.locator('#catalogNext').is_disabled():break
        stress.locator('#catalogNext').click()
    assert len(found)==len(set(found))==305 and set(found)=={f'user-stress-{i}' for i in range(305)}
    assert stress.evaluate("localStorage.getItem('kalori_food_library_v1')")==saved
    assert not stress_errors,stress_errors
    print('PASS 305/305 synthetic filtered IDs reachable, stored records byte-identical')
    b.close()
