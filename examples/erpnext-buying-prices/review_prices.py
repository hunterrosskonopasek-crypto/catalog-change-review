"""Compare a supplier staging file, an approved mapping and proposed buying prices locally."""
import argparse
import csv
import json
import re
import sys
from datetime import date
from decimal import Decimal
from pathlib import Path

SOURCE = "sku selling_unit base_unit base_units_per_selling_unit price_usd_per_selling_unit evidence_ref approved_on"
MAP = "sku selling_unit evidence_ref supplier price_list item_code uom valid_from valid_to"
TARGET = "supplier price_list item_code uom currency rate valid_from valid_to"
LIMIT = 25000


def batch(path, fields):
    columns = fields.split()
    with Path(path).open(encoding="utf-8-sig", newline="") as f:
        data = csv.reader(f, strict=True)
        header = next(data, [])
        if sorted(header) != sorted(columns):
            raise ValueError("Expected exactly these columns: " + ", ".join(columns))
        result = []
        for n, values in enumerate(data, 1):
            if n > LIMIT:
                raise ValueError("Split files into matched batches of 25,000 records or fewer.")
            if len(values) != len(header) or any(
                not v or v.strip() != v or not v.isprintable() or len(v) > 240 for v in values
            ):
                raise ValueError("Check the field count, blanks and text in record %d after the header." % n)
            result.append(dict(zip(header, values)))
        if not result:
            raise ValueError("An input has no data records.")
        return result


def calendar(text):
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", text):
        raise ValueError("Use YYYY-MM-DD for each date.")
    try:
        return date.fromisoformat(text)
    except ValueError:
        raise ValueError("Check the calendar dates.") from None


def price(text):
    if not re.fullmatch(r"[0-9]{1,12}(?:\.[0-9]{1,6})?", text):
        raise ValueError("Use plain USD amounts with up to six decimal places.")
    return Decimal(text)


def unique(rows, columns, label):
    grouped = {}
    for n, row in enumerate(rows, 1):
        key = tuple(row[c] for c in columns.split())
        if key in grouped:
            raise ValueError("%s records %d and %d share a key. Resolve the duplicate before comparing." %
                             (label, grouped[key][0], n))
        grouped[key] = (n, row)
    return grouped


def window(record):
    start, end = calendar(record["valid_from"]), calendar(record["valid_to"])
    if end < start:
        raise ValueError("A validity window ends before it starts.")
    return start, end


def review(staging, mapping, proposed, on):
    day = calendar(on)
    src = unique(batch(staging, SOURCE), "sku selling_unit", "Staging")
    refs = batch(mapping, MAP)
    route = unique(refs, "sku selling_unit", "Mapping")
    unique(refs, "item_code uom", "Destination mapping")
    if len({(r["supplier"], r["price_list"]) for r in refs}) != 1:
        raise ValueError("Use one approved supplier and one buying price list per batch.")
    if src.keys() != route.keys():
        raise ValueError("Staging and mapping must cover the same SKU and selling unit pairs.")
    dest = unique(batch(proposed, TARGET), "item_code uom", "Proposed")
    result = []
    for key, (n, source) in src.items():
        m, ref = route[key]
        expected = price(source["price_usd_per_selling_unit"])
        factor = source["base_units_per_selling_unit"]
        if not re.fullmatch(r"[0-9]{1,12}(?:\.[0-9]{1,6})?", factor) or Decimal(factor) <= 0:
            raise ValueError("Check pack quantities in the approved staging file.")
        if source["selling_unit"] == source["base_unit"] and Decimal(factor) != 1:
            raise ValueError("An identical selling and base unit requires a factor of one.")
        if source["selling_unit"] in ("CS", "PK", "BX") and source["base_unit"] == "EA" and Decimal(factor) % 1:
            raise ValueError("Use a whole piece count for a case, pack or box.")
        reasons = []
        if ref["evidence_ref"] != source["evidence_ref"]:
            reasons.append("quote reference differs")
        if calendar(source["approved_on"]) > day:
            reasons.append("approval after review date")
        first, last = window(ref)
        if not first <= day <= last:
            reasons.append("approved window excludes review date")
        target = dest.pop((ref["item_code"], ref["uom"]), None)
        entry = {"staging": n, "mapping": m, "proposed": None, "issues": reasons}
        if target is None:
            reasons.append("missing item and unit pair")
        else:
            j, actual = target
            entry["proposed"] = j
            if actual["supplier"] != ref["supplier"]:
                reasons.append("supplier differs")
            if actual["price_list"] != ref["price_list"]:
                reasons.append("buying list differs")
            if window(actual) != (first, last):
                reasons.append("validity dates differ")
            rate = price(actual["rate"])
            if actual["currency"] != "USD":
                reasons.append("currency is not USD")
            elif expected != rate:
                reasons.append("unit rate differs")
                entry["proposed_minus_approved_usd_per_unit"] = format(rate - expected, "f")
        result.append(entry)
    for j, actual in dest.values():
        window(actual)
        price(actual["rate"])
        result.append({"staging": None, "mapping": None, "proposed": j,
                       "issues": ["unmapped item and unit pair"]})
    held = [entry for entry in result if entry["issues"]]
    return {"review_date": on, "matched": len(result) - len(held), "review": len(held), "findings": held}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for arg in ("staging", "mapping", "proposed"):
        cli.add_argument(arg, type=Path)
    cli.add_argument("--on", required=True, help="Effective date to test (YYYY-MM-DD)")
    args = cli.parse_args()
    try:
        report = review(args.staging, args.mapping, args.proposed, args.on)
    except (csv.Error, ValueError, OSError) as exc:
        reason = str(exc) if type(exc) is ValueError else "Check local file access, quoting and UTF-8 encoding."
        print("Input review required. " + reason, file=sys.stderr)
        return 2
    print(json.dumps(report, indent=2))
    return 1 if report["review"] else 0


if __name__ == "__main__":
    sys.exit(main())
