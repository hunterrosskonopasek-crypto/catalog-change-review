'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const IC = require('../importcheck.js');
const { parse, compare } = IC;
const run = (a,b) => compare(parse(a),parse(b),0,0);
const pair = (a,b) => run('ID,Name\n' + a, 'ID,Name\n' + b);

test('quoted headers, separators, blank lines and escaped multiline data survive import', () => {
  for (const d of [',',';','\t','|']) {
    const input = '\uFEFF\r\nID' + d + '" Sale,  Cost;|"\r\n01' + d + '"x""Y,\nZ"\r\n02' + d + '""';
    assert.deepEqual(parse(input), {
      headers:['ID',' Sale,  Cost;|'],
      records:[{row:3,cells:['01','x"Y,\nZ']},{row:4,cells:['02','']}]
    });
  }
});

test('a missing separator, excess cell or ambiguous header fails rather than losing information', () => {
  for (const source of ['ID,Name\n01','ID,Name\n01,Item,2','ID,Name\n01,Item,',
    'ID,Name\n01,"a"b','ID,Name\n01,a"b','ID,Name\n01,"open','ID,Name\n01,\u0000junk',
    'ID,Name\n01,\uFFFD','ID,Name\n01,ok\n02','ID,NAME, name\n1,x,y','ID,\n1,x',
    'ID,(record)\n1,x','ID|Name,Room\n1|x,y','ID,Name\n','\n\r\n']) {
    assert.throws(() => parse(source), Error, JSON.stringify(source));
  }
});

test('data rows with empty keys stay visible, even if all fields are blank', () => {
  const r = pair(',\n,No ID\nA,X','A,X\n,');
  assert.equal(r.oldRecords,3);
  assert.equal(r.newRecords,2);
  assert.deepEqual(r.counts,{BLANK_KEY_SOURCE:2,BLANK_KEY_TARGET:1});
  assert.deepEqual(r.findings.map(x=>x.row),[2,3,3]);
  assert.equal(r.matched,1);
});

test('both blank and duplicate headers require clarification before comparison', () => {
  for (const header of ['Part ID,PART  id',' ,Name','Part ID,part ID ','a,b,b (2),b']) {
    assert.throws(()=>parse(header+'\nX,Y'),/column/);
  }
  const p = parse('Part ID,Limit\n004,5');
  for (const key of [NaN, -1, 2, 0.5, undefined]) assert.throws(()=>compare(p,p,key,0),/ID/);
});

test('ambiguous padding never gives either side an order-dependent match', () => {
  for (const many of ['01,One\n001,Two','001,Two\n01,One']) {
    const a=pair(many,'1,One'), b=pair('1,One',many);
    assert.equal(a.matched,0);
    assert.equal(b.matched,0);
    assert.deepEqual(a.counts,{AMBIGUOUS_KEY_SOURCE:2,AMBIGUOUS_KEY_TARGET:1});
    assert.deepEqual(b.counts,{AMBIGUOUS_KEY_SOURCE:1,AMBIGUOUS_KEY_TARGET:2});
  }
});

test('exact numeric pairs survive collisions but do not license a second inferred pair', () => {
  const r=pair('01,A\n1,B','001,C\n1,B');
  assert.equal(r.matched,1);
  assert.deepEqual(r.counts,{AMBIGUOUS_KEY_SOURCE:1,AMBIGUOUS_KEY_TARGET:1});
  assert.deepEqual(pair('0ABC,X','ABC,X').counts,{MISSING_IN_TARGET:1,EXTRA_IN_TARGET:1});
  assert.deepEqual(pair('1.0,X\n1,Y','1.0,X\n1,Y').counts,{});
});

test('unique numeric padding, decimal suffixes and changed fields all remain evident', () => {
  for (const [a,b] of [['000502','502'],['00000','0'],['1','1.00'],['1.0','1'],['02','2.0']]) {
    const r=pair(a+',Left',b+',Right');
    assert.equal(r.matched,1);
    assert.deepEqual(r.counts,{KEY_FORMAT:1,VALUE_MISMATCH:1});
    assert.equal(r.findings[0].from,a);
    assert.equal(r.findings[0].to,b);
  }
});

test('repeated keys never compare arbitrary first-row values', () => {
  for (const many of ['A,One\nA,Two','a,Two\nA,One']) {
    const a=pair(many,'A,Something'), b=pair('A,Something',many);
    assert.equal(a.matched,0);
    assert.equal(b.matched,0);
    assert.deepEqual(a.counts,{DUPLICATE_KEY_SOURCE:1});
    assert.deepEqual(b.counts,{DUPLICATE_KEY_TARGET:1});
    assert.deepEqual(pair(many,many).counts,{DUPLICATE_KEY_SOURCE:1,DUPLICATE_KEY_TARGET:1});
  }
  assert.equal(pair('01,One\n01,One','1,One').matched,0);
});

test('only unambiguous column names align, and unmatched labels are shown verbatim', () => {
  const r=run('ID, Part  Code ,Quantity,Cost $,重量,Cost %\nA,X,2,8,4,70',
    'ID,part_code,Quantity,Cost,数量\nA,X,2,8,4');
  assert.deepEqual(r.compared.sort(),[' Part  Code ','Quantity']);
  assert.deepEqual(r.oldOnly,['Cost $','重量','Cost %']);
  assert.deepEqual(r.newOnly,['Cost','数量']);
  const x=run('ID,Part Code,Part_Code\nA,X,B','ID,Part-Code\nA,X');
  assert.equal(x.compared.length,0);
  assert.deepEqual(x.oldOnly,['Part Code','Part_Code']);
  assert.deepEqual(x.newOnly,['Part-Code']);
});

test('no shared data headings leaves a bounded ID-only comparison', () => {
  const r=run('ID,Old\n01,Y','Code,New\n01,N');
  assert.equal(r.matched,1);
  assert.deepEqual(r.compared,[]);
  assert.deepEqual(r.oldOnly,['Old']);
  assert.deepEqual(r.newOnly,['New']);
  assert.deepEqual(r.counts,{});
});

test('values preserve material digits and formatting rules', () => {
  for (const [a,b] of [['001','1'],['1$2','12'],['1 2','12'],['3.00000000000000001','3.00000000000000002'],
    ['1.00000000000000001','1'],['2025-03-04T00:00:00Z','2025-03-04T00:00:00']]) assert.equal(IC.same(a,b),false);
  for (const [a,b] of [['03/04/2025','2025-03-04'],['$1,000.00','1000'],['(.1)','-0.10'],
    [' March   N ','march n'],['.01','1%']]) assert.equal(IC.same(a,b),true);
});

test('asset example selects the ID and compares only unambiguous pairs', () => {
  const from=parse('Asset ID,Warranty ends,Room,Cost\n001007,06/30/2028,0106,"1,850.00"\n001004,,0103,12.00');
  const to=parse('asset_id,warranty_ends,room,cost\n1007,,106,1850\n001004,,0103,12');
  const key=IC.suggestKey(from,to);
  assert.equal(key.oldKey,0);
  assert.equal(key.newKey,0);
  assert.deepEqual(compare(from,to,0,0).counts,{KEY_FORMAT:1,VALUE_DROPPED:1,VALUE_MISMATCH:1});
});
