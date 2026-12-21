"""Check exact SKU text against stable supplier line references. Never print cell values."""
import argparse
import csv
import json
import re
import sys
from staging_check import BadExport, COLUMNS, DETAILS, rows


def by_reference(path):
    # A valid selling unit can change, and the SKU itself is under review.
    # Only an independently assigned, unique line reference can anchor this check.
    found = {}
    for position, row in enumerate(rows(path, COLUMNS), start=1):
        sku, ref = row[0], row[5]
        if not sku.strip() or not ref.strip() or ref in found or ref.strip() != ref:
            raise BadExport
        found[ref] = (position, sku)
    if not found:
        raise BadExport
    return found


def kind(old, new):
    if (re.fullmatch(r'[0-9]+', old) and re.fullmatch(r'[0-9]+', new)
            and len(new) < len(old) and old.lstrip('0') == new.lstrip('0')):
        return 'fewer_leading_zeros'
    return 'different_text'


def compare(original, returned):
    before, after = by_reference(original), by_reference(returned)
    totals = dict(unchanged=0, fewer_leading_zeros=0, different_text=0,
                  missing_reference=0, added_reference=0)
    details = []

    def flag(issue, source, result):
        totals[issue] += 1
        if len(details) < DETAILS:
            details.append(dict(issue=issue, original_record=source, returned_record=result))

    for ref, (i, old) in before.items():
        if ref not in after:
            flag('missing_reference', i, None)
            continue
        j, new = after[ref]
        if old == new:
            totals['unchanged'] += 1
        else:
            flag(kind(old, new), i, j)
    for ref, (j, _) in after.items():
        if ref not in before:
            flag('added_reference', None, j)
    return dict(status='review' if details else 'same_sku_text', original_records=len(before),
                returned_records=len(after), totals=totals, details=details,
                omitted=sum(totals.values())-totals['unchanged']-len(details))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('original')
    parser.add_argument('returned')
    args = parser.parse_args(argv)
    try:
        report = compare(args.original, args.returned)
    except (BadExport, csv.Error, OSError, ValueError):
        print('Cannot compare. Use two complete UTF-8 seven-column exports with a SKU and a unique '
              'line reference on every row. Check file limits and headers.', file=sys.stderr)
        return 2
    print(json.dumps(report, indent=2))
    return int(report['status'] == 'review')


if __name__ == '__main__':
    raise SystemExit(main())
