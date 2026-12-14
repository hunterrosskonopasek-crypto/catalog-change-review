"""Keep the clipboard exercise, offline CSV and Excel selection in sync."""
import csv
import io
import re
import unittest
from decimal import Decimal
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile


FOLDER = Path(__file__).parent / "examples" / "erp-pack-staging"
PAGE = (FOLDER / "case-or-each.md").read_text(encoding="utf-8")
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def rows(name):
    with (FOLDER / name).open(encoding="utf-8", newline="") as f:
        return list(csv.reader(f))


class SpreadsheetExample(unittest.TestCase):
    def test_displayed_selection_matches_csv(self):
        text, = re.findall(r"^```tsv\n([\s\S]*?)\n```$", PAGE, re.M)
        table = list(csv.reader(io.StringIO(text), delimiter="\t"))
        self.assertEqual(table, rows("incoming.csv"))
        self.assertEqual([len(r) for r in table], [7, 7, 7, 7])
        self.assertEqual([row[0] for row in table[1:]], ["00017", "00017", "17"])

    def test_correcting_the_unit_reproduces_the_approved_prices(self):
        incoming = rows("incoming.csv")
        self.assertEqual(incoming[2][1], "")
        incoming[2][1] = "EA"
        self.assertEqual(incoming[:3], rows("approved.csv"))
        case, each = incoming[1:3]
        self.assertEqual(Decimal(case[3]) * 10, 120)
        self.assertEqual((Decimal(case[3]) * Decimal(each[4]) - Decimal(case[4])) * 10, 30)

    def test_only_the_public_check_is_linked(self):
        with ZipFile(FOLDER / "case-or-each.xlsx") as z:
            self.assertFalse(any("vbaproject" in n.lower() or "externallinks" in n.lower()
                                 or n.startswith("docProps/") for n in z.namelist()))
            targets = [r.get("Target") for n in z.namelist() if n.endswith(".rels")
                       for r in ET.fromstring(z.read(n)) if r.get("TargetMode") == "External"]
            self.assertEqual(targets, ["https://hunterworkflowconsulting.com/free-25-sku-diagnostic#sheet-panel"])

    def test_practice_cells_match_the_example(self):
        with ZipFile(FOLDER / "case-or-each.xlsx") as z:
            sheets = ET.fromstring(z.read("xl/workbook.xml")).find(NS + "sheets")
            self.assertEqual([x.get("name") for x in sheets], ["Practice"])
            shared = []
            if "xl/sharedStrings.xml" in z.namelist():
                for item in ET.fromstring(z.read("xl/sharedStrings.xml")):
                    shared.append("".join(t.text or "" for t in item.iter(NS + "t")))
            sheet = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        cells = {cell.get("r"): cell for cell in sheet.iter(NS + "c")}
        for r, row in enumerate(rows("incoming.csv"), 6):
            for col, expected in zip("BCDEFGH", row):
                addr = f"{col}{r}"
                cell = cells.get(addr)
                if cell is None:
                    self.assertEqual(expected, "", addr)
                    continue
                self.assertIsNone(cell.find(NS+"f"), addr)
                value = cell.findtext(NS + "v") or ""
                if cell.get("t") == "s":
                    value = shared[int(value)]
                elif cell.get("t") == "inlineStr":
                    value = "".join(t.text or "" for t in cell.iter(NS + "t"))
                if col in "EF" and r > 6:
                    self.assertEqual(Decimal(value), Decimal(expected), addr)
                else:
                    self.assertEqual(value, expected, addr)
                    if col == "B":
                        self.assertIn(cell.get("t"), ("s", "inlineStr", "str"), addr)

    def test_exercise_links_open_the_sheet_and_the_supplier_example(self):
        guide = (FOLDER / "case-or-each.md").read_text(encoding="utf-8")
        origin = "https://hunterworkflowconsulting.com/"
        tags = "?utm_source=github&utm_medium=readme&utm_campaign=case_or_each"
        self.assertEqual(guide.count(origin), 2)
        for page, target in (("free-25-sku-diagnostic", "#sheet-panel"),
                             ("sku-uom-erp-data-pack", "#example-checker")):
            self.assertIn("](" + origin + page + tags + target + ")", guide)
