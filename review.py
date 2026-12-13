"""Pre-Import CI/CD Gate for B2B PIM & ERP Feeds. Compare two complete UTF-8 catalog snapshots."""
import argparse
import csv
from collections import Counter, defaultdict
from dataclasses import dataclass
import json
from pathlib import Path
import sys


@dataclass(frozen=True)
class Record:
    number: int
    fields: tuple


# Only explicit ERP identifiers qualify. Generic SKU, vendor and ID columns also
# occur in single-system exports and do not establish a cross-system schema.
ERP_IDENTIFIERS = {
    "sap_material_number": "sap",
    "netsuite_internal_id": "netsuite",
    "acumatica_inventory_id": "acumatica",
    "odoo_product_id": "odoo",
    "dynamics_item_number": "dynamics",
}
ERP_LABELS = {"sap erp": "sap", "oracle netsuite": "netsuite", "microsoft dynamics": "dynamics"}


def read_snapshot(path, key, fields, *, incomplete=None, erp_systems=None):
    keys = (key,) if isinstance(key, str) else tuple(key)
    groups = defaultdict(list)
    blanks = []
    with path.open("r", encoding="utf-8-sig", newline="") as source:
        rows = csv.reader(source, strict=True)
        headers = next(rows, [])
        if not headers or any(not h.strip() for h in headers) or len(set(headers)) != len(headers):
            raise ValueError("Each file needs unique, nonblank column names.")
        if any(name not in headers for name in (*keys, *fields)):
            raise ValueError("A required column is missing from a snapshot.")
        key_indices = [headers.index(name) for name in keys]
        indices = [headers.index(name) for name in fields]
        erp_indices = []
        if erp_systems is not None:
            for index, header in enumerate(headers):
                name = "_".join(header.lower().strip().split())
                if name in ERP_IDENTIFIERS:
                    erp_systems.add(ERP_IDENTIFIERS[name])
                elif name in ("source_erp", "erp_system"):
                    erp_indices.append(index)
        for number, row in enumerate(rows, 1):
            if not row:
                continue
            if len(row) != len(headers):
                raise ValueError(f"A row has the wrong column count at data record {number}.")
            if erp_indices and len(erp_systems) < 2:
                for index in erp_indices:
                    label = row[index].strip().casefold()
                    if label and label not in ("unknown", "n/a", "none"):
                        erp_systems.add(ERP_LABELS.get(label, label))
            components = tuple(row[i] for i in key_indices)
            if any(not value.strip() for value in components):
                blanks.append(number)
                if incomplete is not None:
                    incomplete.append((components, tuple(row[i] for i in indices)))
            else:
                identifier = components[0] if len(keys) == 1 else components
                groups[identifier].append(Record(number, tuple(row[i] for i in indices)))
    return groups, blanks


def snapshot_columns(key, fields, after_fields):
    keys = (key,) if isinstance(key, str) else tuple(key)
    if not keys or not fields or len(set((*keys, *fields))) != len(keys) + len(fields):
        raise ValueError("Choose distinct key columns and separate fields to compare.")
    fields = tuple(fields)
    after_fields = fields if after_fields is None else tuple(after_fields)
    if len(after_fields) != len(fields):
        raise ValueError("Choose one proposed field for each approved field, in the same order.")
    if len(set((*keys, *after_fields))) != len(keys) + len(after_fields):
        raise ValueError("Choose distinct proposed fields separate from the key columns.")
    key = keys[0] if len(keys) == 1 else keys
    return key, fields, after_fields


def compare_groups(left, left_blanks, right, right_blanks, fields, after_fields, *, flagged=None):
    """Compare parsed snapshots. Optionally retain flagged keys in process for a recheck."""
    findings = []

    def add(kind, old_rows, new_rows, changed=()):
        findings.append(dict(reason=kind, before_records=old_rows, after_records=new_rows, changed_columns=list(changed)))

    for number in left_blanks:
        add("missing_key", [number], [])
    for number in right_blanks:
        add("missing_key", [], [number])
    for identifier in dict.fromkeys((*left, *right)):
        n = len(findings)
        old = left.get(identifier, [])
        new = right.get(identifier, [])
        old_nums = [r.number for r in old]
        new_nums = [r.number for r in new]
        if len(old) > 1 or len(new) > 1:
            add("ambiguous_key", old_nums, new_nums)
        elif not old:
            add("added", [], new_nums)
        elif not new:
            add("removed", old_nums, [])
        elif old[0].fields != new[0].fields:
            changed = [field for i, field in enumerate(fields) if old[0].fields[i] != new[0].fields[i]]
            add("changed", old_nums, new_nums, changed)
        if flagged is not None and len(findings) > n:
            flagged.add(identifier)
    report = {
        "before_records": sum(map(len, left.values())) + len(left_blanks),
        "after_records": sum(map(len, right.values())) + len(right_blanks),
        "counts": dict(sorted(Counter(f["reason"] for f in findings).items())),
        "findings": findings,
    }
    if after_fields != fields:
        report["field_mapping"] = dict(zip(fields, after_fields))
    return report


