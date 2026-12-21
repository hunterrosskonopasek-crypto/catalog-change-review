import io
import json
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
import tempfile
import unittest
from unittest import mock

import storefront_pack_check as check

ROOT = Path(__file__).parent.resolve()
SAMPLE = ROOT / "examples" / "storefront-pack-check" / "products.json"


def variant(label, price, grams=100, sku="", **more):
    return dict({"id": abs(hash(label)) % 10**6, "title": label, "option1": label, "price": price,
                 "grams": grams, "sku": sku, "requires_shipping": True}, **more)


def product(*variants, title="Demo item", handle="demo-item"):
    return {"id": 1, "title": title, "handle": handle, "variants": list(variants)}


def run(*argv):
    out, err = io.StringIO(), io.StringIO()
    with redirect_stdout(out), redirect_stderr(err):
        status = check.main(list(argv))
    return status, out.getvalue(), err.getvalue()


class PackLabels(unittest.TestCase):
    def test_counts_are_read_from_common_labels(self):
        for label, expected in {
            "Case of 12": 12, "Box of 100": 100, "12 Pack": 12, "12-pack": 12, "100 ct": 100, "Case (24)": 24,
            "24/case": 24, "12 per case": 12, "6 x 500 ml": 6, "Dozen": 12, "Half Dozen": 6, "Each": 1,
            "Single": 1, "10 pcs": 10, "Set of 4": 4, "Case of 4 - 1 Gallon": 4, "Pack of 2 - 12 oz": 2,
            "Double Pack": 2, "Twin-Pack": 2, "Triple Pack": 3,
        }.items():
            self.assertEqual(check.pack_quantity(label), expected, label)

    def test_measurements_and_plain_options_are_not_counts(self):
        for label in ("Roll of 100 ft", "Bag of 50 lb", "12 oz", "1 Gallon", "5 Gallon Pail", "2 in x 100 ft",
                      "Large", "Red", "One Size", "Pair", "", None, "10 x 10 x 150 mm", "3 x 3 x 63 mm",
                      'Core: 16x6"', "5 LB Box", "2.5 pack", "Baker's Dozen"):
            self.assertIsNone(check.pack_quantity(label), label)

    def test_thousands_separators_are_read_whole(self):
        for label, expected in {"Pallet 18,900 Count - 60 boxes": 18900, "White Lid / 4,500 Count": 4500,
                                "Case of 1,000": 1000, "1,000 ct": 1000}.items():
            self.assertEqual(check.pack_quantity(label), expected, label)

    def test_a_count_of_containers_is_not_a_count_of_units(self):
        for label in ("Pallet of 70 Cases", "Case of 10 boxes", "Pallet of 40 cs", "Case of 25 Dozen",
                      "Pack of 2 - Total 40 count", '3"  16 rolls per case  $14.40 per roll'):
            self.assertIsNone(check.pack_quantity(label), label)

    def test_the_rest_of_a_label_is_kept_for_matching(self):
        for label, expected in {'8", 1000/Pkg': (1000, "8"), "Beige, 20/Pkg": (20, "beige"), "Each": (1, ""),
                                "1/Each": (1, ""), '13" x 17" - 500/Case': (500, "13 x 17"),
                                "12 pack - 6.5oz": (12, "6 5oz"), ".120 900/CS": (900, "120")}.items():
            self.assertEqual(check.pack_label(label), expected, label)

    def test_words_that_only_describe_the_pack_do_not_split_one_item_in_two(self):
        for label, expected in {"Red, 6 count": (6, "red"), "Red, Bulk - 120 count": (120, "red"),
                                "Single unit": (1, ""), "Case pack of 6": (6, "")}.items():
            self.assertEqual(check.pack_label(label), expected, label)

    def test_a_numbered_size_or_a_code_is_not_a_count(self):
        for label, expected in {"CARBIDE BUR FG #6 PK 100": (100, "carbide bur fg 6"), "#10 - 25 pack": (25, "10"),
                                "POST DRILL # 6 PK 2": (2, "post drill 6"), "GOLD POST L2 PK 12": (12, "gold post l2"),
                                "Sabur Carbide Burs FG #35 10/Pk": (10, "sabur carbide burs fg 35")}.items():
            self.assertEqual(check.pack_label(label), expected, label)
        for label in ("GOLD POST L2", "Style A6 pack", "PK 2 blue"):
            self.assertIsNone(check.pack_quantity(label), label)


