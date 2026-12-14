# The order still shows 44 pieces and $149. What changed?

Two carton sizes traded places in this fictional order. A total-only check would let the order through. Match the rows by the original line ID to find which product is short.

| SKU | [Test cart](cart.csv) | [First order](order.csv) | Line total on both | Finding |
| --- | ---: | ---: | ---: | --- |
| 00017 | 2 × 12 | 2 × 1 | $96 | 22 missing |
| 00421 | 2 × 1 | 2 × 12 | $8 | 22 extra |
| 00168 | 3 × 6 | 18 × 1 | $45 | Same 18 pieces |

[Try the first line in your browser](https://hunterworkflowconsulting.com/?utm_source=github&utm_medium=example&utm_campaign=cart_order#cart-check). Enter 2, 12 and 96 for the cart and 2, 1 and 96 for the order. The calculator works on your device. You can save the comparison or request a catalog review there.

[Check the whole cart in your browser](https://hunterworkflowconsulting.com/cart-order-comparison?utm_source=github&utm_medium=example&utm_campaign=cart_order) or use the files below to try the same comparison locally.

## Check the whole sample locally

From the repository root with Python 3.8 or later, run each command separately. The first intentionally exits 1. The second checks the [corrected order](corrected.csv) against the **original cart**.

```sh
python3 cart_order.py examples/cart-order/cart.csv examples/cart-order/order.csv
python3 cart_order.py examples/cart-order/cart.csv examples/cart-order/order.csv examples/cart-order/corrected.csv
```

The [script](../../cart_order.py) uses the Python standard library and makes no network requests. Its JSON report uses CSV record numbers, with the header as record 1. A negative difference means the order is short. A positive difference means the order has more. Amounts in the report are integer cents. An unmatched SKU gets its own finding because the quantities may refer to different products.

| Exit | Meaning | Review |
| --- | --- | --- |
| 0 | No differences in the tested identities, pieces or cents | Confirm any equivalent pack changes against the agreed units. |
| 1 | Different SKU, piece count, amount, missing or extra line | Find the records, check the export mapping and compare the correction again. |
| 2 | Invalid or incompatible input | Check the header, reference, line IDs and values. |

The correction expresses the first product as 24 individual pieces. Both lines with a different pack and the same pieces and cents appear under `equivalent_pack_changes`. A zero exit does not establish that a customer accepted a different package, that a price was approved or that the order is ready to ship.

## Review the order without sharing line details

Run these commands separately to save a Markdown brief for each version. The first exits 1 because two lines need review. The second exits 0.

```sh
python3 cart_order.py --brief examples/cart-order/cart.csv examples/cart-order/order.csv > first-review.md
python3 cart_order.py --brief examples/cart-order/cart.csv examples/cart-order/order.csv examples/cart-order/corrected.csv > recheck.md
```

The first brief explains why the total piece count still matches. Check the selling unit and pieces per unit on both lines. The second brief shows that the correction cleared both lines. Two pack conversions still need a person to confirm the packaging. If a line is missing, added or mapped to a different product, resolve its identity before relying on totals.

Only a brief with open differences offers a link to ask HWC to scope a cart-to-ERP mapping review. Opening it loads an editable Jotform draft with fixed text. The link contains no counts, file names, identifiers, amounts or findings. Leave out customer and order details. Confirm the scope, timing, price and secure file route before sending files.

The brief itself contains counts and types of differences. Keep it private if those are sensitive. The command makes no network requests. Omit `--brief` for local record numbers, or use `--summary-only` for the same counts-only JSON as the Action.

## Use the GitHub Action

To reproduce this example, check out this repository on an Ubuntu runner with Python 3 and use the local step below. For another repository, replace `./` with `hunterrosskonopasek-crypto/catalog-change-review@COMMIT_SHA`, using the full SHA of a reviewed revision with cart-order support. Point the paths at private test exports in the runner workspace. The default mode is `catalog`. Choose `cart-order` for a single cart and use the fixed header below. Omit all catalog column options.

```yaml
- name: Recheck the corrected order against the cart
  uses: ./
  with:
    review-mode: cart-order
    before: examples/cart-order/cart.csv
    after: examples/cart-order/order.csv
    corrected: examples/cart-order/corrected.csv
```

Without `corrected`, the first order has two open lines and the step fails. With `corrected`, both order files are checked against the original cart. The latest complete export determines the exit status. An invalid file at any stage stops the comparison.

**Want the next steps in the workflow run?** Change `review-mode` to `cart-brief` on a revision that includes this mode. The job summary shows what to check and when opposite differences cancel out. Remove `corrected` in the example to see the two open lines and the optional HWC scope link. Restore it to see both lines clear. No request is sent by the Action. People who can view the summary can see counts and types of differences.

Both modes print counts only in the job log. The original `cart-order` mode omits the job summary and links. The corrected sample produces the following report.

```json
{
  "cart_lines": 3,
  "order_lines": 3,
  "initial_findings": 2,
  "open_findings": 0,
  "cleared": 2,
  "new": 0,
  "equivalent_pack_changes": 2
}
```

Each affected line ID counts once, even if both pieces and cents changed. `cleared` and `new` track line IDs leaving or joining the review list. A different issue on an already open line keeps it open. Equivalent pack changes count separately for the latest file. To see which records to review, run the local command without `--summary-only`.

## Prepare a private comparison

Use one synthetic or authorized test cart and two complete UTF-8 CSVs, with an optional third for a correction. Use a separate file for each export with exactly this header. Keep private files out of the repository and public logs.

```csv
cart_id,line_id,sku,units,pieces_per_unit,line_usd
TEST7,01,00017,2,12,96.00
```

- Use the same cart reference in all files and a stable, unique line ID within each file. Keep leading zeros. Reordering is fine. Repeating a SKU on distinct lines is fine. If an export splits a line, reconcile the split first.
- Use 1–25 data records and at most 64 KiB per file. Each identifier is case sensitive, 1–128 printable characters, with no surrounding whitespace.
- Enter positive whole quantities and pieces per unit, each up to six digits. Enter the USD line total after discounts and before freight and tax, with up to eight whole digits and up to two decimals. Omit currency symbols, grouping commas, returns and fractional quantities.
- Check item identity and the agreed selling unit separately. [Microsoft’s item unit guidance](https://learn.microsoft.com/en-gb/dynamics365/business-central/inventory-how-setup-units-of-measure) explains how alternate units relate to base quantities. [Celigo’s Shopify B2B implementation guide](https://docs.celigo.com/hc/en-us/articles/51212488589979-Shopify-B2B-NetSuite-implementation-guide) describes mapping variants to ERP items. The sample uses its own columns and makes no connection to either system.

For a repeatable local test, run `python3 -m unittest -v test_cart_order`. The packaged Action tests run on Linux with Bash.
