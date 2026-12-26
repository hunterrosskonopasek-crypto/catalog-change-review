'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../packcheck');
const at='2026-12-26T00:00:00.000Z';
function example(){
 return [{handle:'jar',title:'Jars',options:[{name:'Pack'}],variants:[
  {id:123,option1:'Pack of 48',price:'74.40',sku:'BOX',compare_at_price:null},
  {id:'987654321012345678',option1:'Pack of 144',price:'18.60',sku:'0017',compare_at_price:null}]}];
}
function rows(products,kind='public feed',capture=P.snapshot(products,at,kind)){
 const result=P.analyze(products,'store.example');
 const legacy=P.parseCsv(P.toCsv(result,'store.example',true,true));
 const [header,...data]=P.parseCsv(P.toCsv(result,'store.example',true,true,capture));
 assert.equal(header.length,27);
 assert.deepEqual(legacy,[header,...data].map(r=>r.slice(0,17)));
 return data.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]])));
}
test('source variant and exact SKU survive sorting and identical labels on other products',()=>{
 const a=example(),b=example();b[0].handle='cup';b[0].title='Cups';
 b[0].variants[1].sku='CUP';b[0].variants[1].id='900';
 a[0].variants.reverse();
 const both=rows(a.concat(b)),r=both.find(x=>x.product==='Jars');
 assert.equal(r.smaller_variant_id,'123');assert.equal(r.bigger_variant_id,'987654321012345678');
 assert.equal(r.bigger_sku,'0017');assert.equal(r.bigger_sku_check,'once in input');
 assert.equal(r.smaller_sku_check,'repeated in input');assert.equal(r.smaller_variant_id_check,'repeated in input');
 assert.equal(r.read_utc,at);assert.equal(r.source_kind,'public feed');
 assert.equal(both.find(x=>x.product==='Cups').bigger_sku,'CUP');
});
test('partial coverage checks all variants including unflagged rows and excludes unsafe numeric IDs',()=>{
 const a=example();a[0].variants[0].id=Number.MAX_SAFE_INTEGER+1;
 a.push({handle:'other',title:'Other',variants:[{sku:'0017',id:22}]});
 const r=rows(a,'partial feed')[0];
 assert.equal(r.smaller_variant_id,'');assert.equal(r.bigger_sku_check,'repeated in input');
 assert.equal(r.source_kind,'partial feed');
});
test('unlinked products, missing fields, literal formula-like SKUs and CSV evidence',()=>{
 const a=example();a[0].variants[0].sku='';a[0].variants[1].sku='=unsafe';
 const r=rows(a,'CSV')[0];assert.equal(r.smaller_sku_check,'missing');
 assert.equal(r.bigger_sku,"'=unsafe");assert.equal(r.bigger_variant_id,'');
 const stale=rows(a,'CSV',P.snapshot(example(),at,'public feed'))[0];assert.equal(stale.bigger_sku_check,'unlinked');
 assert.throws(()=>P.snapshot(a,'yesterday','public feed'));
});
test('a changed SKU on the same variant is visible on a new read',()=>{
 const a=example(),first=rows(a)[0];a[0].variants[1].sku='NEW';const second=rows(a)[0];
 assert.equal(first.bigger_variant_id,second.bigger_variant_id);
 assert.notEqual(first.bigger_sku,second.bigger_sku);
});
