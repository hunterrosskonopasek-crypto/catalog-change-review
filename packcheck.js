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
      // These dimensions describe a single item's construction. Keep them in
      // the group key when another option specifies the quantity being sold.
      if (/^(?:step count|cable style)$/i.test(String(names[i] || '').trim().replace(/\s+/g, ' '))) continue;
      var qty = Object.create(null);
      var distinct = [];
      variants.forEach(function (v) {
        var value = optionValues(v)[i];
        if (value && distinct.indexOf(value) < 0) distinct.push(value);
      });
      if (distinct.length < 2) continue;
      var numericName = PACK_NAME.test(names[i] || '');
      var parsed = 0, worded = false, rest = Object.create(null), tier = Object.create(null);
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

  function exactPrice(value) {
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    var match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(value).trim());
    if (!match) return null;
    var amount = Number(match[1]) * 100 + Number(((match[2] || '') + '00').slice(0, 2));
    return amount > 1 ? amount : null;
  }

  var PRICE_KINDS = ['same_price', 'costs_less', 'unit_price_up'];
  var PRICE_STATUS = { persists: 'Still flagged', sensitive: 'Clears at reference', unclear: 'Needs evidence', none: 'No compare-at amount' };

  function priceScreen(issue) {
    var a = issue.small, b = issue.big;
    function result(status, reason) { return {status:status, reason:reason}; }
    if (issue.sides && issue.sides.length > 2) return result('unclear', 'More than two sizes share this price. Review all sizes together.');
    if (a.compareState === 'missing' || b.compareState === 'missing')
      return result('unclear', 'Compare-at data is missing for at least one option.');
    if (!a.reference || !b.reference)
      return result('unclear', 'Check the listed prices and any compare-at amounts. A compare-at amount must exceed the listed price.');
    if (!a.compareAt && !b.compareAt) return result('none', a.compareState === 'zero' || b.compareState === 'zero' ?
      'Neither option has a compare-at amount.' : 'Both compare-at amounts are blank.');
    // Products of cents, quantities and percentages can exceed Number.MAX_SAFE_INTEGER.
    var small = BigInt(a.reference), big = BigInt(b.reference);
    var left = big * BigInt(a.qty), right = small * BigInt(b.qty);
    if (a.qty > 1 && a.tier !== null && b.tier !== null && b.tier > a.tier &&
        left * BigInt(5) >= right * BigInt(a.qty) * BigInt(3))
      return result('unclear', 'The packs may count different units.');
    if (!issue.bareQuantity && big <= small)
      return result('persists', 'The larger pack still costs the same or less at reference prices.');
    if (left * BigInt(100) > right * BigInt(101))
      return result('persists', 'The larger quantity costs over 1% more per unit at reference prices.');
    return result('sensitive', 'The price warning clears at reference prices.');
  }

  // Compare-at fields are reference amounts only. Preserve every listed-price finding.
  function priceContext(report) {
    var out = {groups:[], products:0, sensitive:0, persists:0, unclear:0};
    var seen = new Set();
    report.items.forEach(function (item) {
      item.issues.forEach(function (issue) {
        if (!PRICE_KINDS.includes(issue.kind)) return;
        var check = priceScreen(issue);
        seen.add(item.handle || item.product);
        if (check.status !== 'none') out[check.status]++;
        out.groups.push({product:item.product, handle:item.handle, url:item.url, variantGroup:item.variantGroup,
          kind:issue.kind, sides:issue.sides || [issue.small,issue.big], small:issue.small, big:issue.big, status:check.status, reason:check.reason});
      });
    });
    out.products = seen.size;
    return out;
  }

  // One product may have many colours or sizes. All price warnings on that
  // product need to clear before we can group it with promotion-only leads.
  function productCounts(context) {
    var byProduct = new Map();
    context.groups.forEach(function(g){
      var key=g.handle||g.product;
      if(!byProduct.has(key))byProduct.set(key,new Set());
      byProduct.get(key).add(g.status);
    });
    var counts={total:byProduct.size, allClear:0, stillFlagged:0, unresolved:0};
    byProduct.forEach(function(states){
      if(states.size===1 && states.has('sensitive')) counts.allClear++;
      else if(states.has('persists')) counts.stillFlagged++;
      else counts.unresolved++;
    });
    return counts;
  }

  // Compare recognized English count statements only. Never substitute a
  // product-level number for a variant label. Keep this module standalone.
  var countGuard = (function () {

    const container = '(case|carton|pack|box|sleeve)';
    const number = '(\\d[\\d,]*\\d|\\d)';
    const units = '(?:pieces?|pcs?|units?|items?|ea(?:ch)?|count|ct)';
    const rules = [
      // family first
      [new RegExp('\\b' + container + '\\s+(?:of\\s+|(?:qty\\.?|quantity|count|size|contains)(?![a-z])\\s*[:=]?\\s*)' + number, 'gi'), 1],
      [new RegExp('\\b(?:' + units + '|quantity|qty\\.?)\\s*(?:/|per\\s+)\\s*' + container + '\\s*[:=]?\\s*' + number, 'gi'), 1],
      // number first
      [new RegExp('\\b' + number + '\\s*(?:' + units + '\\s*)?(?:/|per\\s+)\\s*' + container + '\\b', 'gi'), 2],
      [new RegExp('\\b' + number + '[ -]*(pack)\\b', 'gi'), 2]
    ];
    const measure = /^(?:\.\d+)?\s*-?\s*(?:["'″′”%×]|x\s*\d|(?:fl\.?\s*oz|oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|l|litres?|liters?|gal|qt|pt|cm|mm|m|in|inch(?:es)?|ft|feet|yd|mil|gauge|gsm|usd|dollars?|cents?)\b)/i;
    const other = /^\s*(?:cases?|cartons?|packs?|boxes|box|sleeves?|pallets?|rolls?|bags?|sets?|bundles?|dozen)\b/i;
    const identifier = /(?:\b(?:sku|model|item\s*(?:no\.?|number|#)|upc|price|cost|usd|save|off|pallet(?:\s+(?:of|qty|quantity))?)\s*[:=#-]?|[$£€#]|[\w]-|\d\s*[x-])\s*$/i;

    // Lightweight normalization for typical Shopify rich text. Keep table cells
    // together but separate rows and paragraphs to avoid joining unrelated values.
    function plain(raw) {
      return raw.replace(/<!--[\s\S]*?-->/g, '\n')
        .replace(/<(style|script|template|noscript)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '\n')
        .replace(/<\/?(?:p|div|li|tr|h[1-6])\b[^>]*>/gi, '\n')
        .replace(/<(?:"[^"]*"|'[^']*'|[^'">])*>/g, ' ')
        .replace(/&(?:nbsp|#160|#xa0);/gi, ' ').replace(/&(?:quot|#34);/gi, '"')
        .replace(/&(?:times|#215);/gi, '×').replace(/&(?:#44|comma);/gi, ',')
        .replace(/[\u2010-\u2015]/g, '-').replace(/[^\S\n]+/g, ' ');
    }

    function check(product, variant, pageCache) {
      const groups = new Map();
      function scan(obj, field, side) {
        if (!obj || typeof obj[field] !== 'string') return;
        for (const line of plain(obj[field]).split('\n')) {
          for (const [rule, index] of rules) {
            rule.lastIndex = 0;
            let m;
            while ((m = rule.exec(line))) {
              const family = m[index].toLowerCase(), raw = m[3 - index];
              const before = line.slice(0, m.index), after = line.slice(rule.lastIndex);
              if (/[.\/×]$/.test(before) || identifier.test(before) || /^\s*(?:\/|per\s+)\s*pallets?\b/i.test(after)) continue;
              if (index === 2 && (/\d[,.]\s*$/.test(before) || /^-\w/.test(after))) continue;
              if (index === 1 && (measure.test(after) || /^[a-z]/i.test(after) && !/^(?:ct|pcs?|units?)\b/i.test(after))) continue;
              const qty = Number(raw.replace(/,/g, ''));
              const uncertain = !/^[1-9]\d*$|^[1-9]\d{0,2}(?:,\d{3})+$/.test(raw) ||
                !Number.isSafeInteger(qty) || (index === 1 && (other.test(after) ||
                /^(?:\.\d|\s*(?:[-/+]|or\b|to\b|and\b|,)\s*\d|\s+\d)/i.test(after))) ||
                (index === 2 && /\d\s*(?:or|to|and|\/)\s*$/i.test(before));
              if (!groups.has(family)) groups.set(family, {family, variant: [], page: []});
              groups.get(family)[side].push({source: field, text: m[0], qty: uncertain ? null : qty});
            }
          }
        }
      }
      for (const field of ['title', 'option1', 'option2', 'option3']) scan(variant, field, 'variant');
      if (pageCache && pageCache.has(product)) {
        for (const {family, page} of pageCache.get(product)) {
          if (!groups.has(family)) groups.set(family, {family, variant: [], page: []});
          groups.get(family).page = page;
        }
      } else {
        for (const field of ['title', 'body_html', 'description', 'descriptionHtml', 'sold_as']) scan(product, field, 'page');
        if (pageCache) pageCache.set(product, Array.from(groups.values()).filter(g => g.page.length));
      }
      const families = Array.from(groups.values());
      for (const group of families) {
        const a = new Set(group.variant.map(e => e.qty)), b = new Set(group.page.map(e => e.qty));
        group.status = a.has(null) || b.has(null) || a.size > 1 || b.size > 1 ? 'ambiguous'
          : !a.size || !b.size ? 'insufficient'
          : b.has(group.variant[0].qty) ? 'match' : 'conflict';
      }
      // Page-only statements about a different family don't validate or
      // invalidate a variant. Two variant families require manual selection.
      const targets = families.filter(f => f.variant.length);
      const status = targets.some(f => f.status === 'conflict') ? 'conflict'
        : targets.length > 1 || families.some(f => f.status === 'ambiguous') ? 'ambiguous'
        : targets.length ? targets[0].status : 'insufficient';
      return {status, hold: status !== 'match', families};
    }
    return {check};
  })();

  function countReview(relevant, readCount) {
    var notes = [];
    relevant.forEach(function (row) {
      var group = readCount(row);
      if (!group) return;
      var note = 'The option reads “' + row.label + '”.';
      var fields = new Set(group.page.map(function (e) { return e.source; }));
      fields.forEach(function (source) {
        var entries = group.page.filter(function (e) { return e.source === source; });
        var counts = Array.from(new Set(entries.map(function (e) { return e.qty; })));
        var origin = source === 'sold_as' ? 'The selling unit field' : source === 'title' ? 'The product title' : 'Product text';
        note += ' ' + origin + (counts.indexOf(null) < 0 ?
          ' lists ' + counts.slice(0, 5).join(' / ') + (counts.length > 5 ? ' and more' : '') + ' per ' + group.family + '.' :
          ' gives an unclear ' + group.family + ' count.');
      });
      if (!fields.size) note += ' The option contains competing or unclear counts.';
      notes.push(note);
    });
    if (!notes.length) return;
    return {kind:'count_review', label:'Verify quantity',
      text:notes.join(' ') + ' Confirm the contents of each option before comparing prices.'};
  }

  // Bind the actual source variant, never a lookup by pack label or displayed price.
  var sources = new WeakMap();
  function side(variant, label, qty, tier) {
    var base = exactPrice(variant.price);
    var raw = variant.compare_at_price, comparison = exactPrice(raw);
    // Some stores write 0.00 instead of a blank when there is no compare-at price.
    var zero = raw === 0 || (typeof raw === 'string' && /^0+(?:\.0+)?$/.test(raw.trim()));
    var state = raw === undefined ? 'missing' :
      raw === null || (typeof raw === 'string' && !raw.trim()) ? 'blank' : zero ? 'zero' :
      base && comparison > base ? 'higher' : 'invalid';
    var price = cents(variant.price);
    if (price <= 1) price = NaN; // $0.00 and $0.01 are placeholders, not prices
    var result = {
      compareAt: comparison, compareState: state,
      reference: state === 'blank' || state === 'zero' ? base : state === 'higher' ? comparison : null,
      sourceRow: Number.isSafeInteger(variant.sourceRow) && variant.sourceRow >= 2 ? variant.sourceRow : 0,
      label: label, qty: qty, tier: tier === undefined ? null : tier, price: price,
      grams: typeof variant.grams === 'number' ? variant.grams : Number(variant.grams) || 0,
      sku: variant.sku ? String(variant.sku).trim() : '',
      ships: variant.requires_shipping !== false
    };
    sources.set(result,variant);
    return result;
  }

  // Basket examples are stricter than the issue detector. A CSV describes base
  // prices and may have no stock column. A public variant must be available.
  var filePrices = new WeakSet();
  var inactiveProducts = new WeakSet();
  var TIER = /\b(?:tiers?|breaks?|minimum|maximum|wholesale|subscription|subscribe|from|volume pricing|per[- ](?:item|unit|piece)|each price|price per|(?:buy|save) \d+)\b/i;
  function basketFamily(label) {
    // Require one complete count expression. Avoid interpreting nested
    // containers, discount qualifiers, bare quantities or measures as units.
    var name = label.trim().toLowerCase().replace(/\s+/g, ' ');
    var match = /^(?:\d{1,3}(?:,\d{3})+|\d{1,5})\s*-?\s*(packs?|pks?|count|ct|cnt|pcs?|pieces?|units?)$/.exec(name)
      || /^(?:\d{1,3}(?:,\d{3})+|\d{1,5})\s*(?:\/|per)\s*(case|cs|box|bx|pack|pk|bag|carton|ctn|sleeve)$/.exec(name)
      || /^(case|box|pack|pk|bag|carton|ctn|set|bundle|sleeve|tray|crate) (?:of )?(?:\d{1,3}(?:,\d{3})+|\d{1,5})$/.exec(name);
    if (!match) return null;
    var word = match[1];
    if (/^(?:packs?|pks?)$/.test(word)) return 'pack';
    if (/^(?:count|ct|cnt|pcs?|pieces?|units?)$/.test(word)) return 'units';
    return ({ cs: 'case', bx: 'box', ctn: 'carton' })[word] || word;
  }

  function basketEligible(v, row) {
    if (v.available !== true && !(v.available === undefined && filePrices.has(v))) return false;
    if (v.requires_selling_plan || (v.selling_plan_allocations || []).length ||
        (v.quantity_price_breaks || []).length || (v.price_breaks || []).length) return false;
    var rule = v.quantity_rule;
    if (rule && (rule.min !== 1 || rule.increment !== 1 || rule.max != null)) return false;
    // Parse the decimal directly. Never use an approximate or rounded input.
    if (typeof v.price !== 'number' && typeof v.price !== 'string') return false;
    var fields = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(v.price).trim());
    return !!fields && row.price > 1 &&
      row.price === Number(fields[1]) * 100 + Number(((fields[2] || '') + '00').slice(0, 2));
  }

  function addBasket(issue) {
    if (issue.kind !== 'same_price' && issue.kind !== 'costs_less' && issue.kind !== 'unit_price_up') return;
    var small = issue.small, big = issue.big;
    var a = small.qty, b = big.qty;
    while (b) { var remainder = a % b; a = b; b = remainder; }
    var smallCount = big.qty / a, bigCount = small.qty / a;
    var units = small.qty * smallCount;
    // Bound the example at one million units, 10,000 packs per side and
    // $1 million per total. Even the intermediate products stay safe integers.
    if (units > 1000000 || smallCount > 10000 || small.price > 100000000 || big.price > 100000000) return;
    var smallTotal = small.price * smallCount, bigTotal = big.price * bigCount;
    if (smallTotal > 100000000 || bigTotal > 100000000) return;
    issue.basket = { units: units, smallCount: smallCount, bigCount: bigCount,
      smallTotal: smallTotal, bigTotal: bigTotal };
  }

  var REAL_GRAMS = 15;
  function closeWeight(a, b) { return a > 0 && b > 0 && Math.abs(a - b) <= b * 0.02; }
  function units(x) { return x.qty === 1 ? '1 unit' : x.qty + ' units'; }
  function named(rows) { return rows.map(function (r) { return r.label + ' (' + units(r) + ')'; }).join(', '); }

  /* rows: one product's packs in one size or colour, smallest first. worded: see packAxis. */
  function compareGroup(rows, worded) {
    var out = [];
    function add(kind, text, small, big) {
      var issue = { kind: kind, label: KIND_LABEL[kind], text: text, small: small, big: big };
      if (!worded) issue.bareQuantity = true;
      if (kind === 'same_price' && onePrice && rows.length > 2) issue.sides = rows;
      out.push(issue);
    }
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
      var bySku = Object.create(null);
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
    var items = [], held = [], pageCache = new WeakMap(), variants = new WeakMap(), checks = new WeakMap();
    var stats = { products: 0, variants: 0, multiPack: 0, flagged: 0, issues: 0, byKind: {} };
    (products || []).forEach(function (product) {
      if (!product || !Array.isArray(product.variants)) return;
      stats.products++;
      stats.variants += product.variants.length;
      if (product.variants.length < 2) return;
      var axis = packAxis(product);
      if (!axis) return;
      var groups = {};
      var fixedPrices = axis.worded && !inactiveProducts.has(product) && !product.requires_selling_plan && !product.quantity_price_breaks_configured &&
        !(product.selling_plan_groups || []).length &&
        !(product.options || []).some(function (o) { return o && TIER.test(o.name); });
      product.variants.forEach(function (v) {
        if (v.available === false) return; // cannot be bought, so nothing to lose
        var values = optionValues(v);
        var label = values[axis.index];
        var qty = axis.qty[label];
        if (!qty) return;
        var rest = values.filter(function (value, at) { return at !== axis.index && value && value !== 'Default Title'; }).join(' / ');
        var key = JSON.stringify([values.filter(function (_, at) { return at !== axis.index; }),axis.rest[label]]);
        if (!groups[key]) groups[key] = { shown: rest, rows: [], eligible: fixedPrices && !TIER.test(rest) };
        var group = groups[key];
        var row = side(v, label, qty, axis.tier[label]);
        if (group.eligible) {
          var family = basketFamily(label);
          group.eligible = !!family && (!group.family || family === group.family) &&
            !values.some(function (value, i) { return i !== axis.index && packInfo(value); }) &&
            basketEligible(v, row);
          group.family = family;
        }
        variants.set(row, v);
        group.rows.push(row);
      });
      function readCount(row) {
        if (!checks.has(row)) {
          var evidence = countGuard.check(product, variants.get(row), pageCache);
          checks.set(row, evidence.families.find(function (g) {
            return g.variant.length && (g.status === 'conflict' || g.status === 'ambiguous');
          }));
        }
        return checks.get(row);
      }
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
        var item = {
          product: product.title || product.handle || 'Untitled product',
          handle: product.handle || '',
          url: domain && product.handle ? 'https://' + domain + '/products/' + encodeURIComponent(product.handle) : '',
          variantGroup: rest, issues: []
        };
        var pending = [], covered = new Set();
        issues.forEach(function (f) {
          var relevant = f.sides || [f.small, f.big];
          var review = ['same_price','costs_less','unit_price_up'].includes(f.kind) && countReview(relevant, readCount);
          if (!review) { item.issues.push(f); return; }
          relevant.forEach(function (r) { covered.add(r); });
          pending.push(Object.assign({small:f.small, big:f.big}, review));
        });
        // If both labels lose a zero the ratio stays the same. Check for a
        // direct contradiction even when the prices themselves look normal.
        rows.forEach(function (row, at) {
          if (covered.has(row)) return;
          var group = readCount(row);
          if (!group || !group.page.length) return;
          var different = group.page.some(function (e) { return e.qty && e.qty !== row.qty; });
          var same = group.page.some(function (e) { return e.qty === row.qty; });
          var sources = new Set(group.page.map(function (e) { return e.source; }));
          if (!different || (same && sources.size < 2)) return;
          var pair = at ? [rows[at-1], row] : [row, rows[1]];
          var review = countReview(pair, readCount);
          pending.push(Object.assign({small:pair[0], big:pair[1]}, review));
          pair.forEach(function (r) { covered.add(r); });
        });
        if (pending.length) held.push(Object.assign({}, item, {issues:pending}));
        if (!item.issues.length) return;
        if (groups[key].eligible) item.issues.forEach(addBasket);
        items.push(item);
      });
      if (compared) stats.multiPack++;
    });

    var setAside = [];
    if (stats.multiPack >= 5) {
      ORDER.forEach(function (kind) {
        var seen = Object.create(null);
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
    stats.flagged = new Set(items.map(function (it) { return it.handle || it.product; })).size;
    var holds = held.length ? [{
      kind:'count_review', items:held, label:'Verify pack counts',
      reason:'Match the option to the product description or supplier record. A description can cover several sizes.',
      products:new Set(held.map(function (it) { return it.handle || it.product; })).size,
      count:held.reduce(function (n, it) { return n + it.issues.length; }, 0)
    }] : [];
    return { stats: stats, items: items, setAside: setAside, holds: holds };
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
    var rows = [], row = [], field = '', quoted = false, closed = false, i = 0;
    text = String(text).replace(/^\uFEFF/, '');
    while (i < text.length) {
      var ch = text[i];
      if (closed && ch !== ',' && ch !== '\r' && ch !== '\n') throw new Error('Extra text after a quoted CSV field.');
      if (quoted) {
        if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else { quoted = false; closed = true; } }
        else field += ch;
      } else if (ch === '"') {
        if (field) throw new Error('Unexpected quote inside a CSV field.');
        quoted = true;
      }
      else if (ch === ',') { closed = false; row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        closed = false; row.push(field); field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else field += ch;
      i++;
    }
    if (quoted) throw new Error('The CSV ends inside a quoted field. Export it again.');
    if (field !== '' || row.length || closed) { row.push(field); rows.push(row); }
    return rows;
  }

  /* Turn a Shopify admin product export (CSV) into the same shape as the public feed. */
  function fromCsv(text) {
    var rows = parseCsv(text);
    if (rows.length < 2) throw new Error('That file has no product rows.');
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    function col(name) {
      var aliases = {
        'body (html)': 'description',
        'variant compare at price': 'compare-at price', 'handle': 'url handle', 'variant grams': 'weight value (grams)',
        'variant sku': 'sku', 'variant price': 'price', 'variant requires shipping': 'requires shipping'
      };
      var matches = [];
      head.forEach(function (label, i) {
        if (label === name || label === aliases[name]) matches.push(i);
      });
      if (matches.length > 1) throw new Error('Keep only one column for ' + name + '.');
      return matches.length ? matches[0] : -1;
    }
    var bodyColumn = col('body (html)');
    var soldFields = [];
    head.forEach(function (key, i) {
      if (/^sold (?:as|per)$|^sold as \(product\.metafields\.custom\.sold_as\)$|^metafield: custom\.sold_as(?: \[single_line_text_field\])?$/.test(key)) soldFields.push(i);
    });
    if (soldFields.length > 1) throw new Error('Keep only one Sold as column.');
    var c = {
      handle: col('handle'), title: col('title'),
      n1: col('option1 name'), v1: col('option1 value'), n2: col('option2 name'), v2: col('option2 value'),
      n3: col('option3 name'), v3: col('option3 value'),
      sku: col('variant sku'), grams: col('variant grams'), price: col('variant price'),
      ships: col('variant requires shipping')
    };
    if (c.handle < 0 || c.v1 < 0 || c.price < 0) {
      throw new Error('This does not look like a Shopify product export. Include Handle or URL handle, Option1 value, and Variant Price or Price.');
    }
    // Optional status fields constrain examples only. Keep existing CSV
    // findings and export columns unchanged.
    var compareColumn = col('variant compare at price');
    var statusFields = [];
    head.forEach(function (key, i) {
      if (/^(?:status|published|(?:variant )?available)$/.test(key)) statusFields.push(i);
    });
    var byHandle = Object.create(null), list = [];
    for (var level = 1; level <= 3; level++) {
      if (c['n' + level] >= 0 && c['v' + level] < 0) throw new Error('Add Option' + level + ' value to keep variants separate.');
    }
    rows.slice(1).forEach(function (r, ri) {
      if (!r.some(function (v) { return v.trim(); })) return;
      var line = 'CSV record ' + (ri + 2) + ' ';
      if (r.length !== head.length) throw new Error(line + 'has a different number of columns from the header.');
      var handle = r[c.handle].trim();
      var price = r[c.price].trim();
      var variant = [c.v1,c.v2,c.v3,c.price,c.sku,c.grams,c.ships].some(function (i) { return i >= 0 && r[i].trim(); });
      if (!handle && variant) throw new Error(line + 'needs a handle.');
      if (!handle) return;
      var p = byHandle[handle];
      if (!p) { p = byHandle[handle] = { handle: handle, title: '', options: [{}, {}, {}], variants: [], variantKeys: new Set() }; list.push(p); }
      // Shopify can put product-level status only on the first row.
      if (!p.variants.length && statusFields.some(function (i) {
        var value = r[i].trim().toLowerCase();
        return value && ((head[i] === 'status' && value !== 'active') || (head[i] === 'published' && value !== 'true'));
      })) inactiveProducts.add(p);
      if (c.title >= 0 && r[c.title] && !p.title) p.title = r[c.title].trim();
      if (soldFields.length && r[soldFields[0]].trim()) {
        var sold = r[soldFields[0]].trim();
        if (p.sold_as && sold !== p.sold_as) throw new Error(line + 'changes the product selling unit. Use a single product-level Sold as value.');
        p.sold_as = sold;
      }
      if (bodyColumn >= 0 && r[bodyColumn] && !p.body_html) p.body_html = r[bodyColumn];
      [c.n1, c.n2, c.n3].forEach(function (at, k) {
        if (at < 0 || !r[at].trim()) return;
        if (p.options[k].name && p.options[k].name !== r[at].trim()) throw new Error(line + 'changes an option name inside one product.');
        p.options[k].name = r[at].trim();
      });
      if (!variant) return; // image-only row
      if (!r[c.v1].trim()) throw new Error(line + 'needs its first option value.');
      if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(price)) throw new Error(line + 'needs a plain price with up to two decimal places.');
      if (c.grams >= 0 && r[c.grams].trim() && !/^\d{1,10}(?:\.\d{1,6})?$/.test(r[c.grams].trim())) throw new Error(line + 'needs a non-negative weight in grams.');
      if (c.ships >= 0 && r[c.ships].trim() && !/^(true|false)$/i.test(r[c.ships].trim())) throw new Error(line + 'needs TRUE or FALSE in the shipping column.');
      var key = JSON.stringify([r[c.v1],r[c.v2] || '',r[c.v3] || '']);
      if (p.variantKeys.has(key)) throw new Error(line + 'repeats a handle and option combination. Use one row per variant.');
      p.variantKeys.add(key);
      p.variants.push({
        option1: r[c.v1] || null, option2: c.v2 >= 0 ? r[c.v2] || null : null, option3: c.v3 >= 0 ? r[c.v3] || null : null,
        sourceRow: ri + 2, weightText: c.grams >= 0 ? r[c.grams].trim() : '',
        shipText: c.ships >= 0 ? r[c.ships].trim().toLowerCase() : '',
        price: price, sku: c.sku >= 0 ? r[c.sku] : '', grams: c.grams >= 0 ? Number(r[c.grams]) || 0 : 0,
        requires_shipping: c.ships >= 0 ? String(r[c.ships]).trim().toLowerCase() !== 'false' : true
      });
      if (compareColumn >= 0) p.variants[p.variants.length - 1].compare_at_price = r[compareColumn].trim();
      if (statusFields.every(function (i) {
        var status = r[i].trim().toLowerCase();
        return !status || status === (head[i] === 'status' ? 'active' : 'true');
      })) filePrices.add(p.variants[p.variants.length - 1]);
    });
    list = list.filter(function (p) { delete p.variantKeys; return p.variants.length; });
    if (!list.length) throw new Error('No priced variants in this export.');
    Object.defineProperty(list, 'columns', {value:Object.keys(c).filter(function (k) { return c[k] >= 0 && k !== 'title'; })});
    Object.defineProperty(list, 'hasCompareAt', {value:compareColumn >= 0});
    return list;
  }

  // Match by handle and named options. A SKU or a reference price can change.
  // Don't turn an omitted optional column into a list of deleted prices.
  function compareExports(before, after) {
    if (!before.columns || !after.columns || JSON.stringify(before.columns) !== JSON.stringify(after.columns)) {
      throw new Error('Export the same columns for both files. Include the same option, SKU and shipping fields.');
    }
    var fields = ['Price'];
    var coverage = before.hasCompareAt ? (after.hasCompareAt ? 'both' : 'original') :
      (after.hasCompareAt ? 'revised' : 'neither');
    if (coverage === 'both') fields.push('Compare-at price');
    function compareAt(v) {
      var raw = v.compare_at_price || '';
      // Keep blanks, explicit zero and malformed source values distinct.
      return /^\d{1,10}(?:\.\d{1,2})?$/.test(raw) ? (cents(raw) / 100).toFixed(2) : raw;
    }
    if (before.columns.includes('sku')) fields.push('SKU');
    if (before.columns.includes('grams')) fields.push('Grams');
    if (before.columns.includes('ships')) fields.push('Requires shipping');
    function index(products) {
      var found = new Map();
      products.forEach(function (p) {
        p.variants.forEach(function (v) {
          var opts = optionValues(v).map(function (value, i) {
            return [p.options[i].name || '', value];
          });
          var id = JSON.stringify([p.handle, opts]);
          if (found.has(id)) throw new Error('A variant appears twice in an export. Check handles and options.');
          found.set(id, {
            handle:p.handle, opts:opts, row:v.sourceRow,
            'Compare-at price':compareAt(v),
            Price: (cents(v.price) / 100).toFixed(2), SKU:v.sku || '',
            Grams:v.weightText === '' ? '' : String(Number(v.weightText)),
            'Requires shipping':v.shipText
          });
        });
      });
      return found;
    }
    var left=index(before), right=index(after), changes=[];
    var counts={edited:0, earlier:0, later:0, same:0};
    function change(state, from, to, field) {
      var item=from || to;
      changes.push({state:state, handle:item.handle, opts:item.opts, field:field,
        oldRow:from ? from.row : '', newRow:to ? to.row : '',
        from:from && field ? from[field] : '', to:to && field ? to[field] : ''});
    }
    left.forEach(function (old, id) {
      var revised=right.get(id);
      if (!revised) { counts.earlier++; change('Original only',old,null,''); return; }
      var edited=false;
      fields.forEach(function (field) {
        if (old[field] !== revised[field]) { change('Edited',old,revised,field); edited=true; }
      });
      if (edited) counts.edited++;
      else counts.same++;
    });
    right.forEach(function (next,id) {
      if (!left.has(id)) { counts.later++; change('Revised only',null,next,''); }
    });
    return {fields:fields,counts:counts,changes:changes,compareAtCoverage:coverage,
      compareAtEdits:changes.filter(function(row){return row.field==='Compare-at price';}).length};
  }

  // Compare the set of base prices for each handle, without pairing variants.
  // A handle differs iff its set is smaller than the union for this SKU.
  function crossSku(products) {
    var index = new Map(), groups = [], skipped = 0;
    if (Array.isArray(products)) products.forEach(function (product) {
      if (!product || !Array.isArray(product.variants)) return;
      var handle = typeof product.handle === 'string' ? product.handle.trim() : '';
      var title = typeof product.title === 'string' ? product.title : '';
      product.variants.forEach(function (v) {
        var sku = v && v.sku;
        var amount = v && (typeof v.price === 'string' || typeof v.price === 'number') &&
          /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(v.price).trim());
        var price = amount && Number(amount[1]) * 100 + Number(((amount[2] || '') + '00').slice(0, 2));
        if (!handle || typeof sku !== 'string' || !sku.trim() || !(price > 1)) {
          skipped++;
          return;
        }
        var group = index.get(sku);
        if (!group) {
          group = { handles: new Map(), prices: new Set(), rows: [] };
          index.set(sku, group);
        }
        if (!group.handles.has(handle)) group.handles.set(handle, new Set());
        group.handles.get(handle).add(price);
        group.prices.add(price);
        var options = [v.option1, v.option2, v.option3].filter(function (value) {
          return (typeof value === 'string' && value !== '') || Number.isFinite(value);
        }).join(' / ');
        group.rows.push({ handle: handle, title: title, options: options, price: price,
          sourceRow: Number.isSafeInteger(v.sourceRow) && v.sourceRow >= 2 ? v.sourceRow : 0,
          available: typeof v.available === 'boolean' ? v.available : null });
      });
    });
    index.forEach(function (group, sku) {
      if (group.handles.size < 2 || group.prices.size < 2) return;
      var differs = false;
      group.handles.forEach(function (prices) {
        if (prices.size < group.prices.size) differs = true;
      });
      if (differs) groups.push({ sku: sku, prices: group.prices.size, rows: group.rows });
    });
    return { groups: groups, skipped: skipped };
  }

  function reportCell(value) {
    // Also guard against hidden controls and full-width formula prefixes.
    if (typeof value === 'string' && /^[\s\x00-\x1f\u200b-\u200f]*[=+@＝＋＠－-]/.test(value)) value = "'" + value;
    return csvCell(value);
  }

  function priceContextCsv(context) {
    var lines = ['\uFEFFIssue,Handle,Product,Variant group,Pack label,Quantity,Listed price,Compare-at price,Compare-at state,Reference price,SKU,Source CSV record,Status,Reason,Listed warning'];
    function amount(c) { return Number.isSafeInteger(c) ? (c / 100).toFixed(2) : ''; }
    context.groups.forEach(function (group, i) {
      group.sides.forEach(function (row) {
        lines.push([i + 1, group.handle, group.product, group.variantGroup, row.label, row.qty,
          amount(row.price), amount(row.compareAt), row.compareState, amount(row.reference), row.sku,
          row.sourceRow || '', group.status, group.reason, KIND_LABEL[group.kind]].map(reportCell).join(','));
      });
    });
    return lines.join('\r\n') + '\r\n';
  }

  function crossSkuCsv(report) {
    var lines = ['\uFEFFSKU,Distinct base prices,Handle,Product title,Options,Base price,Source CSV record,Reported available'];
    report.groups.forEach(function (group) {
      group.rows.forEach(function (row) {
        lines.push([group.sku, group.prices, row.handle, row.title, row.options, (row.price / 100).toFixed(2),
          row.sourceRow || '', row.available == null ? '' : row.available].map(reportCell).join(','));
      });
    });
    return lines.join('\r\n') + '\r\n';
  }

  function changeCsv(report) {
    var columns=['Status','Handle','Option1 name','Option1 value','Option2 name','Option2 value',
      'Option3 name','Option3 value','Original record','Revised record','Field','Original value','Revised value'];
    var lines=[columns.join(',')];
    report.changes.forEach(function (edit) {
      var cells=[edit.state,edit.handle].concat(edit.opts[0],edit.opts[1],edit.opts[2],
        [edit.oldRow,edit.newRow,edit.field,edit.from,edit.to]);
      lines.push(cells.map(reportCell).join(','));
    });
    return lines.join('\r\n')+'\r\n';
  }

  function csvCell(v) {
    v = v == null ? '' : String(v);
    if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(v)) v = "'" + v;
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  // includeReference adds the compare-at outcome for the web download. Automated
  // reports leave it off and keep their original columns.
  function snapshot(products, time, kind) {
    if (!['public feed','partial feed','CSV','example'].includes(kind) ||
        !Number.isFinite(Date.parse(time)) || new Date(time).toISOString() !== time) throw Error('Check source and read time.');
    var skus = new Map(), ids = new Map(), evidence = new WeakMap();
    function id(v) {
      if (typeof v === 'number') return Number.isSafeInteger(v) && v > 0 ? String(v) : '';
      return typeof v === 'string' && /^[1-9]\d{0,23}$/.test(v) ? v : '';
    }
    function track(group,key) { if(key) group.set(key,(group.get(key)||0)+1); }
    (products||[]).forEach(function(p) {
      if(!p || !Array.isArray(p.variants)) return;
      p.variants.forEach(function(v) {
        if(!v || typeof v !== 'object') return;
        var sku=typeof v.sku==='string' ? v.sku : '';
        var vid=kind.endsWith('feed') ? id(v.id) : '';
        track(skus,sku.trim()); track(ids,vid);
        evidence.set(v,{sku:sku,vid:vid});
      });
    });
    function read(row) {
      var ref=evidence.get(sources.get(row));
      if(!ref)return ['','unlinked','','unlinked'];
      var sku=ref.sku, vid=ref.vid;
      var status=!sku.trim()?'missing':sku.trim()!==sku||/[\x00-\x1f\x7f\u200b-\u200f]/.test(sku)?'check spacing':
        skus.get(sku)>1?'repeated in input':'once in input';
      return [sku,status,vid,!vid?'unavailable':ids.get(vid)>1?'repeated in input':'once in input'];
    }
    return {read:read,time:time,kind:kind};
  }

  function toCsv(result, domain, includeExamples, includeReference, capture) {
    var q = includeReference === true ? reportCell : csvCell;
    function price(c) { return isNaN(c) ? '' : (c / 100).toFixed(2); }
    function reference(side) { return side.reference ? price(side.reference) : ''; }
    var columns = ['store', 'product', 'product_url', 'variant_group', 'check', 'smaller_pack', 'smaller_units', 'smaller_price', 'bigger_pack', 'bigger_units', 'bigger_price', 'note', 'listed'];
    if (includeReference === true) columns.push('smaller_reference_price', 'bigger_reference_price', 'at_reference_prices', 'reference_note');
    if (capture && includeReference===true) columns.push('smaller_sku','smaller_sku_check','smaller_variant_id','smaller_variant_id_check',
      'bigger_sku','bigger_sku_check','bigger_variant_id','bigger_variant_id_check','source_kind','read_utc');
    var lines = [columns.join(',')];
    function put(items, listed) {
      items.forEach(function (it) {
        it.issues.forEach(function (f) {
          var b = includeExamples === true && f.basket;
          var example = !b ? '' : ' For ' + b.units + ' units at listed pack prices, ' +
            b.smallCount + ' x ' + f.small.qty + ' total ' + money(b.smallTotal) + ' and ' +
            b.bigCount + ' x ' + f.big.qty + ' total ' + money(b.bigTotal) +
            '. Check contents and cart rules.';
          var screen = includeReference === true && PRICE_KINDS.includes(f.kind) ? priceScreen(f) : null;
          var state = screen && screen.status === 'sensitive' && listed === 'to check' ? 'clears at reference prices' : listed;
          var cells = [domain || '', it.product, it.url, it.variantGroup, f.label, f.small.label, f.small.qty, price(f.small.price),
            f.big.label, f.big.qty, price(f.big.price), f.text + example, state];
          if (includeReference === true) cells = cells.concat(screen ?
            [reference(f.small), reference(f.big), PRICE_STATUS[screen.status], screen.reason] : ['', '', '', '']);
          if(capture && includeReference===true)
            cells=cells.concat(capture.read(f.small),capture.read(f.big),capture.kind,capture.time);
          lines.push(cells.map(q).join(','));
        });
      });
    }
    put(result.items, 'to check');
    (result.holds || []).forEach(function (g) { put(g.items, 'hold: ' + g.label); });
    (result.setAside || []).forEach(function (group) { put(group.items, 'set aside: on ' + group.products + ' of ' + group.of + ' multi-pack products'); });
    return lines.join('\r\n') + '\r\n';
  }

  return {
    snapshot: snapshot, countGuard: countGuard, parsePack: parsePack, packInfo: packInfo, packAxis: packAxis, analyze: analyze, normalizeDomain: normalizeDomain,
    priceScreen: priceScreen, PRICE_KINDS: PRICE_KINDS, PRICE_STATUS: PRICE_STATUS, priceContext: priceContext, priceContextCsv: priceContextCsv, productCounts: productCounts,
    crossSku: crossSku, crossSkuCsv: crossSkuCsv,
    compareExports: compareExports, changeCsv: changeCsv, parseCsv: parseCsv, fromCsv: fromCsv, toCsv: toCsv, money: money, pounds: pounds, KIND_LABEL: KIND_LABEL
  };
});
