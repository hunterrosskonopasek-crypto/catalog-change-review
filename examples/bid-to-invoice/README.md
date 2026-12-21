# A cheaper unit price can cost more at checkout

A distributor needs 100 fittings. North quotes $2.00 per piece and West quotes $2.16. Both sell only full packs. Which bid costs less for this order?

[Try the two quotes without signing in](https://hunterworkflowconsulting.com/supplier-bid-comparison?utm_source=github&utm_medium=readme&utm_campaign=catalog_change_review). All names, prices, orders and events below are fictional.

## Choose a supplier

Use [quotes.csv](quotes.csv). Keep SKU `00017` and line `01` as text. Both suppliers allow one pack at a time with a minimum of one.

| Bid | Pieces per pack | Packs needed | Merchandise | Freight | Order total | Extra pieces |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| North | 12 | 9 | $216 | $16 | $232 | 8 |
| West | 25 | 4 | $216 | $8 | $224 | 0 |

West costs $8 less for this order. Both bids have the same merchandise total. Freight breaks the tie. Change the West freight to $16 and the totals match. North still leaves eight extra pieces. Check whether you can use them before deciding.

## Match the delivery and invoice

The buyer chooses West. The purchase order lists 100 pieces at $2.16 each, plus $8 freight billed separately. The merchandise invoice shows $224 **before** the separate freight line. That happens to equal the total quoted for goods and freight combined.

1. Open [delivery.csv](delivery.csv). Three packs arrived, so the receiving record shows 75 pieces. The invoice bills 100. Confirm the missing 25 pieces with receiving. The expected merchandise charge for the 100 billed pieces is $216, so the invoice also shows an $8 price difference. Keep this line out of price-only totals while quantities disagree.
2. The fourth pack arrives. The supplier confirms freight was included twice and issues an $8 merchandise credit. Open [final.csv](final.csv). All three quantities are 100. The net merchandise invoice is $224 minus $8, or $216. Add the single separate $8 freight charge and the final order total is $224.

The two delivery files are successive snapshots of the same PO line. Review them separately. Appending them would count the order twice. An unmatched receipt can be a timing issue. Confirm the source records before requesting a credit.

## What if the invoice switches units?

[Reconcile a case order with a per-piece invoice](case-to-piece.md). Four examples show how to separate a short delivery from a rate change, even when the two amounts cancel.

## Use the files

Any spreadsheet can open these examples. For a repeated review, [Catalog Check Pro](https://hwc-catalog-check-pro.marinegnome.chatgpt.site/) includes the purchasing desk for one business at $149 per month. In **Compare supplier bids**, use the quote file. In **Match invoices**, run each delivery snapshot separately. The purchasing tools process up to 5,000 rows per CSV locally in the browser. Download the full report and review list before leaving the page.
