# Catalog Release Review for WordPress

[Try the checker in WordPress Playground](https://playground.wordpress.net/?blueprint-url=https%3A%2F%2Fraw.githubusercontent.com%2Fhunterrosskonopasek-crypto%2Fcatalog-change-review%2Fmain%2Fwordpress%2Fblueprint.json). Choose **Try a fictional sample** to see five findings across three records and download the review worksheet.

To use the plugin on your site, search for **Catalog Release Review** under Plugins → Add Plugin or [install it from the WordPress directory](https://wordpress.org/plugins/catalog-release-review/).

If you installed the earlier **HWC Catalog Review** GitHub package, deactivate it, then install this release from the new ZIP. The plugin stores no catalog or settings to migrate.

Open **Tools → Catalog CSV Review**. Check the fictional sample or choose a UTF-8 CSV. The checker processes every record within the browser's documented resource limits. The first 100 findings appear on screen. Download the full text report or review worksheet. [Capabilities, limits and privacy](readme.txt)

Run `python wordpress/package.py` to build the installable ZIP. The build reuses the CSV parser, mappings, diagnostic rules and styles from the MIT-licensed offline sample checker and embeds readable code and hash-based Content Security Policy in a local page. WordPress supplies the menu and access check. Browser inputs never go to WordPress.

[Worked two-file WooCommerce import review](../examples/woocommerce-import/README.md)

## How do I check a SKU sold both individually and by the carton?

Find the approved selling unit, pack quantity and price for the same SKU, price list and effective date. In a test order, select three cartons and compare the extended price with the approved carton price. Repeat for one individual item. A carton can have its own price break. The [worked price-list example](../examples/price-import-key/README.md) includes four sample records and shows why matching on SKU alone can give three cartons the price of three individual items.