def compare(before, after, key="sku", fields=("selling_unit", "pack_qty"), *,
            after_fields=None, review_out=None, prior_review=None, erp_systems=None):
    if prior_review is not None and review_out is None:
        raise ValueError("--prior-review requires a new --review-out file.")
    key, fields, after_fields = snapshot_columns(key, fields, after_fields)
    left_incomplete = [] if review_out is not None else None
    right_incomplete = [] if review_out is not None else None
    left, left_blanks = read_snapshot(before, key, fields, incomplete=left_incomplete, erp_systems=erp_systems)
    right, right_blanks = read_snapshot(after, key, after_fields, incomplete=right_incomplete, erp_systems=erp_systems)
    report = compare_groups(left, left_blanks, right, right_blanks, fields, after_fields)
    if review_out is not None:
        from release_review import write_review
        write_review(review_out, prior_review, key, fields, left, right, left_blanks, report,
                     left_incomplete, right_incomplete)
    return report


def scope_links(report):
    """Prepare editable inquiries locally. Use aggregate counts only when requested."""
    from urllib.parse import quote, urlencode

    before, after = report["before_records"], report["after_records"]
    large = max(before, after) > 500
    counts = report["counts"]
    context = "GitHub Catalog Change Review."
    context += (f" Approved export: {before} records. Proposed export: {after} records."
                f" Missing key records: {counts.get('missing_key', 0)}."
                f" Ambiguous key groups: {counts.get('ambiguous_key', 0)}."
                f" Changed records: {counts.get('changed', 0)}.")
    pilot = ("I would like to start a $750 industrial catalog diagnostic for one product family. "
             "Please send a written scope and proposed timing for up to 500 source rows.")
    if large:
        pilot += " Please help me select one group of up to 500 rows from the larger file."
    full = ("Please scope a pre-import catalog repair. I need a quote for the full export and "
            "proposed corrections for my team to test. Please confirm the secure file route, "
            "price and timing before I send data.")

    def link(text):
        return "https://form.jotform.com/263065301224041?" + urlencode(
            {"whatIs": "Catalog", "q4_textarea2": text + "\n" + context}, quote_via=quote)

    return link(pilot), link(full)


PACK_SAMPLE = ("For a self-service unit conversion, "
               "[inspect the $299 ERP pack sample and both output files]"
               "(https://hunterworkflowconsulting.com/sku-uom-erp-data-pack"
               "?utm_source=github&utm_medium=brief&utm_campaign=export_scope#example). "
               "The sample is free. The offline pack does not include a staff review.")


def unit_change(report):
    unit_fields = {"pack_qty", "selling_unit"}
    if report.get("field_mapping", {}).get("Selling unit") == "Meta: selling_unit":
        unit_fields.add("Selling unit")
    return any(unit_fields.intersection(f["changed_columns"]) for f in report["findings"])


