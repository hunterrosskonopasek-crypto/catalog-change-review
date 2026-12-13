#!/usr/bin/env node
'use strict';
// Data enters only through standard input. Never print product data or parser errors to CI.
const engine=require('./pack-copy.js');
const example='https://hunterworkflowconsulting.com/product-description-pack-check?utm_source=github&utm_medium=cli&utm_campaign=pack-review';
async function run(){
  const args=process.argv.slice(2);
  if(args.length>1 || (args.length && !['--json','--report'].includes(args[0])) || process.stdin.isTTY){
    console.error('Use node listing-copy/check.cjs [--json | --report] < prepared.csv');
    return 2;
  }
  const chunks=[];
  let length=0;
  for await (const chunk of process.stdin){
    length+=chunk.length;
    if(length>262144)throw new Error();
    chunks.push(chunk);
  }
  const source=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
  const list=engine.parse(source), counts=engine.summary(list);
  const open=counts.total-counts.match;
  if(args[0]==='--json')console.log(JSON.stringify({...counts,review:open}));
  else if(args[0]==='--report')process.stdout.write(engine.report(list));
  else{
    console.log('Pack counts | '+counts.total+' checked | '+counts.match+' matching | '+counts.conflict+' different | '+counts.missing+' missing | '+counts.ambiguous+' ambiguous');
    if(open) console.log('Review the flagged descriptions before release. Try the worked example at '+example);
    else console.log('Check variant identity and the selling unit separately before release.');
  }
  return open?1:0;
}
run().then(code=>{process.exitCode=code;}).catch(()=>{
  console.error('Cannot check this export. Use the UTF-8 template with up to 100 unique SKUs and 256 KiB.');
  process.exitCode=2;
});
