# Did the spreadsheet change a SKU?

A supplier sells a case of 12 under `0017` and a different item under `17`. Both codes read as 17 if the sheet treats them as numbers. This fictional return file still has six rows. Three codes changed.

## Before opening the CSV

1. [Save the six-row supplier file](https://raw.githubusercontent.com/hunterrosskonopasek-crypto/catalog-change-review/main/examples/erp-pack-staging/sku-text/original.csv) without opening and resaving it in a spreadsheet.
2. [Open Prepare your supplier CSV](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=example&utm_campaign=erp_pack_staging#prepare-file) and choose the saved file. Check that **Supplier SKU** points to **sku**. The file stays in the browser.
3. Choose **Save SKU review · Excel**. This local workbook flags four records for review. The first two share a group because their numbers could collide. The long code and the code that looks like an exponent each have a separate warning.

In Excel, use **Data → From Text/CSV → Transform Data**. Remove any automatic type change that already converted the SKU column. Set that column to **Text** before loading. If digits have already disappeared, return to the supplier’s original.

## After the return

Compare the [original](original.csv), [return](returned.csv) and [correction](corrected.csv). The independent line reference stays fixed as the rows move.

| Line | Original SKU | Returned SKU | Decision |
| --- | --- | --- | --- |
| LINE-A | `0017` | `17` | Restore the leading zeros. |
| LINE-B | `17` | `17` | Keep this separate item as written. |
| LINE-C | `1234567890123456` | `1234567890123450` | Check the final digit. |
| LINE-D | `2E5` | `200000` | Recover the literal code. |
| LINE-E and LINE-F | `B27` | `B27` | Case and each are two valid lines. |

From the root of the [source ZIP](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/archive/refs/heads/main.zip), run the first command to see the changes. The second verifies the correction even though its rows are still reordered. Python 3.9 or newer uses only its standard library.

```sh
python3 sku_roundtrip.py examples/erp-pack-staging/sku-text/original.csv examples/erp-pack-staging/sku-text/returned.csv
python3 sku_roundtrip.py examples/erp-pack-staging/sku-text/original.csv examples/erp-pack-staging/sku-text/corrected.csv
```

For an automated check, use two complete exports of the same list with the seven headers shown in the example. Give each original line its own stable `evidence_ref` independent of the SKU and row position. Keep references unchanged. Blank or repeated references make the comparison unsafe.

| Exit code | What to do |
| --- | --- |
| 0 | Every reference has the same SKU text. Continue with quantity and price checks. |
| 1 | Review changed, missing or added lines. |
| 2 | Correct an input problem. Check the header, unique references and UTF-8 encoding. Each file can contain up to 25,000 records and 8 MiB. |

Output contains counts and up to 50 record locations without codes, paths or supplier values. Record 1 is the first data row. Case and spaces matter. A matching result covers only SKU text per reference. It cannot prove why a code changed or recover a value already damaged in the original.

## When the file is ready

The browser check, workbook and comparison script are free. For repeated supplier imports, the [SKU and UOM ERP Data Pack](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=example&utm_campaign=erp_pack_staging) separates staging rows from exceptions using an offline Python validator. Edition 1 costs $299 USD for one business and requires Python 3.9 or newer. Catalog Check Pro already includes it.
