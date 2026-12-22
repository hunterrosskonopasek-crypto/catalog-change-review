'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { workbook } = require('../recheck-excel.js');
const { mapped } = require('../recheck.js');

async function sheets(blob) {
  assert.equal(blob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const b=Buffer.from(await blob.arrayBuffer()), files={};
  let p=0;
  while(b.readUInt32LE(p)===0x04034b50) {
    const size=b.readUInt32LE(p+18), len=b.readUInt16LE(p+26);
    const path=b.toString('utf8',p+30,p+30+len);
    p+=30+len;
    files[path]=b.toString('utf8',p,p+size);
    p+=size;
  }
  assert.equal(b.readUInt32LE(p),0x02014b50);
  assert.equal(b.readUInt32LE(b.length-22),0x06054b50);
  assert.equal(b.readUInt32LE(b.length-6),p);
  assert.equal(Object.keys(files).length,8);
  assert.doesNotMatch(Object.values(files).join(''),/<f[ >]|<hyperlink|TargetMode="External"/);
  return [1,2,3].map(n=>files['xl/worksheets/sheet'+n+'.xml']);
}
const plan={keys:[0],first:[0,1],corrected:[0,1]};
const tab=v=>[['Part','Unit'],['00142',v]];
test('Excel preserves text, positions and the difference between missing rows and blank values',async()=>{
  const report=mapped([tab('=3+7'),tab('001'),[['Part','Unit'],['002','']]],plan);
  const [guide,issues]=await sheets(workbook(report));
  assert.match(guide,/Private import recheck/);
  assert.match(issues,/>00142</);
  assert.match(issues,/>=3\+7</);
  assert.match(issues,/>001</);
  assert.match(issues,/Missing record/);
  assert.match(issues,/Extra record/);
  assert.match(issues,/ref="A1:O4"/);
  assert.match(issues,/sqref="N2:N4"/);
  assert.match(issues,/Still open/);
});
test('Excel shows changed fields before cleared ones and preserves both ID components and renamed columns',async()=>{
  const a=[['Code','Site','UOM'],['0001','A','EA'],['0001','B','CASE']];
  const b=[['Item','Location','Unit'],['0001','B','CASE'],['0001','A','PAIR']];
  const c=[['Code','Site','UOM'],['0001','A','EA'],['0001','B','BOX']];
  const r=mapped([a,b,c],{keys:[0,1],first:[0,1,2],corrected:[0,1,2]});
  const [guide,issues,columns]=await sheets(workbook(r,true));
  assert.match(guide,/Fictional example/);
  assert.match(issues,/>New<.*>0001<.*>B<.*>CASE<.*>BOX<.*>Cleared<.*>A</s);
  assert.match(columns,/Site.*Location.*Site/);
  assert.match(issues,/<c r="I2" [^>]+><v>1<\/v>/);
});
test('Escapes user strings and XML tokens, including literal Excel escapes',async()=>{
  const [,issues]=await sheets(workbook(mapped([tab(' _x000A_ '),tab('</t><f>=1</f>'),tab('&\r\n✅')],plan)));
  assert.match(issues,/_x005F_x000A_/);
  assert.match(issues,/&lt;f&gt;=1/);
  assert.match(issues,/&amp;&#13;\n✅/);
});
test('Empty export stays empty. An oversized export never silently truncates',async()=>{
  const r=mapped([tab('A'),tab('A'),tab('A')],plan);
  const [,issues]=await sheets(workbook(r));
  assert.doesNotMatch(issues,/autoFilter|dataValidation|<row r="2"/);
  r.open=r.first=r.corrected=10001;
  r.issues.length=10001;
  assert.throws(()=>workbook(r),/HTML/);
});
