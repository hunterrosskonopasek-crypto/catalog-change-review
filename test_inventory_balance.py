import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest

import inventory_balance as check


HEADER = "Part ID,Location,Unit,On hand\n"
BASE = '00017,"A, North",each,00012.00\n'


class InventoryBalance(unittest.TestCase):
    def test_two_stockroom_example(self):
        files = Path(__file__).resolve().parent / "examples" / "inventory-balance"
        before = check.snapshot(files / "before.csv", "before")
        bad = check.compare(before, check.snapshot(files / "after.csv", "after"))
        self.assertEqual(bad["summary"]["findings"], 5)
        self.assertEqual(bad["summary"]["offset_units"], 1)
        self.assertEqual(bad["by_unit"], {"EA": {"before": "109", "after": "109",
                                                "gains": "8", "losses": "8", "net": "0"}})
        good = check.compare(before, check.snapshot(files / "corrected.csv", "corrected"))
        self.assertEqual(good["findings"], [])
        self.assertEqual(good["summary"]["unchanged"], 7)

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.a, self.b, self.out = [self.root / name for name in
                                    ("private-a.csv", "private-b.csv", "private.json")]

    def run_pair(self, before, after, status, report=True):
        for path, data in [(self.a, before), (self.b, after)]:
            path.write_bytes(data if isinstance(data, bytes) else data.encode())
        stdout, stderr = io.StringIO(), io.StringIO()
        args = [str(self.a), str(self.b)]
        if report:
            args += ["--report", str(self.out)]
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            code = check.main(args)
        self.assertEqual(code, status, stderr.getvalue())
        self.assertNotIn("private", stdout.getvalue() + stderr.getvalue())
        self.assertNotIn("00017", stdout.getvalue() + stderr.getvalue())
        if code == 2:
            self.assertEqual(stdout.getvalue(), "")
            self.assertTrue(stderr.getvalue())
            return
        self.assertEqual(stderr.getvalue(), "")
        counts = json.loads(stdout.getvalue())
        self.assertTrue(all(type(x) is int for x in counts.values()))
        self.assertEqual(counts["matched_keys"] + counts["missing"], counts["before_rows"])
        self.assertEqual(counts["matched_keys"] + counts["extra"], counts["after_rows"])
        if not report:
            self.assertFalse(self.out.exists())
            return counts
        review = json.loads(self.out.read_bytes())
        self.assertEqual(counts, review["summary"])
        self.assertEqual(counts["findings"], len(review["findings"]))
        return review

    def test_csv_bom_header_order_row_order_and_numeric_format(self):
        before = HEADER + BASE + '00017,"Bay ""B""",each,-1\n'
        after = '\ufeffOn hand,Unit,Part ID,Location\r\n-1.000000,each,00017,"Bay ""B"""\r\n+12,each,00017,"A, North"'
        c = self.run_pair(before, after, 0, report=False)
        self.assertEqual((c["unchanged"], c["findings"]), (2, 0))

    def test_offset_stock_still_requires_review(self):
        r = self.run_pair(HEADER + "001,A,each,7\n001,B,each,3",
                          HEADER + "001,B,each,5\n001,A,each,5", 1)
        self.assertEqual(r["summary"]["offset_units"], 1)
        self.assertEqual(r["by_unit"]["each"],
                         dict(before="10", after="10", gains="2", losses="2", net="0"))
        self.assertEqual([f["delta"] for f in r["findings"]], ["-2", "2"])
        self.assertEqual(r["findings"][0]["after"]["record"], 3)

    def test_no_cross_unit_offsets(self):
        r = self.run_pair(HEADER + "A,L,kg,1\nB,L,lb,4", HEADER + "A,L,kg,2\nB,L,lb,3", 1)
        self.assertEqual(r["summary"]["offset_units"], 0)
        self.assertEqual(r["by_unit"]["kg"]["net"], "1")
        self.assertEqual(r["by_unit"]["lb"]["net"], "-1")

    def test_unit_changes_and_missing_keys_cannot_inflate_totals(self):
        r = self.run_pair(HEADER + BASE + "Q,North,pair,5\nCase,A,kg,8",
                          HEADER + '17,"A, North",each,12\nQ,North,each,10\nCase,a,kg,8', 1)
        self.assertEqual(r["by_unit"], {})
        self.assertTrue(all(x["delta"] is None for x in r["findings"]))
        self.assertEqual([r["summary"][x] for x in
                          ("missing", "extra", "unit_changed", "increased", "decreased")],
                         [2, 2, 1, 0, 0])
        self.assertEqual(r["findings"][0]["part"], "00017")

    def test_precision_and_negative_quantity(self):
        prefix = "9" * 38
        r = self.run_pair(HEADER + f"A,X,m,{prefix}.900001\nB,Y,m,-0.2",
                          HEADER + f"A,X,m,{prefix}.900002\nB,Y,m,-0.200003", 1)
        self.assertEqual(r["by_unit"]["m"]["net"], "-0.000002")
        self.assertEqual(r["by_unit"]["m"]["before"], prefix + ".700001")
        self.assertEqual([x["delta"] for x in r["findings"]], ["0.000001", "-0.000003"])

    def test_reject_repeated_part_location_even_if_unit_differs(self):
        for duplicate in [BASE, '00017,"A, North",pair,2\n']:
            self.run_pair(HEADER + BASE, HEADER + BASE + duplicate, 2)
            self.assertFalse(self.out.exists())

    def test_reject_incomplete_or_malformed_files(self):
        for data in ["", HEADER, HEADER + BASE + "\n", b"\xff", HEADER + "a,b,c",
                     HEADER + 'A,B,"kg,2', HEADER + 'A,B,k"g,2', HEADER + 'A,B,"kg"x,2',
                     HEADER + 'A,"B\nC",kg,2', HEADER + "A,B,kg,1,2",
                     HEADER.replace("Unit", "Location") + BASE, HEADER.lower() + BASE,
                     HEADER + ",A,kg,1", HEADER + "A,,kg,1", HEADER + "A,B,,1",
                     HEADER + " A,B,kg,1", HEADER + "A,B,kg ,1", HEADER + "A,B\x00,kg,1"]:
            with self.subTest(data=data):
                self.run_pair(data, HEADER + BASE, 2)
                self.assertFalse(self.out.exists())

    def test_invalid_quantities_never_round(self):
        for qty in ["", "NaN", "1e5", "0.0000001", "5.0000000", "1,000", ".25",
                    "2.", " 8", "12-", "9" * 39, "=1+1"]:
            with self.subTest(qty=qty):
                self.run_pair(HEADER + BASE, HEADER + f'A,B,kg,"{qty}"', 2)
                self.assertFalse(self.out.exists())

    def test_formula_prefixes_rejected_in_labels(self):
        for row in ["=X,A,kg,2", "A,+X,kg,2", "A,B,@X,2", "A,B,-X,2"]:
            self.run_pair(HEADER + row, HEADER + BASE, 2)
            self.assertFalse(self.out.exists())

    def test_exclusive_creation_preserves_prior_report(self):
        self.out.write_bytes(b"unchanged")
        self.run_pair(HEADER + BASE, HEADER + BASE, 2)
        self.assertEqual(self.out.read_bytes(), b"unchanged")

    def test_default_output_omits_identifiers_locations_and_values(self):
        only = self.run_pair(HEADER + BASE, HEADER + BASE.replace("00012.00", "13337.999999"),
                             1, report=False)
        self.assertEqual(only["increased"], 1)
        self.assertNotIn("13337", json.dumps(only))


if __name__ == "__main__":
    unittest.main()
