'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const P = require('../packcheck');
const W = require('../tools/whole_store_check');
function pair(body_html, count=80) {
  return {handle:'rings',title:'Sealing rings',body_html,options:[{name:'Pack'}],variants:[
    {id:1,option1:'Each',price:1,available:true,compare_at_price:null},
    {id:2,option1:'Case of '+count,price:400,available:true,compare_at_price:null}
  ]};
}
const report = p => P.analyze([p],'example.com');
test('unresolved count suppresses price rank and basket in both CSV formats',()=>{
  const p = pair('<table><tr><td>Case quantity</td><td>800</td></tr></table>');
  const input = JSON.stringify(p), r=report(p);
  assert.deepEqual([r.stats.flagged,r.stats.issues,r.stats.multiPack,r.items.length,r.holds[0].count],[0,0,1,0,1]);
  const f=r.holds[0].items[0].issues[0];
  assert.equal(f.kind,'count_review');
  assert.match(f.text,/800 per case/);
  assert.equal(f.basket,undefined);
  assert.equal(JSON.stringify(p),input);
  const csv=P.parseCsv(P.toCsv(r,'',true));
  assert.equal(csv.length,2);
  assert.equal(csv[1].length,13);
  assert.equal(csv[1].at(-1),'hold: Verify pack counts');
  assert.doesNotMatch(csv[1][11],/costs more|total|savings/i);
  const rows=W.toRows(r,'example.com',{rings:'confirmed'});
  assert.equal(rows.length,1);
  assert.equal(rows[0].live_recheck,'on hold');
  for(const field of ['gap_direction','gap_per_bigger_pack','bigger_pack_at_smaller_rate']) assert.equal(rows[0][field],'');
  assert.equal(P.parseCsv(W.toCsv(rows))[1].length,21);
  const summary=W.summaryText({rows,stats:r.stats,complete:true,host:'example.com',recheck:true});
  assert.match(summary,/on hold for quantity review: 1/);
  assert.doesNotMatch(summary,/Largest price gaps|Rows set aside/);
  if(P.priceContext) assert.equal(P.priceContext(r).groups.length,0);
});
test('both header generations accept an optional description and keep original evidence',()=>{
  for (const header of ['Handle,Variant Price,Body (HTML)','URL handle,Price,Description']) {
    const list=P.fromCsv(header+',Option1 value\nr,1,"Case Qty: 8,000",Each\nr,400,,Case of 80');
    assert.match(P.analyze(list).holds[0].items[0].issues[0].text,/8000 per case/);
  }
});
test('unrelated families and missing statements leave the ordinary price flag intact',()=>{
  for (const source of ['',undefined,'Case weight 800 g','Box of 800','Case Quantity 80','Case of 80. Box of 800']) {
    const r=report(pair(source));
    assert.equal(r.holds.length,0);
    assert.equal(r.stats.byKind.unit_price_up,1);
  }
});
test('one ambiguous family is held, same SKU and weight still reviewed',()=>{
  const p=pair('Case quantity: 800. Case of 80.');
  for(const v of p.variants) {v.sku='A';v.grams=100;}
  const r=report(p);
  assert.equal(r.holds[0].count,1);
  assert.deepEqual(r.stats.byKind,{same_weight:1,same_sku:1});
});
test('count evidence is isolated by product and each sibling option',()=>{
  const p=pair('Case of 80');
  p.variants.push({option1:'Case of 160',price:900,available:true});
  const r=report(p);
  assert.equal(r.holds[0].count,1);
  assert.equal(r.stats.byKind.unit_price_up,1);
  assert.equal(r.items[0].issues[0].big.qty,80);
  p.body_html='Case of 160';
  assert.equal(report(p).holds[0].count,2);
});
test('a conflict in a middle size blocks an all-sizes price claim',()=>{
  const p=pair('Case of 80');
  p.variants[1].price=1;
  p.variants.push({option1:'Case of 40',price:1,available:true});
  const r=report(p);
  assert.equal(r.items.length,0);
  assert.match(r.holds[0].items[0].issues[0].text,/Case of 40/);
});
test('holds cannot become store-wide pattern exceptions',()=>{
  const r=P.analyze(Array.from({length:6},(_,i)=>({...pair(i<4?'Case of 800':''),handle:'r'+i})));
  assert.equal(r.holds[0].products,4);
  assert.equal(r.stats.flagged,2);
  assert.equal(r.setAside.length,0);
});
test('a re-read catches a changed price basis and changed option labels',()=>{
  const p=pair('');
  const live={variants:p.variants.map(v=>({...v,price:v.price*100}))};
  assert.ok(W.sameAsLive(p,live));
  live.variants[0].compare_at_price=250;
  assert.equal(W.sameAsLive(p,live),false);
  live.variants[0].compare_at_price=null;
  live.variants[1].option1='Case of 800';
  assert.equal(W.sameAsLive(p,live),false);
});
test('a separately recorded selling unit catches a count missing from the description',()=>{
  for (const key of ['Sold as','Sold per','Sold as (product.metafields.custom.sold_as)','Metafield: custom.sold_as [single_line_text_field]']) {
    const p=P.fromCsv('Handle,Option1 value,Variant Price,'+key+'\nr,Pack of 75,10,Case of 900 | Pack of 75\nr,Case of 90,110,');
    const r=P.analyze(p);
    assert.equal(r.stats.issues,0);
    assert.equal(r.holds[0].count,1);
    assert.match(r.holds[0].items[0].issues[0].text,/selling unit field lists 900 per case/);
  }
});
test('missing zero on both labels can leave normal prices and a single review row',()=>{
  const p=P.fromCsv('Handle,Option1 value,Variant Price,Sold as\nr,Pack of 50,10,Case of 5000 | Pack of 500\nr,Case of 500,92,');
  const r=P.analyze(p);
  assert.equal(r.stats.flagged,0);
  assert.equal(r.holds[0].count,1);
  const f=r.holds[0].items[0].issues[0];
  assert.match(f.text,/5000 per case/);
  assert.match(f.text,/500 per pack/);
  assert.equal(f.basket,undefined);
  assert.equal(P.priceContext(r).groups.length,0);
});
test('contradictory source fields preserve both statements even if one agrees',()=>{
  const p=pair('Case of 800');
  p.sold_as='Case of 80';
  p.variants[1].price=72;
  const f=report(p).holds[0].items[0].issues[0];
  assert.match(f.text,/800 per case/);
  assert.match(f.text,/80 per case/);
  assert.throws(()=>P.fromCsv('Handle,Option1 value,Price,Sold as\nr,Each,1,Case of 80\nr,Case of 80,70,Case of 800'),/changes the product/);
});
test('several pack sizes in the same description do not alone create extra rows',()=>{
  const p=pair('Case of 80 or Case of 800');
  p.variants[1].price=72;
  assert.equal(report(p).holds.length,0);
});
