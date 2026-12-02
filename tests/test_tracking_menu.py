"""Release-discovered contracts for the read-only Kalori tracking menu."""
from html.parser import HTMLParser
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class MenuParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.groups = []
        self.links = []
        self.heading_ids = []
        self.details = []
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get('role') == 'group' and 'kh-track-group' in a.get('class', '').split():
            self.groups.append(a.get('aria-labelledby'))
        if tag == 'h2' and a.get('id'):
            self.heading_ids.append(a['id'])
        if tag == 'a' and 'kh-track-tile' in a.get('class', '').split():
            self.links.append(a.get('href'))
        if tag == 'details':
            self.details.append(a)
        if tag == 'script':
            self.scripts.append(a.get('src'))


class TrackingMenuTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = (ROOT / 'tracking.html').read_text(encoding='utf-8')
        cls.menu = MenuParser()
        cls.menu.feed(cls.source)

    def test_nutrition_before_optional_health(self):
        self.assertEqual(self.menu.groups, ['trackingNutrition', 'trackingHealth'])
        self.assertTrue(set(self.menu.groups).issubset(self.menu.heading_ids))
        self.assertEqual(self.menu.links, [
            'history.html', 'index.html#waterCard', 'blood-pressure.html', 'period-tracker.html'
        ])

    def test_privacy_warning_stays_available(self):
        self.assertTrue(any(a.get('id') == 'trackingPrivacy' and 'open' not in a
                            for a in self.menu.details))
        for phrase in ('Sağlık verileri sunucuya gönderilmez.',
                       'kayıtları silebilir', 'PDF dosyalarını güvenli sakla.'):
            self.assertIn(phrase, self.source)

    def test_no_new_storage_network_or_health_logic(self):
        self.assertEqual(self.menu.scripts, ['kalori-nav.js', None])
        for forbidden in ('localStorage', 'sessionStorage', 'fetch(', 'XMLHttpRequest',
                          'KaloriHealth', 'KaloriJournal', 'https://'):
            self.assertNotIn(forbidden, self.source)

    def test_accessible_direct_links_no_external_targets(self):
        self.assertEqual(len(set(self.menu.links)), len(self.menu.links))
        for href in self.menu.links:
            self.assertRegex(href, r'^[a-z-]+\.html(?:#[a-zA-Z]+)?$')
        self.assertIn('lang="tr"', self.source)
        self.assertIn('viewport-fit=cover', self.source)


if __name__ == '__main__':
    unittest.main(verbosity=2)
