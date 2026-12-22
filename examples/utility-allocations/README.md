# When the bill balances but the fund is wrong

One fictional electricity bill totals 10,000 kWh and $1,500. The first import moves 100 kWh and $15 from one fund to another. A check of the master totals alone passes.

| Allocation | Approved | Imported | Corrected |
| --- | --- | --- | --- |
| Federal | 7,500 kWh · $1,125 | 7,600 kWh · $1,140 | 7,500 kWh · $1,125 |
| State | 2,500 kWh · $375 | 2,400 kWh · $360 | 2,500 kWh · $375 |

1. Save the raw [approved reference](reference.csv), [first import](import.csv) and [correction](recheck.csv) as CSV files.
2. Open the [utility allocation checker](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/allocation-check.html). Choose the three files in order and select **Compare files**.
3. Look for four differences in the first import and zero in the recheck. Download the issue list for exact values. The corrected rows appear in a different order. The comparison follows the bill, line and fund IDs.
4. To see an unresolved case, use the first import again in the third slot. The four differences should remain.

The checker compares the files in your browser. It checks the allocations you supply. It cannot decide what funding rules apply or whether the export includes every bill. Use authorized, non-sensitive records. Keep identifiers as text, use one reporting month and unit per bill, and keep master totals separate from fund totals.

For a scoped review, the [quote form](https://form.jotform.com/263065301224041?whatIs=Import%20check&q4_textarea2=Please%20quote%20an%20independent%20utility%20import%20review%20by%20bill%2C%20line%20and%20funding%20source.%20Scope%20only.%20No%20data%20or%20attachments.%0AApproximate%20bill%20count%20and%20month%20range%3A%0AImport%20and%20recheck%20dates%3A%0AWho%20will%20review%20the%20differences%3A%0AQuote%20needed%20by%3A) asks about approximate volume, reporting period, deadlines and who will review the results. Leave out actual bills and identifiers.
