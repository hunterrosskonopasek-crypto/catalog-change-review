(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, IC = window.ImportCheck;
  var files = { old: null, 'new': null }, SHOWN = 10, MAX = 60e6;
  var FORM = 'https://form.jotform.com/263065301224041?whatIs=Import%20check&q4_textarea2=', MAIL = 'mailto:hunter@hunterworkflowconsulting.com?subject=Import%20check&body=';
  var LABEL = {
    MISSING_IN_TARGET: ['Missing record', 'Missing records'], EXTRA_IN_TARGET: ['Extra record', 'Extra records'],
    DUPLICATE_KEY_SOURCE: ['Repeated ID, old file', 'Repeated IDs, old file'], DUPLICATE_KEY_TARGET: ['Repeated ID, new file', 'Repeated IDs, new file'],
    AMBIGUOUS_KEY_SOURCE: ['Uncertain ID, old file', 'Uncertain IDs, old file'],
    AMBIGUOUS_KEY_TARGET: ['Uncertain ID, new file', 'Uncertain IDs, new file'],
    BLANK_KEY_SOURCE: ['No ID, old file', 'No ID, old file'], BLANK_KEY_TARGET: ['No ID, new file', 'No ID, new file'],
    KEY_FORMAT: ['Changed ID', 'Changed IDs'], VALUE_DROPPED: ['Went blank', 'Went blank'], TRUNCATED: ['Cut short', 'Cut short'],
    VALUE_MISMATCH: ['Changed value', 'Changed values'], VALUE_ADDED: ['Filled in', 'Filled in']
  };
  var ORDER = Object.keys(LABEL);
  var SAMPLE_OLD = 'Asset ID,Description,Room,Installed,Cost,Warranty ends\n' +
    '001001,Boiler 1,0100,01/15/2019,"12,400.00",01/15/2029\n001002,Boiler 2,0100,01/15/2019,"12,400.00",01/15/2029\n' +
    '001003,Air handler east,0102,03/02/2020,"8,950.00",\n001004,Air handler west,0103,03/02/2020,"8,950.00",\n' +
    '001005,Water softener,0104,05/20/2018,"2,300.00",05/20/2023\n001006,Sump pump,0105,11/09/2021,420.00,11/09/2024\n' +
    '001007,Pump 7,0106,06/30/2023,"1,850.00",06/30/2028\n001008,"Rooftop exhaust fan, north side",0200,04/11/2017,975.00,\n' +
    '001009,Freight elevator,0001,08/01/2010,"64,000.00",\n001010,Fire panel,0002,09/14/2022,"5,100.00",09/14/2027\n' +
    '001011,Backup generator,0003,02/28/2016,"31,750.00",02/28/2026\n001012,Chiller,0300,07/07/2021,"48,200.00",07/07/2031\n';
  var SAMPLE_NEW = 'asset_id,description,room,installed,cost,warranty_ends\n' +
    '001001,BOILER 1,0100,2019-01-15,12400,2029-01-15\n001002,Boiler 2,0100,2019-01-15,12400,2029-01-15\n' +
    '001003,Air handler east,0102,2020-03-02,8950,\n001004,Air handler west,0103,2020-03-02,8950,\n001004,Air handler west,0103,2020-03-02,8950,\n' +
    '001005,Water softener,0104,2018-05-20,2300,2023-05-20\n001006,Sump pump,0105,2021-11-09,4200,2024-11-09\n' +
    '1007,Pump 7,106,2023-06-30,1850,\n001008,Rooftop exhaust fan,0200,2017-04-11,975,\n' +
    '001009,Freight elevator,0001,2010-08-01,64000,\n001010,Fire panel,0002,2022-09-14,5100,2027-09-14\n001012,Chiller,0300,2021-07-07,48200,2031-07-07\n';

  function el(tag, cls, words) { var n = document.createElement(tag); if (cls) n.className = cls; if (words != null) n.textContent = words; return n; }
  function num(n) { return n.toLocaleString('en-US'); }
  function plural(n, one, many) { return num(n) + ' ' + (n === 1 ? one : many || one + 's'); }
  function say(words, problem) { $('status').textContent = words; $('status').classList.toggle('problem', !!problem); }

  function decode(buf) {
    var b = new Uint8Array(buf);
    if (b[0] === 0x50 && b[1] === 0x4B) throw new Error('That is an Excel workbook. Save the sheet as CSV first.');
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); }
  }
  function fill(select, headers, chosen) {
    select.textContent = '';
    headers.forEach(function (h, i) { var o = el('option', '', h); o.value = i; o.selected = i === chosen; select.appendChild(o); });
  }
  var sampled = false, current = null, totals = null, measures = [], IT = window.ImportTotals;
  function drawTotals() {
    var box = $('totals'), pair = measures[+$('measure').value];
    box.textContent = ''; totals = null;
    if (!pair || !current) return;
    totals = IT.compare(files.old, files['new'], +$('old-key').value, +$('new-key').value, pair[0], pair[1], current);
    if (totals.hold) {
      box.appendChild(el('h4', '', 'Total withheld'));
      box.appendChild(el('p', '', IT.guidance(totals)));
      return;
    }
    var n = totals.up + totals.down;
    box.appendChild(el('h4', '', totals.equal ?
      (n ? 'Same total, ' + plural(n, 'record') + ' changed' : 'This field matches on every paired record') :
      'The total changed by ' + totals.net));
    var dl = el('dl', 'totals-panel');
    [['Old total',totals.before],['New total',totals.after],['Increases','+' + totals.plus],['Decreases','−' + totals.minus]].forEach(function (entry) {
      var item = el('div'); item.appendChild(el('dt','',entry[0])); item.appendChild(el('dd','',entry[1])); dl.appendChild(item);
    });
    box.appendChild(dl);
    box.appendChild(el('p', 'fine', IT.guidance(totals)));
    if (n) box.appendChild(el('p', '', plural(totals.up, 'record') + ' increased and ' + plural(totals.down, 'record') + ' decreased. ' +
      (n > totals.examples.length ? 'Here are six changes to review.' : 'Check each change against the original list.')));
    totals.examples.forEach(function (cells) {
      var row = el('div','offset-row');
      row.appendChild(el('strong','',cells[0])); row.appendChild(el('span','',cells[1] + ' → ' + cells[2]));
      row.appendChild(el('strong',cells[3].startsWith('+') ? 'offset-up':'offset-down',cells[3])); box.appendChild(row);
    });
  }
  function renderValue() {
    var panel = $('worth'), box = $('amounts'), pair = measures[+$('measure').value];
    panel.hidden = true; box.textContent = '';
    if (!current || !pair) return;
    var v = window.InventoryValue.analyze(files.old, files['new'], +$('old-key').value, +$('new-key').value, pair, current);
    if (!v) return;
    panel.hidden = false;
    $('basis').hidden = sampled || !!v.hold;
    if (v.hold) {
      var reason = {
        keys:'First pair every record with one identical ID in each file.',
        numbers:'Use a number for each quantity and a nonnegative cost for every unit. Use a decimal point and up to six decimal places, without separators or currency symbols.',
        cost:'Include one matching Unit cost column in each file.',
        currency:'Check for mixed, blank or unmatched currencies. Use one three-letter currency code across both files.',
        basis:'Check pack sizes and units. Keep the same unit and pack columns and values for each part across both files.'
      };
      box.appendChild(el('p','', 'Inventory value withheld. ' + reason[v.hold]));
      return;
    }
    var money = window.InventoryValue.format;
    if (!sampled && !$('confirmed').checked) {
      box.appendChild(el('p','fine','Confirm the basis above to compare ' + v.quantity + ' × ' + v.cost + '.'));
      return;
    }
    box.appendChild(el('h4','', 'Inventory value ' + (v.net ? 'change ' + money(v.net,true) + (v.code ? ' ' + v.code : '') : 'unchanged')));
    var list = el('dl','totals-panel');
    [['Old value',money(v.before)],['New value',money(v.after)],['Quantity effect',money(v.qtyEffect,true)],['Cost effect',money(v.costEffect,true)]].forEach(function (entry) {
      var item=el('div'); item.appendChild(el('dt','',entry[0])); item.appendChild(el('dd','',entry[1])); list.appendChild(item);
    });
    box.appendChild(list);
    box.appendChild(el('p','fine',v.quantity + ' × ' + v.cost + '. Quantity effect uses old unit costs. Cost effect applies each cost change to the new quantity. These are differences between files. Verify the cause before making an adjustment.'));
    if (!v.changed) return;
    box.appendChild(el('p','',plural(v.changed,'record') + ' with a change in quantity or cost.' +
      (v.offset ? ' ' + num(v.offset) + ' with unchanged line value.' : '') + (v.changed>5?' Showing the five largest value changes.':'')));
    v.top.forEach(function (t) {
      var row=el('div','offset-row');
      row.appendChild(el('strong','',t.id));
      row.appendChild(el('span','', 'Qty ' + money(t.qty,true) + ' / cost ' + money(t.reprice,true)));
      row.appendChild(el('strong',t.delta<0n?'offset-down':'offset-up',money(t.delta,true)));
      box.appendChild(row);
    });
    var next=el('a','value-next','Ask about an independent review of the differences');
    next.href='#review'; box.appendChild(next);
  }
  $('confirmed').addEventListener('change',renderValue);
  function offerTotals(result) {
    current = result;
    measures = IT.fields(files.old, files['new'], +$('old-key').value, +$('new-key').value);
    $('balance').hidden = !measures.length;
    fill($('measure'), measures.map(function (pair) { return files.old.headers[pair[0]]; }), 0);
    drawTotals(); renderValue();
  }
  $('measure').addEventListener('change', function () { $('confirmed').checked = false; drawTotals(); renderValue(); });
  $('save-brief').addEventListener('click', function () {
    if (!current) return;
    var words = IT.brief(current, totals, sampled, LABEL);
    var file = URL.createObjectURL(new Blob([words], {type:'text/plain;charset=UTF-8'}));
    var a = el('a'); a.href = file; a.download = sampled ? 'example-import-check.txt' : 'import-check-summary.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(file); }, 30000);
  });
  var pending;
  function hideResults() {
    clearTimeout(pending);
    if ($('unit-check')) { $('unit-check').textContent = ''; $('unit-check').hidden = true; }
    totals = current = null; measures = [];
    $('confirmed').checked = false; $('amounts').textContent = ''; $('worth').hidden = true;
    $('totals').textContent = ''; $('measure').textContent = ''; $('balance').hidden = true;
    $('go').disabled = !(files.old && files['new']);
    $('results').hidden = true;
    ['results-title', 'results-summary', 'counts', 'columns', 'edits', 'scope'].forEach(function (id) { $(id).textContent = ''; });
    setAsk(null);
  }
  function ready() {
    var both = files.old && files['new'];
    $('go').disabled = !both; $('key-row').hidden = !both; $('clear').hidden = !(files.old || files['new']);
    if (!both) { $('old-key').textContent = ''; $('new-key').textContent = ''; return; }
    var key = IC.suggestKey(files.old, files['new']);
    fill($('old-key'), files.old.headers, key ? key.oldKey : -1);
    fill($('new-key'), files['new'].headers, key ? key.newKey : -1);
    if (!key) ['old-key', 'new-key'].forEach(function (id) {
      var opt = new Option('Choose ID column', '', true, true);
      opt.disabled = true; $(id).prepend(opt); $(id).value = '';
    });
    say(key ? 'Records will be matched on ' + files.old.headers[key.oldKey] + '. Change it if that isn\u2019t the record ID.' : 'Choose the column that holds the record ID in each file.');
  }
  function load(side, input) {
    var f = input.files && input.files[0];
    if (sampled) { files.old = files['new'] = null; sampled = false; } // never compare a visitor's file with the sample
    files[side] = null; hideResults(); ready();
    if (!f) return Promise.resolve();
    if (f.size > MAX) { say('That file is over 60 MB, which is too large to compare in a browser.', true); return Promise.resolve(); }
    say('Reading ' + f.name + '\u2026');
    return f.arrayBuffer().then(function (buf) {
      if (!input.files[0] || input.files[0] !== f) return;
      files[side] = IC.parse(decode(buf));
      say(plural(files[side].records.length, 'record') + ' in ' + f.name + '.');
      ready();
    }).catch(function (e) { if (input.files[0] !== f) return; say(e.message || 'This file could not be read. Export it again as CSV.', true); });
  }

  function setAsk(r) {
    $('inquiry-note').textContent = r ?
      'The form opens with record and finding counts only. Check the message before you submit it.' :
      'The inquiry opens without file data or example results.';
    var words = r ? 'I ran the free import check.\nOld file: ' + plural(r.oldRecords, 'record') + '. New file: ' + plural(r.newRecords, 'record') + '.\nRecords paired: ' + num(r.matched) + '. Shared fields checked per pair: ' + num(r.compared.length) + '.\nFindings: ' + num(r.findings.length) + '.\nI would like a quote for an import check.\nOld system:\nNew system:\nWhat the list holds:\nResults needed by:'
      : 'I would like a quote for an import check.\nOld system:\nNew system:\nWhat the list holds:\nAbout how many records:\nResults needed by:';
    $('ask-form').href = FORM + encodeURIComponent(words);
    $('ask-mail').href = MAIL + encodeURIComponent(words);
    $('ask-title').textContent = r && r.findings.length ? 'Want every difference written up?' : 'Want a person to check the import?';
  }
  function describe(e) {
    var li = el('li'), left = el('span'), right = el('span');
    left.appendChild(el('strong', '', e.key)); left.appendChild(document.createTextNode(e.field === IC.RECORD ? '' : ' \u00b7 ' + e.field));
    var label = LABEL[e.issue][0];
    if (e.field === IC.RECORD && e.issue !== 'KEY_FORMAT') right.textContent = label + (e.row ? ', row ' + num(e.row) : '');
    else {
      right.appendChild(document.createTextNode(label + ': ' + (e.from || 'blank') + ' \u2192 '));
      right.appendChild(el('mark', '', e.to || 'blank'));
    }
    li.appendChild(left); li.appendChild(right);
    return li;
  }
  function show(r, sample) {
    var n = r.findings.length;
    var held = r.counts.AMBIGUOUS_KEY_SOURCE || r.counts.AMBIGUOUS_KEY_TARGET ||
      r.counts.DUPLICATE_KEY_SOURCE || r.counts.DUPLICATE_KEY_TARGET;
    var clean = !r.compared.length ? 'Only record IDs checked' :
      r.oldOnly.length || r.newOnly.length ? 'No differences in the fields checked' : 'No differences found';
    $('results-title').textContent = n ? plural(n, 'finding') + ' to review' : clean;
    $('results-summary').textContent = (sample ? 'Fictional sample. ' : '') + num(r.matched) + ' of ' + plural(r.oldRecords, 'old record') + (r.oldRecords === 1 ? ' was' : ' were') + ' paired with a unique record in the new file. Fields per pair: ' + num(r.compared.length) + '.' +
      (held ? ' Values for repeated or uncertain IDs were skipped. Confirm the original IDs before comparing those records.' : '') +
      (r.matched ? '' : ' No unique matches. Check the ID columns in both files.');
    $('counts').textContent = '';
    ORDER.filter(function (k) { return r.counts[k]; }).forEach(function (k) {
      var d = el('div'); d.appendChild(el('dt', '', LABEL[k][r.counts[k] === 1 ? 0 : 1])); d.appendChild(el('dd', '', num(r.counts[k]))); $('counts').appendChild(d);
    });
    var by = {}; r.findings.forEach(function (e) { if (e.field !== IC.RECORD) by['$' + e.field] = (by['$' + e.field] || 0) + 1; });
    var top = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }), box = $('columns'); box.textContent = '';
    if (top.length > 1) {
      box.appendChild(el('h3', '', 'Which columns changed most'));
      top.slice(0, 6).forEach(function (k) {
        var row = el('div', 'bar'), track = el('span'), bar = el('i');
        bar.style.width = 100 * by[k] / by[top[0]] + '%'; track.appendChild(bar);
        row.appendChild(el('span', '', k.slice(1))); row.appendChild(track); row.appendChild(el('span', '', num(by[k]))); box.appendChild(row);
      });
    }
    // The first of each kind, then the rest in turn, so one common error can't fill the list.
    var kinds = ORDER.map(function (k) { return r.findings.filter(function (e) { return e.issue === k; }).slice(0, SHOWN); }), list = [];
    for (var i = 0; i < SHOWN && list.length < SHOWN; i++) kinds.forEach(function (g) { if (g[i] && list.length < SHOWN) list.push(g[i]); });
    $('edits').textContent = ''; list.forEach(function (e) { $('edits').appendChild(describe(e)); });
    $('rows-title').textContent = n > SHOWN ? SHOWN + ' examples from ' + num(n) + ' findings' : 'Each difference';
    $('rows-wrap').hidden = !n;
    var gaps = [];
    if (r.oldOnly.length) gaps.push('Only in the old file: ' + r.oldOnly.join(', ') + '.');
    if (r.newOnly.length) gaps.push('Only in the new file: ' + r.newOnly.join(', ') + '.');
    $('scope').textContent = gaps.length ? 'These columns were not compared. ' + gaps.join(' ') : !r.compared.length ? 'There are no other fields to compare.' : 'All columns are paired. Only matched records are compared.';
    offerTotals(r);
    unitSummary();
    if ($('unit-check') && !$('unit-check').hidden) $('results-title').textContent = 'General comparison · ' + $('results-title').textContent;
    setAsk(sample ? null : r);
    $('results').hidden = false; $('results').focus({ preventScroll: true });
    if ($('results').scrollIntoView) $('results').scrollIntoView({ block: 'start' });
  }
  function run(sample) {
    hideResults();
    say('Comparing\u2026'); $('go').disabled = true;
    pending = setTimeout(function () {
      try {
        var r = IC.compare(files.old, files['new'], +$('old-key').value, +$('new-key').value);
        show(r, sample); say('Compared ' + num(r.oldRecords) + ' old and ' + num(r.newRecords) + ' new records.');
      } catch (e) { say('The files could not be compared. Check that both are complete CSV exports.', true); }
      $('go').disabled = !(files.old && files['new']);
    }, 30);
  }

  ['old', 'new'].forEach(function (side) { $(side).addEventListener('change', function () { load(side, $(side)); }); });
  ['old-key', 'new-key'].forEach(function (id) { $(id).addEventListener('change', function () { hideResults(); say('ID selection changed. Compare again to update the results.'); }); });
  $('check').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!$('old-key').value || !$('new-key').value) return say('Choose both ID columns.', true);
    if (files.old && files['new']) run(sampled);
  });
  function unitSummary() {
    const target = $('unit-check'), U = window.UnitPrice;
    if (!target || !U) return;
    const r = U.check(files.old, files['new']);
    if (!r) return;
    target.hidden = false;
    const title = el('h3', '', (sampled ? 'Fictional example · ' : '') + 'Prices by SKU and selling unit');
    title.id = 'unit-title';
    target.appendChild(title);
    if (r.hold) {
      const why = {
        headers:'Use the same five supplier headings in both files.',
        ambiguous:'Keep only one column for each supplier heading.',
        labels:'Check the SKU and unit labels for blanks, spaces at the ends, control characters or labels over 200 characters.',
        duplicate:'A SKU and selling unit repeat together. Separate different suppliers or price tiers first.',
        numbers:'Use a whole pack count above zero and a plain USD price with up to two decimal places. Limit each to 12 digits before the decimal point.',
        currency:'Check the currency column. Each price must be in USD.',
        keys:'Some SKU and selling unit combinations appear on only one side. Check for missing units and changed SKU text.',
        pack:'The base unit or pack count changed. Confirm what each price buys first.'
      };
      target.appendChild(el('h4','','Price comparison on hold'));
      target.appendChild(el('p','',why[r.hold]));
      target.appendChild(el('a','value-next','Check the required columns')).href = '#unit-help';
      return;
    }
    target.appendChild(el('h4','', r.matches ? plural(r.matches, 'new price matches','new prices match') + ' a different pack’s old price' : 'No unique cross-unit price matches'));
    target.appendChild(el('p','',num(r.paired) + ' rows compared by SKU and selling unit. Prices changed on ' + num(r.changed) + '.'));
    r.examples.forEach(({before, after, other, delta}) => {
      const row=el('div','offset-row');
      row.appendChild(el('strong','',before.sku + ' · ' + before.unit + ' (' + before.count + ' ' + before.base + ')'));
      row.appendChild(el('span','',U.money(before.cents) + ' → ' + U.money(after.cents) + ' · matches the old ' + other.unit + ' price (' + other.count + ' ' + other.base + ')'));
      row.appendChild(el('strong',delta < 0n ? 'offset-down' : 'offset-up',(delta>0n?'+':'') + U.money(delta) + ' per ' + before.unit));
      target.appendChild(row);
    });
    target.appendChild(el('p','fine',(r.matches > 6 ? 'First six matches shown. ' : '') +
      'A match means the new price equals exactly one old price for another pack count of the same SKU and base unit. Check the source quote and the unit on the order before changing a price. Actual sales and losses are unknown.'));
    target.appendChild(el('h4','',r.scaleFlags ? plural(r.scaleFlags,'price needs','prices need') + ' scale or zero-price review' : 'No exact 10×, 100×, 1,000× or new-zero price changes'));
    r.scaleExamples.forEach(({before, after, scale}) => {
      const row=el('div','offset-row');
      row.appendChild(el('strong','',before.sku + ' · ' + before.unit + ' (' + before.count + ' ' + before.base + ')'));
      row.appendChild(el('span','',U.money(before.cents) + ' → ' + U.money(after.cents) + ' · proposed CSV row ' + after.number));
      row.appendChild(el('strong',after.cents < before.cents ? 'offset-down' : 'offset-up',scale === 'zero' ? 'New zero price' : scale + ' price'));
      target.appendChild(row);
    });
    target.appendChild(el('p','fine',(r.scaleFlags > 6 ? 'First six scale or zero-price flags shown. ' : '') +
      'These are exact arithmetic signals, not confirmed pricing errors. Check the original supplier quote, decimal convention and unit before release. Other large or rounded changes may still require review.'));
    const links=el('div','actions');
    if (sampled) links.appendChild(el('a','button','Compare my own files')).href='#check';
    const a=el('a',sampled?'':'button','See the offline ERP pack · $299 once');
    a.href='#supplier-pack'; links.appendChild(a); target.appendChild(links);
    target.appendChild(el('p','fine','The general comparison and its saved summary below use one ID column. They exclude this separate price check.'));
  }
  function unitExample() {
    $('check').reset();
    const header = window.UnitPrice.columns.join(',') + '\n';
    files.old = IC.parse(header + '00017,CS,EA,12,30.00\n00017,EA,EA,1,2.75');
    files['new'] = IC.parse(header + '00017,EA,EA,1,30\n00017,CS,EA,12,2.75');
    sampled = true; ready();
    $('old-key').value = '0'; $('new-key').value = '0'; run(true);
  }
  if (window.UnitPrice && $('case-demo')) {
    $('case-demo').addEventListener('click', unitExample);
    $('unit-check').addEventListener('click', function (e) {
      if (e.target.hash === '#unit-help' || e.target.hash === '#check') $('unit-help').open = true;
    });
    if (new URLSearchParams(location.search).get('example') === 'case-each') unitExample();
  }
  function partsExample() {
    $('check').reset();
    files.old = IC.parse('Part ID,Description,On hand,Reserved,Unit cost,Currency\nFILTER-07,Filter,32,2,45,USD\nBELT-14,Belt,16,0,15,USD\nSEAL-03,Seal,40,6,3,USD\nCAP-02,Cap,12,1,5,USD');
    files['new'] = IC.parse('Part ID,Description,On hand,Reserved,Unit cost,Currency\nBELT-14,Belt,24,0,15,USD\nSEAL-03,Seal,40,6,3,USD\nCAP-02,Cap,12,1,5,USD\nFILTER-07,Filter,24,2,45,USD');
    sampled = true; ready(); run(true);
  }
  $('parts').addEventListener('click', partsExample);
  $('sample').addEventListener('click', function () {
    $('check').reset(); files.old = IC.parse(SAMPLE_OLD); files['new'] = IC.parse(SAMPLE_NEW); sampled = true; ready(); run(true);
  });
  $('clear').addEventListener('click', function () {
    $('check').reset(); files.old = files['new'] = null; sampled = false; hideResults(); ready(); say('Files and results cleared.');
  });
  setAsk(null);
  if (new URLSearchParams(location.search).get('example') === 'parts') partsExample();
})();
