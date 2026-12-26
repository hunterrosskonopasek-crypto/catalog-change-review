(function(){
'use strict';
const by=id=>document.getElementById(id), P=window.PackOrders;
let version=0,detail=null;
function clear(files=true){
 version++;
 if(files){by('catalog').value='';by('orders').value=''}
 detail=null;
 by('results').hidden=true;
 by('hits').replaceChildren();
 for(const id of ['scope','headline','error','origin','other'])by(id).textContent='';
}
function append(parent,tag,text){
 const node=document.createElement(tag);node.textContent=text;parent.appendChild(node);return node;
}
function show(out,example){
 detail=out;
 by('origin').textContent=example?'Fictional orders · No store data':'Your local exports';
 by('headline').textContent=out.matched?out.matched+' of '+out.lines+' order lines matched a flagged price':'No lines matched the selected warnings';
 by('scope').textContent=out.products+' product'+(out.products===1?'':'s')+' · '+out.warnings+' price warning'+(out.warnings===1?'':'s')+' · '+out.skipped+' set aside · '+out.targets+' distinct larger pack'+(out.targets===1?'':'s')+' checked. '+(out.hits.length>50?'First 50 matches shown. All records are in the CSV.':'');
 for(const hit of out.hits.slice(0,50)){
  const card=append(by('hits'),'article','');
  append(card,'h3',hit.title+' · '+hit.pack);
  append(card,'p',hit.count+' × '+P.usd(hit.price)+' = '+P.usd(hit.price*hit.count)+' at the listed pack price.');
  append(card,'p','Product record '+hit.product+' compared with '+hit.smaller+'. Order records '+hit.lines.slice(0,12).map(line=>line[0]).join(', ')+(hit.lines.length>12?' and '+(hit.lines.length-12)+' more.':'.'));
  const label=append(card,'label',example?'Fictional approved price per pack (USD)':'Your approved price per pack (USD, optional)');
  const rate=append(label,'input','');rate.inputMode='decimal';rate.autocomplete='off';rate.placeholder='0.00';rate.maxLength=14;
  const value=append(card,'output','');
  if(example)rate.value='186.00';
  function recalc(){value.textContent=P.variance(hit,rate.value)}
  rate.addEventListener('input',recalc);recalc();
  append(card,'small','Applies to the matched packs only. Verify terms and promotions before drawing conclusions.');
 }
 by('other').textContent=out.other.size?'Other lines · '+Array.from(out.other,([why,n])=>why+' ('+n+')').join(' · '):'Every line matched. Confirm the original selling unit and price terms.';
 by('results').hidden=false;by('headline').focus({preventScroll:true});by('results').scrollIntoView({block:'start'});
}
by('example').onclick=()=>{clear();show(P.match(P.products,P.orders),true)};
by('save').onclick=()=>{
 if(!detail)return;
 const url=URL.createObjectURL(new Blob([P.csv(detail)],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='pack-order-review.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};
by('reset').onclick=()=>clear();
for(const id of ['catalog','orders'])by(id).onchange=()=>clear(false);
by('run').onclick=async()=>{
 clear(false);const current=version;
 try{
  const files=['catalog','orders'].map(id=>by(id).files[0]);
  if(files.some(f=>!f||!f.size||f.size>4194304))throw Error('Choose a products CSV and an orders CSV up to 4 MiB each.');
  const text=await Promise.all(files.map(async file=>{
   try{return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
   catch{throw Error('Check that both files are accessible and saved as UTF-8.')}
  }));
  if(version===current)show(P.match(...text),false);
 }catch(e){if(version===current)by('error').textContent=e.message}
};
window.addEventListener('pagehide',()=>clear());
clear();
})();
