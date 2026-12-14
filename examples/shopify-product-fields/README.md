# Does a product page show the right piece?

[Compare the four rendered examples](https://hunterworkflowconsulting.com/shopify-product-fields). In this fictional pottery catalog, a vessel and a cup share one product template. The cup has no recorded weight. It must never inherit the vessel’s weight or note.

| Product | Change | What to check |
| --- | --- | --- |
| 001 | Original vessel | Height stays in millimetres and width in centimetres. |
| 002 | Add a cup with only material and height | The template shows those two details alone. |
| 001 | Correct 312 g to 318 g and clear the note | The old weight disappears and the note label disappears with it. |
| 003 | Add a tile without details | The snippet omits the description list. |

## Rehearse changes

[The sample snippet](piece-details.liquid) reads product metafields in the `piece` namespace. Its keys are `material` (single-line text), `note` (multi-line text), `mass` (weight), `height` and `width` (dimensions). See Shopify’s [metafield reference](https://shopify.dev/docs/api/liquid/objects/metafield) and [measurement reference](https://shopify.dev/docs/api/liquid/objects/measurement).

Use one individually listed product per piece. If the measurements vary by variant, this example cannot safely choose the right fields. Do not use descriptive mass to set shipping weight.

1. Confirm the merchant’s actual field names, types and units. Reconcile existing values against the approved source. Hold conflicting or missing required values.
2. In an authorized development store, match the field definitions and preview the snippet in an unpublished product template. Check that your theme does not also print the old text elsewhere.
3. Add, edit and clear the test values. Check both product pages on desktop and mobile after each save. A hidden field can mean missing data or an unexpected type. Verify the saved value before approving the page.

## Reproduce locally

The [recorded inputs and output](fixtures.json) use fictional data and LiquidJS. Run these commands from this example directory in a clean copy with Node.js and npm.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node render.cjs
```

The script runs 19 checks and rewrites `fixtures.json` and `sample.html`. Open the HTML locally. The example makes no store connection. Shopify theme behavior still requires a separate preview. These optional dependencies stay in the example directory. The catalog comparison CLI continues to use the Python standard library.

