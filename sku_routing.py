"""Check whether each open order line identifies exactly one catalog variant."""
import csv
import json
from pathlib import Path
import re
import sys


HELP = """Usage: python3 sku_routing.py catalog.csv lines.csv
Both files must be UTF-8 with a header and at least one data record.
Catalog columns: sku,variant_ref
Open line columns: sku,quantity
Use exactly these headers in this order. Supply only the two required fields.
Keep identifiers as text, including leading zeros. Use a positive whole quantity
of 1 to 18 ASCII digits without leading zeros, in the SKU's ordering unit.
Different SKUs may have different units, so quantities are never added.
The report shows record numbers (header = 1) and counts. It does not test stock.
Exit 0: no held lines. Exit 1: held lines. Exit 2: invalid input.
"""


class InvalidInput(ValueError):
    def __init__(self, source, reason, record=None):
        super().__init__(reason)
        self.details = {"error": reason, "source": source}
        if record is not None:
            self.details["record"] = record


def _checked_lines(stream):
    # csv.reader(strict=True) still accepts bare quotes in an unquoted field.
    # Check that case here. Let csv.reader handle escapes and quoted newlines.
    quoted = False
    for line in stream:
        if "\x00" in line or "\ufeff" in line:
            raise csv.Error("unexpected control or embedded byte order mark")
        for match in re.finditer('"', line):
            i = match.start()
            if not quoted and i and line[i - 1] not in ',"':
                raise csv.Error("unexpected quote")
            quoted = not quoted
        yield line


def _records(path, source, second):
    number = 1
    try:
        path = Path(path)
        if not path.is_file():
            raise InvalidInput(source, "unreadable_file")
        with path.open("r", encoding="utf-8-sig", newline="") as stream:
            reader = csv.reader(_checked_lines(stream), strict=True)
            if next(reader, None) != ["sku", second]:
                raise InvalidInput(source, "invalid_header", 1)
            number = 2
            for row in reader:
                if len(row) != 2:
                    raise InvalidInput(source, "invalid_width", number)
                if second == "quantity" and not re.fullmatch(r"[1-9][0-9]{0,17}", row[1]):
                    raise InvalidInput(source, "invalid_quantity", number)
                yield number, row[0], row[1]
                number += 1
            if number == 2:
                raise InvalidInput(source, "empty_data")
    except OSError:
        raise InvalidInput(source, "unreadable_file") from None
    except UnicodeError:
        # Text decoding may read ahead, so do not report a guessed record.
        raise InvalidInput(source, "invalid_utf8") from None
    except csv.Error:
        raise InvalidInput(source, "invalid_csv", number) from None


def review(catalog, lines):
    """Return one decision per order line and all affected catalog record numbers."""
    keys = []
    variants = {}
    padded = set()
    for _, sku, variant in _records(catalog, "catalog", "variant_ref"):
        # Group padded keys with their neighbors only to block unsafe matches.
        key = sku.strip()
        keys.append(key)
        variants.setdefault(key, []).append(variant)
        if sku != key or (variant.strip() and variant != variant.strip()):
            padded.add(key)

    problems = {}
    for key, refs in variants.items():
        if not key:
            problems[key] = "blank_sku"
        elif key in padded:
            problems[key] = "whitespace"
        elif any(not ref.strip() for ref in refs):
            problems[key] = "blank_variant"
        elif len(refs) > 1:
            problems[key] = "multiple_variants" if len(set(refs)) > 1 else "repeated_variant"

    flags = {}
    for number, key in enumerate(keys, 2):
        if key in problems:
            flags.setdefault(problems[key], []).append(number)

    holds = {}
    total = held = 0
    for number, sku, _ in _records(lines, "lines", "quantity"):
        total += 1
        if not sku.strip():
            reason = "blank_sku"
        elif sku != sku.strip():
            reason = "whitespace"
        elif sku not in variants:
            reason = "missing_sku"
        elif sku in problems:
            reason = problems[sku]
        else:
            continue
        holds.setdefault(reason, []).append(number)
        held += 1
    return {"catalog_records": len(keys), "line_records": total,
            "unique_lines": total - held, "held_lines": held,
            "holds": holds, "catalog_flags": flags}


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if args in (["-h"], ["--help"]):
        print(HELP, end="")
        return 0
    if len(args) != 2:
        print(json.dumps({"error": "expected_two_files"}))
        return 2
    try:
        result = review(*args)
    except InvalidInput as exc:
        print(json.dumps(exc.details))
        return 2
    print(json.dumps(result, indent=2))
    return 1 if result["held_lines"] else 0


if __name__ == "__main__":
    sys.exit(main())
