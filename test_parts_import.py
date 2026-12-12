"""Local tests using fictional parts only."""
import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest

from examples.parts_import.check import main, review


class PartsTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.base = self.write("base", "007,B,1,12\n7,A,0,0\n")

    def write(self, name, rows):
        f = self.root / (name + ".csv")
        f.write_text("part,bin,minimum,maximum\n" + rows, encoding="utf-8-sig")
        return f

    def test_fictional_triplet_and_exit_codes(self):
        d = Path(__file__).parent / "examples" / "parts_import"
        files = [str(d / (x + ".csv")) for x in ("approved", "staged", "corrected")]
        for paths, exit_code in ((files[:2], 1), (files, 0)):
            stream = io.StringIO()
            with contextlib.redirect_stdout(stream):
                self.assertEqual(main(paths), exit_code)
            data = json.loads(stream.getvalue())
            self.assertCountEqual([r["issue"] for r in data["staged"]],
                                  ["missing_from_export", "new_part", "changed", "minimum_above_maximum"])
            self.assertNotIn("00073", stream.getvalue())
            self.assertNotIn("B-4", stream.getvalue())
            if not exit_code:
                self.assertEqual(data["corrected"], [])

    def test_two_parts_can_differ_only_by_padding(self):
        new = self.write("reordered", "7,A,0,0\n007,B,1,12\n")
        self.assertEqual(review(self.base, new)["staged"], [])
        bad = self.write("collision", "7,A,0,0\n7,B,1,12\n")
        self.assertCountEqual([r["issue"] for r in review(self.base, bad)["staged"]],
                              ["missing_from_export", "duplicate_part"])

    def test_recheck_catches_a_new_bin_change(self):
        first = self.write("first", "7,A,0,0\n")
        second = self.write("second", "7,Y,0,0\n007,B,1,12\n")
        result = review(self.base, first, second)
        self.assertEqual(result["decision"], "review")
        self.assertEqual(result["corrected"], [{"issue": "changed", "source_row": 2,
                                               "rows": [1], "fields": ["bin"]}])

    def test_same_invalid_limit_in_both_is_still_blocked(self):
        for v in ("9,2", "1,", "2.0,3", "-1,3", "3,2e4", "1, 2", "10,009"):
            source = self.write("original", "X,Q," + v + "\n")
            test = self.write("copy", "X,Q," + v + "\n")
            self.assertEqual(review(source, test)["decision"], "review_source")

    def test_missing_and_ambiguous_keys(self):
        for row in (",B,1,1", "7,B,1,1\n7,B,1,1", " 7,B,1,2", "7,,0,2"):
            self.assertEqual(review(self.write("bad", row), self.base)["decision"], "review_source")

    def test_unusable_input_never_passes(self):
        for path in (self.base, self.root / "unknown", self.write("empty", ""),
                     self.write("ragged", "7,B,0"), self.write("unclosed", '7,"B,1,2')):
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(main([str(self.base), str(path)]), 2)
