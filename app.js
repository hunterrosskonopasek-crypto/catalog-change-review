/* Page behaviour for the pack check. Reads a store's public product list from the visitor's
   browser, or a product export chosen on this device. Nothing is sent to Hunter & Co. */
(function () {
  'use strict';
  var P = window.PackCheck;
  var MAX_PAGES = 10, PAGE = 250, SHOW = 40;
  var FORM = 'https://form.jotform.com/263065301224041?whatIs=Catalog&q4_textarea2=';
  var MAIL = 'mailto:hunter@hunterworkflowconsulting.com';
  var state = { name: '', domain: '', result: null, shown: 0, busy: false };

  function $(id) { return document.getElementById(id); }
  function count(n) { return n.toLocaleString('en-US'); }
  function plural(n, one, many) { return count(n) + ' ' + (n === 1 ? one : many); }
  function sleep(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function setStatus(text, problem) {
    var s = $('status');
    s.textContent = text || '';
    s.className = problem ? 'status problem' : 'status';
  }
  function fail(code) { var e = new Error(code); e.code = code; return e; }

  async function fetchPage(domain, page) {
    var res, url = 'https://' + domain + '/products.json?limit=' + PAGE + '&page=' + page;
    var options = { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' };
    try { res = await fetch(url, options); }
    catch (err) {
      // A first request to a store can fail while the connection is set up. Ask once more.
      await sleep(900);
      try { res = await fetch(url, options); } catch (again) { throw fail('nofeed'); }
    }
    if (res.status === 429) throw fail('busy');
    if (!res.ok) throw fail('nofeed');
    var data;
    try { data = await res.json(); } catch (err) { throw fail('nofeed'); }
    if (!data || !Array.isArray(data.products)) throw fail('nofeed');
    return data.products;
  }

  async function readStore(domain) {
    var all = [], capped = false, partial = false;
    for (var page = 1; page <= MAX_PAGES; page++) {
      var items;
      try { items = await fetchPage(domain, page); }
      catch (err) {
        if (page === 1) throw err;
        partial = true;
        break;
      }
      all = all.concat(items);
      setStatus('Reading ' + domain + ': ' + plural(all.length, 'product', 'products') + ' so far.');
      if (items.length < PAGE) break;
      if (page === MAX_PAGES) { capped = true; break; }
      await sleep(400);
    }
    return { products: all, capped: capped, partial: partial };
  }

  function valueFor(kind, side) {
    if (kind === 'same_weight' || kind === 'lighter' || kind === 'weight_missing') return side.grams ? P.pounds(side.grams) : 'No weight';
    if (kind === 'same_sku') return 'SKU ' + side.sku;
    return isNaN(side.price) ? '' : P.money(side.price);
  }

  function tag(kind, side) {
    var t = el('div', 'tag');
    t.appendChild(el('span', 'tag-pack', side.label));
    t.appendChild(el('span', 'tag-units', kind === 'count_review' ? 'Count unverified' : side.qty === 1 ? '1 unit' : count(side.qty) + ' units'));
    var v = el('span', 'tag-value');
    v.appendChild(el('mark', '', valueFor(kind, side)));
    t.appendChild(v);
    return t;
  }

  function orderExample(f) {
    var b = f.basket, block = el('div', 'whole-packs');
    var delta = b.bigTotal - b.smallTotal;
    block.appendChild(el('strong', '', count(b.units) + ' units either way'));
    function choice(n, side, total) {
      var line = el('div');
      line.append(el('span', '', count(n) + (n === 1 ? ' pack of ' : ' packs of ') + count(side.qty)),
        el('b', '', P.money(total)));
      return line;
    }
    block.append(choice(b.smallCount, f.small, b.smallTotal), choice(b.bigCount, f.big, b.bigTotal));
    block.appendChild(el('p', '', delta ? 'The ' + count(delta > 0 ? f.small.qty : f.big.qty) +
      '-pack option totals ' + P.money(Math.abs(delta)) + ' less.' : 'Both totals match.'));
    block.appendChild(el('small', '', 'Using listed pack prices. Confirm contents, quantity rules and discounts in the cart.'));
    return block;
  }

  function findingPanel(item, f, group) {
    var capture = state.capture;
    var helper = window.PackFinding;
    var demo = capture.kind === 'example';
    var box = el('details', 'finding');
    box.appendChild(el('summary', '', demo ? 'Preview a team note for this example' : 'Share this finding or ask for help'));
    box.addEventListener('toggle', function open() {
      if (!box.open) return;
      box.removeEventListener('toggle', open);
      var panel = el('div', 'finding-panel');
      var select = el('select');
      helper.statuses.forEach(function (status) { select.add(new Option(status, status)); });
      var check = el('label', 'finding-status', 'What did you see in the cart?');
      check.appendChild(select);
      var include = el('input');
      include.type = 'checkbox';
      include.checked = demo;
      var privacy = el('label', 'finding-include');
      privacy.append(include, ' Include product details, prices, SKUs and any listing link in this note');
      var preview = el('textarea');
      preview.setAttribute('aria-label', 'Exact text to copy, save or include in a draft');
      preview.readOnly = true;
      var copy = el('button', '', 'Copy finding');
      var save = el('button', 'quiet', 'Save text file');
      copy.type = save.type = 'button';
      var draft = el('a', '', 'Draft email to Hunter');
      var actions = el('div', 'actions');
      actions.append(copy, save, draft);
      var status = el('p', 'fine');
      status.setAttribute('role', 'status');
      var info = el('p', 'fine');
      panel.append(check, privacy, preview, actions, info, status);
      check.hidden = demo;
      box.appendChild(panel);
      function update() {
        var note = helper.build(item, f, capture, group, select.selectedIndex, include.checked);
        preview.value = note.text;
        draft.hidden = !note.draft;
        draft.removeAttribute('href');
        if (note.draft) draft.href = note.draft;
        info.textContent = demo ? 'Sample only. Check your own store or export to prepare a request.' :
          (note.draft ? 'Review the text above. Email opens an unsent draft in your mail app.' :
            'This note is too long for an email link. Copy it or save it for your team.') +
          ' No catalog file is attached. Only share details you have permission to disclose.';
        status.textContent = '';
      }
      select.addEventListener('change', update);
      include.addEventListener('change', update);
      copy.addEventListener('click', async function () {
        var text = preview.value;
        try {
          await navigator.clipboard.writeText(text);
          if (preview.value === text) status.textContent = 'Copied the note shown above.';
        } catch (err) {
          if (preview.value !== text) return;
          preview.focus(); preview.select();
          status.textContent = 'Text selected. Use Copy on your device or save the file.';
        }
      });
      save.addEventListener('click', function () {
        var a = el('a');
        a.href = URL.createObjectURL(new Blob([preview.value], {type:'text/plain;charset=utf-8'}));
        a.download = demo ? 'example-finding.txt' : 'catalog-finding.txt';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      });
      update();
    });
    return box;
  }

  function rowNode(item, group) {
    var li = el('li', 'row');
    var title = el('p', 'row-title');
    if (item.url) {
      var a = el('a', '', item.product);
      a.href = item.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      title.appendChild(a);
    } else title.textContent = item.product;
    li.appendChild(title);
    if (item.variantGroup) li.appendChild(el('p', 'row-group', item.variantGroup));
    item.issues.forEach(function (f) {
      var issue = el('div', 'issue');
      issue.appendChild(el('p', 'row-text', f.text));
      var pair = el('div', 'pair');
      pair.appendChild(tag(f.kind, f.small));
      pair.appendChild(el('div', 'verdict', f.label));
      pair.appendChild(tag(f.kind, f.big));
      issue.appendChild(pair);
      if (f.basket) issue.appendChild(orderExample(f));
      if (P.PRICE_KINDS.includes(f.kind) && P.priceScreen(f).status === 'sensitive')
        issue.appendChild(el('p', 'row-text', 'This warning clears at the reference prices. Check the selected options and promotion dates before changing a price.'));
      if (window.PackFinding && state.capture) issue.appendChild(findingPanel(item, f, group || 'check'));
      li.appendChild(issue);
    });
    return li;
  }

  function showMore() {
    var list = $('rows'), all = state.result.items;
    var next = Math.min(all.length, state.shown + SHOW);
    for (var i = state.shown; i < next; i++) list.appendChild(rowNode(all[i]));
    state.shown = next;
    var more = $('more');
    more.hidden = next >= all.length;
    if (!more.hidden) more.textContent = 'Show ' + Math.min(SHOW, all.length - next) + ' more of ' + count(all.length - next) + ' remaining';
  }

  function breakdown(byKind) {
    return Object.keys(P.KIND_LABEL).filter(function (k) { return byKind[k]; }).map(function (k) {
      return byKind[k] + ' ' + P.KIND_LABEL[k].toLowerCase().replace('sku', 'SKU');
    }).join(', ');
  }

  function showSetAside(groups) {
    var box = $('aside');
    box.textContent = '';
    box.hidden = !groups.length;
    groups.forEach(function (g) {
      var d = el('details', 'set-aside');
      if (g.reason) {
        d.appendChild(el('summary', '', g.label + ' · ' + plural(g.count, 'row', 'rows') + ' on hold'));
        d.appendChild(el('p', '', g.reason));
        d.open = state.name === 'Fictional example' || (!state.result.stats.flagged && g.count <= 3);
      } else {
        d.appendChild(el('summary', '', 'Set aside: ' + g.label.toLowerCase().replace('sku', 'SKU') + ' on ' + g.products + ' of ' + g.of + ' multi-pack products'));
        d.appendChild(el('p', '', 'When half or more of a store\'s multi-pack products show the same thing, it is usually how the store is set up (flat-rate shipping, per-unit prices with a quantity rule, one SKU per product) rather than a slip. They are listed here in case that is not what you intended.'));
      }
      var list = el('ol', 'rows');
      g.items.slice(0, SHOW).forEach(function (item) { list.appendChild(rowNode(item, g.reason ? 'hold' : 'pattern')); });
      d.appendChild(list);
      if (g.items.length > SHOW) d.appendChild(el('p', 'fine', 'Showing ' + SHOW + ' of ' + count(g.items.length) + '. The CSV download has them all.'));
      box.appendChild(d);
    });
  }

  var skuReport = null, skuShown = 0, skuDemo = false;
  function clearSkus() {
    skuReport = null; skuShown = 0; skuDemo = false;
    if (!$('sku-review')) return;
    if ($('sku-lookup')) {
      $('sku-lookup').hidden = true;
      $('sku-code').value = '';
      resetSkuView();
    }
    $('sku-review').hidden = true;
    $('sku-groups').textContent = $('sku-scope').textContent = '';
    $('sku-more').hidden = true;
  }

  function skuCard(group) {
    var card = el('article', 'sku-card');
    var label = el('h4', '', 'SKU ');
    label.appendChild(el('code','',group.sku));
    var head = el('div','sku-head');
    head.append(label, el('span','',count(group.prices)+' base prices'));
    card.appendChild(head);
    group.rows.slice(0,8).forEach(function(row) {
      var entry = el('div','sku-record');
      var product = el('div','sku-name');
      product.appendChild(el('strong','',row.title || row.handle));
      product.appendChild(el('small','',row.handle + (row.options ? ' · '+row.options : '')));
      var source = row.sourceRow ? 'CSV record '+count(row.sourceRow) : 'Listing';
      if (row.available !== null) source += row.available ? ' · Listed available' : ' · Unavailable';
      entry.append(product,el('span','sku-source',source),
        el('b','sku-price',(row.price/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})));
      card.appendChild(entry);
    });
    if(group.rows.length > 8) card.appendChild(el('p','fine','Showing 8 of '+count(group.rows.length)+' rows. The download includes every row for this SKU.'));
    return card;
  }

  function moreSkus() {
    if (!skuReport) return;
    var end = Math.min(skuShown + 12, skuReport.groups.length);
    for (; skuShown < end; skuShown++) {
      $('sku-groups').appendChild(skuCard(skuReport.groups[skuShown]));
    }
    $('sku-more').hidden = skuShown >= skuReport.groups.length;
    $('sku-more').textContent = 'Show more SKUs (' + count(skuReport.groups.length - skuShown) + ' left)';
  }

  function resetSkuView() {
    $('sku-match').textContent = $('sku-status').textContent = '';
    $('sku-match').hidden = $('sku-clear').hidden = true;
    $('sku-groups').hidden = false;
    $('sku-more').hidden = !skuReport || skuShown >= skuReport.groups.length;
  }

  function findSku(code) {
    if (!$('sku-lookup') || $('sku-lookup').hidden || !skuReport) return;
    resetSkuView();
    if (!code.trim()) {
      $('sku-status').textContent = 'Enter the complete SKU to find a price difference.';
      $('sku-code').focus();
      return;
    }
    var index = skuReport.groups.findIndex(function (group) { return group.sku === code; });
    $('sku-groups').hidden = $('sku-more').hidden = true;
    $('sku-clear').hidden = false;
    if (index === -1) {
      $('sku-status').textContent = 'No price difference matched that exact SKU in the listings checked.';
      return;
    }
    $('sku-match').appendChild(skuCard(skuReport.groups[index]));
    $('sku-match').hidden = false;
    $('sku-status').textContent = 'Match ' + count(index + 1) + ' of ' +
      count(skuReport.groups.length) + ' SKU groups. The CSV includes all findings.';
  }

  // Read only an incoming public store fragment. Typed searches never change the URL.
  function linkedSku() {
    var query = new URLSearchParams(location.search);
    if (query.has('upload') || query.has('example') || query.getAll('store').length !== 1 ||
        location.hash.indexOf('#sku=') !== 0) return '';
    try {
      var code = decodeURIComponent(location.hash.slice(5));
      return code.trim() && !/[\r\n\x00]/.test(code) ? code : '';
    } catch (badEncoding) { return ''; }
  }

  function openLinkedSku(code) {
    if (!code || !$('sku-lookup')) return false;
    if ($('sku-lookup').hidden) {
      var note = ' No matching SKU price difference was found in the listings checked.';
      if (!$('results-summary').textContent.endsWith(note)) $('results-summary').textContent += note;
      return false;
    }
    $('sku-code').value = code;
    findSku(code);
    $('sku-code').focus({preventScroll:true});
    $('sku-review').scrollIntoView({block:'start'});
    return true;
  }

  if ($('sku-lookup')) {
    $('sku-lookup').addEventListener('submit', function (event) {
      event.preventDefault();
      findSku($('sku-code').value);
    });
    $('sku-code').addEventListener('input', resetSkuView);
    $('sku-clear').addEventListener('click', function () {
      $('sku-code').value = '';
      resetSkuView();
      $('sku-code').focus();
    });
    window.addEventListener('hashchange', function () {
      if (state.busy || !state.domain || state.name !== state.domain ||
          new URLSearchParams(location.search).get('store') !== state.domain) return;
      var code = linkedSku();
      if (!code) return;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      openLinkedSku(code);
    });
  }

  if ($('sku-review')) {
    $('sku-more').addEventListener('click',moreSkus);
    $('download-sku').addEventListener('click',function(){
      if(!skuReport || !skuReport.groups.length) return;
      var file = new Blob([P.crossSkuCsv(skuReport)],{type:'text/csv;charset=utf-8'});
      var a = el('a'); a.href = URL.createObjectURL(file);
      a.download = skuDemo ? 'example-sku-review.csv' : 'sku-price-review.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
    });
  }
  var screen = null, matches = [], shown = 0, examplePrices = false;
  var choices = Object.assign({all:'All'}, P.PRICE_STATUS);
  function clearPrices(){
    screen = null; matches = []; shown = 0; examplePrices = false;
    if (!$('price-context')) return;
    $('price-context').hidden = true;
    ['context-story','context-cards','context-filters','context-count'].forEach(function(id){ $(id).textContent = ''; });
    $('context-more').hidden = true;
  }
  function showPrices(){
    var stop = Math.min(shown + 6, matches.length);
    function amount(c){return Number.isFinite(c) ? (c / 100).toFixed(2) : '—';}
    function priceRow(a,b,c){
      var row = el('div','context-line');
      [a,b,c].forEach(function(value){ row.appendChild(el('span','',value)); });
      return row;
    }
    for (;shown < stop;shown++) {
      var g = matches[shown], card = el('article','context-card');
      var head = el('div','context-heading');
      head.append(el('h4','', (g.product || g.handle) + (g.variantGroup ? ' · '+g.variantGroup : '')),
        el('strong','context-'+g.status,choices[g.status]));
      card.append(head,priceRow('Pack','Listed','Reference'));
      g.sides.slice(0,8).forEach(function(s){
        var row = priceRow(s.label,amount(s.price),amount(s.reference));
        if(s.sourceRow) row.firstChild.appendChild(el('small','','Record '+count(s.sourceRow)));
        card.appendChild(row);
      });
      card.appendChild(el('p','',g.reason + (g.sides.length>8 ? ' All sizes are in the download.' : '')));
      $('context-cards').appendChild(card);
    }
    $('context-count').textContent = 'Showing '+count(shown)+' of '+plural(matches.length,'warning','warnings')+' in this view. Prices use the source currency.';
    $('context-more').hidden = shown >= matches.length;
  }
  function selectPrices(key){
    matches = screen.groups.filter(function(g){return key==='all' || g.status===key;});
    shown=0; $('context-cards').textContent='';
    Array.from($('context-filters').children).forEach(function(button){button.setAttribute('aria-pressed',String(button.value===key));});
    showPrices();
  }
  function renderPrices(result,example){
    clearPrices();
    if (!$('price-context') || !P.priceContext || !P.priceContextCsv || !P.productCounts) return;
    var c = P.priceContext(result);
    if (!c.groups.some(function(g){return g.sides.some(function(s){return s.compareState==='higher'||s.compareState==='invalid';});})) return;
    screen=c; examplePrices=example;
    var n=c.groups.length, blank=n-c.persists-c.sensitive-c.unclear, totals=P.productCounts(c);
    $('context-story').textContent = plural(n,'price warning','price warnings')+' across '+plural(c.products,'product','products')+
      '. At reference prices, all price warnings clear for '+plural(totals.allClear,'product','products')+
      '. '+plural(totals.stillFlagged,'product still has','products still have')+' a warning.'+
      (totals.unresolved ? ' Check the reference data for '+plural(totals.unresolved,'other product','other products')+'.' : '');
    var numbers = {all:n,persists:c.persists,sensitive:c.sensitive,unclear:c.unclear,none:blank};
    Object.keys(choices).forEach(function(key){
      if (!numbers[key]) return;
      var btn=el('button','quiet',choices[key]+' ('+count(numbers[key])+')');
      btn.type='button';btn.value=key;
      btn.addEventListener('click',function(){selectPrices(key);});
      $('context-filters').appendChild(btn);
    });
    $('context-next').href=example?'#upload':'#ask';
    $('context-next').textContent=example?'Check your own export':'Ask about these prices';
    selectPrices('all');
    $('price-context').hidden=false;
  }
  if ($('price-context')){
    $('context-more').addEventListener('click',showPrices);
    $('context-save').addEventListener('click',function(){
      if(!screen)return;
      var a=el('a');
      a.href=URL.createObjectURL(new Blob([P.priceContextCsv(screen)],{type:'text/csv;charset=utf-8'}));
      a.download=examplePrices?'example-price-checks.csv':'pack-price-checks.csv';
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
    });
  }
  var brief = null;
  function clearBrief() {
    brief = null;
    if (!$('brief')) return;
    $('brief').open = false;
    $('brief').hidden = true;
    $('brief-items').textContent = '';
    $('brief-scope').textContent = $('brief-limits').textContent = $('brief-privacy').textContent = '';
    $('brief-inquiry').removeAttribute('href');
  }

  function renderBrief(result, held, hits, example, partial, feed, revised) {
    clearBrief();
    var s = result.stats;
    if (!window.CatalogBrief || !$('brief') || !s.variants) return;
    var by = s.byKind;
    var ref = screen && P.productCounts(screen);
    // Use aggregate counts only. A product can appear under several kinds.
    brief = window.CatalogBrief.build({
      products:s.products, variants:s.variants, flagged:s.flagged, held:held, hits:hits,
      compareAtEdits:revised && edits && edits.compareAtEdits,
      compareAtGap:revised && edits && ['original','revised'].includes(edits.compareAtCoverage),
      skipped:skuReport ? skuReport.skipped : 0, shared:by.same_sku,
      weights:(by.lighter || 0) + (by.same_weight || 0) + (by.weight_missing || 0),
      prices:ref ? 0 : (by.same_price || 0) + (by.costs_less || 0) + (by.unit_price_up || 0),
      persists:ref && ref.stillFlagged, cleared:ref && ref.allClear, unresolved:ref && ref.unresolved,
      patterns:(result.setAside || []).length, example:example, partial:partial, feed:feed, revised:revised
    });
    $('brief-scope').textContent = brief.scope;
    brief.actions.forEach(function (action) {
      var item = el('li');
      item.append(el('strong','',action.owner + ' · ' + action.label + ' (' + action.number + ')'), el('span','',action.check));
      $('brief-items').appendChild(item);
    });
    $('brief-items').hidden = !brief.actions.length;
    $('brief-limits').textContent = brief.limits;
    $('brief-save').textContent = example ? 'Save sample brief (HTML)' : 'Save team brief (HTML)';
    $('brief-inquiry').textContent = brief.cta;
    $('brief-inquiry').href = brief.href;
    $('brief-privacy').textContent = 'The printable brief leaves out your store name, SKUs, prices and files. ' +
      (example ? 'The inquiry opens without sample data.' : 'Opening the inquiry shares counts and issue types with Jotform. You decide whether to submit.');
    $('brief').hidden = false;
  }
  if ($('brief-save')) $('brief-save').addEventListener('click', function () {
    if (!brief) return;
    var link = el('a');
    link.href = URL.createObjectURL(new Blob([window.CatalogBrief.file(brief)], {type:'text/html;charset=utf-8'}));
    link.download = brief.source === 'Fictional example' ? 'example-catalog-brief.html' : 'catalog-review-brief.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  });

  function render(name, domain, result, note, products, prior, requestedSku) {
    var s = result.stats, n = s.flagged, aside = result.setAside || [];
    var holds = result.holds || [];
    var held = holds.reduce(function (n, g) { return n + g.count; }, 0);
    clearSkus();
    if ($('sku-review') && P.crossSku && products) skuReport = P.crossSku(products);
    var hits = skuReport ? skuReport.groups.length : 0;
    var previous = prior && skuReport ? P.crossSku(prior).groups.length : 0;
    renderPrices(result,name === 'Fictional example');
    state.capture = P.snapshot(products,new Date().toISOString(),(name === 'Fictional example' || name === 'Example revision') ? 'example' :
      domain ? (note ? 'partial feed' : 'public feed') : 'CSV');
    state.name = name; state.domain = domain; state.result = result; state.shown = 0;
    var read = 'Read ' + plural(s.products, 'product', 'products') + ' and ' + plural(s.variants, 'variant', 'variants') + '. ';
    var packs = plural(s.multiPack, 'product is', 'products are') + ' sold in more than one pack size';
    var title, summary;
    if (!s.products) {
      title = name + ': no products found';
      summary = 'The product list is empty, so there was nothing to compare.';
    } else if (!s.multiPack) {
      title = name + ': no pack sizes to compare';
      summary = read + 'No comparable pack options were identified. Check missing quantities and products listed separately.';
    } else if (!n && held) {
      title = name + ' · Verify pack counts';
      summary = read + 'Check the quantity on the source record.';
    } else if (!n) {
      title = name + ': nothing stands out';
      summary = read + packs + (aside.length ? ', and no product breaks the store\'s own pattern.' : '. No differences met the flagging rules for the available fields.');
    } else {
      title = name + ': ' + plural(n, 'product', 'products') + ' to check';
      summary = read + packs + '. Found: ' + breakdown(s.byKind) + '.';
    }
    if (hits) {
      title = name + ' · ' + plural(hits, 'SKU','SKUs') + ' with different prices';
      summary = read + (n ? plural(n,'product has','products have')+' separate pack findings below.' :
        'Review the listings below before updating inventory or pricing.');
      skuDemo = name === 'Fictional example';
      $('sku-scope').textContent = (prior ? 'Revised file. ' : '')+
        'Prices use the source currency. The same code may refer to different packs or promotions.';
      if (domain && note) $('sku-scope').textContent += ' ' + note;
      $('sku-next').href = skuDemo ? '#upload' : '#ask';
      $('sku-next').textContent = skuDemo ? 'Check your own export' : 'Ask about a catalog review';
      moreSkus();
      $('sku-review').hidden = false;
      if ($('sku-lookup')) $('sku-lookup').hidden = !domain || name !== domain;
    }
    if (skuReport && !hits && s.variants && skuReport.skipped === s.variants) {
      summary += ' No usable SKU and price pairs for a cross-product check.';
    } else if (skuReport && skuReport.skipped) {
      summary += ' SKU review skipped '+plural(skuReport.skipped,'variant','variants')+' with missing or unusable data.';
    }
    if (prior && (hits || previous)) summary += ' SKUs with different prices went from '+count(previous)+' to '+count(hits)+'. Verify removed and renamed rows separately.';
    if (held) summary += ' ' + plural(held, 'pack comparison is', 'pack comparisons are') +
      ' on hold for a quantity check and excluded from the flagged total. See the reasons below or download all rows.';
    if (screen && screen.sensitive) summary += ' ' + plural(screen.sensitive, 'price warning clears', 'price warnings clear') + ' at reference prices. The download marks them.';
    if (note) {
      title = 'Partial check · ' + name;
      summary += ' ' + note;
    }
    if (!domain && baseline && baseline.columns) {
      var missing = [['grams','weight'],['sku','SKU'],['ships','shipping requirement']].filter(function(c){return !baseline.columns.includes(c[0]);});
      if (missing.length) summary += ' Missing columns: ' + missing.map(function(c){return c[1];}).join(', ') + '.';
    }
    $('results-title').textContent = title;
    $('results-summary').textContent = summary;
    $('next-export').hidden = !baseline || !!edits;
    $('next-export').querySelector('a').textContent = 'Compare this file with a revised export';
    $('rows').textContent = '';
    $('results-actions').hidden = !n && !aside.length && !held;
    $('copy-link').hidden = !domain || name !== domain;
    $('more').hidden = true;
    if (n) showMore();
    showSetAside(holds.concat(aside));
    // Only recommend this service for distinct live products with supported price evidence.
    var order = $('order');
    if (order) {
      var qualified = new Set(), candidates = [];
      if (domain && name === domain && P.priceContext) {
        (screen || P.priceContext(result)).groups.forEach(function (g) {
          if (g.handle && (g.status === 'persists' || g.status === 'none')) {
            qualified.add(g.handle);
            candidates.push(g);
          }
        });
      }
      order.hidden = qualified.size < 5;
      var preview = $('order-example');
      if (preview) preview.textContent = '';
      $('order-text').textContent = order.hidden ? '' :
        plural(candidates.length, 'price warning', 'price warnings') + ' across ' +
        plural(qualified.size, 'product', 'products') + ' at ' + domain +
        '. These come from the product list. The store page can show different options.';
      if (!order.hidden) {
        var sample = candidates.find(function (g) { return g.status === 'persists'; }) || candidates[0];
        if (preview && sample.url && sample.small && sample.big) {
          var link = el('a', '', sample.product || sample.handle);
          link.href = sample.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          function pack(side) { return side.label + ' at ' + (side.price / 100).toFixed(2); }
          preview.append(el('strong', '', 'Check one now. '), link,
            (sample.variantGroup ? ' · ' + sample.variantGroup : '') + ' — ' +
            pack(sample.small) + ' vs. ' + pack(sample.big) + ' in store currency.');
        }
        if (screen && $('context-next')) {
          $('context-next').href = '#order';
          $('context-next').textContent = 'See the $195 whole-store check';
        }
      }
    }
    $('results').hidden = false;
    renderBrief(result, held, hits, name === 'Fictional example' || name === 'Example revision',
      !!note, !!domain, !!prior);

    var ask = 'I used the free Shopify pack check.\n' +
      (prior && edits && edits.compareAtEdits ? 'Please verify compare-at price edits on '+plural(edits.compareAtEdits,'variant','variants')+'.\n' : '') +
      (screen ? 'Please check the promotion terms. At reference prices, '+plural(screen.sensitive,'warning clears','warnings clear')+' and '+plural(screen.persists,'warning remains','warnings remain')+'.\n' : '') +
      (held ? 'Please help verify '+plural(held, 'pack count', 'pack counts')+'.\n' : '') +
      (hits ? 'Please review '+plural(hits,'SKU','SKUs')+' with different prices across products.\n' : '') +
      (n ? 'Please scope a review of ' + plural(n, 'flagged product', 'flagged products') +
        ' (' + breakdown(s.byKind) + ').' : hits ? 'Please confirm which listings belong together.' : 'Please scope a review of one product family.') +
      '\nPlease confirm the price, timing and a secure way to share a file.\nStore or product family (optional):';
    $('ask-title').textContent = n || hits || held ? 'Want a second look at these findings?' : 'Need a catalog review?';
    $('ask-form').textContent = n || hits || held ? 'Ask about these findings' : 'Ask Hunter about a review';
    if (brief && brief.quote) {
      $('ask-title').textContent = 'Need a quote for the full review?';
      $('ask-form').textContent = brief.cta;
      ask = brief.message;
    }
    $('ask-form').href = FORM + encodeURIComponent(ask);
    $('ask-mail').href = MAIL + '?subject=Pack%20check&body=' + encodeURIComponent(ask);
    summaryNote.textContent = n || hits || held || (brief && brief.quote) ? 'The form and email include counts and issue types. Your store address, product details and CSV stay out of the request unless you add them.' :
      'You can describe the scope before sharing any product data. No file is attached.';
    summaryNote.hidden = false;
    var hasPrice = ['same_price', 'costs_less', 'unit_price_up'].some(function (key) { return s.byKind[key] > 0; });
    tools.hidden = !hasPrice;
    if ($('order-options')) $('order-options').hidden = !hasPrice && !hits;
    if (requestedSku && openLinkedSku(requestedSku)) return;
    $('results').focus({ preventScroll: true });
    $('results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  var summaryNote = el('p', 'fine');
  var tools = el('p', 'fine');
  var priceTool = el('a', '', 'Check your intended case discount');
  priceTool.href = 'https://hunterworkflowconsulting.com/pack-price-check';
  priceTool.target = '_blank';
  priceTool.rel = 'noopener noreferrer';
  tools.append(priceTool, ' in a new tab. Your prices stay here.');
  summaryNote.hidden = tools.hidden = true;
  $('ask-text').after(summaryNote, tools);
  var originalForm = $('ask-form').href, originalMail = $('ask-mail').href;
  var originalHeading = $('ask-title').textContent;
  var fileRead = 0;
  function resetInquiry() {
    clearBrief();
    clearPrices();
    clearSkus();
    if ($('order-options')) $('order-options').hidden = true;
    if ($('order')) $('order').hidden = true;
    if ($('order-example')) $('order-example').textContent = '';
    if ($('order-text')) $('order-text').textContent = '';
    $('copy-link').hidden=true;
    $('ask-title').textContent = originalHeading;
    $('ask-form').textContent = 'Ask Hunter about a review';
    $('ask-form').href = originalForm;
    $('ask-mail').href = originalMail;
    summaryNote.hidden = tools.hidden = true;
    $('results').hidden = true;
    state.result = null; state.capture = null;
    clearComparison();
    summaryNote.textContent='';
  }

  function offerUpload(why) {
    $('upload-why').textContent = why;
    $('upload').hidden = false;
  }

  async function run(input, fromStoreLink) {
    if (state.busy) return;
    ++fileRead;
    resetInquiry(); forgetFiles();
    var domain = P.normalizeDomain(input);
    if (!domain) { setStatus('Enter a store address such as yourstore.com.', true); $('store').focus(); return; }
    state.busy = true; $('try-example').disabled=true; $('csv').disabled = true; $('go').disabled = true; $('results').hidden = true; $('upload-why').textContent='';
    setStatus('Reading the public product list at ' + domain + '.');
    try {
      var got;
      try { got = await readStore(domain); }
      catch (first) {
        var alt = /^www\./.test(domain) ? domain.slice(4) : 'www.' + domain;
        if (first.code !== 'nofeed' || /\.myshopify\.com$/.test(domain)) throw first;
        got = await readStore(alt); domain = alt;
      }
      var note = got.capped ? 'Only the first ' + count(MAX_PAGES * PAGE) + ' products were read.'
        : got.partial ? 'The store stopped answering part way, so this covers only the products read.' : '';
      if (note) offerUpload('Choose a product export to check beyond this partial result.');
      setStatus('');
      $('store').value = domain;
      var requestedSku = fromStoreLink && linkedSku();
      try { history.replaceState(null, '', '?store=' + encodeURIComponent(domain)); } catch (e) { /* file:// */ }
      render(domain, domain, P.analyze(got.products, domain), note, got.products, null, requestedSku);
    } catch (err) {
      if (err.code === 'busy') {
        setStatus('The store is limiting requests. Choose a product export below to continue.', true);
        offerUpload('You can continue without another request to your store.');
      }
      else {
        setStatus('No public product list could be read at ' + domain + '.', true);
        offerUpload('That usually means the store is not on Shopify, is behind a password, has its product feed turned off, or its bot protection turned this request away. Trying again in a minute sometimes works. You can also run the same check on a product export.');
        $('upload').scrollIntoView({ block: 'nearest' });
      }
    } finally { state.busy = false; $('try-example').disabled=false; $('csv').disabled = false; $('go').disabled = false; }
  }

  $('check').addEventListener('submit', function (e) { e.preventDefault(); run($('store').value); });
  $('more').addEventListener('click', showMore);

  $('copy-link').addEventListener('click', function () {
    var link = location.origin + location.pathname + '?store=' + encodeURIComponent(state.domain);
    var btn = $('copy-link');
    function done(ok) {
      btn.textContent = ok ? 'Link copied' : link;
      setTimeout(function () { btn.textContent = 'Copy link to rerun this store check'; }, ok ? 2000 : 12000);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function () { done(true); }, function () { done(false); });
    else done(false);
  });

  $('download').addEventListener('click', function () {
    if (!state.result) return;
    var blob = new Blob(['\uFEFF' + P.toCsv(state.result, state.domain, true, true, state.capture)], { type: 'text/csv;charset=utf-8' });
    var a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pack-check-' + (state.name === 'Fictional example' ? 'example' : state.domain || 'export').replace(/[^a-z0-9.-]/g, '-') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  var baseline=null, edits=null;
  function fileStatus(text,problem) {
    $('csv-state').textContent=text;
    $('csv-state').classList.toggle('problem',!!problem);
  }
  function clearComparison() {
    edits=null;
    $('comparison').hidden=true;
    ['edits','compare-label','compare-story','compare-scope','compare-counts','rows','aside','results-title','results-summary'].forEach(function(id){
      $(id).textContent='';
    });
    state.domain='';state.name='';state.shown=0;
  }
  function forgetFiles() {
    baseline=null;
    $('csv').value=''; $('revised').value=''; $('revised').disabled=true;
    $('clear-files').hidden=true;
    fileStatus('');
    $('upload-why').textContent='';
  }
  function leaveStore() {
    $('store').value='';
    $('upload-why').textContent='';
    setStatus('');
    try { history.replaceState(null,'',location.pathname+'?upload=1'); } catch(e) {}
  }
  function changeList(first, revised, sample, story) {
    var report=P.compareExports(first,revised);
    var result=P.analyze(revised,'');
    var old=P.analyze(first,'');
    var counts=report.counts;
    edits=report;
    $('compare-label').textContent=sample?'Fictional example · Two exports':'Original and revised exports';
    $('compare-story').textContent=story || (sample
      ? 'The 12-pack price went from $8.50 to $85.00. Another edit gave the case the same SKU as the single. Check the SKU before importing.'
      : plural(old.stats.flagged,'flagged product','flagged products')+' in the original, '+count(result.stats.flagged)+' in the revision. Check the edits below even when the counts match.');
    var gap=['original','revised'].includes(report.compareAtCoverage);
    if(gap) $('compare-story').textContent+=' Only the '+report.compareAtCoverage+' file has a compare-at column. Include it in both files to check for edits.';
    if(!sample && report.compareAtEdits) $('compare-story').textContent+=' Compare-at prices changed on '+plural(report.compareAtEdits,'variant','variants')+'. Check the promotion sheet before publishing.';
    var box=$('compare-counts');
    [['Edited',counts.edited],['Original only',counts.earlier],['Revised only',counts.later],[gap?'Other fields match':'Unchanged',counts.same]].forEach(function(pair){
      var card=el('div');
      card.append(el('dt','',pair[0]),el('dd','',count(pair[1])));
      box.appendChild(card);
    });
    report.changes.slice(0,8).forEach(function(row){
      var entry=el('li'), options=row.opts.map(function(pair){return pair[1];}).filter(Boolean).join(' / ');
      var detail=row.state;
      if(row.field) {
        var format=function(v){
          if(v==='') return '(blank)';
          if(row.field==='Compare-at price' && !/^\d{1,10}\.\d{2}$/.test(v)) return 'Check value ('+v+')';
          return (sample && (row.field==='Price'||row.field==='Compare-at price')?'$':'')+v;
        };
        detail=row.field+' · '+format(row.from)+' → '+format(row.to);
      }
      entry.append(el('strong','',row.handle+' · '+options),el('span','',detail));
      $('edits').appendChild(entry);
    });
    $('compare-scope').textContent=(report.changes.length>8?'Showing 8 of '+count(report.changes.length)+' changes. Download the complete list. ':'')+
      'Counts are variants. Matched rows compare '+report.fields.join(', ')+'. Review one-file rows for renames or selection changes. Check store-wide patterns separately.';
    $('save-changes').hidden=report.changes.length===0;
    $('save-changes').textContent=sample?'Download example changes (CSV)':'Download changes (CSV)';
    $('comparison').hidden=false;
    render(sample?'Example revision':'Revised export','',result,'',revised,first);
    if(sample) {
      $('clear-files').hidden=false;
      $('ask-title').textContent=originalHeading;
      $('ask-form').textContent='Ask Hunter about a review';
      $('ask-form').href=originalForm;
      $('ask-mail').href=originalMail;
      summaryNote.textContent='This example uses fictional data. The inquiry opens without example findings.';
    }
  }
  $('clear-files').addEventListener('click',function(){
    ++fileRead; resetInquiry();forgetFiles();leaveStore();$('csv').focus();
  });
  function choose(revision) {
    var input=$(revision?'revised':'csv'), file=input.files && input.files[0];
    if (!file || state.busy) return;
    var active=++fileRead;
    leaveStore();resetInquiry();
    if (!revision) {baseline=null;$('revised').value='';$('revised').disabled=true;}
    $('clear-files').hidden=false;
    var problem=function(message) {
      if(active!==fileRead)return;
      resetInquiry(); input.value=''; fileStatus(message,true);
      setStatus(message,true);
    };
    if (revision && !baseline) {problem('Select your original file first.');return;}
    if (file.size > 60 * 1024 * 1024) { problem('That file is larger than 60 MB. Export one collection at a time.');return; }
    fileStatus('Reading on this device…');
    var reader=new FileReader();
    reader.onload=function() {
      if(active!==fileRead)return;
      try {
        var products=P.fromCsv(new TextDecoder('utf-8',{fatal:true}).decode(reader.result));
        if(revision) {
          changeList(baseline,products,false);
          fileStatus('Compared two exports. The pack results refer to the revised file.');
        } else {
          var result=P.analyze(products,'');
          baseline=products;
          $('revised').disabled=false;
          fileStatus('Original ready. Choose a revised export above to compare it.');
          render('Your export','',result,'',products);
        }
      } catch(err) {problem(err.name==='TypeError'?'Choose a UTF-8 Shopify CSV with valid product rows.':err.message);}
    };
    reader.onerror=function(){problem('That file could not be read on this device.');};
    reader.readAsArrayBuffer(file);
  }
  $('csv').addEventListener('change',function(){choose(false);});
  $('revised').addEventListener('change',function(){choose(true);});
  $('try-example').addEventListener('click',function(){
    if(state.busy)return;
    ++fileRead;resetInquiry();forgetFiles();leaveStore();
    var csv='URL handle,Title,Option1 name,Option1 value,Price,SKU,Weight value (grams),Requires shipping\n'+
      'refill,Refill,Pack,Each,8.50,R-01,240,true\n'+
      'refill,,,Case of 12,';
    changeList(P.fromCsv(csv+'8.50,R-12,2880,true'),P.fromCsv(csv+'85.00,R-01,2880,true'),true);
  });
  $('save-changes').addEventListener('click',function(){
    if(!edits || !edits.changes.length)return;
    var file=new Blob([P.changeCsv(edits)],{type:'text/csv;charset=utf-8'});
    var a=el('a');a.href=URL.createObjectURL(file);
    a.download=$('compare-label').textContent.startsWith('Fictional')?'example-changes.csv':'shopify-changes.csv';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
  });

  if (new URLSearchParams(location.search).has('upload')) {
    offerUpload('Choose a Shopify product export to check it on this device.');
    if(!location.hash)$('upload').scrollIntoView();
  }
  var asked = new URLSearchParams(location.search).get('store');
  if (asked && !new URLSearchParams(location.search).has('upload')) { $('store').value = asked; run(asked, true); }
  var params = new URLSearchParams(location.search);
  if (!params.has('store') && !params.has('upload') && params.get('example') === 'price-edit') {
    var priceEdit = 'URL handle,Title,Option1 name,Option1 value,Price,Compare-at price,SKU\n'+
      'shipping-tags,Shipping tags,Pack,6 Pack,6.00,9.00,T6\nshipping-tags,,,12 Pack,15.00,,T12';
    changeList(P.fromCsv(priceEdit),P.fromCsv(priceEdit.replace('9.00,T6','7.00,T6')),true,
      'The shelf prices stayed the same. Two six-packs still cost $12 and a twelve-pack costs $15. The reference total for two six-packs fell from $18 to $14. Now the larger pack costs more under both comparisons. Check the promotion sheet before changing the listing.');
  }
  if (!params.has('store') && !params.has('upload') && params.get('example') === 'promotion') {
    var offerRows = P.fromCsv('URL handle,Title,Option1 name,Option1 value,Price,Compare-at price,SKU\n'+
      'demo-tags,Shipping tags,Pack,6 Pack,6.00,9.00,T6\ndemo-tags,,,12 Pack,15.00,,T12\n'+
      'demo-rings,Key rings,Pack,6 Pack,6.00,7.00,R6\ndemo-rings,,,12 Pack,15.00,,R12');
    render('Fictional example','',P.analyze(offerRows,''),'',offerRows);
    $('results-title').textContent = 'Two price warnings. Which one survives the sale?';
    $('results-summary').textContent = 'Fictional example. Two 6-packs cost $12 today. A 12-pack costs $15. At the reference prices, two small packs cost $18 for tags and $14 for rings.';
    $('ask-title').textContent=originalHeading;
    $('ask-form').textContent='Ask Hunter about a review';
    $('ask-form').href=originalForm; $('ask-mail').href=originalMail;
    summaryNote.textContent='This inquiry opens without any example data.';
    $('clear-files').hidden=false;
  }
  if (!params.has('store') && !params.has('upload') && params.get('example') === 'case-count') {
    var review = P.fromCsv('URL handle,Title,Option1 name,Option1 value,Price,Compare-at price,Description,SKU\n' +
      'rings,Sealing rings,Pack,Each,1,,Case quantity 800,SR1\nrings,,,Case of 80,400,,,SR80');
    render('Fictional example', '', P.analyze(review, ''), '', review);
    $('results-title').textContent = 'Does this case hold 80 or 800 rings?';
    $('next-export').hidden = false;
    $('next-export').querySelector('a').textContent = 'Check your own export';
    $('results-summary').textContent = 'Fictional example. One ring costs $1. At $400 a case, 80 rings would cost $5 each and 800 would cost $0.50 each. Verify the count before changing either price.';
    $('ask-title').textContent = originalHeading;
    $('ask-form').textContent = 'Ask Hunter about a review';
    $('ask-form').href = originalForm;
    $('ask-mail').href = originalMail;
    summaryNote.textContent = 'This inquiry opens without any example data.';
    $('clear-files').hidden = false;
  }
  if (!params.has('store') && !params.has('upload') && params.get('example') === 'sku') {
    var skuRows = P.fromCsv('URL handle,Title,Option1 name,Option1 value,Price,SKU\n'+
      'shelf-clips,Shelf clips,Size,8 mm,12.00,CL-08\n'+
      'fixture-parts,Fixture parts,Part,8 mm shelf clips,15.00,CL-08');
    render('Fictional example','',P.analyze(skuRows,''),'',skuRows);
    if (skuReport && skuReport.groups.length) {
      $('results-title').textContent = 'One SKU, two prices. Which goes on the order?';
      $('results-summary').textContent = 'Fictional example. Two product pages use CL-08. Check whether each price covers the same quantity before you edit either listing.';
      $('sku-scope').textContent = 'The prices differ by $3.00 in this sample export. Both source records are in the download.';
    }
    $('ask-title').textContent = originalHeading;
    $('ask-form').textContent = 'Ask Hunter about a review';
    $('ask-form').href = originalForm; $('ask-mail').href = originalMail;
    summaryNote.textContent = 'This inquiry opens without any example data.';
    $('clear-files').hidden = false;
  }
  if (!params.has('store') && !params.has('upload') && params.get('example') === 'whole-packs') {
    var packDemo = 'URL handle,Title,Option1 name,Option1 value,Price,SKU\n' +
      'example-clips,Fictional shelf clips,Pack,6 Pack,9.99,DEMO06\nexample-clips,,,10 Pack,18.00,DEMO10';
    var packRows = P.fromCsv(packDemo);
    render('Fictional example', '', P.analyze(packRows, ''), '', packRows);
    $('results-title').textContent = 'Which pack costs less for 30 clips?';
    $('results-summary').textContent = 'Fictional example. Compare five 6-packs with three 10-packs. Both orders contain exactly 30 clips.';
    $('ask-title').textContent = originalHeading;
    $('ask-form').textContent = 'Ask Hunter about a review';
    $('ask-form').href = originalForm;
    $('ask-mail').href = originalMail;
    summaryNote.textContent = 'This inquiry opens without any example data.';
    $('clear-files').hidden = false;
  }
  if (location.hash === '#brief' && brief && brief.source === 'Fictional example') {
    $('brief').open = true;
    $('brief').scrollIntoView();
  }
})();
