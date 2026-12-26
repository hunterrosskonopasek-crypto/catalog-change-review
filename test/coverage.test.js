'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('../tools/whole_store_check.js');
const make=i=>({id:i,handle:'product-'+i,variants:[{id:i+10000}]});
const page=Array.from({length:250},(_,i)=>make(i+1));
const noWait=async()=>{};
function run(batches,expected=null,max=4) {
  return W.readAll('example.com',max,null,expected,async()=>batches.shift(),noWait);
}
test('only a valid terminal product page can support coverage',async()=>{
  for(const data of [null,{}, {products:null},{products:[]},{products:[{}]}, {products:[make(1),make(1)]},{products:[{...make(3),id:Number.MAX_SAFE_INTEGER+1}]}]){
    assert.equal((await run([data])).complete,false);
  }
  const res=await run([{products:page},{products:[]}],250);
  assert.equal(res.complete,true);assert.equal(res.variants,250);
  const mismatch=await run([{products:[make(1)]}],2);assert.equal(mismatch.stopped,'published count mismatch');
  const lost=await run([{products:page},{}]);assert.equal(lost.complete,false);assert.equal(lost.products.length,250);
  const loop=await run([{products:page},{products:page}]);assert.equal(loop.terminal,false);assert.equal(loop.products.length,250);
  const cut=await run([{products:page}],null,1);assert.equal(cut.stopped,'page limit');
  const crossed=await run([{products:[make(1),{...make(2),variants:make(1).variants}]}]);
  assert.equal(crossed.stopped,'invalid or repeated variant');
});
test('opaque strings are retained and distinct in the inventory',async()=>{
 const batch=[{...make(1),id:'9007199254740992'},{...make(2),id:'9007199254740993'}];
 const result=await run([{products:batch}],2);assert.equal(result.complete,true);assert.deepEqual(result.products,batch);
});
test('collections enforce budgets and cannot promote fallback to complete coverage',async()=>{
 const list={collections:[{handle:'cups',products_count:2}]};
 const f=async(b,budget,products=[make(1)])=>W.readCollections('example.com',products,budget,null,async()=>b.shift(),noWait);
 assert.equal((await f([list,{}],2)).finished,false);
 assert.equal((await f([list],1)).reason,'request limit');
 const tags=[make(1)],c=await f([list,{products:[make(1),make(2)]}],2,tags);
 assert.equal(c.finished,true);assert.equal(c.added,1);assert.equal(tags.length,2);
 const record=W.coverageReceipt('example.com','example.com',null,{complete:false,stopped:'list limit'},c,tags,[],{},'00:00');
 assert.equal(record.feedComplete,false);
 const changed={...make(1),title:'other'};
 assert.equal((await f([list,{products:[changed,make(2)]}],2)).reason,'product changed across collections');
});
test('over-limit handles stay in the queue and data reads cannot satisfy page review',()=>{
 const ids=Array.from({length:603},(_,i)=>'p'+i),checked=Object.fromEntries(ids.slice(0,600).map(k=>[k,'confirmed']));
 checked.p1='unread';checked.p2='changed since the read';
 const r=W.coverageReceipt('example.com','example.com',null,{complete:true},null,[],ids,checked,'00:00');
 assert.deepEqual(r.pendingDataHandles,['p1','p2','p600','p601','p602']);
 assert.equal(r.renderedPageConfirmations,null);assert.equal(r.renderedReviewRequired.length,603);
 assert.equal(r.matchedDataReads,598);
 assert.match(W.csvCell('  =SUM(A1:A3)'),/^'/);
});
