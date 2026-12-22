(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const files = ['baseline', 'first', 'corrected'].map($);
  const fmt = n => n.toLocaleString('en-US');
  const labels = {cleared:'Cleared', open:'Still open', new:'New'};
  const fields = ['status', 'id', 'field', 'expected', 'before', 'after'];
  const caption = 'Start with the type of records and your deadline. Leave out customer details and attachments.';
  const sample = [
    'Part,On hand,Bin\nGasket,12,A1\nBelt,8,B2\nRoller,4,C1\nWasher,50,D1',
    'Part,On hand,Bin\nGasket,10,A1\nBelt,8,B2\nRoller,4,C2\nWasher,50,D1',
    'Part,On hand,Bin\nRoller,4,C2\nGasket,12,A1\nWasher,50,D1\nBelt,6,B2'
  ];
  let revision=0, report, demo=false, page=0;
  let loaded=null;
  const stockrooms = [
    'Part,Stockroom,On hand,Order unit\n00142,North,12,CASE\n00142,South,18,CASE',
    'Count,Item,Site,Unit\n14,00142,South,CASE\n16,00142,North,CASE',
    'Site,Unit,Item,Count\nSouth,EA,00142,18\nNorth,CASE,00142,12'
  ];
  function ask(r) {
    const counts = r && !demo ?
      'Approved rows: '+r.rows+'. First findings: '+r.first+'. Cleared: '+r.cleared+'. Still open: '+r.open+'. New: '+r.added+'.\n' : '';
    const scope=counts && r.mapping ? 'Identifier fields: '+r.keys.length+'. Columns: '+r.mapping.length+'. Renamed columns: '+
      r.mapping.filter(m=>m.source!==m.first||m.source!==m.corrected).length+'.\n' : '';
    const note='I would like a fixed-price quote for an independent import recheck.\n'+counts+scope+
      'Type of records:\nOld and new systems:\nDate I need a quote:\nResults needed by:\nWho will approve the corrections:';
    $('form').href='https://form.jotform.com/263065301224041?whatIs=Import%20check&q4_textarea2='+encodeURIComponent(note);
    $('mail').href='mailto:hunter@hunterworkflowconsulting.com?subject=Import%20check&body='+encodeURIComponent(note);
    $('privacy').textContent=counts?'The links below include counts only. Review the message before sending. Leave out files, IDs and private details.':caption;
  }
  function invalidate(clearFiles, keepMapping=false) {
    revision++; report=null; demo=false; page=0;
    $('excelStatus').textContent='';
    if (clearFiles) files.forEach(f=>{ f.value=''; });
    if (!keepMapping) {
      loaded=null;
      for(const id of ['pairs','keyChoices','pairState']) $(id).replaceChildren();
      $('match').textContent='Match columns';
      $('match').setAttribute('aria-expanded','false');
      $('mapping').hidden=true;
    }
    $('match').disabled=files.some(f=>!f.files.length);
    $('results').hidden=true; $('show').value='all';
    for (const id of ['rows','metrics','notice','headline','summary','mode','range']) $(id).replaceChildren();
    $('run').disabled=files.some(f=>!f.files.length);
    ask(null);
  }
  function element(tag, text, style) {
    const e=document.createElement(tag); e.textContent=text;
    if(style)e.className=style;
    return e;
  }
  function value(i,key) {
    if(key==='status')return labels[i.status];
    if(key==='id' && i.positions)return i.id+'\nRecords '+i.positions.map(n=>n===null?'–':n).join(' / ');
    if(i[key]==='')return '[empty]';
    return i[key];
  }
  function renderRows() {
    const mode=$('show').value;
    const rows=report.issues.filter(i=>mode==='all'||mode===i.status||(mode==='pending'&&i.status!=='cleared'));
    const start=page*25;
    $('rows').replaceChildren();
    for(const i of rows.slice(start,start+25)){
      const tr=document.createElement('tr');
      for (const key of fields)tr.append(element('td',value(i,key),key==='status'?i.status:''));
      $('rows').append(tr);
    }
    $('range').textContent=rows.length?fmt(start+1)+'–'+fmt(Math.min(rows.length,start+25))+' of '+fmt(rows.length)+' findings':'No findings in this view.';
    $('prev').disabled=!page; $('next').disabled=start+25>=rows.length;
  }
  function render(r) {
    report=r; $('mode').textContent=demo?'Fictional parts example':'Your exports';
    if(r.mapping) $('mode').textContent=(demo?(r.keys.length===2?'Fictional stockrooms':'Fictional parts example'):'Your exports')+' · ID fields in order · '+JSON.stringify(r.keys);
    $('headline').textContent=r.corrected?fmt(r.corrected)+(r.corrected===1?' issue needs review':' issues need review'):'No differences remain in the checked fields';
    for(const [key,count] of [['cleared',r.cleared],['open',r.open],['new',r.added]]){
      const card=element('div',labels[key],'stat '+key); card.prepend(element('strong',fmt(count))); $('metrics').append(card);
    }
    $('summary').textContent=demo?'The gasket quantity was fixed. The roller is still in bin C2 instead of C1. The belt count changed from 8 to 6.':
      fmt(r.rows)+' approved records. The first comparison found '+fmt(r.first)+(r.first===1?' issue. ':' issues. ')+
      (r.corrected?'Check new differences before closing the original issues.':'Confirm the original is complete and the business rules are correct before sign-off.');
    if(r.mapping) {
      if(demo && r.keys.length===2) $('summary').textContent='Both stockrooms now have the right count. Check part 00142 in South. Its order unit changed from CASE to EA.';
      $('summary').append(element('small','Record numbers below follow the original, first import and correction, in that order. Start at 1 after the header and skip blank lines. A dash means the record was absent.','rowGuide'));
    }
    $('list').hidden=!r.issues.length; renderRows(); ask(r);
    $('results').hidden=false; $('headline').focus(); $('results').scrollIntoView({block:'start'});
  }
  function parse(text) {
    const d=window.ImportCheck.parse(text);
    return [d.headers,...d.records.map(r=>r.cells)];
  }
  function choice(parent, id, title, opts, chosen, blank) {
    const label=element('label',title);
    const select=document.createElement('select'); select.id=id;
    if (blank) select.add(new Option(blank,'-1'));
    opts.forEach((h,i)=>select.add(new Option(h,String(i))));
    select.value=String(chosen);
    label.append(select); parent.append(label);
    return select;
  }
  function plan() {
    const nums=inputs=>inputs.map(s=>Number(s.value));
    return {keys:nums(loaded.key).filter(n=>n>=0),first:nums(loaded.first),corrected:nums(loaded.corrected)};
  }
  function reflect() {
    const p=plan();
    const ready=a=>!a.includes(-1)&&new Set(a).size===a.length;
    const valid=ready(p.first)&&ready(p.corrected)&&ready(p.keys)&&p.keys.length<p.first.length;
    $('pairState').textContent=valid?'Each column is paired once. Check the choices before comparing.':
      'Complete all matches. Use each column once and choose distinct ID fields.';
    $('run').disabled=!valid;
  }
  function openMap(data) {
    const heads=window.HWCRecheck.layouts(data), h=heads[0];
    loaded={data,key:[],first:[],corrected:[]};
    loaded.key.push(choice($('keyChoices'),'primary','First ID field',h,0));
    if(h.length>2)loaded.key.push(choice($('keyChoices'),'secondary','Second ID field',h,-1,'None'));
    for(const [i,header] of h.entries()) {
      const div=element('div','','pair');
      const source=element('div','Original');
      source.append(element('strong',header)); div.append(source);
      loaded.first.push(choice(div,'first-'+i,'First import',heads[1],heads[1].indexOf(header),'Choose a column'));
      loaded.corrected.push(choice(div,'corrected-'+i,'Correction',heads[2],heads[2].indexOf(header),'Choose a column'));
      $('pairs').append(div);
    }
    $('mapping').hidden=false;
    $('match').textContent='Use default matching';
    $('match').setAttribute('aria-expanded','true');
    reflect(); $('mapTitle').focus();
  }
  $('mapping').addEventListener('change',()=>{ if(loaded){invalidate(false,true);reflect();} });
  async function run(isDemo, configure=false, twoSites=false) {
    invalidate(isDemo, !isDemo && !configure && !!loaded);
    const ticket=revision; demo=isDemo;
    $('run').disabled=true; $('match').disabled=true;
    try {
      if(loaded) {
        render(window.HWCRecheck.mapped(loaded.data,plan()));return;
      }
      if(twoSites) {
        render(window.HWCRecheck.mapped(stockrooms.map(parse),{keys:[0,1],first:[1,2,0,3],corrected:[2,0,3,1]}));return;
      }
      const data=[];
      if(isDemo) data.push(...sample.map(parse));
      else for(const input of files) {
        const file=input.files[0];
        if(!file||!file.size||file.size>4000000)throw Error('Choose three nonempty CSVs, each no larger than 4 MB.');
        const buf=await file.arrayBuffer();
        if(ticket!==revision)return;
        let str;
        try{ str=new TextDecoder('utf-8',{fatal:true}).decode(buf); }catch{throw Error('Export all three files as UTF-8 CSV.');}
        data.push(parse(str));
      }
      if(configure){openMap(data);return;}
      // Keep the first identifier in column one for automatic matching.
      // Apply the same cross-file identity rules and record tracing as manual matching.
      const heads=window.HWCRecheck.layouts(data);
      const auto=heads.slice(1).map(headers=>heads[0].map(name=>headers.indexOf(name)));
      if(auto.some(cols=>cols[0]!==0 || cols.includes(-1))) {
        throw Error('Use the same headers and first ID column in each export, or choose Match columns.');
      }
      render(window.HWCRecheck.mapped(data,{keys:[0],first:auto[0],corrected:auto[1]}));
    } catch(e) {
      if(ticket!==revision)return;
      invalidate(false,!!loaded);
      $('notice').textContent='Could not compare these files. '+(e instanceof TypeError?'Check the format and try again.':e.message);
    } finally {
      if(ticket===revision) {
        $('match').disabled=files.some(f=>!f.files.length);
        if(loaded)reflect(); else $('run').disabled=$('match').disabled;
      }
    }
  }
  function escapeHtml(s){
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function download() {
    if(!report)return;
    const r=report;
    const out=['<!doctype html><html lang="en"><meta charset="utf-8"><meta name="referrer" content="no-referrer">',
      '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;">',
      '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Import recheck</title>',
      '<style>body{color:#163c31;font:16px/1.5 Arial;margin:4%}h1{font:36px Georgia}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{text-align:left;vertical-align:top;border:1px solid #b2c5bc;padding:6px;overflow-wrap:anywhere;white-space:pre-wrap}th{background:#e9eddf}tr{break-inside:avoid}@media print{body{font-size:10pt}}</style>',
      '<body><h1>Import recheck</h1><p>Hunter &amp; Co. · '+(demo?'Fictional example':'Private record-level report')+' · '+new Date().toISOString()+'</p>',
      '<p>Approved rows '+r.rows+' · First findings '+r.first+' · Cleared '+r.cleared+' · Open '+r.open+' · New '+r.added+'</p>',
      '<p>Exact text comparison. Empty strings appear as [empty]. Record events are labeled (record). A missing record keeps its prior differences open. Verify any intentional changes and the completeness of the original separately.</p>',
      '<table><thead><tr><th>Status</th><th>ID</th><th>Field</th><th>Expected</th><th>First import</th><th>Correction</th></tr></thead><tbody>'];
    if (r.mapping) {
      const findingsHeader=out.pop();
      out.push('<h2>Column matches</h2><p>Record numbers use original / first import / correction. Count from 1 after the header, skipping blank lines. A dash marks an absent record.</p>',
        '<table><thead><tr><th>Use</th><th>Original</th><th>First import</th><th>Correction</th></tr></thead><tbody>');
      for(const m of r.mapping) out.push('<tr>'+[m.key?'ID '+m.key:'Compare',m.source,m.first,m.corrected].map(v=>'<td>'+escapeHtml(v)+'</td>').join('')+'</tr>');
      out.push('</tbody></table><h2>Findings</h2>',findingsHeader);
    }
    for(const issue of r.issues) out.push('<tr>'+fields.map(k=>'<td>'+escapeHtml(value(issue,k))+'</td>').join('')+'</tr>');
    out.push('</tbody></table></body></html>');
    const link=element('a','Download');
    const url=URL.createObjectURL(new Blob(out,{type:'text/html;charset=utf-8'}));
    link.download=demo?'example-recheck.html':'private-recheck.html';link.href=url;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  files.forEach(f=>f.addEventListener('change',()=>invalidate(false)));
  $('demo').onclick=()=>run(true); $('run').onclick=()=>run(false);
  $('locations').onclick=()=>run(true,false,true);
  $('match').onclick=()=>loaded?invalidate(false):run(false,true);
  $('reset').onclick=()=>invalidate(true);
  $('show').onchange=()=>{page=0;renderRows();};
  $('prev').onclick=()=>{page--;renderRows();}; $('next').onclick=()=>{page++;renderRows();};
  $('save').onclick=download;
  $('excel').onclick=()=>{
    if(!report)return;
    const feedback=$('excelStatus');
    try {
      const file=window.HWCExcel.workbook(report,demo);
      const url=URL.createObjectURL(file);
      const link=element('a','Download Excel');
      link.download=(demo?'example':'private')+'-recheck.xlsx';
      link.href=url; link.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      feedback.textContent='Workbook prepared. Use the blue columns on Findings for your review.';
    } catch(e) {
      feedback.textContent=e.message && e.message.startsWith('Use the HTML report')?
        e.message:'Excel export unavailable. Save the HTML report or reload this page and compare again.';
    }
  };
  window.addEventListener('pageshow',e=>{if(e.persisted)invalidate(true);});
  invalidate(true);
  if(new URLSearchParams(location.search).get('example')==='locations')run(true,false,true);
}());
