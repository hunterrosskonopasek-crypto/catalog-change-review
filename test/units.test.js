'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const IC = require('../importcheck'), IT = require('../import-totals');

function run(left, right = left, index = 0) {
  const a = IC.parse(left), b = IC.parse(right);
  const r = IC.compare(a,b,0,0);
  const pair = IT.fields(a,b,0,0)[index];
  const t = IT.compare(a,b,0,0,...pair,r);
  return {r, t, summary: IT.brief(r,t,false,{VALUE_MISMATCH:['Changed value']})};
}

test('offsetting changes across cases and eaches cannot establish a total', () => {
  const {r,t,summary} = run('ID,On hand,UOM\nSECRET,18,CASE\nB,12,EA',
                            'ID,UOM,On_hand\nB,EA,13\nSECRET,CASE,17');
  assert.equal(r.counts.VALUE_MISMATCH,2);
  assert.deepEqual(t,{hold:'unitMismatch'});
  assert.match(summary,/Units differ/);
  assert.doesNotMatch(summary,/equal totals|different totals|increased|decreased|SECRET|CASE|EA|On hand|UOM/);
});

test('unchanged number with a changed unit keeps the row finding and loses the total', () => {
  const {r,t,summary} = run('ID,Qty,Unit\nA,18,CASE','ID,Qty,Unit\nA,18,EA');
  assert.equal(r.findings[0].field,'Unit');
  assert.deepEqual(t,{hold:'unitMismatch'});
  assert.match(summary,/1 × Changed value/);
  assert.doesNotMatch(summary,/equal totals|different totals/);
});

test('unit labels must be consistent even for zero quantities and identical exports', () => {
  for (const h of ['Unit of measure','unit_of_measurement','Stock-UOM','Inventory UOM',
                   'Base UOM','Qty UOM','Quantity UOM','Purchase UOM','Cost UOM']) {
    assert.equal(run('ID,Reserved,'+h+'\nA,0,EA\nB,0,ea').t.hold,'unitMismatch');
  }
});

test('empty or placeholder units block totals in either export', () => {
  const valid = 'ID,Qty,UOM\nA,42,KG';
  for (const code of ['', ' ', '-', '--','null','None','N/A','#n/a']) {
    const bad = 'ID,Qty,UOM\nA,42,' + code;
    for (const {t,summary} of [run(bad),run(valid,bad),run(bad,valid)]) {
      assert.equal(t.hold,'unitBlank');
      assert.match(summary,/unit is blank/);
      assert.doesNotMatch(summary,/equal totals|different totals/);
    }
  }
});

test('one-sided, renamed, multiple or ID unit columns block quantity totals', () => {
  const csv = 'ID,Units,UOM\nA,18,EA';
  for (const other of ['ID,Units\nA,18','ID,Units,Unit\nA,18,EA','ID,Units,UOM,Unit\nA,18,EA,EA']) {
    assert.equal(run(csv,other).t.hold,'unitColumns');
    assert.equal(run(other,csv).t.hold,'unitColumns');
  }
  assert.equal(run('Unit,On hand\nEA,42').t.hold,'unitColumns');
});

test('one shared label allows exact totals after reordering and trimming', () => {
  const {t} = run('ID,Qty,Unit of Measure\nA,0.1, KG\nB,0.2,KG',
                  'SKU,unit_of-measure,Qty\nB,KG ,0.1\nA,KG,0.2');
  assert.equal(t.before,'0.3');
  assert.equal(t.equal,true);
  assert.equal(t.up,1);
  assert.equal(t.down,1);
  assert.match(IT.guidance(t),/same unit label/);
});

test('absent or unrecognized unit headings keep numeric totals with a caveat', () => {
  for (const csv of ['ID,Qty\nA,18','ID,Qty,Custom unit,Unit cost\nA,18,EA,10']) {
    const {t,summary} = run(csv);
    assert.equal(t.equal,true);
    assert.match(summary,/No unit column was recognized/);
  }
});

test('amount totals remain independent of mixed item units', () => {
  for (const field of ['Amount','Extended amount','Line amount','Extended cost']) {
    const csv = 'ID,Balance,Unit,'+field+'\nA,18,CASE,20\nB,12,EA,4';
    assert.equal(run(csv).t.hold,'unitMismatch');
    const {t,summary} = run(csv,csv,1);
    assert.equal(t.before,'24');
    assert.match(summary,/confirm.*currency/i);
  }
});

test('a change in ID case or padding still needs review even if the data fields agree', () => {
  for(const id of ['ab','AB ',' AB']) {
    const {r,t}=run('ID,Qty\nAB,3','ID,Qty\n'+id+',3');
    assert.equal(r.counts.KEY_FORMAT,1);
    assert.equal(r.findings[0].to,JSON.stringify(id));
    assert.equal(t.hold,'keys');
  }
});
test('the stockroom example cannot price a case as one each',()=>{
  for(const heading of ['Order unit','Selling unit','Qty UOM','Price UoM','Order UOM','Unit of measurement']) {
    const csv='ID,On hand,Unit cost,'+heading+'\n00142,18,5,';
    const a=IC.parse(csv+'CASE'), b=IC.parse(csv+'EA');
    const result=IC.compare(a,b,0,0);
    assert.equal(IT.compare(a,b,0,0,1,1,result).hold,'unitMismatch');
    assert.equal(require('../inventory-value').analyze(a,b,0,0,[1,1],result).hold,'basis');
  }
});
