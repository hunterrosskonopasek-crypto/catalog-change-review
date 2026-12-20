# When a case scans as a single item

A receiving clerk scans a case of 12 clips. The system finds a single clip from a different product line. Receiving eight cases as eight individual pieces would leave **88 pieces missing from the count**. The two printed numbers look different and both pass their check digits.

In the fictional [incoming file](incoming.csv), record 1 has item code `290100000011`. Record 2 has case code `00290100000011`. Adding two leading zeroes to the first makes them identical. Checking one row at a time misses the collision.

**Have two labels in front of you?** [Compare one pair in your browser](https://hunterworkflowconsulting.com/catalog-hygiene-benchmark#check-title). For a supplier export, run the three checks below locally.

## Send purchasing a report

[Try the browser check](https://hunterworkflowconsulting.com/catalog-hygiene-benchmark#file-review) or [download the main ZIP](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/archive/refs/heads/main.zip), extract it and open [purchasing.html](purchasing.html) in a current browser. The offline file works by itself. Keep supplier files outside this repository.

1. Choose **Try a three-row correction**. The original holds records 1 and 2. The supplier resolved their overlap but also changed record 3. The revision holds that record for confirmation.
2. Choose **Save printable HTML report**. Open the downloaded file to print it or save a PDF. Each section uses the record order of its own file. The header is excluded. The SHA-256 fingerprint identifies the exact file version, including line endings.
3. For your own review, select the original CSV and an optional revision with the same SKUs. Choose **Check files**. The browser accepts up to 10,000 rows, 4 MiB per file and 2,048 characters per line. Use the command below for larger exports within its limits.

A reviewer could ask, “We expected changes to records 1 and 2. Was the new case barcode on record 3 intentional?” Send only through your approved business channel. Check the row numbers, reasons and file fingerprints before sharing. Reports contain no links, scripts, product fields or filenames.

## Run a review and verify the correction

[Download the repository ZIP](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/archive/refs/heads/main.zip), extract it and open the folder containing `case_codes.py`. Use Python 3.8 or later. No dependencies, account or upload are required.

```sh
python3 case_codes.py examples/case-codes/incoming.csv
python3 case_codes.py examples/case-codes/incoming.csv --corrected examples/case-codes/corrected.csv
python3 case_codes.py examples/case-codes/incoming.csv --corrected examples/case-codes/unexpected-change.csv
```

| Run | What the JSON shows | Next step |
| --- | --- | --- |
| Incoming | Records 1 and 2 share a code across packaging levels. Exit 1. | Hold both. Check the item labels, case labels and pack counts with the supplier. |
| [Corrected](corrected.csv) | The replacement case code clears the collision. Zero corrected records held. Exit 0. | Check the new assignment against supplier evidence before staging. |
| [Unexpected change](unexpected-change.csv) | The collision is gone, but the case code on previously clear record 3 changed. Exit 1. | Ask whether that second change was authorized. |

Record numbers start at 1 after each file's header. The corrected report uses the new file's order. Fixes may be reordered. Each original SKU must appear exactly once in the replacement. Exit 2 means the review could not be completed.

## Prepare your own extract

Use a local copy with exactly these four column names in any order. Keep codes as text. Include all related records in one file so two different rows can be compared.

| Column | What to supply |
| --- | --- |
| `sku` | One unique, case-sensitive key for this item and case combination. No blank keys or outside spaces. |
| `item_gtin` | The single item's 8, 12, 13 or 14 digits, including leading zeroes. |
| `case_gtin` | The GTIN for a case containing only that item. Use the same digit rules. |
| `units_per_case` | A whole number from 2 to 999999, written without separators, decimal points or leading zeroes. |

Use UTF-8 CSV with one record per line. An optional file BOM and quoted commas are supported. The limits are 100,000 data rows, 32 MiB per file and 2,048 bytes per line including its ending. Keep source files on your machine, outside public issues and repositories.

The check flags invalid formats, all-zero values, failed check digits, invalid quantities and codes used as both an item and a case. It also flags a case mapped to conflicting valid contents or quantities. Two different SKUs may legitimately represent the same contents. The checker preserves the input and compares valid codes using [GS1's 14-digit representation for XML](https://support.gs1.org/support/solutions/articles/43000734355-what-is-the-required-format-of-gtin-in-gs1-edi-standards-). It reports positions and reasons without printing source fields.

A clean result cannot establish who owns a code, whether the supplier assigned the right number, or what is physically inside a carton. Check changes to previously held rows against the original labels. Mixed assortments and nested case hierarchies need separate review.

## Take the next step

If your next job is a USD price import, [see how one supplier row becomes a staging row or an exception](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=readme&utm_campaign=catalog_change_review#example). The optional **SKU and UOM ERP Data Pack** costs $299 USD once for one business and includes the editable files and offline price validator. The barcode review above is free.

For help reviewing a full export, [request a private scope](https://form.jotform.com/263065301224041?whatIs=Catalog&q4_textarea2=Please%20scope%20a%20pre-import%20catalog%20repair.%20I%20need%20a%20quote%20for%20the%20full%20export%20and%20proposed%20corrections%20for%20my%20team%20to%20test.%20Please%20confirm%20the%20secure%20file%20route%2C%20price%20and%20timing%20before%20I%20send%20data.%0AGitHub%20Catalog%20Change%20Review.). Describe the product family and deadline. Wait for a confirmed secure transfer route before sharing any files.
