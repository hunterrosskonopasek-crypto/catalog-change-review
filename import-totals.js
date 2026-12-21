(function (root, build) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.ImportTotals = build();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Compare additive quantities in decimal millionths. No Number conversion, rounding or treatment of blanks as zero.
  const scale = 1000000n;
  function units(raw) {
    const s = String(raw).trim();
    if (s.length > 44 || !/^[+-]?\d+(?:\.\d{1,6})?$/.test(s)) return null;
    const split = s.replace(/^[+-]/, '').split('.');
    return (s[0] === '-' ? -1n : 1n) * (BigInt(split[0]) * scale + BigInt((split[1] || '').padEnd(6, '0')));
  }
  function display(value) {
    const abs = value < 0n ? -value : value;
    const f = (abs % scale).toString().padStart(6, '0').replace(/0+$/, '');
    return (value < 0n ? '−' : '') + (abs / scale).toLocaleString('en-US') + (f ? '.' + f : '');
  }
  function fields(a, b, ka, kb) {
    const label = s => s.toLowerCase().trim().replace(/[\s_-]/g, '');
    const allowed = /^(?:qty|quantity|onhand|available|reserved|allocated|(?:qty|quantity)(?:onhand|available|instock|ordered|received|shipped|allocated|reserved)|(?:stock|available|onhand|inventory|reserved|allocated)(?:qty|quantity)|units|unitsonhand|stock|balance|amount|lineamount|extendedcost|extendedamount)$/;
    function byName(headers, key) {
      const map = new Map();
      headers.forEach((name, i) => {
        const normal = label(name);
        if (i !== key && allowed.test(normal)) map.set(normal, map.has(normal) ? null : i);
      });
      return map;
    }
    const left = byName(a.headers, ka), right = byName(b.headers, kb), choices = [];
    for (const [name, i] of left) {
      const j = right.get(name);
      if (Number.isInteger(i) && Number.isInteger(j)) choices.push([i,j]);
    }
    return choices;
  }
  function compare(a,b,ka,kb,ia,ib,result) {
    if (!a.records.length || result.matched !== a.records.length || result.matched !== b.records.length ||
        result.counts.KEY_FORMAT || !result.compared.includes(a.headers[ia])) return {hold:'keys'};
    const right = new Map();
    for (const r of b.records) {
      const raw = r.cells[kb];
      if (!raw || right.has(raw)) return {hold:'keys'};
      right.set(raw,r.cells[ib]);
    }
    let before = 0n, after = 0n, plus = 0n, minus = 0n, up = 0, down = 0;
    const examples = [];
    for (const r of a.records) {
      const raw = r.cells[ka];
      if (!right.has(raw)) return {hold:'keys'};
      const x = units(r.cells[ia]), y = units(right.get(raw));
      if (x === null || y === null) return {hold:'values'};
      right.delete(raw);
      before += x; after += y;
      const d = y - x;
      if (d > 0n) { plus += d; up++; }
      if (d < 0n) { minus -= d; down++; }
      if (d !== 0n && examples.length < 6) examples.push([raw, display(x), display(y), (d>0n?'+':'') + display(d)]);
    }
    return {before:display(before),after:display(after),plus:display(plus),minus:display(minus),up,down,
      net:display(after - before),equal:before===after,examples};
  }
  function coverage(r) {
    return !!(r.oldOnly.length || r.newOnly.length || !r.compared.length || r.matched!==r.oldRecords ||
      r.matched!==r.newRecords || r.counts.KEY_FORMAT || !r.matched);
  }
  // This report deliberately accepts no row, field, ID, filename or actual total in the output.
  function brief(r, totals, sample, labels) {
    const count = x => { if (!Number.isSafeInteger(x) || x < 0) throw new Error('Invalid report count'); return x.toLocaleString('en-US'); };
    const lines = [sample ? 'FICTIONAL EXAMPLE • Import comparison' : 'Import comparison',
      'Browser check · ' + new Date().toISOString().slice(0,10), '',
      count(r.oldRecords)+' old records · '+count(r.newRecords)+' new records',
      count(r.matched)+' matched pairs · '+count(r.compared.length)+' shared data fields',
      count(r.oldOnly.length)+' unpaired old fields · '+count(r.newOnly.length)+' unpaired new fields',
      count(r.findings.length)+' findings', ''];
    for (const key of Object.keys(labels)) if (r.counts[key]) lines.push(count(r.counts[key])+' × '+labels[key][0]);
    if (totals && !totals.hold) lines.push('', 'Selected field · '+(totals.equal?'equal totals':'different totals')+
      ', '+count(totals.up)+' increased and '+count(totals.down)+' decreased.');
    if (totals && totals.hold) lines.push('', 'The selected total could not be verified.');
    lines.push('',coverage(r)?'Partial coverage. Confirm ID choices, blanks, duplicates and unmatched columns before relying on the comparison.':'Check the field map and ID choice before relying on the comparison.',
      'Review differences against the source. Have the implementer correct the export and compare it again.',
      'Formatting differences may be ignored. A matching total or empty finding list does not establish a successful import.',
      'Only counts and review guidance are included. No file contents are attached.');
    return lines.join('\r\n')+'\r\n';
  }
  return {units,display,fields,compare,coverage,brief};
});
