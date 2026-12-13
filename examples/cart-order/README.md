# The order still shows 44 pieces and $149. What changed?

Two carton sizes traded places in this fictional order. A total-only check would let the order through. Match the rows by the original line ID to find which product is short.

| SKU | [Test cart](cart.csv) | [First order](order.csv) | Line total on both | Finding |
| --- | ---: | ---: | ---: | --- |
| 00017 | 2 × 12 | 2 × 1 | $96 | 22 missing |
| 00421 | 2 × 1 | 2 × 12 | $8 | 22 extra |
| 00168 | 3 × 6 | 18 × 1 | $45 | Same 18 pieces |

[Try the first line in your browser](https://hunterworkflowconsulting.com/?utm_source=github&utm_medium=example&utm_campaign=cart_order#cart-check). Enter 2, 12 and 96 for the cart and 2, 1 and 96 for the order. The calculator works on your device. You can save the comparison or request a catalog review there.

## Check the whole sample locally

From the repository root with Python 3.8 or later, run each command separately. The first intentionally exits 1. The second checks the [corrected order](corrected.csv) against the **original cart**.

```sh
python3 cart_order.py examples/cart-order/cart.csv examples/cart-order/order.csv
python3 cart_order.py examples/cart-order/cart.csv examples/cart-order/corrected.csv
```

The [script](../../cart_order.py) uses the Python standard library and makes no network requests. Its JSON report uses CSV record numbers, with the header as record 1. A negative difference means the order is short. A positive difference means the order has more. Amounts in the report are integer cents. An unmatched SKU gets its own finding because the quantities may refer to different products.

| Exit | Meaning | Review |
| --- | --- | --- |
| 0 | No differences in the tested identities, pieces or cents | Confirm any equivalent pack changes against the agreed units. |
| 1 | Different SKU, piece count, amount, missing or extra line | Find the records, check the export mapping and compare the correction again. |
| 2 | Invalid or incompatible input | Check the header, reference, line IDs and values. |

The correction expresses the first product as 24 individual pieces. Both lines with a different pack and the same pieces and cents appear under `equivalent_pack_changes`. A zero exit does not establish that a customer accepted a different package, that a price was approved or that the order is ready to ship.

## Prepare a private comparison

Use one synthetic or authorized test cart, two complete UTF-8 CSVs and exactly this header. Keep private files out of the repository and public logs.

```csv
cart_id,line_id,sku,units,pieces_per_unit,line_usd
TEST7,01,00017,2,12,96.00
```

- Use the same cart reference in both files and a stable, unique line ID within each file. Keep leading zeros. Reordering is fine. Repeating a SKU on distinct lines is fine. If an export splits a line, reconcile the split first.
- Use 1–25 data records and at most 64 KiB per file. Each identifier is case sensitive, 1–128 printable characters, with no surrounding whitespace.
- Enter positive whole quantities and pieces per unit, each up to six digits. Enter the USD line total after discounts and before freight and tax, with up to eight whole digits and up to two decimals. Omit currency symbols, grouping commas, returns and fractional quantities.
- Check item identity and the agreed selling unit separately. [Microsoft’s item unit guidance](https://learn.microsoft.com/en-gb/dynamics365/business-central/inventory-how-setup-units-of-measure) explains how alternate units relate to base quantities. [Celigo’s Shopify B2B implementation guide](https://docs.celigo.com/hc/en-us/articles/51212488589979-Shopify-B2B-NetSuite-implementation-guide) describes mapping variants to ERP items. The sample uses its own columns and makes no connection to either system.

For a repeatable local test, run `python3 -m unittest -v test_cart_order`. This is a separate command from the catalog and warehouse Action.
