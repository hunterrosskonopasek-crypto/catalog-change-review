"""Verify the four independent snapshots in the case-to-piece example."""
import csv
from fractions import Fraction
from pathlib import Path
import unittest


class CaseToPieceExample(unittest.TestCase):
    def test_invoice_components(self):
        fixture = Path(__file__).resolve().parent / "examples/bid-to-invoice/case-to-piece.csv"
        with fixture.open(encoding="utf-8-sig", newline="") as source:
            rows = list(csv.DictReader(source))
        self.assertEqual([r["scenario"] for r in rows],
                         ["partial", "received", "corrected", "offset"])
        expected = [(30, 9, 39), (0, 9, 9), (0, 0, 0), (15, -15, 0)]
        for row, result in zip(rows, expected):
            with self.subTest(scenario=row["scenario"]):
                self.assertEqual(row["sku"], "00418")
                pack = int(row["each_per_case"])
                ordered = int(row["cases_ordered"]) * pack
                agreed = Fraction(row["usd_per_case"]) / pack
                received = int(row["each_received"])
                billed = int(row["each_billed"])
                price = Fraction(row["usd_per_each"])
                supported = min(ordered, received, billed)
                quantity = (billed - supported) * agreed
                rate = (price - agreed) * billed
                net = billed * price - supported * agreed
                self.assertEqual(net, quantity + rate)
                self.assertEqual((quantity, rate, net), result)
                self.assertEqual(tuple(Fraction(row[key]) for key in
                                       ("qty_difference_usd", "rate_difference_usd", "net_usd")), result)


if __name__ == "__main__":
    unittest.main()
