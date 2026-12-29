'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const P = require('../packcheck'), F = require('../finding');
const time = '2026-12-29T00:00:00.000Z';
function fixture(kind='CSV',title='Private sleeves') {
  const data = [{handle:'sleeves',title,options:[{name:'Pack'}],variants:[
    {option1:'6 Pack',sku:'0001',price:'6',compare_at_price:'9',id:'90071992547409931234'},
    {option1:'12 Pack',sku:'PRIVATE',price:'15',compare_at_price:null,id:2}]}];
  const result = P.analyze(data,kind.endsWith('feed') ? 'example.org' : '');
  const item = result.items[0] || result.setAside[0].items[0];
  return [item,item.issues[0],P.snapshot(data,time,kind)];
}
test('default note omits product details and defaults to unchecked',()=>{
  const x = F.build(...fixture('public feed'),'check',0,false);
  assert.doesNotMatch(x.text,/sleeves|PRIVATE|0001|example.org|6\.00|900719925/);
  assert.match(x.text,/Not checked/);
  assert.equal(new URL(x.draft).searchParams.get('body'),x.text);
});
test('selected feed record retains exact timestamp, comparison and option IDs',()=>{
  const x = F.build(...fixture('partial feed'),'check',2,true);
  for(const part of ['0001','PRIVATE','example.org/products/sleeves','Partial public feed',time,'6.00','15.00','90071992547409931234','Cart differed','clears at reference']) assert.ok(x.text.includes(part),part);
});
test('export keeps handle and declines to infer a public variant or store',()=>{
  const x = F.build(...fixture(),'pattern',3,true);
  assert.match(x.text,/Set aside/); assert.match(x.text,/Handle · sleeves/);
  assert.doesNotMatch(x.text,/900719925|example\.org/);
});
test('sample cannot become a real request or cart confirmation',()=>{
  const x = F.build(...fixture('example'),'hold',1,true);
  assert.equal(x.draft,''); assert.match(x.text,/FICTIONAL EXAMPLE/);
  assert.match(x.text,/Quantity unverified/);assert.doesNotMatch(x.text,/matched the cart/);
});
test('no email headers or new lines injected by product data',()=>{
  const x = F.build(...fixture('CSV','A\r\nBcc: x@y.invalid&cc=a@example.org\u202e'),'check',0,true);
  assert.doesNotMatch(x.text,/\nBcc|\u202e/);
  const url = new URL(x.draft);
  assert.deepEqual([...url.searchParams.keys()],['subject','body']);
  assert.equal(url.searchParams.get('body'),x.text);
});
test('large and malformed values are handled without an incomplete draft',()=>{
  assert.equal(F.build(...fixture('CSV','a'.repeat(2200)),'check',0,true).draft,'');
  assert.throws(()=>F.build(...fixture(),'hold',-1,true));
  assert.throws(()=>F.build(...fixture(),'unknown',0,false));
});
