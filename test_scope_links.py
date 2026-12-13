"""Exercise scope boundaries without sending anything to a provider."""
import contextlib
import io
from pathlib import Path
import re
import tempfile
import unittest
from urllib.parse import parse_qs, urlsplit
from review import main


class ScopeTest(unittest.TestCase):
    def run_files(self, before, after, *options):
        with tempfile.TemporaryDirectory() as folder:
            paths = []
            for name, n in (("private_old", before), ("private_new", after)):
                path = Path(folder) / (name + ".csv")
                data = "sku,selling_unit,pack_qty\n"
                data += "".join(f"{'private_item' + str(i) if i > 50 else ''},private_case,6\n" for i in range(n))
                path.write_text(data, encoding="utf-8")
                paths.append(str(path))
            stdout, stderr = io.StringIO(), io.StringIO()
            with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                exit_code = main(["--brief", "--fail-on-change", *options, *paths])
        return exit_code, stdout.getvalue(), stderr.getvalue()

    def links(self, notice):
        answers = []
        for url in re.findall(r"https://form\.jotform\.com/[^)]+", notice):
            self.assertLess(len(url), 1500)
            parsed = urlsplit(url)
            self.assertEqual(parsed.path, "/263065301224041")
            fields = parse_qs(parsed.query, strict_parsing=True)
            self.assertEqual(set(fields), {"whatIs", "q4_textarea2"})
            self.assertEqual(fields["whatIs"], ["Catalog"])
            text, = fields["q4_textarea2"]
            self.assertNotIn("private_", text)
            answers.append(text)
        return answers

    def test_optional_counts_and_larger_side(self):
        for old, new in [(500, 500), (501, 500), (500, 501), (400, 1200)]:
            with self.subTest(old=old, new=new):
                status, plain, err = self.run_files(old, new)
                self.assertEqual((status, err), (1, ""))
                default, = self.links(plain)
                self.assertNotIn("Approved export:", default)
                status, brief, err = self.run_files(old, new, "--scope-links")
                self.assertEqual((status, err), (1, ""))
                self.assertEqual(plain.split("## Optional help")[0], brief.split("## Optional help")[0])
                self.assertIn("Opening either link shares", brief)
                full, pilot = self.links(brief)
                self.assertIn("quote for the full export", full)
                self.assertNotIn("$750", full)
                self.assertIn("$750", pilot)
                self.assertEqual("one group of up to 500" in pilot, max(old, new) > 500)
                for text in [full, pilot]:
                    self.assertIn(f"Approved export: {old} records. Proposed export: {new} records.", text)
                    self.assertIn("Missing key records: 102. Ambiguous key groups: 0.", text)
                self.assertNotIn("$299", brief)

    def test_one_ambiguous_group_not_three_errors(self):
        samples = Path(__file__).parent / "examples"
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = main(["--brief", "--scope-links", str(samples / "before.csv"), str(samples / "after.csv")])
        self.assertEqual(code, 0)
        full, pilot = self.links(out.getvalue())
        for text in (full, pilot):
            self.assertIn("Ambiguous key groups: 1. Changed records: 1.", text)
        self.assertIn("export_scope#example", out.getvalue())
        self.assertIn("sample is free", out.getvalue())

    def test_no_links_on_clean_or_invalid_input(self):
        status, brief, err = self.run_files(0, 0, "--scope-links")
        self.assertEqual((status, err), (0, ""))
        self.assertNotIn("https://", brief)
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()) as output:
            self.assertEqual(main(["--brief", "--scope-links", "absent-a.csv", "absent-b.csv"]), 2)
        self.assertEqual(output.getvalue(), "")

    def test_requires_brief(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
            main(["--scope-links", "absent-a.csv", "absent-b.csv"])
        self.assertEqual(error.exception.code, 2)
