"""Read one store's public Shopify product feed and list pack sizes whose price, weight or SKU disagree.

Read-only. It requests the same public /products.json feed any visitor's browser can load,
or reads a saved copy with --file. Nothing is written to the store and no login is used.
"""
import argparse
from collections import Counter, defaultdict
from datetime import date
from decimal import Decimal, InvalidOperation
import json
import math
from pathlib import Path
import re
import sys
import time
import urllib.error
import urllib.request

AGENT = "catalog-change-review storefront_pack_check (public product feed reader)"
MAX_BYTES = 32 * 1024 * 1024
MAX_PAGES = 40
HOST = re.compile(r"(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}")
MEASURE = r"(?:\s*(?:ft|feet|foot|in|inch|inches|yd|yards?|m|mm|cm|oz|fl|lb|lbs|g|kg|ml|l|gal|gallons?|qt|pt|sq|mil|ga|gauge|amp|v|w)\b|\s*[\"'])"
HOLDER = (r"(?:cases?|cs|box|boxes|bx|packs?|pk|pkgs?|bags?|cartons?|ctn|bundles?|sets?|sleeves?|pallets?|"
          r"lots?|kits?|trays?|crates?|rolls?|tubs?|pails?)")
NUMBER = r"(\d{1,3}(?:,\d{3})+|\d{1,6})"
ALONE = r"(?<![\w,.\u00d7#])(?<![x\u00d7#]\s)"  # not the tail of a number, a dimension (10 x 150), a size (#6) or a code (L2)
RULES = [re.compile(p, re.I) for p in (
    rf"\b{HOLDER}\s+of\s+{NUMBER}\b(?!{MEASURE})(?!\s*(?:{HOLDER}|dozen)\b)",  # case of 12, not pallet of 70 cases
    rf"\b{HOLDER}\s*[(\[]\s*{NUMBER}\s*[)\]]",                               # case (12)
    rf"{ALONE}{NUMBER}\s*(?:/|per)\s*{HOLDER}\b",                            # 12/case, 12 per box
    rf"{ALONE}{NUMBER}\s*-?\s*(?:packs?|pk|pcs?|pieces?|count|ct|units?)\b",  # 12-pack, 4,500 count
    rf"{ALONE}{NUMBER}\s*[x\u00d7]\s*\d+(?:\.\d+)?\s*(?:ml|l|oz|fl\.?\s*oz|g|kg|lbs?)\b(?!\s*[x\u00d7])",  # 6 x 500 ml
    rf"\b(?:pk|pkg|bx|cs)\s+{NUMBER}\s*$",                                  # ... PK 100, only at the end of a label
)]
WORDS = [(re.compile(r"\b(?:double|twin)[\s-]pack\b", re.I), 2), (re.compile(r"\btriple[\s-]pack\b", re.I), 3),
         (re.compile(r"\bhalf[\s-]dozen\b", re.I), 6), (re.compile(r"(?<!baker's )(?<!bakers )\bdozen\b", re.I), 12),
         (re.compile(r"\b(?:1\s*[/-]?\s*)?(?:each|ea|single|singles|individual)\b", re.I), 1)]
NESTED = re.compile(rf"\b{HOLDER}\s+of\s+{NUMBER}\s*(?:{HOLDER}|dozen)\b", re.I)   # a count of containers
FILLER = {"bulk", "unit", "units", "case", "pack", "qty", "quantity", "total"}   # "Bulk - 120 count" is "120 count"
OUTER = re.compile(r"\b(?:cases?|cs|cartons?|ctn|pallets?)\b", re.I)   # "Case of 12" beside "Set of 4" may hold 12 sets
PLACEHOLDER = Decimal("0.01")
PRICE_WARNINGS = {"lower_total", "same_price", "unit_price_up"}
TINY_GRAMS = 15
ORDER = ("lower_total", "same_price", "lower_weight", "same_weight", "unit_price_up", "same_sku", "weight_missing")
SAYS = {
    "lower_total": "{big} costs {bp} in total, {gap} less than {small} at {sp}.",
    "same_price": "{big} ({bq} units) is priced the same as {small} ({sq}): both are {bp}.",
    "same_weight": "{big} ({bq} units) lists the same shipping weight as {small} ({sq}): {bw} against {sw}.",
    "lower_weight": "{big} ({bq} units) lists a lower shipping weight than {small} ({sq}): {bw} against {sw}.",
    "unit_price_up": "{big} works out to {bu} per unit, more than {su} per unit for {small}.{assumption}",
    "same_sku": "{big} and {small} share the SKU {sku}.",
    "weight_missing": "{zero} has no shipping weight while {other} lists {ow}.",
}