class Review(unittest.TestCase):
    def kinds(self, *variants):
        return [f["kind"] for f in check.review([product(*variants)])[1]]

    def test_consistent_packs_have_no_rows(self):
        self.assertEqual(self.kinds(variant("Each", "4.00", 100, "A"), variant("Case of 12", "42.00", 1200, "B")), [])

    def test_same_price_for_a_larger_pack(self):
        self.assertEqual(self.kinds(variant("Each", "4.00", 100), variant("Case of 12", "4.00", 1200)), ["same_price"])

    def test_same_weight_for_a_larger_pack(self):
        self.assertEqual(self.kinds(variant("Each", "4.00", 100), variant("Case of 12", "42.00", 100)), ["same_weight"])

    def test_larger_pack_costs_more_per_unit(self):
        self.assertEqual(self.kinds(variant("Each", "4.00", 100), variant("Case of 12", "60.00", 1200)), ["unit_price_up"])

    def test_rounding_within_two_percent_is_not_reported(self):
        self.assertEqual(self.kinds(variant("Each", "4.00", 100), variant("Case of 12", "48.50", 1200)), [])

    def test_shared_sku_and_missing_weight(self):
        self.assertEqual(self.kinds(variant("Each", "4.00", 100, "A"), variant("Case of 12", "42.00", 0, "a")),
                         ["same_sku", "weight_missing"])

    def test_packs_are_compared_only_within_the_same_other_options(self):
        rows = [dict(variant("x", "4.00", 100), option1="Red", option2="Each", title="Red / Each"),
                dict(variant("y", "4.00", 100), option1="Blue", option2="Case of 12", title="Blue / Case of 12")]
        self.assertEqual(self.kinds(*rows), [])

    def test_two_pack_labels_on_one_variant_are_left_alone(self):
        rows = [dict(variant("x", "4.00"), option1="Each", option2="12 Pack"), variant("Case of 12", "4.00")]
        self.assertEqual(self.kinds(*rows), [])

    def test_sizes_that_share_an_option_with_the_pack_are_not_compared(self):
        self.assertEqual(self.kinds(variant('8", 1000/Pkg', "20.00", 500), variant('11", 100/Pkg', "20.00", 500)), [])
        self.assertEqual(self.kinds(variant("Beige, 20/Pkg", "20.00", 500), variant("Navy, 1/Each", "20.00", 500)), [])
        self.assertEqual(self.kinds(variant('8", 100/Pkg', "20.00", 500), variant('8", 1000/Pkg', "20.00", 5000)),
                         ["same_price"])

    def test_placeholder_prices_are_not_reported(self):
        self.assertEqual(self.kinds(variant("Each", "0.01", 100), variant("Case of 12", "0.01", 1200)), [])
        self.assertEqual(self.kinds(variant("Each", "0.00", 100), variant("Case of 12", "0.00", 1200)), [])

    def test_a_store_wide_default_weight_is_left_out(self):
        filler = [dict(product(variant("Large", "9.00", 5000)), id=n, handle=f"filler-{n}") for n in range(30)]
        packs = product(variant("Each", "4.00", 5000), variant("Case of 12", "42.00", 5000))
        summary, findings = check.review(filler + [packs])
        self.assertEqual((findings, summary["default_weight_rows_left_out"]), ([], 1))
        other = product(variant("Each", "4.00", 300), variant("Case of 12", "42.00", 300))
        self.assertEqual([f["kind"] for f in check.review(filler + [other])[1]], ["same_weight"])

    def test_a_larger_pack_that_weighs_less_is_reported_at_any_size(self):
        self.assertEqual(self.kinds(variant("8 pack", "20.00", 2400), variant("12 pack", "28.00", 45)), ["lower_weight"])

    def test_near_sizes_need_more_than_a_shared_value(self):
        self.assertEqual(self.kinds(variant("10 pack", "20.00", 500), variant("12 pack", "20.00", 500)), [])
        self.assertEqual(self.kinds(variant("8 pack", "20.00", 500), variant("12 pack", "20.00", 500)),
                         ["same_price", "same_weight"])

    def test_a_missing_weight_needs_a_real_weight_beside_it(self):
        self.assertEqual(self.kinds(variant("12 Pack", "40.00", 5), variant("24 Pack", "78.00", 0)), [])

    def test_a_case_beside_a_set_is_priced_as_a_case_of_sets_before_it_is_called_dearer(self):
        self.assertEqual(self.kinds(variant("SET OF 6", "16.00", 600, "A"), variant("CASE OF 12", "156.00", 7200, "B")), [])
        self.assertEqual(self.kinds(variant("SET OF 2", "9.99", 200, "A"), variant("CASE OF 12", "144.00", 2400, "B")),
                         ["unit_price_up"])
        self.assertEqual(self.kinds(variant("Each", "5.60", 100, "A"), variant("Case of 12", "91.81", 1200, "B")),
                         ["unit_price_up"])

    def test_a_larger_pack_is_also_compared_with_the_next_one_down(self):
        rows = [variant("Each", "1.00", 100), variant("5 Pack", "4.50", 500), variant("10 Pack", "9.50", 1000)]
        text = check.review([product(*rows)])[1]
        self.assertEqual([f["kind"] for f in text], ["unit_price_up"])
        self.assertIn("more than $0.90 per unit for 5 Pack", text[0]["text"])

    def test_variants_that_cannot_be_bought_are_skipped(self):
        self.assertEqual(self.kinds(variant("Each", "4.00", 100),
                                    variant("Case of 12", "4.00", 1200, available=False)), [])

    def test_tiny_placeholder_weights_are_not_compared(self):
        self.assertEqual(self.kinds(variant("Each", "4.00", 1), variant("Case of 12", "42.00", 1)), [])

    def test_a_pattern_on_half_the_store_is_summarized_not_listed(self):
        same = [dict(product(variant("Each", "4.00", 100), variant("Case of 12", "4.00", 1200)), id=n, handle=f"p{n}")
                for n in range(3)]
        fine = [dict(product(variant("Each", "4.00", 100), variant("Case of 12", "42.00", 1200)), id=9, handle="ok")]
        summary, findings = check.review(same + fine)
        self.assertEqual((findings, summary["store_wide"]), ([], {"same_price": 3}))
        self.assertIn("3 of those products show the same pattern (one price across pack sizes)",
                      check.report("demo", summary, findings, 25))
        more = fine + [dict(fine[0], id=n, handle=f"ok{n}") for n in range(10, 13)]
        summary, findings = check.review(same[:1] + more)
        self.assertEqual(([f["kind"] for f in findings], summary["store_wide"]), (["same_price"], {}))

    def test_sizes_without_pack_labels_are_ignored(self):
        self.assertEqual(self.kinds(variant("Medium", "9.00"), variant("Large", "9.00")), [])

    def test_rows_link_to_the_larger_variant(self):
        rows = [variant("Each", "4.00", 100), dict(variant("Case of 12", "4.00", 1200), id=77)]
        finding = check.review([product(*rows)], "https://example-store.com")[1][0]
        self.assertEqual(finding["link"], "https://example-store.com/products/demo-item?variant=77")

    def test_summary_counts_products_variants_and_shared_skus(self):
        one = product(variant("Each", "4.00", 100, "A"), variant("Case of 12", "42.00", 1200, "B"))
        two = dict(product(variant("Large", "9.00", 100, "A")), id=2)
        summary = check.review([one, two])[0]
        self.assertEqual((summary["products"], summary["variants"], summary["multi_pack_products"],
                          summary["skus_on_more_than_one_product"]), (2, 3, 1, 1))


