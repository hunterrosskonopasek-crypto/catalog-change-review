"""Black-box tests for the optional local Node command."""
import json
from pathlib import Path
import shutil
import subprocess
import unittest

HERE = Path(__file__).resolve().parent / 'listing-copy'


@unittest.skipUnless(shutil.which('node'), 'Node not installed')
class PackCheck(unittest.TestCase):
    def invoke(self, data, *args):
        return subprocess.run(['node', str(HERE / 'check.cjs'), *args], input=data,
                              capture_output=True, timeout=10, check=False)

    def test_examples(self):
        p = self.invoke((HERE / 'example.csv').read_bytes(), '--json')
        self.assertEqual(p.returncode, 1)
        self.assertEqual(json.loads(p.stdout), dict(total=4, match=1, conflict=1, missing=1, ambiguous=1, review=3))
        q = self.invoke((HERE / 'revised.csv').read_bytes(), '--json')
        self.assertEqual(q.returncode, 0)
        self.assertEqual(json.loads(q.stdout)['match'], 4)

    def test_private_and_report(self):
        data = b'sku,pack_qty,description\nBOWL-24,1,"24 cm stoneware bowl, set of 4."\n'
        for args in [(), ('--json',), ('--report',)]:
            p = self.invoke(data, *args)
            self.assertEqual(p.returncode, 1)
            self.assertNotIn(b'BOWL-24', p.stdout + p.stderr)
            self.assertNotIn(b'stoneware', p.stdout + p.stderr)
        self.assertEqual(p.stdout.splitlines()[1], b'1,1,4,conflict')

    def test_invalid_input(self):
        for data in [b'',b'\xff',b'x'*262145,b'sku,pack_qty,description\nX,1.0,pack of 1',
                     b'sku,pack_qty,description\nX,1,pack of 1\nX,2,pack of 2']:
            p = self.invoke(data)
            self.assertEqual((p.returncode, p.stdout), (2, b''))
            self.assertNotIn(b'pack of', p.stderr)
        self.assertEqual(self.invoke(b'xxx', '--unrecognized').returncode, 2)
