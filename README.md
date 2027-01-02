# Catalog Change Review

**Pre-Import CI/CD Gate for B2B PIM & ERP Feeds**

Compare two supplier CSVs before importing a new price list. The [free GitHub Action](#use-in-github-actions) flags changes to selling units and pack sizes. [Run the example locally](#try-the-example).

## Does $30 buy one piece or a case of 12?

In this fictional [supplier CSV](https://hunterworkflowconsulting.com/erp-pack-preview/supplier.csv), SKU `00017` has two valid prices. Matching on SKU alone can put a case price on a single piece.

| Supplier row | Price | Cost for 24 pieces | Import decision |
| --- | ---: | ---: | --- |
| `00017` · case of 12 | $30.00 | $60.00 | Keep the case price |
| `00017` · each | $2.75 | $66.00 | Keep the single price |
| `H-10` · box | $19.20 | Unknown | Ask how many pieces are in a box |

[Inspect the two rows ready for staging](https://hunterworkflowconsulting.com/erp-pack-preview/import-staging.csv) · [See why the box was held](https://hunterworkflowconsulting.com/erp-pack-preview/exceptions.csv)

**What if the $30 case drops to ten pieces?** For 120 pieces, cases now cost $360 and singles cost $330. [Compare both quotes locally](examples/erp-pack-staging/README.md#when-the-case-price-stays-flat) before changing an order.

**Did freight move into the case price?** [Compare two quotes by piece](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/case-freight/). Separate the product cost from freight and see which figure you still need from the supplier. You can run the check in your browser without uploading a price list.

**Would a 3% alert catch a move from $10 to $10.20 to $10.40?** Neither step reaches the threshold. [Check the cumulative change](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/price-drift/) per piece on up to 3,000 items. The example shows $240 more for 600 pieces. The check runs locally in the browser.

**Quoted per hundred or thousand?** At $74.69 per 1,000 feet, rounding each foot to $0.07 drops $46.90 from a 10,000-foot order. [Check five fictional electrical supply rows](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/blob/main/examples/electrical-prices/README.md) or [convert a supplier CSV in your browser](https://hunterworkflowconsulting.com/supplier-price-basis).

**Have one supplier file to prepare?** The SKU and UOM ERP Data Pack splits a USD price list into a staging CSV and a list of exceptions on your computer. It requires Python 3.9 or later. You review the exceptions and map the fields to your ERP.

**[Get the offline ERP Data Pack · $299 once for one business](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=marketplace&utm_campaign=case_each)** · Guest checkout and download through Gumroad. Catalog Check Pro subscribers already have the pack.

## More catalog examples

**Updating Odoo vendor prices?** A case of 12 drops to $30. The next loose piece still costs $2.75. [Check a 13-piece invoice and match the two existing vendor records](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/blob/main/examples/odoo-vendor-prices/README.md) before changing either price.

**Moving supplier prices into ERPNext?** The $72 case price looks right, but the supplier and start date both changed. [Download the free buying price check](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/raw/refs/heads/main/examples/erpnext-buying-prices/buying-price-check.zip) or [walk through the two-minute example](examples/erpnext-buying-prices/README.md). Compare your proposed prices locally before import.

**Which width goes on the product page?** [Download the free Excel check for 20 SKUs](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/raw/refs/heads/main/examples/sku-evidence/SKU-evidence-check.xlsx). In the [two-minute example](examples/sku-evidence/README.md), both sources say 24 inches. One measures a carton. Trace the right field and compare inches, centimeters and millimeters before import.

**Would you approve a $1,026 purchase order if the total matched?** In this [fictional order](examples/po-prices/README.md), one line is $792 high and another is $792 low. [Check a purchase order against approved unit prices](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/po-check.html) by vendor, SKU and unit. Both CSVs stay in your browser.

**A case costs $30. A single costs $2.75. Would you catch a price swap?** [Try the free two-file check](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/import-check.html?example=case-each#results). The fictional import keeps both prices and both rows. It puts each price on the wrong unit. Compare your own USD supplier exports by SKU and selling unit in your browser. The same check now flags exact tenfold, hundredfold and thousandfold price changes in either direction, and nonzero prices that become zero. For example, a proposed $10 price against an approved $100 price gets a distinct review flag with its source row; verify the supplier quote before import. Your files stay on your device.

**Which pack should your buyer flag?** In this [30-clip example](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=whole-packs#results), five 6-packs cost $49.95. Three 10-packs cost $54.00. The same quantity costs $4.05 more in the larger packs.

**What price would work instead?** [Calculate the range for one case](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/pack-price-range.html) from cost, margin and unit discount. [Preview the seven-row worksheet](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/blob/main/examples/pack-price-planner/preview.pdf) or [open the example in Excel](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/raw/refs/heads/main/examples/pack-price-planner/example.xlsx). The fictional catalog shows two proposed changes and two sizes where no price fits.

[Check your own Shopify export](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?upload=1#upload) and open **Share this finding or ask for help**. Record what the cart showed, then copy one dated note or save it as text. Product details stay out by default. You can preview an email to Hunter & Co. for a second look before sending it yourself. Your CSV stays on your device.

**Did anyone pay the case price?** [Match two Shopify exports in your browser](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/pack-orders.html) or [download the offline version](examples/pack-orders/README.md). Find paid order lines with the same SKU and price as a flagged larger pack. No upload or price template needed.

Catch a case-pack change before a distributor imports its next feed. This tool compares two complete UTF-8 CSV snapshots from the same seller and flags new or removed SKUs, changed pack or selling-unit fields, blank keys, and keys that appear more than once. It runs with Python 3.8 or later using the standard library. Your files stay on the machine where you run it.

Run the Action between export and import, with the approved file as the baseline. A proposed carton of eight against an approved pack of six stops the workflow for a release decision. The CLI writes a JSON report to standard output. With `--fail-on-change`, a finding exits 1 and invalid input exits 2.

**Did a case price reach checkout?** A fictional listing shows a $204.60 gap. The actual order is $167.40 below the approved case price. [Download the offline Shopify order check (ZIP)](https://raw.githubusercontent.com/hunterrosskonopasek-crypto/catalog-change-review/main/examples/order-variance/HWC-Shopify-Order-Review.zip) · [Instructions and sample data](examples/order-variance/README.md) · [Check one line in your browser](https://hunterworkflowconsulting.com/shopify-pack-review) · [See the sample for HWC’s $195 Shopify store review](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/whole-store-check.html).

**One SKU points to a brush and a floor scrubber. Which orders need review?** [Find three affected lines in a five-line pick list](examples/sku-routing/README.md), then run the local check against your own two CSVs. You can also [search a public store for SKUs with different prices](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/).

**One error before the fix. One error after it.** A supplier fixes the case of six for `0017` but accidentally turns `17` into a six-pack. An order for ten would now ship fifty extra pieces. [See the three rows and run the correction check](examples/catalog-recheck/README.md) or [add the recheck to GitHub Actions](examples/catalog-recheck/README.md#automate-a-recheck).

[Check up to 25 SKUs in your browser](https://hunterworkflowconsulting.com/free-25-sku-diagnostic?utm_source=github&utm_medium=readme&utm_campaign=catalog_change_review) · [Request a private quote for a full export](https://form.jotform.com/263065301224041?whatIs=Catalog&q4_textarea2=Please%20scope%20a%20pre-import%20catalog%20repair.%20I%20need%20a%20quote%20for%20the%20full%20export%20and%20proposed%20corrections%20for%20my%20team%20to%20test.%20Please%20confirm%20the%20secure%20file%20route%2C%20price%20and%20timing%20before%20I%20send%20data.%0AGitHub%20Catalog%20Change%20Review.)

**Six rows went in. Six came back.** [Find the three changed SKUs](examples/erp-pack-staging/sku-text/README.md) with a free Excel review and a local recheck that follows each supplier line when rows move.

**Working in Excel or Google Sheets?** [Try the three-row case and each exercise](examples/erp-pack-staging/case-or-each.md). See why a repeated code can be valid, and [check up to 25 rows without exporting a CSV](https://hunterworkflowconsulting.com/free-25-sku-diagnostic?utm_source=github&utm_medium=readme&utm_campaign=case_or_each#sheet-panel).

**Need 23 pieces?** For the fictional SKU `00017`, buying 24 pieces can cost 25 cents less. [Check the three order totals](examples/erp-pack-staging/case-or-each.md#what-if-you-need-23-pieces) or [compare two pack sizes with your prices](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack#pack-choice).

**Same feed, different unit costs?** In this [two-row export](examples/pack-pair/README.md), the ten-pack lists a lower shipping weight than the six-pack and costs $18 more for 30 pieces. [Try both sizes in your browser](https://hwc-catalog-check-pro.marinegnome.chatgpt.site/pack-check) or run the check locally.

**What if a customer skips the middle size?** In this [three-size comparison](examples/pack-pair/three-sizes.md), a case beats two boxes by $4.80. Six sleeves still beat the case by $2.40. [Check the six rows](https://hunterworkflowconsulting.com/pack-price-check#price-proof) with the [sample spreadsheet rows](examples/pack-pair/three-sizes.tsv).

## Try the example

[Download the source ZIP](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/archive/refs/heads/main.zip), unzip it and open the folder that contains `review.py`. Run the example from that folder.

```sh
python3 review.py examples/before.csv examples/after.csv
```

The example reports four review items. Before record 1 changes from six units per case to eight. After records 3 and 4 share a key, so that item needs a decision about its selling unit. One item was removed and one added. The tool outputs only record numbers, reason codes, and changed column names. The person reviewing the source decides which changes to approve.

### What if the cheaper case costs more?

A fictional supplier cuts a case from $25 to $22 and reduces its contents from 100 pieces to 80. [Try the buy-ahead calculator](https://hunterworkflowconsulting.com/buy-ahead-calculator?utm_source=github&utm_medium=marketplace&utm_campaign=case_threshold) with 1,100 pieces, then change the quantity to 1,101. One extra piece changes which order costs less.

| Pieces needed | Buy now, including $28 freight and $14 holding cost | Wait, including $18 freight | Lower total |
| ---: | ---: | ---: | --- |
| 1,100 | 11 cases, $317 | 14 cases, $326 | Now by $9 |
| 1,101 | 12 cases, $342 | 14 cases, $326 | Later by $16 |

Reproduce the import warning from the repository root in a POSIX shell. The command writes two fictional files in a new temporary directory. Exit 1 is expected here. One SKU changed in both `pack_qty` and `case_usd`.

```sh
(
  demo=$(mktemp -d) || exit 2
  printf 'sku,selling_unit,pack_qty,case_usd\n00017,case,100,25.00\n' > "$demo/current.csv"
  printf 'sku,selling_unit,pack_qty,case_usd\n00017,case,80,22.00\n' > "$demo/next.csv"
  python3 review.py "$demo/current.csv" "$demo/next.csv" --field pack_qty --field case_usd --fail-on-change
)
```

The file check flags the change. The calculator prices whole cases with no credit for spares. Confirm the count and freight with the supplier before updating the purchase order. For a mixed case and each price list, [inspect the staging and exception files](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack#example).

## Choose a check for your export

**Reviewing a revised Shopify file?** A correct case price can hide an accidental SKU change. [Work through five decisions](examples/shopify-revision/README.md) using two fictional exports, a field map and editable findings. [Compare your own exports in the browser](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?upload=1#upload).

**Checking a supplier correction without Python?** [Try the three-row case review in your browser](https://hunterworkflowconsulting.com/catalog-hygiene-benchmark#file-review) or [open the offline version from the ZIP](examples/case-codes/README.md#send-purchasing-a-report). The printable report gives purchasing record numbers and questions to resolve. It leaves out product names, SKUs, barcodes and prices.

**Does a case scan as a single item?** [Check item and case barcodes across an entire supplier file](examples/case-codes/README.md). Two extra zeroes can hide the same code on different rows. Run the free offline check again after a correction to catch changes to previously clear records.

**Did a sale make the case look overpriced?** [Open the Shopify team brief](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=promotion#brief). Two six-packs cost less than one 12-pack on both listings. Only one difference survives the promotion check. [Run the comparison on your own feed](examples/storefront-pack-check/README.md#check-a-promotion) or share the printable review without sharing your SKUs or prices.

**Selling parts on Shopify and eBay?** [Catch a SKU and a part number pointing to different listings](examples/listing-check/README.md). Use the four-row example or check whole exports locally so a duplicate across batches is visible.

**The total is right. Is the split right?** [Check an imported utility bill by fund](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/allocation-check.html) or [try three small CSV files](examples/utility-allocations/README.md). A shift of 100 kWh and $15 between funds leaves both totals unchanged. The recheck shows which lines the correction fixed.

**Did the inventory total survive the migration?** [Try the 100-piece example](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/import-check.html?example=parts#results). Eight missing filters and eight extra belts leave the count unchanged. [Compare two locations locally](examples/inventory-balance/README.md) to catch offsetting changes, lost zeros and a switch from liters to gallons.

**Checking AI-written product descriptions?** [Compare a draft to approved pack counts](https://hunterworkflowconsulting.com/product-description-pack-check?utm_source=github&utm_medium=readme&utm_campaign=pack-review) or [run the local command](listing-copy/README.md) before an import. A description can get a bowl’s diameter right and still promise four bowls where the buyer receives one. [Check the correction against the original](listing-copy/README.md#check-a-correction-against-the-original) to catch a missing product or an altered reference count.

**Five rows in, three staged, two held. Which item slipped through?** [Catch a swapped pack](examples/erp-pack-staging/handoff/README.md) by matching each supplier record to the staging export and exception list. The example runs locally with one Python command.

**Need approval without sharing a supplier file?** [Create a decision brief](#share-a-decision-brief) with separate counts for each export. In the sample, one ambiguous key affects one approved row and two proposed rows. The three rows describe a single decision.

**Both shops show 52 cans together. Does either shop have the right count?** [Rebuild stock after pack sales and a case transfer](examples/stock-transfer/README.md). Compare the first export with a correction using a browser example or four local CSVs.

**Right quantity, wrong bin?** [Run the warehouse check](examples/warehouse-bins/README.md) against a test import and its correction. The sample catches an 11-unit move that leaves the total unchanged. [Try the browser version](https://hunterworkflowconsulting.com/warehouse-bin-check) with no installation.

**Did a pump change buildings even though its row stayed the same?** [Follow a heat loop, pump and drive through a facilities import](examples/asset-paths/README.md). The local checker finds four affected assets from two changed rows. [Prepare a request for an independent review](https://hunterworkflowconsulting.com/facilities-import-review#request).

**Will the right items ship?** [Compare a cart with its ERP order in your browser](https://hunterworkflowconsulting.com/cart-order-comparison?utm_source=github&utm_medium=readme&utm_campaign=cart_order). Two swapped packs leave the total at 44 pieces and $149 while one line is short 22 pieces. Try the correction or check up to 25 lines of your own without uploading your files.

[Create a local cart review brief](examples/cart-order/README.md#review-the-order-without-sharing-line-details) to see which differences cancel out in the totals and what to check next. If a line remains open, the brief includes an optional request for a mapping review without any file data or counts.

For repeat tests, [run the cart comparison in a workflow](examples/cart-order/README.md#use-the-github-action). Set `review-mode` to `cart-order` for counts or `cart-brief` for a job summary with review steps. Use the original cart as `before`, the first order as `after` and a later export as `corrected` when available. The check flags any remaining line differences and reports equivalent pack conversions for a person to verify. It never modifies an order.

If a comparison finds **more than 50 key-validation errors**, or its schema identifies **multiple ERP systems**, the default CLI on main suggests a review route and a recurring check on standard error. Tagged Actions retain the behavior of their release.

- **More than 500 rows in either export.** [Ask for a separate quote for the full file](https://hunterworkflowconsulting.com/order#services) or choose one family of up to 500 source rows. The size of a duplicate group alone does not determine the scope.
- **One upcoming import.** The [$750 Direct Catalog Review](https://hunterworkflowconsulting.com/data-audits#catalog) covers one authorized product family and up to 500 source rows. HWC delivers within five business days of the agreed start. Work starts after both parties sign the order, payment clears and HWC accepts the agreed files. [See when the one-time $750 credit applies](https://hunterworkflowconsulting.com/data-audits#pilot-credit).
- **Recurring releases.** Catalog Check Pro compares up to 5,000 SKUs and exports a change log for $149/month. [Open Catalog Check Pro](https://hwc-catalog-check-pro.marinegnome.chatgpt.site/)

Each missing key record and each ambiguous key group counts once per finding. Intentional additions, removals or field changes still trigger the existing release gate. Multi-ERP detection reads distinct system labels in `source_erp` or `erp_system` and recognizes explicit SAP, NetSuite, Acumatica, Odoo and Dynamics identifier headers (for example, `sap_material_number` and `netsuite_internal_id`). Company-specific schemas may use different names. A matching multi-ERP file with zero findings retains its successful exit status.

**One template, different items?** [Check a product field handoff in Shopify](examples/shopify-product-fields/README.md). A cup with no weight should never display another product’s measurement. Compare a new product, an edit and a cleared field with the same Liquid snippet.

**Handing a Shopify feed back to a merchant?** [Inspect two example worksheets](https://hunterworkflowconsulting.com/agency-catalog-trial#worked). In a fictional 100-row export, a supplier reference supports changing one glass pack from six to four. A different variant has both four and twelve in its references and stays on the merchant’s decision list.

[Request scope and availability for the $1,250 white-label QA trial](https://form.jotform.com/263065301224041?q4_textarea2=I%20found%20HWC%20through%20the%20GitHub%20catalog-change-review%20tool.%20I%20would%20like%20to%20discuss%20the%20%241%2C250%20white-label%20catalog%20QA%20trial%20for%20one%20authorized%20merchant%20feed%2C%20up%20to%20100%20source%20rows%20and%2012%20manual%20cases.%20Product%20family%2C%20approximate%20row%20count%20and%20desired%20review%20date%3A%20&whatIs=Catalog). It covers one authorized merchant feed, one pack-count field, up to 100 source rows, 12 manual cases and one correction round. The form asks for the product family, approximate row count and review date. Share the export once both parties agree on scope and data sharing.

Have a small catalog sample? [Check up to 25 SKUs in your browser](https://hunterworkflowconsulting.com/free-25-sku-diagnostic?utm_source=github&utm_medium=readme&utm_campaign=catalog_change_review) to flag specification links, selling units and related-card model numbers for review. The CSV stays on your device. For a six-versus-twelve carton example and one printable decision per conflicting barcode, [download the single-file offline edition (ZIP)](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/raw/refs/heads/main/free-tools/25-sku-diagnostic/HWC-Free-25-SKU-Diagnostic.zip) and open the extracted HTML in your browser. [Offline instructions and checksums](free-tools/25-sku-diagnostic/README.md). For a larger export, the [$750 managed pilot](https://hunterworkflowconsulting.com/data-audits?utm_source=github&utm_medium=readme&utm_campaign=catalog_change_review#catalog) covers one product category and up to 500 source rows. If one SKU has separate each and carton price rows, both count. Your catalog owner receives an editable findings file and five worked examples with source evidence.

[Audit related-product card descriptions](offers/related-product-card-audit.md) when a card points to one model and its teaser names another. One $2,500 payment covers 12 months of unlimited local runs for one licensed storefront. Renewal requires a new order.

[Compare industrial specifications and selling units](offers/broken-spec-missing-uom-auto-auditor.md) against your distributor reference files. One $2,500 payment covers 12 months of unlimited local audits of one licensed catalog. Renewal requires a new order.

Working with an Akeneo import? [Check incoming identifiers against an existing PIM export](https://hunterworkflowconsulting.com/akeneo-identifier-check?utm_source=github&utm_medium=readme&utm_campaign=catalog_change_review). Both files stay in your browser. The six-row example shows how a case change can update an existing product.

Check a distributor’s seasonal price break with [two real winter salt SKUs and a fictional staged order](examples/winter-catalog-check/README.md). At 49 bags, carrying the previous tier forward adds £13.72 before VAT.

Preparing a distributor kit import? [Try the eight-row kit check in your browser](https://hunterworkflowconsulting.com/bundle-bom-review?utm_source=github&utm_medium=readme&utm_campaign=distributor_kit_partner) or [run the Znode example offline](examples/znode-bundle-associations/README.md). The fictional kit calls for four gaskets, but the proposed file lists two. Implementation partners can [ask HWC to review an upcoming distributor release](https://form.jotform.com/263065301224041?q4_textarea2=GitHub%20Catalog%20Change%20Review%20%E2%80%94%20distributor%20kit%20release.%20I%20would%20like%20to%20discuss%20the%20%24750%20prepaid%20pilot%20for%20one%20authorized%20product%20family.%20Release%20or%20kit%20family%3A%20%0AApproximate%20source%20row%20count%3A%20%0APlanned%20import%20date%3A%20%0AWho%20reviews%20the%20findings%20%28role%29%3A%20&whatIs=Catalog). The $750 prepaid pilot covers one authorized product family of up to 500 source rows. A family or release name, approximate source row count, import date and reviewer’s role are enough to discuss scope. Keep customer names and files private at this stage.

[Try a WooCommerce color swap](examples/woocommerce-import/README.md#when-two-colors-trade-places) to see how a customer can receive a red tray when the SKU and unit both match the blue one. Recheck the corrected file in your browser without uploading it.

Preparing a WooCommerce import? [Run a six-row variation and duplicate-SKU example](examples/woocommerce-import/README.md). Compare two fictional exports, then inspect the selling-unit mismatch in the [worked $750 migration QA pilot](https://hunterworkflowconsulting.com/shopify-plus-pim-agency-partner-program?utm_source=github&utm_medium=marketplace&utm_campaign=woocommerce_import_qa#woocommerce-migration-qa). HWC can review one authorized product family before the agency imports it.

Manufacturers can [compare the same part across up to three distributor exports](https://hunterworkflowconsulting.com/manufacturer-channel-comparison?utm_source=github&utm_medium=readme&utm_campaign=manufacturer_channel). For a plumbing feed, try the six-row flow-rating example. At 60 psi, 1.5 US gallons per minute equals 5.678117676 liters per minute. A listing rounded to 5.7 gets a precision check. A listing rated at 20 psi goes back to the reviewer for comparable evidence. The tool also exports missing parts and field conflicts. A [$3,000 managed review](https://hunterworkflowconsulting.com/manufacturer-channel-comparison#managed) adds source review, a correction list for each authorized channel and one recheck.

[Trace a pack mismatch from supplier to merchant to channel](examples/source-to-channel-feed/README.md). Five fictional SKUs show when to ask the catalog owner or the feed team for evidence, including a channel correction that masks a merchant discrepancy.

[Review a price change when four rows share a SKU](examples/price-import-key/README.md). Compare the exports by price list, part number, selling unit and effective date to find the March carton priced as one clip. The SQLite example shows the effect on a three-carton order. Before staging your own USD price list, [download three sample supplier rows and compare the import and exception files](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack#example). The full SKU and UOM ERP Data Pack includes editable CSVs and the offline validator. It costs $299 once for one business and is included with an active Catalog Check Pro subscription.

For a changed pack or price, [estimate annual pricing exposure for one supplier family](https://hunterworkflowconsulting.com/margin-leakage-calculator?from=github). The browser calculator shows its assumptions. A flagged row needs the applicable selling unit, net price, effective dates and eligible order volume before it can support an audit finding.

[Check an inventory import for lost leading zeros and reversed reorder limits](examples/parts_import/README.md). Compare two exports against one approved parts list and keep the original findings alongside the recheck.
You can also [run the parts check in your browser](https://hunterworkflowconsulting.com/parts-import-check) or download the offline kit from that page.

WordPress agencies can [try the checker in Playground or install the plugin](wordpress/README.md), then [count records missing a decision](https://hunterworkflowconsulting.com/wordpress-review) in the exported worksheet. Five findings in the sample affect just two records.

[Teach a 25-minute, two-CSV verification exercise](teaching/two-csv-check/README.md). Learners can use a spreadsheet or paper to trace a pack change, a repeated identifier and a missing value. The facilitator key includes the source records and the Python results.

[Five product identifiers from a grocery supplier table](examples/grocery-identifiers/README.md). Two six-bar packs share a description but carry different codes. The downloadable CSV shows which identifiers can be compared and which need supplier review.

[Check wire prices quoted per foot, roll or 1,000 feet](examples/wire-price-basis/README.md). The editable worksheet reconciles a public bid’s price for a 500-foot roll and can be used with your own quotes.

[Check cases versus individual units before quoting a group of supplies](examples/case-pack-bid-review/README.md). The editable worksheet compares a whole-case order with a piece-count estimate and flags the lines where the estimator needs a pack source or a pricing decision.

[Compare two supplier bids and match the winning invoice](examples/bid-to-invoice/README.md). A $2.16 fitting beats a $2.00 quote once full packs and freight are included. Follow the same order through a short receipt and a credit using three fictional CSV files. [See how six unsupported pieces can disappear in a $0 difference](examples/bid-to-invoice/case-to-piece.md).

[Check an OroCommerce product import](examples/orocommerce-product-units/README.md) to see how a changed carton conversion can double the cost of 120 labels with every price-list row unchanged.

[Review a university hosted price catalog](examples/university-hosted-catalog/README.md) to distinguish an agreed price increase from a change in pack size or an unknown pack count.

[Compare copper form and UPC changes](examples/copper-form-and-upc/README.md). Two fictional SKU rows show how a category change and a missing digit can send an import to the wrong reference.

[Compare two industrial tool feeds](examples/industrial-diameters/README.md). Run the sample to see why a rounded diameter can be accepted while a change to drill-point geometry needs a source check.

[Which of 33 alerts goes to purchasing?](examples/usda-tefap/README.md) Make three decisions from two USDA fruit lists, compare your answers and [download the full review](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/raw/refs/heads/main/examples/usda-tefap/fruit-review.csv). No Python needed.

## Share a decision brief

Run this command from the current main branch. The original JSON report is still the default. The Markdown option runs locally, reads the two exports once and uses the same exit codes. Choose a new output filename to avoid overwriting an existing file.

```sh
python3 review.py examples/before.csv examples/after.csv --brief > import-review.md
```

The example reconciles four approved rows and five proposed rows. Read down each column. A row with an ambiguous key stays out of the changed, added and removed counts until the team resolves the key. A blank key is a separate finding for each incomplete record. A clean result establishes agreement only on the selected fields.

The brief omits file paths, column names, row numbers and source values. Keep volumes private if your agreement requires it. When there are findings, the optional inquiry link opens a draft without counts or file data. Nothing is uploaded or sent by the command. Open the form only if you want outside help. The [free sample checker](https://hunterworkflowconsulting.com/free-25-sku-diagnostic?utm_source=github&utm_medium=readme&utm_campaign=review_brief) can also prepare a request in the browser.

### Ask about the whole file or one product family

With 1,200 records, you might need a quote for the full export and proposed corrections, or a $750 review of one family of up to 500 source rows. To prepare **both** requests with counts, run this version locally and choose one link in the brief.

```sh
python3 review.py examples/before.csv examples/after.csv --brief --scope-links
```

Opening a request shares the approved and proposed record totals and the numbers of incomplete keys, ambiguous groups and changed records with Jotform. Those counts also appear in the URLs. Keep the brief private and omit `--scope-links` if you cannot share volumes. The tool sends nothing on its own. Edit the selected request before submitting it. A clean comparison creates no inquiry links.

For a change in `pack_qty` or `selling_unit`, the optional brief also points to [the free ERP pack example](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=readme&utm_campaign=export_scope#example). Check the staging and exception files before deciding whether the $299 self-service download fits your import.

## Use your exports

```sh
python3 review.py approved.csv proposed.csv --key item_id --field unit --field pack_size > review.json
```

The defaults are `sku`, `selling_unit`, and `pack_qty`. Names are case-sensitive. SKU matching preserves case, spaces and leading zeros. Quoted commas and embedded newlines are supported. Record numbers count CSV records after the header, including ignored empty records. Compare complete snapshots with matching coverage. A partial export will mark omitted items as removed.

If your import template renames a field, specify the proposed header for every approved field in the same order with `--after-field`. In a workflow, use `proposed-compare-columns` alongside `compare-columns`. The [six-row WooCommerce example](examples/woocommerce-import/README.md) reproduces a change from CASE to EACH across two different headers. Saved decisions stay associated with that column mapping.

## Recheck successive releases

For complete proposals covering the same catalog and approved reference, keep one private review per release. The current source checkout supports these options.

```sh
python3 review.py approved.csv proposed.csv --review-out first.json
python3 review.py approved.csv revised.csv --prior-review first.json --review-out second.json
```

In the first JSON file, edit only the `decision` string on a uniquely identified open item. Use the copy containing those notes as the next run’s prior review. Each new file records exact identifiers, selected values in the order shown under `scope.fields`, and current CSV record numbers. Store it with the authorized exports. The ordinary console report still omits identifiers and values. Choose a fresh output filename every time.

| Status | What the reviewer can conclude |
| --- | --- |
| `new` | A unique, reviewable difference appears for the first time or after identity was uncertain. |
| `unchanged` | The identifier, reason and selected before/after values match. The previous decision carries forward. |
| `changed` or `reopened` | Evidence changed or a previously closed difference returned. The new decision is blank. |
| `closed` or `still_closed` | The records now agree on the selected fields, or a formerly extra identifier is absent from both complete snapshots. The reason distinguishes these cases. |
| `identity_unresolved` | A duplicate key prevents a match, an incomplete key could explain an apparent addition or removal, or unidentified rows leave an earlier discrepancy uncertain. Consult the source before carrying a decision forward. |

Blank IDs are reported individually in `unidentified_rows` and never inherit a decision. Reordering rows is supported. A different key, field selection or approved keyed data starts a new review history. Changes outside the selected fields are outside the comparison. For a worked sequence, see the [fictional Oro unit releases](examples/orocommerce-product-units/README.md#recheck-three-fictional-releases).

For price lists with several records per SKU, repeat `--key` in the order agreed with the catalog owner. Choose stable identifiers. A change to a key component appears as a removed record and an added record. A blank component or repeated full key needs review. The private review stores each compound identifier as a JSON array and carries a decision only when the full identifier and selected evidence still match. [Worked four-column comparison](examples/price-import-key/README.md#compare-two-price-exports)

## Use in GitHub Actions

If your two snapshots come from the SKU and UOM ERP Data Pack, [use its ready-to-run staging workflow](examples/erp-pack-staging/README.md). It compares the case and each separately and flags changes to pack size, price, source reference and approval date.

On a Linux runner with Python 3 and your repository already checked out, add this step. Paths point to the two snapshots in your workflow workspace.

```yaml
- name: Check catalog changes
  uses: hunterrosskonopasek-crypto/catalog-change-review@v1.3.0
  with:
    before: catalog/approved.csv
    after: catalog/proposed.csv
```

The action reports JSON and fails the step on any finding so a reviewer can decide whether to proceed. The local CLI exits successfully with findings unless you add `--fail-on-change`. Exit status 2 indicates invalid input.

For a distributor price export with multiple prices per SKU, use the revision below and the key fields agreed with the catalog owner. This example checks the price per selling unit and retains the original CSV record numbers.

```yaml
- name: Check distributor price changes
  uses: hunterrosskonopasek-crypto/catalog-change-review@2f2efd9ca0087186dab89a222c606ba5719d7e90
  with:
    before: catalog/approved-prices.csv
    after: catalog/proposed-prices.csv
    key-columns: |
      price_list
      part_number
      selling_unit
      effective_date
    compare-columns: usd_per_selling_unit
```

Run the test suite with `python3 -m unittest -v`.

## When a change needs a human decision

[Check mixed case packs by lot](examples/lot-pack/README.md). A dealer sees eight pieces per case while the warehouse can pick six or eight. The sample shows which 14 cases could ship short and how to verify separate offers against the same stock.

If several people approve a feed, [try the two-lot packaging case](https://hunterworkflowconsulting.com/catalog-release-rehearsal) before choosing the [65-minute team rehearsal](https://hunterkonopasek.gumroad.com/l/catalog-release-rehearsal?utm_source=github&utm_medium=readme&utm_campaign=catalog_change_review&utm_content=team_rehearsal). The $1,000 kit includes 18 cases and scorecards for one internal team of up to 12.

The MIT license applies to this repository's original code. The USDA tables used in the public-data example are attributed alongside the extracts.
