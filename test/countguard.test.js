'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {check} = require('../packcheck.js').countGuard;
const variant = Object.freeze({option1: 'Case of 600'});
const compare = description => check({description}, variant);
test('conflict in table retains evidence and never mutates input', () => {
  const product = Object.freeze({body_html: '<table><tr><th>Case&nbsp;Quantity:</th><td><b>6,000</b></td></tr></table>'});
  const result = check(product, variant);
  assert.equal(result.status, 'conflict');
  assert.equal(result.hold, true);
  assert.deepEqual(result.families[0].page, [{source:'body_html', text:'Case Quantity: 6,000', qty:6000}]);
  assert.deepEqual(result.families[0].variant, [{source:'option1', text:'Case of 600', qty:600}]);
});
for (const family of ['case','carton','pack','box','sleeve']) {
  test(family + ' corroborates only its own family', () => {
    const v = {option3: family + ' of 1,200'};
    for (const title of ['1,200/' + family, '1200 pcs per ' + family, family + ' Qty. 1200', 'Units per ' + family + ': 1200']) {
      assert.equal(check({title},v).hold, false, title);
    }
    assert.equal(check({title:family+' count: 12'},v).status, 'conflict');
    assert.equal(check({title:(family === 'case' ? 'carton':'case') + ' of 1200'},v).status, 'insufficient');
  });
}
test('sibling listing is held with both counts available for review', () => {
  const result = check({description:'Pack of 12 or pack of 24', variants:[{option1:'12-pack'},{option1:'24-pack'}]}, {title:'12-pack'});
  assert.equal(result.status,'ambiguous');
  assert.deepEqual(result.families[0].page.map(e=>e.qty),[12,24]);
  assert.equal(result.hold,true);
});
test('repeated evidence, unrelated family and variant slash separator', () => {
  assert.equal(check({title:'Case of 600',descriptionHtml:'Box of 10. Case Qty: 600.'}, {title:'Blue / Case of 600',option2:'600/case'}).status,'match');
  assert.equal(check({title:'Case of 600',description:'Case Qty: 6000'},variant).status,'ambiguous');
  assert.equal(check({title:'Case of 600'}, {...variant, title:'Case of 60'}).status,'ambiguous');
});
test('ignores noise in rich text', () => {
  const result = compare('<style>.case {width:600px} /* Case of 11 */</style><script>Case of 12</script><!--Case of 13--><a title="Case of 14">Case of <b>600</b></a>');
  assert.equal(result.status,'match');
  assert.equal(result.families[0].page.length,1);
});
test('no evidence from measurements, prices, logistics and identifiers', () => {
  for (const label of ['Case of 12oz','Case of 12 fl oz','Case of 4.5 lb','Case of 5 kg','Case size: 12 x 8 x 4','Case Size 12&times;5','Case of 6&quot;','Case of 12-inch','32 cases per pallet','Pallet qty: 12/case','Case Quantity: 10 per pallet','SKU: 123/case','ABC-100/case','SKU 12-pack','USD 25 per case','$12.50/case','$ 20 / case','12.00 per case','600 in stock','shipping weight 450 g','<tr><td>Case Qty</td></tr><tr><td>123</td></tr>']) {
    assert.deepEqual(compare(label).families[0].page,[],label);
  }
  assert.equal(check({sku:'600/case',grams:600,price:600},variant).status,'insufficient');
});
test('ambiguous sizes never clear hold', () => {
  for (const label of ['Case of 600 packs','Case of 600-700','Case of 600 or 700','Case of 600.5','Case of 600/700','Case of 600,00','Case of 0','Case of 600 + 24','Case of 600 000']) {
    assert.equal(compare(label).status,'ambiguous',label);
  }
});
test('empty, missing and malformed data fail closed', () => {
  for (const value of [undefined,null,{}, {title:123}, {option1:'600'}, {title:'600ct'}]) {
    assert.equal(check(value,variant).hold,true);
    assert.equal(check({title:'Case of 600'},value).hold,true);
  }
});
test('vanilla script global', () => {
  const self = {};
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../packcheck.js'),'utf8'),{self});
  assert.equal(self.PackCheck.countGuard.check({title:'Case of 600'},variant).status,'match');
});
test('distinct variant families require selection and sibling variants are isolated', () => {
  const product = {title:'Case of 600. Box of 20',variants:[variant,{option1:'Case of 900'}]};
  assert.equal(check(product,variant).status,'match');
  assert.equal(check(product,product.variants[1]).status,'conflict');
  assert.equal(check(product,{...variant,option2:'Box of 20'}).status,'ambiguous');
  assert.equal(check(product,{title:'Blue / Case of 600'}).status,'match');
});
