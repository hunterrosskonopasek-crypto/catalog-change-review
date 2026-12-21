'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../packcheck.js');

const v = (o1, price, grams = 100, sku = '', more = {}) => Object.assign({ option1: o1, option2: null, option3: null, price, grams, sku, requires_shipping: true, available: true }, more);
const product = (title, variants, options = [{ name: 'Pack' }]) => ({ title, handle: title.toLowerCase().replace(/\W+/g, '-'), options, variants });
const kinds = r => r.items.flatMap(it => it.issues.map(i => it.product + ':' + i.kind)).sort();
const sound = n => product('Sound ' + n, [v('Each', '2.00', 100, 'S' + n), v('Case of 12', '20.00', 1200, 'S' + n + '-12')]);

test('reads pack counts from common labels', () => {
  const cases = {
    'Each': 1, 'each': 1, 'Single': 1, 'EA': 1, 'Sold individually': 1,
    'Case of 12': 12, 'Pack of 6': 6, 'Box of 1,000': 1000, 'Bundle of 3': 3,
    '12 Pack': 12, '12-Pack': 12, '6pk': 6, '100 ct': 100, '100 Count': 100, '50 pcs': 50, '1 Can': null,
    '12/case': 12, '12 per case': 12, 'Case (12)': 12, 'Case 24': 24, 'Box 100': 100,
    'Dozen': 12, 'Half dozen': 6, '2 dozen': 24,
    '12 Pack - 16 oz': 12, '12oz - 6 pack': 6, 'Case of 12 x 32 oz': 12, 'Case of 12 (12 ct)': 12
  };
  for (const [label, want] of Object.entries(cases)) assert.equal(P.parsePack(label), want, label);
});

test('leaves sizes, measures and unclear labels alone', () => {
  for (const label of ['12 oz', '5 lb', '32 fl oz', 'Large', 'One Size', 'Red', '2x4', '1.5 pack',
    'Case of 6 boxes of 100 ct', '2 Pack of 100', 'Case 12 oz', 'Box 4 in', 'Case 12 x 4', 'Pack of 12 oz',
    'Default Title', '', 'Pair', 'Size 12', '19.2oz - Single']) {
    assert.equal(P.parsePack(label), null, label);
  }
  assert.equal(P.parsePack(null), null);
});

test('packs of packs and baker\'s dozens are not guessed at', () => {
  for (const label of ['Case of 10 Boxes', 'Case of 25 Packs', "Baker's Dozen Set", 'Box of 12 sleeves']) assert.equal(P.parsePack(label), null, label);
  assert.equal(P.parsePack('Case of 12 bottles'), 12);
});

test('keeps what else the label says, so sizes are never mixed', () => {
  const rest = l => P.packInfo(l).rest;
  assert.equal(rest('12oz - 6 pack'), '12oz');
  assert.equal(rest('12oz (24pk)'), '12oz');
  assert.equal(rest('XL 2-Pack'), 'xl');
  assert.equal(rest('ITEM | 1 pc'), '');
  assert.equal(rest('Single Pack'), '');
  assert.equal(rest('Double Pack (2)'), '');
  assert.equal(rest('Box of 200 Pads'), 'pads');
  assert.equal(rest('3 Pack - Save 10%'), '');
  const mixed = product('Chips', [v('1oz - 18 pack', '24.99', 500), v('5oz - 6 pack', '24.99', 900), v('5oz - 12 pack', '45.00', 1800)]);
  const r = P.analyze([mixed]);
  assert.equal(r.stats.multiPack, 1);
  assert.equal(r.items.length, 0); // 1oz is alone; the two 5oz packs agree
  const xl = product('Freshener', [v('3-Pack', '5.99'), v('XL 2-Pack', '5.99')]);
  assert.equal(P.analyze([xl]).stats.multiPack, 0);
});

test('labels that count different things are not compared', () => {
  const napkins = product('Napkins', [v('Pack of 800', '19.99', 900), v('Box of 24', '89.00', 9000)]);
  assert.equal(P.analyze([napkins]).stats.multiPack, 0);
  const cups = product('Cups', [v('100 pcs', '9.00', 400), v('Case of 12', '95.00', 4800)]);
  assert.equal(P.analyze([cups]).stats.multiPack, 0);
  // a case that holds twelve sets, priced like twelve sets
  const vases = product('Vases', [v('Set of 4', '20.00', 2000), v('Case of 12', '216.00', 24000)]);
  assert.equal(P.analyze([vases]).items.length, 0);
  // same words the right way round are still compared
  const plates = product('Plates', [v('Pack of 8', '1.69', 200), v('Case of 96', '21.31', 2400)]);
  assert.deepEqual(kinds(P.analyze([plates])), ['Plates:unit_price_up']);
  assert.equal(P.packInfo('Case of 24').tier, 3);
  assert.equal(P.packInfo('12 pack').tier, 1);
  assert.equal(P.packInfo('100 ct').tier, 0);
  assert.equal(P.packInfo('Dozen').tier, null);
});

