"""Review one explicit pair of package sizes with exact integer arithmetic."""
import argparse
import csv
import io
import json
import math
from pathlib import Path
import re
import sys

HEADER = ["item", "variant", "units", "price_usd", "weight_g"]
LIMIT = 16384


def _parse(row):
    if len(row) != len(HEADER):
        raise ValueError("Expected five fields per row.")
    item, variant, count, price, weight = [cell.strip() for cell in row]
    if not item or not variant or max(len(item), len(variant)) > 256:
        raise ValueError("Use short, nonempty item and variant names.")
    if not re.fullmatch(r"[0-9]{1,7}", count) or int(count) == 0:
        raise ValueError("Units must be positive whole numbers up to seven digits.")
    if not re.fullmatch(r"[0-9]{1,9}(?:\.[0-9]{1,2})?", price):
        raise ValueError("Check the USD price per pack.")
    dollars, _, fraction = price.partition(".")
    cents = int(dollars) * 100 + int(fraction.ljust(2, "0"))
    if cents == 0:
        raise ValueError("Use positive prices.")
    if weight and not re.fullmatch(r"[0-9]{1,9}(?:\.[0-9]{1,3})?", weight):
        raise ValueError("Use grams with at most three decimal places.")
    grams, _, fraction = weight.partition(".")
    mg = int(grams or "0") * 1000 + int(fraction.ljust(3, "0"))
    return item, variant, int(count), cents, mg


def check(raw):
    if len(raw) > LIMIT:
        raise ValueError("The two-row file exceeds 16 KiB.")
    text = raw.decode("utf-8-sig")
    if re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ufffd]', text):
        raise ValueError("Check CSV characters.")
    rows = list(csv.reader(io.StringIO(text, newline=""), strict=True))
    if len(rows) != 3 or rows[0] != HEADER:
        raise ValueError("Use the exact header and two data rows.")
    name, variant, units, cents, weight = _parse(rows[1])
    other, second, more, price, heavy = _parse(rows[2])
    if name != other or variant == second or more <= units:
        raise ValueError("Use the same item and two distinct variants, smaller first.")
    divisor = math.gcd(units, more)
    small, large = more // divisor, units // divisor
    first, last = small * cents, large * price
    flags = []
    if last > first:
        flags.append("higher_unit_price")
    if price <= cents:
        flags.append("same_or_lower_pack_price")
    if not weight or not heavy:
        flags.append("missing_weight")
    elif heavy <= weight:
        flags.append("same_or_lower_weight")
    return dict(pieces=units * small, small_packs=small, large_packs=large,
                small_total_cents=first, large_total_cents=last,
                difference_cents=last - first, ceiling_cents=first // large, flags=flags)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    parser.add_argument("--amounts", action="store_true", help="Include quantities and amounts in JSON.")
    args = parser.parse_args(argv)
    try:
        with args.file.open("rb") as src:
            result = check(src.read(LIMIT + 1))
    except (OSError, ValueError, csv.Error):
        print("Could not read a valid pack pair. Check the file against the example.", file=sys.stderr)
        return 2
    print(json.dumps(result if args.amounts else {"flags": result["flags"]}))
    return int(bool(result["flags"]))


if __name__ == "__main__":
    sys.exit(main())
