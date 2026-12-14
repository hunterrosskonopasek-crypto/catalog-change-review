'use strict';
const {Liquid}=require('liquidjs');
const fs=require('node:fs'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const engine=new Liquid({strictFilters:true,jsTruthy:false});
const source=fs.readFileSync('piece-details.liquid','utf8');
const parsed=engine.parse(source);
const typed=(type,value)=>({type,value});
const measurement=(type,value,unit)=>typed(type,{value,unit});
const first={
  material:typed('single_line_text_field','Stoneware & ash glaze'),
  mass:measurement('weight',312,'g'),
  height:measurement('dimension',118,'mm'),
  width:measurement('dimension',7.2,'cm'),
  note:typed('multi_line_text_field','Hand-thrown.\nSpeckled surface.')
};
const states=[
  {sku:'001',label:'Original',title:'Ash vessel',fields:first},
  {sku:'002',label:'New piece',title:'Sand cup',fields:{material:typed('single_line_text_field','Porcelain'),height:measurement('dimension',6.8,'cm')}},
  {sku:'001',label:'Edit original',title:'Ash vessel',fields:{...first,mass:measurement('weight',318,'g'),note:typed('multi_line_text_field','')}},
  {sku:'003',label:'Empty fields',title:'Test tile',fields:{}}
];
const render=piece=>engine.renderSync(parsed,{product:{metafields:{piece}}}).trim();
const rendered=states.map(row=>render(row.fields));
let checks=0;
function check(v){assert.ok(v);checks++}
check(rendered[0].includes('Stoneware &amp; ash glaze'));
check(rendered[0].includes('312 g'));
check(rendered[0].includes('118 mm'));
check(rendered[0].includes('7.2 cm'));
check(/Hand-thrown\.<br\s*\/?>\s*Speckled surface\./.test(rendered[0]));
check(rendered[1].includes('Porcelain')&&rendered[1].includes('6.8 cm'));
check(!/Item weight|About this piece|Width|ash glaze|312/.test(rendered[1]));
check(rendered[2].includes('318 g')&&!/About this piece|312 g/.test(rendered[2]));
check(rendered[3]==='');
check(render({material:typed('single_line_text_field','   '),note:typed('multi_line_text_field',' \n ')})==='');
check(render({mass:measurement('weight',22,'')})==='');
check(render({height:measurement('dimension',null,'cm')})==='');
check(render({height:measurement('weight',23,'g')})==='');
check(render({width:measurement('dimension',0,'mm')}).includes('0 mm'));
check(render({material:typed('single_line_text_field','<em>Test</em>')}).includes('&lt;em&gt;Test&lt;/em&gt;'));
check(!render({note:typed('multi_line_text_field','<a href="/">X</a>')}).includes('<a '));
check(render(first)===rendered[0]);
const json=JSON.stringify({states,rendered},null,2)+'\n';
fs.writeFileSync('fixtures.json',json);
const template=fs.readFileSync('view.html','utf8');
const html=template.replace('<!--states-->',states.map((row,index)=>{
 const visible=Object.entries(row.fields).filter(([k,v])=>v.value!=='').map(([key,prop])=>'<tr><th scope="row">'+key+'</th><td>'+engine.parseAndRenderSync('{{ value | escape }}',{value:typeof prop.value==='object'?prop.value.value+' '+prop.value.unit:prop.value})+'</td></tr>').join('');
 return '<section id="piece'+index+'"><p class="step">0'+(index+1)+' / '+row.label+'</p><h2>'+row.title+' · '+row.sku+'</h2><div class="pair"><article><h3>Saved product fields</h3>'+(visible?'<table><tbody>'+visible+'</tbody></table>':'<p>No values entered.</p>')+'</article><article><h3>Rendered details</h3>'+(rendered[index]||'<p class="empty">No details block appears.</p>')+'</article></div><p class="why">'+[
 'Compare each measurement to the source. Preserve units as entered.',
 'The cup has no weight, width or note. Check that no vessel detail carries over.',
 'The weight changed to 318 g. The cleared note disappears with its label.',
 'All fields are empty. The template omits the entire description list.'
 ][index]+'</p></section>';
}).join('\n'));
check(!html.includes('<!--states-->')&&html.match(/class="piece-details"/g).length===3);
check(!/<script|<form|<iframe|<img/i.test(html));
fs.writeFileSync('sample.html',html);
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
console.log(JSON.stringify({cases:states.length,checks,source:hash(source),snapshot:hash(json),sample:hash(html),engine:'LiquidJS 10.31.0',liveStore:false},null,2));

