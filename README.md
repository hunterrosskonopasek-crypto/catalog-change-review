# Shopify pack-size check

A free, static page that reads a Shopify store's public product list in the visitor's browser and
lists products whose pack sizes disagree on price, shipping weight or SKU.

- `index.html`, `styles.css`, `app.js`: the page. No build step, no trackers, no cookies.
- `packcheck.js`: the comparison rules, with no network access. Works in a browser or in Node.
- `tools/whole_store_check.js`: the paid whole-store check. Reads every page of a store's public
  product list (past 25,000 products it continues through the store's public collections), applies
  the same rules, reads each product with a price row a second time from its product page, and
  writes a spreadsheet and a summary. `node tools/whole_store_check.js yourstore.com --out out`.
  Node 18 or later, no dependencies.
- Tests: `node --test test/packcheck.test.js test/whole_store_check.test.js`.

Open `index.html?store=yourstore.com` to run a check straight from a link.

Built by Hunter & Co. Workflow Consulting LLC. Not affiliated with Shopify.
