#!/usr/bin/env node
/* Price changes between two reads of a store's public product list.

   A store's public list shows today's prices only. Once a price update has gone in, nothing
   public says what a price was before, so the earlier read has to be saved while it is still
   the current one. `snapshot` saves a dated read; `compare` sets two reads of the same store
   side by side: which prices moved, by how much, which did not move at all (by brand), and
   which pack and price rows are new or gone since the earlier read.

   Usage:
     node tools/price_changes.js snapshot yourstore.com [--out DIR] [--max-pages N]
     node tools/price_changes.js snapshot --list stores.txt [--out DIR] [--max-pages N] [--pause SECONDS]
     node tools/price_changes.js compare BEFORE.json.gz AFTER.json.gz [--out DIR]
     node tools/price_changes.js compare DIR/yourstore.com [--out DIR]   (oldest and newest read in that folder)

   It reads public data only and changes nothing in the store. A price that did not move is a
   fact about the listing, not a verdict: a store can hold a price on purpose. No dependencies
   beyond Node 18+. */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const P = require(fs.existsSync(path.join(__dirname, '..', 'packcheck.js')) ? '../packcheck.js' : './packcheck.js');
const W = require('./whole_store_check.js');

const FORMAT = 'price-snapshot-1';
const NO_BRAND = '(no brand listed)';
const sleep = ms => new Promise(done => setTimeout(done, ms));

/* Keep everything the pack check reads and drop the pictures, which are most of a feed's size. */
function trim(products) {
  return (products || []).filter(p => p && Array.isArray(p.variants)).map(p => {
    const copy = Object.assign({}, p);
    delete copy.images;
    delete copy.image;
    copy.variants = p.variants.map(v => {
      const kept = Object.assign({}, v);
      delete kept.featured_image;
      return kept;
    });
    return copy;
  });
}

function makeSnapshot(host, name, products, readAt, complete) {
  return { format: FORMAT, host, name: name || '', readAt, complete: Boolean(complete), products: trim(products) };
}

/* 2026-12-25T05:50:11.000Z -> 2026-12-25T0550Z */
function stamp(iso) { return iso.slice(0, 10) + 'T' + iso.slice(11, 13) + iso.slice(14, 16) + 'Z'; }
function fileFor(dir, host, readAt) {
  return path.join(dir, host.replace(/[^a-z0-9.-]/gi, '_'), stamp(readAt) + '.json.gz');
}

function save(file, snapshot) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(snapshot)));
}

function load(file) {
  const raw = fs.readFileSync(file);
  const snapshot = JSON.parse(file.endsWith('.gz') ? zlib.gunzipSync(raw).toString('utf8') : raw.toString('utf8'));
  if (!snapshot || snapshot.format !== FORMAT || !Array.isArray(snapshot.products)) throw new Error('Not a saved price read: ' + file);
  return snapshot;
}

function variantIndex(snapshot) {
  const found = new Map();
  snapshot.products.forEach(p => p.variants.forEach(v => {
    const id = String(v.id);
    if (!found.has(id)) found.set(id, { p, v });
  }));
  return found;
}

function variantLabel(v) {
  const parts = [v.option1, v.option2, v.option3].filter(x => x !== null && x !== undefined && x !== '' && x !== 'Default Title');
  return parts.join(' / ');
}

