'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../packcheck.js');

const variant = (label, price, more) => ({ option1: label, available: true, price, ...more });
const product = (variants, extra) => ({ title: 'Sample', handle: 'sample', options: [{ name: 'Pack' }], variants, ...extra });
const issues = result => result.items.flatMap(item => item.issues);
const check = (variants, extra) => issues(P.analyze([product(variants, extra)], 'shop.example'));
const pair = (a, b) => [variant(a, '9.99'), variant(b, '9.99')];

test('first-row inactive product status holds back arithmetic on later colors', () => {
  for (const [field,value] of [['Status','archived'],['Published','false']]) {
    const rows = ['Handle,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Price,' + field,
      'refill,Color,Blue,Pack,4 pack,9.99,'+value,'refill,,Blue,,6 pack,9.99,',
      'refill,,White,,4 pack,9.99,','refill,,White,,6 pack,9.99,'];
    const result = issues(P.analyze(P.fromCsv(rows.join('\n'))));
    assert.equal(result.length,2);
    none(result);
  }
});

test('the web download adds whole-pack math only to eligible price notes', () => {
  const products = [product(pair('Pack of 4','Pack of 6').map(v => ({...v, grams:200, sku:'X'})))];
  const result = P.analyze(products);
  const base = P.parseCsv(P.toCsv(result, ''));
  const withExamples = P.parseCsv(P.toCsv(result, '', true));
  assert.deepEqual(withExamples.slice(2),base.slice(2));
  assert.match(withExamples[1][11],/For 12 units at listed pack prices, 3 x 4 total \$29.97 and 2 x 6 total \$19.98/);
  withExamples[1][11] = base[1][11];
  assert.deepEqual(withExamples,base);
});
const none = list => list.forEach(issue => assert.equal('basket' in issue, false, issue.text));

test('two whole baskets use the least common multiple and exact integer cents', () => {
  const [issue] = check([variant('10 Pack', '18.00'), variant('6 Pack', '9.99')]);
  assert.equal(issue.kind, 'unit_price_up');
  assert.deepEqual(issue.basket, { units: 30, smallCount: 5, bigCount: 3, smallTotal: 4995, bigTotal: 5400 });
  assert.equal(P.money(issue.basket.smallTotal), '$49.95');
  const [pcs] = check([variant('300 pcs', '54.99'), variant('500 pcs', '99.99')]);
  assert.deepEqual(pcs.basket, { units: 1500, smallCount: 5, bigCount: 3, smallTotal: 27495, bigTotal: 29997 });
});

test('lower total, divisibility and three-size same-price findings use existing endpoints', () => {
  const [less] = check([variant('Box of 20', 29.99), variant('Box of 50', 26.99)]);
  assert.equal(less.kind, 'costs_less');
  assert.deepEqual(less.basket, { units: 100, smallCount: 5, bigCount: 2, smallTotal: 14995, bigTotal: 5398 });
  const [same] = check(['3pk', '6-pack', 'Pack of 12'].map(label => variant(label, '3.1')));
  assert.equal(same.kind, 'same_price');
  assert.deepEqual(same.basket, { units: 12, smallCount: 4, bigCount: 1, smallTotal: 1240, bigTotal: 310 });
  assert.deepEqual(check(pair('5 /CS', '50/Case'))[0].basket,
    { units: 50, smallCount: 10, bigCount: 1, smallTotal: 9990, bigTotal: 999 });
});

test('pure arithmetic agrees with exhaustive whole-pack search on small inputs', () => {
  for (let a = 1; a < 21; a++) for (let b = a + 1; b <= 30; b++) {
    const [issue] = check(pair(a + ' count', b + ' count'));
    let units = b;
    while (units % a) units += b;
    assert.deepEqual(issue.basket, { units, smallCount: units / a, bigCount: units / b,
      smallTotal: 999 * (units / a), bigTotal: 999 * (units / b) });
  }
});

