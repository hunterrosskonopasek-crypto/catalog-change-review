import contextlib
import csv
import io
import json
from pathlib import Path
import random
import tempfile
import unittest

import stock_transfer as check


SAMPLE = Path(__file__).resolve().parent / "examples/stock-transfer"


class Transfers(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.paths = [self.folder / name for name in
                      ("opening.csv", "events.csv", "closing.csv", "corrected.csv")]
        for p in self.paths:
            p.write_bytes((SAMPLE / p.name).read_bytes())

    def run_cli(self, *args, code=0):
        out = io.StringIO()
        err = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            status = check.main([str(p) for p in self.paths[:3]] + list(map(str, args)))
        self.assertEqual(status, code, err.getvalue())
        for token in ("0042", "Shop-A", "E01", "private_item", self.folder.name):
            self.assertNotIn(token, out.getvalue() + err.getvalue())
        if status == 2:
            self.assertFalse(out.getvalue())
            return err.getvalue()
        return json.loads(out.getvalue())

    def edit(self, i, old, new):
        text = self.paths[i].read_text(encoding="utf-8")
        self.assertIn(old, text)
        self.paths[i].write_text(text.replace(old,new),encoding="utf-8")

    def test_six_pack_instead_of_case_offsets(self):
        self.assertNotIn("exceptions", self.run_cli())
        r = self.run_cli("--fail-on-change", "--details", code=1)
        self.assertEqual(r["skus_with_offsetting_counts"], 1)
        self.assertEqual(r["open_findings"], 2)
        self.assertEqual([e["difference_each"] for e in r["exceptions"]], [18, -18])
        self.assertEqual([e["expected_each"] for e in r["exceptions"]], [16, 36])

    def test_recheck(self):
        r = self.run_cli("--corrected", self.paths[3], "--fail-on-change")
        self.assertEqual((r["initial_skus_with_offsetting_counts"], r["cleared"], r["open_findings"]),
                         (1, 2, 0))

    def test_corrected_export_with_a_new_problem(self):
        self.edit(3, "36", "36\nShop-C,0042,0")
        r = self.run_cli("--corrected", self.paths[3], "--fail-on-change", code=1)
        self.assertEqual((r["new"], r["unexpected_rows"], r["cleared"]), (1,1,2))

    def test_different_skus_do_not_cancel(self):
        self.edit(0, "12,6,24", "12,6,24\nShop-B,42,18,6,24")
        self.edit(2, "18", "36\nShop-B,42,0")
        r = self.run_cli()
        self.assertEqual(r["open_findings"],2)
        self.assertEqual(r["skus_with_offsetting_counts"],0)

    def test_missing_zero_is_not_an_offset(self):
        self.edit(0, "12,6,24", "12,6,24\nShop-C,0042,0,6,24")
        r = self.run_cli()
        self.assertEqual((r["skus_with_offsetting_counts"], r["missing_rows"]), (0,1))

    def test_reject_bad_input_without_echo(self):
        for index, old, new in [
            (0,"12,6,24","12,5,24"), (0,"12,6,24","12,0,24"),
            (0,"Shop-B","Shop-A"), (1,"E02","E01"), (1,"case,1","case,2"),
            (1,"Shop-B","Shop-A"), (1,"Shop-B","Shop-X"), (1,"case,1","case,1.0"),
            (1,"case,1","case,0"), (1,"case,1","case,-1"), (1,"case,1","case,+1"),
            (1,"pack","private_item"), (1,"sale","refund"), (1,"0042","42"),
            (1,"Shop-A,,","Shop-A,Shop-B,"), (1,"Shop-A,"," Shop-A,"),
            (2,"Shop-B","Shop-A"), (2,"18","0000000000001"), (2,"18","private_item"),
            (2,"closing_each","qty"), (2,"18","18,1")]:
            with self.subTest(index=index,old=old,new=new):
                before = self.paths[index].read_bytes()
                self.edit(index,old,new)
                self.run_cli(code=2)
                self.paths[index].write_bytes(before)

    def test_invalid_correction_or_missing_path_stops_review(self):
        self.run_cli("--corrected", self.folder / "private_item.csv", code=2)
        self.paths[3].write_bytes(b"\xff\xfe")
        self.run_cli("--corrected", self.paths[3], code=2)
        self.paths[3].write_text("location,sku,closing_each\n",encoding="utf-8")
        self.run_cli("--corrected", self.paths[3], code=2)

    def test_two_way_transfers_bom_and_ordered_sales(self):
        self.edit(1, "case,1","case,1\nE04,transfer,0042,Shop-B,Shop-A,pack,4")
        self.paths[0].write_bytes(b"\xef\xbb\xbf"+self.paths[0].read_bytes())
        r = self.run_cli("--details")
        self.assertEqual([e["expected_each"] for e in r["exceptions"]], [40,12])
        self.edit(1,"E01,sale","E04,transfer,0042,Shop-B,Shop-A,pack,4\nE01,sale")
        self.assertIn("insufficient",self.run_cli(code=2))

    def test_repeated_balanced_sequences(self):
        rng = random.Random(652)
        stock = [250, 250, 250]
        amounts = dict(each=1,pack=6,case=24)
        with self.paths[0].open("w", encoding="utf-8", newline="") as f:
            csv.writer(f).writerows([check.OPEN]+[[i,"0042",qty,6,24] for i,qty in enumerate(stock)])
        events = []
        for i in range(110):
            a,b = rng.sample(range(3),2)
            unit = rng.choice(list(amounts))
            n = rng.randint(1,3)
            units = n * amounts[unit]
            if units>stock[a]:
                continue
            sell = rng.random() < 0.12
            stock[a] -= units
            if not sell:
                stock[b] += units
            events.append([i,"sale" if sell else "transfer","0042",a,"" if sell else b,unit,n])
        with self.paths[1].open("w",encoding="utf-8",newline="") as f:
            csv.writer(f).writerows([check.EVENT]+events)
        with self.paths[2].open("w",encoding="utf-8",newline="") as f:
            csv.writer(f).writerows([check.CLOSE]+[[i,"0042",stock[i]] for i in [2,0,1]])
        self.assertEqual(self.run_cli("--fail-on-change")["open_findings"],0)


if __name__ == "__main__":
    unittest.main()
