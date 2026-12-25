'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('../tools/price_changes.js');

const v = (id, o1, price, extra = {}) => Object.assign({ id, option1: o1, option2: null, option3: null, price, grams: 100, sku: 'S' + id,
  requires_shipping: true, available: true, compare_at_price: null }, extra);
const product = (title, vendor, variants, extra = {}) => Object.assign({ id: variants[0].id * 1000, title, vendor,
  handle: title.toLowerCase().replace(/\W+/g, '-'), options: [{ name: 'Pack' }], variants }, extra);
const read = (readAt, products, complete = true) => C.makeSnapshot('shop.example', 'Shop', products, readAt, complete);

const DEC = '2026-12-25T05:50:11.000Z', JAN = '2027-01-08T15:02:40.000Z';

function december() {
  return [
    product('Gloves', 'Acme', [v(1, 'Box of 100', '10.00'), v(2, 'Case of 1000', '95.00')]),
    product('Wipes', 'Borealis', [v(3, 'Each', '4.00'), v(4, 'Case of 12', '44.00')]),
    product('Swabs', 'Acme', [v(5, 'Each', '8.50'), v(6, 'Case of 12', '8.50')]),
    product('Tape', '', [v(7, 'Each', '3.00')])
  ];
}

function january() {
  return [
    product('Gloves', 'Acme', [v(1, 'Box of 100', '10.50'), v(2, 'Case of 1000', '99.75')]),
    product('Wipes', 'Borealis', [v(3, 'Each', '4.00'), v(4, 'Case of 12', '44.00')]),
    product('Swabs', 'Acme', [v(5, 'Each', '8.50'), v(6, 'Case of 12', '96.00')]),
    product('Masks', 'Acme', [v(8, 'Each', '5.00'), v(9, '12 Pack', '72.00')])
  ];
}

test('a saved read keeps prices and descriptions and drops pictures', () => {
  const kept = C.trim([product('Gloves', 'Acme', [v(1, 'Each', '2.00', { featured_image: { src: 'x' } })],
    { body_html: '<p>Case Quantity: 12</p>', images: [{ src: 'a' }], image: { src: 'a' } })]);
  assert.equal(kept[0].images, undefined);
  assert.equal(kept[0].image, undefined);
  assert.equal(kept[0].variants[0].featured_image, undefined);
  assert.equal(kept[0].variants[0].price, '2.00');
  assert.equal(kept[0].body_html, '<p>Case Quantity: 12</p>');
  assert.deepEqual(C.trim([null, { title: 'no variants' }]), []);
});

test('prices are matched by variant id and counted up, down, unchanged, gone and new', () => {
  const report = C.compareSnapshots(read(DEC, december()), read(JAN, january()));
  assert.deepEqual(report.counts, { before: 7, after: 8, both: 6, up: 3, down: 0, same: 3, unreadable: 0,
    onlyBefore: 1, onlyAfter: 2, compareAtEdits: 0 });
  assert.equal(report.before, DEC);
  assert.equal(report.after, JAN);
  assert.equal(report.complete, true);
  assert.equal(report.changes[0].product, 'Swabs');          // the largest dollar change comes first
  assert.equal(report.changes[0].price_before, '8.50');
  assert.equal(report.changes[0].price_after, '96.00');
  assert.equal(report.changes[0].product_url, 'https://shop.example/products/swabs');
});

test('brands are listed largest first with what moved and the typical change', () => {
  const report = C.compareSnapshots(read(DEC, december()), read(JAN, january()));
  const acme = report.byBrand.find(b => b.brand === 'Acme'), borealis = report.byBrand.find(b => b.brand === 'Borealis');
  assert.equal(report.byBrand[0].brand, 'Acme');
  assert.deepEqual([acme.variants, acme.up, acme.same], [4, 3, 1]);
  assert.equal(acme.typicalPct, 5);                            // median of +5.0%, +5.0% and the corrected case
  assert.deepEqual([borealis.variants, borealis.up, borealis.down, borealis.same, borealis.typicalPct], [2, 0, 0, 2, null]);
  assert.equal(C.brandLine(borealis), '  Borealis: 2 prices, none changed');
  assert.equal(C.brandLine(acme), '  Acme: 4 prices, 3 up, 1 unchanged (typical change +5.0%)');
});

