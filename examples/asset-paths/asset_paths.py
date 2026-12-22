"""Compare a small, complete asset tree across a test import and a correction."""
import argparse
import csv
import json
import sys
from pathlib import Path

COLUMNS = ["asset_id", "parent_asset_id", "name", "location"]


def read_tree(path):
    if path.stat().st_size > 2_000_000:
        raise ValueError("Use a complete sample under 2 MB")
    rows = {}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, strict=True)
        if next(reader, None) != COLUMNS:
            raise ValueError("Use these columns in order: " + ", ".join(COLUMNS))
        for number, cells in enumerate(reader, 1):
            if number > 500 or len(cells) != 4:
                raise ValueError(f"Check the row count and width at record {number}")
            if any(not value or value != value.strip() or len(value) > 128
                   or any(not c.isprintable() for c in value) for value in cells):
                raise ValueError(f"Check blanks, spacing, controls or length at record {number}")
            key = cells[0]
            if key == "ROOT" or key in rows:
                raise ValueError(f"Resolve a repeated or reserved ID at record {number}")
            rows[key] = (cells, number)
    if not rows:
        raise ValueError("Empty export")
    paths = {}
    for key in rows:
        node, trail, seen = key, [], set()
        while node != "ROOT":
            if node in seen or node not in rows:
                raise ValueError(f"Cycle or incomplete path for record {rows[key][1]}")
            seen.add(node)
            trail.append(node)
            node = rows[node][0][1]
        paths[key] = tuple(reversed(trail))
    return rows, paths


def findings(before, after, show):
    rows, paths = before
    other, new_paths = after
    result = {}
    for key in sorted(set(rows) | set(other)):
        fields = []
        if key not in rows:
            fields.append("unexpected ID")
        elif key not in other:
            fields.append("missing ID")
        else:
            fields = [name for n, name in enumerate(COLUMNS)
                      if rows[key][0][n] != other[key][0][n]]
            if paths[key] != new_paths[key] and "parent_asset_id" not in fields:
                fields.append("inherited path")
        if fields:
            item = {"fields": fields, "source_record": rows[key][1] if key in rows else None,
                    "export_record": other[key][1] if key in other else None}
            if show:
                item.update(id=key, source_path=paths.get(key), export_path=new_paths.get(key))
            result[key] = item
    return result


def review(source, initial, corrected, show=False):
    source, initial, corrected = [read_tree(f) for f in (source, initial, corrected)]
    first = findings(source, initial, show)
    last = findings(source, corrected, show)
    totals = dict(first=len(first), resolved=len(first.keys() - last.keys()),
                  still_flagged=len(first.keys() & last.keys()),
                  new=len(last.keys() - first.keys()), after=len(last))
    return {"totals": totals, "initial": list(first.values()), "corrected": list(last.values())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("source", "initial", "corrected"):
        parser.add_argument(name, type=Path)
    parser.add_argument("--show-paths", action="store_true", help="Include IDs in JSON")
    args = parser.parse_args()
    try:
        result = review(args.source, args.initial, args.corrected, args.show_paths)
    except (ValueError, OSError, csv.Error) as exc:
        parser.exit(2, f"Check the three exports. {exc}\n")
    print(json.dumps(result, indent=2))
    return 1 if result["totals"]["after"] else 0


if __name__ == "__main__":
    sys.exit(main())
