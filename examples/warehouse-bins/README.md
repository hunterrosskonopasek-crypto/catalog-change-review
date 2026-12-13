# Catch stock in the wrong bin before an import

A count of 17 can hide an error. In this fictional parts room, the test import moved 11 units of part `00851` from A-7 to B-4. A separate part lost two units. The checker stops the import for review in both cases.

| Part | Bin | Approved | Test | Corrected |
| --- | --- | ---: | ---: | ---: |
| 00851 | A-7 | 14 | 3 | 14 |
| 00851 | B-4 | 3 | 14 | 3 |
| 00073 | C-2 | 21 | 19 | 21 |

[Try the same example in your browser](https://hunterworkflowconsulting.com/warehouse-bin-check) or [download the source](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/archive/refs/heads/main.zip). The browser lets you see individual quantities and download a findings list without uploading stock data.

## Try the two checks locally

Run these commands from the repository root with Python 3.8 or later. The first command deliberately returns exit code 1. Run the second separately.

```sh
python3 warehouse_bins.py examples/warehouse-bins/approved.csv examples/warehouse-bins/staged.csv
```

The first check reports three bin differences on two parts. One part has the same total and one has a changed total. Look up records 1 and 2 together before making an inventory adjustment.

```sh
python3 warehouse_bins.py examples/warehouse-bins/approved.csv examples/warehouse-bins/staged.csv examples/warehouse-bins/corrected.csv
```

The second check compares the correction to the approved file. Record order has changed. All three findings clear, and the exit code is 0. A new difference in any other bin will still stop the check.

## Run it on each proposed import

In a private repository approved for your files, place this job in your workflow. Set the two paths relative to the repository root. Keep the approved snapshot under separate review. Make the import job depend on `stock-review` using `needs: stock-review` and import the same file you checked. The action reads files and prints an aggregate JSON summary. It never changes inventory.

```yaml
jobs:
  stock-review:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
        with:
          persist-credentials: false
      - uses: hunterrosskonopasek-crypto/catalog-change-review@v1.3.0
        with:
          review-mode: warehouse-bins
          before: inventory/approved.csv
          after: inventory/staged.csv
          # For a recheck, include the next line and import the corrected file.
          # corrected: inventory/corrected.csv
```

Without `review-mode`, the existing catalog check runs as usual. Leave catalog column options out of warehouse mode.

## Prepare the exports

- Use two or three separate, complete snapshots for one warehouse at the same cutoff. Quantities for each part must use the same unit. Consolidate lots into one row per part and bin in your source system first.
- Use UTF-8 CSV with `part,bin,on_hand`. The checker also accepts `PartNumber`, `ItemNumber` or `SKU`, `BinLocation`, and `QtyOnHand` or `QuantityOnHand`. Match one column per field. Column order can vary. Extra fields are ignored.
- Keep leading zeros and case in both codes. Use single-line codes without quotation marks or surrounding spaces. Use nonnegative decimal quantities with 1–18 whole digits and up to six fractional digits. A missing zero-quantity bin still counts as a difference.
- Each file can hold up to 5,000 records, 128 columns, 500,000 cells including headers and 3 MiB. Avoid blank records. Keep individual fields within Python's CSV field limit.

**More than 5,000 records?** [Request a written scope for a larger file](https://form.jotform.com/263065301224041?whatIs=Catalog&q4_textarea2=Please%20scope%20a%20warehouse%20bin%20and%20on-hand%20inventory%20comparison%20for%20a%20file%20over%205%2C000%20records.%0ASource%3A%20GitHub%20warehouse%20example%2C%20over%205%2C000%20records.%0AApproximate%20rows%20per%20file%3A%0ATarget%20test%20date%3A). Include only a rough row count and target test date in the description. Keep files, part codes and quantities private. We’ll confirm whether the review is feasible before quoting.

Keep the full snapshots together. Splitting by row number can separate two bins for the same part and hide a move between them. If the checker stops, keep the import on hold until the full comparison is complete.

## Read the result

| Exit | Meaning | Next action |
| --- | --- | --- |
| 0 | The latest file matches on the checked fields | Verify units, cutoff and other required fields before release. |
| 1 | At least one bin still differs | Read the local details and have a stock owner resolve the differences. |
| 2 | The inputs could not be compared | Correct the file or workflow settings before retrying. |

Local JSON contains part group numbers, issue types and record positions. Numbering starts at the first data row after the header. For a recheck, `cleared` refers to the staged file. `new` and `still_open` refer to the correction. Part groups only apply within one report. Add `--summary-only` to omit the record details. Neither report prints codes or stock amounts.

For a single bin per part and minimum and maximum stocking levels, [use the stock limits example](../parts_import/README.md).

## Need help reviewing the differences?

[Request a written scope for a warehouse comparison](https://form.jotform.com/263065301224041?whatIs=Catalog&q4_textarea2=Please%20scope%20a%20warehouse%20bin%20and%20on-hand%20inventory%20comparison.%0ASource%3A%20GitHub%20warehouse%20example.%0AApproximate%20row%20count%20and%20target%20test%20date%3A%20). Tell us roughly how many rows you have and when you plan to test. Keep product codes, quantities and source files out of the form.
