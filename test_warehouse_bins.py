"""Run on private synthetic CSVs. The packaged shell tests also run on Linux CI."""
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

from warehouse_bins import InputError, LIMIT, review


ROOT = Path(__file__).resolve().parent
SAMPLES = ROOT / "examples" / "warehouse-bins"
INPUTS = [SAMPLES / (name + ".csv") for name in ("approved", "staged", "corrected")]


class WarehouseChecks(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)

    def write(self, filename, rows, header="part,bin,on_hand"):
        path = self.folder / filename
        path.write_bytes((header + "\n" + rows).encode("utf-8"))
        return path

    def run_cli(self, *names):
        return subprocess.run([sys.executable, "-B", str(ROOT / "warehouse_bins.py"),
                               *map(str, names)], capture_output=True, text=True, check=False)

    def test_record_limit_and_larger_file_request(self):
        rows = "".join(f"SKU{i},A,1\n" for i in range(5000))
        at_limit = self.write("approved.csv", rows)
        same = self.write("staged.csv", rows)
        self.assertEqual(self.run_cli(at_limit, same).returncode, 0)
        larger = self.write("larger.csv", rows + "PRIVATE-CODE,B,5\n")
        stopped = self.run_cli(at_limit, larger)
        self.assertEqual(stopped.returncode, 2)
        self.assertNotIn("PRIVATE-CODE", stopped.stderr + stopped.stdout)
        guide = (SAMPLES / "README.md").read_text(encoding="utf-8")
        limits = guide.split("## Prepare the exports")[1].split("## Read the result")[0]
        link, = re.findall(r"\]\((https://[^)]*)\)", limits)
        parsed = urlsplit(link)
        self.assertEqual((parsed.scheme, parsed.netloc, parsed.path, parsed.fragment),
                         ("https", "form.jotform.com", "/263065301224041", ""))
        self.assertEqual(parse_qs(parsed.query, keep_blank_values=True, strict_parsing=True),
                         {"whatIs": ["Catalog"], "q4_textarea2": [
                             "Please scope a warehouse bin and on-hand inventory comparison for a file over 5,000 records.\n"
                             "Source: GitHub warehouse example, over 5,000 records.\n"
                             "Approximate rows per file:\nTarget test date:"]})

    def test_example_blocks_the_first_import_and_checks_the_reordered_correction(self):
        bad = self.run_cli(*INPUTS[:2])
        self.assertEqual(bad.returncode, 1)
        first = json.loads(bad.stdout)
        self.assertEqual(first["parts_same_total"], 1)
        self.assertEqual(first["parts_missing_added_or_changed_total"], 1)
        self.assertEqual(first["open_findings"], 3)
        self.assertEqual([f["part_group"] for f in first["findings"]], [1, 1, 2])
        fixed = self.run_cli(*INPUTS)
        self.assertEqual(fixed.returncode, 0)
        result = json.loads(fixed.stdout)
        self.assertEqual((result["initial_findings"], result["cleared"], result["open_findings"]), (3, 3, 0))
        self.assertTrue(all(f["file"] == "staged" and f["status"] == "cleared" for f in result["findings"]))

    def test_correction_checks_all_pairs_against_original(self):
        a = self.write("a", "X,A,3\nX,B,2")
        b = self.write("b", "X,B,5")
        c = self.write("c", "X,A,3\nX,B,1\nX,C,1")
        r = review(a, b, c)
        self.assertEqual((r["cleared"], r["new"], r["open_findings"], r["parts_same_total"]), (1, 1, 2, 1))
        self.assertEqual([(v["status"], v["approved_record"], v["export_record"]) for v in r["findings"]],
                         [("still_open", 2, 2), ("new", None, 3), ("cleared", 1, None)])
        self.assertEqual(self.run_cli(a, b, c).returncode, 1)

    def test_a_correction_can_introduce_a_new_problem_on_a_previously_clean_file(self):
        b = self.write("b", "P,A,1")
        r = review(self.write("a", "P,A,1"), b, self.write("c", "P,A,0"))
        self.assertEqual((r["initial_findings"], r["new"], r["decision"]), (0, 1, "review"))

    def test_no_float_rounding_or_compensating_mistakes(self):
        a = self.write("a", "P,A,999999999999999999.999999\nP,B,0.30")
        b = self.write("b", "P,B,0.300001\nP,A,999999999999999999.999998")
        r = review(a, b)
        self.assertEqual((r["parts_same_total"], r["open_findings"]), (1, 2))

    def test_ids_stay_exact_even_with_zero_stock(self):
        a = self.write("a", "09,A,0\nX,A,0")
        b = self.write("b", "9,A,0\nX,a,0")
        r = review(a, b)
        self.assertEqual([f["total_check"] for f in r["findings"]],
                         ["missing_part", "same_total", "unexpected_part", "same_total"])
        self.assertEqual((r["parts_same_total"], r["parts_missing_added_or_changed_total"]), (1, 2))

    def test_embedded_commas_reordered_aliases_and_leading_zeroes(self):
        a = self.write("a", '"a,b",c,2\na,"b,c",1')
        b = self.write("b", '"b,c",01.00,a,ok\r\nc,2,"a,b","a\nb"\r\n',
                       "\ufeffBinLocation,QtyOnHand,PartNumber,Note")
        self.assertEqual(review(a, b)["open_findings"], 0)

    def test_reject_ambiguous_headers_and_repeated_files(self):
        for header in ("part,sku,bin,on_hand", "part,bin,bin", "part,lot,qty", "part,bin,on_hand,"):
            with self.assertRaises(InputError):
                review(INPUTS[0], self.write("bad", "X,X,B,2", header))
        with self.assertRaises(InputError):
            review(INPUTS[0], INPUTS[1], INPUTS[0])

    def test_reject_bad_values_and_unreadable_files_without_revealing_inputs(self):
        for row in ("", "A,B,1\nA,B,1", ",B,0", "A,,2", " X,B,2", "A,B,-1", "A,B,1e5",
                    "A,B,0.0000001", "A,B,1234567890123456789", "A,B", "A,B,1\n\n",
                    'A,"B,2', 'A,"B"B,2', "A,\x00,0", "B,\u202e,0", "A,B,１２"):
            with self.subTest(row=row), self.assertRaises(InputError):
                review(INPUTS[0], self.write("bad", row))
        private = self.folder / "DO_NOT_PRINT.csv"
        for payload in (None, b"\xff\x80", b"x" * (LIMIT + 1), b"part,bin,on_hand\nDO_NOT_PRINT,A,-1"):
            if payload is not None:
                private.write_bytes(payload)
            run = self.run_cli(INPUTS[0], private)
            self.assertEqual(run.returncode, 2)
            self.assertEqual(run.stdout, "")
            self.assertNotIn("DO_NOT_PRINT", run.stderr)

    def test_no_codes_or_amounts_in_details_or_summary(self):
        a = self.write("a", "=PRIVATE,HIDDEN,892225")
        b = self.write("b", "=PRIVATE,HIDDEN,712492")
        for opts in ([], ["--summary-only"]):
            result = self.run_cli(*opts, a, b)
            self.assertEqual(result.returncode, 1)
            self.assertEqual("findings" in json.loads(result.stdout), not opts)
            self.assertNotRegex(result.stdout + result.stderr, r"PRIVATE|HIDDEN|892225|712492")

    def test_last_record_and_row_limit(self):
        rows = "".join("X,%d,0\n" % i for i in range(4999))
        a = self.write("a", rows + "X,last,1")
        b = self.write("b", rows + "X,last,2")
        self.assertEqual(review(a, b)["findings"][0]["approved_record"], 5000)
        with self.assertRaises(InputError):
            review(a, self.write("b", rows + "X,last,2\nX,extra,1"))