function median(list) {
  if (!list.length) return NaN;
  const sorted = list.slice().sort((a, b) => a - b), mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function compareAt(v) {
  const raw = v.compare_at_price;
  if (raw === null || raw === undefined || raw === '') return '';
  const c = W.cents(raw);
  return Number.isFinite(c) && c > 0 ? (c / 100).toFixed(2) : '';
}

/* The pack and price rows of one read, keyed so the same row can be found in another read. */
function priceRows(snapshot) {
  const rows = new Map();
  const result = P.analyze(snapshot.products, snapshot.host);
  result.items.forEach(it => it.issues.forEach(f => {
    if (!W.PRICE_KINDS.includes(f.kind)) return;
    const gap = W.gapCents(f.small, f.big);
    rows.set([it.handle, it.variantGroup || '', f.kind, f.small.label, f.big.label].join('\u0001'),
      { handle: it.handle, product: it.product, url: it.url, kind: f.kind, check: f.label, text: f.text, gap: Number.isFinite(gap) ? gap : 0 });
  }));
  return rows;
}

/* Variants are matched by id, which a store keeps when it edits a price. A variant that was
   deleted and made again gets a new id and shows up as one row gone and one row new. */
function compareSnapshots(before, after) {
  if (before.host !== after.host) throw new Error('These reads are of different stores: ' + before.host + ' and ' + after.host);
  if (Date.parse(before.readAt) > Date.parse(after.readAt)) { const swap = before; before = after; after = swap; }
  const left = variantIndex(before), right = variantIndex(after);
  const counts = { before: left.size, after: right.size, both: 0, up: 0, down: 0, same: 0, unreadable: 0,
    onlyBefore: 0, onlyAfter: 0, compareAtEdits: 0 };
  const changes = [], brands = new Map();
  left.forEach((old, id) => {
    const now = right.get(id);
    if (!now) { counts.onlyBefore++; return; }
    counts.both++;
    const name = String(now.p.vendor || old.p.vendor || '').trim() || NO_BRAND;
    const brand = brands.get(name) || { brand: name, variants: 0, up: 0, down: 0, same: 0, unreadable: 0, pcts: [] };
    brands.set(name, brand);
    brand.variants++;
    const was = W.cents(old.v.price), is = W.cents(now.v.price);
    const refWas = compareAt(old.v), refIs = compareAt(now.v);
    if (refWas !== refIs) counts.compareAtEdits++;
    if (!Number.isFinite(was) || !Number.isFinite(is) || was <= 0 || is <= 0) { counts.unreadable++; brand.unreadable++; return; }
    if (was === is) {
      counts.same++; brand.same++;
      if (refWas === refIs) return;
    } else {
      const direction = is > was ? 'up' : 'down';
      counts[direction]++; brand[direction]++;
      brand.pcts.push((is - was) / was * 100);
    }
    changes.push({
      store: after.host, product: now.p.title, product_url: 'https://' + after.host + '/products/' + now.p.handle,
      brand: name === NO_BRAND ? '' : name, variant: variantLabel(now.v), sku: now.v.sku || '',
      price_before: (was / 100).toFixed(2), price_after: (is / 100).toFixed(2),
      change: ((is - was) / 100).toFixed(2), change_pct: ((is - was) / was * 100).toFixed(1),
      compare_at_before: refWas, compare_at_after: refIs, _abs: Math.abs(is - was)
    });
  });
  right.forEach((now, id) => { if (!left.has(id)) counts.onlyAfter++; });

  const byBrand = [...brands.values()].map(b => ({
    brand: b.brand, variants: b.variants, up: b.up, down: b.down, same: b.same, unreadable: b.unreadable,
    typicalPct: b.pcts.length ? Math.round(median(b.pcts) * 10) / 10 : null
  })).sort((a, b) => b.variants - a.variants || a.brand.localeCompare(b.brand));

  const then = priceRows(before), now = priceRows(after);
  const listedNow = new Set(after.products.map(p => p.handle));
  const listedThen = new Set(before.products.map(p => p.handle));
  const pack = { fresh: [], gone: [], both: 0 };
  now.forEach((row, key) => {
    if (then.has(key)) pack.both++;
    else pack.fresh.push(Object.assign({ listedBefore: listedThen.has(row.handle) }, row));
  });
  then.forEach((row, key) => { if (!now.has(key)) pack.gone.push(Object.assign({ stillListed: listedNow.has(row.handle) }, row)); });
  pack.fresh.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  pack.gone.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));

  changes.sort((a, b) => b._abs - a._abs);
  return { host: after.host, name: after.name || before.name || '', before: before.readAt, after: after.readAt,
    complete: before.complete && after.complete, counts, byBrand, changes, pack };
}

const COLUMNS = ['store', 'product', 'product_url', 'brand', 'variant', 'sku', 'price_before', 'price_after', 'change', 'change_pct',
  'compare_at_before', 'compare_at_after'];

