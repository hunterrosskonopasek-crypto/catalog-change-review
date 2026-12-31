# Did the supplier measure the item or its carton?

**[Download the free Excel workbook](https://github.com/hunterrosskonopasek-crypto/catalog-change-review/raw/refs/heads/main/examples/sku-evidence/SKU-evidence-check.xlsx)** · [See the two source files](#a-two-minute-check) · [Ask for help with an import](https://form.jotform.com/263065301224041?whatIs=Import%20check&q4_textarea2=I%20used%20the%20HWC%20SKU%20width%20workbook.%20Please%20help%20me%20check%20which%20product%20measurements%20belong%20in%20my%20import.)

A retailer wants the width of the product on its shelf. A supplier sends a file with separate columns for the packaged and unpackaged widths. Even when the numbers agree, picking the wrong column can put a shipping measurement on the product page.

Use this blank workbook to compare two references for each of up to 20 SKUs. It works locally in Excel without a macro or an upload. Keep supplier documents private.

## A two-minute check

Use these two fictional files. [The specification](item-spec.csv) gives one width. [The vendor feed](vendor-feed.csv) gives two. The first row contains headers in each CSV.

Enter `00731` as text in B11 on **Widths**. Keep the zeros. Fill E11 through J11 from the first row below and K11 through P11 from the second. The last column in each group points to the width in the source file.

| Reference | Scope | Width | Unit | File | Version | Cell |
| --- | --- | ---: | --- | --- | --- | --- |
| A | Item | 24 | in | item-spec.csv | R3 | C2 |
| B | Carton | 24 | in | vendor-feed.csv | R7 | C2 |

**Hold.** The carton and item both say 24 inches. They describe different things. Check the feed headings and the retailer's definition before changing the mapping.

Now use the vendor's *item* width for B. Replace K11 through P11 with the following values.

| Scope | Width | Unit | File | Version | Cell |
| --- | ---: | --- | --- | --- | --- |
| Item | 609.6 | mm | vendor-feed.csv | R7 | E2 |

**Review.** Both item widths now read 609.6 mm. [NIST defines the inch as exactly 25.4 mm](https://www.nist.gov/pml/owm/si-units-length). The workbook compares widths rounded to 0.001 mm. That precision does not establish a retailer's allowed tolerance.

## Use your own records

- Start from a fresh copy. Use one row per SKU, rows 11 through 30. Enter only the SKU and the two sets of source values. Choose Item or Carton and use mm, cm or in. Keep the formula cells intact.
- Use text SKUs and keep leading zeros. The duplicate check ignores case and trims extra spaces. If your system distinguishes those differences, review the original identifiers separately.
- Check **Decision** and **Next step** on every populated row. Resolve missing citations, duplicates, differences and any scope conflict with the source owner. Never relabel a measurement just to clear a hold.
- A reviewer must open both referenced locations, verify the product, variant, orientation and revision, and confirm the destination field. Different locations can still repeat the same mistake. The workbook cannot read those documents or approve an import.

**Need help mapping a supplier file?** [Request an import check](https://form.jotform.com/263065301224041?whatIs=Import%20check&q4_textarea2=I%20used%20the%20HWC%20SKU%20width%20workbook.%20Please%20help%20me%20check%20which%20product%20measurements%20belong%20in%20my%20import.). Describe the destination, number of SKUs and deadline. The request opens a separate, editable form. No workbook data is included. Leave out customer details and private files.

Hunter & Co. Workflow Consulting LLC