WIDE = {"lower_total": "a larger pack priced below a smaller one",
        "same_price": "one price across pack sizes", "same_weight": "one shipping weight across pack sizes",
        "lower_weight": "a larger pack weighing less than a smaller one",
        "unit_price_up": "a larger pack costing more per unit", "same_sku": "one SKU across pack sizes",
        "weight_missing": "a weight on one pack size and none on another"}


class BadInput(Exception):
    """Carries a short message that is safe to print."""


def pack_label(text):
    """Return (units, rest of the label) for a label that names one count, or None."""
    text = text or ""
    hits = [found for rule in RULES for found in rule.finditer(text)]
    counts = {int(found.group(1).replace(",", "")) for found in hits}
    if len(counts) > 1 or NESTED.search(text):
        return None                                   # "Pack of 2 - Total 40 count" names two
    if counts:
        units = counts.pop()
        return (units, remainder(text, hits[0])) if 0 < units <= 500000 else None
    for rule, quantity in WORDS:
        found = rule.search(text)
        if found:
            return quantity, remainder(text, found)
    return None


def remainder(text, found):
    """Return the label without its count and without words that only describe the pack."""
    words = re.sub(r"[\W_]+", " ", text[:found.start()] + " " + text[found.end():]).lower().split()
    return " ".join(word for word in words if word not in FILLER)


def pack_quantity(text):
    """Return the number of units a pack label names, or None when it names none."""
    label = pack_label(text)
    return label[0] if label else None


def money(value):
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, ValueError):
        return None
    return amount if amount.is_finite() and 0 <= amount < 10**14 and amount.as_tuple().exponent >= -6 else None


def show_money(amount):
    return f"${amount.quantize(Decimal('0.01'))}"


def show_weight(grams):
    return f"{grams / 453.59237:.2f} lb" if grams else "0 lb"


def rows(product):
    """Yield one dict per variant whose label names a pack count, keyed by the rest of the label."""
    for variant in product.get("variants") or []:
        options = [str(variant.get(k) or "") for k in ("option1", "option2", "option3")]
        labels = [pack_label(o) for o in options]
        named = [label for label in labels if label]
        if len(named) != 1 or variant.get("available") is False:
            continue
        price = money(variant.get("price"))
        if price is None:
            continue
        grams = variant.get("grams")
        row = {
            "rest": tuple(label[1] if label else option.strip().lower() for option, label in zip(options, labels)),
            "quantity": named[0][0], "label": str(variant.get("title") or "").strip(), "price": price,
            "grams": grams if isinstance(grams, int) and grams >= 0 else 0,
            "ships": variant.get("requires_shipping") is not False,
            "sku": str(variant.get("sku") or "").strip(), "id": variant.get("id"),
        }
        if "compare_at_price" in variant:
            row["compare_at_price"] = variant["compare_at_price"]
        yield row


def units(small, big):
    """Return the most units the larger pack could hold: a case beside a set may be a case of sets."""
    if small["quantity"] > 1 and OUTER.search(big["label"]) and not OUTER.search(small["label"]):
        return big["quantity"] * small["quantity"]
    return big["quantity"]


