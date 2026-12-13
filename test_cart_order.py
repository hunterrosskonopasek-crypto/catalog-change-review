import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from cart_order import BadInput, compare, HEADER, MAX_BYTES

ROOT = Path(__file__).parent.resolve()
SAMPLES = ROOT / "examples" / "cart-order"
CART, ORDER, FIXED = (SAMPLES / (s + ".csv") for s in ("cart", "order", "corrected"))
COLUMNS = ",".join(HEADER) + "\n"
ROW = "DEMO,01,00017,2,12,96.00\n"


class CartChecks(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name)
        self.a = self.write("a", ROW)

    def write(self, name, rows):
        path = self.path / name
        path.write_bytes((COLUMNS + rows).encode())
        return path

    def test_offsetting_errors(self):
        r = compare(CART, ORDER)
        self.assertEqual([d["order_minus_cart"] for d in r["differences"]],
                         [{"pieces": -22}, {"pieces": 22}])
        self.assertEqual(r["equivalent_pack_changes"], [
            dict(cart_record=4, order_record=2, cart_pack=6, order_pack=1)])
        fixed = compare(CART, FIXED)
        self.assertEqual(fixed["differences"], [])
        self.assertEqual(len(fixed["equivalent_pack_changes"]), 2)

    def test_same_sku_multiple_lines(self):
        other = "DEMO,02,00017,5,1,0\n"
        cart = self.write("left", ROW + other)
        order = self.write("right", other + ROW.replace("96.00", "96"))
        self.assertEqual(compare(cart, order)["differences"], [])

    def test_changed_sku_and_identifiers(self):
        sku = compare(self.a, self.write("b", ROW.replace("00017", "17")))
        self.assertEqual(sku["differences"][0]["reasons"], ["different_sku"])
        lines = compare(self.a, self.write("c", ROW.replace(",01,", ",1,")))
        self.assertEqual([d["reasons"] for d in lines["differences"]],
                         [["missing_line"], ["extra_line"]])
        self.assertNotIn("DEMO", json.dumps(lines))

    def test_measurements_are_exact(self):
        b = self.write("b", "DEMO,01,00017,23,1,95.99\n")
        self.assertEqual(compare(self.a, b)["differences"][0]["order_minus_cart"],
                         {"pieces": -1, "cents": -1})
        c = self.write("c", "DEMO,01,00017,999999,999999,99999999.99\n")
        self.assertEqual(compare(self.a, c)["differences"][0]["order_minus_cart"],
                         {"pieces": 999999**2 - 24, "cents": 9999999999 - 9600})
        self.assertEqual(compare(self.a, self.write("d", ROW.replace("96.00", "96.1")))
                         ["differences"][0]["order_minus_cart"], {"cents": 10})

    def test_bad_records(self):
        for rows in ("", ROW + ROW, ROW.replace("DEMO", "other"), ROW + "other,02,s,1,1,0\n",
                     ROW.replace("01", " 01"), ROW.replace("00017", ""), ROW + "\n",
                     ROW.strip() + ",extra", ROW.replace("00017", '"unterminated'),
                     ROW.replace("00017", "a\x00b"), ROW.replace("00017", "a" * 129)):
            with self.subTest(rows=rows), self.assertRaises(BadInput):
                compare(self.a, self.write("b", rows))

    def test_invalid_numbers(self):
        for bad in ("-1", "1e3", "٠", " 2", "", "NaN", "2.", "+3", "0.001", "100000000"):
            with self.subTest(bad=bad), self.assertRaises(BadInput):
                compare(self.a, self.write("b", ROW.replace("96.00", bad)))
        for bad in ("0", "00000", "1.0", "9e4", "-12", "1000000"):
            with self.subTest(bad=bad), self.assertRaises(BadInput):
                compare(self.a, self.write("b", ROW.replace(",12,", "," + bad + ",")))

    def test_file_boundaries(self):
        rows = "".join("DEMO,%s,S,1,1,0\n" % n for n in range(25))
        b = self.write("b", rows)
        self.assertEqual(compare(b, b)["order_lines"], 25)
        with self.assertRaises(BadInput):
            compare(self.a, self.write("c", rows + "DEMO,last,S,1,1,0\n"))
        for raw in (b"x" * (MAX_BYTES + 1), b"\xff", b"sku\n", b""):
            b.write_bytes(raw)
            with self.assertRaises(BadInput):
                compare(self.a, b)
        b.write_bytes(("\ufeff" + COLUMNS + ROW).replace("\n", "\r\n").encode())
        self.assertEqual(compare(self.a, b)["differences"], [])

    def test_exit_codes(self):
        for path, expected in ((ORDER, 1), (FIXED, 0), (self.path / "private", 2)):
            result = subprocess.run([sys.executable, "-B", str(ROOT / "cart_order.py"),
                                     str(CART), str(path)], capture_output=True)
            self.assertEqual(result.returncode, expected)
            if expected == 2:
                self.assertEqual(result.stdout, b"")
                self.assertNotIn(b"private", result.stderr)
                self.assertIn("error", json.loads(result.stderr))
            else:
                self.assertEqual(bool(json.loads(result.stdout)["differences"]), bool(expected))
