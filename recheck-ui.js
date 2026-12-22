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
  function ask(r) {
    const counts = r && !demo ?
      'Approved rows: '+r.rows+'. First findings: '+r.first+'. Cleared: '+r.cleared+'. Still open: '+r.open+'. New: '+r.added+'.\n' : '';
    const note='I would like a fixed-price quote for an independent import recheck.\n'+counts+
      'Type of records:\nOld and new systems:\nDate I need a quote:\nResults needed by:\nWho will approve the corrections:';
    $('form').href='https://form.jotform.com/263065301224041?whatIs=Import%20check&q4_textarea2='+encodeURIComponent(note);
    $('mail').href='mailto:hunter@hunterworkflowconsulting.com?subject=Import%20check&body='+encodeURIComponent(note);
    $('privacy').textContent=counts?'The links below include counts only. Review the message before sending. Leave out files, IDs and private details.':caption;
  }
  function invalidate(clearFiles) {
    revision++; report=null; demo=false; page=0;
    if (clearFiles) files.forEach(f=>{ f.value=''; });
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
    $('headline').textContent=r.corrected?fmt(r.corrected)+(r.corrected===1?' issue needs review':' issues need review'):'No differences remain in the checked fields';
    for(const [key,count] of [['cleared',r.cleared],['open',r.open],['new',r.added]]){
      const card=element('div',labels[key],'stat '+key); card.prepend(element('strong',fmt(count))); $('metrics').append(card);
    }
    $('summary').textContent=demo?'The gasket quantity was fixed. The roller is still in bin C2 instead of C1. The belt count changed from 8 to 6.':
      fmt(r.rows)+' approved records. The first comparison found '+fmt(r.first)+(r.first===1?' issue. ':' issues. ')+
      (r.corrected?'Check new differences before closing the original issues.':'Confirm the original is complete and the business rules are correct before sign-off.');
    $('list').hidden=!r.issues.length; renderRows(); ask(r);
    $('results').hidden=false; $('headline').focus(); $('results').scrollIntoView({block:'start'});
  }
  function parse(text) {
    const d=window.ImportCheck.parse(text);
    return [d.headers,...d.records.map(r=>r.cells)];
  }
  async function run(isDemo) {
    invalidate(isDemo);
    const ticket=revision; demo=isDemo;
    $('run').disabled=true;
    try {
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
      render(window.HWCRecheck.review(...data));
    } catch(e) {
      if(ticket!==revision)return;
      invalidate(false);
      $('notice').textContent='Could not compare these files. '+(e instanceof TypeError?'Check the format and try again.':e.message);
    } finally {
      if(ticket===revision)$('run').disabled=files.some(f=>!f.files.length);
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
      '<body><h1>Import recheck</h1><p>Hunter &amp; Co. · '+(demo?'Fictional parts example':'Private record-level report')+' · '+new Date().toISOString()+'</p>',
      '<p>Approved rows '+r.rows+' · First findings '+r.first+' · Cleared '+r.cleared+' · Open '+r.open+' · New '+r.added+'</p>',
      '<p>Exact text comparison. Empty strings appear as [empty]. Record events are labeled (record). A missing record keeps its prior differences open. Verify any intentional changes and the completeness of the original separately.</p>',
      '<table><thead><tr><th>Status</th><th>ID</th><th>Field</th><th>Expected</th><th>First import</th><th>Correction</th></tr></thead><tbody>'];
    for(const issue of r.issues) out.push('<tr>'+fields.map(k=>'<td>'+escapeHtml(value(issue,k))+'</td>').join('')+'</tr>');
    out.push('</tbody></table></body></html>');
    const link=element('a','Download');
    const url=URL.createObjectURL(new Blob(out,{type:'text/html;charset=utf-8'}));
    link.download=demo?'example-recheck.html':'private-recheck.html';link.href=url;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  files.forEach(f=>f.addEventListener('change',()=>invalidate(false)));
  $('demo').onclick=()=>run(true); $('run').onclick=()=>run(false);
  $('reset').onclick=()=>invalidate(true);
  $('show').onchange=()=>{page=0;renderRows();};
  $('prev').onclick=()=>{page--;renderRows();}; $('next').onclick=()=>{page++;renderRows();};
  $('save').onclick=download;
  window.addEventListener('pageshow',e=>{if(e.persisted)invalidate(true);});
  invalidate(true);
}());
