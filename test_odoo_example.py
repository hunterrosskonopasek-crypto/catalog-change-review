"""Check the arithmetic and identities in the fictional example. No ERP access."""
import csv
from datetime import date
from decimal import Decimal as D
from pathlib import Path
from unittest import TestCase

ROOT = Path(__file__).resolve().parent
DEMO = ROOT / "examples" / "odoo-vendor-prices"


def rows(path):
    with path.open(encoding="utf-8", newline="") as source:
        return list(csv.DictReader(source, strict=True))


class VendorPriceExample(TestCase):
    def test_distinct_prices_and_units(self):
        existing = rows(DEMO / "existing.csv")
        quotes = rows(DEMO.parent / "erp-pack-staging" / "approved.csv")
        self.assertEqual((len(existing), len(quotes)), (2, 2))
        self.assertEqual(len({row["product"] for row in existing}), 2)
        current = {r["purchase_unit"]: r for r in existing}
        price = {}
        for q in quotes:
            unit = q["selling_unit"]
            r = current[unit]
            self.assertEqual((q["sku"], q["base_unit"]), ("00017", "EA"))
            self.assertEqual((r["vendor"], r["company"]), ("Demo Supplier", "Demo Company"))
            self.assertEqual(r["minimum_purchase_units"], "1")
            self.assertEqual(r["pieces_per_unit"], q["base_units_per_selling_unit"])
            self.assertEqual(r["fictional_vendor_price_row_id"],
                             "example.vendor_row_" + {"CS": "case", "EA": "each"}[unit])
            self.assertLessEqual(date.fromisoformat(r["valid_from"]), date(2027, 1, 15))
            self.assertGreaterEqual(date.fromisoformat(r["valid_through"]), date(2027, 1, 15))
            price[unit] = D(q["price_usd_per_selling_unit"])
            self.assertEqual(price[unit] - D(r["current_usd_per_unit"]), {"CS": -1, "EA": 0}[unit])
        count = int(current["CS"]["pieces_per_unit"])
        self.assertEqual(count, 12)
        case, each = price["CS"], price["EA"]
        self.assertEqual(case + each, D("32.75"))
        self.assertEqual(each - case / count, D("0.25"))
        self.assertEqual((case * 2, each * 24), (60, 66))

    def test_lesson_links_and_limits(self):
        article = (DEMO / "README.md").read_text(encoding="utf-8")
        for value in ["$32.75", "$0.25", "External ID", "existing.csv", "approved.csv",
                      "Neither this exercise nor the pack connects to Odoo", "odoo_vendor_prices"]:
            self.assertIn(value, article)
        home = (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertEqual(home.count("/examples/odoo-vendor-prices/README.md"), 1)