test('pack rows are sorted into new, gone and in both reads', () => {
  const report = C.compareSnapshots(read(DEC, december()), read(JAN, january()));
  assert.equal(report.pack.gone.length, 1);
  assert.equal(report.pack.gone[0].product, 'Swabs');
  assert.equal(report.pack.gone[0].stillListed, true);
  assert.equal(report.pack.fresh.length, 1);
  assert.equal(report.pack.fresh[0].product, 'Masks');
  assert.equal(report.pack.fresh[0].listedBefore, false);
  assert.equal(report.pack.both, 0);
});

test('a compare-at edit is counted and listed even when the shelf price holds', () => {
  const after = december();
  after[1].variants[0].compare_at_price = '6.00';
  const report = C.compareSnapshots(read(DEC, december()), read(JAN, after));
  assert.equal(report.counts.compareAtEdits, 1);
  assert.equal(report.counts.same, 7);
  assert.equal(report.changes.length, 1);
  assert.deepEqual([report.changes[0].change, report.changes[0].compare_at_before, report.changes[0].compare_at_after], ['0.00', '', '6.00']);
});

test('blank and zero prices are set aside, not counted as changes', () => {
  const before = [product('Tape', 'Acme', [v(1, 'Each', '0.00'), v(2, 'Roll', '')])];
  const after = [product('Tape', 'Acme', [v(1, 'Each', '3.00'), v(2, 'Roll', '4.00')])];
  const report = C.compareSnapshots(read(DEC, before), read(JAN, after));
  assert.deepEqual([report.counts.unreadable, report.counts.up, report.changes.length], [2, 0, 0]);
});

test('reads are put in date order, and reads of two stores are refused', () => {
  const report = C.compareSnapshots(read(JAN, january()), read(DEC, december()));
  assert.equal(report.before, DEC);
  assert.equal(report.counts.up, 3);
  const other = C.makeSnapshot('other.example', '', december(), JAN, true);
  assert.throws(() => C.compareSnapshots(read(DEC, december()), other), /different stores/);
});

test('the summary states facts and marks an unchanged price as not a finding', () => {
  const text = C.summaryText(C.compareSnapshots(read(DEC, december()), read(JAN, january(), false)));
  assert.match(text, /^Price changes: Shop \(shop\.example\)/);
  assert.match(text, /Between the reads of 2026-12-25 05:50 UTC and 2027-01-08 15:02 UTC/);
  assert.match(text, /One of the two reads stopped before the end/);
  assert.match(text, /Went up: 3\. Went down: 0\. Unchanged: 3\./);
  assert.match(text, /Borealis: 2 prices, none changed/);
  assert.match(text, /New since the earlier read: 1/);
  assert.match(text, /Gone since the earlier read: 1 \(1 on products still listed, 0 on products no longer listed\)/);
  assert.match(text, /1\. Masks: /);
  assert.match(text, /An unchanged price is a fact about the listing, not a finding/);
});

test('the spreadsheet has one row per change and cells cannot run as formulas', () => {
  const after = december();
  after[0].title = '=HYPERLINK("http://x")';
  after[0].variants[0].price = '11.00';
  const csv = C.toCsv(C.compareSnapshots(read(DEC, december()), read(JAN, after)));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], C.COLUMNS.join(','));
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes('"\'=HYPERLINK(""http://x"")"'));
  assert.ok(lines[1].includes(',10.00,11.00,1.00,10.0,'));
});

test('reads are saved by store and time, and the oldest and newest are paired', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'price-changes-'));
  try {
    const first = C.fileFor(dir, 'shop.example', DEC), last = C.fileFor(dir, 'shop.example', JAN);
    assert.equal(path.basename(first), '2026-12-25T0550Z.json.gz');
    C.save(first, read(DEC, december()));
    C.save(C.fileFor(dir, 'shop.example', '2026-12-30T12:00:00.000Z'), read('2026-12-30T12:00:00.000Z', december()));
    C.save(last, read(JAN, january()));
    assert.deepEqual(C.pair(path.join(dir, 'shop.example')), [first, last]);
    assert.equal(C.load(first).products.length, 4);
    fs.writeFileSync(path.join(dir, 'other.json'), '{"format":"something else"}');
    assert.throws(() => C.load(path.join(dir, 'other.json')), /Not a saved price read/);
    assert.throws(() => C.pair(dir), /Two saved reads are needed/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the middle value is used as the typical change', () => {
  assert.equal(C.median([5, 1, 9]), 5);
  assert.equal(C.median([4, 6]), 5);
  assert.ok(Number.isNaN(C.median([])));
});
