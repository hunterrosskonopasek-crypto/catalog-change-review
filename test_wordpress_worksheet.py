"""Keep the WordPress handoff example aligned with the installable checker."""
import csv
import io
from pathlib import Path
import re
import unittest
import zipfile

ROOT = Path(__file__).parent
WP = ROOT / "wordpress"
SAMPLE = ROOT / "examples/wordpress/fictional-catalog-review.csv"


class WordPressWorksheet(unittest.TestCase):
    def test_directory_and_guide(self):
        listing = (WP / "readme.txt").read_text(encoding="utf-8")
        guide = (WP / "README.md").read_text(encoding="utf-8")
        author = re.search(r"^Contributors: (\S+)", listing, re.M)[1]
        self.assertIn("**" + author + "**", guide)
        self.assertIn("https://wordpress.org/plugins/catalog-release-review/", guide)
        self.assertIn("../examples/wordpress/" + SAMPLE.name, guide)
        for doc in (guide, (ROOT / "README.md").read_text(encoding="utf-8")):
            self.assertIn("https://hunterworkflowconsulting.com/wordpress-review", doc)

    def test_export_columns_and_handoff(self):
        with zipfile.ZipFile(WP / "catalog-release-review.zip") as package:
            page = package.read("catalog-release-review/catalog-review.html").decode()
        header = re.search(r"add\(csvLine\(\[(.*?)\]\)\);", page, re.S)[1]
        table = csv.DictReader(io.StringIO(SAMPLE.read_text(encoding="utf-8")))
        self.assertEqual(table.fieldnames, re.findall(r"'([^']+)'", header))
        rows = list(table)
        self.assertEqual([row["Source record"] for row in rows], ["2"] * 4 + ["3"])
        self.assertEqual({row["Selling SKU"] for row in rows}, {"002"})
        self.assertEqual(len({(row["Source record"], row["Finding"]) for row in rows}), 5)
        for row in rows:
            self.assertIn(row["Finding"], page)
            self.assertEqual([row[k] for k in ("Reviewer", "Decision", "Approved value")], [""] * 3)
        unit, = [row for row in rows if row["Finding"] == "Missing selling unit"]
        unit["Reviewer"], unit["Decision"] = "Example", "Hold"
        pending = [row for row in rows if not row["Decision"].strip()]
        self.assertEqual((len(pending), len({row["Source record"] for row in pending})), (4, 2))

