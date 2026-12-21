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
        if (err.code === 'busy') {
          await sleep(3000);
          try { items = await fetchPage(domain, page); } catch (again) { if (page === 1) throw again; partial = true; break; }
        } else if (page === 1) throw err;
        else { partial = true; break; }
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
    t.appendChild(el('span', 'tag-units', side.qty === 1 ? '1 unit' : count(side.qty) + ' units'));
    var v = el('span', 'tag-value');
    v.appendChild(el('mark', '', valueFor(kind, side)));
    t.appendChild(v);
    return t;
  }

  function rowNode(item) {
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
      d.appendChild(el('summary', '', 'Set aside: ' + g.label.toLowerCase().replace('sku', 'SKU') + ' on ' + g.products + ' of ' + g.of + ' multi-pack products'));
      d.appendChild(el('p', '', 'When half or more of a store\'s multi-pack products show the same thing, it is usually how the store is set up (flat-rate shipping, per-unit prices with a quantity rule, one SKU per product) rather than a slip. They are listed here in case that is not what you intended.'));
      var list = el('ol', 'rows');
      g.items.slice(0, SHOW).forEach(function (item) { list.appendChild(rowNode(item)); });
      d.appendChild(list);
      if (g.items.length > SHOW) d.appendChild(el('p', 'fine', 'Showing ' + SHOW + ' of ' + count(g.items.length) + '. The CSV download has them all.'));
      box.appendChild(d);
    });
  }

  function render(name, domain, result, note) {
    var s = result.stats, n = s.flagged, aside = result.setAside || [];
    state.name = name; state.domain = domain; state.result = result; state.shown = 0;
    var read = 'Read ' + plural(s.products, 'product', 'products') + ' and ' + plural(s.variants, 'variant', 'variants') + '. ';
    var packs = plural(s.multiPack, 'product is', 'products are') + ' sold in more than one pack size';
    var title, summary;
    if (!s.products) {
      title = name + ': no products found';
      summary = 'The product list is empty, so there was nothing to compare.';
    } else if (!s.multiPack) {
      title = name + ': no pack sizes to compare';
      summary = read + 'None offers more than one pack size as an option on a product that is in stock. If you sell packs as separate products, this check cannot pair them.';
    } else if (!n) {
      title = name + ': nothing stands out';
      summary = read + packs + (aside.length ? ', and no product breaks the store\'s own pattern.' : ', and each price, shipping weight and SKU lines up with the pack beside it.');
    } else {
      title = name + ': ' + plural(n, 'product', 'products') + ' to check';
      summary = read + packs + '. Found: ' + breakdown(s.byKind) + '.';
    }
    if (note) summary += ' ' + note;
    $('results-title').textContent = title;
    $('results-summary').textContent = summary;
    $('rows').textContent = '';
    $('results-actions').hidden = !n && !aside.length;
    $('copy-link').hidden = !domain || name !== domain;
    $('more').hidden = true;
    if (n) showMore();
    showSetAside(aside);
    $('results').hidden = false;

    var ask = 'I used the free Shopify pack check.\n' +
      (n ? 'Please scope a review of ' + plural(n, 'flagged product', 'flagged products') +
        ' (' + breakdown(s.byKind) + ').' : 'Please scope a review of one product family.') +
      '\nPlease confirm the price, timing and a secure way to share a file.\nStore or product family (optional):';
    $('ask-title').textContent = n ? 'Want a second look at these findings?' : 'Need a catalog review?';
    $('ask-form').textContent = n ? 'Ask about these findings' : 'Ask Hunter about a review';
    $('ask-form').href = FORM + encodeURIComponent(ask);
    $('ask-mail').href = MAIL + '?subject=Pack%20check&body=' + encodeURIComponent(ask);
    summaryNote.textContent = n ? 'The form and email include the count and issue types. Your store address, product details and CSV stay out of the request unless you add them.' :
      'You can describe the scope before sharing any product data. No file is attached.';
    summaryNote.hidden = false;
    var hasPrice = ['same_price', 'costs_less', 'unit_price_up'].some(function (key) { return s.byKind[key] > 0; });
    tools.hidden = !hasPrice;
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
    $('ask-title').textContent = originalHeading;
    $('ask-form').textContent = 'Ask Hunter about a review';
    $('ask-form').href = originalForm;
    $('ask-mail').href = originalMail;
    summaryNote.hidden = tools.hidden = true;
    $('results').hidden = true;
    state.result = null;
  }

  function offerUpload(why) {
    $('upload-why').textContent = why;
    $('upload').hidden = false;
  }

  async function run(input) {
    if (state.busy) return;
    ++fileRead;
    resetInquiry();
    var domain = P.normalizeDomain(input);
    if (!domain) { setStatus('Enter a store address such as yourstore.com.', true); $('store').focus(); return; }
    state.busy = true; $('csv').disabled = true; $('go').disabled = true; $('results').hidden = true; $('upload').hidden = true;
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
      setStatus('');
      $('store').value = domain;
      try { history.replaceState(null, '', '?store=' + encodeURIComponent(domain)); } catch (e) { /* file:// */ }
      render(domain, domain, P.analyze(got.products, domain), note);
    } catch (err) {
      if (err.code === 'busy') setStatus(domain + ' asked for fewer requests just now. Wait a minute, then check again.', true);
      else {
        setStatus('No public product list could be read at ' + domain + '.', true);
        offerUpload('That usually means the store is not on Shopify, is behind a password, has its product feed turned off, or its bot protection turned this request away. Trying again in a minute sometimes works. You can also run the same check on a product export.');
        $('upload').scrollIntoView({ block: 'nearest' });
      }
    } finally { state.busy = false; $('csv').disabled = false; $('go').disabled = false; }
  }

  $('check').addEventListener('submit', function (e) { e.preventDefault(); run($('store').value); });
  $('more').addEventListener('click', showMore);

  $('copy-link').addEventListener('click', function () {
    var link = location.origin + location.pathname + '?store=' + encodeURIComponent(state.domain);
    var btn = $('copy-link');
    function done(ok) {
      btn.textContent = ok ? 'Link copied' : link;
      setTimeout(function () { btn.textContent = 'Copy a link to this result'; }, ok ? 2000 : 12000);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function () { done(true); }, function () { done(false); });
    else done(false);
  });

  $('download').addEventListener('click', function () {
    var blob = new Blob([P.toCsv(state.result, state.domain)], { type: 'text/csv;charset=utf-8' });
    var a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pack-check-' + (state.domain || 'export').replace(/[^a-z0-9.-]/g, '-') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  $('csv').addEventListener('change', function () {
    var file = this.files && this.files[0];
    if (!file || state.busy) return;
    var currentRead = ++fileRead;
    resetInquiry();
    if (file.size > 60 * 1024 * 1024) { setStatus('That file is larger than 60 MB. Export one collection at a time.', true); return; }
    var reader = new FileReader();
    reader.onload = function () {
      if (currentRead !== fileRead) return;
      try {
        // An export may be unrelated to the last public store. Never label it with that address.
        var domain = '';
        setStatus('');
        render(domain || 'Your export', domain, P.analyze(P.fromCsv(String(reader.result)), domain), '');
      } catch (err) { setStatus(err.message, true); }
    };
    reader.onerror = function () { if (currentRead === fileRead) setStatus('That file could not be read on this device.', true); };
    reader.readAsText(file);
  });

  if (new URLSearchParams(location.search).has('upload')) offerUpload('Choose a Shopify product export to check it on this device.');
  var asked = new URLSearchParams(location.search).get('store');
  if (asked) { $('store').value = asked; run(asked); }
})();
