# Shopify pack-size check

A free, static page that reads a Shopify store's public product list in the visitor's browser and
lists products whose pack sizes disagree on price, shipping weight or SKU.

- `index.html`, `styles.css`, `app.js`: the page. No build step, no trackers, no cookies.
- `packcheck.js`: the comparison rules, with no network access. Works in a browser or in Node.
- `test/packcheck.test.js`: run with `node --test test/packcheck.test.js`.

Open `index.html?store=yourstore.com` to run a check straight from a link.

## Compare the same quantity

[Try the fictional shelf clips](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=whole-packs#results). Five 6-packs and three 10-packs both supply 30 clips. The checker multiplies each listed pack price by its whole-pack count. The web download includes both totals in the price note. Automated reports keep their original format.

This illustration appears only for selected price findings with clear pack counts in the same family. It uses the first shared quantity. It excludes mixed baskets and ignores cart rules, stock limits, shipping, taxes and discounts. Confirm the unit, currency and actual order terms before changing a listing. The [SKU and UOM ERP Data Pack](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack#pack-choice) includes a separate comparison on its product page.

## Check a revised export

Open [Compare Shopify CSV files](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?upload=1#upload). Choose **Try a price correction** to see a fictional case where correcting one price introduces a duplicate SKU. For real data, choose two exports of the same products in the same base currency. Files stay in memory in the browser. Use **Clear files and results** to start over.

Both current and earlier [Shopify product export headers](https://help.shopify.com/en/manual/products/import-export/using-csv) are accepted. Include the handle, all option names and values, and base price. Include SKU, grams and shipping requirement to compare them. The same handle and option names and values must appear once per file. A renamed option produces two unmatched records. The review CSV lists field edits and unmatched rows with record numbers, counting the header as record 1. Review it as text to preserve leading zeros. Never import this report as a product file.

Run `node --test test/*.test.js` for the pack rules, file comparison and operator checks.

Built by Hunter & Co. Workflow Consulting LLC. Not affiliated with Shopify.
