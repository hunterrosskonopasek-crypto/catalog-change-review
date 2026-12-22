'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const v = require('../inventory-value'), ic = require('../importcheck');
const header='Part ID,On hand,Unit cost,Currency,UOM';
function check(left,right,h=header,k=h) {
  const a=ic.parse(h+'\n'+left), b=ic.parse(k+'\n'+right);
  return v.analyze(a,b,0,0,[1,1],ic.compare(a,b,0,0));
}
const a='A,32,45,USD,ea\nB,16,15,USD,ea', b='B,24,15,USD,ea\nA,24,45,USD,ea';
test('an offsetting quantity hides a value change',()=>{
  const r=check(a,b);
  assert.equal(r.code,'USD');assert.equal(v.format(r.before),'1,680.00');
  assert.equal(v.format(r.net),'−240.00');assert.equal(r.qtyEffect,r.net);assert.equal(r.costEffect,0n);
  assert.deepEqual(r.top.map(row=>row.id),['A','B']);
});
test('count and cost movements explain net without a double count',()=>{
  const r=check('A,5,20,CAD,ea','A,8,15,CAD,ea');
  assert.equal(v.format(r.qtyEffect,true),'+60.00');assert.equal(v.format(r.costEffect),'−40.00');
  assert.equal(v.format(r.net),'20.00');assert.equal(r.after-r.before,r.costEffect+r.qtyEffect);
  assert.equal(check('A,1,30,USD,ea','A,3,10,USD,ea').offset,1);
});
test('fractional values are kept exactly and negative stock can reverse direction',()=>{
  assert.equal(v.format(check('A,0,0,USD,ea','A,0.000001,0.000001,USD,ea').net),'0.000000000001');
  assert.equal(v.format(check('A,-4,4.99,USD,ea','A,-5,5.10,USD,ea').net),'−5.54');
});
test('order does not matter and five rows do not limit the sum',()=>{
  const make=q=>Array.from({length:16},(_,i)=>[i,q,i+1,'USD','ea'].join(',')).join('\n');
  const r=check(make(0),make(1));
  assert.equal(r.top.length,5);assert.equal(r.top[0].id,'15');assert.equal(v.format(r.net),'136.00');assert.equal(r.changed,16);
});
for (const [reason,rows] of [
  ['currency',b.replace('USD','CAD')], ['currency',b.replace('USD','')],
  ['basis',b.replace('ea','case')],['basis',b.replace('ea','')],
  ['keys',b.replace('A,','B,')],['keys',b.replace('A,','C,')],['keys',b.replace('A,',',')],
  ['numbers',b.replace('45','-1')],['numbers',b.replace('45','')],['numbers',b.replace('45','3e1')],
  ['numbers',b.replace('45','0.0000009')], ['numbers',b.replace('45','"$45"')]
]) test('withhold '+reason+' for '+JSON.stringify(rows),()=>assert.equal(check(a,rows).hold,reason));
test('reject changed ID formats and ambiguous prices',()=>{
  assert.equal(check('001,3,2,USD,ea','1,3,2,USD,ea').hold,'keys');
  assert.equal(check('A,3,2,1','A,3,2,1','ID,Qty,Unit cost,Cost per unit').hold,'cost');
  assert.equal(check(a,b,header,header.replace('Unit cost','Cost')).hold,'cost');
  assert.equal(check(a,b,header.replace('On hand','Amount')),null);
  assert.equal(check(a,b,header.replace('Unit cost','List price')),null);
});
test('reordered columns and missing basis',()=>{
  const h='ID,Qty,Unit cost,Unit,Pack size';
  assert.equal(check('a,1,2,EA,10','a,1,2,10,EA',h,'ID,Qty,Unit cost,Pack size,Unit').net,0n);
  assert.equal(check('a,1,2,EA,10','a,1,2,EA',h,'ID,Qty,Unit cost,Unit').hold,'basis');
  assert.equal(check('a,1,2,EA,10','a,1,2,EA,20',h).hold,'basis');
});
