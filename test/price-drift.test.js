'use strict';
// Run with node test/price-drift.test.js [path/to/index.html]. All data is fictional.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = process.argv[2] || path.join(__dirname, '..', 'price-drift', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const engines = [...html.matchAll(/<script\b[^>]*\sid\s*=\s*["']engine["'][^>]*>([\s\S]*?)<\/script\s*>/gi)];
assert.equal(engines.length, 1, 'Expected one inline script with id="engine"');
const evaluate = vm.runInNewContext(engines[0][1] + '\n;evaluateRows', {}, { filename: file });
assert.equal(typeof evaluate, 'function');

// Fixed expectations. Nontrivial amounts were calculated separately using rational arithmetic.
// SKU, three pairs of count and cost, pieces, threshold, hidden, flag, changedPack, cents.
const fixtures = [
  ['00017', 1, '10.00', 1, '10.20', 1, '10.40', 100, '3', true, true, false, 4000n],
  ['EXACT', 1, 100, 1, 102, 1, 103, 1, '3.00', true, true, false, 300n],
  ['BELOW', 1, 100, 1, 102, 1, '102.99', 1, '3', false, false, false, 299n],
  ['FIRST', 1, 100, 1, 103, 1, 104, 1, '3', false, true, false, 400n],
  ['LAST', 1, 100, 1, 101, 1, '104.03', 1, '3', false, true, false, 403n],
  ['DIP', 1, 100, 1, 90, 1, 95, 1, '3', false, false, false, -500n],
  ['SMALLER', 12, 30, 10, 30, 10, 30, 10, '3', false, true, true, 500n],
  ['SAME', 12, 30, 10, 25, 12, 30, 100, '3', false, false, true, 0n],
  ['ODD', 17, '12.34', 23, '17.00', 57, '43.21', 205, '3', true, true, true, 660n],
  ['HALF-UP', 2, '1.00', 2, '1.00', 2, '1.01', 1, '3', false, false, false, 1n],
  ['HALF-DOWN', 2, '1.01', 2, '1.00', 2, '1.00', 1, '3', false, false, false, -1n],
  ['FRACTION', 3, '1.00', 3, '1.00', 3, '1.01', 2, '3', false, false, false, 1n],
  ['TINY', 3, '1.00', 3, '1.00', 3, '1.01', 1, '3', false, false, false, 0n],
  ['DOUBLE', 1, 10, 1, 15, 1, 20, 1, '100', true, true, false, 1000n],
  ['MIN', 999999, '999900.00', 999999, '999999.98', 999999, '999999.99', 999999, '0.01', true, true, false, 9999n],
  ['MAX', 999999, '0.01', 999999, '0.01', 1, '999999.99', 999999, '3', false, true, true, 99999899000000n],
  ['DROP', 1, '999999.99', 999999, '0.01', 999999, '0.01', 999999, '3', false, false, true, -99999899000000n],
  ['LARGE', 999997, '999999.97', 999998, '999999.98', 999999, '999999.99', 999999, '0.01', false, false, true, -198n],
];
const tsv = fields => fields.slice(0, 8).join('\t');
for (const fixture of fixtures) {
  const [sku, , , , , , , , threshold, hidden, flag, changedPack, cents] = fixture;
  const rows = evaluate(tsv(fixture), threshold);
  assert.ok(Array.isArray(rows) && rows.length === 1, sku);
  for (const [key, value] of Object.entries({sku, hidden, flag, changedPack, cents})) {
    assert.equal(rows[0][key], value, sku + ' ' + key);
  }
}

let rejections = 0;
function reject(text, threshold, label) {
  assert.throws(() => evaluate(text, threshold), label);
  rejections++;
}
const base = fixtures[0].slice(0, 8);
const row = tsv(base);
const other = tsv(fixtures[1]);
const invalid = (columns, values) => {
  for (const column of columns) for (const value of values) {
    const copy = [...base];
    copy[column] = value;
    reject(tsv(copy), '3', 'column ' + (column + 1) + ' value ' + JSON.stringify(value));
  }
};
invalid([0], ['', '   ']);
invalid([1, 3, 5, 7], ['', '0', '-1', '1.5', '1000000', 'NaN', '2x']);
invalid([2, 4, 6], ['', '0.00', '-0.01', '1.001', '1000000', 'NaN', '1x']);
for (const value of ['', '0', '-1', '100.01', '0.001', '3.123', 'NaN', '3x']) {
  reject(row, value, 'threshold ' + JSON.stringify(value));
}
reject(base.slice(0, 7).join('\t'), '3', 'missing field');
reject(row + '\textra', '3', 'extra field');
reject([row, '', other].join('\n'), '3', 'empty interior row');
reject([row, '  ', other].join('\r\n'), '3', 'whitespace interior row');
reject([row, other, row].join('\n'), '3', 'duplicate SKU');
const many = Array.from({length: 3000}, (_, i) => tsv(['TEST-' + i, ...base.slice(1)])).join('\r\n');
const rows = evaluate(many, '3');
assert.equal(rows.length, 3000);
assert.equal(new Set(Array.from(rows, r => r.sku)).size, 3000);
assert.ok(rows.every(r => r.cents === 4000n && r.flag && r.hidden && !r.changedPack));
reject(many + '\r\n' + other, '3', '3001 rows');
console.log('Passed ' + fixtures.length + ' exact examples, 3000 distinct rows and ' + rejections + ' rejection tests.');
