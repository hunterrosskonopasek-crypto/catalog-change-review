import csv
import io
import json
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
import tempfile
import unittest

import pack_pair as pair

EXAMPLE = Path(__file__).resolve().parent / "examples" / "pack-pair"


def data(a, b):
    value = io.StringIO(newline="")
    csv.writer(value).writerows([pair.HEADER, a, b])
    return value.getvalue().encode("utf-8-sig")


class PairTest(unittest.TestCase):
    def test_sample_and_recheck(self):
        actual = pair.check((EXAMPLE / "export.csv").read_bytes())
        self.assertEqual((actual["small_packs"], actual["large_packs"], actual["pieces"]), (5, 3, 30))
        self.assertEqual((actual["difference_cents"], actual["ceiling_cents"]), (1800, 4000))
        self.assertEqual(actual["flags"], ["higher_unit_price", "same_or_lower_weight"])
        self.assertEqual(pair.check((EXAMPLE / "rechecked.csv").read_bytes())["flags"], [])

    def test_one_cent_boundary(self):
        for price, diff in [("40.01", 3), ("40.00", 0), ("39.99", -3)]:
            result = pair.check(data(["A", "s", 6, 24, "0.001"], ["A", "L", 10, price, "0.002"]))
            self.assertEqual(result["difference_cents"], diff)
            self.assertEqual(result["flags"], ["higher_unit_price"] if diff > 0 else [])

    def test_fractional_ceiling_with_quoted_labels(self):
        small = ['Blue, 3"', "s", 3, "1.01", 100]
        big = ['Blue, 3"', "L", 5, "1.69", 195]
        actual = pair.check(data(small, big))
        self.assertEqual(actual["ceiling_cents"], 168)
        self.assertEqual(actual["difference_cents"], 2)

    def test_price_and_weight_flags(self):
        for weight, flag in [("", "missing_weight"), ("0.00", "missing_weight"),
                             ("720", "same_or_lower_weight"), ("1", "same_or_lower_weight")]:
            actual = pair.check(data(["A", "s", 1, 2, 720], ["A", "L", 2, "2.0", weight]))
            self.assertEqual(actual["flags"], ["same_or_lower_pack_price", flag])

    def test_fails_closed(self):
        a = ["A", "x", "6", "24.00", "720"]
        b = ["A", "y", "10", "46.00", "310"]
        for i, new in [(0, "a"), (1, " x"), (1, ""), (2, "6"), (2, "02"), (2, "10.0"),
                       (2, "10000000"), (3, "-1"), (3, "0"), (3, "1.000"), (3, "1e3"),
                       (4, "1.2345"), (4, "1,000"), (4, "-0.1")]:
            invalid = b.copy()
            invalid[i] = new
            with self.subTest(field=i, value=new), self.assertRaises(ValueError):
                pair.check(data(a, invalid))
        for bad in [b"", b"\xff", data(a, b) + b"extra\r\n", data(a, b[:-1]), data(a, b + [""]),
                    data(a, b).replace(b"price_usd", b"price"), b"a" * (pair.LIMIT + 1)]:
            with self.assertRaises(ValueError):
                pair.check(bad)

    def test_private_output_and_exit_codes(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "private.csv"
            for sample, code in [("export.csv", 1), ("rechecked.csv", 0), (None, 2)]:
                path.write_bytes((EXAMPLE / sample).read_bytes() if sample else b"private")
                out, err = io.StringIO(), io.StringIO()
                with redirect_stdout(out), redirect_stderr(err):
                    self.assertEqual(pair.main([str(path)]), code)
                self.assertNotIn("private", err.getvalue() + out.getvalue())
                if code != 2:
                    self.assertEqual(list(json.loads(out.getvalue())), ["flags"])
