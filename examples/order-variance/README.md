# Did the pack price reach checkout?

Three boxes of 48 jars at $74.40 add up to $223.20. One case of 144 is listed for $18.60. That is a **$204.60 listing gap**. In this fictional example the merchant approved a discounted price of $186 for the case, so the $18.60 order line is **$167.40 below the approved amount**. The two figures answer different questions.

[Try one line in your browser](https://hunterworkflowconsulting.com/shopify-pack-review#review) or compare up to 50,000 lines offline. Use the [approved prices](approved.csv) and [order lines](lines.csv) with Python 3.8 or later from the repository root.

```sh
python order_variance.py examples/order-variance/approved.csv examples/order-variance/lines.csv
```

| CSV record | What to check |
| --- | --- |
| 2 | The retail case came through $167.40 below the approved total. Inspect the case multiplier and promotion. |
| 3 | Two trade cases match the $320 trade total. Keep the retail rate separate. |
| 4 | The cups are $39 above the approved amount. Review the price applied to the customer. |
| 5 | SKU 17 has no approval. Keep the leading zeros on 0017. |
| 6 | Three smaller boxes match their $223.20 total. |

## Use your own files locally

Copy only the example columns in the same order to UTF-8 CSV. Keep customer details, addresses and payment identifiers out. Use an arbitrary unique line key. Assign a terms code that identifies the approved price period, market, tier and discounts. Match the SKU and pack size exactly. Use nonnegative US dollar amounts after line discounts and before tax and shipping. Review returns, bundle allocations and credits separately.

Both files are limited to 4 MiB each. Duplicate approval keys or line keys stop the comparison. The report uses record numbers including the header and integer cents. It separates amounts above and below approval and leaves unmatched rows unpriced. Check each exception before changing any price. These amounts do not measure profit or establish what can be collected. Keep the result private. With `--fail-on-review`, exit 1 flags exceptions. Invalid input exits 2.

## Check the public listings first

[Scan a public Shopify store free](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/) or [see the sample and order Hunter & Co.’s $195 whole-store check](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/whole-store-check.html). The paid review covers one public Shopify catalog. We email the spreadsheet within two business days of payment. Fewer than five confirmed rows means a full refund. You keep your private order data on your machine.
