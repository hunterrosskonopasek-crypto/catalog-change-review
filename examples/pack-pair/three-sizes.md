# Is the case really the cheapest way to buy 48 clips?

A fictional office supplier offers sleeves of eight clips, boxes of 24 and cases of 48. Two boxes cost $45.60. A case at $40.80 looks like a $4.80 discount. A customer who chooses six sleeves instead pays **$38.40**.

| How to buy exactly 48 | One-time price | Refill price per delivery |
| --- | ---: | ---: |
| Six sleeves | 6 × $6.40 = **$38.40** | 6 × $6.00 = $36.00 |
| Two boxes | 2 × $22.80 = $45.60 | 2 × $20.40 = $40.80 |
| One case | $40.80 | **$35.52** |

On a refill plan the case wins by $0.48 over six sleeves. Keep the columns separate. A recurring order can involve different commitments, freight or quantity limits.

## Check all three pairs

1. [Download the six tab-separated rows](https://raw.githubusercontent.com/hunterrosskonopasek-crypto/catalog-change-review/main/examples/pack-pair/three-sizes.tsv) or open the [sample file](three-sizes.tsv) and copy its raw contents. It has no header.
2. Go to the [free pack comparison](https://hunterworkflowconsulting.com/pack-price-check#price-proof). Paste the six rows into **Paste rows from Excel without headings** and choose **Check pairs**. The comparison runs in your browser.
3. Read the last pair of each group. The one-time case costs **$2.40 more** than six sleeves. The refill case costs **$0.48 less**. The workbook preserves the labels. The optional current-pack CSV uses numbered pairs instead.

The first pair in each group compares a sleeve with a box at 24 pieces. For the other two pairs the common quantity is 48. Each result is the cost of the larger packs minus the cost of the smaller packs. The figures describe alternative orders and should never be added together.

| Purchase terms | 8 vs 24 | 24 vs 48 | 8 vs 48 |
| --- | ---: | ---: | ---: |
| One-time | +$3.60 | −$4.80 | +$2.40 |
| Refill | +$2.40 | −$5.28 | −$0.48 |

## Use your own prices

Keep one product, variant and purchase arrangement together. Replace the counts and prices with those of the same item, in USD per pack. Compare each pair, including the smallest and largest. Check whether enough packs are available and whether shipping, deposits or discounts change the total. If a combination of sizes is allowed, use the [mixed basket calculator](https://hunterworkflowconsulting.com/pack-price-check#mix).

For an existing [Catalog Check Pro](https://hwc-catalog-check-pro.marinegnome.chatgpt.site/pack-check) subscription, the [six individual pack records](three-sizes.csv) show how to separate one-time and refill prices in Pack review. The example weights are fictional. That report compares neighboring sizes in each group. Use the three-pair method above for the skipped size. For help reviewing a catalog, [request a scoped review](https://hunterworkflowconsulting.com/data-audits#catalog).
