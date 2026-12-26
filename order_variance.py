"""Reconcile approved pack prices with actual line totals locally. Python 3.8+."""
import argparse
import csv
import io
import json
from pathlib import Path
import re
import sys

KEY = ['sku', 'units_per_pack', 'terms']
PRICE = KEY + ['approved_usd']
ORDER = ['line_key'] + KEY + ['packs', 'subtotal_usd']


def rows(path, header):
    with Path(path).open('rb') as f:
        data = f.read(4 * 1024 * 1024 + 1)
    if len(data) > 4 * 1024 * 1024:
        raise ValueError('File exceeds 4 MiB')
    reader = csv.reader(io.StringIO(data.decode('utf-8-sig'), newline=''), strict=True)
    if next(reader, []) != header:
        raise ValueError('Expected only these columns in order: ' + ','.join(header))
    for number, values in enumerate(reader, 2):
        if number > 50001 or len(values) != len(header):
            raise ValueError('Check column count and 50,000 row limit at record ' + str(number))
        if any(not v or v != v.strip() or len(v) > 128 or not v.isprintable() for v in values):
            raise ValueError('Blank, padded or invalid value at record ' + str(number))
        yield number, dict(zip(header, values))


def qty(v):
    if not re.fullmatch('[1-9][0-9]{0,5}', v):
        raise ValueError('Use whole pack counts from 1 through 999999 without padding')
    return int(v)


def price(v):
    if not re.fullmatch(r'[0-9]{1,11}(\.[0-9]{1,2})?', v):
        raise ValueError('Use nonnegative USD with at most two decimal places')
    dollars, _, cents = v.partition('.')
    return int(dollars) * 100 + int(cents.ljust(2, '0'))


def key(r):
    return r['sku'], qty(r['units_per_pack']), r['terms']


def compare(approved, orders):
    rates, seen, exceptions = {}, set(), []
    above = below = matched = unpriced = 0
    for number, row in rows(approved, PRICE):
        k = key(row)
        if k in rates:
            raise ValueError('Duplicate approved key at record ' + str(number))
        rates[k] = price(row['approved_usd'])
    if not rates:
        raise ValueError('No approved prices')
    for number, row in rows(orders, ORDER):
        if row['line_key'] in seen:
            raise ValueError('Duplicate line key at record ' + str(number))
        seen.add(row['line_key'])
        k = key(row)
        n, paid = qty(row['packs']), price(row['subtotal_usd'])
        if k not in rates:
            exceptions.append(dict(record=number, status='no matching approval'))
            unpriced += 1
            continue
        delta = paid - rates[k] * n
        if not delta:
            matched += 1
            continue
        above += max(0, delta)
        below += max(0, -delta)
        exceptions.append(dict(record=number, status='above' if delta > 0 else 'below',
                               difference_cents=abs(delta)))
    if not seen:
        raise ValueError('No order lines')
    return dict(lines=len(seen), matched=matched, no_approval=unpriced, above_cents=above,
                below_cents=below, review=exceptions)


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('approved')
    cli.add_argument('orders')
    cli.add_argument('--fail-on-review', action='store_true')
    args = cli.parse_args(argv)
    try:
        report = compare(args.approved, args.orders)
    except (ValueError, OSError, csv.Error) as err:
        message = str(err) if type(err) is ValueError else 'Check CSV access, quoting and UTF-8 encoding'
        print(message, file=sys.stderr)
        return 2
    print(json.dumps(report, indent=2))
    return int(args.fail_on_review and bool(report['review']))


if __name__ == '__main__':
    sys.exit(main())
