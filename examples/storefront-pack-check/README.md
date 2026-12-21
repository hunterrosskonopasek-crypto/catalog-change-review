# The case of 12 costs $8.50. So does the single bottle.

A pack size is usually added to a product as one more option. The price, shipping weight and SKU are typed again for each one, and a copied row keeps the values of the row it came from. Here are three examples from a fictional store.

| Product | Smaller pack | Larger pack | What the feed shows |
| --- | --- | --- | --- |
| Demo Degreaser, 32 oz | Each, $8.50 | Case of 12, $8.50 | Twelve bottles for the price of one, and both rows share one SKU |
| Demo Nitrile Gloves | Box of 100, 1.30 lb | Case of 1000, 1.30 lb | Ten boxes ship at the weight of one |
| Demo Degreaser, 1 gallon | Each, $24.00 | Case of 4, $104.00 | The case is $26.00 a gallon and has no shipping weight |

The towels in the same [sample feed](products.json) are consistent, so they are not listed: six for $16.50 is less per towel than $3.00 each, and the weight is six times the single.

## Check the sample

Run this command from the repository root with Python 3.8 or later.

```sh
python3 storefront_pack_check.py --file examples/storefront-pack-check/products.json
```

The command lists five findings and exits 1. It uses the saved example without contacting a store.

### Which total should the customer see?

Try this [second fictional price list](pack-prices.json) to see why pack count matters.

| Listing | What the checker finds | What to verify |
| --- | --- | --- |
| Four filters for $12.25 or six for $10.25 | The six-pack costs $2 less in total | Check whether a temporary offer covers only the six-pack. |
| A set of four for $8 or a case of twelve for $120 | If the case holds 12 sets, it contains 48 units at $2.50 each. The set is $2 per unit. | Ask the supplier whether the case holds sets or individual units. |

```sh
python3 storefront_pack_check.py --file examples/storefront-pack-check/pack-prices.json --json pack-review.json
```

The two findings include both variant IDs. Use them to locate the rows in your own records. A difference alone does not establish a pricing error or lost revenue.

**Can a customer build the same case for less?** A four-pack at $7 plus a six-pack at $10 beats a $19 ten-pack by $2. [Check up to five sizes and download the comparison](https://hunterworkflowconsulting.com/pack-price-check?utm_source=github&utm_medium=example&utm_campaign=storefront_pack_check#mix) on your device.

## Check a promotion

In the [fictional team brief](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?example=promotion#brief), two six-packs cost $12 and a 12-pack costs $15. Compare the same 12 pieces using the higher Shopify compare-at prices.

| Listing | Two small packs at reference prices | One large pack | Decision |
| --- | --- | --- | --- |
| Shipping tags | $18 | $15 | Check the promotion dates before changing the case price. |
| Key rings | $14 | $15 | The case still costs $1 more. Verify the regular price and quantity rules. |

```sh
python3 storefront_pack_check.py --file examples/storefront-pack-check/promotion.json --check-promotions --json review.json
```

The command exits 1 and keeps both original findings. The optional `promotion` field describes the reported pair only. If a price warning changes direction it still counts as `persists`. A cleared pair is `sensitive`. A blank or null compare-at field keeps the listed price. Two blanks give `none`. A missing field, an invalid reference or a possible case of sets gives `unclear`. Confirm actual contents, visibility and cart terms. Compare-at prices cannot establish a past sale.

The browser and command use different screening rules. The command flags a unit price increase over 2% and summarizes widespread patterns separately. Use the browser for a printable summary of a Shopify CSV. The team brief carries counts and suggested checks without product names, prices or SKUs. The JSON file contains product details and should stay with the review team.

## Check your own store

No Python? [Run the check in your browser](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/). The page reads the same public feed from your own device.

Use the public product feed only for a store you own or have permission to review. Some stores restrict this feed. If access is limited, use your authorized saved copy or [compare two exports in the browser](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?upload=1#upload).

```sh
python3 storefront_pack_check.py your-store.com
python3 storefront_pack_check.py your-store.com --pages 20 --json rows.json
```

The [script](../../storefront_pack_check.py) uses the Python standard library. It reads only that feed and the store's `robots.txt`, waits between pages, signs in to nothing and writes nothing to the store. To keep the check off the network, save the feed from your browser and pass it with `--file`.

Two rows are compared only when one option names a count, such as `Each`, `Case of 12`, `12 Pack`, `Box of 100` or `24/case`, and the rest of the label matches, which keeps an 8-inch tie separate from an 11-inch one. `Roll of 100 ft`, `12 oz` and `10 x 10 x 150 mm` are measurements and are left alone, and so is `Pallet of 70 cases`, which counts containers. A weight carried by a large share of the store reads as a default and is not reported. Sold-out rows are skipped. With at least four comparable products, a pattern affecting half or more is summarized once. A full last page warns you that more listings may exist. The checker compares each larger pack with the smallest and preceding sizes. Confirm customer tier, currency and checkout discounts separately.

| Row | Meaning | Before changing it |
| --- | --- | --- |
| Lower total | The larger pack costs less in total | Confirm the promotion and currency |
| Priced the same | A larger pack has the price of a smaller one | Confirm which pack the price belongs to |
| Same shipping weight | A larger pack has the weight of a smaller one | Matters when shipping is charged by weight |
| Lower shipping weight | A larger pack weighs less than a smaller one | Check which row holds the typing error |
| More per unit | The larger pack costs more for each unit | Check the approved price list |
| Shared SKU | Two pack sizes carry one SKU | Check what the warehouse picks for that SKU |
| No shipping weight | One pack has a weight and the other has none | Check the shipping profile for that row |

| Exit | Meaning |
| --- | --- |
| 0 | No flags in the rows read. Check whether any pairs qualified. |
| 1 | Individual findings or a pattern across the store |
| 2 | Input, access or output problem |

A shared price or weight can be deliberate. The report states what the feed shows and the person who owns the item record decides.

## Need a second review?

[See the $750 audit scope](https://hunterworkflowconsulting.com/data-audits?utm_source=github&utm_medium=example&utm_campaign=storefront_pack_check#catalog) for one product family and up to 500 source rows. Confirm fit and availability before sending files.

For a supplier price list going into an ERP, [preview the $299 SKU and UOM ERP Data Pack](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=example&utm_campaign=storefront_pack_check#example). This separate download checks supplier CSVs locally and requires Python 3.9 or newer.