function toCsv(report) {
  return [COLUMNS.join(',')].concat(report.changes.map(r => COLUMNS.map(c => W.csvCell(r[c])).join(','))).join('\r\n') + '\r\n';
}

const n = x => Number(x).toLocaleString('en-US');
const when = iso => iso.slice(0, 16).replace('T', ' ') + ' UTC';
function signed(pct) { return (pct > 0 ? '+' : '') + pct.toFixed(1) + '%'; }

function brandLine(b) {
  const moved = b.up + b.down;
  if (!moved) return '  ' + b.brand + ': ' + n(b.variants) + ' prices, none changed';
  const parts = [];
  if (b.up) parts.push(n(b.up) + ' up');
  if (b.down) parts.push(n(b.down) + ' down');
  if (b.same) parts.push(n(b.same) + ' unchanged');
  return '  ' + b.brand + ': ' + n(b.variants) + ' prices, ' + parts.join(', ') +
    (b.typicalPct === null ? '' : ' (typical change ' + signed(b.typicalPct) + ')');
}

function summaryText(report, brandLimit = 25) {
  const c = report.counts, lines = [];
  lines.push('Price changes: ' + (report.name ? report.name + ' (' + report.host + ')' : report.host));
  lines.push('Between the reads of ' + when(report.before) + ' and ' + when(report.after) + '. Public product list only. Nothing in the store was changed.');
  if (!report.complete) lines.push('One of the two reads stopped before the end of the list, so products past that point are not compared.');
  lines.push('');
  lines.push('Prices in both reads: ' + n(c.both) + ' (of ' + n(c.before) + ' then and ' + n(c.after) + ' now)');
  lines.push('Went up: ' + n(c.up) + '. Went down: ' + n(c.down) + '. Unchanged: ' + n(c.same) + '.' +
    (c.unreadable ? ' Not comparable (blank or zero price): ' + n(c.unreadable) + '.' : ''));
  if (c.compareAtEdits) lines.push('Compare-at price edited: ' + n(c.compareAtEdits));
  lines.push('Only in the earlier read: ' + n(c.onlyBefore) + '. Only in the later read: ' + n(c.onlyAfter) + '.');
  lines.push('');
  if (report.byBrand.length > 1 || (report.byBrand[0] && report.byBrand[0].brand !== NO_BRAND)) {
    lines.push('By brand, as the store lists it, largest first:');
    report.byBrand.slice(0, brandLimit).forEach(b => lines.push(brandLine(b)));
    if (report.byBrand.length > brandLimit) lines.push('  ... and ' + n(report.byBrand.length - brandLimit) + ' smaller brands');
    lines.push('');
  }
  const p = report.pack;
  const goneListed = p.gone.filter(r => r.stillListed).length;
  lines.push('Pack and price rows, by the same rules as the free check:');
  lines.push('  New since the earlier read: ' + p.fresh.length);
  lines.push('  Gone since the earlier read: ' + p.gone.length + (p.gone.length ? ' (' + goneListed + ' on products still listed, ' +
    (p.gone.length - goneListed) + ' on products no longer listed)' : ''));
  lines.push('  In both reads: ' + p.both);
  if (p.fresh.length) {
    lines.push('');
    lines.push('Largest new rows:');
    p.fresh.slice(0, 10).forEach((r, i) => lines.push((i + 1) + '. ' + r.product + ': ' + r.text +
      (r.gap ? ' Gap $' + (Math.abs(r.gap) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }) + '.' : '')));
  }
  lines.push('');
  lines.push('Limits: prices are matched by the store\'s own variant id. A variant deleted and made again counts as one gone and one new.');
  lines.push('This reads the public listing only. It cannot see costs, wholesale price lists, discounts or draft products.');
  lines.push('An unchanged price is a fact about the listing, not a finding. Check it against the supplier notice before drawing a conclusion.');
  return lines.join('\n') + '\n';
}

