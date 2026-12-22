'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { review } = require('../recheck.js');

function file(...rows) { return [['ID', 'Qty', 'Bin'], ...rows]; }
const fixed = ['fixed', '9', 'Shelf'];
const good = file(['001', '1', 'A'], fixed);

function check(baseline, first, corrected) {
  const r = review(baseline, first, corrected);
  assert.equal(r.rows, baseline.length - 1);
  assert.equal(r.first, r.cleared + r.open);
  assert.equal(r.corrected, r.open + r.added);
  assert.equal(r.issues.length, r.first + r.added);
  const unique = new Set();
  for (const issue of r.issues) {
    assert.ok(['open', 'cleared', 'new'].includes(issue.status));
    assert.ok(Object.values(issue).every(v => typeof v === 'string'));
    const key = JSON.stringify([issue.id, issue.field]);
    assert.ok(!unique.has(key));
    unique.add(key);
  }
  for (const [status, field] of [['open','open'], ['cleared','cleared'], ['new','added']]) {
    assert.equal(r.issues.filter(i => i.status === status).length, r[field]);
  }
  return r;
}

test('reorders non-key columns and data rows independently without mutating inputs', () => {
  const reordered = [['ID','Bin','Qty'], ['fixed','Shelf','9'], ['001','A','1']];
  for (const f of [good, reordered]) {
    f.forEach(Object.freeze);
    Object.freeze(f);
  }
  const expected = {rows:2, first:0, corrected:0, cleared:0, open:0, added:0, issues:[]};
  assert.deepEqual(check(good, reordered, good), expected);
  assert.deepEqual(check(good, good, reordered), expected);
});

test('keeps literal text and links original, revised and expected cells by ID and field', () => {
  const initial = [['ID','Bin','Qty'], ['001','a','01'], ['fixed','Shelf','9']];
  const corrected = file(['fixed','9.0','Shelf'], ['001','1','A ']);
  assert.deepEqual(check(good, initial, corrected).issues, [
    {id:'001', field:'Qty', status:'cleared', before:'01', after:'1', expected:'1'},
    {id:'001', field:'Bin', status:'open', before:'a', after:'A ', expected:'A'},
    {id:'fixed', field:'Qty', status:'new', before:'9', after:'9.0', expected:'9'}
  ]);
});

test('never guesses IDs by numeric value or case', () => {
  const f = file(['1','1','A'], ['Fixed','9','Shelf']);
  const r = check(good, f, good);
  assert.equal(r.cleared, 4);
  assert.equal(r.corrected, 0);
  assert.ok(r.issues.every(i => i.field === '(record)'));
});

test('a missing correction row never clears a previous field, even a literal marker', () => {
  const baseline = file(['x','(record missing)',''], fixed);
  const first = file(['x','','0'], fixed);
  const r = check(baseline, first, file(fixed));
  assert.equal(r.first, 2);
  assert.equal(r.open, 2);
  assert.equal(r.added, 1);
  assert.equal(r.cleared, 0);
  assert.ok(r.issues.some(i => i.field === '(record)' && i.status === 'new' && i.after === 'missing'));
});

test('a missing row clears only on an exact return', () => {
  const absent = file(fixed);
  const wrong = file(['001','0','B'], fixed);
  assert.equal(check(good, absent, good).cleared, 1);
  assert.equal(check(good, absent, absent).open, 1);
  const r = check(good, absent, wrong);
  assert.equal(r.open, 1);
  assert.equal(r.added, 2);
  assert.equal(r.cleared, 0);
  assert.deepEqual(r.issues[0],{id:'001',field:'(record)',status:'open',before:'missing',
    after:'present with differences',expected:'present'});
  assert.ok(r.issues.slice(1).every(i => i.before === '(record missing)'));
});

test('one issue per extra ID, including edited extras, removals and new extras', () => {
  const initial = file(fixed, ['x','1','A'], ['y','3','C']);
  const corrected = file(fixed, ['z','1','D'], ['x','2','B']);
  const r = check(file(fixed), initial, corrected);
  assert.deepEqual(r.issues.map(i => [i.id,i.field,i.status]),
    [['x','(record)','open'],['y','(record)','cleared'],['z','(record)','new']]);
});

