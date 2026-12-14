import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from urllib.parse import parse_qs, urlsplit

from cart_order import BadInput, compare, HEADER, MAX_BYTES

ROOT = Path(__file__).parent.resolve()
SAMPLES = ROOT / "examples" / "cart-order"
CART, ORDER, FIXED = (SAMPLES / (s + ".csv") for s in ("cart", "order", "corrected"))
COLUMNS = ",".join(HEADER) + "\n"
ROW = "DEMO,01,00017,2,12,96.00\n"


class CartChecks(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name)
        self.a = self.write("a", ROW)

    def write(self, name, rows):
        path = self.path / name
        path.write_bytes((COLUMNS + rows).encode())
        return path

    def test_offsetting_errors(self):
        r = compare(CART, ORDER)
        self.assertEqual([d["order_minus_cart"] for d in r["differences"]],
                         [{"pieces": -22}, {"pieces": 22}])
        self.assertEqual(r["equivalent_pack_changes"], [
            dict(cart_record=4, order_record=2, cart_pack=6, order_pack=1)])
        fixed = compare(CART, FIXED)
        self.assertEqual(fixed["differences"], [])
        self.assertEqual(len(fixed["equivalent_pack_changes"]), 2)

    def test_same_sku_multiple_lines(self):
        other = "DEMO,02,00017,5,1,0\n"
        cart = self.write("left", ROW + other)
        order = self.write("right", other + ROW.replace("96.00", "96"))
        self.assertEqual(compare(cart, order)["differences"], [])

    def test_changed_sku_and_identifiers(self):
        sku = compare(self.a, self.write("b", ROW.replace("00017", "17")))
        self.assertEqual(sku["differences"][0]["reasons"], ["different_sku"])
        lines = compare(self.a, self.write("c", ROW.replace(",01,", ",1,")))
        self.assertEqual([d["reasons"] for d in lines["differences"]],
                         [["missing_line"], ["extra_line"]])
        self.assertNotIn("DEMO", json.dumps(lines))

    def test_measurements_are_exact(self):
        b = self.write("b", "DEMO,01,00017,23,1,95.99\n")
        self.assertEqual(compare(self.a, b)["differences"][0]["order_minus_cart"],
                         {"pieces": -1, "cents": -1})
        c = self.write("c", "DEMO,01,00017,999999,999999,99999999.99\n")
        self.assertEqual(compare(self.a, c)["differences"][0]["order_minus_cart"],
                         {"pieces": 999999**2 - 24, "cents": 9999999999 - 9600})
        self.assertEqual(compare(self.a, self.write("d", ROW.replace("96.00", "96.1")))
                         ["differences"][0]["order_minus_cart"], {"cents": 10})

    def test_bad_records(self):
        for rows in ("", ROW + ROW, ROW.replace("DEMO", "other"), ROW + "other,02,s,1,1,0\n",
                     ROW.replace("01", " 01"), ROW.replace("00017", ""), ROW + "\n",
                     ROW.strip() + ",extra", ROW.replace("00017", '"unterminated'),
                     ROW.replace("00017", "a\x00b"), ROW.replace("00017", "a" * 129)):
            with self.subTest(rows=rows), self.assertRaises(BadInput):
                compare(self.a, self.write("b", rows))

    def test_invalid_numbers(self):
        for bad in ("-1", "1e3", "٠", " 2", "", "NaN", "2.", "+3", "0.001", "100000000"):
            with self.subTest(bad=bad), self.assertRaises(BadInput):
                compare(self.a, self.write("b", ROW.replace("96.00", bad)))
        for bad in ("0", "00000", "1.0", "9e4", "-12", "1000000"):
            with self.subTest(bad=bad), self.assertRaises(BadInput):
                compare(self.a, self.write("b", ROW.replace(",12,", "," + bad + ",")))

    def test_file_boundaries(self):
        rows = "".join("DEMO,%s,S,1,1,0\n" % n for n in range(25))
        b = self.write("b", rows)
        self.assertEqual(compare(b, self.write("copy", rows))["order_lines"], 25)
        with self.assertRaises(BadInput):
            compare(self.a, self.write("c", rows + "DEMO,last,S,1,1,0\n"))
        for raw in (b"x" * (MAX_BYTES + 1), b"\xff", b"sku\n", b""):
            b.write_bytes(raw)
            with self.assertRaises(BadInput):
                compare(self.a, b)
        b.write_bytes(("\ufeff" + COLUMNS + ROW).replace("\n", "\r\n").encode())
        self.assertEqual(compare(self.a, b)["differences"], [])

    def test_exit_codes(self):
        for path, expected in ((ORDER, 1), (FIXED, 0), (self.path / "private", 2)):
            result = subprocess.run([sys.executable, "-B", str(ROOT / "cart_order.py"),
                                     str(CART), str(path)], capture_output=True)
            self.assertEqual(result.returncode, expected)
            if expected == 2:
                self.assertEqual(result.stdout, b"")
                self.assertNotIn(b"private", result.stderr)
                self.assertIn("error", json.loads(result.stderr))
            else:
                self.assertEqual(bool(json.loads(result.stdout)["differences"]), bool(expected))

    def test_latest_comparison_uses_the_original_cart(self):
        final = compare(CART, ORDER, FIXED)
        self.assertEqual(final["differences"], [])
        self.assertEqual((final["initial_findings"], final["open_findings"],
                          final["cleared"], final["new"]), (2, 0, 2, 0))
        self.assertEqual(len(final["equivalent_pack_changes"]), 2)
        reverse = compare(CART, FIXED, ORDER, summary_only=True)
        self.assertEqual(reverse, dict(cart_lines=3, order_lines=3, initial_findings=0,
                                       open_findings=2, cleared=0, new=2, equivalent_pack_changes=1))

    def test_line_counts_follow_identity_across_two_complete_exports(self):
        b = "DEMO,02,99999,2,12,96.00\n"
        c = "DEMO,03,00017,2,12,96.00\n"
        cart = self.write("cart", ROW + b + c)
        order = self.write("order", (b + ROW).replace("96.00", "96.01"))
        corrected = self.write("correction", ROW + b.replace("96.00", "99.50")
                               + c + "DEMO,04,00017,2,12,96.00\n")
        current = compare(cart, order, corrected)
        self.assertEqual((current["initial_findings"], current["open_findings"],
                          current["cleared"], current["new"]), (3, 2, 2, 1))
        self.assertEqual([d["reasons"] for d in current["differences"]],
                         [["cents"], ["extra_line"]])
        self.assertEqual(current["differences"][0]["order_record"], 3)

    def test_repeated_files_and_bad_corrections_are_rejected(self):
        for files in ((CART, CART), (CART, ORDER, CART), (CART, ORDER, ORDER),
                      (CART, ORDER, self.a), (CART, self.a, FIXED),
                      (CART, self.path, FIXED), (CART, ORDER, self.path / "missing")):
            with self.subTest(files=files), self.assertRaises(BadInput):
                compare(*files)

    def test_summary_reveals_only_counts_including_for_sensitive_deltas(self):
        cart = self.write("secret cart", ROW + "DEMO,02,PRIVATE,2,316,275.00\n")
        order = self.write("secret order", "DEMO,02,PRIVATE,632,1,275.00\n"
                           + ROW.replace("96.00", "8888.99"))
        for path, status in [(order, 1), (self.write("secret bad", ROW + ROW), 2),
                             (self.path / "secret missing", 2)]:
            run = subprocess.run([sys.executable, "-B", str(ROOT / "cart_order.py"),
                                  "--summary-only", "--", str(cart), str(path)],
                                 capture_output=True, text=True)
            self.assertEqual(run.returncode, status, run.stderr)
            self.assertNotRegex(run.stdout + run.stderr, "secret|PRIVATE|DEMO|316|632|879299|record")
            if status == 1:
                self.assertEqual(json.loads(run.stdout),
                                 dict(cart_lines=2, order_lines=2, initial_findings=1,
                                      open_findings=1, cleared=0, new=0, equivalent_pack_changes=1))
            else:
                self.assertEqual(run.stdout, "")
                self.assertIn("error", json.loads(run.stderr))

    def test_summary_cli_exits_on_the_last_export_and_rejects_invalid_first_order(self):
        for order, correction, status in [(ORDER, FIXED, 0), (FIXED, ORDER, 1),
                                          (self.a, FIXED, 2), (ORDER, ORDER, 2)]:
            run = subprocess.run([sys.executable, "-B", str(ROOT / "cart_order.py"),
                                  "--summary-only", "--", str(CART), str(order), str(correction)],
                                 capture_output=True, text=True)
            self.assertEqual(run.returncode, status, run.stderr)
            if status != 2:
                self.assertEqual(json.loads(run.stdout),
                                 compare(CART, order, correction, summary_only=True))

    def brief(self, *files, status=1):
        run = subprocess.run([sys.executable, "-B", str(ROOT / "cart_order.py"), "--brief",
                              "--", *map(str, files)], capture_output=True, text=True)
        self.assertEqual(run.returncode, status, run.stderr)
        if status == 2:
            self.assertEqual(run.stdout, "")
            self.assertEqual(json.loads(run.stderr), {"error": "Check cart and order inputs"})
        else:
            self.assertEqual(run.stderr, "")
        return run.stdout

    def test_brief_catches_offsets_and_removes_request_after_correction(self):
        first = self.brief(CART, ORDER)
        self.assertIn("Different piece count (2)", first)
        self.assertIn("cancel out in the total piece count", first)
        self.assertNotIn("dollar amount", first)
        self.assertNotRegex(first, r"TEST7|00017|00421|00168|22 pieces|\$149")
        fixed = self.brief(CART, ORDER, FIXED, status=0)
        self.assertIn("| 2 | 2 | 0 | 0 |", fixed)
        self.assertIn("Pack changes with matching pieces and amounts** 2", fixed)
        self.assertIn("does not authorize shipment", fixed)
        self.assertNotRegex(fixed, r"cancel out|Jotform|https://|Different piece count")

    def test_brief_checks_both_dimensions_without_double_counting(self):
        b = "DEMO,02,00168,1,3,7.00\n"
        cart = self.write("cart", ROW + b)
        order = self.write("order", ROW.replace("96.00", "96.01") +
                           b.replace(",3,7.00", ",4,6.99"))
        brief = self.brief(cart, order)
        self.assertIn("original cart** 2", brief)
        self.assertIn("Different piece count (1)", brief)
        self.assertIn("Different line total (2)", brief)
        self.assertIn("counts once", brief)
        self.assertIn("cancel out in the total dollar amount", brief)
        self.assertNotIn("cancel out in the total piece count", brief)

    def test_brief_rechecks_identity_before_reporting_equal_totals(self):
        cart = self.write("cart", ROW + "DEMO,02,00168,1,3,7.00\nDEMO,03,00555,1,4,5.00\n")
        order = self.write("order", ROW.replace("96.00", "96.01") +
                           "DEMO,02,00168,1,3,6.99\nDEMO,03,wrong,1,4,5.00\n")
        changed = self.write("changed", ROW + "DEMO,02,other,1,3,6.99\nDEMO,04,00555,1,4,5.00\n")
        self.assertNotIn("cancel out", self.brief(cart, order))
        brief = self.brief(cart, order, changed)
        self.assertIn("| 3 | 1 | 1 | 2 |", brief)
        for reason in ("Missing from the order", "Only in the order", "Different SKU"):
            self.assertIn(reason + " (1)", brief)
        self.assertIn("different reason", brief)
        self.assertNotRegex(brief, r"cancel out|Different line total|wrong|other")

    def test_brief_inquiry_is_fixed_and_contains_no_input_values(self):
        cart = self.write("private_cart", "private_cart_id,private_line,secret_sku,1,614,8888.00\n")
        order = self.write("private_order", "private_cart_id,private_line,secret_sku,1,664,5555.00\n")
        urls = []
        for brief in (self.brief(cart, order), self.brief(CART, FIXED, ORDER)):
            self.assertNotRegex(brief, r"private_|secret_sku|614|664|8888|5555|333300|_record")
            url, = re.findall(r"https://[^)]+", brief)
            urls.append(url)
        self.assertEqual(urls[0], urls[1])
        parsed = urlsplit(urls[0])
        self.assertEqual((parsed.netloc, parsed.path, parsed.fragment),
                         ("form.jotform.com", "/263065301224041", ""))
        fields = parse_qs(parsed.query, strict_parsing=True)
        self.assertEqual(set(fields), {"whatIs", "q4_textarea2"})
        self.assertEqual(fields["whatIs"], ["Catalog"])
        text, = fields["q4_textarea2"]
        self.assertIn("GitHub cart-to-ERP brief", text)
        self.assertNotRegex(text, r"\d|private_|secret_sku|TEST7")

    def test_brief_rejects_invalid_exports_and_conflicting_modes(self):
        self.brief(CART, ORDER, ORDER, status=2)
        self.brief(CART, self.path / "private_missing", FIXED, status=2)
        self.brief(CART, self.a, status=2)
        run = subprocess.run([sys.executable, "-B", str(ROOT / "cart_order.py"), "--brief",
                              "--summary-only", str(CART), str(ORDER)], capture_output=True, text=True)
        self.assertEqual((run.returncode, run.stdout), (2, ""))