async function snapshotStore(domain, outDir, maxPages, log) {
  const { host, meta } = await W.findHost(domain);
  const readAt = new Date().toISOString();
  const { products, complete, stopped } = await W.readAll(host, maxPages, log);
  if (!complete && stopped === 'list limit') await W.readCollections(host, products, 600, log);
  const snapshot = makeSnapshot(host, meta && meta.name, products, readAt, complete);
  const file = fileFor(outDir, host, readAt);
  save(file, snapshot);
  return { host, file, products: snapshot.products.length, variants: snapshot.products.reduce((sum, p) => sum + p.variants.length, 0), complete };
}

/* The oldest and the newest saved read in one store's folder. */
function pair(dir) {
  const files = fs.readdirSync(dir).filter(f => /^\d{4}-\d{2}-\d{2}T\d{4}Z\.json(\.gz)?$/.test(f)).sort();
  if (files.length < 2) throw new Error('Two saved reads are needed to compare; ' + dir + ' has ' + files.length + '.');
  return [path.join(dir, files[0]), path.join(dir, files[files.length - 1])];
}

async function run(argv) {
  const args = argv.slice(2), command = args[0];
  const flags = ['--out', '--max-pages', '--list', '--pause'];
  const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const plain = args.slice(1).filter((a, i, all) => !a.startsWith('--') && !flags.includes(all[i - 1]));
  const outDir = opt('--out') || '.';
  const log = msg => console.error(msg);

  if (command === 'snapshot') {
    const maxPages = parseInt(opt('--max-pages') || '40', 10);
    const pause = Math.max(2, parseInt(opt('--pause') || '5', 10)) * 1000;
    const list = opt('--list');
    const domains = (list ? fs.readFileSync(list, 'utf8').split(/\r?\n/) : plain)
      .map(line => P.normalizeDomain(line.split('#')[0].trim())).filter(Boolean);
    if (!domains.length) throw new Error('Name a store, or a file with one store per line after --list.');
    const done = [];
    for (const domain of [...new Set(domains)]) {
      try {
        const saved = await snapshotStore(domain, outDir, maxPages, list ? null : log);
        done.push(saved);
        console.log('saved ' + saved.host + ': ' + n(saved.products) + ' products, ' + n(saved.variants) + ' prices' +
          (saved.complete ? '' : ' (the read stopped early)') + ' -> ' + saved.file);
      } catch (err) { console.log('skipped ' + domain + ': ' + err.message); }
      if (list) await sleep(pause);
    }
    console.log('Saved ' + done.length + ' of ' + new Set(domains).size + ' stores.');
    return;
  }

  if (command === 'compare') {
    if (!plain.length) throw new Error('Name two saved reads, or one store folder.');
    const files = plain.length === 1 && fs.statSync(plain[0]).isDirectory() ? pair(plain[0]) : plain.slice(0, 2);
    if (files.length < 2) throw new Error('Two saved reads are needed to compare.');
    const report = compareSnapshots(load(files[0]), load(files[1]));
    fs.mkdirSync(outDir, { recursive: true });
    const stem = path.join(outDir, report.host.replace(/[^a-z0-9.-]/gi, '_') + '-price-changes');
    fs.writeFileSync(stem + '.csv', '\ufeff' + toCsv(report));
    const summary = summaryText(report);
    fs.writeFileSync(stem + '-summary.txt', summary);
    process.stdout.write(summary);
    log('Wrote ' + stem + '.csv and ' + stem + '-summary.txt');
    return;
  }

  console.error('Usage: node tools/price_changes.js snapshot yourstore.com [--out DIR]\n' +
    '       node tools/price_changes.js snapshot --list stores.txt [--out DIR]\n' +
    '       node tools/price_changes.js compare BEFORE.json.gz AFTER.json.gz [--out DIR]\n' +
    '       node tools/price_changes.js compare DIR/yourstore.com [--out DIR]');
  process.exit(2);
}

module.exports = { trim, makeSnapshot, stamp, fileFor, save, load, compareSnapshots, toCsv, summaryText, brandLine, pair, median, COLUMNS, FORMAT };
if (require.main === module) run(process.argv).catch(err => { console.error('Stopped: ' + err.message); process.exit(1); });
