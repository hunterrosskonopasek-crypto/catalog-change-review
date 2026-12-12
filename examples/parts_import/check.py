"""Reconcile one stocking location against its approved full parts list."""
import argparse
import csv
import json
from pathlib import Path
import re
import sys

from review import read_snapshot

FIELDS = ("bin", "minimum", "maximum")


def quantity(value):
    if not re.fullmatch("[0-9]+", value):
        return None
    number = value.lstrip("0") or "0"
    return len(number), number


def inspect(path):
    groups, blanks = read_snapshot(path, "part", FIELDS)
    if not groups and not blanks:
        raise ValueError("Empty stock list")
    flags = [{"issue": "missing_part", "rows": [n]} for n in blanks]
    for part, records in groups.items():
        if len(records) > 1:
            flags.append({"issue": "duplicate_part", "rows": [r.number for r in records]})
        for r in records:
            location, low, high = r.fields
            grades = []
            if part != part.strip():
                grades.append("part_whitespace")
            if not location.strip():
                grades.append("missing_bin")
            lo, hi = quantity(low), quantity(high)
            if lo is None or hi is None:
                grades.append("invalid_limits")
            elif lo > hi:
                grades.append("minimum_above_maximum")
            flags.extend({"issue": kind, "rows": [r.number]} for kind in grades)
    return groups, flags


def check(reference, export):
    rows, flags = inspect(export)
    for part, records in reference.items():
        if part not in rows:
            flags.append({"issue": "missing_from_export", "source_row": records[0].number})
        elif len(records) == len(rows[part]) == 1:
            a, b = records[0], rows[part][0]
            changed = [key for key, left, right in zip(FIELDS, a.fields, b.fields) if left != right]
            if changed:
                flags.append({"issue": "changed", "source_row": a.number,
                              "rows": [b.number], "fields": changed})
    for part in rows.keys() - reference.keys():
        flags.append({"issue": "new_part", "rows": [r.number for r in rows[part]]})
    flags.sort(key=lambda x: (x.get("rows", []), x.get("source_row", 0), x["issue"]))
    return flags


def review(approved, staged, corrected=None):
    paths = [approved, staged] + ([corrected] if corrected is not None else [])
    if any(p.samefile(q) for i, p in enumerate(paths) for q in paths[:i]):
        raise ValueError("Use distinct exports")
    source, flags = inspect(approved)
    if flags:
        return {"decision": "review_source", "source": flags}
    result = {"staged": check(source, staged)}
    if corrected is not None:
        result["corrected"] = check(source, corrected)
    current = result.get("corrected", result["staged"])
    result["decision"] = "review" if current else "matches_checked_fields"
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("approved", type=Path)
    parser.add_argument("staged", type=Path)
    parser.add_argument("corrected", nargs="?", type=Path)
    args = parser.parse_args(argv)
    try:
        result = review(args.approved, args.staged, args.corrected)
    except (OSError, ValueError, csv.Error):
        print("Check file access, separate paths, UTF-8, headers and nonempty CSV records.", file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2))
    return 0 if result["decision"] == "matches_checked_fields" else 1


if __name__ == "__main__":
    sys.exit(main())
