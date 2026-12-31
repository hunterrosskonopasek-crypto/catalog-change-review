# ERPNext buying prices · Is the $72 case available on January 15?

The supplier quoted $6 per piece and $72 for a case of 12. Both prices survived the migration. The case now points to a different supplier and starts February 1. A buyer checking the January 15 order would miss both problems by comparing prices alone.

[Download the offline example and checker](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/raw/refs/heads/main/examples/erpnext-buying-prices/buying-price-check.zip) · [Prepare a four-column price list in your browser](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/supplier-cost.html#prepare)

| Fictional check for PART-41 | Supplier | Unit | USD rate | Valid from | Valid to |
| --- | --- | --- | ---: | --- | --- |
| Approved | Harbor Parts | Each | 6.00 | Jan 1, 2027 | Mar 31, 2027 |
| Approved | Harbor Parts | Case | 72.00 | Jan 1, 2027 | Mar 31, 2027 |
| Proposed | Harbor Parts | Each | 6.00 | Jan 1, 2027 | Mar 31, 2027 |
| Proposed | Harbor Supply | Case | 72.00 | Feb 1, 2027 | Mar 31, 2027 |

## Run the two-minute check

Extract the ZIP and open a terminal in its folder. Use Python 3.9 or later. The script needs no packages, sign-in, internet connection or ERP credentials. On Windows you can replace `python` with `py`.

```sh
python review_prices.py staging.csv mapping.csv proposed.csv --on 2027-01-15
python review_prices.py staging.csv mapping.csv corrected.csv --on 2027-01-15
```

The first command should exit with code 1 and flag proposed record 2 for supplier and validity dates. The second should exit with code 0 and match both records even though their order changed. Exit code 2 means the inputs need attention. Numbers in the report count data records after the header. The script prints JSON to your terminal and leaves the files alone.

## Use your own records

Prepare three UTF-8 CSVs with the exact headings in the example. Use one supplier, one USD buying list and one applicable period per item and unit. Keep SKUs as text. Split out tiers, sites, batches and other periods before comparing.

1. [staging.csv](staging.csv) contains the price for one selling unit and its quote reference. Check the pack count and price basis against the source first. The example keeps the two approved prices for supplier SKU `0041`. The box with an unknown count from the [free example](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/supplier-cost.html) stays out of staging.
2. [mapping.csv](mapping.csv) records the independently approved supplier, buying list, item code, unit and inclusive validity dates for each SKU and selling unit. Look these up separately from the proposed export. A quote approval date can precede its effective date. Keep the original reference on each row.
3. [proposed.csv](proposed.csv) contains the corresponding prices copied from your proposed import or test export. Use the exact internal item and unit labels. [corrected.csv](corrected.csv) shows a second pass after review.

The comparison checks the evidence reference, supplier, item and unit pairing, list, validity window, currency and rate. It accepts plain nonnegative prices with up to six decimals. Different cases, leading zeros and punctuation are significant. A missing pair and an unexpected pair are reported separately. Duplicate keys stop the check. Review the proposed record before deciding which source is right.

These are independent review files. Download the [Data Import template from your own ERPNext site](https://docs.frappe.io/erpnext/data-import) before mapping fields. Review the [Item Price settings](https://docs.frappe.io/erpnext/item-price) and [price list behavior](https://docs.frappe.io/erpnext/price-lists) with your administrator. Confirm the quantity represented by each UOM in the item master and test the actual order in a staging environment. This check cannot verify the mapping itself, pack conversions, discounts, taxes, pricing rule priority or the rate an ERP will ultimately select. It never uploads data or approves an import.

## If you start with a raw supplier price list

For a one-time check, use the examples above for free. For recurring USD files, the [SKU and UOM ERP Data Pack, Edition 1](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=example&utm_campaign=erp_pack_staging#prepare-file) creates the staging and exception CSVs locally with Python 3.9+. It costs **$299 once for one legal entity**. Catalog Check Pro includes the pack. Your team supplies the independent mapping and approves the import. Implementation and custom work are separate.

[Ask about mapping a buying price list](https://form.jotform.com/263065301224041?whatIs=Import%20check&q4_textarea2=I%20used%20the%20HWC%20buying%20price%20check.%20Can%20you%20help%20me%20map%20supplier%20prices%20and%20validity%20dates%20for%20an%20ERPNext%20import%3F) without sending a file. The request is editable before submission.

Hunter & Co. Workflow Consulting LLC · Independent example. No affiliation with Frappe or ERPNext.
