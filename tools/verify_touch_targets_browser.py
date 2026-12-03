"""Real Chromium touch-target and narrow-screen checks with exact local sources.
The document is loaded in memory; this does not validate native WebView,
file/HTTPS origin, a service worker installation, or physical touch input.
"""
from pathlib import Path
import json,re,shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
TARGETS={
 'index.html':['.kh-primary-action a:first-child','#waterAdd','#waterAdd500'],
 'meal-builder.html':['#marketFoodsLink','#add','#save'],
 'foods.html':['#addOwnFood','.kh-library-link a'],
 'tracking.html':['a[href="blood-pressure.html"]','a[href="period-tracker.html"]'],
 'profile.html':['#form details:first-of-type .kh-profile-save'],
}
def load(page,name):
 html=(ROOT/name).read_text();scripts=list(re.finditer(r'<script\b([^>]*)>(.*?)</script>',html,re.S))
 page.set_content(re.sub(r'<script\b[^>]*>.*?</script>|<link\b[^>]*>','',html,flags=re.S))
 page.add_style_tag(content=(ROOT/'kalori-ui.css').read_text())
 page.evaluate('''()=>{const map=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)}});window.fetch=async()=>{throw Error('offline');};}''')
 for m in scripts:
  src=re.search(r'src="([^"]+)"',m[1]);code=(ROOT/src[1]).read_text() if src else m[2]
  if 'navigator.serviceWorker.register' in code:continue
  if src and src[1]=='kalori-nav.js':code='(()=>{const location={pathname:'+json.dumps('/'+name)+',hash:""};'+code+'})();'
  page.add_script_tag(content=code)
 if name=='profile.html':page.locator('details').first.evaluate('(el)=>el.open=true')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);cases=touch=controls=0
 for name,selectors in TARGETS.items():
  page=b.new_page(viewport={'width':320,'height':740},has_touch=True,is_mobile=True,service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,name)
  for width in [320,360,390,430]:
   page.set_viewport_size({'width':width,'height':740})
   for scale in [100,200]:
    page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
    result=page.evaluate('''()=>{const a=[...document.querySelectorAll('button,input:not([type=hidden]),select,textarea,summary,a[href]')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');return {width:innerWidth,scroll:document.documentElement.scrollWidth,controls:a.length,clipped:a.filter(e=>{let r=e.getBoundingClientRect();return r.width>0&&(r.left < -2 || r.right > innerWidth+2)}).map(e=>e.id||e.textContent.slice(0,35)),nav:document.querySelectorAll('.kh-tabbar a').length}}''')
    assert not errors,errors;assert result['scroll']<=result['width']+1,result;assert not result['clipped'],result;assert result['nav']==5,result
    targets={}
    for selector in selectors:
     loc=page.locator(selector);assert loc.count()==1,(name,selector,loc.count());r=loc.bounding_box();assert r and r['width']>=44 and r['height']>=44,(name,width,scale,selector,r);targets[selector]=[round(r['width'],2),round(r['height'],2)];touch+=1
    cases+=1;controls+=result['controls'];print(json.dumps(dict(page=name,width=width,scale=scale,controls=result['controls'],targets=targets),ensure_ascii=False),flush=True)
  page.close()
 b.close();assert cases==40 and touch==88;print(f'PASS: {cases} layout scenarios, {touch} explicitly named touch checks, {controls} visible control observations')
