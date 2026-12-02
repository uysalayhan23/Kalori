"""Real Chromium embedded HTML/CSS layout QA; not a WebView or live-app test."""
import json
import os
from pathlib import Path
import re
import shutil
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PAGES = ('index.html', 'meal-builder.html', 'foods.html', 'tracking.html', 'profile.html')
WIDTHS = (320, 360, 390, 430)
SCALES = (100, 200)
# Named controls must exist and be usable even on pages shorter than the viewport.
TARGETS = {
    'index.html': ['#journal .kh-card-heading a', '#today .kh-inline-details>summary', '#khQuickSettings>summary'],
    'meal-builder.html': ['.kh-meal-metadata>summary', '#gramsDown', '#gramsUp'],
    'foods.html': ['.kh-library-link a', '#addOwnFood'],
    'tracking.html': ['.kh-track-tile[href="history.html"]', '#trackingPrivacy>summary'],
    'profile.html': ['.kh-profile details>summary'],
}


def main():
    failures = []
    cases = controls = named = 0
    with sync_playwright() as p:
        executable = os.environ.get('CHROMIUM_PATH') or shutil.which('chromium')
        browser = p.chromium.launch(executable_path=executable, args=['--no-sandbox'])
        page = browser.new_page(viewport={'width':320,'height':740}, has_touch=True,
                                reduced_motion='reduce', service_workers='block')
        for name in PAGES:
            html = re.sub(r'<script\b[^>]*>.*?</script>', '', (ROOT/name).read_text(), flags=re.S|re.I)
            html = re.sub(r'<link\b[^>]*>', '', html, flags=re.I)
            for width in WIDTHS:
                for scale in SCALES:
                    page.set_viewport_size({'width':width,'height':740})
                    page.set_content(html)
                    page.add_style_tag(content=(ROOT/'kalori-ui.css').read_text())
                    page.evaluate('''([code,name])=>{const location={pathname:name,hash:""};
                      const day=document.getElementById('day');if(day)day.value='2026-12-02';eval(code)}''',
                                  [(ROOT/'kalori-nav.js').read_text(),name])
                    page.locator('.kh-tabbar').wait_for()
                    page.evaluate('(s)=>document.documentElement.style.fontSize=s+"%"',scale)
                    result = page.evaluate('''(selectors) => {
                      const nav=document.querySelector('.kh-tabbar');
                      const visible=e=>!e.disabled&&!e.closest('[hidden]')&&e.checkVisibility({checkVisibilityCSS:true})&&e.getBoundingClientRect().height>0&&(!e.closest('details:not([open])')||e.matches('summary'));
                      const targets=[...document.querySelectorAll('main button, main a[href], main input:not([type=hidden]), main select, main summary')].filter(visible);
                      const errors=[];
                      if(document.documentElement.scrollWidth>innerWidth+1)errors.push({overflow:document.documentElement.scrollWidth-innerWidth});
                      for(const el of targets){
                        el.scrollIntoView({block:'end',behavior:'instant'});
                        const r=el.getBoundingClientRect(),label=el.id||el.textContent.trim().slice(0,50);
                        if(r.bottom>nav.getBoundingClientRect().top-2||r.left<-1||r.right>innerWidth+1)errors.push({label,kind:'visibility',bottom:r.bottom,navTop:nav.getBoundingClientRect().top,left:r.left,right:r.right});
                      }
                      let count=0;
                      for(const selector of selectors){
                        const e=document.querySelector(selector);if(!e||!visible(e)){errors.push({selector,kind:'missing named target'});continue;}
                        count++;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();
                        if(r.height<44||r.width<44)errors.push({selector,kind:'touch target',width:r.width,height:r.height});
                        const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
                        if(!e.contains(hit))errors.push({selector,kind:'hit test'});
                      }
                      if(!targets.length)errors.push({kind:'no visible controls'});
                      return {controls:targets.length,named:count,errors};
                    }''', TARGETS[name])
                    cases += 1; controls += result['controls']; named += result['named']
                    record = dict(page=name,width=width,scale=scale,**result)
                    print(json.dumps(record,ensure_ascii=False),flush=True)
                    if result['errors']: failures.append(record)
        browser.close()
    print(f'CASES {cases}; VISIBLE CONTROL CHECKS {controls}; NAMED TOUCH CHECKS {named}; FAILED CASES {len(failures)}')
    assert cases == 40 and controls >= 300 and named == sum(map(len,TARGETS.values()))*8
    assert not failures, f'{len(failures)} layout cases failed'


if __name__ == '__main__':
    main()
