# Odoo vendor prices · Which row gets the $30?

A supplier drops the price of a case of 12 from $31 to $30. A buyer wants **13 pieces** and can mix cases and singles. Does the invoice total $32.50 or $32.75 before tax and freight?

Use the two fictional [supplier prices](../erp-pack-staging/approved.csv) and the [existing vendor records](existing.csv). Keep SKU `00017` as text. This is a paper exercise. Both files use teaching labels and neither is an Odoo import template.

## Match the records first

The supplier uses one SKU. The buyer has verified two distinct products in its own catalog. Each has one eligible vendor price for Demo Supplier and Demo Company on January 15, 2027. Both quotes are in USD, valid January 1 through March 31, 2027. Each minimum is one of its own purchase unit.

| Existing vendor row External ID | Product | Purchase unit | Current | New quote | Change per purchase unit |
| --- | --- | --- | ---: | ---: | ---: |
| `example.vendor_row_case` | Demo case product | One case of 12 | $31.00 | $30.00 | −$1.00 |
| `example.vendor_row_each` | Demo each product | One piece | $2.75 | $2.75 | $0.00 |

<details>
<summary><strong>Check the invoice for 13 pieces</strong></summary>

One full case costs $30. The extra piece costs $2.75. **The invoice is $32.75.** The $2.50 figure comes from dividing the case price by 12. Using it for the loose piece understates the invoice by $0.25. For 24 pieces, two cases cost $60 and 24 singles cost $66.

</details>

## Try three changes before touching a live file

| What changed? | Decision |
| --- | --- |
| Both rows now refer to the same External ID | Hold both. Retrieve the original vendor price records and resolve the conflict. |
| The case record shows a purchase unit of pieces | Hold it. A $30 price there could mean $30 per piece. Check the purchase unit and conversion in the product setup. |
| A second price becomes available at ten cases | Check the quantity break and dates for this order. One case does not qualify for ten-case pricing. |

For a real update, export the existing vendor pricelist with the import-compatible option. Preserve the **vendor pricelist row’s External ID**. Product and vendor IDs identify different records. A missing row ID can create a duplicate. Never copy the fictional IDs above into a live file. [Odoo 18 vendor pricelist instructions](https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/purchase/products/pricelist.html)

Check the vendor, company, product or variant, currency, quantity threshold and validity dates. Verify the purchase unit and pack ratio against the export and product settings. A product name alone cannot establish either. If the match is missing or ambiguous, stop and have the administrator resolve it in a test database.

**Have your own supplier file?** [Check the unit math for free](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/supplier-cost.html). For recurring USD lists, the [SKU and UOM ERP Data Pack](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=marketplace&utm_campaign=odoo_vendor_prices) separates staging rows from exceptions locally with Python 3.9 or later. It costs $299 once for one business and is included with Catalog Check Pro. Your administrator maps the vendor records. Neither this exercise nor the pack connects to Odoo or updates a database.
