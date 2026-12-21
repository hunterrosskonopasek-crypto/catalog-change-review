import contextlib
import csv
import io
import json
import tempfile
import unittest
from pathlib import Path

from sku_roundtrip import compare, main
from staging_check import COLUMNS

EXAMPLE = Path(__file__).parent / 'examples' / 'erp-pack-staging' / 'sku-text'


class TestSKUText(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)

    def fixture(self, name, values):
        f = self.base / name
        with f.open('w', encoding='utf-8-sig', newline='') as stream:
            writer = csv.writer(stream)
            writer.writerow(COLUMNS)
            for ref, value in values:
                writer.writerow([value, 'CS', 'EA', '6', '1.10', ref, '2026-11-04'])
        return f

    def run_check(self, original, returned, status):
        output, errors = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(errors):
            self.assertEqual(main([str(original), str(returned)]), status)
        combined = output.getvalue() + errors.getvalue()
        for token in ['private', 'LINE-', '0017', '123456789012345', 'B27', str(self.base)]:
            self.assertNotIn(token, combined)
        if status == 2:
            self.assertEqual(output.getvalue(), '')
            self.assertIn('Cannot compare', errors.getvalue())
        else:
            self.assertFalse(errors.getvalue())
            return json.loads(output.getvalue())

    def test_worked_example_and_repair(self):
        original = EXAMPLE / 'original.csv'
        result = self.run_check(original, EXAMPLE / 'returned.csv', 1)
        self.assertEqual(result['totals'], dict(unchanged=3, fewer_leading_zeros=1, different_text=2,
                                                missing_reference=0, added_reference=0))
        self.assertEqual([(r['original_record'],r['returned_record']) for r in result['details']],
                         [(1,2),(3,3),(4,4)])
        self.assertEqual(self.run_check(original,EXAMPLE / 'corrected.csv',0)['totals']['unchanged'],6)

    def test_reordering_and_same_sku_are_allowed_but_swaps_fail(self):
        items=[('a','private\ncode'),('b','B27'),('c','B27')]
        a=self.fixture('a',items)
        self.run_check(a,self.fixture('b',reversed(items)),0)
        result=self.run_check(a,self.fixture('b',[('a','B27'),('b','private\ncode'),('c','B27')]),1)
        self.assertEqual(result['totals']['different_text'],2)

    def test_new_or_missing_references_are_never_inferred(self):
        result=compare(self.fixture('a',[('a','01'),('b','1')]),
                       self.fixture('b',[('a','1'),('B','1')]))
        for name in ('fewer_leading_zeros','missing_reference','added_reference'):
            self.assertEqual(result['totals'][name],1)

    def test_blank_duplicate_header_and_invalid_files(self):
        a=EXAMPLE / 'original.csv'
        for values in [[], [('a','')], [('b',' ')], [('','private')], [(' b','x')],
                       [('a','x'),('a','y')]]:
            self.run_check(a,self.fixture('private',values),2)
        bad=self.base/'private'
        for data in [b'other,header\na,b',b'\xff',b'\x00',(','.join(COLUMNS)+'\nx').encode()]:
            bad.write_bytes(data)
            self.run_check(bad,a,2)
        self.run_check(a,self.base/'private-missing',2)

    def test_zeros_case_spaces_and_long_codes_are_exact(self):
        a=['00','010','01','ABC','A ','12345678901234567','2E+5']
        b=['0','0010','1','abc','A','12345678901234560','200000']
        f=lambda key, values:self.fixture(key,enumerate(values))
        r=self.run_check(f('a',a),f('b',b),1)
        self.assertEqual(r['totals']['fewer_leading_zeros'],2)
        self.assertEqual(r['totals']['different_text'],5)

    def test_counts_continue_beyond_detail_limit(self):
        r=self.run_check(self.fixture('a',enumerate(['0017']*60)),
                         self.fixture('b',enumerate(['17']*60)),1)
        self.assertEqual((r['totals']['fewer_leading_zeros'],len(r['details']),r['omitted']),(60,50,10))
