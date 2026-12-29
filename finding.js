/* One product comparison, built on-device. No persistence or network operations. */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./packcheck'));
  else root.PackFinding = factory(root.PackCheck);
})(typeof self !== 'undefined' ? self : this, function(P) {
  'use strict';
  const statuses = ['Not checked', 'Both options matched the cart', 'Cart differed from the listing',
    'Could not select both options', 'Quantity or promotion needs review'];
  const labels = {CSV:'Product export', example:'Fictional example', 'public feed':'Public product feed',
    'partial feed':'Partial public feed'};
  // Prevent labels from inserting lines or masking the beginning of a field.
  function plain(value) {
    return String(value == null ? '' : value).replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ').trim();
  }
  function build(item, issue, capture, group, choice, identifiers) {
    if (!Object.hasOwn(labels, capture.kind) || !Number.isInteger(choice) || !statuses[choice] ||
        !['check','pattern','hold'].includes(group)) throw Error('Choose a valid source and review state.');
    const demo = capture.kind === 'example';
    const price = P.PRICE_KINDS.includes(issue.kind);
    const sku = issue.kind === 'same_sku';
    const count = group === 'hold' || issue.kind === 'count_review';
    const category = count ? 'Pack count' : price ? 'Pack price' : sku ? 'Shared SKU' : 'Shipping weight';
    const next = count ? 'Ask the supplier to verify the count and unit of sale before comparing prices.' :
      sku ? 'Confirm which code the warehouse receives for each pack.' :
      !price ? 'Check the packed weight and shipping rule for each option.' :
      'Check the approved price sheet, active promotions, quantity rules and cart before making a change.';
    const sides = issue.sides || [issue.small, issue.big];
    const lines = [demo ? 'FICTIONAL EXAMPLE · ' + category : 'Review requested · ' + category,
      labels[capture.kind] + ' · Read on this device ' + capture.time,
      group === 'hold' ? 'On hold · Quantity unverified' : group === 'pattern' ?
        'Set aside · Repeated pattern, possibly intentional' : 'Flagged for review',
      'Cart check reported by reviewer · ' + (demo ? 'Example only' : statuses[choice])];
    if (identifiers) {
      lines.push('', 'Product · ' + plain(item.product));
      if (item.variantGroup) lines.push('Options · ' + plain(item.variantGroup));
      if (item.url && capture.kind.endsWith('feed')) lines.push('Listing · ' + plain(item.url));
      else if (item.handle) lines.push('Handle · ' + plain(item.handle));
      lines.push(plain(issue.text));
      sides.forEach((side,i) => {
        const [code,status,id,idStatus] = capture.read(side);
        const parts = [plain(side.label) || 'Option ' + (i+1)];
        if (!count && Number.isSafeInteger(side.qty)) parts.push(side.qty + (side.qty === 1 ? ' unit' : ' units'));
        if (Number.isSafeInteger(side.price)) parts.push((side.price/100).toFixed(2) + ' in store currency');
        if (!price && !sku && !count) parts.push(side.grams > 0 ? side.grams + ' g' : 'Weight unavailable');
        if (side.compareAt) parts.push('Compare-at ' + (side.compareAt/100).toFixed(2));
        parts.push('SKU ' + (plain(code) || '—') + ' (' + status + ')');
        if (id) parts.push('Variant ' + id + ' (' + idStatus + ')');
        if (side.sourceRow) parts.push('CSV row ' + side.sourceRow);
        lines.push('• ' + parts.join(' · '));
      });
      if (issue.basket && price && !count) {
        const b = issue.basket;
        lines.push('For ' + b.units + ' units at listed prices · ' + b.smallCount + ' smaller packs total ' +
          (b.smallTotal/100).toFixed(2) + ' vs ' + b.bigCount + ' larger packs total ' +
          (b.bigTotal/100).toFixed(2) + ' in store currency.');
      }
    } else lines.push('', 'Product details withheld. Please request them through a secure channel if needed.');
    if (price && !count) lines.push(P.priceScreen(issue).reason);
    lines.push('', next, 'A listing alone does not establish an error, an order or a loss.');
    if (!demo) lines.push('Please advise on the next check and confirm any cost before starting work.');
    const text = lines.join('\n');
    const draft = 'mailto:hunter@hunterworkflowconsulting.com?subject=' +
      encodeURIComponent('Shopify review request - ' + category) + '&body=' + encodeURIComponent(text);
    return { text, draft:demo || draft.length > 1900 ? '' : draft, demo };
  }
  return {build, statuses};
});
