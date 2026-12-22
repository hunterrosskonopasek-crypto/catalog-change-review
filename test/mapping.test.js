'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mapped } = require('../recheck.js');

const options = () => ({keys:[0,1], first:[1,2,0], corrected:[2,0,1]});
const sample = [['01','A','3'], ['01','B','3'], ['02','A','4']];
function files(base=sample, first=base, fixed=base) {
  return [
    [['Site','Part','Qty'], ...base.map(r=>r.slice())],
    [['Units','Location','SKU'], ...first.map(([s,p,q])=>[q,s,p])],
    [['Code','Stock','Depot'], ...fixed.map(([s,p,q])=>[p,q,s])]
  ];
}
function check(tables, config, cleared, open, added) {
  const before = JSON.stringify([tables,config]);
  const r = mapped(tables,config);
  assert.equal(JSON.stringify([tables,config]),before);
  assert.ok(r.mapping && typeof r.mapping === 'object');
  assert.deepEqual([r.rows,r.first,r.corrected,r.cleared,r.open,r.added],
    [tables[0].length-1,cleared+open,open+added,cleared,open,added]);
  assert.equal(r.issues.length,cleared+open+added);
  for (const [status,count] of [['cleared',cleared],['open',open],['new',added]]) {
    assert.equal(r.issues.filter(x=>x.status===status).length,count);
  }
  for (const issue of r.issues) {
    assert.equal(typeof issue.id,'string');
    assert.ok(issue.id.trim());
  }
  return r.issues;
}

test('mapped: renamed headers, independent row order and repeated individual keys',()=>{
  check(files(sample,[sample[2],sample[0],sample[1]],[...sample].reverse()),options(),0,0,0);
  check(files(),{...options(),keys:[1,0]},0,0,0);
});

test('mapped: compares literal values using the original field, retaining both key parts',()=>{
  const a=[['01','B','03'],['02','A','4'],['01','A','2']];
  const b=[['02','A','4 '],['01','A','3'],['01','B','3.0']];
  const issues=check(files(sample,a,b),options(),1,1,1);
  for(const [status,s,p,before,after,expected] of [
    ['cleared','01','A','2','3','3'],['open','01','B','03','3.0','3'],['new','02','A','4','4 ','4']
  ]){
    const row=issues.find(x=>x.status===status);
    assert.ok(row.id.includes(s) && row.id.includes(p));
    assert.deepEqual([row.field,row.before,row.after,row.expected],['Qty',before,after,expected]);
  }
});

test('mapped: disappearing records cannot clear previous field issues, returning rows must match',()=>{
  const a=[['01','A','0'],['09','Z','8']];
  const b=[['01','B','7'],['02','A','4'],['10','Z','8']];
  const issues=check(files(sample,a,b),options(),2,2,3);
  assert.ok(issues.some(x=>x.status==='open' && x.field==='Qty' && x.after==='(record missing)'));
  assert.ok(issues.some(x=>x.status==='open' && x.field==='(record)' && x.after==='present with differences'));
  assert.equal(issues.filter(x=>x.field==='(record)').length,5);
});

test('mapped: tuple identity is unambiguous for delimiters, quotes and JSON-like parts',()=>{
  const ids=[['a|b','c'],['a','b|c'],['a,b','c'],['a','b,c'],['a / b','c'],['a','b / c'],
    ['a","b','c'],['a','b","c'],['["a","b"]','c'],['__proto__','constructor']];
  const base=ids.map(([a,b],i)=>[a,b,String(i)]);
  const first=base.map(([a,b],i)=>[a,b,'wrong'+i]).reverse();
  const issues=check(files(base,first,base),options(),ids.length,0,0);
  assert.equal(new Set(issues.map(x=>x.id)).size,ids.length);
  for(const x of issues) assert.equal(x.before,'wrong'+x.expected);
});

