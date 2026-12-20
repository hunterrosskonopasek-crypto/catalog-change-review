"""Fictional tests for the offline item and case review."""
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch
import io
import json
import tempfile
import unittest

import case_codes as cc

DEMO = Path(__file__).resolve().parent / "examples" / "case-codes"
HEADER = "sku,item_gtin,case_gtin,units_per_case\n"
A = "private-A,290100000011,12901000000104,6\n"
B = "private-B,290100000028,12901000000203,12\n"


class CaseCodes(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "private-file.csv"
        self.fix = self.path.with_name("private-correction.csv")

    def run_cli(self, *args):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = cc.main(list(map(str, args)))
        for hidden in ("private", "2901000000", "Traceback", "Clip-"):
            self.assertNotIn(hidden, out.getvalue() + err.getvalue())
        self.assertFalse((out if code == 2 else err).getvalue())
        return code, json.loads((err if code == 2 else out).getvalue())

    def write(self, rows, path=None):
        (path or self.path).write_bytes((HEADER + rows).encode())

    def test_worked_example_and_correction(self):
        original = DEMO / "incoming.csv"
        self.assertEqual(self.run_cli(original)[0], 1)
        code, result = self.run_cli(original, "--corrected", DEMO / "corrected.csv")
        self.assertEqual(code, 0)
        self.assertEqual(result["original"]["review"], [
            {"record": n, "reasons": ["item_and_case_share_code"]} for n in (1, 2)])
        self.assertEqual(result["corrected"], {"records": 3, "held": 0, "review": []})

    def test_valid_new_code_on_unflagged_record(self):
        code, result = self.run_cli(DEMO / "incoming.csv", "--corrected", DEMO / "unexpected-change.csv")
        self.assertEqual(code, 1)
        self.assertEqual(result["corrected"]["review"], [
            {"record": 3, "reasons": ["changed_unflagged_record"]}])

    def test_length_character_padding_and_arithmetic(self):
        for raw in ("96385074", "036000291452", "0036000291452", "00036000291452", "12901000000104"):
            self.assertEqual(cc.comparison_key(raw), raw.zfill(14))
        for raw in ("", "00000000", "00000000000000", "３６０００２９１４５２", "036000291453",
                    "36000291452", " 036000291452", "96385074 ", "96385074\n", "1.29010E+13"):
            self.assertIsNone(cc.comparison_key(raw))

    def test_reordered_columns_and_rows_preserve_identity(self):
        self.write(A + B)
        self.fix.write_bytes(("\ufeffcase_gtin,sku,units_per_case,item_gtin\r\n"
                              '12901000000203,"private-B",12,290100000028\r\n'
                              "12901000000104,private-A,6,290100000011").encode())
        self.assertEqual(self.run_cli(self.path, "--corrected", self.fix)[0], 0)

    def test_identical_case_contents_with_aliases(self):
        self.write(A + A.replace("private-A", '"private,B"').replace("290100000011", "00290100000011"))
        self.assertEqual(self.run_cli(self.path)[0], 0)

    def test_case_reused_with_different_item_or_count(self):
        for alt in (A.replace(",6", ",24"), A.replace("290100000011", "290100000028")):
            self.write(A + alt.replace("private-A", "private-B"))
            code, result = self.run_cli(self.path)
            self.assertEqual(code, 1)
            self.assertEqual(result["original"]["review"], [
                {"record": n, "reasons": ["conflicting_case_contents"]} for n in (1, 2)])

    def test_case_is_own_item_and_bad_count(self):
        for qty in ("0", "1", "-6", " 6", "06", "1.5", "1e3", "1000000", ""):
            self.write("private,290100000011,00290100000011," + qty)
            self.assertEqual(self.run_cli(self.path)[1]["original"]["review"][0]["reasons"],
                             ["case_quantity", "item_and_case_share_code"])

    def test_invalid_barcodes_are_held_and_never_echoed(self):
        self.write("private,secret,00000000,12\n")
        self.assertEqual(self.run_cli(self.path)[1]["original"]["review"][0]["reasons"],
                         ["case_format", "item_format"])

    def test_missing_or_changed_keys_are_incomplete(self):
        self.write(A + B)
        for rows in (A, B + A.replace("private-A", "private-C"), A + A):
            self.write(rows, self.fix)
            self.assertEqual(self.run_cli(self.path, "--corrected", self.fix)[0], 2)

    def test_malformed_or_missing_files(self):
        self.assertEqual(self.run_cli(self.path)[0], 2)
        for text in ("", HEADER, HEADER + A + "\n", HEADER + A + A, HEADER + "x,y,z\n",
                     HEADER + A.replace("private-A", ""), HEADER + A.replace("private", " private"),
                     HEADER + A.replace("private", 'pri"vate'), HEADER + A.replace("private", '"a\nb"'),
                     HEADER + A + 'a,b,c,"open', HEADER + A + "a,b,c,d,e",
                     HEADER.replace("case_gtin", "item_gtin") + A, HEADER + A.replace("p", "\0")):
            self.path.write_bytes(text.encode())
            self.assertEqual(self.run_cli(self.path)[0], 2)
        self.path.write_bytes(b"\xff")
        self.assertEqual(self.run_cli(self.path)[0], 2)

    def test_argument_errors_are_private_and_ambiguous_corrections_fail(self):
        self.write(A)
        self.write(A.replace("12901000000104", "00290100000011"), self.fix)
        for args in ((self.path, "--correctd", self.fix), (self.path, self.fix),
                     (self.path, "--corrected", self.fix, "--corrected", self.path),
                     (self.path, "--corrected"), ()):
            self.assertEqual(self.run_cli(*args)[0], 2)

    def test_limits_hold_whole_file(self):
        self.write(A + B)
        for name, value in (("MAX_LINE", 16), ("MAX_ROWS", 1), ("MAX_BYTES", 100)):
            with patch.object(cc, name, value):
                self.assertEqual(self.run_cli(self.path)[0], 2)


if __name__ == "__main__":
    unittest.main()
