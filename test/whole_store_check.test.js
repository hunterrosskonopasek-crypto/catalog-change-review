'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../packcheck.js');
const W = require('../tools/whole_store_check.js');

const v = (id, o1, price, grams = 100, sku = '') => ({ id, option1: o1, option2: null, option3: null, price, grams, sku, requires_shipping: true, available: true });
const product = (title, variants) => ({ title, handle: title.toLowerCase().replace(/\W+/g, '-'), options: [{ name: 'Pack' }], variants });

test('gap is what the bigger pack would cost at the smaller rate, minus its listed price', () => {
  assert.equal(W.gapCents({ price: 850, qty: 1 }, { price: 850, qty: 12 }), 9350);   // case of 12 at the single price
  assert.equal(W.gapCents({ price: 500, qty: 1 }, { price: 7200, qty: 12 }), -1200); // case costs more per unit
  assert.ok(Number.isNaN(W.gapCents({ price: NaN, qty: 1 }, { price: 850, qty: 12 })));
});

test('spreadsheet cells are quoted and cannot run as formulas', () => {
  assert.equal(W.csvCell('plain'), 'plain');
  assert.equal(W.csvCell('a, "b"'), '"a, ""b"""');
  assert.equal(W.csvCell('=HYPERLINK("http://x")'), '"\'=HYPERLINK(""http://x"")"');
  assert.equal(W.csvCell('-12 pack'), "'-12 pack");
  assert.equal(W.csvCell(null), '');
});

test('rows carry the gap, its direction and the live re-check result', () => {
  const store = [
    product('Same', [v(1, 'Each', '8.50', 100, 'A'), v(2, 'Case of 12', '8.50', 1200, 'A-12')]),
    product('Dearer', [v(3, 'Each', '5.00', 100, 'B'), v(4, '12 Pack', '72.00', 1200, 'B-12')]),
    product('Sound', [v(5, 'Each', '2.00', 100, 'C'), v(6, 'Case of 12', '20.00', 1200, 'C-12')])
  ];
  const rows = W.toRows(P.analyze(store, 'shop.example'), 'shop.example', { same: 'confirmed' });
  const same = rows.find(r => r.product === 'Same');
  assert.equal(same.gap_per_bigger_pack, '93.50');
  assert.equal(same.gap_direction, 'bigger pack listed below the smaller pack rate');
  assert.equal(same.live_recheck, 'confirmed');
  const dearer = rows.find(r => r.product === 'Dearer');
  assert.equal(dearer.gap_per_bigger_pack, '12.00');
  assert.equal(dearer.gap_direction, 'bigger pack listed above the smaller pack rate');
  assert.equal(dearer.live_recheck, 'unread');
  assert.ok(!rows.some(r => r.product === 'Sound'));
  const csv = W.toCsv(rows);
  assert.ok(csv.startsWith('store,product,product_url'));
  assert.equal(csv.trim().split('\r\n').length, rows.length + 1);
});

test('a product counts as confirmed only when every variant still matches the live page', () => {
  const feed = product('Same', [v(1, 'Each', '8.50'), v(2, 'Case of 12', '8.50')]);
  const live = { variants: [{ id: 1, price: 850, available: true }, { id: 2, price: 850, available: true }] };
  assert.equal(W.sameAsLive(feed, live), true);
  assert.equal(W.sameAsLive(feed, { variants: [{ id: 1, price: 850, available: true }, { id: 2, price: 9900, available: true }] }), false);
  assert.equal(W.sameAsLive(feed, { variants: [{ id: 1, price: 850, available: true }, { id: 2, price: 850, available: false }] }), false);
  assert.equal(W.sameAsLive(feed, { variants: [{ id: 1, price: 850, available: true }] }), false);
  assert.equal(W.sameAsLive(feed, null), false);
});

test('products already read are not added twice', () => {
  const products = [{ id: 1 }, { id: 2 }];
  const seen = new Set([1, 2]);
  assert.equal(W.addUnseen(products, [{ id: 2 }, { id: 3 }, { id: 3 }, null], seen), 1);
  assert.deepEqual(products.map(p => p.id), [1, 2, 3]);
  assert.equal(W.addUnseen(products, undefined, seen), 0);
});

test('the summary says plainly how much of the store was read', () => {
  assert.equal(W.coverageLine({ count: 4766, complete: true }), 'Products read: 4,766 (every published product)');
  assert.equal(W.coverageLine({ count: 2500, complete: false }), 'Products read: 2,500 (the read stopped early; the store has more)');
  const past = W.coverageLine({ count: 31200, complete: false, collections: { added: 6200, read: 112, total: 112, finished: true } });
  assert.ok(past.startsWith('Products read: 31,200. The store\'s main public list stops at 25,000 products, so 6,200 more were read through 112 of its 112 public collections.'));
  assert.ok(past.endsWith('sits in no collection would not be seen.'));
  const partial = W.coverageLine({ count: 26000, complete: false, collections: { added: 1000, read: 40, total: 112, finished: false } });
  assert.ok(partial.endsWith('Not every collection could be read, so some products are missing.'));
});

/* Runs `work` against scripted answers, with waits recorded instead of served. */
async function withAnswers(answers, work) {
  const real = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout };
  const waits = [], urls = [];
  globalThis.fetch = async url => {
    urls.push(url);
    const a = answers[Math.min(urls.length, answers.length) - 1];
    return new Response(a.body === undefined ? '' : JSON.stringify(a.body), { status: a.status, headers: a.headers || {} });
  };
  globalThis.setTimeout = (done, ms) => { waits.push(ms); return real.setTimeout(done, 0); };
  try { return { value: await work().catch(err => err), waits, urls }; }
  finally { globalThis.fetch = real.fetch; globalThis.setTimeout = real.setTimeout; }
}
const busy = (after, status = 429) => ({ status, headers: after === undefined ? {} : { 'retry-after': String(after) } });

test('a store that asks for a wait gets that wait before the next request', async () => {
  const r = await withAnswers([busy(60), { status: 200, body: { ok: 1 } }], () => W.getJson('https://shop.example/meta.json'));
  assert.deepEqual(r.value, { ok: 1 });
  assert.deepEqual(r.waits, [60000]);
});

test('without a stated wait, the pauses grow as before', async () => {
  const r = await withAnswers([busy(), busy(), { status: 200, body: { ok: 1 } }], () => W.getJson('https://shop.example/meta.json'));
  assert.deepEqual(r.waits, [4000, 8000]);
});

test('a stated wait can be a date, and is never shorter than the usual pause', async () => {
  const at = new Date(Date.now() + 30000).toUTCString();
  const r = await withAnswers([busy(at), busy(0), { status: 200, body: {} }], () => W.getJson('https://shop.example/meta.json'));
  assert.ok(r.waits[0] > 25000 && r.waits[0] <= 30000, 'waited ' + r.waits[0]);
  assert.equal(r.waits[1], 8000);
});

test('a wait longer than two minutes ends the read at once and says why', async () => {
  const r = await withAnswers([busy(3600)], () => W.getJson('https://shop.example/meta.json'));
  assert.equal(r.urls.length, 1);
  assert.deepEqual(r.waits, []);
  assert.match(r.value.message, /asked for a wait of 3600 seconds/);
});

test('no pause follows the last try, and the message gives the last answer', async () => {
  const r = await withAnswers([busy(60)], () => W.getJson('https://shop.example/meta.json', 2));
  assert.equal(r.urls.length, 2);
  assert.deepEqual(r.waits, [60000]);
  assert.match(r.value.message, /No answer after retries \(last answer: HTTP 429\)/);
});
