/* The brief is shared outside the review team. Build it from counts only.
   Never serialize the report, DOM, source filename, store URL or issue text. */
(function (root) {
  'use strict';
  const site = 'https://hunterworkflowconsulting.com/';
  const sample = site + 'case-of-12-review.pdf';
  const pack = site + 'sku-uom-erp-data-pack?utm_source=pack-check&utm_medium=brief&utm_campaign=supplier_import';
  const form = 'https://form.jotform.com/263065301224041?whatIs=Catalog&q4_textarea2=';
  function count(n) {
    if (!Number.isSafeInteger(n) || n < 0) throw new TypeError('Expected a record count.');
    return n.toLocaleString('en-US');
  }
  function build({products, variants, flagged, held, hits, shared, weights, prices, cleared,
                  persists, unresolved, skipped, patterns, example, partial, feed, revised,
                  compareAtEdits, compareAtGap}) {
    const source = example ? 'Fictional example' : partial ? 'Partial store feed' :
      feed ? 'Public store feed' : revised ? 'Revised export' : 'Original export';
    const scope = source + ' · ' + count(products) + (products === 1 ? ' product' : ' products') +
      ' · ' + count(variants) + (variants === 1 ? ' variant' : ' variants');
    const actions = [];
    function add(n, label, owner, check) {
      if (n) actions.push({number:count(n), label, owner, check});
    }
    add(held, 'Pack counts on hold', 'Purchasing', 'Ask the supplier how many individual pieces ship under the order code. Resolve the label before comparing prices.');
    add(hits, 'SKUs at different prices across listings', 'Catalog', 'Confirm that both listings sell the same unit on the same terms. Check which listings are active.');
    add(shared, 'Shared SKU warnings', 'Warehouse', 'Verify how the order system tells a case from a single piece.');
    add(compareAtEdits, 'Compare-at price edits', 'Pricing', 'Match each change to the approved promotion sheet and check the live price label for that option.');
    add(persists, 'Products still flagged at reference prices', 'Pricing', 'Compare the approved price sheet with a selectable cart quantity. Check minimums and tiers.');
    add(unresolved, 'Products without a conclusive price comparison', 'Pricing', 'Look up the regular price and quantity terms for each option.');
    add(cleared, 'Products whose price warnings clear at reference prices', 'Merchandising', 'Check promotion dates and compare-at amounts before making a permanent change.');
    add(prices, 'Listed price warnings', 'Pricing', 'Compare equal quantities in the cart. Confirm promotions, quantity limits and price basis.');
    add(weights, 'Shipping weight warnings', 'Fulfillment', 'Weigh a packed order and compare it with the shipping rule before estimating freight.');
    add(patterns, 'Common patterns set aside', 'Operations', 'Confirm whether the repeated pricing, SKU or shipping rule is intentional.');
    const limits = [
      partial ? 'Only part of the store was read. Check a complete export before deciding.' : '',
      revised ? 'Price edits compare matched rows. Other checks cover the revised file. Review removed and renamed rows separately.' : '',
      compareAtGap ? 'Only one file has compare-at prices. Export that column in both files to check changes.' : '',
      'Confirm scope by source row. Each pack or price row counts separately, even for a repeated SKU.',
      feed ? 'Verify that a shopper can select and buy each option at the stated price.' : '',
      skipped ? 'Variants skipped in the cross-listing SKU check: ' + count(skipped) + '.' : '',
      'Products flagged for pack issues: ' + count(flagged) + '. Counts can overlap. Verify findings against source records before editing.'
    ].filter(Boolean).join(' ');
    const quote = !example && (partial || variants > 500);
    const request = quote ? 'Please quote the scope and timing for a Shopify catalog review.' :
      'Please confirm availability for the $750 catalog audit of one product family, up to 500 source rows.';
    const body = ['I used the free Shopify pack check.', request];
    if (!example) {
      body.push(scope + '.', 'Products flagged for pack issues: ' + count(flagged) + '.');
      for (const action of actions) body.push(action.label + ': ' + action.number);
    }
    body.push('Product family and source row count:', 'Billing state and requested decision date:',
      'Please confirm the secure file handoff before I share data.');
    const message = body.join('\n');
    return {source, scope, actions, limits, quote, message,
      cta:quote ? 'Request a custom quote' : 'Request the $750 audit',
      href:form + encodeURIComponent(message)};
  }
  function escape(value) {
    return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function file(brief) {
    const rows = brief.actions.map(a => '<tr><th scope="row">' + escape(a.label) +
      '</th><td>' + a.number + '</td><td><strong>' + a.owner + '</strong> · ' + escape(a.check) + '</td></tr>').join('');
    return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Catalog review · ${brief.source}</title>
<style>
body{max-width:48rem;margin:4vw auto;padding:1rem;color:#163c31;font:16px/1.45 Arial,sans-serif}
header{letter-spacing:.12em;font-size:.8em;font-weight:bold;border-top:5px solid;padding-top:1rem}
h1,h2{font:normal 2.25em/1.05 Georgia,serif;margin:.65em 0 .3em}
h2{font-size:1.5em}p{margin:.6rem 0}table{width:100%;border-collapse:collapse;margin:1.25rem 0}
td,th{text-align:left;padding:.65em .5em;border-bottom:1px solid #bdcabe;vertical-align:top}
thead{background:#e9eddf}tbody th{width:28%}td:nth-child(2){font-size:1.2em;color:#8e381e}
tr,footer{break-inside:avoid}footer{border-top:2px solid;margin-top:1rem}
a{color:#8e381e;font-weight:bold}small{display:block;margin-top:.6rem}
@media(max-width:32rem){body{font-size:14px}table,tbody,td,th,tr{display:block}thead{display:none}td,th{border:0;padding:.2em 0}tbody th{width:auto}tr{border-bottom:1px solid;padding:.7rem 0}}
@media print{body{font-size:10pt;margin:0;padding:0}td,th{padding:.4em}a{color:inherit}}
</style><body><header>HUNTER &amp; CO. / CATALOG REVIEW</header>
<h1>Before the next import</h1><p><strong>${brief.scope}</strong></p>
${rows ? '<table><thead><tr><th>Review item</th><th>Count</th><th>Who can verify it</th></tr></thead><tbody>'+rows+'</tbody></table>' :
'<p>No review items surfaced in these checks. Verify coverage and compare a sample with the supplier sheet.</p>'}
<p>${escape(brief.limits)}</p>
<footer><h2>Need source evidence?</h2>
<p>Hunter &amp; Co. checks one product family against your approved records. The $750 audit covers up to 500 source rows and includes an editable findings file and five worked examples. Each pack or price row counts separately.</p>
<p><a href="${escape(brief.href)}">${brief.cta}</a> · <a href="${sample}">See five sample findings (PDF)</a></p>
<small>Opening the inquiry sends ${brief.source === 'Fictional example' ? 'a blank scope request without example data' : 'the counts and issue types'} to Jotform. You decide whether to submit. Confirm scope and availability before payment.</small>
<p>Preparing a supplier price list for ERP import? <a href="${escape(pack)}">View the $299 offline CSV validator</a> for one business. Requires Python 3.9 or later. The validator is included with <a href="${site}supplier-bid-comparison">Catalog Check Pro ($149/month)</a>. Use the supplier template for recurring comparisons.</p></footer></body></html>`;
  }
  const api = {build, file};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CatalogBrief = api;
})(globalThis);
