# Shopify pack-size check

A free, static page that reads a Shopify store's public product list in the visitor's browser and
lists products whose pack sizes disagree on price, shipping weight or SKU.

- `index.html`, `styles.css`, `app.js`: the page. No build step, no trackers, no cookies.
- `packcheck.js`: the comparison rules, with no network access. Works in a browser or in Node.
- `test/packcheck.test.js`: run with `node --test test/packcheck.test.js`.

Open `index.html?store=yourstore.com` to run a check straight from a link.

Built by Hunter & Co. Workflow Consulting LLC. Not affiliated with Shopify.
