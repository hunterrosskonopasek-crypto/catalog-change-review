"""Exercise the public quote and expected draft together, offline."""
import csv
from decimal import Decimal
from pathlib import Path
from unittest import TestCase

ROOT = Path(__file__).resolve().parent
EXAMPLE = ROOT / "examples" / "electrical-prices"


def rows(name):
    with (EXAMPLE / name).open(encoding="utf-8", newline="") as source:
        return list(csv.DictReader(source, strict=True))


class PriceBasisExample(TestCase):
    def test_all_source_records_retained(self):
        source = rows("supplier.csv")
        draft = rows("expected.csv")
        self.assertEqual((len(source), len(draft)), (5, 5))
        self.assertEqual([r["sku"] for r in draft], ["000017", "000017", "000743", "009810", "007520"])
        price = "price_usd_per_selling_unit"
        self.assertEqual([r[price] for r in draft], ["2.75", "30.00", "2.50", "0.07469", ""])
        for q, r in zip(source, draft):
            self.assertEqual((len(q), len(r)), (11, 7))
            for name in r.keys() - {price}:
                self.assertEqual(q[name], r[name])
            self.assertEqual(q["Currency"], "USD")
            if q["Price unit"] != r["selling_unit"]:
                self.assertEqual((r["sku"], r[price]), ("007520", ""))
                continue
            scale = {"Cents": 100, "Dollars": 1}[q["Price denomination"]]
            self.assertEqual(Decimal(r[price]) * scale * int(q["Price basis quantity"]), Decimal(q["Quoted price"]))

    def test_worked_example_and_links(self):
        wire = Decimal(rows("expected.csv")[3]["price_usd_per_selling_unit"])
        self.assertEqual((wire - wire.quantize(Decimal("0.01"))) * 10000, Decimal("46.90"))
        for path in [EXAMPLE, ROOT]:
            page = (path / "README.md").read_text(encoding="utf-8")
            self.assertIn("$46.90", page)
            self.assertIn("https://hunterworkflowconsulting.com/supplier-price-basis", page)
