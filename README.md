# Shopify pack-size check

[Check for cumulative supplier price increases](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/price-drift/). Paste three sets of pack counts and prices. See what changed per piece and which items add the most cost at your planned volume. A fictional example and an offline copy are included.

[Compare case sizes and freight](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/case-freight/). Check two quotes for the same item, see cost per piece and isolate shipping before updating your purchase price. The figures stay in your browser.

[Match flagged prices to paid Shopify order lines](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/pack-orders.html). Compare products and orders on your device. The example covers multiple lines, a different price on the same SKU, a promotion and a refund. Run the tests with `node --test test/pack-orders.test.js`.

A free, static page that reads a Shopify store's public product list in the visitor's browser and
lists products whose pack sizes disagree on price, shipping weight or SKU.

A ladder with more steps and a two-piece cable are different configurations.
The checker uses **Step Count** and **Cable Style** to keep those choices apart.
If the product also has a **Pack** option, it compares pack sizes within each configuration.

- `index.html`, `styles.css`, `app.js`: the page. No build step, no trackers, no cookies.
- `packcheck.js`: the comparison rules, with no network access. Works in a browser or in Node.
- `test/packcheck.test.js`: run with `node --test test/packcheck.test.js`.

Open `index.html?store=yourstore.com` to run a check straight from a link.

## Share the decision without sharing the catalog