@unittest.skipUnless(os.name == "posix" and shutil.which("bash"), "Bash runner required")
class PackagedAction(unittest.TestCase):
    def invoke(self, **options):
        source = (ROOT / "action.yml").read_text(encoding="utf-8")
        script = source.split("      run: |\n", 1)[1]
        env = dict(os.environ, GITHUB_ACTION_PATH=str(ROOT), REVIEW_MODE="catalog",
                   BEFORE_FILE="examples/before.csv", AFTER_FILE="examples/before.csv",
                   CORRECTED_FILE="", KEY_COLUMNS="", COMPARE_COLUMNS="", PROPOSED_COMPARE_COLUMNS="")
        env.update(options)
        return subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", script],
                              cwd=ROOT, capture_output=True, text=True, env=env, check=False)

    def test_packaged_warehouse_block_and_correction(self):
        pair = dict(REVIEW_MODE="warehouse-bins", BEFORE_FILE=str(INPUTS[0]), AFTER_FILE=str(INPUTS[1]))
        first = self.invoke(**pair)
        self.assertEqual(first.returncode, 1, first.stderr)
        self.assertNotIn("findings", json.loads(first.stdout))
        final = self.invoke(**pair, CORRECTED_FILE=str(INPUTS[2]))
        self.assertEqual(final.returncode, 0, final.stderr)
        self.assertEqual(json.loads(final.stdout)["cleared"], 3)
        self.assertNotRegex(final.stdout + first.stdout, r"00851|00073|A-7")

    def test_default_catalog_and_conflicting_inputs(self):
        self.assertEqual(self.invoke().returncode, 0)
        self.assertEqual(self.invoke(AFTER_FILE="examples/after.csv").returncode, 1)
        self.assertEqual(self.invoke(CORRECTED_FILE="extra.csv").returncode, 2)
        self.assertEqual(self.invoke(REVIEW_MODE="warehouse-bins", KEY_COLUMNS="sku").returncode, 2)
        self.assertEqual(self.invoke(REVIEW_MODE="unknown").returncode, 2)
