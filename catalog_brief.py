"""Review one catalog proposal or recheck it against the same approved export."""
import argparse
import csv
import json
import os
from pathlib import Path
import sys

from review import (PACK_SAMPLE, compare_groups, read_snapshot, review_brief,
                    snapshot_columns, unit_change)


def build(before, after, corrected=None, *, key=("sku",), fields=("selling_unit", "pack_qty"),
          after_fields=None, help_links=False):
    """Keep identities in memory. Report movement by exact key, never by row position."""
    paths = [before, after] + ([] if corrected is None else [corrected])
    if any(not p.is_file() for p in paths):
        raise ValueError("Each export must be a file.")
    if any(p.samefile(q) for i, p in enumerate(paths) for q in paths[:i]):
        raise ValueError("Use a separate file for each export.")
    key, fields, after_fields = snapshot_columns(key, fields, after_fields)

    def snapshot(path, columns):
        rows, blanks = read_snapshot(path, key, columns)
        if not rows and not blanks:
            raise ValueError("A header alone cannot establish a complete export.")
        return rows, blanks

    approved = snapshot(before, fields)

    def inspect(path):
        proposal = snapshot(path, after_fields)
        flagged = set()
        report = compare_groups(*approved, *proposal, fields, after_fields, flagged=flagged)
        return report, flagged

    initial, first = inspect(after)
    latest, last = (initial, first) if corrected is None else inspect(corrected)
    summary = dict(initial_findings=len(initial["findings"]), open_findings=len(latest["findings"]),
                   newly_flagged=None, still_flagged=None, no_longer_flagged=None)
    brief = review_brief(latest, include_help=help_links)
    if help_links and unit_change(latest):
        brief += "\n\n" + PACK_SAMPLE
    if corrected is None:
        return summary, brief

    lines = ["# Catalog recheck", "",
             "Both exports were checked against the same approved file.", "",
             "| Findings | First proposal | Revision |", "| --- | ---: | ---: |",
             f"| Total | {summary['initial_findings']} | {summary['open_findings']} |", ""]
    if initial["counts"].get("missing_key") or latest["counts"].get("missing_key"):
        lines.append("An export has incomplete keys. Restore them before attributing changes "
                     "to individual keys. The findings totals still include those rows.")
    else:
        summary.update(newly_flagged=len(last - first), still_flagged=len(first & last),
                       no_longer_flagged=len(first - last))
        lines.extend([f"- Newly flagged keys - {summary['newly_flagged']}",
                      f"- Flagged in both - {summary['still_flagged']}",
                      f"- No longer flagged - {summary['no_longer_flagged']}", "",
                      "A repeated key counts once. The reason can change between checks. "
                      "A different identifier counts as a different key."])
        if last - first:
            lines.extend(["", "**Review the new differences before import.** "
                          "Run the detailed comparison locally on the approved file and revision."])
    lines.extend(["", "## Revision against the approved file", "", brief.partition("\n")[2].lstrip()])
    return summary, "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("corrected", nargs="?", type=Path)
    parser.add_argument("--key", action="append")
    parser.add_argument("--field", action="append")
    parser.add_argument("--after-field", action="append")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--help-links", action="store_true", help="Include optional local review and sample links.")
    mode.add_argument("--action", action="store_true", help="Append the brief to the GitHub job summary.")
    args = parser.parse_args(argv)
    try:
        summary, markdown = build(args.before, args.after, args.corrected, key=args.key or ("sku",),
                                  fields=args.field or ("selling_unit", "pack_qty"),
                                  after_fields=args.after_field, help_links=args.help_links)
        if args.action:
            destination = Path(os.environ["GITHUB_STEP_SUMMARY"])
            if destination.exists() and (not destination.is_file() or any(
                    destination.samefile(p) for p in (args.before, args.after, args.corrected) if p is not None)):
                raise ValueError("Invalid summary destination.")
            with destination.open("a", encoding="utf-8") as f:
                f.write(markdown + "\n")
            print(json.dumps(summary, sort_keys=True))
        else:
            print(markdown)
    except (OSError, ValueError, csv.Error, KeyError):
        print("Check the distinct CSV files, column names, UTF-8 encoding and summary destination.",
              file=sys.stderr)
        return 2
    return int(summary["open_findings"] > 0)


if __name__ == "__main__":
    sys.exit(main())
