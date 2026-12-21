"""Compare two inventory snapshots by exact part and location. Print only counts."""
import argparse
import csv
import json
import os
from pathlib import Path
import re
import sys
from typing import NamedTuple

HEADINGS = ("Part ID", "Location", "Unit", "On hand")
SCALE = 1_000_000
CELL = r'(?:"(?:[^"]|"")*"|[^",]*)'
LINE = re.compile(CELL + "(?:," + CELL + "){3}")
UNSAFE = re.compile(r"^[=+@-]|[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\ufffd]")


class Stock(NamedTuple):
    record: int
    unit: str
    amount: int


class Invalid(ValueError):
    """Only fixed diagnostic text and record numbers may reach stderr."""


def quantity(raw, where):
    if not re.fullmatch(r"[+-]?[0-9]{1,38}(?:\.[0-9]{1,6})?", raw):
        raise Invalid(where + "expected a plain quantity with up to six decimal places")
    whole, _, fraction = raw.lstrip("+-").partition(".")
    scaled = int(whole) * SCALE + int(fraction.ljust(6, "0"))
    return -scaled if raw.startswith("-") else scaled


def display(amount):
    whole, fraction = divmod(abs(amount), SCALE)
    return ("-" if amount < 0 else "") + f"{whole}.{fraction:06d}".rstrip("0").rstrip(".")


def snapshot(path, side):
    stock = {}
    path = Path(path)
    if not path.is_file():
        raise Invalid(side + " needs a regular file")
    with path.open(encoding="utf-8-sig") as stream:
        for n, line in enumerate(stream, 1):
            where = f"{side} record {n} - "
            line = line.removesuffix("\n")
            # csv.reader alone accepts stray quotes in unquoted fields.
            if not LINE.fullmatch(line):
                raise Invalid(where + "expected four correctly quoted CSV fields on one line")
            row = next(csv.reader([line], strict=True))
            if n == 1:
                if set(row) != set(HEADINGS):
                    raise Invalid("Expected Part ID, Location, Unit and On hand exactly once")
                order = [row.index(label) for label in HEADINGS]
                continue
            part, location, unit, raw = (row[i] for i in order)
            for label in (part, location, unit):
                if not label or label != label.strip() or UNSAFE.search(label):
                    raise Invalid(where + "check part, location and unit labels")
            key = part, location
            if key in stock:
                raise Invalid(where + "repeated part and location")
            stock[key] = Stock(n, unit, quantity(raw, where))
    if not stock:
        raise Invalid(side + " has no inventory records")
    return stock


def compare(before, after):
    summary = dict(before_rows=len(before), after_rows=len(after), matched_keys=0,
                   unchanged=0, increased=0, decreased=0, unit_changed=0,
                   missing=0, extra=0, findings=0, offset_units=0)
    totals, findings = {}, []
    for key in sorted(before.keys() | after.keys()):
        a, b = before.get(key), after.get(key)
        delta = None
        if a is None:
            issue = "extra"
        elif b is None:
            issue = "missing"
        else:
            summary["matched_keys"] += 1
            if a.unit != b.unit:
                issue = "unit_changed"
            else:
                delta = b.amount - a.amount
                group = totals.setdefault(a.unit, dict(before=0, after=0, gains=0, losses=0, net=0))
                group["before"] += a.amount
                group["after"] += b.amount
                group["gains"] += max(delta, 0)
                group["losses"] += max(-delta, 0)
                group["net"] += delta
                if not delta:
                    summary["unchanged"] += 1
                    continue
                issue = "increased" if delta > 0 else "decreased"
        summary[issue] += 1
        findings.append(dict(part=key[0], location=key[1], issue=issue,
                             before=detail(a), after=detail(b),
                             delta=None if delta is None else display(delta)))
    summary["findings"] = len(findings)
    summary["offset_units"] = sum(1 for g in totals.values() if g["gains"] and not g["net"])
    by_unit = {unit: {k: display(v) for k, v in g.items()} for unit, g in sorted(totals.items())}
    return dict(summary=summary, by_unit=by_unit, findings=findings,
                scope="Totals include only pairs with the same part, location and unit.")


def detail(item):
    if item is None:
        return None
    return dict(record=item.record, unit=item.unit, on_hand=display(item.amount))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("before", metavar="BEFORE.csv")
    parser.add_argument("after", metavar="AFTER.csv")
    parser.add_argument("--report", metavar="NEW.json", type=Path,
                        help="save private differences and matched-unit totals to a new JSON file")
    args = parser.parse_args(argv)
    try:
        data = compare(snapshot(args.before, "before"), snapshot(args.after, "after"))
        if args.report:
            if args.report.suffix.lower() != ".json":
                raise Invalid("Use a new .json path for the private report")
            with open(args.report, "x", encoding="utf-8",
                      opener=lambda path, flags: os.open(path, flags, 0o600)) as out:
                json.dump(data, out, indent=2)
                out.write("\n")
    except Invalid as error:
        print(error, file=sys.stderr)
        return 2
    except FileExistsError:
        print("Report already exists. Choose a new path.", file=sys.stderr)
        return 2
    except (OSError, UnicodeError, csv.Error):
        print("Check UTF-8 CSV structure and file access.", file=sys.stderr)
        return 2
    print(json.dumps(data["summary"]))
    return 1 if data["summary"]["findings"] else 0


if __name__ == "__main__":
    sys.exit(main())