test('placeholder prices and sizes that only look like counts', () => {
  const soap = product('Dispenser', [v('Each', '36.75', 500), v('Case of 3', '0.00', 1500)]);
  assert.equal(P.analyze([soap]).items.length, 0);
  const penny = product('Sample', [v('Each', '4.00', 100), v('Case of 12', '0.01', 1200)]);
  assert.equal(P.analyze([penny]).items.length, 0);
  assert.equal(P.parsePack('L2 pack'), null);
  assert.equal(P.parsePack('#6 pcs'), null);
  assert.equal(P.parsePack('PK 100'), 100);
  // a third of a percent is rounding, not a finding
  const amber = product('Bottle', [v('120 pcs', '63.24', 3000), v('360 pcs', '190.80', 9000)]);
  assert.equal(P.analyze([amber]).items.length, 0);
});

test('placeholder and near-equal weights', () => {
  const tiny = product('Spritz', [v('12 Pack', '40', 5), v('16 Pack', '52', 5)]);
  assert.equal(P.analyze([tiny]).items.length, 0);
  const near = product('Mallow', [v('6 Pack', '20', 200), v('12 Pack', '38', 199)]);
  assert.deepEqual(kinds(P.analyze([near])), ['Mallow:same_weight']);
});

test('flags a case priced like a single', () => {
  const r = P.analyze([product('Degreaser', [v('Each', '8.50', 900, 'D-1'), v('Case of 12', '8.50', 10800, 'D-12')])], 'shop.example');
  assert.equal(r.stats.multiPack, 1);
  assert.equal(r.stats.flagged, 1);
  assert.deepEqual(kinds(r), ['Degreaser:same_price']);
  assert.equal(r.items[0].issues[0].text, 'Case of 12 (12 units) is priced the same as Each (1 unit): both are $8.50.');
  assert.equal(r.items[0].url, 'https://shop.example/products/degreaser');
});

test('a correctly priced, weighted and coded product is silent', () => {
  const r = P.analyze([product('Gloves', [v('Box of 100', '12.00', 600, 'G-100'), v('Case of 1000', '99.00', 6000, 'G-1000')])]);
  assert.equal(r.stats.multiPack, 1);
  assert.equal(r.items.length, 0);
});

test('flags lower total, higher unit price, weight and SKU disagreements', () => {
  const r = P.analyze([
    product('A', [v('Each', '9.00'), v('6 Pack', '7.00', 600)]),
    product('B', [v('Each', '5.00', 100), v('12 Pack', '72.00', 1200)]),
    product('C', [v('Box of 100', '10.00', 590, 'X1'), v('Case of 1000', '80.00', 590, 'X2')]),
    product('D', [v('Each', '4.00', 300, 'S'), v('Case of 12', '40.00', 0, 's')]),
    product('E', [v('Each', '4.00', 300), v('Case of 12', '40.00', 250)])
  ]);
  assert.deepEqual(kinds(r), ['A:costs_less', 'B:unit_price_up', 'C:same_weight', 'D:same_sku', 'D:weight_missing', 'E:lighter']);
  const text = k => r.items.flatMap(it => it.issues).find(i => i.kind === k).text;
  assert.match(text('unit_price_up'), /\$6\.00 per unit.*\$5\.00 per unit/);
  assert.match(text('same_weight'), /1\.30 lb each/);
  assert.equal(r.items[0].product, 'A'); // price rows come first
});

test('one row when every pack of a product shares a value', () => {
  const r = P.analyze([product('Soda', [v('Each', '35.99', 454, 'K'), v('4 Pack', '35.99', 454, 'K'), v('12 Pack', '35.99', 454, 'K')])]);
  assert.deepEqual(kinds(r), ['Soda:same_price', 'Soda:same_sku', 'Soda:same_weight']);
  assert.equal(r.items.length, 1);
  assert.match(r.items[0].issues[0].text, /^All 3 pack sizes are priced at \$35\.99: Each \(1 unit\), 4 Pack \(4 units\), 12 Pack \(12 units\)\.$/);
});

test('sold-out variants are left out', () => {
  const off = { available: false };
  const r = P.analyze([
    product('Gone', [v('6 Pack', '14.99', 0, '', off), v('12 Pack', '14.99', 0, '', off)]),
    product('Half', [v('Each', '3.00'), v('6 Pack', '3.00', 100, '', off), v('12 Pack', '30.00', 1200)])
  ]);
  assert.equal(r.stats.multiPack, 1);
  assert.equal(r.items.length, 0);
});

test('compares only within the same size or colour', () => {
  const two = [{ name: 'Size' }, { name: 'Pack' }];
  const mk = (size, pack, price) => ({ option1: size, option2: pack, option3: null, price, grams: 0, sku: '', requires_shipping: true });
  const r = P.analyze([product('Cleaner', [mk('32 oz', 'Each', '8.50'), mk('32 oz', 'Case of 12', '90.00'), mk('1 gal', 'Each', '20.00'), mk('1 gal', 'Case of 4', '20.00')], two)]);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].variantGroup, '1 gal');
  assert.equal(r.items[0].issues[0].kind, 'same_price');
});

