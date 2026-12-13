"""Protect the recheck, disclosure boundary and packaged job output."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from catalog_brief import build

ROOT = Path(__file__).resolve().parent
SAMPLE = ROOT / "examples" / "catalog-recheck"
BASE, FIRST, REVISION, CHECKED = [SAMPLE / (n + ".csv") for n in ("approved", "proposal", "revision", "checked")]


class Recheck(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.destination = self.folder / "summary.md"

    def file(self, name, rows, header="sku,selling_unit,pack_qty"):
        p = self.folder / ("private_" + name + ".csv")
        p.write_text(header + "\n" + rows, encoding="utf-8")
        return p

    def test_identical_totals_different_keys(self):
        result, text = build(BASE, FIRST, REVISION)
        self.assertEqual(result, dict(initial_findings=1, open_findings=1, newly_flagged=1,
                                      still_flagged=0, no_longer_flagged=1))
        self.assertIn("new differences", text)
        self.assertNotRegex(text, "https:|0017|pack_qty|selling_unit|case,6")

    def test_renamed_fields_compound_keys_and_repeated_records(self):
        a = self.file("base", "01,each,1\n01,case,2\n", "private_id,unit,size")
        b = self.file("first", "01,case,4\n01,each,1\n01,case,6\n", "private_id,unit,new_size")
        c = self.file("last", "01,each,1\n01,case,5\n", "private_id,unit,new_size")
        res, text = build(a, b, c, key=["private_id", "unit"], fields=["size"], after_fields=["new_size"])
        self.assertEqual(res["still_flagged"], 1)
        self.assertEqual(res["newly_flagged"], 0)
        self.assertNotRegex(text, "private_|new_size|01,each")

    def test_missing_identity_suppresses_movement_on_either_side(self):
        missing = self.file("blank", " ,private_unit,1")
        for args in ((BASE, FIRST, missing), (BASE, missing, CHECKED), (missing, FIRST, CHECKED)):
            res, text = build(*args)
            self.assertIsNone(res["newly_flagged"])
            self.assertIsNone(res["still_flagged"])
            self.assertIsNone(res["no_longer_flagged"])
            self.assertIn("incomplete keys", text)
            self.assertNotIn("private_", text)

    def test_scope_uses_current_files_and_no_counts(self):
        for count in (500, 501):
            path = self.file(str(count), "private_sku,private_unit,2\n" * count)
            _, text = build(BASE, FIRST, path, help_links=True)
            self.assertEqual("$750" in text, count == 500)
            self.assertEqual("full-file" in text, count == 501)
            self.assertNotIn(str(count) + "%20records", text)
            self.assertNotRegex(text, "export_scope|private_")
        _, text = build(BASE, FIRST, REVISION, help_links=True)
        self.assertIn("export_scope#example", text)
        self.assertNotIn("https://", build(BASE, FIRST, CHECKED, help_links=True)[1])

    def run_cli(self, *paths, destination=None):
        env = dict(os.environ, GITHUB_STEP_SUMMARY=str(destination or self.destination))
        return subprocess.run([sys.executable, "-B", str(ROOT / "catalog_brief.py"), "--action", "--",
                               *map(str, paths)], env=env, capture_output=True, text=True)

    def test_summary_appends_and_exits_on_last(self):
        self.destination.write_text("Earlier\n", encoding="utf-8")
        for paths, status in (((BASE, FIRST), 1), ((BASE, FIRST, REVISION), 1), ((BASE, FIRST, CHECKED), 0)):
            run = self.run_cli(*paths)
            self.assertEqual(run.returncode, status, run.stderr)
            self.assertEqual(json.loads(run.stdout), build(*paths)[0])
        text = self.destination.read_text(encoding="utf-8")
        self.assertTrue(text.startswith("Earlier\n"))
        self.assertEqual(text.count("# Catalog recheck"), 2)
        self.assertNotRegex(text, "https:|0017|pack_qty|selling_unit")

    def test_reject_bad_initial_file_or_alias_before_writing(self):
        empty = self.file("header", "")
        invalid = self.file("broken", "private_sku,unit")
        good = self.file("good", "private_sku,unit,2")
        data = good.read_bytes()
        for source in (empty, invalid, BASE, CHECKED, self.folder / "private_missing"):
            run = self.run_cli(BASE, source, CHECKED)
            self.assertEqual((run.returncode, run.stdout), (2, ""))
            self.assertNotIn("private_", run.stderr)
        self.assertFalse(self.destination.exists())
        self.assertEqual(self.run_cli(BASE, FIRST, good, destination=good).returncode, 2)
        self.assertEqual(data, good.read_bytes())

    @unittest.skipUnless(os.name == "posix" and shutil.which("bash"), "Bash runner required")
    def test_packaged_action_summary_and_invalid_correction(self):
        script = (ROOT / "action.yml").read_text(encoding="utf-8").split("      run: |\n", 1)[1]
        for revision, code in (("", 1), (REVISION, 1), (CHECKED, 0), (FIRST, 2)):
            env = dict(os.environ, GITHUB_ACTION_PATH=str(ROOT), BEFORE_FILE=str(BASE), AFTER_FILE=str(FIRST),
                       KEY_COLUMNS="sku\r\n", COMPARE_COLUMNS="selling_unit\r\npack_qty\r\n",
                       PROPOSED_COMPARE_COLUMNS="", REVIEW_MODE="catalog-brief", CORRECTED_FILE=str(revision),
                       GITHUB_STEP_SUMMARY=str(self.destination))
            run = subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", script],
                                 cwd=ROOT, env=env, capture_output=True, text=True)
            self.assertEqual(run.returncode, code, run.stderr)
            if code != 2:
                self.assertEqual(json.loads(run.stdout), build(BASE, FIRST, revision or None)[0])
        self.assertIn("Newly flagged keys", self.destination.read_text(encoding="utf-8"))
