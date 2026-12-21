# The invoice total matches. Do the pieces?

A buyer orders three cases of fictional part `00418` at $30 a case. Each case has 12 pieces. The agreed price works out to $2.50 per piece. The supplier invoices individual pieces.

[Open the case-to-piece checker](https://hunterworkflowconsulting.com/case-to-piece-invoice-check?utm_source=github&utm_medium=example&utm_campaign=invoice_basis) and try the three delivery stages. The [four-row CSV](case-to-piece.csv) includes a fourth example where two errors cancel. Keep the SKU as text. Each row stands alone. Never add the four results together.

| Scenario | Received | Billed | Price per piece | Quantity difference | Rate difference | Net |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Partial delivery | 24 | 36 | $2.75 | $30 | $9 | $39 |
| Last case received | 36 | 36 | $2.75 | $0 | $9 | $9 |
| Rate corrected | 36 | 36 | $2.50 | $0 | $0 | $0 |
| Offsetting differences | 24 | 30 | $2.00 | $15 | −$15 | $0 |

## Reproduce the zero that needs a second look

Choose **Start blank** and enter 3 cases, 12 pieces per case, $30 per case, 24 received, 30 billed and $2 per piece. Confirm the units using this fictional example and run the check.

Both the invoice and the 24 received pieces at the agreed rate come to $60. Six pieces still lack receipt support. At the agreed rate those six pieces add $15. The invoice also takes $0.50 off all 30 pieces, subtracting $15. Check the packing slip and any discount agreement separately.

## Recheck the examples locally

From the repository root run `python -m unittest test_case_to_piece` with Python 3.8 or newer. The test uses exact fractions. It verifies the example amounts, including the two different routes to zero. It reads only the fictional CSV.

For another order, verify the case count in the supplier record. Use the lowest of ordered, received and billed pieces to work out the supported amount. Apply the rate change to all billed pieces. Value pieces above the supported count at the agreed rate to avoid counting the same change twice. Check earlier invoices, credits, freight, taxes and delivery timing separately before making any payment decision.

## Keep the units through import

If the same SKU appears twice in the supplier file, keep the case and each prices on separate rows. [See a supplier file, a staging file and a held row](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=example&utm_campaign=erp_pack_staging#example). The optional SKU and UOM ERP Data Pack handles one supplier’s USD price list at a time. The invoice example above is free.
