const test=require('node:test'), assert=require('node:assert/strict');
const IC=require('../importcheck.js'), IT=require('../import-totals.js');
test('a repeated ID cannot redirect the comparison onto a description or quantity',()=>{
  const a=IC.parse('Description,Part ID,Quantity\nFilter,A,5\nBelt,B,6');
  const b=IC.parse('Description,Part ID,Quantity\nFilter,A,5\nBelt,A,6');
  assert.equal(IC.suggestKey(a,b).oldKey,1);
  assert.equal(IC.suggestKey(b,a).newKey,1);
  const c=IC.parse('Description,Quantity\nFilter,5\nBelt,6');
  assert.equal(IC.suggestKey(c,c),null);
});
function check(left,right) {
  const a=IC.parse('ID,On hand\n'+left), b=IC.parse('SKU,On_hand\n'+right);
  const r=IC.compare(a,b,0,0);
  return [r,IT.compare(a,b,0,0,1,1,r)];
}
test('equal aggregate, opposite changes with shuffled rows',()=>{
  const [r,t]=check('A,32\nB,16\nC,52','B,24\nC,52\nA,24');
  assert.equal(IT.coverage(r),false);
  assert.equal(r.findings.length,2);
  assert.deepEqual(t,{before:'100',after:'100',plus:'8',minus:'8',net:'0',up:1,down:1,equal:true,examples:[['A','32','24','−8'],['B','16','24','+8']]});
});
test('exact signed amounts beyond floating point precision and six places',()=>{
  const [,t]=check('A,9007199254740993.000001\nB,-0.02','A,9007199254740993.000002\nB,-0.04');
  assert.equal(t.before,'9,007,199,254,740,992.980001');
  assert.equal(t.plus,'0.000001');assert.equal(t.net,'−0.019999');assert.equal(t.equal,false);
  assert.equal(IT.units('+0.000100'),100n);assert.equal(IT.display(IT.units('-0.000000')),'0');
});
test('decline blank, formatted, nonfinite or rounded values',()=>{
  for(const bad of ['',' ','1e3','£5','($50)','NaN','Infinity','1,000','6.1234567','50%','3 units'])assert.equal(IT.units(bad),null);
  for (const bad of ['','$5','1e3','6.0000001']) assert.equal(check('A,0','A,'+bad)[1].hold,'values');
});
test('require exact, unique and complete key coverage',()=>{
  for(const [l,r] of [['A,1\nB,1','B,2'],['A,1','A,1\nC,0'],['001,1','1,1'],['A,2\nA,1','A,1\nB,2'],['A,1','A,1\nA,1'],[',1','A,1']]){
    const [res,t]=check(l,r);assert.equal(t.hold,'keys');assert.equal(IT.coverage(res),true);
  }
});
test('skip ambiguous measures, prices, IDs and unshared columns',()=>{
  const a={headers:['Amount','On hand','On_hand','Unit Price','Quantity','Reserved','Weight']};
  const b={headers:['ID','On hand','Unit price','RESERVED','Quantity','Amount']};
  assert.deepEqual(IT.fields(a,b,0,0),[[4,4],[5,3]]);
});
test('report exports only counts, clearly labels sample and warns on partial files',()=>{
  const [r,t]=check('SECRET,927.214\nB,14','SECRET,928.214\nB,13');
  const s=IT.brief(r,t,true,{VALUE_MISMATCH:['Changed']});
  assert.match(s,/FICTIONAL EXAMPLE/);assert.match(s,/equal totals, 1 increased and 1 decreased/);
  assert.doesNotMatch(s,/SECRET|927|928|On hand|SKU|941/);
  const [p,u]=check('SECRET,13\nB,14','B,14');const partial=IT.brief(p,u,false,{});
  assert.match(partial,/Partial coverage/);assert.match(partial,/could not be verified/);
  assert.doesNotMatch(partial,/SECRET|FICTIONAL/);
});
test('cap visible rows without truncating the calculation',()=>{
  const list=v=>Array.from({length:17},(_,k)=>'K'+k+','+v).join('\n');
  const [,t]=check(list('0.10'),list('0.30'));
  assert.equal(t.examples.length,6);assert.equal(t.up,17);assert.equal(t.net,'3.4');
});
