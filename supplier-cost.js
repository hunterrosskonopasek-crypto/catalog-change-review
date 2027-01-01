'use strict';
(() => {
  const headings = ['Vendor','ProductSKU','ProductQuantityUoM','ProductUnitPrice'];
  const target = ['sku','selling_unit','base_unit','base_units_per_selling_unit','price_usd_per_selling_unit','evidence_ref','approved_on'];
  const units = new Map([['EA','EA'],['EACH','EA'],['PC','EA'],['PCE','EA'],['CS','CS'],['CASE','CS'],['CTN','CS'],['BOX','BX'],['BX','BX'],['PK','PK'],['PACK','PK']]);
  const sample = [headings.join(','),'Harbor Parts,0041,ea,6','Harbor Parts,0041,case,72','Harbor Parts,0095,box,18'].join('\r\n')+'\r\n';
  // Same three records as the published Edition 1 example. Quantities
  // entered in the illustration never change the approved CSV or its prices.
  const quote = [headings.join(','),'Demo,00017,CASE,30.00','Demo,00017,EACH,2.75','Demo,H-10,BX,19.20'].join('\r\n')+'\r\n';
  const quoteFields = [['EA','12','DEMO-PACK-A','2026-11-01'],['EA','1','DEMO-EACH-A','2026-11-01'],['EA','','DEMO-PACK-H','2026-11-01']];
  function exactPieces(text) {
    if (typeof text !== 'string' || !/^[1-9][0-9]{0,5}$/.test(text)) return null;
    const count=Number(text), cases=Math.floor(count/12), singles=count%12;
    const each=count*275, mix=cases*3000+singles*275;
    return {count,cases,singles,each,mix,saved:each-mix};
  }
  function check(ok, reason) { if (!ok) throw new Error(reason); }
  const maxBytes=2000000, maxRows=5000, perPage=10;
  function safe(s,limit=120) {
    return typeof s === 'string' && s === s.trim() && s.length <= limit &&
      !/[\p{Cc}\p{Cf}\u2028\u2029\ufffd]/u.test(s) && !/^[=+@\-＝＋＠－]/u.test(s);
  }
  function table(text,cols,limit) {
    check(typeof text === 'string' && new TextEncoder().encode(text).length <= limit, 'File exceeds the size limit.');
    const lines = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n');
    check(lines.length >= 2 && lines.length <= maxRows+1, 'Use a header and 1 to 5,000 price rows. Remove empty lines.');
    const records = lines.map((line,i) => {
      const fields = [];
      const field = /(?:"((?:[^"]|"")*)"|([^",]*))(?:,|$)/y;
      let pos = 0;
      for (let j=0;j<cols;j++) {
        field.lastIndex = pos;
        const m = field.exec(line);
        check(m && (j===cols-1 ? !m[0].endsWith(',') && field.lastIndex === line.length : m[0].endsWith(',')),
          'Line '+(i+1)+' needs exactly '+cols+' CSV fields. Check quotes and embedded line breaks.');
        const value = m[1] !== undefined ? m[1].replace(/""/g,'"') : m[2];
        check((cols===7 || value) && safe(value,160),'Check line '+(i+1)+' for blank or unsafe values, extra spaces or fields over 160 characters.');
        fields.push(value);
        pos = field.lastIndex;
      }
      return fields;
    });
    return records;
  }
  function parse(text) {
    const records=table(text,4,maxBytes);
    const header = records.shift();
    const ix = headings.map(h=>header.indexOf(h));
    check(ix.every(n=>n>=0),'Choose the four-column approved prices CSV. For other columns use the full supplier mapper.');
    const seen = new Set();
    return records.map((r,i) => {
      const [vendor, sku, unit, price] = ix.map(n=>r[n]);
      check(vendor === records[0][ix[0]],'Use one vendor per file.');
      const kind = units.get(unit.toUpperCase());
      check(kind,'Check the selling unit on line '+(i+2)+'. Use each, case, box or pack.');
      check(/^\d{1,9}(?:\.\d{1,6})?$/.test(price) && /[1-9]/.test(price),'Use a positive USD price with up to six decimals on line '+(i+2)+'.');
      const key = JSON.stringify([sku,kind]);
      check(!seen.has(key),'Duplicate SKU and unit on line '+(i+2)+'. Check aliases and price tiers.');
      seen.add(key);
      return {vendor,sku,unit,kind,price};
    });
  }
  // A saved draft has no supplier field. Never replace source identifiers,
  // prices or order, reuse a changed quote, or merge with in-progress edits.
  const resumeLimit=4000000;
  function resumeRows(source,text) {
    const [header,...rows]=table(text,7,resumeLimit);
    check(header.every((s,i)=>s===target[i]),'Choose the saved seven-column supplier draft.');
    check(source.length && rows.length===source.length,'The number of price rows has changed.');
    const restored=rows.map(([sku,unit,base,count,price,ref,date],i)=>{
      const original=source[i];
      check(sku===original.sku && unit===original.unit && price===original.price,
        'Price row '+(i+1)+' differs. Check the SKU, selling unit, price and row order.');
      return [base,count,ref,date];
    });
    makeDraft(source,restored);
    return restored;
  }
  function makeDraft(source, details, offset=0) {
    check(source.length === details.length && source.length>0,'Choose a price file.');
    let missing = 0;
    const rows = source.map(({sku,unit,kind,price},i) => {
      const [base,count,ref,date] = details[i], line = 'Price row '+(offset+i+1)+'. ';
      check(base==='' || base==='EA',line+'Choose pieces as the base or leave it blank.');
      check(!count || (/^[1-9]\d{0,8}$/.test(count) && (kind!=='EA'||count==='1')),line+'Use a positive whole number of pieces. An each must have one.');
      check(!count || base==='EA',line+'Confirm the base unit for that count.');
      check(!(base==='EA' && kind==='EA' && !count),line+'Confirm one piece per each or leave the base blank.');
      check(safe(ref),line+'Use a short source reference without a formula, control character or outer spaces.');
      check(!date || (/^[1-9]\d{3}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().slice(0,10)===date),line+'Check the approval date.');
      if (!(base && count && ref && date)) missing++;
      return [sku,unit,base,count,price,ref,date];
    });
    const csv = [target,...rows].map(row=>row.map(v=>/[",]/.test(v) ? '"'+v.replace(/"/g,'""')+'"' : v).join(',')).join('\r\n')+'\r\n';
    return {csv,missing};
  }
  // Only fill pairs that are entirely blank. A partial entry may represent a different approval.
  function fillQuote(rows,ref,date) {
    check(ref && safe(ref),'Enter a source reference of up to 120 characters without outer spaces or formula markers.');
    check(/^[1-9]\d{3}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0,10)===date,'Enter a valid approval date.');
    const indexes = [];
    rows.forEach((row,i)=>{ if(!row[2] && !row[3]) indexes.push(i); });
    return {indexes, ref, date};
  }
  function minutes(lists,rate,setup) {
    if (!/^[1-9]\d{0,5}$/.test(lists) || !/^\d{1,5}(?:\.\d{1,2})?$/.test(rate) ||
        !/[1-9]/.test(rate) || !/^\d{1,6}$/.test(setup)) return null;
    const cents = Math.round(Number(rate)*100);
    return Math.ceil((29900*60+Number(setup)*cents)/(Number(lists)*cents));
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {parse, resumeRows, makeDraft, minutes, sample, quote, quoteFields, exactPieces}; return;
  }
  const el = id=>document.getElementById(id);
  let sequence = 0, source = [], fields = [], example = false, details = [], offset = 0;
  const message = (s,error=false)=>{
    el('status').textContent=s;
    el('status').classList.toggle('error',error);
  };
  let applied=null, dirty=false, started=false;
  function changed() {
    started=dirty=true;
    if(el('resume')) {
      el('resume').hidden=true;
      el('resumeFile').value='';
      el('sameSource').checked=false;
      el('resumeFile').disabled=true;
    }
    el('usd').checked=false;
  }
  function reset() {
    started=dirty=false;
    if(el('resume')){
      el('resume').open=false;el('resume').hidden=true;
      el('sameSource').checked=false;el('resumeFile').disabled=true;el('resumeFile').value='';
      el('matchNote').textContent='Each SKU, unit and price must match in the original row order. Restore before editing.';
      el('matchNote').classList.remove('error');
    }
    applied=null;
    if(el('quoteBatch')){
      el('quoteBatch').open=false;el('quoteBatch').hidden=true;
      el('quoteRef').value=el('quoteDate').value='';
      el('quotePreview').textContent=el('quoteStatus').textContent='';
      el('undoQuote').hidden=true;el('applyQuote').disabled=true;
      el('quoteRef').disabled=el('quoteDate').disabled=false;
    }
    sequence++;
    source=[];fields=[];example=false;details=[];offset=0;
    el('page').replaceChildren();el('range').hidden=el('paging').hidden=true;
    el('file').value='';el('work').hidden=true;el('save').disabled=true;
    el('rows').replaceChildren();el('usd').checked=false;el('counts').textContent='';message('');
  }
  const incomplete = row=>row.some(value=>!value);
  function evaluate() {
    el('save').disabled=true;
    const counts=el('counts');
    try {
      // Validate visible controls before paging. Always validate the full file again on export.
      const values=fields.map((row,i)=>{
        check(row[3].validity.valid,'Price row '+(offset+i+1)+'. Finish the date or clear it.');
        return row.map(input=>input.value);
      });
      makeDraft(source.slice(offset,offset+fields.length),values,offset);
      values.forEach((row,i)=>{details[offset+i]=row;});
      previewQuote();
      const missing=details.reduce((n,row)=>n+Number(incomplete(row)),0);
      el('incomplete').hidden=!missing;
      counts.textContent=missing ? missing+' of '+source.length+' rows still need source details. Blanks stay in the draft.' :
        'All fields filled. Check the values against your source before validation.';
      counts.className='';
      el('save').disabled=!(example || el('usd').checked);
      return true;
    } catch(error) {
      counts.textContent=error.message;counts.className='error';return null;
    }
  }
  function show(text, demo, fromQuote=false) {
    const records=parse(text);
    reset();
    source=records;example=demo;
    if(el('resume')) el('resume').hidden=demo;
    el('work').hidden=false;el('attest').hidden=demo;
    el('save').textContent=demo?'Download fictional draft':'Download seven-column draft';
    message(fromQuote?'Fictional price list. Keep both 00017 prices and leave the H-10 count blank until verified.':demo?'Fictional quote DEMO-1048, approved 2026-11-01. The box count is unknown.':
      records[0].vendor+' · '+records.length+' price rows loaded. No pack count was inferred.');
    details=fromQuote?quoteFields.map(row=>row.slice()):records.map((_,i)=>demo?['EA',['1','12',''][i],'DEMO-1048-'+(i+1),'2026-11-01']:['','','','']);
    if(el('quoteBatch')) el('quoteBatch').hidden=demo || records.length<2;
    el('range').hidden=el('paging').hidden=records.length<=perPage;
    for(let i=0;i<records.length;i+=perPage) {
      el('page').add(new Option((i+1)+'–'+Math.min(i+perPage,records.length)+' of '+records.length,String(i)));
    }
    render();
  }
  function render() {
    el('rows').replaceChildren();
    el('page').value=String(offset);
    el('previous').hidden=offset===0;el('next').hidden=offset+perPage>=source.length;
    fields=source.slice(offset,offset+perPage).map(({sku,unit,price},local)=>{
      const i=local+offset;
      const group=document.createElement('fieldset'), title=document.createElement('legend');
      title.textContent=(i+1)+'  /  '+sku+'  ·  $'+price+' per '+unit;
      group.append(title);
      const wrap=document.createElement('div');wrap.className='fields';group.append(wrap);
      const controls=['Base unit','Pieces per unit','Source reference','Approval date'].map((label,j)=>{
        const item=document.createElement('label');item.textContent=label;
        const input=document.createElement(j===0?'select':'input');
        if(j===0) input.append(new Option('Unknown',''),new Option('Piece (EA)','EA'));
        else {
          input.type=j===3?'date':'text';input.autocomplete='off';
          if(j===1) input.inputMode='numeric';
        }
        input.value=details[i][j];
        input.addEventListener('input',()=>{changed();evaluate();});
        item.append(input);wrap.append(item);return input;
      });
      el('rows').append(group);return controls;
    });
    evaluate();
  }
  function previewQuote(){
    if(!el('quoteBatch')) return;
    const apply=el('applyQuote');
    apply.disabled=true;
    if(el('quoteBatch').hidden) return;
    const ref=el('quoteRef').value,date=el('quoteDate').value;
    const n=details.reduce((sum,r)=>sum+Number(!r[2]&&!r[3]),0);
    el('quotePreview').textContent=n+' of '+details.length+' rows have both fields blank across all pages. Prices and quantities stay unchanged.';
    apply.textContent='Fill '+n+' blank '+(n===1?'pair':'pairs');
    if(!n || applied || !ref || !date) return;
    try {fillQuote(details,ref,date);apply.disabled=false;}
    catch(e){el('quotePreview').textContent=e.message;}
  }
  if(el('quoteBatch')){
  for(const id of ['quoteRef','quoteDate']) el(id).oninput=previewQuote;
  el('applyQuote').onclick=()=>{
    if(!evaluate() || el('applyQuote').disabled) return;
    changed();
    applied=fillQuote(details,el('quoteRef').value,el('quoteDate').value);
    for(const i of applied.indexes) {
      details[i][2]=applied.ref;
      details[i][3]=applied.date;
    }
    el('usd').checked=false;
    el('undoQuote').hidden=false;
    el('quoteRef').disabled=el('quoteDate').disabled=true;
    el('quoteStatus').textContent='Filled '+applied.indexes.length+' rows. Undo keeps any pair you change afterward. Review before downloading.';
    render();
    el('undoQuote').focus();
  };
  el('undoQuote').onclick=()=>{
    if(!applied || !evaluate()) return;
    changed();
    let restored=0;
    for(const i of applied.indexes) {
      const row=details[i];
      if(row[2]!==applied.ref || row[3]!==applied.date) continue;
      row[2]=row[3]='';restored++;
    }
    applied=null;
    el('usd').checked=false;
    el('undoQuote').hidden=true;
    el('quoteRef').disabled=el('quoteDate').disabled=false;
    el('quoteStatus').textContent='Removed '+restored+' unchanged shared entries. Other entries were kept.';
    render();
    el('quoteRef').focus();
  };
  }
  function go(index) {
    if(!evaluate()){
      el('page').value=String(offset);
      el('counts').scrollIntoView({block:'center'});
      return;
    }
    if(!Number.isInteger(index)||index<0||index>=source.length) return;
    offset=Math.floor(index/perPage)*perPage;
    render();
    const input=fields[index-offset].find(field=>!field.value)||fields[index-offset][0];
    input.focus();input.scrollIntoView({block:'center'});
  }
  el('page').onchange=()=>go(Number(el('page').value));
  el('previous').onclick=()=>go(offset-perPage);
  el('next').onclick=()=>go(offset+perPage);
  el('incomplete').onclick=()=>go(details.findIndex(incomplete));
  const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  el('file').addEventListener('change',async ()=>{
    const file=el('file').files[0];
    if(!file) return;
    const seq=++sequence;
    el('file').value='';
    try {
      check(!started,'Download any edits and choose Clear before loading a new list.');
      check(file.size <= maxBytes,'Choose a CSV up to 2 MB.');
      const data=await file.arrayBuffer();
      if(seq!==sequence) return;
      check(!started,'Download any edits and choose Clear before loading a new list.');
      show(decode(data),false);
    } catch(e) {
      if(seq!==sequence) return;
      const error=e instanceof TypeError?'Save the file as UTF-8.':e.message;
      el('usd').checked=false;
      if(!example) el('save').disabled=true;
      message(error+(source.length?' Current rows kept for '+source[0].vendor+'.':''),true);
    }
  });
  if(el('resume')){
    el('sameSource').onchange=()=>{
      sequence++;
      el('resumeFile').disabled=!el('sameSource').checked;
    };
    el('resumeFile').onchange=async()=>{
      const file=el('resumeFile').files[0];
      if(!file || !source.length || example || started || !el('sameSource').checked) return;
      const seq=++sequence, note=el('matchNote');
      el('resumeFile').value='';
      el('usd').checked=false;el('save').disabled=true;
      try{
        check(file.size<=resumeLimit,'Choose a draft under 4 MB.');
        const bytes=await file.arrayBuffer();
        if(seq!==sequence || started || !el('sameSource').checked) return;
        const restored=resumeRows(source,decode(bytes));
        changed();
        details=restored;offset=0;
        render();
        message('Restored '+source.length+' rows for '+source[0].vendor+'. Confirm the evidence before downloading.');
        el('status').focus();
      }catch(e){
        if(seq!==sequence || started) return;
        note.textContent=(e instanceof TypeError?'Use UTF-8.':e.message)+' No rows changed.';
        note.classList.add('error');
        el('usd').checked=false;el('save').disabled=true;
      }
    };
  }
  function tryRows(fromQuote) {
    if (source.length || el('file').files.length) {
      message('There is already a file here. Download any edits and select Clear before loading an example.',true);
    } else {
      reset();
      show(fromQuote?quote:sample,true,fromQuote);
    }
    el('status').focus();
  }
  el('try').onclick=()=>tryRows(true);
  el('example').onclick=()=>tryRows(false);
  function refreshQuote() {
    const result=exactPieces(el('pieces').value);
    const money=cents=>'$'+(cents/100).toFixed(2);
    const describe=(n,item)=>n+' '+item+(n===1?'':'s');
    el('pieces').setAttribute('aria-invalid', String(!result));
    el('mixUnits').parentElement.hidden=el('eachUnits').parentElement.hidden=!result;
    if (!result) {
      el('mixSaving').textContent='Enter a whole number from 1 to 999999.';
      return;
    }
    const {count,cases,singles,mix,each,saved}=result;
    el('mixUnits').textContent=[cases&&describe(cases,'case'),singles&&describe(singles,'single')].filter(Boolean).join(' + ');
    el('mixTotal').textContent=money(mix);
    el('eachUnits').textContent=describe(count,'single');
    el('eachTotal').textContent=money(each);
    el('eachUnits').parentElement.hidden=!cases;
    el('mixSaving').textContent=cases?'You save '+money(saved)+' with cases.':'Under 12 pieces, singles give the exact count.';
  }
  if (el('mixControls')) {
    el('mixControls').hidden=false;
    el('pieces').oninput=refreshQuote;
    refreshQuote();
  }
  el('clear').onclick=()=>{
    if(dirty && !example && !window.confirm('Discard your unsaved edits? Cancel to download the draft first.')) return;
    reset();el('file').focus();
  };
  el('usd').onchange=evaluate;
  el('save').onclick=()=>{
    if(!evaluate() || el('save').disabled) return;
    let draft;
    try { draft=makeDraft(source,details); }
    catch(e) { el('save').disabled=true; message(e.message,true); return; }
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([draft.csv],{type:'text/csv;charset=utf-8'}));
    a.download=example?'fictional-supplier-draft.csv':'supplier-draft.csv';
    document.body.append(a);a.click();dirty=false;a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  };
  function estimate() {
    const result=minutes(el('lists').value,el('rate').value,el('setup').value);
    el('answer').textContent=result===null?'Use a positive whole list count, a positive hourly rate in dollars and cents, and whole setup minutes (zero or more).':
      'To cover the license and setup, you would need to save at least '+result.toLocaleString('en-US')+
      (result===1?' whole minute':' whole minutes')+' per list on average.';
  }
  for (const id of ['lists','rate','setup']) el(id).oninput=estimate;
  // Copy a fixed public URL only. No query, quote, file or calculation is used.
  const share=el('shareActions');
  if(share) {
    const guide='https://hunterrosskonopasek-crypto.github.io/catalog-change-review/supplier-cost.html#team';
    const manual=el('manualTeam'),note=el('teamStatus');
    share.hidden=false;
    el('copyTeam').onclick=async()=>{
      note.textContent='';
      manual.hidden=true;
      try {
        await navigator.clipboard.writeText(guide);
        note.textContent='Public guide link copied.';
      } catch {
        manual.value=guide;
        manual.hidden=false;
        manual.focus();
        manual.select();
        note.textContent='Copy the selected public link.';
      }
    };
    el('printTeam').onclick=()=>{
      if(location.hash==='#team' && window.CSS && CSS.supports('selector(body:has(#team:target))')) window.print();
      else note.textContent='Open the public guide link in a current browser to print.';
    };
  }
  reset();
})();
