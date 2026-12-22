# Which assets moved when the heat loop changed buildings?

All six IDs survive this fictional facilities import. Two rows change, but four assets need review. The pump and drive still point to the right immediate parent. Their path now starts in the wrong building.

| ID | Equipment | Approved path | First export | Check |
| --- | --- | --- | --- | --- |
| `004` | Heat loop | E / 004 | W / 004 | Verify the loop’s parent |
| `005` | Circulation pump | E / 004 / 005 | W / 004 / 005 | Recheck after fixing the loop |
| `006` | Drive | E / 004 / 005 / 006 | W / 004 / 005 / 006 | Recheck after fixing the loop |
| `007` | Air handler | E / 007 | E / 007 | Check the room change from 106 to 160 |

Start with the loop. Correcting its parent restores both downstream paths in the example. The air handler needs a separate room correction. The [corrected export](corrected.csv) also reverses the row order. All four findings clear when matched by ID.

## Run the comparison locally

Download [asset_paths.py](asset_paths.py), [source.csv](source.csv), [initial.csv](initial.csv) and [corrected.csv](corrected.csv) into one directory. From that directory run Python 3.8 or newer. The program uses the standard library and makes no network requests.

```sh
python3 asset_paths.py source.csv initial.csv corrected.csv --show-paths
```

On Windows, use `py -3` in place of `python3`. Omit `--show-paths` to keep IDs and paths out of the JSON. Record numbers begin at 1 after the header in each export. The totals count distinct IDs. An ID can still be flagged after a different field changes. Inspect both sets of findings before accepting a correction.

| First pass | Resolved | Still flagged | New | After correction |
| ---: | ---: | ---: | ---: | ---: |
| 4 | 4 | 0 | 0 | 0 |

An exit code of 0 means no differences remain in the four supplied fields and their ID paths. Code 1 means findings remain or appeared in the correction. Code 2 means the comparison could not complete. To check the example and boundary cases, download [the tests](test_asset_paths.py) and run `python3 test_asset_paths.py`.

## Use an approved sample

- Supply three UTF-8 CSV files for the same asset population. Keep the header `asset_id,parent_asset_id,name,location` in that order. Use 1–500 records and a maximum of 2,000,000 bytes per file. All four fields need 1–128 printable characters each, without surrounding whitespace.
- Use globally unique, case-sensitive IDs stored as text. Keep leading zeros. Mark a confirmed top-level asset’s parent as `ROOT`. Reserve that exact value for this purpose. Include all ancestors. Duplicate IDs, missing parents and cycles stop the comparison.
- Independently confirm authorization, coverage, field definitions and the order of the exports. The script compares IDs and fields as supplied. It cannot verify the physical installation, a successful system import or a missing asset omitted from all three files.
- Keep sensitive exports and reports on an approved device outside the repository. Do not attach private registers to an issue.

## Ask for an independent review

[Prepare a facilities import review request](https://hunterworkflowconsulting.com/facilities-import-review#request) with your approximate asset count, matching method and available exports. If you need a hierarchy check, mention parent IDs and sample boundaries in the editable inquiry. Leave actual records out of the form. Scope, access and price need confirmation before work starts.

For a simpler building and room comparison, [try the four-asset browser example](https://hunterworkflowconsulting.com/facilities-import-review#recheck). The Python example above adds parent paths.
