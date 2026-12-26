import contextlib
import io
from pathlib import Path
import tempfile
import unittest
import order_variance as review

BASE = Path(__file__).parent / 'examples' / 'order-variance'


class OrderVariance(unittest.TestCase):
    def test_exact_terms_and_pack(self):
        r = review.compare(BASE / 'approved.csv', BASE / 'lines.csv')
        self.assertEqual((r['matched'], r['no_approval'], r['below_cents'], r['above_cents']), (2, 1, 16740, 3900))
        self.assertEqual([x['record'] for x in r['review']], [2, 4, 5])
        self.assertNotIn('0017', str(r))

    def test_totals(self):
        with tempfile.TemporaryDirectory() as folder:
            a, b = Path(folder) / 'a', Path(folder) / 'b'
            a.write_text(','.join(review.PRICE)+'\n001,3,retail,0.10\n')
            def run(line):
                b.write_text(','.join(review.ORDER)+'\n'+line)
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                    return review.main([str(a), str(b), '--fail-on-review'])
            ok='L,001,3,retail,3,0.30\n'
            self.assertEqual(run(ok),0)
            self.assertEqual(run(ok.replace('0.30','0.29')),1)
            self.assertEqual(run(ok.replace('retail','trade')),1)
            self.assertEqual(run(ok.replace('001,3','001,4')),1)
            for line in [ok+ok,ok.replace('0.30','-1'),ok.replace('0.30','0.309'),ok.replace('001,3','001,0'),'',ok+'missing']:
                self.assertEqual(run(line),2)
            a.write_text(a.read_text()+'001,3,retail,0.12\n')
            self.assertEqual(run(ok),2)