test('enumerates all first and correction combinations for one two-field record', () => {
  const states = [null, ['1','A'], ['1',''], ['0','A'], ['0','B'], ['2','C']];
  const make = state => state ? file(['001',...state],fixed) : file(fixed);
  for (const before of states) for (const after of states) {
    const r = check(good, make(before), make(after));
    const wrong = state => state ? Number(state[0] !== '1') + Number(state[1] !== 'A') : 1;
    const held = !after && before ? wrong(before) : !before && after && wrong(after) ? 1 : 0;
    assert.equal(r.first, wrong(before));
    assert.equal(r.corrected, wrong(after) + held);
    assert.equal(check(good,make(before),good).corrected, 0);
  }
});

test('accepts literal multiline, punctuation, property-like IDs and formula-like values', () => {
  const baseline = [['ID','__proto__','constructor'], ['__proto__','<img>','\t\r\n'], ['constructor','','=1+1']];
  const first = baseline.map(row => row.slice());
  first[1][1] = '<script>';
  first[2][2] = '=2';
  const r = check(baseline, first, baseline);
  assert.equal(r.cleared, 2);
  assert.equal(r.issues[0].before, '<script>');
  assert.equal(r.issues[1].expected, '=1+1');
});

test('rejects missing, repeated, shifted or ambiguous columns in every position', () => {
  for (const headers of [['ID','Qty','qty'], ['ID','Qty','Ｑｔｙ'], ['ID','','Bin'], [' ID','Qty','Bin'],
      ['ID','Qty','Bin '], ['ID','(record)','Bin'], ['ID','Qty','B\u200bin'], ['ID','Qty','Bin\nX'],
      ['ID','Qty','x'.repeat(101)], ['ID','Q','Q'], ['ID','old','other'], ['Qty','ID','Bin']]) {
    const bad = [headers, fixed];
    for (const args of [[bad,good,good],[good,bad,good],[good,good,bad]]) {
      assert.throws(() => review(...args), /header|column/i);
    }
  }
});

test('rejects missing, padded, invisible or duplicate IDs without echoing data', () => {
  for (const id of ['', 'X ', ' X', 'x\u202ey', 'x\tz', 'x\ny', '\u200b', 'fixed', 'x'.repeat(241)]) {
    const bad = file(fixed, [id,'secret','value']);
    for (const args of [[bad,good,good],[good,bad,good],[good,good,bad]]) {
      assert.throws(() => review(...args), e => /ID/.test(e.message) && !e.message.includes('secret'));
    }
  }
  assert.throws(() => review(good, file(['É','1','A'],['E\u0301','1','B']), good), /ambiguous/);
});

test('rejects malformed input, sparse cells, controls, unpaired surrogates and non-strings', () => {
  for (const bad of [null, undefined, 'csv', [], [good[0]], [null,fixed], [['ID'],['A']],
      file(null), file([]), file(['X',,'A']), file(['X','Y']), file(['X','1','A','']),
      ...[0,{},[],true,null,undefined,'\ufffd','\0','\ud800','\udc00'].map(v => file(['A',v,'Z']))]) {
    assert.throws(() => review(good,good,bad));
  }
  assert.equal(check(good,good,file(['001','📦','A'],fixed)).added,1);
});

test('enforces limits at the row, column, cell and file boundaries', () => {
  const many = [['A','B'], ...Array.from({length:3000}, (_,i) => [String(i),'1'])];
  assert.equal(check(many,many,many).rows,3000);
  assert.throws(() => review(many, many, [...many,['3000','1']]), /3,000/);
  const columns = Array.from({length:33},(_,i) => 'field'+i);
  assert.throws(() => review([columns,columns],good,good), /32/);
  const long = [['H'.repeat(100),'B'],['A'.repeat(240),'X'.repeat(12000)]];
  assert.equal(check(long,long,long).first,0);
  assert.throws(() => review(good,good,file(['a','0','v'.repeat(12001)])), /12,000/);
  const large = file(...Array.from({length:334},(_,i) => [String(i),'a'.repeat(12000),'']));
  assert.throws(() => review(good,large,good), /4,000,000/);
});

test('runs standalone in a browser-like context with no DOM, storage or network capabilities', () => {
  const context = {window:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../recheck.js'),'utf8'),context);
  assert.deepEqual(Object.keys(context.window), ['HWCRecheck']);
  const initial = file(fixed);
  assert.deepEqual(JSON.parse(JSON.stringify(context.window.HWCRecheck.review(good,initial,good))),
    review(good,initial,good));
});
