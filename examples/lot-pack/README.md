# Can every lot fill the dealer's order?

A distributor changes from six sleeves per case to eight. The feed now promises eight for every case of CS-42. The warehouse can still pick either lot.

| Pickable lot | Sealed cases | Pieces per case | Pieces on hand | Pieces advertised |
| --- | ---: | ---: | ---: | ---: |
| A17 | 14 | 6 | 84 | 112 |
| B04 | 9 | 8 | 72 | 72 |

If the entire older lot ships under that offer, **14 cases would be short by 28 pieces**. These are fictional stock counts. The calculation describes what could ship, without assuming any sales or losses.

[Try the decision in your browser](https://hunterworkflowconsulting.com/catalog-release-rehearsal). Or run the check locally with Python 3.8 or newer. No installation of third-party packages or upload is needed.

## Check a change and its correction

From the repository root, run

```sh
python3 lot_pack.py examples/lot-pack/stock.csv examples/lot-pack/proposed.csv --corrected examples/lot-pack/corrected.csv
```

The JSON keeps the first result. `short` points to stock and route record 1. `mixed_packs` identifies the two routes sharing one offer. The [correction](corrected.csv) assigns each lot to its own dealer offer. Both routes now agree with the original [stock](stock.csv).

**Before releasing the feed**, ask the fulfillment lead to place a test order for each offer and verify the warehouse pick, carton label and packing slip. A spreadsheet split alone cannot enforce the warehouse's choice. If picking cannot honor the split, keep the offer on hold until the stock or routing changes.

## Try your own exports

Use one warehouse, one seller and one dealer channel at the same cutoff. Include all lots eligible to ship for the offers in scope. Consolidate split locations only after verifying their labels. The check cannot see a lot missing from both files.

| File | Columns | One record per |
| --- | --- | --- |
| [Stock](stock.csv) | `sku,lot,cases,actual_each` | Pickable SKU and lot. Enter the number of sealed cases and the verified pieces in one case. |
| [Routes](proposed.csv) | `sku,lot,offer,promised_each` | SKU and lot linked to one orderable offer. Enter the pieces promised for one case. |

Use the same four headers in any order, UTF-8 CSV, at most 5,000 data records and 3 MiB per file. IDs are case sensitive and preserve leading zeros. Use printable IDs of 1–128 characters without surrounding spaces. Counts must be whole numbers from 1 through 999,999,999 with no separators or leading zeros. Exclude depleted stock. This check assumes each SKU and lot maps to exactly one offer, and each offer identifies one SKU with one consistent case count. Use a separate review for assorted cases or many-to-many routing.

- A missing route or unknown lot needs investigation. Only matched lots contribute to the piece counts. Check `all_lots_matched` before interpreting those totals.
- Short and extra pieces stay separate. A single lot may also be part of a mixed offer. Count the piece difference once.
- Reports use data record numbers starting at 1 after the header. The last comparison controls the exit code. A consistent file returns 0, findings return 1, and an invalid input returns 2. Running without `--corrected` checks just the proposal. A consistent result covers the fields supplied.

## Practice with the people who approve a release

For a free five-minute exercise, have the buyer and warehouse lead independently choose an instruction for CS-42. Compare what each person would accept as evidence before sending the feed.

The optional [Catalog Release Rehearsal for Distributor Teams](https://hunterkonopasek.gumroad.com/l/catalog-release-rehearsal?utm_source=github&utm_medium=example&utm_campaign=lot_pack_review&utm_content=team_rehearsal) is a $1,000 self-led, 65-minute exercise for one organization and up to 12 internal participants. The two downloads include 18 cases, scoring materials and a reusable field decision sheet. The free check works on its own.
