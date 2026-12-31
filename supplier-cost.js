'use strict';
(() => {
  const headings = ['Vendor','ProductSKU','ProductQuantityUoM','ProductUnitPrice'];
  const target = ['sku','selling_unit','base_unit','base_units_per_selling_unit','price_usd_per_selling_unit','evidence_ref','approved_on'];
  const units = new Map([['EA','EA'],['EACH','EA'],['PC','EA'],['PCE','EA'],['CS','CS'],['CASE','CS'],['CTN','CS'],['BOX','BX'],['BX','BX'],['PK','PK'],['PACK','PK']]);
  const sample = [headings.join(','),'Harbor Parts,0041,ea,6','Harbor Parts,0041,case,72','Harbor Parts,0095,box,18'].join('\r\n')+'\r\n';
  function check(ok, reason) { if (!ok) throw new Error(reason); }
  function safe(s) {
    return typeof s === 'string' && s === s.trim() && s.length <= 120 &&
      !/[\p{Cc}\p{Cf}\u2028\u2029\ufffd]/u.test(s) && !/^[=+@\-＝＋＠－]/u.test(s);
  }
  function parse(text) {
    check(typeof text === 'string' && new TextEncoder().encode(text).length <= 100000, 'Choose a UTF-8 file up to 100 KB.');
    const lines = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n');
    check(lines.length >= 2 && lines.length <= 51, 'Use a header and 1 to 50 rows. Remove empty lines or use the full mapper.');
    const records = lines.map((line,i) => {
      const fields = [];
      const field = /(?:"((?:[^"]|"")*)"|([^",]*))(?:,|$)/y;
      let pos = 0;
      for (let j=0;j<4;j++) {
        field.lastIndex = pos;
        const m = field.exec(line);
        check(m && (j===3 ? !m[0].endsWith(',') && field.lastIndex === line.length : m[0].endsWith(',')),
          'Line '+(i+1)+' needs exactly four CSV fields. Check quotes and embedded line breaks.');
        const value = m[1] !== undefined ? m[1].replace(/""/g,'"') : m[2];
        check(value && safe(value),'Check line '+(i+1)+' for blank, long or unsafe values and extra spaces.');
        fields.push(value);
        pos = field.lastIndex;
      }
      return fields;
    });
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
  function makeDraft(source, details) {
    check(source.length === details.length && source.length>0,'Choose a price file.');
    let missing = 0;
    const rows = source.map(({sku,unit,kind,price},i) => {
      const [base,count,ref,date] = details[i], line = 'Price row '+(i+1)+'. ';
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
  function minutes(lists,rate,setup) {
    if (!/^[1-9]\d{0,5}$/.test(lists) || !/^\d{1,5}(?:\.\d{1,2})?$/.test(rate) ||
        !/[1-9]/.test(rate) || !/^\d{1,6}$/.test(setup)) return null;
    const cents = Math.round(Number(rate)*100);
    return Math.ceil((29900*60+Number(setup)*cents)/(Number(lists)*cents));
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {parse, makeDraft, minutes, sample}; return;
  }
  const el = id=>document.getElementById(id);
  let sequence = 0, source = [], fields = [], example = false;
  const message = (s,error=false)=>{
    el('status').textContent=s;
    el('status').classList.toggle('error',error);
  };
  function reset() {
    sequence++;
    source=[];fields=[];example=false;
    el('file').value='';el('work').hidden=true;el('save').disabled=true;
    el('rows').replaceChildren();el('usd').checked=false;el('counts').textContent='';message('');
  }
  function evaluate() {
    el('save').disabled=true;
    const counts=el('counts');
    try {
      const draft=makeDraft(source,fields.map(row=>row.map(input=>input.value)));
      counts.textContent=draft.missing ? draft.missing+' of '+source.length+' rows still need source details. Blanks stay in the draft.' :
        'All fields filled. Check the values against your source before validation.';
      counts.className='';
      el('save').disabled=!(example || el('usd').checked);
      return draft;
    } catch(error) {
      counts.textContent=error.message;counts.className='error';return null;
    }
  }
  function show(text, demo) {
    const records=parse(text);
    source=records;example=demo;
    el('work').hidden=false;el('attest').hidden=demo;
    el('save').textContent=demo?'Download fictional draft':'Download seven-column draft';
    message(demo?'Fictional quote DEMO-1048, approved 2026-11-01. The box count is unknown.':
      records[0].vendor+' · '+records.length+' price rows loaded. No pack count was inferred.');
    fields=records.map(({sku,unit,price},i)=>{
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
        if(demo) input.value=['EA',['1','12',''][i],'DEMO-1048-'+(i+1),'2026-11-01'][j];
        input.addEventListener('input',()=>{el('usd').checked=false;evaluate();});
        item.append(input);wrap.append(item);return input;
      });
      el('rows').append(group);return controls;
    });
    evaluate();
  }
  el('file').addEventListener('change',async ()=>{
    const file=el('file').files[0];
    reset();const seq=sequence;
    if(!file) return;
    try {
      check(file.size <= 100000,'Choose a CSV up to 100 KB.');
      const data=await file.arrayBuffer();
      if(seq!==sequence) return;
      show(new TextDecoder('utf-8',{fatal:true}).decode(data),false);
    } catch(e) {
      if(seq===sequence) message(e instanceof TypeError?'Save the file as UTF-8.':e.message,true);
    }
  });
  el('try').onclick=el('example').onclick=()=>{
    reset();show(sample,true);el('status').focus();
  };
  el('clear').onclick=()=>{reset();el('file').focus();};
  el('usd').onchange=evaluate;
  el('save').onclick=()=>{
    const draft=evaluate();
    if(!draft || el('save').disabled) return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([draft.csv],{type:'text/csv;charset=utf-8'}));
    a.download=example?'fictional-supplier-draft.csv':'supplier-draft.csv';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  };
  function estimate() {
    const result=minutes(el('lists').value,el('rate').value,el('setup').value);
    el('answer').textContent=result===null?'Use a positive whole list count, a positive hourly rate in dollars and cents, and whole setup minutes (zero or more).':
      'To cover the license and setup, you would need to save at least '+result.toLocaleString('en-US')+
      (result===1?' whole minute':' whole minutes')+' per list on average.';
  }
  for (const id of ['lists','rate','setup']) el(id).oninput=estimate;
  reset();
})();
