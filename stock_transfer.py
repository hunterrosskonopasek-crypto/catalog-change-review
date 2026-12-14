"""Reconstruct whole-unit sales and transfers against two or more locations, offline."""
import argparse
import csv
from collections import Counter
import io
import json
from pathlib import Path
import re
import sys

OPEN = ["location", "sku", "opening_each", "pack_each", "case_each"]
EVENT = ["event_id", "event", "sku", "source", "destination", "unit", "quantity"]
CLOSE = ["location", "sku", "closing_each"]
SIZE_LIMIT = 3 * 1024 * 1024
INVALID = re.compile(r'[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]')


class InputError(ValueError):
    """Diagnostics use only fixed labels and one-based data record numbers."""


def require(ok, where, explanation):
    if not ok:
        raise InputError(where + " - " + explanation)


def code(value, where):
    require(value and len(value) <= 128 and value == value.strip() and not INVALID.search(value),
            where, "expected an exact, nonempty identifier")
    return value


def whole(value, where, positive=False):
    require(re.fullmatch(r'[0-9]{1,12}', value), where, "expected a whole count of up to 12 digits")
    result = int(value)
    require(not positive or result > 0, where, "expected a positive count")
    return result


def rows(path, header, label):
    require(path.is_file(), label, "expected a regular file")
    with path.open("rb") as stream:
        raw = stream.read(SIZE_LIMIT + 1)
    require(0 < len(raw) <= SIZE_LIMIT and b"\x00" not in raw, label, "expected a CSV up to 3 MiB")
    reader = csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
    require(next(reader, []) == header, label, "check header names and column order")
    index = 0
    for index, row in enumerate(reader, 1):
        where = "{} record {}".format(label, index)
        require(len(row) == len(header), where, "wrong column count")
        yield index, where, row
    require(index, label, "no data rows")


def replay(opening, events):
    stock, sizes, sources, ids = {}, {}, {}, set()
    for index, where, row in rows(opening, OPEN, "opening"):
        loc, sku, qty, pack, case = row
        key = code(loc, where), code(sku, where)
        require(key not in stock, where, "duplicate opening location and SKU")
        scale = {"each": 1, "pack": whole(pack, where, True), "case": whole(case, where, True)}
        require(sizes.setdefault(sku, scale) == scale, where, "unit counts differ across locations")
        stock[key] = whole(qty, where)
        sources[key] = index
    require(len({loc for loc, _ in stock}) >= 2, "opening", "expected at least two locations")
    for _, where, row in rows(events, EVENT, "movement"):
        event_id, kind, sku, src, dst, unit, qty = row
        require(code(event_id, where) not in ids, where, "duplicate event ID")
        ids.add(event_id)
        source = code(src, where), code(sku, where)
        require(source in stock, where, "no opening record for source location and SKU")
        require(unit in sizes[sku], where, "expected each, pack or case")
        count = whole(qty, where, True) * sizes[sku][unit]
        require(count <= stock[source], where, "insufficient units at source in this sequence")
        if kind == "transfer":
            target = code(dst, where), sku
            require(target in stock and target != source, where, "check destination location and SKU")
            stock[target] += count
        else:
            require(kind == "sale" and dst == "", where, "use sale with blank destination or transfer")
        stock[source] -= count
    return stock, sources, len(ids)


def inspect(expected, path, label):
    reported, indices = {}, {}
    for index, where, row in rows(path, CLOSE, label):
        loc, sku, qty = row
        key = code(loc, where), code(sku, where)
        require(key not in reported, where, "duplicate closing location and SKU")
        reported[key] = whole(qty, where)
        indices[key] = index
    problems = {k for k in expected.keys() | reported.keys() if expected.get(k) != reported.get(k)}
    difference = Counter()
    incomplete = set()
    for k in problems:
        sku = k[1]
        if k not in expected or k not in reported:
            incomplete.add(sku)
        else:
            difference[sku] += reported[k] - expected[k]
    offsets = {sku for sku, delta in difference.items() if not delta and sku not in incomplete}
    return problems, reported, indices, offsets


def review(opening, events, closing, corrected=None, details=False):
    expected, sources, moves = replay(opening, events)
    initial = inspect(expected, closing, "closing")
    current = initial if corrected is None else inspect(expected, corrected, "corrected")
    first, open_now = initial[0], current[0]
    result = {
        "decision": "review" if open_now else "matches_checked_fields",
        "compared": "closing" if corrected is None else "corrected",
        "opening_rows": len(expected),
        "events": moves,
        "initial_findings": len(first),
        "initial_skus_with_offsetting_counts": len(initial[3]),
        "open_findings": len(open_now),
        "skus_with_offsetting_counts": len(current[3]),
        "missing_rows": len(open_now - current[1].keys()),
        "unexpected_rows": len(open_now - expected.keys()),
        "cleared": len(first - open_now),
        "still_open": len(first & open_now),
        "new": len(open_now - first) if corrected is not None else 0,
    }
    if details:
        items = []
        for key in sorted(open_now, key=lambda k: (sources.get(k, len(sources) + 1), current[2].get(k, 0))):
            target, found = expected.get(key), current[1].get(key)
            items.append({"opening_record": sources.get(key), "compared_record": current[2].get(key),
                          "expected_each": target, "reported_each": found,
                          "difference_each": None if target is None or found is None else found - target})
        result["exceptions"] = items
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    for arg in ("opening", "events", "closing"):
        parser.add_argument(arg, type=Path)
    parser.add_argument("--corrected", type=Path)
    parser.add_argument("--details", action="store_true", help="include private row numbers and quantities")
    parser.add_argument("--fail-on-change", action="store_true")
    args = parser.parse_args(argv)
    try:
        result = review(args.opening, args.events, args.closing, args.corrected, args.details)
    except InputError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    except (OSError, UnicodeError, csv.Error, ValueError):
        print("Check file access, UTF-8 encoding and CSV structure.", file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2))
    return int(args.fail_on_change and bool(result["open_findings"]))


if __name__ == "__main__":
    sys.exit(main())
