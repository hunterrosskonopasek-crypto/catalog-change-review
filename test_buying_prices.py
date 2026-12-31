"""Offline checks for the public supplier price comparison and its download."""
import csv
import json
from pathlib import Path
import runpy
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase
from zipfile import ZipFile

folder = Path(__file__).parent / "examples" / "erpnext-buying-prices"
script = folder / "review_prices.py"
compare = runpy.run_path(str(script))["review"]
day = "2027-01-15"


class BuyingPriceTests(TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.inputs = []
        for name in ("staging.csv", "mapping.csv", "corrected.csv"):
            p = Path(work.name) / name
            p.write_bytes((folder / name).read_bytes())
            self.inputs.append(p)

    def edit(self, file_num, **updates):
        p = self.inputs[file_num]
        with p.open(encoding="utf-8-sig", newline="") as f:
            data = list(csv.DictReader(f))
        data[0].update(updates)
        with p.open("w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(reversed(data[0])))
            writer.writeheader()
            writer.writerows(data)

    def test_cli(self):
        for path, status in (("proposed.csv", 1), ("corrected.csv", 0), ("absent.csv", 2)):
            p = subprocess.run([sys.executable, "-IB", str(script), "staging.csv", "mapping.csv",
                                path, "--on", day], cwd=folder, capture_output=True, timeout=15)
            self.assertEqual(p.returncode, status)
            if status == 2:
                self.assertFalse(p.stdout)
                continue
            result = json.loads(p.stdout)
            self.assertEqual(result["matched"], 2-status)
            self.assertEqual(result["review"], status)
            if status:
                self.assertEqual(result["findings"], [dict(staging=2, mapping=1, proposed=2,
                                 issues=["supplier differs", "validity dates differ"])])
                self.assertNotIn(b"Harbor", p.stdout)

    def test_dates(self):
        for when, count in (("2027-01-01", 0), ("2027-03-31", 0),
                            ("2026-12-31", 2), ("2027-04-01", 2)):
            self.assertEqual(compare(*self.inputs, when)["review"], count)
        self.assertRaises(ValueError, compare, *self.inputs, "2027-02-29")
        self.edit(0, approved_on="2027-01-16")
        self.assertIn("approval after review date", compare(*self.inputs, day)["findings"][0]["issues"])
        self.edit(1, valid_to="2026-03-31")
        self.assertRaises(ValueError, compare, *self.inputs, day)

    def test_terms_and_exact_price(self):
        self.edit(2, rate="72.000001", price_list="Alternative")
        item = compare(*self.inputs, day)["findings"][0]
        self.assertEqual(item["proposed_minus_approved_usd_per_unit"], "0.000001")
        self.assertIn("buying list differs", item["issues"])
        self.edit(2, currency="EUR", rate="36")
        item = compare(*self.inputs, day)["findings"][0]
        self.assertIn("currency is not USD", item["issues"])
        self.assertNotIn("proposed_minus_approved_usd_per_unit", item)
        for bad in ("1e-5", "-1", "NaN", "Infinity", "0.0000001", "7,2", " 72"):
            self.edit(2, rate=bad)
            self.assertRaises(ValueError, compare, *self.inputs, day)

    def test_units_missing_extra_and_ambiguity(self):
        self.edit(2, uom="Carton")
        result = compare(*self.inputs, day)
        self.assertEqual([f["proposed"] for f in result["findings"]], [None, 1])
        self.edit(2, uom="Each")
        self.assertRaises(ValueError, compare, *self.inputs, day)
        self.edit(2, uom="Case")
        self.edit(1, uom="Each")
        self.assertRaises(ValueError, compare, *self.inputs, day)

    def test_supplier_and_evidence(self):
        self.edit(1, evidence_ref="another quote")
        self.assertIn("quote reference differs", compare(*self.inputs, day)["findings"][0]["issues"])
        self.edit(1, supplier="Another vendor")
        self.assertRaises(ValueError, compare, *self.inputs, day)

    def test_source_codes(self):
        self.edit(0, base_units_per_selling_unit="12")
        self.assertRaises(ValueError, compare, *self.inputs, day)
        self.edit(0, base_units_per_selling_unit="1")
        self.edit(0, sku="41")
        self.assertRaises(ValueError, compare, *self.inputs, day)
        self.edit(0, sku="0041", base_units_per_selling_unit="")
        self.assertRaises(ValueError, compare, *self.inputs, day)
        self.edit(0, base_units_per_selling_unit="0")
        self.assertRaises(ValueError, compare, *self.inputs, day)

    def test_windows_per_pair(self):
        self.edit(1, valid_from="2027-01-10")
        self.edit(2, valid_from="2027-01-10")
        self.assertEqual(compare(*self.inputs, day)["matched"], 2)
        self.assertEqual(compare(*self.inputs, "2027-01-09")["review"], 1)

    def test_fractional_case(self):
        p = self.inputs[0]
        p.write_bytes(p.read_bytes().replace(b"CS,EA,12,", b"CS,EA,12.5,"))
        self.assertRaises(ValueError, compare, *self.inputs, day)

    def test_structure_and_duplicates(self):
        for file in self.inputs:
            original = file.read_bytes()
            for bad in (b"", original.splitlines()[0]+b"\n", original+b"\nextra\n",
                        original.replace(b",", b",,", 1), original.rstrip()+b"\n"+original.splitlines()[1]+b"\n"):
                file.write_bytes(bad)
                self.assertRaises(ValueError, compare, *self.inputs, day)
            file.write_bytes(original)

    def test_download(self):
        with ZipFile(folder / "buying-price-check.zip") as z:
            self.assertEqual(sorted(z.namelist()), sorted(["README.md", "review_prices.py", "mapping.csv",
                             "proposed.csv", "corrected.csv", "staging.csv"]))
            for name in z.namelist():
                self.assertEqual(z.read(name), (folder / name).read_bytes().replace(b"\r\n", b"\n"))
