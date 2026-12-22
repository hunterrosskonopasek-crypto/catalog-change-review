'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../packcheck.js');

function example(name, first, second, withPacks = false) {
  const options = [{ name }];
  const variants = [];
  if (withPacks) options.push({ name: 'Pack' });
  for (const [option1, price] of [[first, '12.00'], [second, '40.00']]) {
    variants.push({ option1, price, available: true, option2: withPacks ? 'Each' : null });
    if (withPacks) variants.push({ option1, price, available: true, option2: 'Pack of 5' });
  }
  return { title: 'Fixture', handle: 'fixture', variants, options };
}
for (const [name, first, second] of [
  ['Step Count', '2', '3'], ['  step   COUNT ', '2', '3'],
  ['Cable Style', '1 Piece', '2 Piece'], ['CABLE\u00a0Style', '1 Piece', '2 Piece']
]) {
  test(name + ' describes the construction of one product', () => {
    const p = example(name, first, second);
    const r = P.analyze([p], 'example.com');
    assert.equal(r.stats.issues, 0);
    assert.equal(r.stats.multiPack, 0);
    assert.equal(r.holds.length, 0);
    assert.equal(P.parseCsv(P.toCsv(r, 'example.com')).length, 1);
  });
  test(name + ' still separates otherwise identical packs', () => {
    const p = example(name, first, second, true);
    const r = P.analyze([p], 'example.com');
    assert.equal(r.stats.multiPack, 1);
    assert.equal(r.stats.issues, 2);
    assert.deepEqual(r.items.map(row => row.variantGroup).sort(), [first, second].sort());
    assert.equal(r.stats.byKind.same_price, 2);
  });
}
test('genuine piece labels and numeric pack names still work', () => {
  for (const [key, small, large] of [
    ['Pieces', '1 Piece', '2 Piece'], ['Pack count', '1', '2'],
    ['Quantity', '1', '2'], ['Cable Style Pack Count', '1', '2'],
    ['Size', '1 Piece', '2 Piece'], ['Model', '1 Piece', '2 Piece']
  ]) {
    const r = P.analyze([example(key, small, large)], 'example.com');
    assert.equal(r.stats.byKind.unit_price_up, 1, key);
  }
});