def compare(small, big):
    """Return (kind, facts) for every way the larger pack disagrees with the smaller one."""
    found = []
    facts = {"big": big["label"], "small": small["label"], "bq": big["quantity"], "sq": small["quantity"]}
    if big["quantity"] <= small["quantity"]:
        return found
    clear = big["quantity"] * 2 >= small["quantity"] * 3          # at least one and a half times the units
    weights = dict(facts, bw=show_weight(big["grams"]), sw=show_weight(small["grams"]))
    if min(small["price"], big["price"]) > PLACEHOLDER:
        if big["price"] < small["price"]:
            found.append(("lower_total", dict(facts, bp=show_money(big["price"]), sp=show_money(small["price"]),
                                              gap=show_money(small["price"] - big["price"]))))
        elif big["price"] == small["price"] and clear:
            found.append(("same_price", dict(facts, bp=show_money(big["price"]))))
        else:
            basis = units(small, big)
            if big["price"] * small["quantity"] > small["price"] * basis * Decimal("1.02"):
                larger, smaller = big["price"] / basis, small["price"] / small["quantity"]
                # Avoid printing two identical cent values as a price increase.
                places = 2
                while places < 14 and (round(larger, places) == round(smaller, places)
                                       or round(smaller, places) == 0):
                    places += 1
                assumption = ""
                if basis != big["quantity"]:
                    assumption = (f" Assuming {big['quantity']} sets of {small['quantity']} "
                                  f"({basis} units). Confirm the case contents.")
                found.append(("unit_price_up", dict(facts, bu=f"${larger:.{places}f}",
                                                     su=f"${smaller:.{places}f}", basis=basis,
                                                     assumption=assumption)))
    if small["grams"] >= TINY_GRAMS and big["grams"]:
        if big["grams"] < small["grams"] * 0.9:
            found.append(("lower_weight", weights))
        elif clear and big["grams"] <= small["grams"] * 1.02:
            found.append(("same_weight", weights))
    elif big["ships"] and small["ships"] and bool(big["grams"]) != bool(small["grams"]):
        zero, other = (big, small) if not big["grams"] else (small, big)
        if other["grams"] >= TINY_GRAMS:
            found.append(("weight_missing", dict(facts, zero=zero["label"], other=other["label"],
                                                 ow=show_weight(other["grams"]))))
    if big["sku"] and big["sku"].lower() == small["sku"].lower():
        found.append(("same_sku", dict(facts, sku=big["sku"])))
    return found


def default_weights(products):
    """Return weights carried by so many variants that they read as a store-wide default."""
    weights = Counter(v.get("grams") for p in products if isinstance(p, dict) for v in p.get("variants") or []
                      if isinstance(v.get("grams"), int) and v.get("grams") > 0)
    total = sum(weights.values())
    return {grams for grams, count in weights.items() if total >= 20 and count / total >= 0.15}


def promotion_check(small, big):
    """Re-evaluate this exact pair, preserving the listed-price finding and its two IDs."""
    if units(small, big) != big["quantity"]:
        return {"status": "unclear", "reason": "Confirm whether the case holds sets or pieces."}
    reference = []
    for row in (small, big):
        if "compare_at_price" not in row:
            return {"status": "unclear", "reason": "A compare-at field is missing."}
        value = row["compare_at_price"]
        if value is None or (isinstance(value, str) and not value.strip()):
            reference.append(row)
            continue
        amount = money(value) if re.fullmatch(r"[0-9]{1,14}(?:\.[0-9]{1,6})?", str(value).strip()) else None
        if amount is None or amount <= row["price"]:
            return {"status": "unclear", "reason": "A compare-at price is invalid or no higher than listed."}
        reference.append(dict(row, price=amount))
    if reference == [small, big]:
        return {"status": "none", "reason": "Both compare-at prices are blank."}
    warnings = [kind for kind, _ in compare(*reference) if kind in PRICE_WARNINGS]
    return {"status": "persists" if warnings else "sensitive",
            "smaller_reference": str(reference[0]["price"]), "larger_reference": str(reference[1]["price"]),
            "reference_warnings": warnings,
            "reason": ("A price warning remains for this pair at reference prices." if warnings else
                       "This pair clears at reference prices. Verify promotion dates and terms.")}


def review(products, base="", *, check_promotions=False):
    """Return (summary, findings) for a list of product dicts from the feed."""
    findings, variants, multi, skus, skipped = [], 0, 0, defaultdict(set), 0
    for product in products:
        if not isinstance(product, dict):
            raise BadInput("the feed holds a product that is not an object")
        variants_in_product = product.get("variants", [])
        if not isinstance(variants_in_product, list) or any(not isinstance(v, dict) for v in variants_in_product):
            raise BadInput("each product must contain a list of variant objects")
        for key in ("id", "handle"):
            if not isinstance(product.get(key), (int, str, type(None))):
                raise BadInput("invalid product identifier")
    defaults = default_weights(products)
    for product in products:
        for variant in product.get("variants") or []:
            variants += 1
            if str(variant.get("sku") or "").strip():
                skus[str(variant["sku"]).strip().lower()].add(product.get("id"))
        groups = defaultdict(list)
        for row in rows(product):
            groups[row["rest"]].append(row)
        seen = False
        for group in groups.values():
            group.sort(key=lambda r: r["quantity"])
            if group[0]["quantity"] == group[-1]["quantity"]:
                continue
            seen = True
            for place, big in enumerate(group[1:], 1):
                told = set()
                for small in (group[0], group[place - 1]):
                    for kind, facts in compare(small, big):
                        if kind in told:
                            continue
                        told.add(kind)
                        if kind in ("same_weight", "lower_weight") and big["grams"] in defaults:
                            skipped += 1
                            continue
                        link = f"{base}/products/{product.get('handle')}?variant={big['id']}" if base else ""
                        findings.append({"kind": kind, "product": str(product.get("title") or "").strip(),
                                         "handle": product.get("handle"), "link": link,
                                         "smaller_variant_id": small["id"], "larger_variant_id": big["id"],
                                         "text": SAYS[kind].format(**facts)})
                        if check_promotions and kind in PRICE_WARNINGS:
                            findings[-1]["promotion"] = promotion_check(small, big)
        multi += seen
    spread = Counter(kind for kind, _ in {(f["kind"], f["handle"]) for f in findings})
    store_wide = {kind: count for kind, count in spread.items() if multi >= 4 and count * 2 >= multi}
    findings = [f for f in findings if f["kind"] not in store_wide]
    findings.sort(key=lambda f: (ORDER.index(f["kind"]), f["product"].lower()))
    summary = {"products": len(products), "variants": variants, "multi_pack_products": multi,
               "skus_on_more_than_one_product": sum(len(v) > 1 for v in skus.values()),
               "default_weight_rows_left_out": skipped, "store_wide": store_wide,
               "findings": dict(Counter(f["kind"] for f in findings))}
    return summary, findings


