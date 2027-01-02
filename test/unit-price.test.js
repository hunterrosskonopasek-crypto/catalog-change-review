'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {parse} = require('../importcheck');
const {columns,check,money} = require('../unit-price');
const header=columns.join(',');
const csv=(rows,h=header)=>parse(h+'\n'+rows.join('\n'));
const cs='00017,CS,EA,12,30.00', ea='00017,EA,EA,1,2.75';
const base=csv([cs,ea]), swap=csv(['00017,EA,EA,1,30','00017,CS,EA,12,2.75']);
test('two prices switch units while the sum is identical',()=>{
 const r=check(base,swap);
 assert.equal(r.matches,2);
 assert.equal(r.changed,2);
 assert.deepEqual(r.examples.map(x=>[x.before.sku,x.other.unit,x.after.number,money(x.delta)]),[['00017','EA',3,'−$27.25'],['00017','CS',2,'$27.25']]);
});
test('a simple price change and equivalent decimal text are distinct',()=>{
 assert.deepEqual(check(base,csv([ea,cs.replace('30.00','30')])),{paired:2,changed:0,matches:0,examples:[],scaleFlags:0,scaleExamples:[]});
 assert.equal(check(base,csv([ea,cs.replace('30.00','29.99')])).matches,0);
 assert.equal(money(10000000000001n),'$100,000,000,000.01');
});
test('different SKU, base unit, identical pack size, or multiple old matches never qualify',()=>{
 for(const other of ['18,EA,EA,1,2.75','00017,EA,PC,1,2.75','00017,EA,EA,12,2.75',ea+'\n00017,BX,EA,2,2.75']){
  assert.equal(check(csv([cs,other]),csv([cs.replace('30.00','2.75'),other])).matches,0);
 }
});
for (const [why,row] of [['keys',ea.replace('00017','17')],['keys',ea.replace('EA','ea')],['labels',ea.slice(5)],['numbers',ea.replace('1,','0,')],['numbers',ea+'1'],['numbers',ea.replace('2.75','1e8')],['pack',ea.replace('1,','2,')],['duplicate',cs]]){
 test('hold '+why+' for '+row,()=>assert.equal(check(base,csv([cs,row])).hold,why));
}
test('incomplete headers, non-USD, ambiguous columns and unrelated files',()=>{
 const unrelated=csv(['1,2'],'id,count');
 assert.equal(check(unrelated,unrelated),null);
 assert.equal(check(base,unrelated).hold,'headers');
 assert.equal(check(base,csv([cs+',EUR',ea+',USD'],header+',currency')).hold,'currency');
 assert.equal(check(base,csv([cs+',CS',ea+',EA'],header+',Selling Unit')).hold,'ambiguous');
});
test('count all changes, bound the displayed set',()=>{
 const many=csv(Array.from({length:10},(_,i)=>[cs,ea].map(s=>s.replace('00017',String(i)))).flat());
 const reversed={...many,records:many.records.map(r=>({cells:[...r.cells.slice(0,-1),r.cells[1]==='EA'?'30':'2.75']}))};
 const result=check(many,reversed);
 assert.equal(result.matches,20);assert.equal(result.examples.length,6);
});

test('decimal-scale jumps and new zero prices are review signals only',()=>{
 const before=csv(['A,EA,EA,1,100.00','B,EA,EA,1,1.25','C,EA,EA,1,12.50','D,EA,EA,1,8','E,EA,EA,1,0','F,EA,EA,1,10','G,EA,EA,1,99.99']);
 const after=csv(['A,EA,EA,1,10.00','B,EA,EA,1,125','C,EA,EA,1,0','D,EA,EA,1,8000','E,EA,EA,1,10','F,EA,EA,1,9.99','G,EA,EA,1,999.89']);
 const r=check(before,after);
 assert.equal(r.paired,7); assert.equal(r.changed,7);
 assert.equal(r.matches,0); assert.equal(r.scaleFlags,4);
 assert.deepEqual(r.scaleExamples.map(x=>[x.before.sku,x.scale,x.after.number]),[['A','÷10',2],['B','×100',3],['C','zero',4],['D','×1000',5]]);
});
test('count all scale changes but limit displayed rows',()=>{
 const before=csv(Array.from({length:9},(_,i)=>'S'+i+',EA,EA,1,12.50'));
 const after=csv(Array.from({length:9},(_,i)=>'S'+i+',EA,EA,1,125'));
 const r=check(before,after);
 assert.equal(r.scaleFlags,9); assert.equal(r.scaleExamples.length,6);
});
