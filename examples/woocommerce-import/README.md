# Review a WooCommerce family before import

A merchant expects black, blue and green tray variations. An agency has prepared a replacement import. These two fictional exports each contain six records. The record counts agree, but one color disappears, a different SKU appears twice and the unit on a surviving variation changes.

Download [the runnable example ZIP](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/archive/refs/heads/main.zip) and extract it. It includes the comparison tool, [source family](source-family.csv) and [proposed import](proposed-import.csv). From the extracted repository folder, run the comparison with the actual WooCommerce header names.

```sh
python3 review.py examples/woocommerce-import/source-family.csv examples/woocommerce-import/proposed-import.csv --key SKU --field Type --field "Selling unit" --after-field Type --after-field "Meta: selling_unit"
```

The command reports three findings. Record 3 changes selling unit, one SKU disappears and another appears on two proposed records. The JSON records which proposed header was compared with each approved header. Add `--fail-on-change` to stop a release for any finding.

To review the change from CASE to EACH, add `--brief --scope-links` to the command above. The brief links to the free ERP pack sample, where you can see how to handle a missing case quantity. Opening either service request shares summary counts with Jotform. The sample link contains no counts. Keep the brief private if the counts are confidential.

The optional catalog review in the brief covers up to 500 source rows. For the WooCommerce migration pilot below, count both files toward the 100-row limit.

| Reproduce the observation | Decision for the developer |
|---|---|
| Find TRAY-GREEN in source data record 4. Search the proposed SKU column for the same key. | Ask the merchant whether green should remain available or has an approved replacement identifier. |
| Filter the proposed SKU column to CLIP-10. Records 4 and 5 both match. | Establish which source row each record should represent before updating either item. |
| Compare source record 3, Selling unit, with proposed record 3, Meta: selling_unit. Both represent TRAY-BLUE. | Verify which package a customer receives before approving the change from CASE to EACH. |

Keep 000042 as text. The parent product also has a different numeric ID in each snapshot. Resolve each parent inside its own file and compare its SKU. WooCommerce documents how IDs and SKUs are used during an import. [WooCommerce CSV importer and exporter](https://woocommerce.com/document/product-csv-importer-exporter/)

## When two colors trade places

The SKU, type and selling unit can all match while a shopper gets the wrong color. In this separate five-row example, two small trays exchange colors. The large trays stay the same.

[Try the WooCommerce color swap in your browser](https://hunterworkflowconsulting.com/free-25-sku-diagnostic?utm_source=github&utm_medium=example&utm_campaign=variation_choices#compare-sample). Select **Try a WooCommerce color swap**. The mapped Type field has zero differences. The separate option check catches both swaps.

| SKU | Approved | Proposed | Decision |
| --- | --- | --- | --- |
| `000041` | Blue, Small | Red, Small | Restore Blue |
| `000042` | Red, Small | Blue, Small | Restore Red |

To reproduce the comparison, download the [approved export](variation-choices/approved.csv) and the [proposed import](variation-choices/proposed.csv). Load them as the approved source and proposed import. Keep the SKU key and Type field, then compare. Repeat with the [corrected import](variation-choices/corrected.csv) on the right. All four variations should match. The parent IDs, attribute positions and row order differ across exports. The checker resolves each parent within its own file and compares the named choices.

Keep leading zeros when you open the CSVs. For a merchant file, include the complete family within the 25-record limit. Confirm each selection in a test store before release. This example checks assignments across exports. It cannot verify a live order.

## Have a merchant import scheduled?

If the package change is intentional and you need to document its conversion before staging, the $299 SKU and UOM ERP Data Pack includes an offline validator and example files. Its free sample shows how a case with a known quantity can be staged and why a box with a missing quantity stays on hold. [Inspect the sample and purchase the pack](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=example&utm_campaign=woocommerce_import_qa#example)

HWC’s $750 prepaid migration QA pilot covers one authorized product family and up to 100 data rows combined across the two files. The agency receives an exceptions CSV, a reproducible check for each finding and a developer handoff. The agency approves changes with its merchant and controls deployment.

Include the family, each file’s row count and the planned import date in your request. The parties confirm permission, timing and a written order before HWC invoices. Keep merchant exports in the agreed private transfer channel. [View the worked findings and request the pilot](https://hunterworkflowconsulting.com/shopify-plus-pim-agency-partner-program?utm_source=github&utm_medium=marketplace&utm_campaign=woocommerce_import_qa#woocommerce-migration-qa)
