# Did the parts import preserve the reorder limits?

A receiving clerk looks up part `00073`. The new list shows `73`. They might be different items, so this check flags the old code as missing and the new code as added. It never guesses which one to use.

In the same fictional import, part `00851` now has a minimum of 14 and a maximum of 3. The report shows both what changed and why those values could cause a problem.

## Run the example

From the repository root with Python 3.8 or later, run the first comparison. All processing happens locally.

```sh
python -m examples.parts_import.check examples/parts_import/approved.csv examples/parts_import/staged.csv
```

Expect exit 1 and four findings for the two affected parts. Now check the correction against the original list.

```sh
python -m examples.parts_import.check examples/parts_import/approved.csv examples/parts_import/staged.csv examples/parts_import/corrected.csv
```

The result keeps the first four findings and returns an empty `corrected` list. The rows changed order. All four fields match the approved file. Exit 0 applies to the latest comparison only.

## Use a copy of your own export

Use separate, complete UTF-8 CSV files for one stocking location. Match the cutoff and stock unit. Each part must have a single bin and a single pair of whole, nonnegative limits. Multi-bin and fractional stock need different rules.

| Header | What to check |
| --- | --- |
| `part` | Unique text code with leading zeros preserved. The check keeps case and punctuation. |
| `bin` | Nonblank storage location. |
| `minimum`, `maximum` | Whole digit strings. Minimum may equal maximum. A formatting change such as `01` to `1` still appears. |

Save a copy directly from each system. Opening and resaving a file in a spreadsheet can remove leading zeros. Keep sensitive files off public repositories. The report gives record numbers and changed field names without printing part or bin values. Numbering starts at the first data record, excludes the header and skips physical blank lines while counting their position.

- **Exit 0** means the latest file matches the reference on the four fields. Extra columns and other business rules remain outside this review.
- **Exit 1** means a reviewer has work to do. Resolve problems in the approved list first. A parts owner should sign off on intentional differences before a new baseline is used.
- **Exit 2** means the inputs could not be compared. Check the file paths, CSV structure, headers and encoding.

For a related location check, [compare an asset register with two exports](https://hunterworkflowconsulting.com/facilities-import-review#recheck). For a separate review of parts, [request a written scope](https://form.jotform.com/263065301224041?whatIs=Catalog&q4_textarea2=Please%20scope%20a%20parts%20and%20stock%20limit%20comparison%20from%20the%20GitHub%20example.%0AApproximate%20row%20count%20and%20test%20date%3A). Include only a row count and a target test date. Keep private records out of the form.
