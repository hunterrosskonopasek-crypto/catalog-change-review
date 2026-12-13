# The wrong six-pack

A supplier corrects a twelve-pack to six. The second export still has one discrepancy. This time it affects a different product.

| SKU as text | Approved | First proposal | Revision | Final check |
| --- | --- | --- | --- | --- |
| `0017` | Case of 6 | **Case of 12** | Case of 6 | Case of 6 |
| `17` | Each | Each | **Case of 6** | Each |
| `08` | Box of 8 | Box of 8 | Box of 8 | Box of 8 |

Keep the leading zeros. An order for ten selling units of `17` represents ten pieces in the [approved file](approved.csv) and sixty in the [revision](revision.csv). The difference is fifty pieces. These are fictional records. Only the catalog owner can verify the intended selling unit.

## Reproduce the review

[Download the source](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/archive/refs/heads/main.zip) and open a terminal in the extracted folder containing `catalog_brief.py`. Use Python 3.8 or later. The command needs no packages or network access.

```sh
python3 catalog_brief.py examples/catalog-recheck/approved.csv examples/catalog-recheck/proposal.csv examples/catalog-recheck/revision.csv
```

Expect exit 1. The report shows one finding in the [first proposal](proposal.csv) and one in the revision. One key is newly flagged, one is no longer flagged and none are flagged in both. To locate the new problem in private, run the detailed check on the revision.

```sh
python3 review.py examples/catalog-recheck/approved.csv examples/catalog-recheck/revision.csv
```

The approved and revised files both point to data record 2. Both `selling_unit` and `pack_qty` changed. Now try the [checked export](checked.csv).

```sh
python3 catalog_brief.py examples/catalog-recheck/approved.csv examples/catalog-recheck/proposal.csv examples/catalog-recheck/checked.csv
```

Expect exit 0. The selected fields now agree with the approved export. This result cannot authorize an import. Check that all three snapshots cover the same products and the relevant fields.

## Use your files

Supply a separate, complete UTF-8 CSV for each stage. Omit the third path for a first review. Specify repeated `--key`, `--field` and `--after-field` options as in the [main guide](../../README.md#use-your-exports). The proposal and revision use the same column names. The approved file is read once.

- Exit 1 means the latest export has at least one finding. An invalid earlier file still stops the check with exit 2. The command also rejects a repeated path, a hard link to another input and header-only exports.
- A duplicate group counts as one flagged key. The report counts the affected rows separately. If a key is incomplete anywhere, the report withholds movement counts. When a key changes, review the two identities separately. An item can remain flagged for a different reason.
- The summary omits source values, paths, headers and record numbers. Keep counts private if your agreements require that. If you need a private record of individual decisions, use [successive release reviews](../../README.md#recheck-successive-releases).

### Automate a recheck

Use this step after checkout in a Linux job with Python 3. The example uses the current main branch. Pin the reviewed commit for production. Earlier Marketplace tags do not include this mode.

```yaml
- name: Check the corrected supplier export
  uses: hunterrosskonopasek-crypto/catalog-change-review@main
  with:
    review-mode: catalog-brief
    before: catalog/approved.csv
    after: catalog/proposal.csv
    corrected: catalog/revision.csv
```

The step writes counts to standard output and a decision checklist to the [job summary](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#adding-a-job-summary). The workflow and runner can show your input paths. Use a workspace with suitable access and keep supplier data out of public repositories. The step never sends a request or changes the exports.

### When a supplier pack changes

Check the supplier’s unit and quantity before staging a conversion. [Try the three-row ERP example](https://hunterworkflowconsulting.com/sku-uom-erp-data-pack?utm_source=github&utm_medium=example&utm_campaign=catalog_recheck#example) to see which rows go into the import file and which need a decision. The sample is free. The separate $299 SKU and UOM ERP Data Pack is for one business.

To ask HWC about a review, run the local command with `--help-links`. If the latest comparison has findings, it includes an editable request for one family of up to 500 rows or a separate quote for a larger export. A pack or selling unit change also brings up the sample. The links contain no file values or counts. You choose whether to open a link and whether to submit a request.
