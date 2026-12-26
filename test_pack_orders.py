"""Keep the self-contained offline version intact and standalone."""
from pathlib import Path
from unittest import TestCase
from zipfile import ZipFile


class PackOrders(TestCase):
    def test_local_file(self):
        folder = Path(__file__).parent / 'examples' / 'pack-orders'
        data = (folder / 'pack-orders.html').read_bytes()
        with ZipFile(folder / 'HWC-Pack-Orders.zip') as bundle:
            self.assertEqual(bundle.namelist(), ['pack-orders.html'])
            self.assertEqual(data, bundle.read('pack-orders.html'))
        for segment in (b"connect-src 'none'", b"form-action 'none'", b"base-uri 'none'",
                        b"function match(catalog,orders)", b"function priceContext(report)"):
            self.assertIn(segment, data)
        for item in (b' src=', b'fetch(', b'XMLHttpRequest', b'sendBeacon(', b'localStorage'):
            self.assertNotIn(item, data)
