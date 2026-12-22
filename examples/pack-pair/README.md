# Can a ten-pack weigh less than a six-pack?

[Try the example in your browser](https://hwc-catalog-check-pro.marinegnome.chatgpt.site/pack-check). Choose **Start blank** to enter your own figures. No sign-in or upload is needed.

A fictional store has carried the same two rows in every export since launch. Comparing yesterday’s file with today’s shows no changes. Here’s what a customer buying 30 pieces sees.

| Pack size | Price per pack | Shipping weight per pack | Packs for 30 pieces | Order total |
| --- | ---: | ---: | ---: | ---: |
| 6 | $24.00 | 720 g | 5 | $120.00 |
| 10 | $46.00 | 310 g | 3 | $138.00 |

Buying tens costs **$18 more** for the same 30 pieces. Each ten-pack also appears to weigh 410 g less than a six-pack. First check that the selected variants contain the same product. Compare the price period, promotions, availability and freight terms. Weigh a sealed pack of each size and verify the units and SKU mapping before editing either row.

## Check an unchanged export

Run these commands from the repository root using Python 3.8 or later. The [sample CSV](export.csv) matches the two rows in the browser example.

```sh
python3 review.py examples/pack-pair/export.csv examples/pack-pair/export.csv --key item --key variant --field units --field price_usd --field weight_g --fail-on-change
```

The two snapshots agree, so that command exits 0. Now check the relationship between the rows in just one file.

```sh
python3 pack_pair.py examples/pack-pair/export.csv --amounts
```

The second command exits 1. It reports `higher_unit_price` and `same_or_lower_weight`. The first common whole-pack order has 30 pieces. The difference in cents is the larger-pack order minus the smaller-pack order.

## How far can the ten-pack price go?

Divide $120 by three. At **$40.00** per ten-pack the totals match. At $40.01 the customer pays three cents more. When division leaves a fraction of a cent, `ceiling_cents` rounds down so the larger-pack order stays at or below the smaller-pack total. This comparison excludes freight and tax. It makes no assumption about margin or actual sales.

In the [second fictional file](rechecked.csv) the store confirms a price of $40.00 and weighs a ten-pack at 1,200 g. Check it again.

```sh
python3 pack_pair.py examples/pack-pair/rechecked.csv
```

There are no flags, so the command exits 0. A price or weight change still needs its own approval.

## Use your own pair

Export one item with two different variants to a UTF-8 CSV up to 16 KiB. Keep the exact header, put the smaller size first and use short names. Item names must match after trimming spaces. Capitalization matters. Use whole pieces (up to seven digits), positive USD prices (nine digits before the point and up to two after), and packed weights in grams (nine digits before the point and up to three after). Use a blank or zero for unknown weight.

Run `python3 pack_pair.py your-pair.csv` as a separate check before an import. By default only the flags appear in logs. Use `--amounts` locally if your quantities or prices are confidential. Keep real data files outside public repositories.

| Exit | Meaning |
| --- | --- |
| 0 | No rule fired for this pair. |
| 1 | Review a higher unit price, a flat or falling pack price, or missing, equal or falling weight. |
| 2 | The input is unreadable or invalid. Check the two rows before proceeding. |

This script runs separately from the published Action. For a Shopify products feed, [check the storefront example](../storefront-pack-check/README.md). For multiple items, [Catalog Check Pro](https://hwc-catalog-check-pro.marinegnome.chatgpt.site/pack-check) compares neighboring sizes across up to 5,000 rows and exports flagged rows on your device.

## What if there are three sizes?

A customer can skip the middle size. [Compare all three ways to buy 48 clips](three-sizes.md), then switch from one-time prices to a refill plan. The preferred pack changes even though both price lists look similar.
