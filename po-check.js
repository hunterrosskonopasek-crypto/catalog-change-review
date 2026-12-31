'use strict';
(() => {
  const fields = ['Vendor', 'ProductSKU', 'ProductQuantityUoM', 'ProductUnitPrice'];
  const orders = ['OrderNumber', ...fields.slice(0, 2), 'ProductQuantity', ...fields.slice(2)];
  const sampleOrder = [orders.join(','), '1048,Harbor Parts,0041,12,ea,72', '1048,Harbor Parts,0041,12,case,6',
    '1048,Harbor Parts,0095,5,box,18'].join('\r\n') + '\r\n';
  const samplePrices = [fields.join(','), 'Harbor Parts,0041,ea,6', 'Harbor Parts,0041,case,72',
    'Harbor Parts,0095,box,18'].join('\r\n') + '\r\n';
  const limit = 2000000;
  function requireThat(ok, text) { if (!ok) throw new Error(text); }
  function parse(text, required, name) {
    requireThat(typeof text === 'string' && new TextEncoder().encode(text).length <= limit, name + ' must be at most 2 MB.');
    text = text.replace(/^\uFEFF/, '');
    requireThat(!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069\ufffd]/.test(text),
      name + ' contains unsupported characters. Save it as a UTF-8 CSV.');
    const rows = [];
    let row = [], value = '', inQuotes = false, closed = false;
    for (let i = 0; i <= text.length; i++) {
      const c = i === text.length ? '\n' : text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i+1] === '"') { value += '"'; i++; }
          else { inQuotes = false; closed = true; }
        } else { value += c; }
      } else if (c === ',' || c === '\n' || c === '\r') {
        requireThat(row.length < 128 && value.length <= 8192, name + ' exceeds 128 columns or 8,192 characters per field.');
        if (c === ',' || row.length || value || closed) {
          row.push(value);
          if (c !== ',') { rows.push(row); row = []; }
        }
        requireThat(rows.length <= 5001, name + ' exceeds 5,000 data rows.');
        if (c === '\r' && text[i+1] === '\n') i++;
        value = ''; closed = false;
      } else {
        requireThat(!closed && !(c === '"' && value), name + ' has a misplaced quotation mark.');
        if (c === '"') inQuotes = true;
        else value += c;
      }
    }
    requireThat(!inQuotes, name + ' has an unclosed quotation mark.');
    requireThat(rows.length >= 2, name + ' needs a header and at least one data row.');
    const header = rows.shift().map(h => h.trim());
    requireThat(header.every(Boolean) && new Set(header.map(h => h.toLowerCase())).size === header.length,
      name + ' needs unique, nonblank column names.');
    const missing = required.filter(f => !header.includes(f));
    requireThat(!missing.length, name + ' is missing ' + missing.join(', ') + '. Check the column names.');
    const indexes = required.map(k => header.indexOf(k));
    return rows.map((r, i) => {
      requireThat(r.length === header.length, name + ' record ' + (i+2) + ' has the wrong number of columns.');
      const one = Object.fromEntries(required.map((k, j) => [k, r[indexes[j]]]));
      requireThat(Object.values(one).every(v => v.length <= 160 && !/[\t\n\r]/.test(v) && v === v.trim()),
        name + ' record ' + (i+2) + ' has a long field, extra spaces, tabs or a line break in a required column.');
      return one;
    });
  }
  const amount = s => {
    const m = /^(\d{1,9})(?:\.(\d{1,6}))?$/.exec(s);
    if (!m) return null;
    const n = BigInt(m[1]) * 1000000n + BigInt((m[2] || '').padEnd(6, '0'));
    return n > 0n ? n : null;
  };
  const money = n => (n < 0n ? '−' : '') + '$' + ((n < 0n ? -n : n)/100n).toLocaleString('en-US') +
    '.' + String((n < 0n ? -n : n)%100n).padStart(2,'0');
  const key = r => JSON.stringify([r.Vendor, r.ProductSKU, r.ProductQuantityUoM]);
  function index(rows) {
    const map = new Map();
    for (const r of rows) {
      const k = key(r);
      map.set(k, map.has(k) ? null : r);
    }
    return map;
  }
  const sameVendor = (rows, vendor) => rows.every(r => r.Vendor === vendor);
  function compare(order, prices) {
    const po = parse(order, orders, 'Purchase order');
    const ref = parse(prices, fields, 'Price list');
    const {Vendor, OrderNumber} = po[0];
    requireThat(Vendor && OrderNumber && po.every(r => r.OrderNumber === OrderNumber) && sameVendor(po, Vendor),
      'Use one order number and one vendor, repeated on every order line.');
    requireThat(sameVendor(ref, Vendor), 'Use one approved price list for exactly the same vendor.');
    const lookup = index(ref), seen = index(po);
    let above = 0n, below = 0n, held = 0, differences = 0, actual = 0n, expected = 0n;
    const lines = po.map((r,i) => {
      const sku = r.ProductSKU, unit = r.ProductQuantityUoM, q = r.ProductQuantity;
      const label = 'Record ' + (i+2) + ' · ' + (sku || 'No SKU') + ' · ' + (unit || 'No unit');
      const hold = reason => { held++; return {label, note:reason, flag:'Hold', priority:0}; };
      if (!sku || !unit) return hold('Confirm both the SKU and the order unit.');
      if (!seen.get(key(r))) return hold('Repeated order line. Check for a split shipment or a duplicate.');
      if (!lookup.has(key(r))) return hold('No exact price for this SKU and unit. Check spelling, case and leading zeros.');
      const list = lookup.get(key(r));
      if (!list) return hold('Two or more approved rows have the same SKU and unit.');
      if (!/^\d{1,8}$/.test(q) || BigInt(q)===0n) return hold('Use a whole quantity from 1 to 99,999,999.');
      const a = amount(r.ProductUnitPrice), b = amount(list.ProductUnitPrice);
      if (!a || !b) return hold('Confirm both positive unit prices in USD. Use up to nine digits and six decimal places.');
      const cents = n => (n * BigInt(q) + 5000n) / 10000n;
      const cost = cents(a), target = cents(b), delta = cost - target;
      actual += cost; expected += target;
      if (a !== b) differences++;
      if (delta > 0n) above += delta;
      if (delta < 0n) below -= delta;
      const flag = a === b ? 'Matches' : delta === 0n ? 'Rates differ · same cents' :
        delta > 0n ? money(delta) + ' above' : money(-delta) + ' below';
      return {label, flag, priority:a === b ? 2 : 1,
        note:q + ' × $' + r.ProductUnitPrice + ' = ' + money(cost) + ' · Approved $' +
          list.ProductUnitPrice + ' per ' + unit + ' = ' + money(target)};
    });
    const compared = lines.length - held;
    const summary = [differences + (differences === 1 ? ' price difference' : ' price differences'),
      held + ' held', (compared-differences) + ' matched'].join(' · ');
    const context = !compared ? 'No lines could be priced. Resolve the holds below.' :
      (held ? 'Partial totals for ' + compared + ' of ' + lines.length + ' lines. ' : '') +
      'Order ' + money(actual) + ' · Approved ' + money(expected) +
      (above && below && above === below ? '. The differences cancel out in the total.' : '.');
    const format = n => compared ? money(n) : '—';
    lines.sort((a,b) => a.priority-b.priority);
    return {summary, context, above:format(above), below:format(below), net:format(above-below), lines, held,
      differences, compared, vendor:Vendor, number:OrderNumber};
  }
  const report = (r, demo) => ['HWC | Purchase order price review · USD',demo ? 'FICTIONAL EXAMPLE' : 'File comparison',
    'Vendor ' + r.vendor, 'Order ' + r.number, r.summary, r.context,
    'Above ' + r.above + '   Below ' + r.below + '   Net ' + r.net,
    'Confirm exceptions against the vendor quote before importing. Rounded per line. Holds excluded. No taxes or freight.',
    '', ...r.lines.map(x => x.label + ' · ' + x.flag + '\r\n' + x.note), '',
    'https://hunterrosskonopasek-crypto.github.io/catalog-change-review/po-check.html'].join('\r\n');
  function inquiry(r, withCounts = false) {
    const text = ['I would like a quote for a purchase order import review.'];
    if (r === null) {
      if (withCounts !== false) throw new Error('No comparison available.');
      text.push('I need help mapping my order and price list columns.');
    } else {
      if (!r || r.demo !== false || typeof withCounts !== 'boolean')
        throw new Error('Use a completed file comparison.');
      const {compared, held, differences} = r;
      if (![compared, held, differences].every(x => Number.isSafeInteger(x) && x >= 0) ||
          compared + held < 1 || compared + held > 5000 || differences > compared)
        throw new Error('Check the file counts.');
      if (withCounts) text.push('Of ' + (compared + held) + ' order ' + (compared + held === 1 ? 'line' : 'lines') +
          ', ' + differences + ' differed in price, ' + held + ' needed review and ' + (compared - differences) + ' matched.');
    }
    text.push('I used the HWC purchase order CSV checker.');
    const note = text.join('\n');
    return {note, href:'https://form.jotform.com/263065301224041?whatIs=Import%20check&q4_textarea2=' +
        encodeURIComponent(note)};
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {sampleOrder, samplePrices, compare, report, inquiry};
    return;
  }
  const el = id => document.getElementById(id);
  function save(name, body, type) {
    const url = URL.createObjectURL(new Blob([body], {type:type+';charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url),10000);
  }
  let revision = 0, last = null, count = 0;
  function refreshRequest() {
    if (!last || last.demo !== false) return;
    const request = inquiry(last, el('include-counts').checked);
    el('preview').textContent = request.note;
    el('request').href = request.href;
  }
  function reset(clearFiles) {
    revision++;
    last = null; count = 0;
    if (clearFiles) { el('po').value = ''; el('prices').value = ''; }
    el('results').hidden = true;
    el('quote').open = false;
    el('quote').hidden = el('try-files').hidden = el('format-help').hidden = true;
    el('include-counts').checked = false;
    el('preview').textContent = el('suggestion').textContent = '';
    for (const id of ['request','format-help']) el(id).removeAttribute('href');
    for (const id of ['message','which','context','outcome','above','below','net','rows']) el(id).replaceChildren();
    el('compare').disabled = !(el('po').files.length && el('prices').files.length);
  }
  function more() {
    if (!last) return;
    const end = Math.min(count+25, last.lines.length);
    for (;count<end;count++) {
      const x = last.lines[count], line = document.createElement('div'), body = document.createElement('div');
      const label = document.createElement('b'), note = document.createElement('p'), flag = document.createElement('strong');
      line.className = 'line'; label.textContent = x.label; note.textContent = x.note;
      flag.textContent = x.flag; if (x.priority < 2) flag.className = 'flag';
      body.append(label,note); line.append(body,flag); el('rows').append(line);
    }
    el('more').hidden = count === last.lines.length;
  }
  function display(r, demo) {
    last = r; last.demo = demo;
    el('try-files').hidden = !demo;
    if (!demo) {
      el('quote').hidden = false;
      el('suggestion').textContent = r.held ? 'Resolve the held lines first. A reviewer can help check missing units, duplicate lines and price keys against the source files.' :
        r.differences ? 'A reviewer can help check the exceptions against your approved prices and identify which lines need a decision before import.' :
        'The compared prices match. If you also need to verify pack quantities or unit conversions, describe that in your request.';
      refreshRequest();
    }
    el('which').textContent = demo ? 'Fictional example · PO 1048' : 'File review · USD';
    el('outcome').textContent = r.summary;
    for (const k of ['context','above','below','net']) el(k).textContent=r[k];
    more(); el('results').hidden = false; el('results').focus(); el('results').scrollIntoView();
  }
  async function read(file) {
    requireThat(file && file.size <= limit, 'Choose a CSV no larger than 2 MB.');
    const buf = await file.arrayBuffer();
    try {return new TextDecoder('utf-8',{fatal:true}).decode(buf);}
    catch {throw new Error('Save both CSVs as UTF-8 and try again.');}
  }
  el('demo').onclick = e => {e.preventDefault();reset(false);display(compare(sampleOrder,samplePrices),true);};
  el('more').onclick = more;
  el('clear').onclick = () => reset(true);
  el('include-counts').onchange = refreshRequest;
  el('po').onchange = el('prices').onchange = () => reset(false);
  el('compare').onclick = async () => {
    reset(false);
    const rev=revision;
    el('compare').disabled=true;
    try {
      const [po,prices]=await Promise.all([read(el('po').files[0]),read(el('prices').files[0])]);
      if(rev===revision) display(compare(po,prices),false);
    } catch(e) {
      if(rev===revision) {
        el('message').textContent=e.message;
        el('format-help').href = inquiry(null).href;
        el('format-help').hidden = false;
      }
    }
    finally { if(rev===revision) el('compare').disabled=false; }
  };
  el('save').onclick = () => {if(last) save('order-review.txt',report(last,last.demo),'text/plain');};
  el('po-sample').onclick = () => save('purchase-order.csv',sampleOrder,'text/csv');
  el('prices-sample').onclick = () => save('approved-prices.csv',samplePrices,'text/csv');
  reset(true);
})();
