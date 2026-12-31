"""Verify the public worked example and the offline workbook without Excel."""
import csv
from decimal import Decimal
from pathlib import Path
import re
import unittest
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree as ET
from zipfile import ZipFile


ROOT = Path(__file__).parent
HERE = ROOT / "examples" / "sku-evidence"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


class EvidenceCheck(unittest.TestCase):
    def test_two_sources(self):
        def read(name):
            with (HERE / name).open(encoding="utf-8-sig", newline="") as src:
                [entry] = list(csv.DictReader(src))
                return entry

        a = read("item-spec.csv")
        b = read("vendor-feed.csv")
        self.assertEqual((a["SKU"], b["SKU"]), ("00731", "00731"))
        self.assertEqual((a["ItemWidth"], a["Unit"]), (b["CartonWidth"], b["CartonUnit"]))
        self.assertEqual((a["Unit"], b["ItemUnit"]), ("in", "mm"))
        self.assertEqual(Decimal(a["ItemWidth"]) * Decimal("25.4"), Decimal(b["ItemWidth"]))
        text = (HERE / "README.md").read_text(encoding="utf-8")
        for a in ("item-spec.csv | R3 | C2", "vendor-feed.csv | R7 | C2", "vendor-feed.csv | R7 | E2"):
            self.assertIn(a, text)
        urls = re.findall(r"https://form\.jotform\.com/[^)\s]+", text)
        self.assertTrue(urls)
        self.assertEqual(len(set(urls)), 1)
        url = urlsplit(urls[0])
        self.assertEqual(url.path, "/263065301224041")
        attrs = parse_qs(url.query, strict_parsing=True)
        self.assertEqual(set(attrs), {"whatIs", "q4_textarea2"})
        self.assertEqual(attrs["whatIs"], ["Import check"])
        self.assertNotIn("00731", str(attrs))

    def test_workbook(self):
        file = HERE / "SKU-evidence-check.xlsx"
        for p in [ROOT / "README.md", HERE / "README.md"]:
            self.assertIn("examples/sku-evidence/" + file.name, p.read_text(encoding="utf-8"))
        with ZipFile(file) as z:
            self.assertIsNone(z.testzip())
            for name in z.namelist():
                self.assertNotRegex(name.lower(), r"vba|externallinks|connections\.xml|active[x]|embeddings/")
                if name.endswith(".rels"):
                    self.assertTrue(all(x.get("TargetMode") != "External" for x in ET.fromstring(z.read(name))))
            sheets = ET.fromstring(z.read("xl/workbook.xml")).find(NS + "sheets")
            self.assertEqual([s.get("name") for s in sheets], ["Widths"])
            page = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
            cells = {c.get("r"): c for c in page.iter(NS + "c")}
            self.assertFalse(any(cell.get("t") == "e" for cell in cells.values()))
            for i in range(11, 31):
                for col in "CDQR":
                    f = cells[col + str(i)].find(NS + "f")
                    self.assertIsNotNone(f)
                    self.assertNotRegex((f.text or "").upper(), r"#REF!|WEBSERVICE\(|HYPERLINK\(")
                for col in "BEFGHIJKLMNOP":
                    c = cells.get(col + str(i))
                    if c is not None:
                        self.assertIsNone(c.find(NS + "f"))
                        self.assertFalse(c.findtext(NS + "v") or c.findtext(NS + "is/" + NS + "t"))


if __name__ == "__main__":
    unittest.main()
