/* Match the two Shopify exports locally. Order validation follows
   examples/order-variance/shopify-local.html, catalog-change-review #77. */
(function(root){
'use strict';
const P=typeof module==='object'?require('./packcheck.js'):root.PackCheck;
const fields=['Name','Financial Status','Paid at','Currency','Subtotal','Discount Code','Discount Amount','Refunded Amount','Cancelled at','Lineitem quantity','Lineitem sku','Lineitem price','Lineitem discount'];
const fail=msg=>{throw Error(msg)};
function parse(text,required,kind){
 const rows=[],map=new Set();let header,indices,record=[],v='',quoted=false,end=false;
 const invalid=()=>fail('Check CSV formatting in '+kind+' at record '+(header?rows.length+2:1)+'.');
 function field(){if(record.length>=300)invalid();record.push(v);v='';end=false}
 function finish(){
  field();
  if(!header){
   header=record;
   if(header.some(s=>!s||map.has(s)||!map.add(s)))invalid();
   if(kind==='prices'&&header.length!==4)invalid();
   indices=required.map(h=>{const i=header.indexOf(h);if(i<0)fail('Missing '+h+' in '+kind+'.');return i});
  }else{
   if(record.length!==header.length)invalid();
   if(rows.length>=50000)fail('Limit each file to 50,000 data records.');
   rows.push(indices.map(i=>record[i]));
  }
  record=[];
 }
 text=text.replace(/^\uFEFF/,'');
 if(text.includes('\0'))invalid();
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c!=='"')v+=c;else if(text[i+1]==='"'){v+='"';i++}else{quoted=false;end=true}}
  else if(c===',')field();
  else if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;finish()}
  else if(end)invalid();
  else if(c==='"'){if(v)invalid();quoted=true}
  else v+=c;
 }
 if(quoted)invalid();
 if(record.length||v||end)finish();
 if(!rows.length)fail('No rows in '+kind+'.');
 return rows;
}
const cents=s=>/^[0-9]{1,11}(\.[0-9]{1,2})?$/.test(s)?BigInt(s.split('.')[0])*100n+BigInt((s.split('.')[1]||'').padEnd(2,'0')):null;
const count=s=>/^[1-9][0-9]{0,5}$/.test(s);
function validDate(s){
 const m=/^(\d{4}-\d\d-\d\d)(?:[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?: ?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d))?)?$/.exec(s);
 if(!m)return false;
 const date=new Date(m[1]+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===m[1];
}
const clean=s=>s.length>0&&s.length<=128&&s.trim()===s&&!/[\x00-\x1f\x7f]/.test(s);
const usd=n=>'$'+(n/100n).toLocaleString('en-US')+'.'+(n%100n).toString().padStart(2,'0');

