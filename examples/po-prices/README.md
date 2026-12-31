# A purchase order that balances with two wrong prices

[Open the free price checker](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/po-check.html) and choose **See the two errors**. This fictional order uses USD. The vendor sells the same SKU by the piece and by the case.

| SKU | Ordered | Price on order | Approved per unit | Order less approved |
| --- | --- | ---: | ---: | ---: |
| 0041 | 12 pieces | $72 | $6 | +$792 |
| 0041 | 12 cases | $6 | $72 | −$792 |
| 0095 | 5 boxes | $18 | $18 | $0 |

Both totals are $1,026. A total check alone would miss both differences. Confirm units and prices against the current quote before making any change. An offset does not establish a loss.

## Recheck the correction

1. Download the [order](purchase-order.csv), [approved prices](approved-prices.csv) and [corrected order](corrected-order.csv) as raw CSV files. Keep the leading zeros in each SKU.
2. Select the first two files in the checker. Choose **Compare files** and save the review. You should see two price differences and one match.
3. Replace only the first file with the corrected order. Run the comparison again. All three lines should match. The order total stays $1,026.

For your own files, use one order and a single applicable price tier, vendor and date. Use positive whole quantities and USD unit prices. Match the unit text exactly. A repeated or missing price key needs manual review. This comparison excludes taxes and freight.

If the supplier file itself needs work, [prepare a supplier CSV](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=pack-check&utm_medium=tool&utm_campaign=supplier_import#prepare-file) before the next import.
