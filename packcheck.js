/* Pack check: find pack sizes whose price, shipping weight or SKU disagrees with the next smaller pack.
   Pure functions, no network. Works in a browser (window.PackCheck) and in Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PackCheck = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CONTAINER = '(?:cases?|packs?|pk|box(?:es)?|bags?|cartons?|ctn|sets?|bundles?|sleeves?|pkg|packages?|trays?|lots?|tubs?|jars?|crates?|multi-?packs?)';
  var UNIT = '(?:fl\\.?\\s?oz|oz|ounces?|ml|l|liters?|litres?|lbs?|pounds?|g|grams?|kg|in|inch(?:es)?|ft|feet|foot|yd|yards?|mm|cm|m|gal|gallons?|qt|quarts?|pt|pints?|mil|ga|gauge|"|\'|”|″|′|%)';
  var MEASURE = new RegExp('^\\s?' + UNIT + '(?![a-z])');
  var MEASURE_OR_TIMES = new RegExp('^\\s?(?:' + UNIT + '(?![a-z])|x\\s?\\d|×)');
  var PACK_NAME = /pack|qty|quantity|count|case|bundle|pieces|units|how many|multipack/i;

  function num(text) { return parseInt(String(text).replace(/,/g, ''), 10); }

  function measureFollows(s, end, times) { return (times ? MEASURE_OR_TIMES : MEASURE).test(s.slice(end)); }

  var NESTED = /^\s?(?:boxes|packs|pks|cases|sleeves|cartons|bundles|sets)(?![a-z])/;
  var FILLER = /(?:^|[^a-z0-9])(?:each|ea|single|singles|double|twin|triple|individual|individually|sold|items?|units?|packs?|pks?|cases?|box(?:es)?|bags?|count|ct|cnt|pcs|pc|pieces?|of|per|the|a|sets?|bundles?|size|qty|quantity|bulk|value|save|off|\d{1,2}%)(?![a-z0-9])/g;

  /* How big a container word is: 0 loose units, 1 pack, 2 box, 3 case. "Pack of 800" beside
     "Box of 24" counts different things, so pairs whose words run the wrong way are not compared. */
  function tierOf(word) {
    var w = String(word).replace(/[^a-z]/g, '').replace(/(?:es|s)$/, '');
    if (/^(?:case|cs|crate|lot)$/.test(w)) return 3;
    if (/^(?:box|bx|carton|ctn|tray)$/.test(w)) return 2;
    if (/^(?:pack|pk|pkg|package|bag|set|bundle|sleeve|tub|jar|multipack)$/.test(w)) return 1;
    if (/^(?:count|ct|cnt|pc|piece|unit)$/.test(w)) return 0;
    return null;
  }

  /* Read what a variant label says about pack size. Returns {qty, rest} or null.
     qty is the number of sellable units; rest is whatever else the label says (a size, a
     colour), so that "12oz - 6 pack" is only ever compared with other 12oz packs.
     Labels that state two different counts, or packs of packs, return null. */
  function packInfo(raw) {
    if (typeof raw !== 'string') return null;
    var s = raw.toLowerCase().replace(/[\u2010-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim();
    if (!s || s.length > 120 || /baker/.test(s)) return null;
    var found = [], spans = [], nested = false, tier = null, m;
    function add(n, from, to, word) {
      if (!(n > 0 && n <= 100000)) return;
      if (found.indexOf(n) < 0) found.push(n);
      spans.push([from, to]);
      if (tier === null && word !== undefined) tier = tierOf(word);
    }

    // "case of 12", "box of 1,000"
    var ofRe = new RegExp('\\b' + CONTAINER + ' of (\\d{1,3}(?:,\\d{3})+|\\d{1,5})(?![\\d.])', 'g');
    while ((m = ofRe.exec(s))) {
      if (NESTED.test(s.slice(ofRe.lastIndex))) nested = true;
      else if (!measureFollows(s, ofRe.lastIndex)) add(num(m[1]), m.index, ofRe.lastIndex, m[0].split(' of ')[0]);
    }
    // "12 pack", "12-pack", "12pk", "100 ct", "50 pcs"
    var cntRe = /(^|[^a-z0-9.,\/×#])(\d{1,3}(?:,\d{3})+|\d{1,5})\s?-?\s?(packs?|pks?|count|ct|cnt|pcs|pc|pieces?|units?)(?![a-z])/g;
    while ((m = cntRe.exec(s))) add(num(m[2]), m.index + m[1].length, cntRe.lastIndex, m[3]);
    // "12/case", "12 per case", "100 per box"
    var perRe = /(^|[^a-z0-9.,\/×#])(\d{1,3}(?:,\d{3})+|\d{1,5})\s?(?:\/|per)\s?(case|cs|box|bx|pack|pk|bag|carton|ctn|sleeve)(?![a-z])/g;
    while ((m = perRe.exec(s))) add(num(m[2]), m.index + m[1].length, perRe.lastIndex, m[3]);
    // "case (12)", "case 12", "box 100" when no measure follows the number
    var afterRe = /\b(case|box|pack|pk|bag|carton|ctn)s?\s?\(?(\d{1,5})\)?(?![\d.,a-z])/g;
    while ((m = afterRe.exec(s))) { if (!measureFollows(s, afterRe.lastIndex, true)) add(num(m[2]), m.index, afterRe.lastIndex, m[1]); }
    // "dozen", "half dozen", "2 dozen"
    var dozRe = /(?:(\d{1,3}) )?(half[- ])?dozen\b/g;
    while ((m = dozRe.exec(s))) add(m[2] ? 6 : (m[1] ? num(m[1]) * 12 : 12), m.index, dozRe.lastIndex);

    var qty;
    if (nested || found.length > 1) return null;
    if (found.length === 1) qty = found[0];
    else if (/^(?:1 )?(?:each|ea\.?|single|singles|individual|sold individually|single unit|one unit)(?![a-z])/.test(s)) { qty = 1; tier = 0; }
    else return null;

    var chars = s.split('');
    spans.forEach(function (span) { for (var i = span[0]; i < span[1]; i++) chars[i] = ' '; });
    var rest = chars.join('').replace(FILLER, ' ').replace(FILLER, ' ').replace(/[^a-z0-9.%$'"]+/g, ' ').trim();
    return { qty: qty, rest: rest, tier: tier };
  }

  function parsePack(raw) { var info = packInfo(raw); return info ? info.qty : null; }

  function cents(value) {
    if (value === null || value === undefined || value === '') return NaN;
    var n = Number(String(value).replace(/[$,\s]/g, ''));
    return isFinite(n) ? Math.round(n * 100) : NaN;
  }

  function money(c) {
    var sign = c < 0 ? '-' : '';
    c = Math.abs(c);
    var whole = Math.floor(c / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return sign + '$' + whole + '.' + ('0' + (c % 100)).slice(-2);
  }

  function unitMoney(c, qty) {
    var each = c / qty / 100;
    return '$' + (each < 1 ? each.toFixed(3) : each.toFixed(2));
  }

  function pounds(grams) { return (grams / 453.59237).toFixed(2) + ' lb'; }

  function optionValues(variant) {
    return [variant.option1, variant.option2, variant.option3].map(function (v) {
      return v === null || v === undefined ? '' : String(v);
    });
  }

  /* Find the one option that states pack size. Returns {index, qty: {value: n}, worded} or null.
     worded is false when the sizes are bare numbers under a name such as Quantity. */
  function packAxis(product) {
    var variants = product.variants || [];
    var names = (product.options || []).map(function (o) { return (o && o.name) || ''; });
    var hits = [];
    for (var i = 0; i < 3; i++) {
      var qty = {};
      var distinct = [];
      variants.forEach(function (v) {
        var value = optionValues(v)[i];
        if (value && distinct.indexOf(value) < 0) distinct.push(value);
      });
      if (distinct.length < 2) continue;
      var numericName = PACK_NAME.test(names[i] || '');
      var parsed = 0, worded = false, rest = {}, tier = {};
      distinct.forEach(function (value) {
        var info = packInfo(value), n = info ? info.qty : null;
        if (n !== null) worded = true;
        else if (numericName && /^\d{1,5}$/.test(value.trim())) n = parseInt(value, 10);
        if (n !== null && n > 0) { qty[value] = n; rest[value] = info ? info.rest : ''; tier[value] = info ? info.tier : null; parsed++; }
      });
      var sizes = Object.keys(qty).map(function (k) { return qty[k]; });
      var different = sizes.filter(function (n, at) { return sizes.indexOf(n) === at; }).length;
      if (different >= 2 && parsed * 2 >= distinct.length) hits.push({ index: i, qty: qty, rest: rest, tier: tier, worded: worded });
    }
    return hits.length === 1 ? hits[0] : null;
  }

  var ORDER = ['same_price', 'costs_less', 'unit_price_up', 'same_weight', 'lighter', 'weight_missing', 'same_sku'];
  var KIND_LABEL = {
    same_price: 'Same price',
    costs_less: 'Bigger pack costs less',
    unit_price_up: 'Costs more per unit',
    same_weight: 'Same shipping weight',
    lighter: 'Lower shipping weight',
    weight_missing: 'No shipping weight',
    same_sku: 'Shared SKU'
  };

  function side(variant, label, qty, tier) {
    var price = cents(variant.price);
    if (price <= 1) price = NaN; // $0.00 and $0.01 are placeholders, not prices
    return {
      label: label, qty: qty, tier: tier === undefined ? null : tier, price: price,
      grams: typeof variant.grams === 'number' ? variant.grams : Number(variant.grams) || 0,
      sku: variant.sku ? String(variant.sku).trim() : '',
      ships: variant.requires_shipping !== false
    };
  }

  var REAL_GRAMS = 15;
  function closeWeight(a, b) { return a > 0 && b > 0 && Math.abs(a - b) <= b * 0.02; }
  function units(x) { return x.qty === 1 ? '1 unit' : x.qty + ' units'; }
  function named(rows) { return rows.map(function (r) { return r.label + ' (' + units(r) + ')'; }).join(', '); }

  /* rows: one product's packs in one size or colour, smallest first. worded: see packAxis. */
  function compareGroup(rows, worded) {
    var out = [];
    function add(kind, text, small, big) { out.push({ kind: kind, label: KIND_LABEL[kind], text: text, small: small, big: big }); }
    var first = rows[0], last = rows[rows.length - 1], at;

    var priced = rows.every(function (r) { return r.price > 0; });
    var onePrice = priced && rows.every(function (r) { return r.price === first.price; });
    if (onePrice) {
      if (worded) {
        add('same_price', rows.length === 2
          ? last.label + ' (' + units(last) + ') is priced the same as ' + first.label + ' (' + units(first) + '): both are ' + money(first.price) + '.'
          : 'All ' + rows.length + ' pack sizes are priced at ' + money(first.price) + ': ' + named(rows) + '.', first, last);
      }
    } else {
      for (at = 1; at < rows.length; at++) {
        var s = rows[at - 1], b = rows[at];
        if (!(s.price > 0) || isNaN(b.price) || b.price < 0) continue;
        if (!worded) { // bare quantities: prices may be per unit, so only a rising unit price is telling
          if (b.price > s.price && b.price / b.qty > (s.price / s.qty) * 1.01) add('unit_price_up', b.label + ' works out to ' + unitMoney(b.price, b.qty) + ' per unit. ' + s.label + ' works out to ' + unitMoney(s.price, s.qty) + ' per unit, so the bigger quantity costs more per unit.', s, b);
          continue;
        }
        // "Set of 4" beside "Case of 12" at about twelve times the price: the case holds twelve sets.
        if (s.qty > 1 && s.tier !== null && b.tier !== null && b.tier > s.tier && b.price / b.qty >= (s.price / s.qty) * s.qty * 0.6) continue;
        if (b.price === s.price) add('same_price', b.label + ' (' + units(b) + ') is priced the same as ' + s.label + ' (' + units(s) + '): both are ' + money(b.price) + '.', s, b);
        else if (b.price < s.price) add('costs_less', b.label + ' (' + units(b) + ') is priced below ' + s.label + ' (' + units(s) + '): ' + money(b.price) + ' against ' + money(s.price) + '.', s, b);
        else if (b.price / b.qty > (s.price / s.qty) * 1.01) add('unit_price_up', b.label + ' works out to ' + unitMoney(b.price, b.qty) + ' per unit. ' + s.label + ' works out to ' + unitMoney(s.price, s.qty) + ' per unit, so the bigger pack costs more per unit.', s, b);
      }
    }

    var shipped = rows.filter(function (r) { return r.ships; });
    if (shipped.length >= 2) {
      var w0 = shipped[0], wN = shipped[shipped.length - 1];
      var oneWeight = w0.grams >= REAL_GRAMS && shipped.every(function (r) { return closeWeight(r.grams, w0.grams); });
      if (oneWeight) {
        if (worded) {
          add('same_weight', shipped.length === 2
            ? wN.label + ' (' + units(wN) + ') lists the same shipping weight as ' + w0.label + ' (' + units(w0) + '): ' + pounds(w0.grams) + ' each.'
            : 'All ' + shipped.length + ' pack sizes list the same shipping weight, ' + pounds(w0.grams) + ': ' + named(shipped) + '.', w0, wN);
        }
      } else {
        for (at = 1; at < shipped.length; at++) {
          var ws = shipped[at - 1], wb = shipped[at];
          if (!(ws.grams >= REAL_GRAMS)) continue; // tiny weights are placeholders
          if (closeWeight(wb.grams, ws.grams)) add('same_weight', wb.label + ' (' + units(wb) + ') lists the same shipping weight as ' + ws.label + ' (' + units(ws) + '): ' + pounds(wb.grams) + ' each.', ws, wb);
          else if (wb.grams > 0 && wb.grams < ws.grams) add('lighter', wb.label + ' lists a lower shipping weight (' + pounds(wb.grams) + ') than ' + ws.label + ' (' + pounds(ws.grams) + ').', ws, wb);
          else if (!wb.grams) add('weight_missing', wb.label + ' has no shipping weight. ' + ws.label + ' lists ' + pounds(ws.grams) + '.', ws, wb);
        }
      }
    }

    if (worded) {
      var bySku = {};
      rows.forEach(function (r) { if (r.sku) (bySku[r.sku.toLowerCase()] = bySku[r.sku.toLowerCase()] || []).push(r); });
      Object.keys(bySku).forEach(function (key) {
        var same = bySku[key];
        if (same.length < 2) return;
        add('same_sku', (same.length === 2 ? same[1].label + ' and ' + same[0].label + ' share' : same.length + ' pack sizes share') + ' the SKU ' + same[0].sku + (same.length === 2 ? '.' : ': ' + named(same) + '.'), same[0], same[same.length - 1]);
      });
    }
    return out;
  }

  /* products: the array from a Shopify /products.json feed (or fromCsv).
     Returns items (one per product and size/colour, each with its issues) and setAside:
     kinds that show up on half or more of the store's multi-pack products, which is
     usually how the store is set up rather than a slip. */
  function analyze(products, domain) {
    var items = [];
    var stats = { products: 0, variants: 0, multiPack: 0, flagged: 0, issues: 0, byKind: {} };
    (products || []).forEach(function (product) {
      if (!product || !Array.isArray(product.variants)) return;
      stats.products++;
      stats.variants += product.variants.length;
      if (product.variants.length < 2) return;
      var axis = packAxis(product);
      if (!axis) return;
      var groups = {};
      product.variants.forEach(function (v) {
        if (v.available === false) return; // cannot be bought, so nothing to lose
        var values = optionValues(v);
        var label = values[axis.index];
        var qty = axis.qty[label];
        if (!qty) return;
        var rest = values.filter(function (value, at) { return at !== axis.index && value && value !== 'Default Title'; }).join(' / ');
        var key = rest + '\u0000' + axis.rest[label];
        if (!groups[key]) groups[key] = { shown: rest, rows: [] };
        groups[key].rows.push(side(v, label, qty, axis.tier[label]));
      });
      var compared = false;
      Object.keys(groups).forEach(function (key) {
        var rest = groups[key].shown;
        var rows = groups[key].rows.slice().sort(function (a, b) { return a.qty - b.qty; });
        var clash = rows.some(function (r, at) { return at > 0 && rows[at - 1].qty === r.qty; });
        if (clash) return;
        // "Box of 24" beside "Pack of 800": the bigger container has the smaller number, so the
        // two labels count different things. Leave both out.
        var odd = rows.map(function () { return false; });
        rows.forEach(function (small, i) {
          rows.forEach(function (big, j) {
            if (j > i && small.tier !== null && big.tier !== null && small.tier > big.tier) odd[i] = odd[j] = true;
          });
        });
        rows = rows.filter(function (r, at) { return !odd[at]; });
        if (rows.length < 2) return;
        compared = true;
        var issues = compareGroup(rows, axis.worded);
        if (!issues.length) return;
        items.push({
          product: product.title || product.handle || 'Untitled product',
          handle: product.handle || '',
          url: domain && product.handle ? 'https://' + domain + '/products/' + encodeURIComponent(product.handle) : '',
          variantGroup: rest, issues: issues
        });
      });
      if (compared) stats.multiPack++;
    });

    var setAside = [];
    if (stats.multiPack >= 5) {
      ORDER.forEach(function (kind) {
        var seen = {};
        items.forEach(function (it) { if (it.issues.some(function (i) { return i.kind === kind; })) seen[it.handle || it.product] = true; });
        var n = Object.keys(seen).length;
        if (n * 2 < stats.multiPack) return;
        var moved = [];
        items.forEach(function (it) {
          var hit = it.issues.filter(function (i) { return i.kind === kind; });
          if (!hit.length) return;
          moved.push({ product: it.product, handle: it.handle, url: it.url, variantGroup: it.variantGroup, issues: hit });
          it.issues = it.issues.filter(function (i) { return i.kind !== kind; });
        });
        setAside.push({ kind: kind, label: KIND_LABEL[kind], products: n, of: stats.multiPack, items: moved });
      });
      items = items.filter(function (it) { return it.issues.length; });
    }

    function rank(it) { return Math.min.apply(null, it.issues.map(function (i) { return ORDER.indexOf(i.kind); })); }
    items.sort(function (a, b) { return rank(a) - rank(b) || a.product.localeCompare(b.product); });
    items.forEach(function (it) {
      it.issues.sort(function (a, b) { return ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind); });
      it.issues.forEach(function (i) { stats.byKind[i.kind] = (stats.byKind[i.kind] || 0) + 1; stats.issues++; });
    });
    stats.flagged = items.length;
    return { stats: stats, items: items, setAside: setAside };
  }

  /* Accepts "store.com", "https://www.store.com/collections/all", "  Store.COM/ ". */
  function normalizeDomain(input) {
    if (typeof input !== 'string') return null;
    var s = input.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
    if (s.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(s)) return null;
    return s;
  }

  /* RFC 4180 reader: quoted fields, doubled quotes, line breaks inside quotes. */
  function parseCsv(text) {
    var rows = [], row = [], field = '', quoted = false, i = 0;
    text = String(text).replace(/^\uFEFF/, '');
    while (i < text.length) {
      var ch = text[i];
      if (quoted) {
        if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
        else field += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else field += ch;
      i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  /* Turn a Shopify admin product export (CSV) into the same shape as the public feed. */
  function fromCsv(text) {
    var rows = parseCsv(text);
    if (rows.length < 2) throw new Error('That file has no product rows.');
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    function col(name) { return head.indexOf(name); }
    var c = {
      handle: col('handle'), title: col('title'),
      n1: col('option1 name'), v1: col('option1 value'), n2: col('option2 name'), v2: col('option2 value'),
      n3: col('option3 name'), v3: col('option3 value'),
      sku: col('variant sku'), grams: col('variant grams'), price: col('variant price'),
      ships: col('variant requires shipping')
    };
    if (c.handle < 0 || c.v1 < 0 || c.price < 0) {
      throw new Error('This does not look like a Shopify product export. It needs the columns Handle, Option1 Value and Variant Price.');
    }
    var byHandle = {}, list = [];
    rows.slice(1).forEach(function (r) {
      var handle = (r[c.handle] || '').trim();
      if (!handle) return;
      var p = byHandle[handle];
      if (!p) { p = byHandle[handle] = { handle: handle, title: '', options: [{}, {}, {}], variants: [] }; list.push(p); }
      if (c.title >= 0 && r[c.title] && !p.title) p.title = r[c.title].trim();
      [c.n1, c.n2, c.n3].forEach(function (at, k) { if (at >= 0 && r[at] && !p.options[k].name) p.options[k].name = r[at].trim(); });
      var price = r[c.price];
      if (price === undefined || price === '') return; // image-only row
      p.variants.push({
        option1: r[c.v1] || null, option2: c.v2 >= 0 ? r[c.v2] || null : null, option3: c.v3 >= 0 ? r[c.v3] || null : null,
        price: price, sku: c.sku >= 0 ? r[c.sku] : '', grams: c.grams >= 0 ? Number(r[c.grams]) || 0 : 0,
        requires_shipping: c.ships >= 0 ? String(r[c.ships]).trim().toLowerCase() !== 'false' : true
      });
    });
    return list;
  }

  function toCsv(result, domain) {
    function q(v) { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    function price(c) { return isNaN(c) ? '' : (c / 100).toFixed(2); }
    var lines = [['store', 'product', 'product_url', 'variant_group', 'check', 'smaller_pack', 'smaller_units', 'smaller_price', 'bigger_pack', 'bigger_units', 'bigger_price', 'note', 'listed'].join(',')];
    function put(items, listed) {
      items.forEach(function (it) {
        it.issues.forEach(function (f) {
          lines.push([domain || '', it.product, it.url, it.variantGroup, f.label, f.small.label, f.small.qty, price(f.small.price),
            f.big.label, f.big.qty, price(f.big.price), f.text, listed].map(q).join(','));
        });
      });
    }
    put(result.items, 'to check');
    (result.setAside || []).forEach(function (group) { put(group.items, 'set aside: on ' + group.products + ' of ' + group.of + ' multi-pack products'); });
    return lines.join('\r\n') + '\r\n';
  }

  return {
    parsePack: parsePack, packInfo: packInfo, packAxis: packAxis, analyze: analyze, normalizeDomain: normalizeDomain,
    parseCsv: parseCsv, fromCsv: fromCsv, toCsv: toCsv, money: money, pounds: pounds, KIND_LABEL: KIND_LABEL
  };
});