class PromotionCheck(unittest.TestCase):
    def price_pair(self, first, second, **kwargs):
        a = variant("6 Pack", "6", 100, **first)
        b = variant("12 Pack", "15", 200, **second)
        _, findings = check.review([product(a, b, **kwargs)], check_promotions=True)
        return findings[0]["promotion"]

    def test_sample_and_baseline_have_the_same_ids_and_exit(self):
        source = SAMPLE.with_name("promotion.json")
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "rows.json"
            args = ("--file", str(source), "--json", str(target))
            self.assertEqual(run(*args)[0], 1)
            before = json.loads(target.read_text())
            status, text, err = run(*args, "--check-promotions")
            self.assertEqual((status, err), (1, ""))
            after = json.loads(target.read_text())
        self.assertIn("clears at reference prices", text)
        self.assertIn("warning remains", text)
        checks = {f["larger_variant_id"]: f.pop("promotion") for f in after["findings"]}
        self.assertEqual(before, after)
        self.assertEqual(checks[12]["status"], "sensitive")
        self.assertEqual(checks[22]["status"], "persists")
        self.assertEqual(checks[22]["reference_warnings"], ["unit_price_up"])
        self.assertEqual(checks[12]["smaller_reference"], "9.00")
        self.assertEqual(checks[12]["larger_reference"], "15.00")

    def test_absent_blank_and_invalid_have_separate_outcomes(self):
        higher = {"compare_at_price": "9.00"}
        self.assertEqual(self.price_pair(higher, {})["status"], "unclear")
        for invalid in ("15.00", "14.99", "N/A", "Infinity", "NaN", "1_6", "2e2", True, [], {}):
            with self.subTest(value=invalid):
                self.assertEqual(self.price_pair(higher, {"compare_at_price": invalid})["status"], "unclear")
        self.assertEqual(self.price_pair({"compare_at_price": None}, {"compare_at_price": " "})["status"], "none")

    def test_direction_change_remains_a_warning_and_other_checks_stay_separate(self):
        a = variant("6 Pack", "6", 100, "S1", compare_at_price="16")
        b = variant("12 Pack", "15", 100, "S1", compare_at_price=None)
        _, findings = check.review([product(a, b)], check_promotions=True)
        self.assertEqual([f["kind"] for f in findings], ["same_weight", "unit_price_up", "same_sku"])
        self.assertEqual([f["kind"] for f in findings if "promotion" in f], ["unit_price_up"])
        self.assertEqual(findings[1]["promotion"]["reference_warnings"], ["lower_total"])

    def test_case_of_sets_stays_unresolved(self):
        a = variant("Set of 4", "8", 100, compare_at_price="20")
        b = variant("Case of 12", "120", 1200, compare_at_price=None)
        _, findings = check.review([product(a, b)], check_promotions=True)
        self.assertEqual(findings[0]["promotion"]["status"], "unclear")


