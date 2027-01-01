from pathlib import Path
from unittest import TestCase

from case_cost import BadExport, compare, quote
from staging_check import COLUMNS, rows

FOLDER = Path(__file__).resolve().parent / "examples/erp-pack-staging"
OLD = FOLDER / "approved.csv"
NEW = FOLDER / "ten-per-case.csv"


class CaseCost(TestCase):
    def test_switch(self):
        result = compare(OLD, NEW, "00017", 120)
        self.assertTrue(result["count_changed"])
        self.assertEqual(result["cost_per_piece_in_case"], "up")
        a, b = result["before"], result["after"]
        self.assertEqual([a["cases_first_usd"], b["cases_first_usd"]], ["300.00", "360.00"])
        self.assertEqual(b["singles_only_usd"], "330.00")
        self.assertEqual([a["lowest_exact_cost"], b["lowest_exact_cost"]], ["cases first", "singles only"])
        self.assertEqual(compare(NEW, OLD, "00017", 1)["cost_per_piece_in_case"], "down")

    def test_order_size(self):
        a = rows(OLD, COLUMNS)
        self.assertEqual(quote(a, "00017", 25)["cases_first_usd"], "62.75")
        self.assertEqual(quote(a, "00017", 11)["cases"], 0)
        self.assertEqual(quote([a[0], (*a[1][:4], "2.50", *a[1][5:])], "00017", 12)["lowest_exact_cost"], "tie")
        self.assertEqual(quote([a[0], (*a[1][:4], "2.499999", *a[1][5:])], "00017", 12)["lowest_exact_cost"], "singles only")

    def test_no_guessing(self):
        a = rows(OLD, COLUMNS)
        for bad in [a[:1], a + [a[0]], a + [("00017 ", *a[0][1:])]]:
            with self.assertRaises(BadExport):
                quote(bad, "00017", 12)
        for col, value in [(1, "CT"), (2, "IN"), (3, "40x46"), (3, ""), (3, "0"),
                           (4, "-1"), (4, "NaN"), (5, ""), (6, "2026-02-29")]:
            row = list(a[0])
            row[col] = value
            with self.assertRaises(ValueError):
                quote([row, a[1]], "00017", 12)
        for sku, qty in [("17", 10), ("00017", 0), ("00017", 1000000)]:
            with self.assertRaises(BadExport):
                quote(a, sku, qty)
