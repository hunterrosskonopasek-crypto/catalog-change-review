'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parse, compare } = require('../importcheck.js');
function check(before, after) {
  const file = body => parse('Key,Quantity\n' + body);
  return compare(file(before), file(after), 0, 0);
}
test('two old IDs and one apparent new ID never assign a value by file order', () => {
  for (const data of ['01,3\n001,99', '001,99\n01,3']) {
    const r = check(data, '1,3');
    assert.equal(r.matched, 0);
    assert.deepEqual(r.counts, {AMBIGUOUS_KEY_SOURCE: 2, AMBIGUOUS_KEY_TARGET: 1});
    const reverse = check('1,3', data);
    assert.equal(reverse.matched, 0);
    assert.deepEqual(reverse.counts, {AMBIGUOUS_KEY_SOURCE: 1, AMBIGUOUS_KEY_TARGET: 2});
  }
});
test('an exact ID wins, but other candidates remain unresolved', () => {
  for (const old of ['01,5\n1,2','1,2\n01,5']) {
    const r = check(old, '001,2\n1,2');
    assert.equal(r.matched, 1);
    assert.deepEqual(r.counts, {AMBIGUOUS_KEY_SOURCE: 1, AMBIGUOUS_KEY_TARGET: 1});
  }
});
test('distinct original IDs retain their exact matches', () => {
  const r=check('1,2\n01,3\n1.0,4', '01,3\n1.0,4\n1,2');
  assert.equal(r.matched, 3);
  assert.deepEqual(r.counts, {});
});
test('numeric formatting changes are visible in either direction', () => {
  for (const [from,to] of [['001','1'],['1.0','1'],['0','000'],['2','02.00']]) {
    const r=check(from+',3',to+',4');
    assert.equal(r.matched, 1);
    assert.deepEqual(r.counts,{KEY_FORMAT:1, VALUE_MISMATCH:1});
    assert.deepEqual([r.findings[0].from,r.findings[0].to],[from,to]);
  }
});
test('zero is meaningful for alphanumeric codes', () => {
  assert.deepEqual(check('00A,1','A,2').counts, {MISSING_IN_TARGET:1,EXTRA_IN_TARGET:1});
});
test('duplicate records keep the first value out of every comparison', () => {
  for(const dup of ['a,2\nA,17','a,17\na,2']) {
    assert.equal(check(dup,'a,2').matched,0);
    assert.deepEqual(check(dup,'a,2').counts,{DUPLICATE_KEY_SOURCE:1});
    assert.deepEqual(check('A,2',dup).counts,{DUPLICATE_KEY_TARGET:1});
  }
  assert.equal(check('01,0\n01,2','1,7').matched,0);
});
test('a missing or excess field is never silently dropped', () => {
  assert.throws(()=>parse('K,Q\n1,3,100'),/Record 2 has 3 fields/);
  assert.throws(()=>parse('K,Q\n1,3\n2'),/Record 3 has 1 fields?/);
  assert.equal(parse('K,Q\n1,\n2,"3,000"').records.length,2);
});
test('blank keys, unmatched IDs and valid pairs remain separate', () => {
  const r=check(',5\n03,5\n9,4',',5\n3,5\n8,3');
  assert.equal(r.matched,1);
  assert.deepEqual(r.counts,{BLANK_KEY_SOURCE:1,BLANK_KEY_TARGET:1,KEY_FORMAT:1,MISSING_IN_TARGET:1,EXTRA_IN_TARGET:1});
});
