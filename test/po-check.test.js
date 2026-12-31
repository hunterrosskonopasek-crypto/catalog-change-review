'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {compare, sampleOrder:po, samplePrices:ref, report}=require('../po-check.js');
const {inquiry}=require('../po-check.js');
test('quotes only share consented counts with Service Inquiry',()=>{
  const r={...compare(po,ref),demo:false};
  const base=inquiry(r), opt=inquiry(r,true), u=new URL(opt.href);
  a.equal(u.origin+u.pathname,'https://form.jotform.com/263065301224041');
  a.deepEqual([...u.searchParams.keys()],['whatIs','q4_textarea2']);
  a.equal(u.searchParams.get('whatIs'),'Import check');
  a.equal(u.searchParams.get('q4_textarea2'),opt.note);
  a.doesNotMatch(base.note,/\d|Harbor|\$/);
  a.match(opt.note,/Of 3 order lines, 2 differed in price, 0 needed review and 1 matched\./);
  a.doesNotMatch(opt.note,/1048|Harbor|0041|0095|792|1,026|\$/);
  a.deepEqual(inquiry({...r,vendor:'private',number:'secret',lines:[{label:'confidential'}]},true),opt);
});
test('rejects demo, absent state, count injection, nonsense totals and implicit opt-in',()=>{
  const r={...compare(po,ref),demo:false};
  for(const bad of [{demo:true},{demo:undefined},{held:'3'},{held:5001},{compared:0},{differences:5},{differences:-1}])
    a.throws(()=>inquiry({...r,...bad},true));
  a.throws(()=>inquiry(r,'true'));a.throws(()=>inquiry(null,true));
  a.throws(()=>inquiry(undefined));a.match(inquiry(null).note,/mapping/);
});
test('held records remain distinct and count sharing is reversible',()=>{
  const r={...compare(po,ref.replace('0041,ea','0042,ea')),demo:false};
  a.match(inquiry(r,true).note,/1 differed in price, 1 needed review and 1 matched\./);
  a.equal(inquiry(r,false).note,inquiry({...r,held:0},false).note);
});
const [ph,p1,p2,p3]=po.split('\r\n'),[rh,r1,r2,r3]=ref.split('\r\n');
test('offsets stay separate and do not imply a loss',()=>{
  const r=compare(po,ref);
  a.deepEqual([r.above,r.below,r.net,r.held,r.differences],['$792.00','$792.00','$0.00',0,2]);
  a.match(r.context,/1,026\.00/);
  a.match(report(r,true),/FICTIONAL EXAMPLE/);
  a.match(report(r,false),/0041/);
  a.equal(compare(po,[rh,r3,r2,r1].join('\n')).net,r.net);
});
test('unknown keys, blanks and ambiguous references cannot join',()=>{
 for (const r of [ref.replace('0041','41'),ref.replace(',ea,',',EA,'),ref+r1,ref.replace(',ea,',',,')]){
    const m=compare(po,r);a.equal(m.held,1);a.match(m.context,/Partial/);a.equal(m.net,'−$792.00');
 }
 a.equal(compare(po+p1,ref).held,2);
 a.equal(compare(po.replace('0041',''),ref).held,1);
 const empty=compare(ph+'\r'+p1,rh+'\r'+r3);a.equal(empty.net,'—');a.equal(empty.compared,0);
});
test('parse UTF-8 and escaped quotes, handle optional fields and reordered headers',()=>{
 const rename=s=>'\ufeff'+s.replaceAll('Harbor Parts','"Élan, ""Pro"""');
 a.equal(compare(rename(po),rename(ref)).vendor,'Élan, "Pro"');
 a.equal(compare(po,rh+',Memo\n'+r1+',"A\nB"').held,2);
 a.equal(compare(po,'ProductUnitPrice,ProductQuantityUoM,ProductSKU,Vendor\n6,ea,0041,Harbor Parts').above,'$792.00');
});
test('no silent changes on mixed vendors, extra cells, corrupt fields, missing headers or orders',()=>{
 for (const x of [po.replace('Harbor Parts','Other'),po.replace('1048','1049'),po.replace('0041',' 0041'),po.replace('12,ea','12,ea,other'),po.replace('ea','e"a'),po+'"bad',po+'"x"z',po.replace('ProductQuantityUoM','unit'),po.replace('ProductQuantityUoM','Vendor'),po.replace('ea','e\u202ea'),po.replace('ea','e\0a'),ph]){
   a.throws(()=>compare(x,ref));
 }
 a.throws(()=>compare(po,ref.replace('Harbor Parts','Other')));
});
test('reject decimal quantities and malformed prices. Keep precision on whole lines',()=>{
 const one=ph+'\n'+p1;
 for(const q of ['-1','0','1.0','', '1e2','100000000']) a.equal(compare(one.replace('12',q),ref).held,1);
 for(const price of ['.','1.0000001','-2','', '0','1e2','1000000000']) a.equal(compare(one.replace('72',price),ref).held,1);
 const q=one.replace('12,ea,72','5,ea,1.001');
 a.equal(compare(q,ref.replace(',ea,6',',ea,1')).net,'$0.01');
 a.equal(compare(q,ref.replace(',ea,6',',ea,1.001001')).lines[0].flag,'Rates differ · same cents');
 a.equal(compare(one.replace('12,ea,72','99999999,ea,999999999.999999'),ref).above,'$99,999,998,399,999,906.00');
});
test('file, row and field limits',()=>{
 const lines=[ph,...Array.from({length:5000},(_,i)=>p1.replace('0041',String(i)))].join('\n');
 a.equal(compare(lines,ref).lines.length,5000);
 a.throws(()=>compare(lines+'\n'+p2,ref));
 a.throws(()=>compare('a'.repeat(2000001),ref));
 a.throws(()=>compare(po.replace('0041','a'.repeat(161)),ref));
 a.throws(()=>compare(po,ref.replace('0041','a'.repeat(8193))));
});
