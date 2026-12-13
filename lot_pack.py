"""Check whether every pickable lot can fulfill its dealer offer. No network or writes."""
import argparse
from collections import defaultdict
import csv
import io
import json
from pathlib import Path
import re
import sys


LIMIT = 3 * 1024 * 1024
STOCK = ("sku", "lot", "cases", "actual_each")
ROUTE = ("sku", "lot", "offer", "promised_each")


class InputError(ValueError):
    """Use fixed field labels and record numbers only."""


def read(path, columns):
    if not path.is_file():
        raise InputError("expected a regular file")
    with path.open("rb") as stream:
        raw = stream.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise InputError("file exceeds 3 MiB")
    rows = csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
    header = next(rows, [])
    if len(header) != len(columns) or set(header) != set(columns):
        raise InputError("expected exactly " + ", ".join(columns))
    result = {}
    for n, row in enumerate(rows, 1):
        if n > 5000 or len(row) != len(columns):
            raise InputError(f"unexpected row count or width at record {n}")
        entry = dict(zip(header, row))
        for name, value in entry.items():
            if name in ("sku", "lot", "offer"):
                if not value or value != value.strip() or len(value) > 128 or not value.isprintable():
                    raise InputError(f"invalid {name} at record {n}")
            elif not re.fullmatch("[1-9][0-9]{0,8}", value):
                raise InputError(f"expected a positive whole number for {name} at record {n}")
            else:
                entry[name] = int(value)
        key = entry["sku"], entry["lot"]
        if key in result:
            raise InputError(f"duplicate SKU and lot at records {result[key][0]} and {n}")
        result[key] = (n, entry)
    if not result:
        raise InputError("no data records")
    return result


def check(stock, routes):
    """A single offer must identify one SKU, one actual pack and one promise."""
    groups = defaultdict(list)
    findings = []
    short = over = matched_cases = 0
    for key, (i, lot) in stock.items():
        if key not in routes:
            findings.append({"reason": "missing_route", "stock_record": i})
            continue
        j, route = routes[key]
        matched_cases += lot["cases"]
        delta = (lot["actual_each"] - route["promised_each"]) * lot["cases"]
        if delta:
            short += max(-delta, 0)
            over += max(delta, 0)
            findings.append({"reason": "short" if delta < 0 else "over", "stock_record": i,
                             "route_record": j, "pieces": abs(delta)})
    for key, (j, route) in routes.items():
        groups[route["offer"]].append(key)
        if key not in stock:
            findings.append({"reason": "unknown_lot", "route_record": j})
    for keys in groups.values():
        reasons = (
            ("multiple_skus", {k[0] for k in keys}),
            ("mixed_packs", {stock[k][1]["actual_each"] for k in keys if k in stock}),
            ("conflicting_promises", {routes[k][1]["promised_each"] for k in keys}),
        )
        for reason, values in reasons:
            if len(values) > 1:
                findings.append({"reason": reason, "route_records": [routes[k][0] for k in keys]})
    return {"status": "review" if findings else "consistent", "stock_lots": len(stock),
            "route_rows": len(routes), "matched_cases": matched_cases,
            "all_lots_matched": stock.keys() == routes.keys(), "short_pieces": short,
            "over_pieces": over, "findings": findings}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stock", type=Path)
    parser.add_argument("routes", type=Path)
    parser.add_argument("--corrected", type=Path, help="Recheck with the same stock.")
    args = parser.parse_args(argv)
    label = "stock"
    try:
        stock = read(args.stock, STOCK)
        report = {}
        for label, path in (("proposed", args.routes), ("corrected", args.corrected)):
            if path is not None:
                latest = check(stock, read(path, ROUTE))
                report[label] = latest
    except InputError as exc:
        print(f"{label}: {exc}", file=sys.stderr)
        return 2
    except (OSError, UnicodeError, csv.Error, ValueError):
        print(f"{label}: unable to read a strict UTF-8 CSV", file=sys.stderr)
        return 2
    print(json.dumps(report, indent=2))
    return 1 if latest["findings"] else 0


if __name__ == "__main__":
    sys.exit(main())
