import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("asset_paths", HERE / "asset_paths.py")
asset_paths = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(asset_paths)


class AssetPathTests(unittest.TestCase):
    def setUp(self):
        self.s, self.a, self.b = [HERE / (x+".csv") for x in ("source", "initial", "corrected")]
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.local = Path(tmp.name) / "test.csv"

    def change(self, old, new):
        self.local.write_text(self.s.read_text(encoding="utf8").replace(old, new), encoding="utf8")
        return self.local

    def test_sample(self):
        r = asset_paths.review(self.s, self.a, self.b, True)
        self.assertEqual(r["totals"], dict(first=4, resolved=4, still_flagged=0, new=0, after=0))
        self.assertEqual([i["id"] for i in r["initial"]], ["004", "005", "006", "007"])
        self.assertEqual(r["initial"][2]["export_path"], ("W", "004", "005", "006"))
        self.assertEqual(r["initial"][1]["fields"], ["inherited path"])
        self.assertNotIn("006", json.dumps(asset_paths.review(self.s, self.a, self.b)))

    def test_correction_introduces_a_different_issue(self):
        fix = self.change("East block", "West block")
        r = asset_paths.review(self.s, self.a, fix)
        self.assertEqual(r["totals"], dict(first=4, resolved=4, still_flagged=0, new=1, after=1))

    def test_absent_and_extra(self):
        d = self.change("007,", "7,")
        r = asset_paths.review(self.s, d, d)
        self.assertEqual(r["totals"]["still_flagged"], 2)
        self.assertEqual([i["fields"] for i in r["corrected"]], [["missing ID"], ["unexpected ID"]])

    def test_hold(self):
        for new in ["004,006,", "004,xyz,", "004,004,", "005,E,", "004,,", " 004,E,", "ROOT,E,"]:
            with self.subTest(value=new), self.assertRaises(ValueError):
                asset_paths.review(self.s, self.change("004,E,", new), self.b)

    def test_limit(self):
        data = ",".join(asset_paths.COLUMNS)+"\n"
        data += "".join(f"{i},{i-1 if i else 'ROOT'},Pump,A\n" for i in range(500))
        self.local.write_text(data, encoding="utf8")
        self.assertEqual(len(asset_paths.read_tree(self.local)[1]["499"]), 500)
        self.local.write_text(data+"500,499,Pump,A\n", encoding="utf8")
        with self.assertRaises(ValueError):
            asset_paths.read_tree(self.local)


if __name__ == "__main__":
    unittest.main()