class StoreOnly(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Never visit a second host or skip its store rules via a redirect.
        if fp is not None:
            fp.close()
        raise BadInput("the store redirected this request. Use the canonical store address or --file")


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept": "application/json, text/plain"})
    with urllib.request.build_opener(StoreOnly).open(request, timeout=30) as reply:
        if urllib.request.urlsplit(reply.geturl()).netloc != urllib.request.urlsplit(url).netloc:
            raise BadInput("the store redirected to another address")
        body = reply.read(MAX_BYTES + 1)
    if len(body) > MAX_BYTES:
        raise BadInput("the feed page is larger than this tool reads")
    return body


def allowed(base):
    """Stop on a matching disallow, an unavailable rules file or a rate limit."""
    try:
        text = get(base + "/robots.txt").decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        error.close()
        if error.code in (404, 410):
            return True
        if error.code in (401, 403):
            return False
        raise BadInput(f"robots.txt returned HTTP {error.code}. No feed requested. Use --file for a saved copy") from None
    except (urllib.error.URLError, TimeoutError, BadInput):
        raise BadInput("could not verify robots.txt. No feed requested. Use --file for a saved copy") from None
    applies = False
    in_rules = False
    for line in text.splitlines():
        key, _, value = line.split("#")[0].partition(":")
        key, value = key.strip().lower(), value.strip()
        if key == "user-agent":
            if in_rules:
                applies = False
            applies = applies or value == "*" or bool(value and AGENT.lower().startswith(value.lower()))
            in_rules = False
        elif key in ("allow", "disallow"):
            in_rules = True
            if applies and key == "disallow" and value:
                # Conservatively honor the literal prefix up to a wildcard or
                # page-specific query. This check runs before any feed page.
                prefix = value.rstrip("$").split("*", 1)[0].split("?", 1)[0]
                if "/products.json".startswith(prefix):
                    return False
    return True


def fetch(store, pages, delay):
    host = re.sub(r"^https?://", "", store.strip().lower()).split("/")[0]
    if not HOST.fullmatch(host):
        raise BadInput("give a store address such as example-store.com")
    base = "https://" + host
    if not allowed(base):
        raise BadInput("this store's robots.txt closes its product feed, so nothing was read")
    products = []
    for page in range(1, pages + 1):
        if page > 1:
            time.sleep(delay)
        try:
            data = json.loads(get(f"{base}/products.json?limit=250&page={page}"))
            batch = data["products"]
        except urllib.error.HTTPError as error:
            error.close()
            raise BadInput(f"the store answered {error.code} for its product feed") from None
        except (urllib.error.URLError, TimeoutError):
            raise BadInput("the store could not be reached") from None
        except (ValueError, KeyError, TypeError):
            raise BadInput("no public Shopify product feed was found at this address") from None
        if not isinstance(batch, list):
            raise BadInput("no public Shopify product feed was found at this address")
        products += batch
        if len(batch) < 250:
            break
    return base, products


def load(path):
    path = Path(path)
    if not path.is_file() or path.stat().st_size > MAX_BYTES:
        raise BadInput("the saved feed is not a regular file of the supported size")
    try:
        data = json.loads(path.read_bytes())
    except ValueError:
        raise BadInput("the saved feed is not valid JSON") from None
    products = data.get("products") if isinstance(data, dict) else data
    if not isinstance(products, list):
        raise BadInput("the saved feed has no list of products")
    return products


def report(name, summary, findings, limit):
    lines = [f"# Pack check: {name}", "",
             f"Read {summary['products']} products and {summary['variants']} variants on {date.today().isoformat()}. "
             f"{summary['multi_pack_products']} products sell one item in more than one pack size.", ""]
    for kind, count in sorted(summary["store_wide"].items(), key=lambda item: ORDER.index(item[0])):
        lines += [f"{count} of those products show the same pattern ({WIDE[kind]}). "
                  "This affects at least half of the comparable products in this sample. "
                  "Confirm whether this is intentional. Individual rows for this pattern are omitted.", ""]
    if summary.get("page_limit_reached"):
        lines += ["The last requested page was full. Further products may be missing from this check.", ""]
    if not findings:
        if not summary["multi_pack_products"]:
            lines += ["No eligible pack sizes to compare. Check pack labels and availability."]
        elif summary["store_wide"]:
            lines += ["No additional product-level rows to check beyond the store-wide patterns above."]
        else:
            lines += ["No pack size disagreed with a smaller one on price, weight or SKU."]
    else:
        lines += [f"## {len(findings)} row{'s' if len(findings) != 1 else ''} to check", ""]
        for number, finding in enumerate(findings[:limit], 1):
            where = f" <{finding['link']}>" if finding["link"] else ""
            lines.append(f"{number}. **{finding['product']}**: {finding['text']}{where}")
            if "promotion" in finding:
                check = finding["promotion"]
                lines.append("   " + check["reason"])
        if len(findings) > limit:
            lines += ["", f"{len(findings) - limit} more rows. Use --json to save all individual findings."]
    if any("promotion" in f for f in findings):
        lines += ["", "Compare-at prices are references only. Verify selectable options and actual cart prices. "
                  "A pair that clears cannot establish that an entire product is correct."]
    lines += ["", "Prices use the feed currency, shown with a $ symbol. Check the currency, actual case contents "
              "and checkout terms against the approved item record. Shipping charges are not calculated."]
    return "\n".join(lines) + "\n"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("store", nargs="?", help="store address, for example example-store.com")
    parser.add_argument("--file", help="read a saved products.json instead of the network")
    parser.add_argument("--pages", type=int, default=8, help="feed pages of 250 products to read (default 8)")
    parser.add_argument("--delay", type=float, default=1.5, help="seconds between feed pages (default 1.5)")
    parser.add_argument("--limit", type=int, default=25, help="rows to print (default 25)")
    parser.add_argument("--json", dest="out", help="also write every row to this JSON file")
    parser.add_argument("--check-promotions", action="store_true",
                        help="recheck each reported price pair using Shopify compare-at prices")
    args = parser.parse_args(argv)
    try:
        if bool(args.store) == bool(args.file):
            raise BadInput("give either a store address or --file")
        if not 1 <= args.pages <= MAX_PAGES or not math.isfinite(args.delay) or args.delay < 1 or args.limit < 1:
            raise BadInput(f"use 1 to {MAX_PAGES} pages, a delay of at least 1 second and a limit of at least 1")
        if args.file:
            if args.out and Path(args.out).resolve() == Path(args.file).resolve():
                raise BadInput("choose a JSON output path different from the saved feed")
            base, name, products = "", Path(args.file).name, load(args.file)
        else:
            base, products = fetch(args.store, args.pages, args.delay)
            name = base[len("https://"):]
        summary, findings = review(products, base, check_promotions=args.check_promotions)
        if not args.file and len(products) == args.pages * 250:
            summary["page_limit_reached"] = True
        if args.out:
            target = Path(args.out)
            if args.file and target.exists() and target.samefile(args.file):
                raise BadInput("choose a JSON output path different from the saved feed")
            target.write_text(json.dumps({"store": name, "summary": summary, "findings": findings}, indent=2) + "\n",
                              encoding="utf-8")
    except (BadInput, OSError, InvalidOperation) as error:
        print(f"storefront_pack_check: {error}", file=sys.stderr)
        return 2
    sys.stdout.write(report(name, summary, findings, args.limit))
    return 1 if findings or summary["store_wide"] else 0


if __name__ == "__main__":
    sys.exit(main())
