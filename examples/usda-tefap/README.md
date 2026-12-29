# Which fruit catalog rows need a decision?

**You have 33 alerts before tonight’s import. Which one goes to purchasing?** Try the three lines below with a colleague. Each of you can make a decision before opening the answer. The exercise uses two public USDA fruit lists. The release decision is a practice scenario.

| Material | FY2026 pack | FY2027 pack | What would you do? |
| --- | --- | --- | --- |
| 110561 | 12/3 lb bag | 12/3-pound bag | Change the receiving quantity or leave it alone? |
| 100283 | 34-39 lb case | 34–39-pound case | Keep a range or assign a fixed weight? |
| 100523 | 40 lb case | No row | Remove the product or request evidence? |

<details>
<summary>Compare decisions and copy a handoff for purchasing</summary>

**110561** still describes twelve 3-pound bags. Leave the quantity alone. **100283** retains both endpoints. A fixed weight could distort the inventory value. **100523** needs a buyer decision. Hold any removal until purchasing checks the current ordering system.

> Purchasing, please verify whether material 100523 can still be ordered. It appears in the FY2026 fruit list and is missing from the FY2027 extract. Please return the current status and a dated source before we change the item record.

**Cross-check your rule.** Material 110470 also starts with 12, but its bags weigh 2.5 pounds. Swapping those packs would turn 36 pounds into 30. A check that reads only the first number would miss six pounds per case.

</details>

[Open the 33-row decision file](fruit-review.csv) to sort by `review_action` and see both source values. The comparison preserves the original text. It makes no changes to an ordering system.

**What if both packs are still on the shelf?** [Try the free two-lot exercise](https://hunterworkflowconsulting.com/catalog-release-rehearsal?utm_source=github&utm_medium=example&utm_campaign=fruit_handoff). Decide how to handle a fictional supplier’s switch from six to eight units per case. You can also preview Hunter & Co.’s optional $1,000 kit for one internal team of up to 12 people.

## What the full comparison found

A distributor updating its reference data may see a long list of edits when a publisher changes how it writes units. We ran Catalog Change Review 1.0.0 on the complete fruit sections of USDA's fiscal 2026 and 2027 TEFAP Foods Available lists, joining on the USDA WBSCM material identifier.

| Check | Result | Reviewer's disposition |
| --- | --- | --- |
| Source pack field, exact text | All 32 continuing fruit identifiers were flagged. | Inspect a representative difference. Empire apples changed from “40 lb case” to “40-pound case.” |
| Pack field after standardizing written pounds, ounces, and dash variants | All 32 continuing identifiers agreed. | Keep the pack values. Quantities, ranges and container types were retained. |
| Roster membership | The 2026 list had 33 fruit identifiers and the 2027 list had 32. Material 100523, Braeburn apples, appeared only in the older list. | Review the current ordering system before changing availability. A change in the annual list does not establish discontinuation. |

## Reproduce the comparison

From the repository root, run each command with the two included extracts. The first uses the original pack text. The second uses the comparable pack field supplied alongside it.

```sh
python3 review.py examples/usda-tefap/fy26-fruit.csv examples/usda-tefap/fy27-fruit.csv --key wbscm_id --field source_pack
python3 review.py examples/usda-tefap/fy26-fruit.csv examples/usda-tefap/fy27-fruit.csv --key wbscm_id --field comparable_pack
```

The CSVs preserve source order. The comparable field changes a number followed by a space or hyphen and “ounce” or “oz” to a number followed by “ oz”, with the same rule for “pound” and “lb”. It also uses a standard dash character in numeric ranges and standardizes whitespace and case. No conversion of numeric values or selling units was performed.

USDA published the FY2026 table in August 2025. The 2026 pack data here were transcribed from the search-indexed original USDA PDF. Its former direct download returned a missing-page response on November 20, 2026. The May 2026 government notice independently lists the 33 fruit entries, including Braeburn apples. FY2027 rows came from the corresponding USDA table retrieved on November 20, 2026. These are public reference data. USDA has not commissioned or endorsed this exercise.

[USDA FY2026 official food list](https://www.fna.usda.gov/tefap/fr-051926) · [FY2026 PDF source address](https://fns-prod.azureedge.us/sites/default/files/resource-files/tefap-fal-fy26.pdf) · [USDA FY2027 food list](https://www.fna.usda.gov/tefap/foods-available)
