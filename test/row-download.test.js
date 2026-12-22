'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../packcheck');

function product(handle, title, small, big, extra) {
  return { handle, title, options: [{ name: 'Pack' }], variants: [
    { option1: '6 Pack', grams: 100, ...small },
    { option1: '12 Pack', grams: 200, ...big }
  ], ...extra };
}
const tags = product('tags', 'Shipping tags', { price: '6.00', compare_at_price: '9.00' }, { price: '15.00', compare_at_price: null });
const rings = product('rings', 'Key rings', { price: '6.00', compare_at_price: '7.00' }, { price: '15.00', compare_at_price: null });
const read = (products, withReference) =>
  P.parseCsv(P.toCsv(P.analyze(products, ''), '', true, withReference));
function rowsByProduct(products) {
  const [head, ...rows] = read(products, true);
  return Object.fromEntries(rows.map(r => [r[head.indexOf('product')], Object.fromEntries(head.map((h, i) => [h, r[i]]))]));
}

test('a sale-only price warning is not listed as a live warning in the row download', () => {
  const rows = rowsByProduct([tags, rings]);
  assert.equal(rows['Shipping tags'].listed, 'clears at reference prices');
  assert.equal(rows['Key rings'].listed, 'to check');
});

test('the row download shows both reference prices and the outcome shown on the page', () => {
  const rows = rowsByProduct([tags, rings]);
  assert.equal(rows['Shipping tags'].smaller_reference_price, '9.00');
  assert.equal(rows['Shipping tags'].bigger_reference_price, '15.00');
  assert.equal(rows['Shipping tags'].at_reference_prices, 'Clears at reference');
  assert.equal(rows['Shipping tags'].reference_note, 'The price warning clears at reference prices.');
  assert.equal(rows['Key rings'].smaller_reference_price, '7.00');
  assert.equal(rows['Key rings'].at_reference_prices, 'Still flagged');
});

test('a missing compare-at column keeps the row to check and says evidence is missing', () => {
  const p = product('tags', 'Shipping tags', { price: '6.00' }, { price: '15.00' });
  const row = rowsByProduct([p])['Shipping tags'];
  assert.equal(row.listed, 'to check');
  assert.equal(row.at_reference_prices, 'Needs evidence');
  assert.equal(row.smaller_reference_price, '');
});

test('weight rows leave the reference cells blank', () => {
  const p = product('jars', 'Jars', { price: '6.00', compare_at_price: '9.00', grams: 100 }, { price: '10.00', compare_at_price: null, grams: 100 });
  const row = rowsByProduct([p]).Jars;
  assert.equal(row.check, 'Same shipping weight');
  assert.equal(row.listed, 'to check');
  assert.deepEqual([row.smaller_reference_price, row.bigger_reference_price, row.at_reference_prices, row.reference_note], ['', '', '', '']);
});

test('reference columns are appended, so existing columns keep their place', () => {
  const plain = read([tags, rings], false), full = read([tags, rings], true);
  assert.equal(plain[0].length, 13);
  assert.equal(full[0].length, 17);
  assert.deepEqual(full[0].slice(0, 13), plain[0]);
  full.slice(1).forEach((r, i) => assert.deepEqual(r.slice(0, 12), plain[i + 1].slice(0, 12)));
  assert.ok(plain.slice(1).every(r => r[12] === 'to check'));
});

test('set-aside and held rows keep their own reason in the listed column', () => {
  const many = Array.from({ length: 5 }, (_, i) => ({ ...tags, handle: 'tags-' + i, title: 'Tags ' + i }));
  const [head, ...rows] = read(many, true);
  assert.ok(rows.length >= 5);
  rows.forEach(r => assert.match(r[head.indexOf('listed')], /^set aside: on 5 of 5/));
});

test('a compare-at amount of 0.00 means no sale price, so the sale-only gap clears', () => {
  // Kingpin-style feed: 25/Box on sale from 41.99, 50/Box with compare-at 0.00.
  const p = { handle: 'grip', title: 'Grip', options: [{ name: 'Pack' }], variants: [
    { option1: '25/Box', price: '31.49', compare_at_price: '41.99', grams: 1157 },
    { option1: '50/Box', price: '78.99', compare_at_price: '0.00', grams: 2268 }
  ] };
  const row = rowsByProduct([p]).Grip;
  assert.equal(row.at_reference_prices, 'Clears at reference');
  assert.equal(row.bigger_reference_price, '78.99');
  assert.equal(row.listed, 'clears at reference prices');
});

test('two zero compare-at amounts are reported as no comparison amount', () => {
  const p = product('pins', 'Pins', { price: '6.00', compare_at_price: '0.00' }, { price: '15.00', compare_at_price: 0 });
  const row = rowsByProduct([p]).Pins;
  assert.equal(row.at_reference_prices, 'No compare-at amount');
  assert.equal(row.listed, 'to check');
});

test('full-width and hidden formula prefixes are neutralised in the row download', () => {
  for (const title of ['\uFF1D1+1', '\uFF0B1+1', '\uFF0D1+1', '\uFF20SUM(1)', '\u200B=1+1', '\x01=1+1', '=1+1']) {
    const p = product('x', title, { price: '6.00', compare_at_price: null }, { price: '15.00', compare_at_price: null });
    const [head, row] = read([p], true);
    assert.equal(row[head.indexOf('product')], "'" + title);
  }
});

test('any number of zero decimals counts as no compare-at price', () => {
  const p = product('pins', 'Pins', { price: '6.00', compare_at_price: '9.00' }, { price: '15.00', compare_at_price: '0.000' });
  assert.equal(rowsByProduct([p]).Pins.at_reference_prices, 'Clears at reference');
});

test('stores without zero amounts keep the original reason text', () => {
  const p = product('pins', 'Pins', { price: '6.00', compare_at_price: null }, { price: '15.00', compare_at_price: '' });
  assert.equal(P.priceContext(P.analyze([p], '')).groups[0].reason, 'Both compare-at amounts are blank.');
});
