"""Exercise only temporary, fictional catalog and line files."""
import contextlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import sku_routing as check


CAT = "sku,variant_ref\n"
LINES = "sku,quantity\n"


class SkuRoutingTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.catalog = Path(tmp.name) / "private-catalog.csv"
        self.lines = Path(tmp.name) / "private-orders.csv"

    def run_pair(self, catalog, lines, expected):
        for path, text in [(self.catalog, catalog), (self.lines, lines)]:
            path.write_bytes(text.encode("utf-8") if isinstance(text, str) else text)
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            status = check.main([str(self.catalog), str(self.lines)])
        self.assertEqual(stderr.getvalue(), "")
        self.assertNotIn("private-", stdout.getvalue())
        self.assertEqual(status, expected, stdout.getvalue()[:300])
        return json.loads(stdout.getvalue())

    def test_exact_keys_distinguish_leading_zeros_case_and_spaces(self):
        result = self.run_pair(CAT + "00017,01\n17,1\nab,a\nAB,b\nA B,c\n",
                               LINES + "00017,2\n17,1\nab,3\nAB,2\nA B,1\nAB,2\n", 0)
        self.assertEqual(result, dict(catalog_records=5, line_records=6, held_lines=0,
                                      unique_lines=6, holds={}, catalog_flags={}))
        result = self.run_pair(CAT + "17,01\nAB,v\n", LINES + "00017,1\nab,2\n", 1)
        self.assertEqual(result["holds"], {"missing_sku": [2, 3]})

    def test_primary_reasons_and_catalog_records_are_separate(self):
        result = self.run_pair(
            CAT + "a,01\nb,ref\nc,\nb,ref\na,1\nc,ok\n,missing\nd,ok\na,1\n",
            LINES + "a,1\nb,2\nc,3\n,4\nmissing,1\nd,3\na,5\n", 1)
        self.assertEqual(result["catalog_flags"], {
            "multiple_variants": [2, 6, 10], "repeated_variant": [3, 5],
            "blank_variant": [4, 7], "blank_sku": [8]})
        self.assertEqual(result["holds"], {
            "multiple_variants": [2, 8], "repeated_variant": [3],
            "blank_variant": [4], "blank_sku": [5], "missing_sku": [6]})
        self.assertEqual((result["held_lines"], result["unique_lines"]), (6, 1))

    def test_padded_keys_do_not_silently_route(self):
        result = self.run_pair(CAT + "x,1\n x,2\ny,1 \nz,1\nw ,1\nq,   \n",
                               LINES + "x,1\ny,1\nz ,1\nw,1\n ,1\nq,1\nz,1\n", 1)
        self.assertEqual(result["holds"], {"whitespace": [2, 3, 4, 5], "blank_sku": [6],
                                           "blank_variant": [7]})
        self.assertEqual(result["catalog_flags"], {"whitespace": [2, 3, 4, 6],
                                                   "blank_variant": [7]})
        self.assertEqual(result["unique_lines"], 1)

    def test_unrelated_duplicate_does_not_hold_unique_lines(self):
        result = self.run_pair(CAT + "x,m\nx,m\ny,n\n", LINES + "y,1\ny,2\n", 0)
        self.assertEqual(result["catalog_flags"], {"repeated_variant": [2, 3]})
        self.assertEqual(result["unique_lines"], 2)

    def test_bom_csv_quotes_unicode_and_logical_record_numbers(self):
        key = '"café,\r\npart ""21"""'
        result = self.run_pair("\ufeffsku,variant_ref\r\n" + key + ",id\r\n,ref\r\n",
                               "\ufeffsku,quantity\r\n" + key + ",1\r\nother,2", 1)
        self.assertEqual(result["catalog_flags"], {"blank_sku": [3]})
        self.assertEqual(result["holds"], {"missing_sku": [3]})

    def test_catalog_schema_encoding_and_csv_errors(self):
        for bad in ["", CAT, CAT + "\n", "sku,sku\nA,v\n", "variant_ref,sku\nv,A\n",
                    "sku,variant_ref,email\nA,v,private-client\n", CAT + "A,1,private-client\n",
                    CAT + "A\n", CAT + 'a"b,c\n', CAT + 'a,"b"c\n', CAT + 'a,"b\n',
                    CAT + "a,b\x00\n", CAT + "a,\ufeffb\n", CAT.encode() + b"\xff,x\n"]:
            with self.subTest(candidate=repr(bad)[:35]):
                result = self.run_pair(bad, LINES + "A,1\n", 2)
                self.assertEqual(result["source"], "catalog")
                self.assertNotIn("holds", result)

    def test_order_schema_and_late_failure_have_no_partial_results(self):
        for bad in [LINES, "sku,quantity,customer\nx,1,private-pii\n",
                    "sku,sku\nx,2\n", LINES + "x,1\n\n", LINES + "x,2\ny,3,private-pii",
                    LINES + 'x,2\ny,"3', LINES.encode() + b"x,1\n\x80,2"]:
            with self.subTest(candidate=repr(bad)[:35]):
                result = self.run_pair(CAT + "A,v\n", bad, 2)
                self.assertEqual(result["source"], "lines")
                self.assertNotIn("holds", result)

    def test_quantity_is_an_ascii_whole_count(self):
        for number in ["0", "00", "01", "1.0", "1e2", "-1", "+2", "", " 2", "2 ",
                       "١", "２", "1234567890123456789", "NaN", "1_000"]:
            with self.subTest(quantity=number):
                result = self.run_pair(CAT + "A,v\n", LINES + "A,1\nA," + number, 2)
                self.assertEqual(result, dict(source="lines", error="invalid_quantity", record=3))
        self.run_pair(CAT + "A,v\n", LINES + "A,999999999999999999\n", 0)

    def test_cli_never_emits_source_values_or_file_names(self):
        self.run_pair(CAT + "private-aa,private-v\nprivate-aa,private-v\n",
                      LINES + "private-aa,891247\nprivate-no-match,2\n", 1)
        cli = [sys.executable, "-B", str(Path(check.__file__).resolve())]
        for args, code in [([self.catalog, self.lines], 1), ([self.catalog], 2),
                           ([self.lines.parent / "private-not-found", self.lines], 2)]:
            run = subprocess.run(cli + args, capture_output=True, text=True)
            self.assertEqual(run.returncode, code)
            self.assertEqual(run.stderr, "")
            self.assertNotIn("891247", run.stdout)
            self.assertNotIn("private-", run.stdout)
            self.assertIsInstance(json.loads(run.stdout), dict)
        self.assertIn("ordering unit", subprocess.check_output(cli + ["--help"], text=True))

    def test_large_group_has_no_line_by_catalog_expansion(self):
        n = 5000
        result = self.run_pair(CAT + "A,a\n" * n, LINES + "A,1\n" * n, 1)
        self.assertEqual(result["held_lines"], n)
        self.assertEqual(result["holds"]["repeated_variant"], list(range(2, n + 2)))
        self.assertEqual(result["catalog_flags"], result["holds"])


if __name__ == "__main__":
    unittest.main()
