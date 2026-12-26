"""Keep the published download consistent with its reviewable HTML source."""
from pathlib import Path
from unittest import TestCase
from zipfile import ZipFile
from html.parser import HTMLParser


class Policy(HTMLParser):
    def __init__(self):
        super().__init__()
        self.external = []
        self.policy = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'meta' and attrs.get('http-equiv') == 'Content-Security-Policy':
            self.policy = attrs.get('content')
        for k in ('src', 'href', 'action', 'srcset', 'data', 'poster'):
            if k in attrs:
                self.external.append((tag, k, attrs[k]))


class OfflineShopify(TestCase):
    root = Path(__file__).resolve().parent / 'examples' / 'order-variance'

    def test_download(self):
        source = self.root / 'shopify-local.html'
        with ZipFile(self.root / 'HWC-Shopify-Order-Review.zip') as archive:
            self.assertEqual(archive.namelist(), [source.name])
            self.assertEqual(archive.read(source.name), source.read_bytes())

    def test_resources(self):
        html = (self.root / 'shopify-local.html').read_text(encoding='utf-8')
        policy = Policy()
        policy.feed(html)
        self.assertEqual(policy.external, [
            ('a', 'href', 'https://hunterrosskonopasek-crypto.github.io/'
             'catalog-change-review/whole-store-check.html')])
        for directive in ('default-src', 'connect-src', 'form-action', 'base-uri'):
            self.assertIn(directive + " 'none'", policy.policy)
