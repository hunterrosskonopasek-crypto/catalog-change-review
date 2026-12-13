"""Verify that the public offline download matches the reviewed file exactly."""
import base64
import hashlib
import unittest
import zipfile
from pathlib import Path

FILES = Path(__file__).parent / 'free-tools' / '25-sku-diagnostic'
HTML = FILES / 'HWC-Free-25-SKU-Diagnostic.html'


class OfflineDiagnostic(unittest.TestCase):
    def test_public_package(self):
        with zipfile.ZipFile(HTML.with_suffix('.zip')) as package:
            self.assertEqual(package.namelist(), [HTML.name])
            self.assertEqual(package.read(HTML.name), HTML.read_bytes())
        for item in (HTML, HTML.with_suffix('.zip')):
            self.assertIn(hashlib.sha256(item.read_bytes()).hexdigest(),
                          (FILES / 'README.md').read_text(encoding='utf-8'))

    def test_embedded_assets(self):
        text = HTML.read_text(encoding='utf-8')
        for tag in ('script', 'style'):
            self.assertEqual(text.count('<' + tag + '>'), 1)
            content = text.split('<' + tag + '>')[1].split('</' + tag + '>')[0]
            pin = base64.b64encode(hashlib.sha256(content.encode()).digest()).decode()
            self.assertIn(tag + "-src 'sha256-" + pin + "'", text)
        for rule in ("default-src 'none'", "connect-src 'none'", "form-action 'none'"):
            self.assertIn(rule, text)
        self.assertNotRegex(text, r'(?i)(?:src|href)\s*=\s*["\'](?:https?:)?//')
