# Check pack counts in draft product descriptions

A supplier sells one serving bowl per order. A draft reads “24 cm stoneware bowl, set of 4.” This fictional example has the right diameter and the wrong count. Two orders would leave the buyer expecting eight bowls when only two would ship.

[Try the browser checker](https://hunterworkflowconsulting.com/product-description-pack-check?utm_source=github&utm_medium=readme&utm_campaign=pack-review) or use the same comparison in a private export job. The command reads standard input locally. It makes no external requests and needs no package installation beyond Node.js 20 or later.

## Try a file

From the repository root in a POSIX shell, run the following commands separately. The first stops with exit code 1 so you can inspect the findings. The second checks a revised fictional draft.

```sh
node listing-copy/check.cjs --json < listing-copy/example.csv
node listing-copy/check.cjs --json < listing-copy/revised.csv
```

The first file has one conflict, one missing phrase, one ambiguous description and one matching count. The revision has four matching counts. The example only illustrates the text comparison. A reviewer still has to verify that the references are authoritative and the revised copy is true.

## Before a merchant review

1. Match each draft to an authorized SKU. Keep leading zeros. Start with [the template](example.csv) and prepare three columns in order. Use `sku`, `pack_qty` and `description`. One row represents one variant. Supply the approved number of pieces in **one sellable unit** from 1 through 99,999. Use plain English text up to 2,500 characters per description. Quote text containing commas. Limit each UTF-8 file to 100 rows plus the header and 256 KiB.
2. Check the draft. The rules recognize phrases such as “set of 4”, “six-pack” and “12 pieces per carton”. More than one count, ranges and nested packages can require human interpretation. A missing count means the parser found no supported phrase. Prices, specifications, identity and other claims remain outside this check.
3. For a private review worksheet, run `node listing-copy/check.cjs --report < prepared.csv > findings.csv`. Product row 1 is the first record after the header. The report includes row positions and counts. Keep it private. Avoid committing merchant data, prompts or findings.
4. Have the authorized reviewer resolve conflicts and rerun the command. Exit 0 means the recognized counts match. Exit 1 means at least one description needs review. Exit 2 means the input cannot be checked. Do not treat either error as a pass.

## Check a correction against the original

A draft says “set of 6” for a four-piece set. Someone changes the reference column to six. A check of that edited file alone shows a match. Comparing both files flags `reference_changed`. Keep an unedited copy with the original approved counts so the comparison has something independent to check.

```sh
node listing-copy/recheck.cjs listing-copy/example.csv listing-copy/revised.csv
node listing-copy/recheck.cjs --report listing-copy/example.csv listing-copy/revised.csv
```

The example has three counts that now match and one that still matches. The second command shows where each product appears in both files. The output omits SKUs and copy. To save it, redirect to a new, private path. Redirecting to either input can erase that file before Node starts.

- Use two separate regular CSV files with the same template and limits. Row order may change. Exact SKU spelling and leading zeros matter. A change of identifier appears as a removal and an addition. Resolve duplicate SKUs and codes differing only by capitalization within a single file before comparing.
- Exit 1 means review is needed. Check added or removed rows and changed references first. A count that stopped matching is `regressed`. A draft that still needs interpretation is `unresolved`. Each row appears in only one category. A changed reference takes priority even when the revised description also needs attention.
- Exit 2 means the inputs could not be compared. Exit 0 means the same SKU set and reference counts survived and all revised counts matched the English phrase check. A human still needs to verify that the original reference is correct, each SKU identifies the intended variant and the other product claims are accurate.

For an agency handoff, [inspect the two worked review sheets](https://hunterworkflowconsulting.com/agency-catalog-trial?utm_source=github&utm_medium=readme&utm_campaign=pack-review#worked). The existing service checks variant identity and pack count against approved sources. Confirm scope before sending any merchant material.

The optional command is independent of the Marketplace action. An existing workflow will only run this check if you add the command to it.