class CommandLine(unittest.TestCase):
    def test_sample_feed_reports_every_kind_once(self):
        status, out, err = run("--file", str(SAMPLE))
        self.assertEqual((status, err), (1, ""))
        self.assertIn("5 rows to check", out)
        for text in ("priced the same", "same shipping weight", "per unit, more than", "share the SKU",
                     "has no shipping weight"):
            self.assertEqual(out.count(text), 1, text)

    def test_json_output_holds_every_row(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "rows.json"
            run("--file", str(SAMPLE), "--limit", "1", "--json", str(target))
            saved = json.loads(target.read_text())
        self.assertEqual(len(saved["findings"]), 5)
        self.assertEqual(saved["summary"]["multi_pack_products"], 3)

    def test_no_comparable_rows_discloses_the_gap(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "feed.json"
            path.write_text(json.dumps({"products": [product(variant("Each", "4.00"), variant("Large", "4.00"))]}))
            status, out, _ = run("--file", str(path))
        self.assertEqual(status, 0)
        self.assertIn("No eligible pack sizes", out)
        self.assertNotIn("No pack size disagreed", out)

    def test_bad_input_exits_two_without_a_traceback(self):
        with tempfile.TemporaryDirectory() as directory:
            broken = Path(directory) / "broken.json"
            broken.write_text("{")
            listless = Path(directory) / "listless.json"
            listless.write_text('{"products": 3}')
            for argv in (["--file", str(broken)], ["--file", str(listless)], ["--file", directory], [],
                         ["example-store.com", "--file", str(SAMPLE)], ["--file", str(SAMPLE), "--pages", "0"],
                         ["not a host"], ["localhost"], ["example-store.com", "--delay", "0"]):
                status, out, err = run(*argv)
                self.assertEqual((status, out), (2, ""), argv)
                self.assertTrue(err.startswith("storefront_pack_check: "), argv)


class Network(unittest.TestCase):
    def test_robots_rule_for_every_visitor_closes_the_feed(self):
        for robots, expected in (("User-agent: *\nDisallow: /products.json\n", False),
                                 ("User-agent: *\nDisallow: /\n", False),
                                 ("User-agent: *\nDisallow: /cart\n", True),
                                 ("User-agent: otherbot\nDisallow: /\n", True),
                                 ("User-agent: *\nDisallow:\n", True)):
            with mock.patch.object(check, "get", return_value=robots.encode()):
                self.assertIs(check.allowed("https://example-store.com"), expected, robots)

    def test_feed_pages_are_read_until_a_short_page(self):
        full = json.dumps({"products": [product(variant("Each", "4.00"))] * 250}).encode()
        last = json.dumps({"products": [product(variant("Each", "4.00"))]}).encode()
        with mock.patch.object(check, "get", side_effect=[b"", full, last]) as get, \
                mock.patch.object(check.time, "sleep") as sleep:
            base, products = check.fetch("https://Example-Store.com/collections/all", 8, 1.5)
        self.assertEqual((base, len(products)), ("https://example-store.com", 251))
        self.assertEqual(get.call_args_list[-1].args[0], "https://example-store.com/products.json?limit=250&page=2")
        sleep.assert_called_once_with(1.5)

    def test_a_page_that_is_not_a_feed_is_reported(self):
        with mock.patch.object(check, "get", side_effect=[b"", b"<html>"]):
            with self.assertRaisesRegex(check.BadInput, "no public Shopify product feed"):
                check.fetch("example-store.com", 1, 1.5)


if __name__ == "__main__":
    unittest.main()
