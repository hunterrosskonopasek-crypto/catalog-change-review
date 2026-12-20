"""Offline review of paired item and case GTINs for single-product cases."""
import argparse
import csv
import json
from pathlib import Path
import re
import sys
import unicodedata
from collections import defaultdict

HEADER = ("sku", "item_gtin", "case_gtin", "units_per_case")
MAX_ROWS = 100_000
MAX_BYTES = 32 * 1024 * 1024
MAX_LINE = 2048
FIELD = r'(?:"(?:[^"]|"")*"|[^,"]*)'
RECORD = re.compile(FIELD + r"(?:," + FIELD + r"){3}")


class Invalid(Exception):
    """Only fixed descriptions. Do not include source values or filenames."""


def comparison_key(raw):
    if not re.fullmatch(r"(?:[0-9]{8}|[0-9]{12,14})", raw) or not raw.strip("0"):
        return None
    total = sum(int(n) * (3 if i % 2 else 1) for i, n in enumerate(reversed(raw)))
    return raw.zfill(14) if total % 10 == 0 else None


def records(path):
    # Bound read size before decoding. One physical line is one CSV record.
    if not path.is_file():
        raise Invalid("Expected a regular file")
    size = 0
    positions = None
    seen = set()
    with path.open("rb") as source:
        while True:
            raw = source.readline(MAX_LINE + 1)
            if not raw:
                break
            size += len(raw)
            if len(raw) > MAX_LINE or size > MAX_BYTES:
                raise Invalid("File or record exceeds the size limit")
            text = raw.decode("utf-8-sig" if positions is None else "utf-8")
            text = re.sub(r"\r?\n\Z", "", text)
            if not RECORD.fullmatch(text) or any(unicodedata.category(c).startswith("C") for c in text):
                raise Invalid("Expected four single-line CSV fields")
            row = next(csv.reader([text], strict=True))
            if positions is None:
                if set(row) != set(HEADER):
                    raise Invalid("Unexpected headings")
                positions = [row.index(k) for k in HEADER]
                continue
            if len(seen) >= MAX_ROWS:
                raise Invalid("Too many records")
            sku, item, case, count = (row[p] for p in positions)
            if not sku or sku != sku.strip() or sku in seen:
                raise Invalid("Expected unique nonblank SKU keys without surrounding spaces")
            seen.add(sku)
            yield sku, item, case, count
    if not seen:
        raise Invalid("Expected a header and at least one data record")


def inspect(path):
    rows, issues = {}, defaultdict(set)
    items, cases = defaultdict(list), defaultdict(list)
    contents = defaultdict(set)
    for pos, (sku, item, case, count) in enumerate(records(path), 1):
        rows[sku] = (pos, item, case, count)
        a, b = comparison_key(item), comparison_key(case)
        valid_count = re.fullmatch(r"[1-9][0-9]{0,5}", count) and int(count) >= 2
        if a:
            items[a].append(pos)
        else:
            issues[pos].add("item_format")
        if not valid_count:
            issues[pos].add("case_quantity")
        if b:
            cases[b].append(pos)
            if a and valid_count:
                contents[b].add((a, count))
        else:
            issues[pos].add("case_format")
    for key in items.keys() & cases.keys():
        for pos in items[key] + cases[key]:
            issues[pos].add("item_and_case_share_code")
    for key, matches in cases.items():
        if len(contents[key]) > 1:
            for pos in matches:
                issues[pos].add("conflicting_case_contents")
    return rows, issues


def report(rows, issues):
    return {"records": len(rows), "held": len(issues),
            "review": [{"record": pos, "reasons": sorted(issues[pos])} for pos in sorted(issues)]}


def review(original, corrected=None):
    before, issues = inspect(original)
    result = {"original": report(before, issues)}
    if corrected is not None:
        after, remaining = inspect(corrected)
        if before.keys() != after.keys():
            raise Invalid("The correction must contain the same SKU keys")
        for sku, (pos, *fields) in after.items():
            previous, *old = before[sku]
            if previous not in issues and fields != old:
                remaining[pos].add("changed_unflagged_record")
        result["corrected"] = report(after, remaining)
    return result


class PrivateParser(argparse.ArgumentParser):
    def error(self, message):
        raise Invalid("Expected one original file and at most one --corrected file")


def main(argv=None):
    parser = PrivateParser(prog="case_codes.py", description=__doc__, allow_abbrev=False)
    parser.add_argument("original", type=Path)
    parser.add_argument("--corrected", type=Path, action="append", default=[])
    try:
        args = parser.parse_args(argv)
        if len(args.corrected) > 1:
            parser.error("Duplicate correction")
        result = review(args.original, args.corrected[0] if args.corrected else None)
    except (Invalid, OSError, ValueError, csv.Error) as exc:
        print(json.dumps({"error": str(exc) if isinstance(exc, Invalid)
                          else "Cannot read a valid UTF-8 CSV file"}), file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2))
    current = result.get("corrected", result["original"])
    return 1 if current["held"] else 0


if __name__ == "__main__":
    sys.exit(main())
