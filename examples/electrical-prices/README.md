# Check an electrical supplier’s price basis

A wire quote shows $74.69 per 1,000 feet. An import wants the price of a single foot. Rounding that price to $0.07 would put 10,000 feet at $700.00. At the quoted rate the same length costs $746.90. The difference is $46.90 before any discounts, taxes or freight. All five rows in this exercise are fictional.

## Try the import

1. [Download the supplier CSV](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/raw/refs/heads/main/examples/electrical-prices/supplier.csv). Leave the leading zeros in the SKU column intact.
2. Open the [free supplier price review](https://hunterworkflowconsulting.com/supplier-price-basis), select **Choose a CSV** and select that file. The built-in sample uses different rows.
3. Look for **4 priced · 1 held**. Select **Show only holds** and check row 5. Save the review CSV to see the quote and the reason beside each line.
4. Read the verification statement and save the seven-column draft. Compare its fields to [expected.csv](expected.csv). CSV quoting may differ.

| SKU | Supplier quote | Draft USD per selling unit |
| --- | --- | --- |
| 000017 | 275 cents for one piece | 2.75 per EA |
| 000017 | $30 for a case of 12 | 30.00 per CS |
| 000743 | $250 per 100 fittings | 2.50 per EA |
| 009810 | $74.69 per 1,000 feet | 0.07469 per FT |
| 007520 | $1.20 per piece, sold by the box | Leave blank until the supplier confirms a box price |

The first two rows show why multiplying a single price by a pack count can be wrong. Twelve pieces at $2.75 would cost $33. The quoted case costs $30. For row 5, ask the supplier for the price of one 20-piece box at the applicable quantity and date. Keep the source evidence.

## Before staging

Check that your system supports five decimal places for this wire quote or use a supported pricing basis that preserves the quoted amount. Check order multiples and tier terms separately. Never load a blank price as zero.

The [SKU and UOM ERP Data Pack](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack) runs locally with Python 3.9 or later and separates staging rows from exceptions. Edition 1 costs $299 once for one legal entity. [Existing buyers and Catalog Check Pro subscribers can find their copy here](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack#existing-pack). The free exercise is complete on its own.
