'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../packcheck');
const B = require('../brief');
const data = (amount, header='Compare-at price', other='6', reorder=false) => {
  let rows = ['tags,Pack,6 Pack,'+other+(header?','+amount:''),'tags,Pack,12 Pack,15'+(header?',':'')];
  if(reorder) rows.reverse();
  return P.fromCsv(['Handle,Option1 name,Option1 value,Price'+(header?','+header:'')].concat(rows).join('\n'));
};
const check=(a,b)=>P.compareExports(data(a),data(b));
test('a reference-only edit changes the pricing decision with the same shelf prices',()=>{
  const a=data('9.00'), b=data('7','Variant Compare At Price','6.0',true);
  const r=P.compareExports(a,b);
  assert.deepEqual(r.counts,{same:1,edited:1,earlier:0,later:0});
  assert.equal(r.compareAtEdits,1);
  assert.equal(r.compareAtCoverage,'both');
  assert.deepEqual(P.parseCsv(P.changeCsv(r))[1].slice(-5),['2','3','Compare-at price','9.00','7.00']);
  assert.deepEqual([a,b].map(d=>P.priceContext(P.analyze(d)).groups[0].status),['sensitive','persists']);
});
test('whitespace, padding and fractional zeroes do not count as edits',()=>{
  for(const [a,b] of [['009.0','9.00'],['7',' 7.0 '],['0','0.00'],['','']]) assert.equal(check(a,b).compareAtEdits,0);
});
test('a blank, zero, missing column and removed reference are distinguishable',()=>{
  for (const [a,b] of [['','0'],['7',''],['','8'],['7','0']]) assert.equal(check(a,b).compareAtEdits,1);
  const no=data('',''), yes=data('7');
  for(const [a,b,coverage] of [[no,no,'neither'],[no,yes,'revised'],[yes,no,'original']]){
    const r=P.compareExports(a,b);
    assert.equal(r.compareAtCoverage,coverage);
    assert.equal(r.compareAtEdits,0);
    assert.equal(r.fields.includes('Compare-at price'),false);
    assert.deepEqual(r.changes,[]);
  }
});
test('base price and compare-at edits on one variant keep separate line items',()=>{
  const r=P.compareExports(data('7'),data('8','Compare-at price','5'));
  assert.equal(r.counts.edited,1);
  assert.deepEqual(r.changes.map(x=>x.field),['Price','Compare-at price']);
});
test('invalid source values are retained for review, neutralized in the spreadsheet',()=>{
  for(const text of ['=7+1','\u200B@SUM(1)','＋1','7.001','-5','1e4']){
    const row=P.parseCsv(P.changeCsv(check('8',text)))[1];
    assert.equal(row.at(-1),/^[7-9]|^1/.test(text)?text:"'"+text);
    assert.equal(P.priceContext(P.analyze(data(text))).unclear,1);
  }
});
test('team brief and inquiry carry only the count and any coverage gap',()=>{
  const input={products:1,variants:2,flagged:1,revised:true,compareAtEdits:1,privateId:'secret-id'};
  const b=B.build(input);
  assert.match(b.message,/Compare-at price edits: 1/);
  assert.doesNotMatch(B.file(b)+b.message,/secret-id/);
  assert.match(B.file(b),/supplier-bid-comparison/);
  assert.doesNotMatch(B.build({...input,example:true}).message,/Compare-at price edits/);
  assert.match(B.build({...input,compareAtEdits:0,compareAtGap:true}).limits,/Only one file/);
});
