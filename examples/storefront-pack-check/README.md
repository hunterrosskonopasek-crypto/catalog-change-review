# The case of 12 costs $8.50. So does the single bottle.

A pack size is usually added to a product as one more option. The price, shipping weight and SKU are typed again for each one, and a copied row keeps the values of the row it came from. In this fictional store, four rows were copied and not finished.

| Product | Smaller pack | Larger pack | What the feed shows |
| --- | --- | --- | --- |
| Demo Degreaser, 32 oz | Each, $8.50 | Case of 12, $8.50 | Twelve bottles for the price of one, and both rows share one SKU |
| Demo Nitrile Gloves | Box of 100, 1.30 lb | Case of 1000, 1.30 lb | Ten boxes ship at the weight of one |
| Demo Degreaser, 1 gallon | Each, $24.00 | Case of 4, $104.00 | The case is $26.00 a gallon and has no shipping weight |

The towels in the same [sample feed](products.json) are consistent, so they are not listed: six for $16.50 is less per towel than $3.00 each, and the weight is six times the single.

## Check the sample

From the repository root with Python 3.8 or later:

```sh
python3 storefront_pack_check.py --file examples/storefront-pack-check/products.json
```

The command lists five rows and exits 1.

## Check your own store

No Python? [Run the check in your browser](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/). The page reads the same public feed from your own device.

Every Shopify store publishes a product feed at `/products.json` unless it has been closed. It holds what a shopper can already see: titles, options, prices, weights and SKUs. It holds no orders, customers, costs or stock counts.

```sh
python3 storefront_pack_check.py your-store.com
python3 storefront_pack_check.py your-store.com --pages 20 --json rows.json
```

The [script](../../storefront_pack_check.py) uses the Python standard library. It reads only that feed and the store's `robots.txt`, waits between pages, signs in to nothing and writes nothing to the store. To keep the check off the network, save the feed from your browser and pass it with `--file`.

Two rows are compared only when one option names a count, such as `Each`, `Case of 12`, `12 Pack`, `Box of 100` or `24/case`, and the rest of the label matches, so an 8 inch tie is never compared with an 11 inch one. `Roll of 100 ft`, `12 oz` and `10 x 10 x 150 mm` are measurements and are left alone, and so is `Pallet of 70 cases`, which counts containers. A weight carried by a large share of the store reads as a default and is not reported. Sold-out rows are skipped. When half or more of the multi-pack products show one pattern, such as a single price across pack sizes, the report counts it as how the store is set up and does not list each product.

| Row | Meaning | Before changing it |
| --- | --- | --- |
| Priced the same | A larger pack has the price of a smaller one | Confirm which pack the price belongs to |
| Same shipping weight | A larger pack has the weight of a smaller one | Matters when shipping is charged by weight |
| Lower shipping weight | A larger pack weighs less than a smaller one | Check which row holds the typing error |
| More per unit | The larger pack costs more for each unit | Can be intended; confirm against the price list |
| Shared SKU | Two pack sizes carry one SKU | Check what the warehouse picks for that SKU |
| No shipping weight | One pack has a weight and the other has none | Check the shipping profile for that row |

| Exit | Meaning |
| --- | --- |
| 0 | No pack size disagreed with a smaller one |
| 1 | At least one row to check |
| 2 | No public feed at that address, or invalid input |

A shared price or weight can be deliberate. The report states what the feed shows and the person who owns the item record decides.

[Ask Hunter & Co. Workflow Consulting LLC to review a full export](https://hunterworkflowconsulting.com/?utm_source=github&utm_medium=example&utm_campaign=storefront_pack_check)
