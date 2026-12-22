# Which open lines need a second look?

A warehouse receives five lines from a fictional store. The store has used `007` for both a brush and a floor scrubber. The blue brush is `7`. Dropping the zeros would mix up a third product.

| Order file record | SKU | Quantity | Check before picking |
| --- | --- | ---: | --- |
| 2 | `007` | 1 | Two variants match. Check the original selection. |
| 3 | `7` | 1 | One blue brush matches. |
| 4 | `007` | 2 | Two variants match. Check the original selection. |
| 5 | `KIT-4` | 1 | One refill kit matches. |
| 6 | `007` | 1 | Two variants match. Check the original selection. |

**Three lines need review.** The same spare cap appears twice in the [catalog](catalog.csv), but no [open line](open-lines.csv) asks for a cap. The report flags the duplicate separately. It leaves unrelated lines alone.

## Run both passes

From the repository root, run the [local checker](../../sku_routing.py) with Python 3.8 or later. It reads two files and writes a JSON report to standard output.

```sh
python3 sku_routing.py examples/sku-routing/catalog.csv examples/sku-routing/open-lines.csv
```

The first pass exits 1. In this example the team verifies the first line against the original order and confirms the floor scrubber. The other two ambiguous lines requested green brushes. The team assigns a separate code to the scrubber, checks the original variant on every affected line, and removes the extra cap row after confirming it was a duplicate.

```sh
python3 sku_routing.py examples/sku-routing/catalog-reviewed.csv examples/sku-routing/lines-reviewed.csv
```

The [reviewed catalog](catalog-reviewed.csv) and [reviewed lines](lines-reviewed.csv) produce five unique matches and zero holds. Changing just the catalog would also make every key unique while sending a brush to the customer who ordered a scrubber. Always verify the original variant before changing an open order.

## Use your own files privately

1. Export one store and one fulfillment scope at a time. Keep a local copy of the source row mapping. Save two UTF-8 CSVs with these exact headers in order. Omit names, addresses, order numbers, notes and all other columns.
2. In `sku,variant_ref`, put each sellable catalog row and its stable variant identifier. In `sku,quantity`, put one open line per record and a positive whole quantity in its own selling unit. Use 1 to 18 digits with no sign or leading zeros for quantity. Keep identifiers as text, including zeros, spaces and case.
3. Run the first command with your two file paths. Read `holds` against the line file and `catalog_flags` against the catalog. The header counts as record 1. A quoted field spanning multiple lines is still one record. Recheck missing codes, whitespace and repeated rows against the source.
4. Exit 0 means each supplied line has one exact match. Check any remaining catalog flags separately. Exit 1 indicates held lines. Exit 2 means the inputs need correction. The checker cannot validate which item was actually ordered, inventory, pack size or prices. It never changes a store or releases an order.

[Check public listings for shared SKUs with different prices](https://hunterrosskonopasek-crypto.github.io/catalog-change-review/). Enter a public store domain and use **Find SKU** to check one exact code in the results. Private exports can contain additional variants or rows with matching prices that a public scan misses.

[Ask Hunter & Co. for a private quote](https://form.jotform.com/263065301224041?whatIs=Catalog&q4_textarea2=Please%20scope%20a%20catalog%20review%20for%20SKUs%20that%20identify%20more%20than%20one%20variant.%20I%20need%20a%20crosswalk%20my%20team%20can%20verify%20before%20fulfillment.%20Please%20confirm%20the%20scope%2C%20price%2C%20timing%20and%20secure%20file%20route%20first.%0AGitHub%20SKU%20routing%20check.) for a catalog crosswalk. The link opens a draft request. Keep the order files on your machine.
