"""Offline regression tests for printed prices, export coverage and input safety."""
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import storefront_pack_check as check
from test_storefront_pack_check import product, run, variant


class BuyerReportTests(unittest.TestCase):
    def test_worked_example_matches_the_export(self):
        sample = Path(__file__).parent / "examples" / "storefront-pack-check" / "pack-prices.json"
        with tempfile.TemporaryDirectory() as root:
            target = Path(root) / "rows.json"
            code, printed, errors = run("--file", str(sample), "--json", str(target))
            result = json.loads(target.read_text(encoding="utf-8"))
        self.assertEqual((code, errors), (1, ""))
        self.assertEqual(result["summary"]["findings"], {"unit_price_up": 1, "lower_total": 1})
        self.assertEqual([row["larger_variant_id"] for row in result["findings"]], [1102, 1202])
        for row in result["findings"]:
            self.assertIn(row["text"], printed)
        self.assertIn("48 units", printed)

    def test_failed_redirect_does_not_load_another_store(self):
        with self.assertRaises(check.BadInput):
            check.StoreOnly().redirect_request(None, None, 302, "found", {}, "https://new.example")

    def test_case_of_sets_uses_same_basis_in_check_and_report(self):
        rows = list(check.rows(product(variant("4 count", "8", 100), variant("Case of 12", "120", 4800))))
        facts = dict(check.compare(*rows))["unit_price_up"]
        self.assertEqual((facts["bu"], facts["su"], facts["basis"]), ("$2.50", "$2.00", 48))
        line = check.SAYS["unit_price_up"].format(**facts)
        self.assertIn("Assuming 12 sets of 4 (48 units)", line)
        self.assertNotIn("$10.00", line)

    def test_lower_total_has_price_difference_and_both_ids(self):
        pair = product(variant("4 pack", "12.25", 400, id=17), variant("6 pack", "10.25", 600, id=31))
        _, rows = check.review([pair])
        self.assertEqual([x["kind"] for x in rows], ["lower_total"])
        self.assertIn("$2.00 less", rows[0]["text"])
        self.assertEqual((rows[0]["smaller_variant_id"], rows[0]["larger_variant_id"]), (17, 31))

    def test_unrelated_options_placeholders_and_sold_out_entries_do_not_create_inversions(self):
        for v in (variant("6 pack", "10", 600, option2="white"), variant("6 pack", "0.01", 600),
                  variant("6 pack", "10", 600, available=False)):
            self.assertEqual(check.review([product(variant("4 pack", "12", 400), v)])[1], [])

    def test_only_the_middle_pack_costs_more_in_total(self):
        item = product(variant("Each", "4", 100), variant("4 pack", "15", 400), variant("6 pack", "14", 600))
        _, rows = check.review([item])
        self.assertEqual([x["kind"] for x in rows], ["lower_total"])
        self.assertIn("$1.00 less than 4 pack", rows[0]["text"])

    def test_per_unit_prices_that_round_to_the_same_cent_remain_distinguishable(self):
        pair = product(variant("100 pack", "1.00", 100), variant("200 pack", "2.10", 200))
        text = check.review([pair])[1][0]["text"]
        self.assertIn("$0.0105 per unit, more than $0.0100", text)

    def test_suppressed_rows_do_not_read_as_clean(self):
        items = [product(variant("Each", "4", 100), variant("4 pack", "3", 400),
                         handle="item-{}".format(i)) for i in range(4)]
        summary, findings = check.review(items)
        self.assertEqual(summary["store_wide"], {"lower_total": 4})
        self.assertEqual(findings, [])
        report = check.report("fixture", summary, findings, 25)
        self.assertIn("No additional product-level", report)
        self.assertNotIn("No pack size disagreed", report)
        with patch.object(check, "load", return_value=items):
            self.assertEqual(run("--file", "example.json")[0], 1)

    def test_clean_report_stays_clean(self):
        items = [product(variant("Each", "4", 100), variant("4 pack", "15", 400))]
        with patch.object(check, "load", return_value=items):
            status, out, _ = run("--file", "example.json")
        self.assertEqual(status, 0)
        self.assertIn("No pack size disagreed", out)

    def test_soft_limits_and_capped_network_read_are_visible(self):
        with patch.object(check, "fetch", return_value=("https://example.com", [{}] * 250)):
            code, text, _ = run("example.com", "--pages", "1")
        self.assertEqual(code, 0)
        self.assertIn("Further products may be missing", text)
        self.assertIn("No eligible pack sizes", text)

    def test_saved_input_cannot_be_replaced_by_its_report(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "input.json"
            path.write_text('{"products":[]}')
            self.assertEqual(run("--file", str(path), "--json", str(path))[0], 2)
            self.assertEqual(json.loads(path.read_text()), {"products": []})

    def test_malformed_variants_do_not_produce_clean_reports(self):
        for value in ("x", [None], [7], {}):
            with patch.object(check, "load", return_value=[{"variants": value}]):
                self.assertEqual(run("--file", "example.json")[0], 2)

    def test_rejected_responses_are_closed(self):
        for code, permitted in [(404, True), (410, True), (401, False), (403, False), (429, None)]:
            body = io.BytesIO()
            error = HTTPError("https://example.com/robots.txt", code, "error", {}, body)
            with self.subTest(code=code), patch.object(check, "get", side_effect=error):
                if permitted is None:
                    with self.assertRaises(check.BadInput):
                        check.allowed("https://example.com")
                else:
                    self.assertIs(check.allowed("https://example.com"), permitted)
                self.assertTrue(body.closed)
        body = io.BytesIO()
        error = HTTPError("https://example.com/products.json", 503, "unavailable", {}, body)
        with patch.object(check, "get", side_effect=[b"", error]):
            with self.assertRaises(check.BadInput):
                check.fetch("example.com", 1, 1)
            self.assertTrue(body.closed)
        body = io.BytesIO()
        with self.assertRaises(check.BadInput):
            check.StoreOnly().redirect_request(None, body, 302, "found", {}, "https://new.example")
        self.assertTrue(body.closed)

    def test_rules_failures_and_grouped_disallows_stop_before_the_feed(self):
        for error in (HTTPError("https://example.com/robots.txt", 429, "slow down", {}, None), TimeoutError()):
            with patch.object(check, "get", side_effect=error) as get:
                self.assertEqual(run("example.com")[0], 2)
                get.assert_called_once_with("https://example.com/robots.txt")
        for rules in (b"User-agent: *\nUser-agent: other\nDisallow: /products.json",
                      b"User-agent: *\nDisallow: /*.json", b"User-agent: *\nDisallow: /products.json?page=2"):
            with patch.object(check, "get", return_value=rules) as get:
                self.assertEqual(run("example.com")[0], 2)
                get.assert_called_once_with("https://example.com/robots.txt")
