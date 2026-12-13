"""Compare on-hand stock by part and bin for a single warehouse."""

import argparse
import csv
import io
import json
from collections import Counter
from pathlib import Path
import re
import sys


LIMIT = 3 * 1024 * 1024
FIELDS = {
    "part": {"part", "partnumber", "itemnumber", "sku"},
    "bin": {"bin", "binlocation"},
    "on_hand": {"onhand", "qtyonhand", "quantityonhand"},
}
INVALID_CODE = re.compile(r"[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]")
AMOUNT = re.compile(r"([0-9]{1,18})(?:\.([0-9]{1,6}))?")


class InputError(ValueError):
    """Only fixed labels and record numbers may be shown to the operator."""


def columns(header):
    names = [value.strip() for value in header]
    if not names or "" in names or len(names) != len(set(names)) or len(names) > 128:
        raise InputError("expected 1 to 128 distinct, nonempty headers")
    normalized = [re.sub(r"[ _-]", "", name.lower()) for name in header]
    result = []
    for label, choices in FIELDS.items():
        matches = [i for i, key in enumerate(normalized) if key in choices]
        if len(matches) != 1:
            raise InputError("expected exactly one column for " + label)
        result.append(matches[0])
    return result


def read_stock(path):
    if not path.is_file():
        raise InputError("expected a regular CSV file")
    with path.open("rb") as stream:
        raw = stream.read(LIMIT + 1)
    if not raw or len(raw) > LIMIT or b"\x00" in raw:
        raise InputError("expected a nonempty UTF-8 CSV up to 3 MiB")
    content = raw.decode("utf-8-sig")
    rows = csv.reader(io.StringIO(content, newline=""), strict=True)
    header = next(rows, [])
    indices = columns(header)
    stock = {}
    totals = Counter()
    for index, row in enumerate(rows, 1):
        if index > 5000 or (index + 1) * len(header) > 500000:
            raise InputError("expected up to 5,000 records and 500,000 cells")
        if len(row) != len(header):
            raise InputError("wrong number of fields at record %d" % index)
        part, location, value = (row[i] for i in indices)
        for code in (part, location):
            if (not code or code != code.strip() or INVALID_CODE.search(code)
                    or len(code.encode("utf-16-le")) > 400 or '"' in code):
                raise InputError("invalid part or bin code at record %d" % index)
        match = AMOUNT.fullmatch(value)
        if not match:
            raise InputError("invalid on-hand quantity at record %d" % index)
        # Integer millionths keep decimal equality exact, even for very large totals.
        amount = int(match[1]) * 1000000 + int((match[2] or "").ljust(6, "0"))
        key = (part, location)
        if key in stock:
            raise InputError("repeated part and bin at records %d and %d" %
                             (stock[key][0], index))
        stock[key] = (index, amount)
        totals[part] += amount
    if not stock:
        raise InputError("expected at least one data row")
    return stock, totals


def differences(approved, observed, groups):
    source, expected = approved
    actual, totals = observed
    findings = {}
    changed_parts = {}
    for key in dict.fromkeys([*source, *actual]):
        before, after = source.get(key), actual.get(key)
        if before and after and before[1] == after[1]:
            continue
        part = key[0]
        if part not in expected:
            category = "unexpected_part"
        elif part not in totals:
            category = "missing_part"
        elif expected[part] == totals[part]:
            category = "same_total"
        else:
            category = "total_changed"
        changed_parts[part] = category
        findings[key] = {
            "part_group": groups.setdefault(part, len(groups) + 1),
            "total_check": category,
            "bin_check": "new_bin" if not before else "missing_bin" if not after else "quantity_changed",
            "approved_record": before[0] if before else None,
            "export_record": after[0] if after else None,
        }
    return findings, changed_parts


def review(approved, staged, corrected=None, summary_only=False):
    entries = [("approved", approved), ("staged", staged)]
    if corrected is not None:
        entries.append(("corrected", corrected))
    snapshots = []
    for i, (label, filename) in enumerate(entries):
        path = Path(filename)
        if any(path.samefile(previous) for _, previous in entries[:i]):
            raise InputError("choose separate exports")
        try:
            snapshots.append(read_stock(path))
        except (UnicodeError, csv.Error) as exc:
            raise InputError(label + " file, check UTF-8 and CSV structure") from exc
        except InputError as exc:
            raise InputError(label + " file, " + str(exc)) from exc
    original = snapshots[0]
    groups = {}
    first, parts = differences(original, snapshots[1], groups)
    current = first
    if corrected is not None:
        current, parts = differences(original, snapshots[2], groups)
    same = sum(check == "same_total" for check in parts.values())
    result = {
        "decision": "review" if current else "matches_checked_fields",
        "compared": entries[-1][0],
        "approved_rows": len(original[0]),
        "initial_findings": len(first),
        "open_findings": len(current),
        "parts_same_total": same,
        "parts_missing_added_or_changed_total": len(parts) - same,
        "cleared": len(first.keys() - current.keys()),
        "new": len(current.keys() - first.keys()),
    }
    if not summary_only:
        details = []
        for key, finding in current.items():
            status = "check" if corrected is None else "still_open" if key in first else "new"
            details.append(dict(finding, status=status, file=entries[-1][0]))
        for key, finding in first.items():
            if key not in current:
                details.append(dict(finding, status="cleared", file="staged"))
        result["findings"] = details
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--summary-only", action="store_true", help="omit record-level details")
    parser.add_argument("approved")
    parser.add_argument("staged")
    parser.add_argument("corrected", nargs="?")
    args = parser.parse_args(argv)
    try:
        result = review(args.approved, args.staged, args.corrected, args.summary_only)
    except InputError as exc:
        print("Cannot compare stock, " + str(exc) + ".", file=sys.stderr)
        return 2
    except (OSError, UnicodeError, csv.Error):
        print("Check CSV structure, UTF-8 encoding and file access.", file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2))
    return 1 if result["open_findings"] else 0


if __name__ == "__main__":
    sys.exit(main())