def review_brief(report, *, include_scope=False, include_help=True):
    """Count affected records on each side without copying any input strings."""
    from urllib.parse import quote

    findings = report["findings"]
    counts = report["counts"]
    # The comparison emits each physical data record in at most one finding.
    # A duplicate group can block many rows. A missing key is one finding per row.
    def affected(side, reasons):
        return sum(len(f[side + "_records"]) for f in findings if f["reason"] in reasons)

    blocked = ("missing_key", "ambiguous_key")
    old = affected("before", blocked)
    new = affected("after", blocked)
    a = report["before_records"]
    b = report["after_records"]
    changed = counts.get("changed", 0)
    added = counts.get("added", 0)
    removed = counts.get("removed", 0)
    same = a - old - removed - changed
    if same < 0 or same != b - new - added - changed:
        raise ValueError("The record counts do not reconcile. Check both snapshots.")
    blanks = counts.get("missing_key", 0)
    groups = counts.get("ambiguous_key", 0)
    lines = [
        "# Catalog import review",
        "",
        "| Records | Approved | Proposed |",
        "| --- | ---: | ---: |",
        f"| Missing or ambiguous key | {old} | {new} |",
        f"| Changed on a matched key | {changed} | {changed} |",
        f"| In one export only | {removed} | {added} |",
        f"| Unchanged in the selected fields | {same} | {same} |",
        f"| **Total** | **{a}** | **{b}** |",
        "",
        "Read each column separately. The same item can appear in both.",
        f"Rows with incomplete keys across both exports: {blanks}. Ambiguous key groups: {groups}.",
        "",
        "## Decisions before import",
        "",
    ]
    if blanks:
        lines.append("- [ ] Restore missing identifiers from an approved source before comparing again.")
    if groups:
        lines.append("- [ ] Check whether a repeated key needs a selling unit "
                     "or another field to distinguish legitimate variants. Compare again before dropping rows.")
    if changed:
        lines.append("- [ ] Ask the product owner to confirm the changed fields against the approved source edition.")
    if added or removed:
        lines.append("- [ ] Confirm additions and removals. A changed identifier can appear as one of each.")
    if not findings:
        lines.append("The selected fields agree on the supplied keys. Confirm the exports are complete "
                     "and that the chosen columns cover the intended decision.")
    lines.extend(["- [ ] Record the reviewer, decision and date before release. A comparison cannot approve an import.",
                  "", "Keep the detailed report in the approved workspace. Share counts only with permission."])
    if not include_help:
        return "\n".join(lines)
    if findings and include_scope:
        pilot, full = scope_links(report)
        group = "one selected group from the larger file" if max(a, b) > 500 else "one product family"
        lines.extend(["", "## Optional help", "",
                      "Opening either link shares the counts above with Jotform. "
                      "Edit the request before submitting. Keep files private.", "",
                      f"- [Ask for a quote for the full export and proposed corrections]({full}).",
                      f"- [Ask about the $750 review]({pilot}) for {group}, up to 500 source rows.",
                      "", "Add your product family, import destination and target date. "
                      "Confirm scope, capacity and timing before ordering."])
        if unit_change(report):
            lines.extend(["", PACK_SAMPLE])
    elif findings:
        full = max(a, b) > 500
        request = ("Please scope a pre-import catalog repair. I need a quote for the full file and proposed "
                   "corrections for my team to test." if full else
                   "I would like to start a $750 industrial catalog diagnostic for one product family. "
                   "Please confirm the scope of up to 500 source rows and proposed timing.")
        request += ("\nI used the GitHub catalog review brief.\nProduct family and approximate source rows:"
                    "\nImport destination and deadline:\nField to check:")
        url = "https://form.jotform.com/263065301224041?whatIs=Catalog&q4_textarea2=" + quote(request, safe="")
        label = ("Request a separate full-file quote" if full else
                 "Ask about a $750 review for one family of up to 500 source rows")
        lines.extend(["", "## Optional help", "",
                      f"[{label}]({url}). The editable form opens without any file data or counts. "
                      "Confirm scope, capacity and timing before ordering."])
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("--key", action="append", help="Repeat in order for a multi-column key. Default: sku.")
    parser.add_argument("--field", action="append", help="Repeat for each compared column.")
    parser.add_argument("--after-field", action="append",
                        help="Proposed header for each --field, in the same order. Defaults to matching headers.")
    parser.add_argument("--fail-on-change", action="store_true", help="Exit with status 1 for any finding.")
    parser.add_argument("--review-out", type=Path, help="Write a new private, editable release review JSON file.")
    parser.add_argument("--prior-review", type=Path, help="Carry matching decisions from an earlier --review-out file.")
    parser.add_argument("--brief", action="store_true",
                        help="Print a Markdown decision summary with counts in place of detailed JSON.")
    parser.add_argument("--scope-links", action="store_true",
                        help="With --brief, include editable inquiry links containing aggregate counts.")
    args = parser.parse_args(argv)
    if args.scope_links and not args.brief:
        parser.error("--scope-links requires --brief")
    erp_systems = set()
    try:
        report = compare(args.before, args.after, args.key or "sku", args.field or ("selling_unit", "pack_qty"),
                         after_fields=args.after_field, review_out=args.review_out, prior_review=args.prior_review,
                         erp_systems=erp_systems)
        output = (review_brief(report, include_scope=args.scope_links)
                  if args.brief else json.dumps(report, indent=2))
    except (OSError, UnicodeError, ValueError, csv.Error) as exc:
        message = str(exc) if isinstance(exc, ValueError) and not isinstance(exc, UnicodeError) else "Could not read a valid UTF-8 CSV snapshot."
        print(message, file=sys.stderr)
        return 2
    print(output)
    if args.brief:
        return int(args.fail_on_change and bool(report["findings"]))
    if any("rating_condition" in finding["changed_columns"] for finding in report["findings"]):
        print("rating_condition changed. Check each range against the condition in its source. "
              "Free worked example: https://github.com/hunterrosskonopasek-crypto/"
              "catalog-change-review/tree/main/examples/conditional-specification-table", file=sys.stderr)
    counts = report["counts"]
    key_errors = counts.get("missing_key", 0) + counts.get("ambiguous_key", 0)
    if key_errors > 50 or len(erp_systems) > 1:
        triggers = []
        if key_errors > 50:
            triggers.append(f"{key_errors} missing or ambiguous key findings")
        if len(erp_systems) > 1:
            triggers.append("multiple ERP systems identified")
        print("Pre-import review: " + " and ".join(triggers) + ".", file=sys.stderr)
        if max(report["before_records"], report["after_records"]) > 500:
            print("For a complete export, request a separate pre-import repair quote. "
                  "Use --brief locally for a summary without source values. "
                  "https://hunterworkflowconsulting.com/order#services", file=sys.stderr)
        else:
            print("For one family: $750 Direct Catalog Review, up to 500 source rows "
                  "in five business days from the agreed start. "
                  "https://hunterworkflowconsulting.com/data-audits#catalog", file=sys.stderr)
        print("For recurring release checks: Catalog Check Pro, $149/month. "
              "https://hwc-catalog-check-pro.marinegnome.chatgpt.site/", file=sys.stderr)
    return int(args.fail_on_change and bool(report["findings"]))


if __name__ == "__main__":
    sys.exit(main())