test('no new findings, notes or export columns, even with weight and SKU issues', () => {
  const stocked = pair('Pack of 4', 'Pack of 6').map(v => ({ ...v, grams: 500, sku: 'X' }));
  const r = P.analyze([product(stocked)]);
  const [price, ...rest] = issues(r);
  assert.deepEqual(issues(r).map(f => f.kind), ['same_price', 'same_weight', 'same_sku']);
  assert.equal(price.text, 'Pack of 6 (6 units) is priced the same as Pack of 4 (4 units): both are $9.99.');
  assert.ok(price.basket);
  none(rest);
  const csv = P.toCsv(r);
  delete price.basket;
  assert.equal(P.toCsv(r), csv);
  assert.equal(P.parseCsv(csv)[0].length, 13);
  assert.equal(check([variant('Pack of 4','10'), variant('Pack of 8','19')]).length, 0);
});

test('bare quantities, tiers, ambiguous containers and promotional qualifiers never get a basket', () => {
  for (const labels of [['Each','Case of 6'], ['5/CS','25/PK'], ['6 Pack','Box of 12'], ['Bag of 6','Pack of 12'],
    ['Case of 6 boxes','Case of 12 boxes'], ['3','6 Pack'], ['6 Pack - 10% off','12 Pack - 10% off'],
    ['12 oz - 6 pack','12 oz - 10 pack'], ['Dozen','2 dozen']]) none(check(pair(...labels)));
  none(check([variant('2','1'), variant('4','4')], { options: [{ name: 'Quantity' }] }));
  none(check(pair('4 Pack','6 Pack'), { quantity_price_breaks_configured:true }));
  none(check(pair('4 Pack','6 Pack'), { options: [{ name: 'Tier price' }] }));
  for (const extra of [{ quantity_rule:{ min:2, increment:1, max:null } }, { quantity_price_breaks:[{}] },
    { selling_plan_allocations:[{}] }, { requires_selling_plan:true }, { option2:'Per unit' }, { option2:'Case of 10' }, { option2:'Per-unit' }]) {
    none(check(pair('4 Pack','6 Pack').map(v => ({...v,...extra}))));
  }
});

test('unavailable, unverified or placeholder variants and malformed decimal prices are excluded', () => {
  for (const available of [false, 'false', null, undefined]) {
    none(check([variant('6 Pack','3'), variant('10 Pack','3', {available})]));
  }
  for (const price of ['0.00', 0.01, '2.345', '1e2', '1,00', '-3', '3.0.0', '$5', 'NaN', Infinity]) {
    none(check([variant('4 Pack',price), variant('6 Pack',price)]));
  }
  const [valid] = check(pair('4 Pack','6 Pack').map(v => ({ ...v, quantity_rule:{ min:1, increment:1, max:null }})));
  assert.ok(valid.basket);
});

test('limits suppress huge pack counts, common quantities and totals, preserving the original finding', () => {
  for (const [a,b,price] of [[1,10001,'0.02'], [1013,1019,'0.02'], [3,5,'200000.01'], [1,2,'9999999999.99']]) {
    const list = check([variant(a+' pcs',price), variant(b+' pcs',price)]);
    assert.equal(list.length, 1);
    none(list);
  }
  assert.equal(check([variant('3 pcs','200000'), variant('5 pcs','200000')])[0].basket.smallTotal,100000000);
});

test('legacy and modern file prices qualify only within their option group', () => {
  for (const header of ['Variant Price', 'Price']) {
    const csv = ['Handle,Option1 Name,Option1 Value,Option2 Name,Option2 Value,' + header + ',Published',
      'sample,Color,Blue,Pack,6 pack,9.99,true', 'sample,,Blue,,10 pack,18,',
      'sample,,Red,,6 pack,9.99,true', 'sample,,Red,,10 pack,18,false'].join('\n');
    const r = P.analyze(P.fromCsv(csv));
    assert.deepEqual(r.items.map(it => it.variantGroup), ['Blue','Red']);
    assert.equal(r.items[0].issues[0].basket.units,30);
    none(r.items[1].issues);
  }
});
