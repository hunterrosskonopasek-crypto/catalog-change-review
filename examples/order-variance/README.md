# Did the pack price reach checkout?

Three boxes of 48 jars at $74.40 add up to $223.20. One case of 144 is listed for $18.60. That is a **$204.60 listing gap**. In this fictional example the merchant approved a discounted price of $186 for the case, so the $18.60 order line is **$167.40 below the approved amount**. The two figures answer different questions.

## Open Shopify orders without installing software

[Download the order check (ZIP)](https://raw.githubusercontent.com/hunterrosskonopasek-crypto/catalog-change-review/main/examples/order-variance/HWC-Shopify-Order-Review.zip), extract [shopify-local.html](shopify-local.html) and open it in a current browser. Choose **Try fictional orders** first. The example has one line below approval, one above, one exact match and one SKU awaiting review.

1. Download the price template inside the tool. Replace every example with your own approved USD rates. Keep leading zeros. Use a single set of terms and one pack per SKU.
2. Choose the price file and a [Shopify order CSV](https://help.shopify.com/en/manual/fulfillment/managing-orders/exporting-orders) for that same market, price period and customer tier. Preserve the original rows. Use the English order headers. Keep both files local.
3. Compare orders. Save the review CSV and find each exception by record number, starting with the header as 1. Dollar differences in the CSV are in integer cents. It omits names, SKUs and order identifiers.

The file runs offline and limits each input to 4 MiB and 50,000 data records. The estimate uses line prices and quantities for paid USD orders where the subtotal ties exactly. It sets aside refunds, discounts, cancellations, missing approvals and incomplete evidence. Keep bundles, exchanges and reused SKUs separate. Confirm each exception against the original sale. Only the optional public sample link opens an external page.

## Compare prepared lines by SKU, pack and terms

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
