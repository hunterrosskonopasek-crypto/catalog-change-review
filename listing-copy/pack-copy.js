/* Hunter & Co. Workflow Consulting. Local, deterministic English pack count comparison. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HwcPackCopy = api;
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const words = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
  const quantity = '(\\d+|' + words.slice(1).join('|') + ')';
  const patterns = [
    new RegExp('\\b(?:pack|set|carton|case|box|bag|bundle)s?\\s+(?:of|contains?|includes?)\\s+' + quantity + '\\b', 'gi'),
    new RegExp('\\b' + quantity + '(?:\\s*[-‑–]\\s*|\\s+)(?:packs?|counts?|ct|pcs?|pieces?)\\b', 'gi'),
    new RegExp('\\b' + quantity + '\\s+(?:[a-z]+\\s+)?(?:per|in (?:a|each))\\s+(?:pack|box|case|carton|set|bag)\\b', 'gi')
  ];
  function requireValue(ok, msg) { if (!ok) throw new Error(msg); }
  function check(row) {
    requireValue(row && typeof row.sku === 'string' && row.sku === row.sku.trim() &&
      /^[A-Za-z0-9][A-Za-z0-9.+_ /-]{0,79}$/.test(row.sku), 'Enter a SKU of 1 to 80 characters starting with a letter or digit. Keep leading zeros.');
    requireValue(typeof row.pack_qty === 'string' && /^[1-9]\d{0,4}$/.test(row.pack_qty),
      'Enter a whole pack count from 1 to 99,999 without punctuation or leading zeros.');
    const text = row.description;
    requireValue(typeof text === 'string' && text.trim() && text.length <= 2500 &&
      !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/.test(text),
      'Use plain description text of 1 to 2,500 characters without hidden controls.');
    const hits = [];
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        const value = /^\d+$/.test(match[1]) ? Number(match[1]) : words.indexOf(match[1].toLowerCase());
        hits.push({start:match.index, end:match.index+match[0].length, value});
      }
    }
    hits.sort((a,b)=>a.start-b.start||b.end-a.end);
    const fragments = [];
    for (const h of hits) {
      if (fragments.length && h.start < fragments[fragments.length-1].end) continue;
      fragments.push(h);
    }
    const risky = /(?:\d\s*(?:[-–—/×x+~]|to\b|or\b|and\b|through\b|[.,]\s*)\s*\d|\d\s*[×x]\s*\d|\d\s*\+|\b(?:not|except|without|instead|approx(?:imately)?|about|up to|at least|minimum|maximum|between|either|each of|choose|assorted|varies|multipack|dozen|pairs?|refills?)\b|[<>½¼¾⅓⅔])/i.test(text)
      || /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:-|to\b|or\b|and\b)\s*(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\b/i.test(text)
      || /\b(?:pack|case|set|box|carton|bag|bundle)s?\s+of\s+\d+\s*(?:ml|mm|cm|kg|oz|lbs?|inches|g|ft)\b/i.test(text)
      || /\b(?:packs?|sets?|cartons?|cases?|boxes?|bags?|bundles?)\s+(?:of|contains?|includes?)\s+(?:\d+|[a-z]+)\s*(?:[-‑–]\s*)?(?:packs?|sets?|cartons?|cases?|boxes?|bags?|bundles?)\b/i.test(text)
      || /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:packs?|sets?|cartons?|cases?|boxes?|bags?|bundles?)\s+(?:of|each|with|containing)\b/i.test(text)
      || /\b(?:half|double|triple|from|starting|more than|less than|per pack of)\b/i.test(text)
      || fragments.some(h => !Number.isSafeInteger(h.value) || h.value<1 || h.value>99999 ||
          /(?:[\d.,/]|[-–—$]\s*)$/.test(text.slice(Math.max(0,h.start-3),h.start)) && /^\d/.test(text[h.start]));
    const expected = Number(row.pack_qty);
    const status = risky || hits.length > 1 ? 'ambiguous' : !fragments.length ? 'missing' :
      fragments[0].value === expected ? 'match' : 'conflict';
    return {sku:row.sku, expected, text, status, fragments};
  }
  function rows(items) {
    requireValue(Array.isArray(items) && items.length >= 1 && items.length <= 100,'Use between 1 and 100 product rows.');
    const seen = new Set();
    return items.map((item,i)=>{
      try {
        const result = check(item);
        requireValue(!seen.has(result.sku),'Use one row per SKU. This SKU appears more than once.');
        seen.add(result.sku);
        return result;
      } catch (e) {throw new Error('Product '+(i+1)+'. '+e.message);}
    });
  }
  function parse(csv) {
    requireValue(typeof csv==='string' && csv.length<=262144 && new TextEncoder().encode(csv).length<=262144,
      'Choose a UTF-8 CSV no larger than 256 KiB.');
    const s=csv.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const records=[];
    let row=[], field='', mode='plain';
    for(let i=0;i<s.length;i++){
      const ch=s[i];
      if(mode==='quoted'){
        if(ch!=='"') field+=ch;
        else if(s[i+1]==='"'){field+='"'; i++;}
        else mode='closed';
      }else if(ch===','||ch==='\n'){
        row.push(field);field='';mode='plain';
        if(ch==='\n'){records.push(row);row=[];}
        requireValue(row.length<=3 && records.length<=101,'Use the three template columns and at most 100 products.');
      }else if(ch==='"' && !field && mode==='plain') mode='quoted';
      else {
        requireValue(mode!=='closed' && ch!=='"','Check the quotation marks in the CSV.');
        field+=ch;
      }
    }
    requireValue(mode!=='quoted','Close the last quoted CSV field.');
    if(row.length||field||mode==='closed') records.push([...row,field]);
    const header=records.shift();
    requireValue(header && header.length===3 && header.join(',')==='sku,pack_qty,description',
      'Use the template headings in order. Keep one row per SKU.');
    return rows(records.map((r,i)=>{
      requireValue(r.length===3,'Product '+(i+1)+'. Use three columns. Quote descriptions containing commas.');
      return {sku:r[0],pack_qty:r[1],description:r[2]};
    }));
  }
  function summary(list) {
    const counts={total:list.length,match:0,conflict:0,missing:0,ambiguous:0};
    for (const r of list) counts[r.status]++;
    return counts;
  }
  function report(list) {
    return ['product_row,approved_count,recognized_count,result',...list.map((r,i)=>
      [i+1,r.expected,['match','conflict'].includes(r.status)?r.fragments[0].value:'',r.status].join(','))].join('\r\n')+'\r\n';
  }
  return Object.freeze({check,rows,parse,summary,report});
});
