import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from review import compare, main


class SnapshotTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.left = Path(tmp.name, "before.csv")
        self.right = Path(tmp.name, "after.csv")

    def files(self, a, b):
        for path, rows in ((self.left, a), (self.right, b)):
            path.write_text("sku,selling_unit,pack_qty\n" + rows, encoding="utf-8")

    def test_same_and_leading_zero(self):
        self.files("01,each,1\n1,case,2", "1,case,2\n01,each,1")
        self.assertEqual(compare(self.left, self.right)["counts"], {})

    def test_demo_snapshot(self):
        base = Path(__file__).parent / "examples"
        report = compare(base/"before.csv", base/"after.csv")
        self.assertEqual(report["counts"], {"added":1, "ambiguous_key":1, "changed":1, "removed":1})
        self.assertEqual(report["findings"][0]["changed_columns"], ["pack_qty"])
        self.assertEqual(report["findings"][1]["after_records"], [3, 4])
        self.assertNotIn("A-09", str(report))

    def test_blanks_and_embedded_newline(self):
        self.files(',"each\nunit",1\nK,each,1', 'K,each,1\n   ,each,1')
        self.assertEqual(compare(self.left, self.right)["counts"], {"missing_key":2})

    def test_multiple_changes_and_dynamic_fields(self):
        self.files("K,each,1", "K,case,5")
        self.assertEqual(compare(self.left, self.right)["findings"][0]["changed_columns"], ["selling_unit","pack_qty"])
        self.assertEqual(compare(self.left, self.right, fields=["pack_qty"])["findings"][0]["changed_columns"], ["pack_qty"])

    def test_bad_csv_is_error(self):
        self.files("K,case,6", "K,each")
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(main([str(self.left), str(self.right)]), 2)

    def test_mapped_woocommerce_fields(self):
        family = Path(__file__).parent / "examples" / "woocommerce-import"
        args = [str(family / "source-family.csv"), str(family / "proposed-import.csv"),
                "--key", "SKU", "--field", "Type", "--field", "Selling unit",
                "--after-field", "Type", "--after-field", "Meta: selling_unit", "--fail-on-change"]
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(main(args), 1)
        report = json.loads(output.getvalue())
        self.assertEqual(report["counts"], {"ambiguous_key": 1, "changed": 1, "removed": 1})
        changed, = (finding for finding in report["findings"] if finding["reason"] == "changed")
        self.assertEqual(changed, {"reason": "changed", "before_records": [3], "after_records": [3],
                                   "changed_columns": ["Selling unit"]})
        self.assertEqual(report["field_mapping"]["Selling unit"], "Meta: selling_unit")

    def test_review_decision_is_scoped_to_proposed_header(self):
        self.left.write_text("sku,unit\n0001,CASE\n", encoding="utf-8")
        self.right.write_text("sku,current,legacy\n0001,EACH,EACH\n", encoding="utf-8")
        saved = self.left.with_suffix(".json")
        fresh = self.right.with_suffix(".json")
        compare(self.left, self.right, fields=["unit"], after_fields=["current"], review_out=saved)
        prior = json.loads(saved.read_text(encoding="utf-8"))
        prior["items"][0]["decision"] = "Merchant approved current package."
        saved.write_text(json.dumps(prior), encoding="utf-8")
        with self.assertRaises(ValueError):
            compare(self.left, self.right, fields=["unit"], after_fields=["legacy"], review_out=fresh,
                    prior_review=saved)
        self.assertFalse(fresh.exists())
        compare(self.left, self.right, fields=["unit"], after_fields=["current"], review_out=fresh,
                prior_review=saved)
        item, = json.loads(fresh.read_text(encoding="utf-8"))["items"]
        self.assertEqual((item["identifier"], item["decision"]), ("0001", prior["items"][0]["decision"]))

    def test_incompatible_field_mappings(self):
        self.files("K,each,1", "K,each,1")
        for columns in ([], ["pack_qty"], ["pack_qty", "pack_qty"], ["sku", "pack_qty"],
                        ["selling_unit", "unknown"]):
            with self.subTest(columns=columns), self.assertRaises(ValueError):
                compare(self.left, self.right, after_fields=columns)
        self.assertEqual(compare(self.left, self.right),
                         compare(self.left, self.right, after_fields=["selling_unit", "pack_qty"]))

    def brief(self, *args):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            status = main(["--brief", "--fail-on-change", *args, str(self.left), str(self.right)])
        return status, out.getvalue(), err.getvalue()

    def test_private_brief_reconciles_each_side_of_duplicate_and_blank_keys(self):
        self.files("SECRET,ea,1\nP,ea,2\nL,ea,3\nD,ea,4\n,ea,5",
                   "SECRET,ea,1\nP,ea,9\nN,ea,8\nD,ea,4\nD,ea,7\nD,ea,7\n,ea,7")
        status, brief, err = self.brief()
        self.assertEqual((status, err), (1, ""))
        for line in ("Missing or ambiguous key | 2 | 4", "Changed on a matched key | 1 | 1",
                     "In one export only | 1 | 1", "Unchanged in the selected fields | 1 | 1",
                     "**Total** | **5** | **7**", "both exports: 2", "Ambiguous key groups: 1"):
            self.assertIn(line, brief)
        for secret in ("SECRET", "before.csv", "after.csv", "selling_unit", "pack_qty", str(self.left.parent)):
            self.assertNotIn(secret, brief)
        self.assertEqual(self.run_gate()[1], compare(self.left, self.right))

    def test_brief_routes_by_bigger_export_and_never_prefills_counts(self):
        from urllib.parse import parse_qs, urlsplit
        import re
        urls = {}
        for n in (500, 501, 1200):
            for flip in (True, False):
                a, b = ("", ",case,6\n" * n)
                self.files(*((b, a) if flip else (a, b)))
                status, brief, err = self.brief()
                self.assertEqual((status, err), (1, ""))
                url, = re.findall(r"\((https://[^)]+)\)", brief)
                self.assertNotIn("+", url)
                params = parse_qs(urlsplit(url).query)
                self.assertEqual(params["whatIs"], ["Catalog"])
                self.assertEqual("$750" in params["q4_textarea2"][0], n == 500)
                self.assertEqual("catalog repair" in params["q4_textarea2"][0], n > 500)
                self.assertEqual("$750" in self.run_gate()[2], n == 500)
                self.assertEqual(urls.setdefault(n > 500, url), url)

    def test_brief_empty_clean_custom_mapping_invalid_and_no_leaks(self):
        self.files("", "")
        self.assertEqual(self.brief()[0], 0)
        self.assertNotIn("https://", self.brief()[1])
        for path in (self.left, self.right):
            path.write_text("hidden_header,private_value\nX,q\n", encoding="utf-8")
        status, brief, err = self.brief("--key", "hidden_header", "--field", "private_value")
        self.assertEqual((status, err), (0, ""))
        self.assertNotIn("private_value", brief)
        self.assertNotIn("hidden_header", brief)
        self.assertNotIn("https://", brief)
        self.assertEqual(self.brief()[:2], (2, ""))

    def test_bad_headers_and_field_specs(self):
        self.files("K,case,6", "K,case,6")
        for fields in (["sku"], ["selling_unit","selling_unit"], ["unavailable"]):
            with self.assertRaises(ValueError):
                compare(self.left, self.right, fields=fields)
        self.left.write_text("sku,sku,pack_qty\nA,A,6", encoding="utf-8")
        with self.assertRaises(ValueError):
            compare(self.left, self.right)

    def run_gate(self):
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            status = main(["--fail-on-change", str(self.left), str(self.right)])
        return status, json.loads(stdout.getvalue()), stderr.getvalue()

    def test_key_error_threshold_and_ordinary_changes(self):
        for count in (50, 51):
            with self.subTest(count=count):
                self.files("", ",case,6\n" * count)
                status, report, notice = self.run_gate()
                self.assertEqual(status, 1)
                self.assertEqual(report["counts"], {"missing_key": count})
                self.assertEqual("$750" in notice, count > 50)
                self.assertEqual("$149/month" in notice, count > 50)
        self.files("", "".join(f"K{i},case,6\n" for i in range(60)))
        self.assertEqual(self.run_gate()[2], "")

    def test_multi_erp_schema_notice_preserves_clean_gate_and_report(self):
        for headers, rows, expected in [
            ("sap_material_number,netsuite_internal_id", "A,0042,7", True),
            ("source_erp", "A,NetSuite\nB,SAP", True),
            ("erp_system", "A,netsuite\nB,Oracle NetSuite", False),
            ("vendor,internal_id", "A,x,42\nB,y,34", False),
        ]:
            with self.subTest(headers=headers):
                data = f"sku,selling_unit,pack_qty,{headers}\n"
                for row in rows.splitlines():
                    sku, source = row.split(",", 1)
                    data += f"{sku},each,1,{source}\n"
                for path in (self.left, self.right):
                    path.write_text(data, encoding="utf-8")
                status, report, notice = self.run_gate()
                self.assertEqual(status, 0)
                self.assertEqual(report, compare(self.left, self.right))
                self.assertEqual("multiple ERP systems" in notice, expected)
                self.assertEqual("$149/month" in notice, expected)

    def test_conditional_specification_worked_example(self):
        folder = Path(__file__).parent / "examples" / "conditional-specification-table"
        approved = folder / "approved.csv"
        guide = "https://github.com/hunterrosskonopasek-crypto/catalog-change-review/tree/main/examples/conditional-specification-table"
        for name, expected_status in [("staged.csv", 1), ("restored.csv", 0)]:
            with self.subTest(proposed=name):
                stdout, stderr = io.StringIO(), io.StringIO()
                with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                    status = main([str(approved), str(folder / name), "--field", "rating_condition", "--fail-on-change"])
                report = json.loads(stdout.getvalue())
                expected_findings = [{"reason": "changed", "before_records": [1], "after_records": [1],
                                      "changed_columns": ["rating_condition"]}] if expected_status else []
                self.assertEqual(status, expected_status)
                self.assertEqual(report, {"before_records": 1, "after_records": 1,
                                          "counts": {"changed": 1} if expected_status else {},
                                          "findings": expected_findings})
                self.assertEqual(guide in stderr.getvalue(), bool(expected_status))
                self.assertNotIn("PART-B", stderr.getvalue())

    def test_unchanged_rating_condition_omits_example(self):
        self.left.write_text("sku,rating_condition,title\nA,standard,old\n", encoding="utf-8")
        self.right.write_text("sku,rating_condition,title\nA,standard,new\nB,standard,new\n", encoding="utf-8")
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            status = main([str(self.left), str(self.right), "--field", "rating_condition", "--field", "title",
                           "--fail-on-change"])
        self.assertEqual(status, 1)
        self.assertEqual(json.loads(stdout.getvalue())["counts"], {"changed": 1, "added": 1})
        self.assertEqual(stderr.getvalue(), "")

    def test_exit_codes(self):
        self.files("K,case,6", "K,case,8")
        args = [str(self.left), str(self.right)]
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(main(args), 0)
            self.assertEqual(main(["--fail-on-change", "--", *args]), 1)
            self.files("K,case,6", "K,case,6")
            self.assertEqual(main(["--fail-on-change", "--", *args]), 0)


if __name__ == "__main__":
    unittest.main()
