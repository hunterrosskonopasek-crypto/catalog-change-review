'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../packcheck');
const head='URL handle,Title,Option1 name,Option1 value,Price,SKU,Weight value (grams),Requires shipping';
const legacy='Handle,Title,Option1 Name,Option1 Value,Variant Price,Variant SKU,Variant Grams,Variant Requires Shipping';
const first='refill,"Refill, 12 oz",Pack,Each,8.50,0017,240,true';
const last='refill,,,Case of 12,8.50,0018,2880,true';
const csv=[head,first,last].join('\r\n');
const parse=P.fromCsv;
const compare=(a,b)=>P.compareExports(parse(a),parse(b));
test('legacy and current price / SKU / gram / shipping names identify the same variants',()=>{
  const a=parse(csv)[0];assert.equal(a.variants[0].sku,'0017');
  assert.equal(P.analyze([a],'').items[0].issues[0].kind,'same_price');
  assert.deepEqual(compare(csv,csv.replace(head,legacy)).counts,{same:2,edited:0,earlier:0,later:0});
});
test('one edited variant can change price and SKU at once',()=>{
  const next=csv.replace('8.50,0018','85,0017');
  const r=compare(csv,next);
  assert.equal(r.counts.edited,1);
  assert.deepEqual(r.changes.map(x=>[x.field,x.from,x.to,x.oldRow,x.newRow]),
     [['Price','8.50','85.00',3,3],['SKU','0018','0017',3,3]]);
  assert.deepEqual(P.analyze(parse(next),'').items[0].issues.map(x=>x.kind),['same_sku']);
  assert.equal(P.parseCsv(P.changeCsv(r)).length,3);
});
test('different row order and numeric formatting are immaterial',()=>{
  assert.equal(compare(csv,[head,last,first.replace('8.50','8.5').replace('240','240.0')].join('\n')).changes.length,0);
});
test('a missing or renamed option is unpaired, never resolved',()=>{
  assert.deepEqual(compare(csv,csv.replace('Case of 12','Pack of 12')).counts,{edited:0,same:1,earlier:1,later:1});
  assert.equal(compare(csv,[head,first].join('\n')).counts.earlier,1);
  assert.equal(compare(csv,csv.replace('Pack,Each','Count,Each')).counts.earlier,2);
});
test('identical labels in different option columns cannot collide',()=>{
  const input='Handle,Option1 Value,Option2 Value,Price\nx,a / b,c,2\nx,a,b / c,2';
  assert.equal(compare(input,input).counts.same,2);
});
test('weight, shipping and empty SKU changes remain visible',()=>{
  const r=compare(csv,csv.replace('0018,2880,true',',,false'));
  assert.deepEqual(r.changes.map(x=>x.field),['SKU','Grams','Requires shipping']);
});
test('no fuzzy pairing on different exports',()=>{
  assert.throws(()=>compare(csv,csv.replace('SKU','Variant barcode')),/same columns/);
});
test('uses only base price, never the market or compare-at column',()=>{
  const sample='URL handle,Option1 value,Price / USA,Compare-at price,Price\nbrush,Each,8,9,7';
  assert.equal(parse(sample)[0].variants[0].price,'7');
  assert.throws(()=>parse(sample.replace(',Price\n',',Cost\n')),/Shopify product export/);
});
test('text cells and changes have spreadsheet protection, including after spaces',()=>{
  const v=csv.replace('"Refill, 12 oz"','" +Refill"');
  assert.match(P.toCsv(P.analyze(parse(v),''),''),/'\+Refill/);
  assert.match(P.changeCsv(compare(csv,csv.replace('0018','  +Refill'))),/'  \+Refill/);
  const r=compare(csv,csv.replace('0018','@SKU'));
  assert.match(P.changeCsv(r),/'@SKU/);
});
test('two flagged colors count as one product and two checks',()=>{
  const text='Handle,Option1 Value,Option2 Value,Price\nsoap,Each,red,3\nsoap,Pack of 5,red,3\nsoap,Each,blue,7\nsoap,Pack of 5,blue,7';
  const result=P.analyze(parse(text),'');
  assert.equal(result.stats.flagged,1);assert.equal(result.items.length,2);
  assert.equal(result.stats.issues,2);
});
test('handles and SKU names can be ordinary property names',()=>{
  const a=csv.replaceAll('refill','constructor').replace('0017','constructor').replace('0018','constructor');
  assert.equal(P.analyze(parse(a),'').items[0].issues.length,2);
});
for (const [name,input] of Object.entries({
  ambiguous:csv.replace('Price,SKU','Price,Variant Price'),
  duplicate:csv+'\n'+last,
  lostHandle:csv.replace('refill,,,',',,,'),
  malformed:csv.replace('8.50','bad'),
  blankPrice:csv.replace('8.50',''),
  unclosed:csv+'"',
  width:csv+',unexpected',
  badShip:csv.replace('true','maybe'),
  badWeight:csv.replace('240','NaN'),
  empty:head+'\n,,,,,,,'
})) test('reject '+name,()=>assert.throws(()=>parse(input)));
