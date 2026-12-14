# When 52 units hide a stock transfer error

Two shops stock the same cans. Shop A opens with two cases of 24. Shop B has two six-packs. A customer buys one six-pack and two loose cans at Shop A. Staff then move a full case from A to B, but the closing file records a six-pack move.

| Fictional inventory | Opening | Sold | Transfer | Expected | Export | Export minus expected |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Shop A | 48 | 8 | −24 | 16 | 34 | +18 |
| Shop B | 12 | 0 | +24 | 36 | 18 | −18 |
| Both shops | 60 | 8 | 0 | 52 | 52 | 0 |

The transfer left 18 units in the wrong shop on paper. Counting 36 as missing would double-count the same difference. In your own files, verify the movement ticket and the units on both sides before changing a balance. The figures alone cannot tell you why it happened.

[Open the two-shop example](https://hunterworkflowconsulting.com/stock-transfer-check) or save [the standalone page](transfer-check.html) and open it locally. The browser example covers one item. For several items, use the CSV check below.

## Reconstruct a closing count

From the repository root, with Python 3.8 or later and no packages to install, run this fictional comparison.

```sh
python stock_transfer.py examples/stock-transfer/opening.csv examples/stock-transfer/events.csv examples/stock-transfer/closing.csv --details
```

The first comparison reports two locations to review and one SKU whose differences cancel. Now repeat with a second export.

```sh
python stock_transfer.py examples/stock-transfer/opening.csv examples/stock-transfer/events.csv examples/stock-transfer/closing.csv --corrected examples/stock-transfer/corrected.csv --fail-on-change
```

Both findings clear. A correction to one shop that creates an error elsewhere keeps the check open. Exit 2 indicates invalid input. With `--fail-on-change`, any finding still open exits 1. Otherwise a completed check exits 0. A passing result covers only the fields and events supplied.

## Prepare your files

Copy the four sample headers exactly. Use complete UTF-8 CSVs up to 3 MiB each. A record number starts at one after the header. Keep location, SKU and event IDs as text, including leading zeros. Use unique IDs without surrounding spaces. Use whole counts of up to 12 digits.

- [Opening](opening.csv) includes each location and SKU once, including zero balances. State how many individual pieces are in one pack and one case. Use positive counts and the same definitions for that SKU at all locations.
- [Events](events.csv) lists each event once in posting order. Use `sale` with an empty destination or `transfer` to a different location that already has an opening row for the SKU. Use a positive quantity of `each`, `pack` or `case`. A transfer moves the same number of units out and in. An insufficient source balance stops the check.
- [Closing](closing.csv) and [corrected](corrected.csv) are separate complete snapshots for the same cutoff, in individual pieces. Compare only a window with sales and completed transfers. Separate periods with returns, adjustments, receipts, in-transit inventory, changing pack sizes or fractional quantities.

Run with private files locally. The default output contains counts and fixed labels. `--details` adds row positions and quantities for the open findings. Keep those results private. No file is uploaded and no inventory is changed.

For stock positions within a single warehouse, use the [part and bin comparison](../warehouse-bins/README.md). For a broader review, [check a catalog sample](https://hunterworkflowconsulting.com/catalog-file-check).