[Open a fictional team brief](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=promotion#brief). Pricing can check the warning that survives the sale. Merchandising can verify the offer that explains the other one.

Open **Share a review brief with your team** under your own results. Save the HTML file and open it offline or print it to PDF. It contains counts, suggested checks and links for help. Product names, SKUs, prices, file names and store URLs stay out of the brief. The scope reflects the latest file only. An incomplete feed or more than 500 variants leads to a custom quote. The $750 audit covers up to 500 confirmed source rows in one family. Each pack or price row counts separately.

Opening the inquiry passes counts and issue types to Jotform for your review. The examples leave those fields out. You choose whether to submit.

## Check which price warnings change during a promotion

[Try the fictional shipping tags and key rings](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=promotion#results). Two six-packs cost $12 at the listed prices, while each twelve-pack costs $15. Substituting the higher compare-at amount changes the comparison for the tags. The warning for the rings remains. The downloaded rows list both reference prices and mark the tags as clearing at reference prices. Automated reports keep their original columns. A compare-at amount of 0.00 counts as no compare-at price in every report.

Choose a Shopify export with `Compare-at price` or `Variant Compare At Price`. The price review appears when a flagged group includes a higher or invalid comparison amount. Filter the cards or download every price check with its source records. Each product counts once. A product only clears when every price warning on it clears. Missing data, ambiguous groupings and blank fields stay separate from a confirmed price change. A reference price cannot establish what a shopper previously paid.

The store reader in `tools/whole_store_check.js` keeps the original 21-column report and adds a separate `-price-context.csv` next to it. The summary gives distinct product counts. The rows describe the feed at the time of the read. Check current variant selection, quantities and terms separately. Run the regression suite with `node --test test/*.test.js`.

## Check the count before the price

[See the 80 or 800 case example](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=case-count#results). When explicit counts for the same pack type conflict or give several possible quantities, the price comparison moves to **Verify pack counts**. This happens before store-wide pattern detection, basket totals and price ranking. Both reports keep the row with a hold label. Weight and SKU checks remain separate.

The check reads English count statements from option labels and product text. Include Description or Body (HTML) in a CSV. A product description may cover several options. Confirm the exact contents with the supplier before changing a price or label. Missing or unsupported phrases do not verify the quantity. The checker also lists contradictory counts when the price ratio looks ordinary, for example if both labels lose a zero. It still requires comparable pack options.

The public feed can omit a separate selling unit shown only on the product page. Copy its exact wording into an optional product-level **Sold as** column in a working copy of the CSV, leaving the source export intact. The checker also accepts Sold per and the Shopify custom.sold_as product metafield. Use one consistent value per product. No product page is requested for a file check. The file change report does not compare descriptions or selling-unit text.

## Check one SKU across multiple listings

[See one SKU at two prices](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=sku#results). The fictional clip example shows how an item can have two prices even when neither product has a pack-size warning. Use **Check your own export** to review your Shopify file on your device. The SKU report lists exact matches across distinct product handles with different sets of base prices. Download the rows to keep the source record numbers. Import SKU as text to keep leading zeros. Use this report only for review.

The match preserves case and whitespace. Blank SKUs, missing handles, invalid prices and placeholder prices of 0.00 and 0.01 are skipped. Public listings sometimes omit SKUs. The results include inactive options and indicate availability only where provided. Check the selling unit, price basis, visibility and promotions before making any change. After loading a revised export, check whether removed listings explain a lower count. Only the revised SKU findings appear in the new download.

## Compare the same quantity

[Try the fictional shelf clips](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=whole-packs#results). Five 6-packs and three 10-packs both supply 30 clips. The checker multiplies each listed pack price by its whole-pack count. The web download includes both totals in the price note. Automated reports keep their original format.

This illustration appears only for selected price findings with clear pack counts in the same family. It uses the first shared quantity. It excludes mixed baskets and ignores cart rules, stock limits, shipping, taxes and discounts. Confirm the unit, currency and actual order terms before changing a listing. The [SKU and UOM ERP Data Pack](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack#pack-choice) includes a separate comparison on its product page.

## Check a revised export

[See a reference price change with no change to the shelf price](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=price-edit#results). A six-pack still lists at $6, but its compare-at price drops from $9 to $7. For 12 units the reference total falls from $18 to $14, below the $15 case. Verify the promotion and the options a customer can buy.

Include **Compare-at price** or **Variant Compare At Price** in both exports. Download changes to see both source records and the exact price edits. If only one file includes the column, the check reports the gap and compares the other fields. The team brief shares a count of edits and leaves out the values. Confirm the authorized family and count each source price or pack row separately before requesting a paid review.

Open [Compare Shopify CSV files](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?upload=1#upload). Choose **Try a price correction** to see a fictional case where correcting one price introduces a duplicate SKU. For real data, choose two exports of the same products in the same base currency. Files stay in memory in the browser. Use **Clear files and results** to start over.

Both current and earlier [Shopify product export headers](https://help.shopify.com/en/manual/products/import-export/using-csv) are accepted. Include the handle, all option names and values, and base price. Include SKU, grams and shipping requirement to compare them. The same handle and option names and values must appear once per file. A renamed option produces two unmatched records. The review CSV lists field edits and unmatched rows with record numbers, counting the header as record 1. Review it as text to preserve leading zeros. Never import this report as a product file.

## Check a utility bill import by fund

[Try a utility allocation check](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/allocation-check.html) to see why equal invoice totals can hide a cost transfer. Enter an approved allocation, the first import and the recheck as three CSV files. Compare usage and dollars separately and save the differences by bill, line and fund. Three fictional cases work without files. Data stays in the browser. The quote form takes scope details only.

## Moving a list between systems

[Compare two exports](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/import-check.html) when the same record ID should survive an import. Choose the ID columns and review the number of pairs and shared fields. Files stay in this browser. Repeated IDs and competing matches such as `01` and `001` against `1` need review in the source system. No field values are compared for those ambiguous records. Keep the original files and confirm any proposed match before changing data.

## Price changes between two reads of a store

A store's public list shows today's prices only. `tools/price_changes.js` saves a dated read of the public product list, then sets two reads of the same store side by side: which prices went up or down and by how much, which did not move (by brand), and which pack and price rows are new or gone since the earlier read.

```
node tools/price_changes.js snapshot yourstore.com --out reads
node tools/price_changes.js compare reads/yourstore.com --out reports
```

Save the earlier read before a price update goes in. Nothing public shows what a price was afterwards. An unchanged price is a fact about the listing, not a finding: check it against the supplier notice. The whole-store check order page is `whole-store-check.html`, with a sample spreadsheet in `samples/`.

Run `node --test test/*.test.js` for the pack rules, file comparison and operator checks.

Built by Hunter & Co. Workflow Consulting LLC. Not affiliated with Shopify.
