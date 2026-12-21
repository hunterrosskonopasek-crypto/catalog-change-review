# One price fixed, three new flags

A packing supplier corrected a carton price from $8.50 to $85. The revised file also gave a ten-pack the code for one mailer. The price correction was right. The SKU still needed work.

This is a fictional audit of five products and ten variants. All files are small, plain CSVs. They use made-up prices and product codes. Do not import them into a live store.

## Reproduce the comparison

1. Download [original.csv](https://raw.githubusercontent.com/hunterrosskonopasek-crypto/catalog-change-review/main/examples/shopify-revision/original.csv) and [revision.csv](https://raw.githubusercontent.com/hunterrosskonopasek-crypto/catalog-change-review/main/examples/shopify-revision/revision.csv). If your browser shows the rows, use Save As and keep the CSV extension.
2. In the [Shopify export checker](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/?upload=1#upload), choose the original file first, then the revision. The files stay in your browser.
3. Download the changes and compare them with [the expected rows](changes.csv). You should see four edited variants, one original-only variant, one revised-only variant and five unchanged variants.
4. Use the [fictional source notes](sources.csv) to judge the changes. Open the [editable findings](findings.csv) and record the evidence for each decision in the last column.

## What needs a decision?

The checker flags one product in the original and three in the revision. The change list holds six lines because it keeps both sides of a renamed option separate. A person reviewing the packaging notice can relate those two lines, giving five decisions.

| Record in both exports | Source | What the reviewer found | Decision |
| --- | --- | --- | --- |
| 3 · Carton labels | A1 | The 12-pack now matches the approved $85 case price. | Keep the corrected price. |
| 5 · Paper mailers | A2 | Both rows now say PM-01. The warehouse assigns PM-10 to ten. | Restore PM-10 on record 5 and rerun the check. |
| 7 · Sealing tape | A3 | Six rolls list 180 g. One roll lists 220 g. | Verify the packed case weight. Shipping charges remain unknown. |
| 9 · Edge guards | A4 | The pack is $22. Eight singles cost $20. | Confirm whether the $2 premium was approved. |
| 11 · Padded sleeves | A5 | The label changed from 12 to 10. The code still says PS-12. | Confirm the effective date and replacement code before mapping. |

## Field map

The header counts as record 1. The checker pairs the product handle, option names and option values. The original and revision deliberately use different generations of Shopify CSV headings.

| Original | Revision | Meaning |
| --- | --- | --- |
| Handle | URL handle | Product identifier |
| Option1 Name and Option1 Value | Option1 name and Option1 value | Pack selection |
| Variant Price | Price | Base price in USD for this example |
| Variant SKU | SKU | Warehouse code |
| Variant Grams | Weight value (grams) | Listed shipping weight |
| Variant Requires Shipping | Requires shipping | Physical shipping requirement |

## Use this with a real catalog

Compare exports for the same product selection and currency. Preserve a copy of your approved data. New or missing options can reflect a selection change. Verify them before updating the store. Treat the report as a review worksheet and keep your import file separate.

For a second review, [see the scope and pricing of the one-family catalog audit](https://hunterworkflowconsulting.com/data-audits?utm_source=pack-check&utm_medium=tool#catalog). Start with the product family, approximate row count and release date. Keep customer records and supplier files out of the initial inquiry.