test('skips products where the pack option is unclear', () => {
  const r = P.analyze([
    product('Tee', [v('Small', '10'), v('Large', '10')], [{ name: 'Size' }]),
    product('Twice', [{ option1: '6 Pack', option2: 'Case of 12', price: '5', grams: 0 }, { option1: '12 Pack', option2: 'Case of 24', price: '5', grams: 0 }], [{ name: 'A' }, { name: 'B' }]),
    product('Colours', [v('12 Pack Red', '5'), v('12 Pack Blue', '5')]),
    product('Dupes', [v('12 Pack Red', '5'), v('12 Pack Blue', '5'), v('24 Pack', '5')])
  ]);
  assert.equal(r.items.length, 0);
  assert.equal(r.stats.multiPack, 0);
});

test('a bare quantity option is checked for a rising unit price only', () => {
  const q = [{ name: 'Quantity' }];
  const selector = [v('1', '22.00', 666, 'H'), v('2', '22.00', 666, 'H'), v('3', '22.00', 666, 'H')];
  assert.equal(P.analyze([product('Q', selector, q)]).items.length, 0);
  const tiers = [v('1', '22.73', 0), v('2', '21.06', 0), v('3', '20.50', 0)]; // per-unit tier prices
  assert.equal(P.analyze([product('Q', tiers, q)]).items.length, 0);
  assert.deepEqual(kinds(P.analyze([product('Q', [v('1', '5.00', 0), v('6', '36.00', 0)], q)])), ['Q:unit_price_up']);
  assert.equal(P.analyze([product('Q', [v('1', '5.00', 0), v('6', '36.00', 0)], [{ name: 'Size' }])]).stats.multiPack, 0);
});

test('a value shared by most of the store is set aside, the odd one stays', () => {
  const flat = n => product('Flat ' + n, [v('Each', '2.00', 454, 'F' + n), v('Case of 12', '20.00', 454, 'F' + n + '-12')]);
  const store = [flat(1), flat(2), flat(3), flat(4), sound(5), product('Odd', [v('Each', '8.50', 900, 'O1'), v('Case of 12', '8.50', 10800, 'O12')])];
  const r = P.analyze(store, 'shop.example');
  assert.equal(r.stats.multiPack, 6);
  assert.deepEqual(kinds(r), ['Odd:same_price']);
  assert.equal(r.setAside.length, 1);
  assert.deepEqual([r.setAside[0].kind, r.setAside[0].products, r.setAside[0].of, r.setAside[0].items.length], ['same_weight', 4, 6, 4]);
  // Fewer than five multi-pack products: too few to call it a pattern.
  assert.equal(P.analyze([flat(1), flat(2), flat(3)]).setAside.length, 0);
  assert.equal(P.analyze([flat(1), flat(2), flat(3)]).items.length, 3);
});

test('ignores weight when shipping is off and price when it is missing', () => {
  const r = P.analyze([product('Gift card', [v('Each', '', 100, '', { requires_shipping: false }), v('12 Pack', '10', 100, '', { requires_shipping: false })])]);
  assert.equal(r.items.length, 0);
});

test('normalizes store addresses and rejects junk', () => {
  assert.equal(P.normalizeDomain(' https://WWW.Store.com/collections/all?x=1 '), 'www.store.com');
  assert.equal(P.normalizeDomain('my-shop.myshopify.com'), 'my-shop.myshopify.com');
  for (const bad of ['', 'localhost', 'http://', 'a b.com', 'store', '<script>.com', '-x.com', '10.0.0.1']) assert.equal(P.normalizeDomain(bad), null, bad);
});

test('reads a Shopify product export and writes the rows back out', () => {
  const csv = 'Handle,Title,Option1 Name,Option1 Value,Variant SKU,Variant Grams,Variant Price,Variant Requires Shipping\r\n' +
    'degreaser,"Degreaser, ""Pro""",Pack,Each,D-1,900,8.50,true\r\n' +
    'degreaser,,,Case of 12,D-12,10800,8.50,true\r\n' +
    'degreaser,,,,,,,\r\n' +
    'tee,Tee,Size,Small,T,100,10,true\r\n';
  const products = P.fromCsv(csv);
  assert.equal(products.length, 2);
  assert.equal(products[0].title, 'Degreaser, "Pro"');
  assert.equal(products[0].variants.length, 2);
  const r = P.analyze(products, 'shop.example');
  assert.deepEqual(kinds(r), ['Degreaser, "Pro":same_price']);
  assert.throws(() => P.fromCsv('a,b\n1,2\n'), /Shopify product export/);
  const out = P.toCsv(r, 'shop.example').split('\r\n');
  assert.match(out[1], /^shop\.example,"Degreaser, ""Pro""",https:\/\/shop\.example\/products\/degreaser,,Same price,Each,1,8\.50,Case of 12,12,8\.50,.*,to check$/);
});