test('mapped: preserves zeros, case, unicode and exact cross-export identity',()=>{
  const ids=['01','1','A','a','\u00e9','\uff21'];
  const rows=ids.map((p,i)=>['S',p,String(i)]);
  check(files(rows,[...rows].reverse(),rows),options(),0,0,0);
  const different=rows.map(r=>r.slice());
  different[4][1]='e\u0301';
  assert.throws(()=>mapped(files(rows,different,rows),options()));
  different[4][1]='E';
  const issues=check(files(rows,different,rows),options(),2,0,0);
  assert.ok(issues.every(x=>x.field==='(record)'));
});

test('mapped: single key can be away from column zero, duplicate and blank data allowed',()=>{
  const rows=[['','001','x'],['','002','x']];
  const first=[['S','002','x'],['','001','y']];
  const issues=check(files(rows,first,rows),{...options(),keys:[1]},2,0,0);
  assert.deepEqual(issues.map(x=>x.field).sort(),['Qty','Site']);
});

test('mapped: accepts widths 2 and 32 and rejects out-of-contract widths',()=>{
  for (const n of [1,2,32,33]){
    const indices=Array.from({length:n},(_,i)=>i);
    const t=[indices.map(i=>'F'+i),indices.map(i=>'v'+i)];
    const rev=t.map(r=>r.slice().reverse());
    const cfg={keys:[n-1],first:indices.slice().reverse(),corrected:indices};
    if(n===2 || n===32) check([t,rev,t],cfg,0,0,0);
    else assert.throws(()=>mapped([t,rev,t],cfg));
    if(n===2) assert.throws(()=>mapped([t,rev,t],{...cfg,keys:[0,1]}));
  }
});

test('mapped: rejects malformed index selections and non-bijective mappings',()=>{
  for(const keys of [[],[0,1,2],[1,1],[-1],[3],[0.5],['1'],[true],null,undefined,1,Array(1)]){
    assert.throws(()=>mapped(files(),{...options(),keys}));
  }
  for(const dest of ['first','corrected']){
    for(const bad of [null,undefined,'120',[],[1,2],[1,2,0,3],[1,1,0],[1,2,3],[1,2,-1],
      [1,'2',0],[1,2,0.1],[true,2,0],[1,,0]]){
      assert.throws(()=>mapped(files(),{...options(),[dest]:bad}));
    }
  }
  for(const t of [[],files().slice(0,2),[...files(),files()[0]]]) assert.throws(()=>mapped(t,options()));
});

for (const [i,name,keys] of [[0,'original',[0,1]],[1,'first',[1,2]],[2,'corrected',[2,0]]]){
  test('mapped: rejects malformed table or headers in '+name,()=>{
    for(const change of [
      t=>t.splice(1), t=>t.forEach(r=>r.push('extra')), t=>t[1].pop(), t=>t[2].push('extra'),
      t=>{t[1][0]=false;}, t=>{t[0]=['A','a','B'];}, t=>{t[0]=['A','\uff21','B'];},
      t=>{t[0]=['A B','A  B','X'];}, t=>{t[0]=['A','B','A'];},
      ...['',' ',' bad','bad ','a\u200bb','(Record)','x'.repeat(101),null].map(h=>t=>{t[0][1]=h;})
    ]){
      const tables=files();
      change(tables[i]);
      assert.throws(()=>mapped(tables,options()));
    }
  });
  test('mapped: validates both key components and tuple uniqueness in '+name,()=>{
    for(const j of keys){
      for(const x of ['',' ',' a','a ','\u200b','A\u2060B','A\tB','A\nB','A\u0000B','A\u202eB',1,null]){
        const tables=files();
        tables[i][1][j]=x;
        assert.throws(()=>mapped(tables,options()));
      }
      const tables=files(),t=tables[i];
      t[2]=t[1].slice();
      t[2][[0,1,2].find(k=>!keys.includes(k))]='different';
      assert.throws(()=>mapped(tables,options()));
      t[1][j]='\u00e9';
      t[2][j]='e\u0301';
      assert.throws(()=>mapped(tables,options()));
    }
  });
}
