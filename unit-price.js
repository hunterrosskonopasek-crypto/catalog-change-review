/* A separate comparison for one USD price list with several selling units per SKU. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.UnitPrice = make();
})(typeof self === 'undefined' ? this : self, function () {
  'use strict';
  const columns = ['sku', 'selling_unit', 'base_unit', 'base_units_per_selling_unit', 'price_usd_per_selling_unit'];
  function locate(table) {
    const headers = table.headers.map(s => s.trim().toLowerCase().replace(/[ -]+/g, '_'));
    const positions = columns.map(name => headers.indexOf(name));
    if (positions.includes(-1)) return null;
    if (columns.some((name,i) => positions[i] !== headers.lastIndexOf(name))) return {hold:'ambiguous'};
    return {positions, currencies:headers.flatMap((h,i) => /^(?:currency|currency_code|price_currency)$/.test(h) ? [i] : [])};
  }
  function read(table, mapping) {
    const pairs = new Map(), prices = new Map();
    for (const row of table.records) {
      const [sku, unit, base, count, price] = mapping.positions.map(i => row.cells[i]);
      if (mapping.currencies.some(i => row.cells[i].trim().toUpperCase() !== 'USD')) return {hold:'currency'};
      if ([sku,unit,base].some(s => !s || s !== s.trim() || /[\u0000-\u001f\u007f]/.test(s) || s.length > 200)) return {hold:'labels'};
      if (!/^[1-9]\d{0,11}$/.test(count) || !/^\d{1,12}(?:\.\d{1,2})?$/.test(price)) return {hold:'numbers'};
      const key = JSON.stringify([sku,unit]);
      if (pairs.has(key)) return {hold:'duplicate'};
      const [dollars, fraction=''] = price.split('.');
      const cents = BigInt(dollars + fraction.padEnd(2, '0'));
      const priceKey = JSON.stringify([sku, base, String(cents)]);
      const item = {sku, unit, base, count, cents, number:row.row};
      pairs.set(key, item);
      // Only a unique old price can point to one particular other unit.
      prices.set(priceKey, prices.has(priceKey) ? null : item);
    }
    return {pairs, prices};
  }
  function check(oldTable, newTable) {
    const left = locate(oldTable), right = locate(newTable);
    if (!left && !right) return null;
    if (!left || !right) return {hold:'headers'};
    if (left.hold || right.hold) return {hold:'ambiguous'};
    const a = read(oldTable, left), b = read(newTable, right);
    if (a.hold || b.hold) return {hold:a.hold || b.hold};
    if (a.pairs.size !== b.pairs.size) return {hold:'keys'};
    const out = {paired:a.pairs.size, changed:0, matches:0, examples:[], scaleFlags:0, scaleExamples:[]};
    for (const [key, before] of a.pairs) {
      const after = b.pairs.get(key);
      if (!after) return {hold:'keys'};
      if (before.base !== after.base || before.count !== after.count) return {hold:'pack'};
      if (before.cents === after.cents) continue;
      out.changed++;
      // A price that becomes zero or changes by an exact power of ten can
      // be intentional. Surface it for review without claiming a data error.
      let scale = null;
      if (before.cents > 0n && after.cents === 0n) scale = 'zero';
      else if (before.cents > 0n && after.cents > 0n) {
        for (const factor of [10n, 100n, 1000n]) {
          if (after.cents === before.cents * factor) { scale = '×' + factor; break; }
          if (before.cents === after.cents * factor) { scale = '÷' + factor; break; }
        }
      }
      if (scale) {
        out.scaleFlags++;
        if (out.scaleExamples.length < 6) out.scaleExamples.push({before,after,scale});
      }
      const other = a.prices.get(JSON.stringify([before.sku,before.base,String(after.cents)]));
      if (other && other.count !== before.count) {
        out.matches++;
        if (out.examples.length < 6) out.examples.push({before,after,other,delta:after.cents-before.cents});
      }
    }
    return out;
  }
  function money(n) {
    const abs = n < 0n ? -n : n;
    return (n < 0n ? '−' : '') + '$' + (abs / 100n).toLocaleString('en-US') + '.' + String(abs % 100n).padStart(2,'0');
  }
  return {columns, check, money};
});
