"""Exercise the local revision command through its public interface."""
import csv
import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent / 'listing-copy'
HEADER = 'sku,pack_qty,description\r\n'
A = '00041,4,"Private bowl, set of 6"\r\n'
B = 'GL-12,12,Clear tumblers 12-pack\r\n'


@unittest.skipUnless(shutil.which('node'), 'Node not installed')
class Revision(unittest.TestCase):
    def invoke(self, *args):
        result = subprocess.run(['node', str(HERE / 'recheck.cjs'), *args],
                                capture_output=True, timeout=15)
        combined = result.stdout + result.stderr
        for private in [b'00041', b'Private bowl', b'GL-12', b'private-test', b'Original draft']:
            self.assertNotIn(private, combined)
        return result.returncode, result.stdout

    def check_pair(self, first, second, code, report=False):
        with tempfile.TemporaryDirectory() as tmp:
            files = [Path(tmp) / ('private-test%d.csv' % i) for i in range(2)]
            for path, data in zip(files, (first, second)):
                path.write_bytes(data if isinstance(data, bytes) else (HEADER + data).encode())
            got, buf = self.invoke(*(['--report'] if report else []), *files)
            self.assertEqual(got, code)
            if code == 2:
                self.assertEqual(buf, b'')
                return
            if report:
                return list(csv.DictReader(io.StringIO(buf.decode('ascii'))))
            return json.loads(buf)

    def test_fictional_revision(self):
        code, out = self.invoke(HERE / 'example.csv', HERE / 'revised.csv')
        self.assertEqual(code, 0)
        obj = json.loads(out)
        self.assertEqual((obj['now_matching'], obj['still_matching'], obj['review']), (3, 1, 0))

    def test_reordered_position_references(self):
        result = self.check_pair(A+B, B+A.replace('of 6','of 4'), 0, True)
        self.assertEqual([(r['original_row'],r['revised_row'],r['review_status']) for r in result],
                         [('1','2','now_matching'), ('2','1','still_matching')])

    def test_new_count_cannot_override_reference(self):
        self.assertEqual(self.check_pair(A, A.replace(',4,',',6,'), 1)['reference_changed'], 1)
        result = self.check_pair(B, B.replace('12','10').replace('GL-10','GL-12'), 1, True)
        self.assertEqual(result[0]['review_status'], 'reference_changed')

    def test_deleting_a_discrepancy_cannot_pass(self):
        self.assertEqual(self.check_pair(A+B, B, 1)['removed'], 1)
        out = self.check_pair(B, A+B, 1, True)
        self.assertEqual((out[-1]['original_row'], out[-1]['review_status']), ('','added'))

    def test_exact_identifiers(self):
        for old, new in [(A, A.replace('00041','41')), (B, B.lower())]:
            obj = self.check_pair(old,new,1)
            self.assertEqual((obj['added'],obj['removed'],obj['review']), (1,1,2))

    def test_collisions_and_invalid_exports(self):
        for bad in (A+A, B+B.lower(), 'bad', b'\xff', b'x' * 262145, '', A.replace(',4,',',04,')):
            self.check_pair(bad, B, 2)
            self.check_pair(B, bad, 2)

    def test_missing_ambiguous_and_regressed(self):
        for value in ('Original draft', 'set of 6 or 12', 'set of 7'):
            obj = self.check_pair(A+B, A+'GL-12,12,'+value+'\n', 1)
            self.assertEqual((obj['regressed'], obj['unresolved'], obj['review']), (1,1,2))

    def test_same_source_and_bad_arguments(self):
        file = HERE / 'revised.csv'
        for pair in [(file,file), (file,), (file,HERE), ('--other',file,file), (file,HERE/'private-test')]:
            self.assertEqual(self.invoke(*pair), (2, b''))
