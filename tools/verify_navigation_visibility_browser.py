"""Embedded real HTML/CSS Chromium layout check: bottom navigation must not cover scrolled controls."""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width in (320,360,390,430):
        for scale in (100,200):
            for name in ('index.html','meal-builder.html','foods.html','tracking.html','profile.html'):
                page=browser.new_page(viewport={'width':width,'height':740},has_touch=True,reduced_motion='reduce',service_workers='block')
                html=(ROOT/name).read_text()
                html=re.sub(r'<script\b[^>]*>.*?</script>', '', html, flags=re.S|re.I)
                html=re.sub(r'<link\b[^>]*>', '', html, flags=re.I)
                page.set_content(html)
                page.add_style_tag(content=(ROOT/'kalori-ui.css').read_text())
                page.evaluate('([code,name])=>{const location={pathname:name,hash:""};eval(code)}',[(ROOT/'kalori-nav.js').read_text(),name])
                page.locator('.kh-tabbar').wait_for()
                page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
                result=page.evaluate('''() => {
                  const nav=document.querySelector('.kh-tabbar');
                  const candidates=[...document.querySelectorAll('main button, main a[href], main input, main select, main summary')].filter(e=>e.getBoundingClientRect().height>0 && !e.disabled && !e.closest('[hidden]') && (!e.closest('details:not([open])') || e.matches('summary')) && e.checkVisibility({checkVisibilityCSS:true}) && e.getBoundingClientRect().top+scrollY>innerHeight && e.getBoundingClientRect().height<innerHeight/2 && e.getBoundingClientRect().top+scrollY<document.documentElement.scrollHeight-innerHeight);
                  if(!candidates.length)return {shortPage:true};
                  const target=candidates[0];target.scrollIntoView({block:'end',behavior:'instant'});
                  return {bottom:target.getBoundingClientRect().bottom,navTop:nav.getBoundingClientRect().top,label:target.textContent.trim().slice(0,40)||target.id};
                }''')
                assert result.get('shortPage') or result['bottom'] <= result['navTop']-2, (name,width,scale,result)
                print('PASS',name,width,scale,result,flush=True)
                page.close()
    browser.close()
