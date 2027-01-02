# Compare ERP pack staging files

## When the case price stays flat

The supplier still quotes **$30 per case** for SKU `00017`. The case now holds ten pieces instead of twelve. The price per piece rose 20%, from $2.50 to $3.00. A single still costs $2.75. Which unit would you order?

| Fictional quote | Buy exactly 120 pieces by the case | Buy 120 singles | Lower cost |
| --- | ---: | ---: | --- |
| [12 per case](approved.csv) | 10 × $30 = $300 | $330 | Cases by $30 |
| [10 per case](ten-per-case.csv) | 12 × $30 = $360 | $330 | Singles by $30 |

The $60 difference compares the two case orders. Switching to singles under the second quote saves $30 relative to the new case order. Confirm the pack specification before acting. A liner marked 40 × 46 inches gives its dimensions. Ask the supplier how many liners ship in one case.

### Has freight moved into the invoice price?

A different supplier quotes $30 for twelve pieces plus $6 shipping per case. The next quote is $36 for twelve, including the same $6 shipping. The invoice line rose 20%, but the delivered cost stayed at $3 per piece. Keeping the old $6 freight charge in your system would put the second quote at $3.50 per piece.

[Check both quotes in your browser](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/case-freight/). Use the same product, destination and delivery terms. If the supplier includes freight but cannot break it out, you can still compare delivered prices. Ask for the freight amount before comparing the product alone.

For repeated small changes, compare with the last price you approved for quoting customers as well as the last file you received. A move from $10 to $10.20 to $10.40 is below 3% at each step and 4% from the original price.

Run this free comparison from the repository root with Python 3.9 or later. It reads two CSVs locally and prints a summary.

```sh
python3 case_cost.py examples/erp-pack-staging/approved.csv examples/erp-pack-staging/ten-per-case.csv 00017 120
```

Replace the two paths, exact SKU and piece count to compare your own **reviewed** staging files. Check that both files refer to the same supplier, item and purchasing terms. The seven columns omit the supplier name. Resolve any exceptions separately. Keep private files outside the repository. Your shell may retain the command.

Each file must have one `CS` row and one `EA` row for that SKU, both in pieces, with positive USD prices, counts, source references and dates. Other SKUs are outside this check. Use 1 to 999,999 pieces. The calculation assumes the vendor allows mixed quantities at those prices. It compares singles with as many full cases as fit plus loose pieces for the remainder. It excludes extra pieces, tier pricing, freight and tax.

[Prepare a supplier CSV for free](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/supplier-cost.html#prepare). For recurring files the optional [SKU and UOM ERP Data Pack](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack#pack-fit) separates staged rows from exceptions before this comparison. It does not independently confirm physical counts.

## Check the records

The [public Edition 1 sample](https://hunterworkflowconsulting.com/erp-pack-preview/import-staging.csv) lists SKU `00017` twice. A case contains 12 each and costs $30.00. An each costs $2.75. The [approved.csv](approved.csv) fixture is that sample.

## One SKU, two units and a price swap

[Open the free comparison](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/import-check.html?example=case-each#results) or save [the approved rows](approved.csv) and [the fictional swapped rows](swapped.csv). Compare the two files using `sku` for both ID columns. Look under **Prices by SKU and selling unit**. The general check skips the repeated SKU. The separate check pairs each unit even when the rows move.

| SKU | Selling unit | Approved | Proposed | Difference per selling unit |
| --- | --- | ---: | ---: | ---: |
| 00017 | Case of 12 | $30.00 | $2.75 | −$27.25 |
| 00017 | Single | $2.75 | $30.00 | +$27.25 |

The two changes cancel if you add one case and one single. An order for ten cases alone would differ by $272.50. Confirm the supplier quote and the selling unit before changing the import.

To prepare staging and exception files from a single supplier list, [see the offline ERP Data Pack](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=example&utm_campaign=unit_swap). The free comparison above works without a license.

## More checks

**Six rows went in. Six came back.** [Find the three changed SKUs](sku-text/README.md) with a free Excel review and a local recheck that follows each supplier line when rows move.

[Try the Excel exercise](case-or-each.md) to find the missing selling unit, compare case and each prices and keep the leading zeros on the SKU.

If your supplier uses different column names, [prepare the input CSV in your browser](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=example&utm_campaign=erp_pack_staging#prepare-file). To try it, download the [three-row supplier example](https://hunterworkflowconsulting.com/erp-pack-preview/supplier.csv) and rename `sku` to `Item Number` and `price_usd_per_selling_unit` to `USD net`. Choose `USD net` for the price per selling unit and download the mapped CSV. Run it through the Edition 1 validator. Both prices for `00017` appear in staging, and `H-10` goes to the exceptions file because its box quantity is blank.

**Before comparing releases**, [account for each input row](handoff/README.md). A held product can slip into the import while an approved one disappears. The row counts still match.

Place approved and proposed `import-staging.csv` snapshots from the same catalog in your private repository. Add this workflow at `.github/workflows/check-staging.yml`. Set both paths to the corresponding files. Use only data you are authorized to store on that runner.

```yaml
name: Check ERP staging
on: [pull_request]
permissions:
  contents: read
jobs:
  review:
    uses: hunterrosskonopasek-crypto/catalog-change-review/.github/workflows/review-erp-pack.yml@7a9724a0b65a82d334124d9a12d4292df25fc035
    with:
      approved: catalog/approved/import-staging.csv
      proposed: catalog/proposed/import-staging.csv
```

With the sample on both sides, the job passes. Change only the case price from `30.00` to `2.75` in the proposal and the job flags one changed price on record 1. The each on record 2 still matches. The comparison uses SKU and selling unit together. It checks base unit, units per selling unit, price per selling unit, evidence reference and approval date. The job log reports record numbers and changed field names. Review held rows in the pack's separate exceptions file before importing.

To run the same check locally from this repository:

```sh
python3 review.py --fail-on-change --key sku --key selling_unit \
  --field base_unit --field base_units_per_selling_unit \
  --field price_usd_per_selling_unit --field evidence_ref --field approved_on \
  catalog/approved/import-staging.csv catalog/proposed/import-staging.csv
```

[See the supplier rows, staging output, exceptions and pack pricing](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack#example).
