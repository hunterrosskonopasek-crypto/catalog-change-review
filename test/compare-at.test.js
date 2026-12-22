'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../packcheck');
function pair(a,b,labels=['Each','2 pack'],values=[10,10]) {
  return {handle:'item',title:'Fictional',options:[{name:'Quantity'}],variants:labels.map((option1,i)=>({
    option1, price:values[i], compare_at_price:[a,b][i], grams:50
  }))};
}
const inspect = (...args) => P.priceContext(P.analyze([pair(...args)]));
const first = (...args) => inspect(...args).groups[0];

test('12 colors remain separate and count toward one product',()=>{
  const p=pair(null,null);
  p.title='Fictional ribbon';
  p.options.push({name:'Color'});
  p.variants=Array.from({length:12},(_,i)=>pair(null,i<6?'20.00':'25.00').variants.map(v=>({...v,option2:'Color '+i}))).flat();
  const report=P.analyze([p],'example.org');
  const before=JSON.stringify(report);
  const ctx=P.priceContext(report);
  assert.deepEqual([ctx.groups.length,ctx.products,ctx.sensitive,ctx.persists,ctx.unclear],[12,1,6,6,0]);
  assert.equal(new Set(ctx.groups.map(g=>g.variantGroup)).size,12);
  assert.ok(ctx.groups.every(g=>g.kind==='same_price' && g.sides.length===2));
  assert.equal(JSON.stringify(report),before);
});

test('distinguish omitted fields, blanks, invalid prices and unambiguous reference amounts',()=>{
  assert.equal(first(undefined,20).status,'unclear');
  assert.equal(first(undefined,20).small.reference,null);
  assert.equal(first('',null).status,'none');
  assert.equal(first(null,20).small.reference,1000);
  assert.equal(first(null,20).big.compareAt,2000);
  assert.equal(first(null,20).status,'sensitive');
  assert.equal(first(null,0).status,'none');
  assert.equal(first(null,'0.00').big.reference,1000);
  assert.equal(first(20,'0.00').big.compareState,'zero');
  for (const value of [0.01,-1,10,9,'12.005','1e2','0x10','1,200','NaN',Infinity,{},true,'=12']) {
    assert.equal(first(null,value).status,'unclear');
    assert.equal(first(null,value).big.reference,null);
  }
  assert.equal(first(null,20,undefined,['$10','10']).status,'unclear');
  assert.equal(inspect(null,20,undefined,[0.01,0.01]).groups.length,0);
});

test('unit price threshold uses exact cents even for large cross products',()=>{
  assert.equal(first('',20.20).status,'sensitive');
  assert.equal(first('',20.21).status,'persists');
  const labels=['40000 pack','80000 pack'];
  assert.equal(first('4000000000','8080000000',labels).status,'sensitive');
  assert.equal(first('4000000000','8080000000.01',labels).status,'persists');
  assert.equal(first(11,12,['1','2'],[5,11]).status,'sensitive');
  assert.equal(first(15,12,undefined,[5,11]).status,'persists');
  assert.equal(first(15,null,undefined,[5,11]).status,'persists');
});

test('all sizes remain visible for ambiguous ties and set-aside items stay excluded',()=>{
  const p=pair(null,20);
  p.variants.push({option1:'3 pack',price:10,compare_at_price:30});
  const ctx=P.priceContext(P.analyze([p]));
  assert.equal(ctx.unclear,1);
  assert.deepEqual(ctx.groups[0].sides.map(v=>v.qty),[1,2,3]);
  const all=P.analyze(Array.from({length:5},(_,i)=>({...p,handle:String(i)})));
  assert.ok(all.setAside.some(g=>g.kind==='same_price'));
  assert.equal(P.priceContext(all).groups.length,0);
});

test('current and legacy CSV headers preserve source records, original CSV, baskets and export comparisons',()=>{
  const file=(col)=>P.fromCsv('Handle,Option1 Value,Variant Price'+(col?','+col:'')+'\na,Each,10'+(col?',':'')+'\na,2 pack,10'+(col?',20':''));
  const base=file(), original=P.analyze(base);
  assert.equal(P.priceContext(original).unclear,1);
  for(const name of ['Compare-at price','Variant Compare At Price']) {
    const products=file(name), result=P.analyze(products);
    const group=P.priceContext(result).groups[0];
    assert.equal(group.status,'sensitive');
    assert.deepEqual(group.sides.map(v=>v.sourceRow),[2,3]);
    assert.deepEqual(P.compareExports(base,products).changes,[]);
    assert.equal(P.toCsv(result,'',true),P.toCsv(original,'',true));
    assert.deepEqual(result.items[0].issues[0].basket,original.items[0].issues[0].basket);
  }
  assert.throws(()=>file('Compare-at price,Variant Compare At Price'),/only one column/);
});

test('price context CSV is spreadsheet safe and includes ambiguous middle rows',()=>{
  const p=pair(null,20);
  p.handle='=x';
  p.title=' @test,"Café"\nline';
  p.variants[0].sku='-code';
  p.variants[0].sourceRow=7;
  p.variants.push({option1:'3 pack',price:10});
  const ctx=P.priceContext(P.analyze([p]));
  const csv=P.priceContextCsv(ctx);
  assert.ok(csv.startsWith('\uFEFFIssue,'));
  assert.ok(csv.endsWith('\r\n'));
  const rows=P.parseCsv(csv);
  assert.equal(rows.length,4);
  assert.deepEqual(rows[1],['1',"'=x","'"+p.title,'','Each','1','10.00','','blank','10.00',"'-code",'7','unclear',ctx.groups[0].reason,'Same price']);
  assert.deepEqual(rows[2].slice(7,10),['20.00','higher','20.00']);
  assert.deepEqual(rows[3].slice(7,12),['','missing','','','']);
  assert.equal(P.parseCsv(P.priceContextCsv({groups:[]})).length,1);
});
