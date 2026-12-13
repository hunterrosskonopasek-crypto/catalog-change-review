"""Compare one test cart with its order export. Standard library, no network."""
import argparse
import csv
import io
import json
import re
import sys
from pathlib import Path

HEADER = ["cart_id", "line_id", "sku", "units", "pieces_per_unit", "line_usd"]
MAX_BYTES = 65536
MAX_LINES = 25


class BadInput(ValueError):
    pass


def read_export(path):
    with Path(path).open("rb") as stream:
        raw = stream.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise BadInput("CSV exceeds 64 KiB")
    rows = csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
    if next(rows, None) != HEADER:
        raise BadInput("Expected header " + ",".join(HEADER))
    result = {}
    cart = None
    for record, row in enumerate(rows, 2):
        if len(result) >= MAX_LINES or len(row) != len(HEADER):
            raise BadInput("Use 1 to 25 data records with six fields each")
        ref, key, sku, units, pack, price = row
        if any(not s or len(s) > 128 or not s.isprintable() or s != s.strip()
               for s in (ref, key, sku)):
            raise BadInput("Invalid identifier at record %d" % record)
        if cart is None:
            cart = ref
        if ref != cart or key in result:
            raise BadInput("Mixed carts or duplicate line at record %d" % record)
        if any(not re.fullmatch(r"[0-9]{1,6}", n) or int(n) < 1 for n in (units, pack)):
            raise BadInput("Invalid units or pack at record %d" % record)
        if not re.fullmatch(r"[0-9]{1,8}(?:\.[0-9]{1,2})?", price):
            raise BadInput("Invalid USD line total at record %d" % record)
        whole, _, fraction = price.partition(".")
        result[key] = dict(record=record, sku=sku, pack=int(pack),
                           pieces=int(units) * int(pack),
                           cents=int(whole) * 100 + int(fraction.ljust(2, "0")))
    if not result:
        raise BadInput("No data records")
    return cart, result


def load(label, path):
    try:
        return read_export(path)
    except BadInput as exc:
        raise BadInput("%s: %s" % (label, exc)) from exc
    except (OSError, UnicodeError, csv.Error, ValueError) as exc:
        raise BadInput("%s: cannot read a valid UTF-8 CSV" % label) from exc


def compare(cart_path, order_path):
    cart_id, before = load("cart", cart_path)
    order_id, after = load("order", order_path)
    if cart_id != order_id:
        raise BadInput("The cart references differ")
    issues, conversions = [], []
    for key in list(before) + [k for k in after if k not in before]:
        a, b = before.get(key), after.get(key)
        pair = dict(cart_record=a and a["record"], order_record=b and b["record"])
        if not a or not b:
            issues.append(dict(pair, reasons=["extra_line" if b else "missing_line"]))
            continue
        if a["sku"] != b["sku"]:
            issues.append(dict(pair, reasons=["different_sku"]))
            continue
        changes = {k: b[k] - a[k] for k in ("pieces", "cents") if a[k] != b[k]}
        if changes:
            issues.append(dict(pair, reasons=list(changes), order_minus_cart=changes))
        elif a["pack"] != b["pack"]:
            conversions.append(dict(pair, cart_pack=a["pack"], order_pack=b["pack"]))
    return dict(cart_lines=len(before), order_lines=len(after),
                differences=issues, equivalent_pack_changes=conversions)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cart")
    parser.add_argument("order")
    args = parser.parse_args()
    try:
        result = compare(args.cart, args.order)
    except BadInput as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2))
    return 1 if result["differences"] else 0


if __name__ == "__main__":
    sys.exit(main())
