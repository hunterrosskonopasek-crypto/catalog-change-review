"""Compare exact piece orders for one SKU in two reviewed USD staging files."""
import argparse
import csv
import json
import re
import sys
from decimal import Decimal
from datetime import date

from staging_check import BadExport, COLUMNS, rows


def require(condition):
    if not condition:
        raise BadExport


def quote(records, sku, pieces):
    require(type(pieces) is int and 1 <= pieces <= 999999)
    require(isinstance(sku, str) and sku and sku.strip() == sku)
    offers = {}
    for key, unit, base, count, price, ref, approved in records:
        if key != sku:
            require(key.strip().casefold() != sku.casefold())
            continue
        require(unit in ("EA", "CS") and unit not in offers and base == "EA")
        require(re.fullmatch(r"[1-9][0-9]{0,8}", count))
        require(re.fullmatch(r"[0-9]{1,9}(?:\.[0-9]{1,6})?", price))
        require(Decimal(price) > 0 and ref.strip())
        require(re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", approved))
        date.fromisoformat(approved)
        offers[unit] = int(count), Decimal(price)
    require(set(offers) == {"CS", "EA"} and offers["EA"][0] == 1)
    size, case = offers["CS"]
    each = offers["EA"][1]
    require(size > 1)
    cases, remainder = divmod(pieces, size)
    full = each * pieces
    mixed = case * cases + each * remainder
    # Compare totals at full precision. A tie needs no preference.
    if cases == 0 or mixed == full:
        choice = "singles only" if not cases else "tie"
    else:
        choice = "cases first" if mixed < full else "singles only"
    return dict(pieces_per_case=size, case_usd=str(case), cases=cases,
                extra_singles=remainder, cases_first_usd=format(mixed, "f"),
                singles_only_usd=format(full, "f"), lowest_exact_cost=choice)


def compare(before, after, sku, pieces):
    old, new = (quote(rows(f, COLUMNS), sku, pieces) for f in (before, after))
    left = Decimal(old["case_usd"]) * new["pieces_per_case"]
    right = Decimal(new["case_usd"]) * old["pieces_per_case"]
    return dict(pieces=pieces, before=old, after=new,
                count_changed=old["pieces_per_case"] != new["pieces_per_case"],
                cost_per_piece_in_case="up" if right > left else "down" if right < left else "same")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("before", "after", "sku"):
        parser.add_argument(field)
    parser.add_argument("pieces", type=int)
    args = parser.parse_args()
    try:
        result = compare(**vars(args))
    except (OSError, ValueError, csv.Error):
        print("No comparison. Check the two staged files, exact SKU, CS and EA rows, "
              "confirmed counts, prices, evidence, dates and requested pieces.", file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