class SummaryDestination(unittest.TestCase):
    def run_brief(self, destination, *files):
        env = dict(os.environ)
        env.pop("GITHUB_STEP_SUMMARY", None)
        if destination is not None:
            env["GITHUB_STEP_SUMMARY"] = str(destination)
        return subprocess.run([sys.executable, "-B", str(ROOT / "cart_order.py"), "--action", "--",
                               *map(str, files)], env=env, capture_output=True, text=True)

    def test_summary_is_private_and_preserves_previous_steps(self):
        with tempfile.TemporaryDirectory() as temp:
            summary = Path(temp) / "summary"
            for correction, status in ((None, 1), (FIXED, 0)):
                summary.write_text("Previous step\n", encoding="utf-8")
                files = [CART, ORDER] + ([correction] if correction else [])
                run = self.run_brief(summary, *files)
                self.assertEqual(run.returncode, status, run.stderr)
                self.assertEqual(json.loads(run.stdout), compare(CART, ORDER, correction, True))
                text = summary.read_text(encoding="utf-8")
                self.assertTrue(text.startswith("Previous step\n\n# Cart and ERP"))
                self.assertEqual("https://form.jotform.com/" in text, bool(status))
                self.assertNotRegex(text + run.stderr + run.stdout, r"00017|00421|TEST7|96\.00|cart_record")

    def test_missing_or_shared_destination_and_bad_exports_leave_files_intact(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            local = [folder / p.name for p in (CART, ORDER, FIXED)]
            for source, target in zip((CART, ORDER, FIXED), local):
                shutil.copyfile(source, target)
            missing = folder / "private_missing"
            for dest in [None, folder, missing] + local:
                run = self.run_brief(dest, *local)
                self.assertEqual((run.returncode, run.stdout), (2, ""))
                self.assertNotIn("private_missing", run.stderr)
            self.assertFalse(missing.exists())
            self.assertEqual([f.read_bytes() for f in local], [f.read_bytes() for f in (CART, ORDER, FIXED)])
            summary = folder / "summary"
            summary.touch()
            run = self.run_brief(summary, CART, missing, FIXED)
            self.assertEqual((run.returncode, run.stdout, summary.read_bytes()), (2, "", b""))
            self.assertNotIn("private_missing", run.stderr)


@unittest.skipUnless(os.name == "posix" and shutil.which("bash"), "Bash runner required")
class PackagedCartAction(unittest.TestCase):
    def invoke(self, **overrides):
        source = (ROOT / "action.yml").read_text(encoding="utf-8")
        script = source.split("      run: |\n", 1)[1]
        env = dict(os.environ, GITHUB_ACTION_PATH=str(ROOT), REVIEW_MODE="cart-order",
                   BEFORE_FILE=str(CART), AFTER_FILE=str(ORDER), CORRECTED_FILE="",
                   KEY_COLUMNS="", COMPARE_COLUMNS="", PROPOSED_COMPARE_COLUMNS="")
        env.update(overrides)
        return subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", script],
                              cwd=ROOT, capture_output=True, text=True, env=env, check=False)

    def test_cart_action_returns_only_counts_and_honors_the_last_export(self):
        for order, corrected, status in ((ORDER, None, 1), (ORDER, FIXED, 0), (FIXED, ORDER, 1)):
            run = self.invoke(AFTER_FILE=str(order), CORRECTED_FILE=str(corrected or ""))
            self.assertEqual(run.returncode, status, run.stderr)
            self.assertEqual(json.loads(run.stdout), compare(CART, order, corrected, True))
            self.assertNotRegex(run.stdout + run.stderr, "TEST7|00017|00421|cart_pack|record|pieces")

    def test_cart_action_blocks_conflicts_and_repeated_paths(self):
        for inputs in ({"KEY_COLUMNS": "line_id"}, {"COMPARE_COLUMNS": "sku"},
                       {"PROPOSED_COMPARE_COLUMNS": "sku"}, {"CORRECTED_FILE": str(ORDER)},
                       {"AFTER_FILE": str(CART)}, {"AFTER_FILE": "--hidden-input"}):
            run = self.invoke(**inputs)
            self.assertEqual(run.returncode, 2, run.stderr)
            self.assertEqual(run.stdout, "")
            self.assertNotIn("--hidden-input", run.stderr)

    def test_cart_brief_in_action(self):
        with tempfile.TemporaryDirectory() as temp:
            summary = Path(temp) / "summary"
            summary.touch()
            for correction, code in ((None, 1), (FIXED, 0), (ORDER, 2)):
                summary.write_bytes(b"")
                run = self.invoke(REVIEW_MODE="cart-brief", GITHUB_STEP_SUMMARY=str(summary),
                                  CORRECTED_FILE=str(correction or ""))
                self.assertEqual(run.returncode, code, run.stderr)
                if code == 2:
                    self.assertEqual((summary.read_bytes(), run.stdout), (b"", ""))
                else:
                    self.assertEqual(json.loads(run.stdout), compare(CART, ORDER, correction, True))
                    self.assertEqual("https://" in summary.read_text(encoding="utf-8"), bool(code))
            for settings in ({"KEY_COLUMNS": "sku"}, {"AFTER_FILE": "--private-input"}):
                run = self.invoke(REVIEW_MODE="cart-brief", GITHUB_STEP_SUMMARY=str(summary), **settings)
                self.assertEqual((run.returncode, run.stdout, summary.read_bytes()), (2, "", b""))
                self.assertNotIn("--private-input", run.stderr)
