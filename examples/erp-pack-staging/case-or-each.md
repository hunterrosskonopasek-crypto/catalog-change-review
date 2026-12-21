# Should you delete the second 00017?

A supplier sends two prices for `00017`. A case of 12 costs $30. The second price is $2.75, but its selling unit is missing. A third product has the code `17`. Treat the codes as text so the two products stay separate.

[Open the free spreadsheet check](https://hunterworkflowconsulting.com/free-25-sku-diagnostic?utm_source=github&utm_medium=readme&utm_campaign=case_or_each#sheet-panel) and paste the block below, including the headings. Choose **Check pasted rows**. These are fictional products. The check runs in your browser.

```tsv
sku	selling_unit	base_unit	base_units_per_selling_unit	price_usd_per_selling_unit	evidence_ref	approved_on
00017	CS	EA	12	30.00	DEMO-PACK-A	2026-11-01
00017		EA	1	2.75	DEMO-EACH-A	2026-11-01
17	EA	EA	1	5.20	DEMO-17	2026-11-01
```

**Using Excel?** [Download the practice workbook](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/raw/refs/heads/main/examples/erp-pack-staging/case-or-each.xlsx) and copy **B6:H9** on **Practice**. To use a CSV offline, open the [downloadable checker](../../free-tools/25-sku-diagnostic/README.md) and choose [incoming.csv](incoming.csv).

## Read the result

| Record | What to verify |
| --- | --- |
| 1 | The first `00017` is the case. Keep the pack count of 12. |
| 2 | The second `00017` needs a selling unit. The fictional reference DEMO-EACH-A confirms the $2.75 price is per piece. |
| 3 | The shorter code `17` belongs to another product. Leave its $5.20 price alone. |

The first check flags two rows with three findings. Enter `EA` in C8 of the workbook, copy the same range and run the check again. The missing unit clears. Both repeated-code warnings remain because the check looks for duplicate SKUs. The two valid rows differ by selling unit. Check which fields your destination uses to identify a product before importing.

## Compare the same quantity

Ten cases contain 120 pieces. At the example prices, ten cases cost $300 and 120 individual pieces cost $330. The $30 difference excludes freight, taxes and discounts. Actual cost depends on the supplier’s terms.

## What if you need 23 pieces?

The same two prices give a different answer when the order doesn’t divide evenly into cases. Assume the supplier lets you mix units at the listed prices.

| Order for `00017` | Pieces received | Merchandise total |
| --- | ---: | ---: |
| 23 singles | 23 | $63.25 |
| 1 case and 11 singles | 23 | $60.25 |
| 2 cases | 24 | $60.00 |

If the customer needs exactly 23 pieces, choose one case and 11 singles. If purchasing can use an extra piece, two cases cost 25 cents less. Keep the extra piece separate from the customer’s requested quantity.

[Try the case and single prices in your browser](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack#pack-choice). Turn off mixing to see what happens when the supplier accepts only one pack size per order. You can save the comparison locally. The calculator runs separately from the CSV checks.

[Compare the first two corrected rows](approved.csv) with the approved reference. The third product is a separate test of leading zeros. In the browser, open **Prepare the full file for the validator** to map a sample or download a correction list. A complete set of values still needs source approval.

For recurring imports, [try the ERP Data Pack example](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=readme&utm_campaign=case_or_each#example-checker). The $299 pack is optional. You can complete this exercise for free.
