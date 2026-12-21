'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../packcheck');
const product = (handle, sku, ...prices) => ({handle, variants: prices.map(price => ({price, sku}))});

test('exact SKU and original record numbers survive nonadjacent Shopify rows', () => {
  const products = P.fromCsv([
    'URL handle,Title,Option1 value,Option2 value,SKU,Price',
    'a,"Mug, café",Blue,S,17,9',
    'b,Mug,Red,L,0017,8.5',
    'a,,Red,L,0017,12.05',
    'c,,Blue,S, 0017,5'
  ].join('\r\n'));
  const report = P.crossSku(products);
  assert.deepEqual(report, {skipped:0, groups:[{sku:'0017', prices:2, rows:[
    {handle:'a', title:'Mug, café', options:'Red / L', price:1205, sourceRow:4, available:null},
    {handle:'b', title:'Mug', options:'Red / L', price:850, sourceRow:3, available:null}
  ]}]});
  const csv = P.crossSkuCsv(report);
  assert.ok(csv.startsWith('\uFEFFSKU,'));
  assert.deepEqual(P.parseCsv(csv).slice(1), [
    ['0017','2','a','Mug, café','Red / L','12.05','4',''],
    ['0017','2','b','Mug','Red / L','8.50','3','']
  ]);
});

test('ignore single handles, repeated prices and equal sets even in reverse order', () => {
  const products = [
    product('a','A',1,2), product('a','A',3), product('b','a',2),
    product('a','B',1,'2.00',1), product('b','B',2,'1.0'),
    product('a','C',3), product('b','C','3.00')
  ];
  assert.deepEqual(P.crossSku(products), {groups:[], skipped:0});
  products.push(product('c','B',2));
  const report = P.crossSku(products);
  assert.equal(report.groups.length,1);
  assert.equal(report.groups[0].prices,2);
  assert.equal(report.groups[0].rows.length,6);
});

test('skip invalid identifiers, placeholders and ambiguous prices without coercion', () => {
  const bad = [null,{},[],false,'',NaN,Infinity,0,0.01,-1,'$5','5,0','1e3','0xff','9.999','10000000000'];
  const result = P.crossSku([null,{},product('a','x',2),product('b','x',...bad),
    product(' ','x',3),product('b','   ',3),product('c',123,3),{handle:'d',variants:[null]}]);
  assert.deepEqual(result,{groups:[],skipped:bad.length+4});
  assert.deepEqual(P.crossSku(null),{groups:[],skipped:0});
});

test('public rows keep explicit availability and escape formulas, quotes and line breaks', () => {
  const sku = '\u200b=evil()';
  const a = {handle:'-x', title:' @go,"x"\nnext',variants:[
    {sku,price:'0.02',available:false,option1:'+foo',option2:{toString:null},sourceRow:'=1'}]};
  const b = {handle:'__proto__',variants:[{sku,price:2,available:true,option1:'＝foo'}]};
  const report = P.crossSku([a,b]);
  assert.equal(report.groups[0].rows[0].sourceRow,0);
  assert.deepEqual(P.parseCsv(P.crossSkuCsv(report)).slice(1),[
    ["'"+sku,'2',"'-x","'"+a.title,"'+foo",'0.02','','false'],
    ["'"+sku,'2','__proto__','',"'＝foo",'2.00','','true']
  ]);
});

test('large shared SKU produces one evidence row per variant in stable order', () => {
  const products = Array.from({length:20000}, (_,i) => product(String(i),'__proto__',i+1));
  const result = P.crossSku(products);
  assert.equal(result.groups.length,1);
  assert.equal(result.groups[0].prices,products.length);
  assert.equal(result.groups[0].rows.length,products.length);
  assert.equal(P.crossSkuCsv(result),P.crossSkuCsv(P.crossSku(products)));
});
