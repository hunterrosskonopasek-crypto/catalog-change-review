"""Dealer feed checks. All examples are fictional."""
from contextlib import redirect_stderr, redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest

import lot_pack as lp


class LotPackTests(unittest.TestCase):
    def run_check(self, *paths):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            status = lp.main(list(map(str, paths)))
        self.assertNotIn("secret", out.getvalue() + err.getvalue())
        if status == 2:
            self.assertEqual(out.getvalue(), "")
            self.assertTrue(err.getvalue())
            return status, {}
        self.assertEqual(err.getvalue(), "")
        return status, json.loads(out.getvalue())

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.stock = Path(tmp.name) / "secret-stock.csv"
        self.routes = Path(tmp.name) / "secret-routes.csv"
        self.stock.write_bytes(b"sku,lot,cases,actual_each\nsecret,01,2,6\nsecret,1,2,8\n")
        self.header = b"sku,lot,offer,promised_each\n"

    def result(self, rows):
        self.routes.write_bytes(self.header + rows)
        status, data = self.run_check(self.stock, self.routes)
        self.assertNotEqual(status, 2)
        self.assertEqual(bool(status), bool(data["proposed"]["findings"]))
        return data["proposed"]

    def test_public_correction(self):
        base = Path(__file__).parent / "examples" / "lot-pack"
        original = (base / "stock.csv", base / "proposed.csv")
        self.assertEqual(self.run_check(*original)[0], 1)
        status, result = self.run_check(*original, "--corrected", base / "corrected.csv")
        self.assertEqual(status, 0)
        self.assertEqual(result["proposed"]["short_pieces"], 28)
        self.assertEqual(result["corrected"]["matched_cases"], 23)
        self.assertEqual(result["corrected"]["findings"], [])
        self.assertEqual(self.run_check(*original, "--corrected", original[1])[0], 1)
        self.assertEqual(self.run_check(*original, "--corrected", self.routes)[0], 2)

    def test_aggregates_cannot_cancel(self):
        r = self.result(b"secret,1,B,7\nsecret,01,A,7\n")
        self.assertEqual((r["short_pieces"], r["over_pieces"]), (2, 2))
        self.assertEqual(r["findings"][0]["route_record"], 2)

    def test_matching_lots_with_conflicting_offer(self):
        r = self.result(b"secret,01,A,6\nsecret,1,A,8\n")
        self.assertEqual([f["reason"] for f in r["findings"]], ["mixed_packs", "conflicting_promises"])
        self.assertEqual(r["short_pieces"] + r["over_pieces"], 0)

    def test_missing_and_extra(self):
        r = self.result(b"secret,01,A,6\nSECRET,1,A,8\n")
        self.assertFalse(r["all_lots_matched"])
        self.assertEqual({f["reason"] for f in r["findings"]}, {"missing_route", "unknown_lot", "multiple_skus", "conflicting_promises"})
        self.assertEqual(r["matched_cases"], 2)

    def test_shared_offer_only_if_consistent(self):
        self.stock.write_bytes(b"sku,lot,cases,actual_each\nsecret,01,2,8\nsecret,1,2,8\n")
        r = self.result(b"secret,01,A,8\nsecret,1,A,8\n")
        self.assertEqual(r["status"], "consistent")

    def test_bom_headers_and_leading_zeros(self):
        self.routes.write_bytes(b"\xef\xbb\xbfpromised_each,lot,offer,sku\n8,1,B,secret\n6,01,A,secret\n")
        self.assertEqual(self.run_check(self.stock, self.routes)[0], 0)

    def test_bad_inputs(self):
        row = b"secret,01,A,6\n"
        for text in (self.header, self.header+row+row, b"sku,sku,lot,offer\n"+row,
                     self.header+b"secret,1,x,5,\n", self.header+b'\xff', self.header+b'"test\n',
                     self.header+b"secret,1,,1\n", self.header+b"secret, 1,A,8\n",
                     self.header+b"secret,1,A,0\n", self.header+b"secret,1,A,1.5\n",
                     self.header+b"secret,1,A,1000000000\n", b"X"*(lp.LIMIT+1)):
            self.routes.write_bytes(text)
            self.assertEqual(self.run_check(self.stock, self.routes)[0], 2)
        self.routes.write_bytes(self.header+row)
        for value in (b"0",b"-1",b" 5",b"1e2",b"1.5",b"",b"0005"):
            self.stock.write_bytes(b"sku,lot,cases,actual_each\nsecret,01,"+value+b",6\n")
            self.assertEqual(self.run_check(self.stock, self.routes)[0], 2)

    def test_row_limit(self):
        for n, status in [(5000,0),(5001,2)]:
            self.stock.write_text("sku,lot,cases,actual_each\n"+"".join(f"secret,{i},1,6\n" for i in range(n)))
            self.routes.write_text(self.header.decode()+"".join(f"secret,{i},A,6\n" for i in range(n)))
            self.assertEqual(self.run_check(self.stock,self.routes)[0],status)
