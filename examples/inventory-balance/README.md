# The stock total matches. Which parts moved?

The North stockroom counted 100 pieces before a system migration. The new export shows 100 as well. It has eight fewer filters and eight more belts. A buyer using those counts could order the wrong part.

[Try the four-part example in your browser](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/import-check.html?example=parts#results). That example uses one location and one unit. Use the local comparison below when the same part appears at multiple locations. All examples are fictional.

## Reconcile two locations

The South stockroom holds nine more filters, two boxes of another item and 7.25 liters of oil. The two sites together have 109 individual pieces in both exports. The box code loses its leading zeros and the oil label changes from liters to gallons.

From the repository root, run the following with Python 3.9 or later. No package installation, account or network connection is required.

```sh
python inventory_balance.py examples/inventory-balance/before.csv examples/inventory-balance/after.csv --report first-review.json
```

Expect exit code 1 and five findings. The command prints counts. Open the new JSON file locally to see the details.

| What to inspect | First export | Second export | Follow-up |
|---|---|---|---|
| FILTER-07 at North | 32 EA | 24 EA | Confirm the loss of eight against the count sheet. |
| BELT-14 at North | 16 EA | 24 EA | Confirm the gain of eight separately. |
| 001007 at South | 2 BOX | Missing | Keep the original code open until the item master confirms it. |
| 1007 at South | Absent | 2 BOX | Check whether this is a new item or a spreadsheet conversion. |
| OIL-09 at South | 7.25 L | 7.25 GAL | Confirm the unit and quantity before any conversion. |

The second FILTER-07 line belongs to South. Its quantity stays at nine. The EA subtotal in `by_unit` has gains of eight, losses of eight and a net change of zero. `offset_units` counts units where increases and decreases cancel across comparable pairs, including changes across locations. Unmatched codes and changed units stay out of the arithmetic. A zero net change cannot clear a finding.

## Check the correction

Keep the same original snapshot. Reconcile its rows against the corrected file.

```sh
python inventory_balance.py examples/inventory-balance/before.csv examples/inventory-balance/corrected.csv
```

Expect exit code 0 and seven unchanged pairs. A match only verifies these exported fields. A shared upstream error could appear in both snapshots.

## Use your own exports

1. Choose the same inventory cutoff and locations for both files. Account for real transactions in between. Keep each raw export intact.
2. Make two UTF-8 CSV copies using exactly these four column names in any order. Use one line per record and one record per combination of part and location.
   - `Part ID` and `Location` are exact text. Preserve case and leading zeros.
   - `Unit` is an exact label. Use consistent labels and pack sizes. The comparison performs no unit conversion.
   - `On hand` accepts a signed decimal with up to 38 whole digits and six places after the decimal point. Use a leading digit and omit thousands separators.
3. Check the exit code. **0** means the compared records match. **1** means review is needed. **2** means the input or output could not be used. Treat any other failure as incomplete. Blank or repeated keys stop the run. Labels with surrounding spaces, control characters or a leading `=`, `+`, `-` or `@` require review.
4. Omit `--report` for counts only. When requested, the JSON report includes identifiers, locations, quantities and record numbers counting the header as line one. Choose a new file in a private directory outside the repository. Keep exports and reports out of source control, public logs and issue attachments.

For bins and reorder limits, use the [parts import check](https://hunterworkflowconsulting.com/parts-import-check). For a separate review, [request a scope](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/import-check.html#review) with the row count, systems and target date. Leave customer data and exports out of your first message.