function match(catalog,orders){
 if([catalog,orders].some(s=>typeof s!=='string'||!s.length||s.length>4194304))fail('Choose two nonempty CSV files up to 4 MiB each.');
 if(catalog.includes('\0')||catalog.split(/\r\n|[\r\n]/).length>50002)fail('Check the product file and keep it under 50,000 lines.');
 // Reject blank records that would shift source record numbers.
 parse(catalog,[],'products');
 const products=P.fromCsv(catalog);
 if(!products.columns.includes('sku'))fail('Include SKU or Variant SKU in the product export.');
 if(!products.hasCompareAt)fail('Include the Compare-at price column, even if the amounts are blank.');
 const unique=new Map(), flagged=new Map();
 for(const p of products)for(const v of p.variants){
  if(!clean(v.sku))continue;
  unique.set(v.sku,unique.has(v.sku)?null:v.sourceRow);
 }
 const analysis=P.analyze(products,''), warnings=P.priceContext(analysis);
 let skipped=0;
 for(const g of warnings.groups){
  const b=g.big;
  if(!['persists','none'].includes(g.status)||!clean(b.sku)||unique.get(b.sku)!==b.sourceRow||
     !Number.isSafeInteger(b.price)||b.price<=0||g.small.qty>=b.qty){skipped++;continue}
  // One larger pack can appear in multiple comparisons. Count each order line only once.
  if(!flagged.has(b.sku)) flagged.set(b.sku,{product:b.sourceRow,smaller:g.small.sourceRow,
    units:b.qty,price:BigInt(b.price),count:0n,lines:[],title:g.product,pack:b.label});
 }
 const data=parse(orders,fields,'orders'),groups=new Map();
 let current;
 data.forEach((row,i)=>{
  const name=row[0]||current;
  if(!name||!clean(name))fail('Check the order name at record '+(i+2)+'.');
  if(name!==current&&groups.has(name))fail('An order appears in separate sections. Use the original export order.');
  if(!groups.has(name))groups.set(name,[]);
  const lines=groups.get(name);
  if(!row[0]&&row.slice(1,9).some(Boolean))fail('Missing order name at record '+(i+2)+'.');
  lines.push({r:row,num:i+2});current=name;
 });
 const review=[],other=new Map();
 function hold(line,reason){other.set(reason,(other.get(reason)||0)+1);review.push([line.num,reason])}
 for(const group of groups.values()){
  const r=group[0].r;let issue='',total=0n;
  if(r[1].toLowerCase()!=='paid'||!validDate(r[2])||r[8])issue='Payment or cancellation';
  else if(r[3]!=='USD')issue='Currency';
  else if(cents(r[7])!==0n)issue='Refund or missing refund amount';
  else if(r[5]||cents(r[6])!==0n)issue='Order discount or missing amount';
  for(const {r:line} of group){
   if(issue)break;
   if(line!==r&&line.slice(1,9).some(Boolean)){issue='Repeated or inconsistent order details';break}
   if(!count(line[9])||cents(line[11])===null){issue='Invalid price or quantity';break}
   if(cents(line[12])!==0n){issue='Line discount or missing amount';break}
   total+=BigInt(line[9])*cents(line[11]);
  }
  if(!issue&&total!==cents(r[4]))issue='Check subtotal';
  for(const line of group){
   if(issue){hold(line,issue);continue}
   const [, , , , , , , , ,quantity,sku,paid]=line.r;

   if(!clean(sku)||unique.get(sku)===null){hold(line,'Missing or reused SKU');continue}
   if(!unique.has(sku)){hold(line,'No product match');continue}
   const hit=flagged.get(sku);
   if(!hit){hold(line,'Outside selected warnings');continue}
   if(cents(paid)!==hit.price){hold(line,'Different order price');continue}
   hit.count+=BigInt(quantity);
   hit.lines.push([line.num,BigInt(quantity)]);
  }
 }
 const hits=Array.from(flagged.values()).filter(hit=>hit.lines.length)
  .sort((a,b)=>b.lines.length-a.lines.length||a.product-b.product);
 return {hits,review,other,lines:data.length,matched:data.length-review.length,targets:flagged.size,skipped,
   warnings:warnings.groups.length,products:products.length,variants:analysis.stats.variants};
}
function variance(hit,s){
 if(!s)return '';
 const value=cents(s);
 if(value===null)return 'Enter a USD price with up to two decimal places.';
 const difference=(hit.price-value)*hit.count;
 return difference===0n?'Matches your rate':usd(difference>0n?difference:-difference)+(difference>0n?' above':' below')+' your rate across these packs';
}
function csv(out){
 const rows=out.review.map(([i,r])=>[i,r,'','','','','']);
 for(const h of out.hits)for(const [i,q] of h.lines)rows.push([i,'Listed pack price paid',h.product,h.smaller,h.units,q,h.price]);
 return ['order_record,review,product_record,smaller_pack_record,units_per_pack,packs,price_usd_cents',
  ...rows.sort((a,b)=>a[0]-b[0]).map(row=>row.join(','))].join('\r\n')+'\r\n';
}
const products='Handle,Title,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Compare At Price\njar,Amber jars,Pack,Pack of 48,BOX,74.40,\njar,,,Pack of 144,0017,18.60,\nseal,Seals,Pack,Pack of 6,SL6,12.00,\nseal,,,Pack of 12,SL12,12.00,20.00';
const orders=[fields.join(','),'#A,paid,2026-12-04,USD,37.20,,0,0,,2,0017,18.60,0','#B,paid,2026-12-05,USD,93.00,,0,0,,1,BOX,74.40,0','#B,,,,,,,,,1,0017,18.60,0','#C,paid,2026-12-06,USD,186.00,,0,0,,1,0017,186.00,0','#D,paid,2026-12-07,USD,12.00,,0,0,,1,SL12,12.00,0','#E,paid,2026-12-08,USD,18.60,,0,18.60,,1,0017,18.60,0'].join('\n');
const api={match,variance,csv,usd,products,orders};
if(typeof module==='object')module.exports=api;else root.PackOrders=api;
})(typeof self!=='undefined'?self:this);
