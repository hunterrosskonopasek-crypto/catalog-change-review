'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../pack-orders.js'),{products,orders}=P;
const lines=orders.split('\n'),run=(p=products,o=orders)=>P.match(p,o);
test('paid records link to both rows and exact quantity, independently of the posted rate',()=>{
 const o=run(),h=o.hits[0];
 assert.deepEqual([o.matched,o.targets,o.skipped,o.lines,h.product,h.smaller,h.count],[2,1,1,6,3,2,3n]);
 assert.deepEqual(h.lines,[[2,2n],[4,1n]]);
 assert.equal(P.variance(h,'186.00'),'$502.20 below your rate across these packs');
 assert.equal(P.variance(h,'17.25'),'$4.05 above your rate across these packs');
 assert.equal(P.variance(h,'18.60'),'Matches your rate');
 assert.match(P.variance(h,'-1'),/Enter/);
 assert.deepEqual(o.review.map(x=>x[0]),[3,5,6,7]);
});
test('private report keeps original record order and excludes identifiers, descriptions and rate input',()=>{
 const csv=P.csv(run(products.replace('Amber jars','=private'),orders.replaceAll('#B','Jane Doe')));
 assert.doesNotMatch(csv,/Jane|private|#|0017|SL12|18600/);
 assert.equal(csv.trim().split('\r\n').length,7);
 assert.match(csv,/4,Listed pack price paid,3,2,144,1,1860/);
});
test('ambiguous or transformed keys cannot be joined',()=>{
 for(const p of [products.replace('BOX','0017'),products.replace('SL12','0017'),products.replace('0017',''),products.replace('0017','17')])assert.equal(run(p).matched,0);
 assert.equal(run(products,orders.replaceAll('0017','0017 ')).matched,0);
});
test('currency, discount, cancellation, date, refund, subtotal and continuation held at order level',()=>{
 for (const [from,to] of [['USD','CAD'],['paid','pending'],['37.20','37.19'],['2026-12-04','2026-11-31'],[',0,0,,',',0,1,,'],[',0,0,,',',0,0,x,'],[',0,0,,',',1,0,,'],['18.60,0','18.60,1']]){
  assert.equal(run(products,orders.replace(from,to)).matched,1,from);
 }
 assert.equal(run(products,orders.replace('93.00','92.99')).matched,1);
 assert.equal(run(products,orders.replace('#B,,,,','#B,paid,,,')).matched,1);
});
test('missing compare-at evidence, malformed records, duplicated columns and non-contiguous orders rejected',()=>{
 for(const p of [products.replace('Variant SKU','Comment'),products.replace('Variant Compare At Price','Notes'),products.replace('Title','Handle'),products.replace('jar,Amber','\njar,Amber')])assert.throws(()=>run(p));
 assert.throws(()=>run(products,orders.replace('#C','#A')));
 assert.throws(()=>run(products,orders.replace('Paid at','Paid when')));
});
test('repeated paid lines count once each, alternative payment rates stay outside the match',()=>{
 const out=run(products,orders.replace('#B,,,,',',,,,'));
 assert.equal(out.matched,2);
 assert.equal(out.other.get('Different order price'),1);
 assert.equal(out.other.get('Refund or missing refund amount'),1);
 assert.equal(out.other.get('Outside selected warnings'),2);
});
test('UTF8 BOM, embedded newlines and modern Shopify product headers preserve record links',()=>{
 const joined=run('\uFEFF'+products.replace('Amber jars','"Amber,\njars"').replace('Handle','URL handle').replace('Variant Price','Price').replace('Variant SKU','SKU').replace('Variant Compare At Price','Compare-at price'),'\uFEFF'+orders);
 assert.equal(joined.hits[0].product,3);
});
