'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const P = require('../packcheck'), W = require('../tools/whole_store_check');
const entry = (i, ref) => ({
  handle:'item-'+i,title:'Stationery '+i,options:[{name:'Pack'}],
  variants:[{id:2*i+1,option1:'6 pack',price:'6.00',compare_at_price:ref,available:true},
    {id:2*i+2,option1:'12 pack',price:'15.00',compare_at_price:null,available:true}]
});
test('a product only clears when all of its warnings clear',()=>{
  const p = P.priceContext(P.analyze([entry(1,'9'),entry(2,'7'),entry(3,null),entry(4,'4')]));
  assert.deepEqual(P.productCounts(p),{total:4,allClear:1,stillFlagged:1,unresolved:2});
  p.groups.push({...p.groups.find(g=>g.handle==='item-2'),handle:'item-1'});
  assert.deepEqual(P.productCounts(p),{total:4,allClear:0,stillFlagged:2,unresolved:2});
});
test('the store summary keeps only confirmed price comparisons that still need review in its examples',()=>{
  const report=P.analyze([entry(1,'9'),entry(2,'7'),entry(3,'4')],'shop.example');
  const context=P.priceContext(report);
  const rows=W.toRows(report,'shop.example',{'item-1':'confirmed','item-2':'confirmed','item-3':'confirmed'},context);
  const text=W.summaryText({host:'shop.example',context,stats:report.stats,complete:true,rows,recheck:true});
  assert.match(text,/All warnings clear at reference prices: 1/);
  assert.match(text,/At least one warning remains at reference prices: 1/);
  assert.match(text,/No conclusive reference comparison: 1/);
  assert.match(text,/Stationery 2/);
  assert.doesNotMatch(text,/Stationery (1|3)/);
  const original=P.parseCsv(W.toCsv(rows));
  assert.equal(original.length,4);
  assert.ok(original.every(r=>r.length===21));
});
test('rechecking also detects compare-at drift or added and repeated option ids',()=>{
  const feed=entry(0,'9.00'), a={id:1,price:600,compare_at_price:900,available:true}, b={id:2,price:1500,compare_at_price:null,available:true};
  const check=(...variants)=>W.sameAsLive(feed,{variants});
  assert.ok(check(b,a));
  assert.ok(!check({...a,compare_at_price:700},b));
  assert.ok(!check({...a,compare_at_price:null},b));
  assert.ok(!check(a,b,{...a,id:3}));
  assert.ok(!check(a,a));
  assert.ok(!check(a,{...b,compare_at_price:2000}));
});
