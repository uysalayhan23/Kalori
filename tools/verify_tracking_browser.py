"""Real Chromium layout/interaction gate for tracking.html (not Android acceptance).

Requires Python Playwright and a Chromium executable. Runs exact local sources
using file://. --embedded is a restricted-environment layout fallback: inline
exact source files into about:blank and supply only a navigation pathname
fixture. Does not prove origin, destination loading, or Android acceptance.
"""
import argparse
from pathlib import Path
import re
import shutil
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
LINKS = ['history.html', 'index.html#waterCard', 'blood-pressure.html', 'period-tracker.html']


def verify(browser, width, scale, embedded):
    context = browser.new_context(viewport={'width': width, 'height': 740},
                                  is_mobile=True, has_touch=True, device_scale_factor=1,
                                  reduced_motion='reduce')
    try:
        page = context.new_page()
        errors, external = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('request', lambda req: external.append(req.url)
                if req.url.startswith(('http://', 'https://')) else None)
        page.route('http://**/*', lambda route: route.abort())
        page.route('https://**/*', lambda route: route.abort())
        storage_probe = '''() => {
          window.__storageCalls=[];
          for(const name of ['getItem','setItem','removeItem','clear']){
            const original=Storage.prototype[name];
            Storage.prototype[name]=function(...args){
              window.__storageCalls.push(name); return original.apply(this,args);
            };
          }
        }'''
        if embedded:
            # Local rendering only; no blocked URL navigation is attempted.
            page.evaluate(storage_probe)
            html = (ROOT / 'tracking.html').read_text(encoding='utf-8')
            css = (ROOT / 'kalori-ui.css').read_text(encoding='utf-8')
            nav = (ROOT / 'kalori-nav.js').read_text(encoding='utf-8')
            html = re.sub(r'<link rel="(?:manifest|apple-touch-icon)"[^>]*>', '', html)
            assert html.count('<link rel="stylesheet" href="kalori-ui.css">') == 1
            html = html.replace('<link rel="stylesheet" href="kalori-ui.css">', '<style>' + css + '</style>')
            assert html.count('<script src="kalori-nav.js"></script>') == 1
            html = html.replace('<script src="kalori-nav.js"></script>',
                                '<script>(()=>{const location={pathname:"/tracking.html"};\n' + nav + '\n})();</script>')
            page.set_content(html, wait_until='load')
            assert page.evaluate('Array.from(document.styleSheets).some(s=>s.cssRules.length>100)'), 'shared CSS not loaded'
        else:
            page.add_init_script(storage_probe)
            page.goto((ROOT / 'tracking.html').as_uri(), wait_until='load')
            assert page.evaluate("Array.from(document.styleSheets).some(s=>s.href && s.href.endsWith('/kalori-ui.css'))"), 'shared CSS not loaded'
        page.evaluate('(scale) => {document.documentElement.style.fontSize=(scale*100)+"%"}', scale)
        assert page.locator('.kh-tabbar a').count() == 5, 'shared navigation not loaded'
        groups = page.locator('.kh-track-group[role="group"]').all_text_contents()
        assert len(groups) == 2 and 'Beslenme' in groups[0] and 'Sağlık' in groups[1], groups
        tiles = page.locator('.kh-tracking .kh-track-tile')
        assert tiles.count() == 4, 'four direct tracking links required'
        assert [tiles.nth(i).get_attribute('href') for i in range(4)] == LINKS
        assert page.locator('.kh-tabbar a[aria-current="page"]').inner_text() == 'Takip'
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
        for loc in [*tiles.all(), *page.locator('.kh-tabbar a').all()]:
            loc.scroll_into_view_if_needed()
            box = loc.bounding_box()
            assert box and box['width'] >= 44 and box['height'] >= 44, ('touch target', box)
            assert box['x'] >= -1 and box['x'] + box['width'] <= width + 1, ('clipped link', box)
            assert loc.evaluate('e=>e.scrollWidth <= e.clientWidth+1'), ('text overflow', loc.inner_text())
        summary = page.locator('#trackingPrivacy > summary')
        assert summary.count() == 1
        assert page.locator('#trackingPrivacy').get_attribute('open') is None
        summary.focus()
        summary.press('Enter')
        assert page.locator('#trackingPrivacy').get_attribute('open') is not None
        assert page.get_by_text('Sağlık verileri sunucuya gönderilmez.', exact=False).is_visible()
        summary.press('Space')
        assert page.locator('#trackingPrivacy').get_attribute('open') is None
        page.evaluate('window.scrollTo(0,0)')
        top = page.locator('.kh-tabbar').bounding_box()
        page.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)')
        bottom = page.locator('.kh-tabbar').bounding_box()
        assert top and bottom and abs(top['y']-bottom['y']) <= 1, ('moving navigation', top, bottom)
        assert abs(bottom['y']+bottom['height']-740) <= 1, ('nav not at bottom', bottom)
        privacy_box = summary.bounding_box()
        assert privacy_box and privacy_box['y']+privacy_box['height'] <= bottom['y']+1, 'privacy control hidden under fixed nav'
        # Actual Chromium click events, but no unrecovered destination pages.
        page.evaluate('''() => {window.__routeHits=[]; document.querySelectorAll('.kh-track-tile').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();window.__routeHits.push(a.getAttribute('href'));}));}''')
        for tile in tiles.all():
            tile.scroll_into_view_if_needed()
            tile.click(timeout=2500)
        assert page.evaluate('window.__routeHits') == LINKS
        assert page.evaluate('window.__storageCalls') == [], 'tracking navigation must not touch personal storage'
        assert not errors, errors
        assert not external, external
        mode = 'embedded' if embedded else 'file'
        print(f'PASS Chromium {mode} {width}px / {scale*100}%: groups, links, touch areas, keyboard, fixed tabs, privacy', flush=True)
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium', default=shutil.which('chromium') or shutil.which('chromium-browser'))
    parser.add_argument('--widths', nargs='+', type=int, default=[320, 360, 390, 430])
    parser.add_argument('--scales', nargs='+', type=int, default=[1, 2])
    parser.add_argument('--embedded', action='store_true', help='In-memory layout fallback; not URL/origin acceptance')
    args = parser.parse_args()
    if not args.chromium:
        parser.error('real Chromium executable is required')
    count = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chromium, headless=True, args=['--no-sandbox'])
        try:
            print('Chromium', browser.version, flush=True)
            for width in args.widths:
                for scale in args.scales:
                    verify(browser, width, scale, args.embedded)
                    count += 1
        finally:
            browser.close()
    print(f'TARGETED_CHROMIUM_PASS {count}/{len(args.widths)*len(args.scales)}')


if __name__ == '__main__':
    main()
