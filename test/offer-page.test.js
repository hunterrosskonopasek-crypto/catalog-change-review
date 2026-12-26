'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const W = require('../tools/whole_store_check.js');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const page = read('whole-store-check.html'), home = read('index.html');
const LINK = /https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+/g;

test('the offer page and the free check send buyers to the same checkout', () => {
  const onPage = new Set(page.match(LINK)), onHome = new Set(home.match(LINK));
  assert.equal(onPage.size, 1);
  assert.deepEqual([...onPage], [...onHome]);
  assert.ok(home.includes('href="whole-store-check.html"'));
});

test('the offer page states the same terms as the order box on the free check', () => {
  for (const text of [page, home]) {
    assert.match(text, /\$195/);
    assert.match(text, /two business days/);
    assert.match(text, /fewer than five rows are confirmed/);
    assert.match(text, /\$750 catalog audit/);
    assert.match(text, /14 days of delivery/);
  }
});

test('the offer page runs no script and loads nothing from another site', () => {
  assert.ok(!/<script/i.test(page));
  assert.match(page, /script-src 'none'/);
  assert.ok(!/(?:src|href)="https?:\/\/(?!buy\.stripe\.com|hunterworkflowconsulting\.com|github\.com|hunterrosskonopasek-crypto\.github\.io)/.test(page));
});

test('the sample spreadsheet has the columns of a real whole-store check and names a fictional store', () => {
  const csv = read('samples/whole-store-check-sample.csv').replace(/^\ufeff/, '');
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], W.toCsv([]).trim());
  assert.equal(lines.length, 8);
  lines.slice(1).forEach(line => assert.ok(line.startsWith('northfield-supply.example,')));
  assert.match(read('samples/whole-store-check-sample-summary.txt'), /fictional store/);
});

test('every figure in the sample table on the page comes from the sample spreadsheet', () => {
  const csv = read('samples/whole-store-check-sample.csv');
  const rows = [...page.matchAll(/<tr><th scope="row">([^<]+)<\/th><td>[^<]+, \$([\d.]+)<\/td><td>[^<]+, \$([\d.]+)<\/td><td>\$([\d.]+)<\/td><td><mark>\$([\d.]+)<\/mark>/g)];
  assert.equal(rows.length, 4);
  rows.forEach(([, product, small, big, atRate, gap]) => {
    const line = csv.split('\r\n').find(l => l.includes(product));
    assert.ok(line, product);
    [small, big, atRate, gap].forEach(figure => assert.ok(line.includes(',' + figure + ','), product + ' ' + figure));
  });
});

test('qualified stores can check the evidence before paying without losing their scan', () => {
  const offer = home.match(/<aside id="order"[\s\S]*?<\/aside>/)[0];
  assert.ok(home.indexOf('id="results-summary"') < home.indexOf(offer));
  assert.ok(home.indexOf(offer) < home.indexOf('id="rows"'));
  assert.match(offer, /href="samples\/whole-store-check-sample.csv" download/);
  assert.match(offer, /href="whole-store-check.html" target="_blank" rel="noopener noreferrer"/);
  assert.match(offer, /href="#rows"/);
  assert.match(offer, /client_reference_id=packcheck_results&amp;/);
  assert.match(offer, /Only verified pack price differences count/);
});

test('the public study and offer distinguish observations from verified orders', () => {
  assert.match(page, /href="pack-price-study\/"/);
  assert.match(page, /don’t know when or why/);
  assert.doesNotMatch(page, /when they saw|within three days|half an hour/);
  assert.match(page, /live_recheck.*second read/);
  assert.match(page, /Shipping weights and shared SKUs never count/);
});
