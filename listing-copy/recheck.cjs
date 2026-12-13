#!/usr/bin/env node
'use strict';
// Compare prepared copies locally. Return position references only, even on error.
const fs = require('node:fs');
const engine = require('./pack-copy.js');

function readRows(filename) {
  if (!fs.lstatSync(filename).isFile()) throw Error();
  const fd = fs.openSync(filename, 'r');
  try {
    const first = fs.fstatSync(fd);
    if (!first.isFile() || first.size > 262144) throw Error();
    const bytes = Buffer.alloc(first.size + 1);
    let n = 0;
    while (n < bytes.length) {
      const chunk = fs.readSync(fd, bytes, n, bytes.length - n, n);
      if (!chunk) break;
      n += chunk;
    }
    const last = fs.fstatSync(fd);
    if (n !== first.size || last.size !== n || last.mtimeMs !== first.mtimeMs) throw Error();
    return {file:fs.fstatSync(fd, {bigint:true}), rows:engine.parse(
      new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0,n)))};
  } finally {
    fs.closeSync(fd);
  }
}

function index(rows) {
  const exact = new Map(), folded = new Set();
  rows.forEach((row, i) => {
    const key = row.sku.toLowerCase();
    if (folded.has(key)) throw Error();
    folded.add(key);
    exact.set(row.sku, i + 1);
  });
  return exact;
}

function compare(original, revised) {
  const a = index(original), b = index(revised);
  const counts = {added:0, removed:0, reference_changed:0, regressed:0, unresolved:0,
                  now_matching:0, still_matching:0};
  const records = [];
  function record(before, after, outcome) {
    counts[outcome]++;
    records.push([before || '', after || '', before ? original[before-1].status : '',
      after ? revised[after-1].status : '', outcome]);
  }
  for (const [sku, i] of a) {
    const j = b.get(sku);
    if (!j) { record(i, null, 'removed'); continue; }
    const x = original[i-1], y = revised[j-1];
    if (x.expected !== y.expected) record(i, j, 'reference_changed');
    else if (y.status === 'match') record(i, j, x.status === 'match' ? 'still_matching' : 'now_matching');
    else record(i, j, x.status === 'match' ? 'regressed' : 'unresolved');
  }
  for (const [sku, j] of b) if (!a.has(sku)) record(null, j, 'added');
  const review = records.length - counts.now_matching - counts.still_matching;
  return {summary:{original:original.length, revised:revised.length, ...counts, review}, records};
}

function main(args) {
  const report = args[0] === '--report';
  if (report) args.shift();
  if (args.length !== 2 || args.some(x => !x || x.startsWith('-'))) {
    console.error('Use node listing-copy/recheck.cjs [--report] original.csv revision.csv');
    return 2;
  }
  const a = readRows(args[0]), b = readRows(args[1]);
  if (a.file.dev === b.file.dev && a.file.ino === b.file.ino) throw Error();
  const result = compare(a.rows, b.rows);
  if (report) {
    const lines = ['original_row,revised_row,original_result,revised_result,review_status',
      ...result.records.map(row => row.join(','))];
    process.stdout.write(lines.join('\r\n') + '\r\n');
  } else {
    console.log(JSON.stringify(result.summary));
  }
  return result.summary.review ? 1 : 0;
}

try { process.exitCode = main(process.argv.slice(2)); }
catch {
  console.error('Cannot compare these files. Use two separate saved UTF-8 template exports with unique SKUs, including across letter case within each file.');
  process.exitCode = 2;
}
