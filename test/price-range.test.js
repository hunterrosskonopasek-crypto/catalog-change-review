'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const {calculate} = require('../pack-price-range.js')
const initial = {small:'10',large:'100',price:'12',listed:'150',cost:'75',margin:'30',discount:'5'}
test('published example and cost conflict',()=>{
  let r=calculate(initial)
  assert.deepEqual([r.floor,r.ceiling,r.equal,r.maxCost],[10715n,11400n,12000n,7980n])
  r=calculate({...initial,cost:'85'})
  assert.deepEqual([r.floor,r.ceiling,r.cost-r.maxCost],[12143n,11400n,520n])
})
test('incompatible inputs cannot preserve an earlier result',()=>{
  for(const [key,values] of Object.entries({small:['0','100','-1','3.5','2e3'],price:['','0','1.005','NaN'],cost:['-25','2,253.00','USD','1e9'],discount:['100','-0.01'],margin:['100','102','3.333']})){
    for(const x of values)assert.ok(calculate({...initial,[key]:x}).errors.length)
  }
})
test('cent bounds on unequal packs, high amounts and fractional targets',()=>{
  for(const small of [1,3,54,23999])for(const price of ['0.01','1.23','99999999.99'])for(const cost of ['0','0.01','16.12','9999.99'])for(const margin of ['0','14.39','99.99'])for(const discount of ['0','5','39.29','99.99']){
    const r=calculate({...initial,small:String(small),large:String(3*small+1),price,cost,margin,discount})
    const cent=x=>BigInt(Math.round(Number(x)*100))
    const meets=n=>n*(10000n-cent(margin))>=cent(cost)*10000n
    const below=n=>n*BigInt(small)*10000n<=cent(price)*BigInt(3*small+1)*(10000n-cent(discount))
    assert.ok(meets(r.floor) && (r.floor===1n || !meets(r.floor-1n)))
    assert.ok(below(r.ceiling) && !below(r.ceiling+1n))
    assert.equal(r.maxCost>=r.cost && r.ceiling>0n,r.floor<=r.ceiling)
  }
})
