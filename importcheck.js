/* Import check: compares an old system's export with the new system's export, record by record.
   No network access. Works in a browser (window.ImportCheck) and in Node (require).
   Text comparison based on hwc-migration-verify 1.3.2. The browser requires rectangular input and unambiguous ID pairs. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ImportCheck = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var BLANKS = { '': 1, 'null': 1, 'none': 1, 'n/a': 1, '-': 1, '--': 1, '#n/a': 1 };
  var RECORD = '(record)';

  function text(v) { return v == null ? '' : String(v).trim(); }
  function isBlank(v) { return Object.prototype.hasOwnProperty.call(BLANKS, text(v).toLowerCase()); }
  function norm(v) { return text(v).replace(/\s+/g, ' ').toLowerCase(); }

  /* ---------- reading ---------- */
  function delimiter(s) {
    var counts = { ',': 0, '\t': 0, ';': 0, '|': 0 }, quoted = false;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === '"') quoted = !quoted;
      else if (!quoted && (c === '\n' || c === '\r')) { if (i) break; }
      else if (!quoted && c in counts) counts[c]++;
    }
    return Object.keys(counts).reduce(function (a, b) { return counts[b] > counts[a] ? b : a; }, ',');
  }
  function parse(input) {
    var s = String(input).replace(/^\uFEFF/, ''), d = delimiter(s), rows = [], row = [], cell = '', q = false, i = 0;
    function endRow() { row.push(cell); cell = ''; rows.push(row); row = []; }
    for (; i < s.length; i++) {
      var c = s[i];
      if (q) {
        if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"' && cell === '') q = true;
      else if (c === d) { row.push(cell); cell = ''; }
      else if (c === '\n') endRow();
      else if (c === '\r') { if (s[i + 1] === '\n') i++; endRow(); }
      else cell += c;
    }
    if (q) throw new Error('A quoted cell in this file never closes. Export it again as CSV.');
    if (cell !== '' || row.length) endRow();
    while (rows.length && rows[0].every(function (x) { return !text(x); })) rows.shift();
    if (rows.length < 2) throw new Error('This file needs a header row and at least one record.');
    var seen = {}, headers = rows[0].map(function (h, n) {
      h = text(h).replace(/\s+/g, ' ') || 'Column ' + (n + 1);
      var base = h, k = 2;
      while (seen['$' + h]) h = base + ' (' + k++ + ')';
      seen['$' + h] = 1;
      return h;
    });
    var records = [];
    rows.slice(1).forEach(function (r, n) {
      if (r.every(function (x) { return !text(x); })) return;
      if (r.length !== headers.length) {
        throw new Error('Record ' + (n + 2) + ' has ' + r.length + (r.length === 1 ? ' field' : ' fields') + '. The header has ' + headers.length +
          '. Check the separator, quotes and any missing cells, then select the export again.');
      }
      records.push({ cells: r, row: n + 2 });
    });
    if (!records.length) throw new Error('This file has a header row and no records.');
    return { headers: headers, records: records };
  }

  /* ---------- values ---------- */
  // A number as sign, digits and power of ten, so 0.10 equals .1 and long numbers keep every digit.
  function number(v) {
    var s = text(v).replace(/[$ ]/g, ''), neg = /^\(.*\)$/.test(s), pct;
    if (neg) s = s.slice(1, -1);
    pct = /%$/.test(s);
    if (pct) s = s.slice(0, -1);
    if (s.indexOf(',') >= 0) {
      if (!/^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) return null;
      s = s.replace(/,/g, '');
    }
    var m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s);
    if (!m || !(m[2] || m[3])) return null;
    var digits = ((m[2] || '') + (m[3] || '')).replace(/^0+/, ''), power = -(m[3] || '').length - (pct ? 2 : 0);
    if ((m[3] || '').replace(/0+$/, '') && digits.replace(/0+$/, '').length > 15) {
      digits = Number(digits.slice(0, 15) + '.' + digits.slice(15)).toFixed(0) + new Array(digits.length - 14).join('0');
      var noisy = true;
    }
    var cut = digits.length - digits.replace(/0+$/, '').length;
    digits = digits.slice(0, digits.length - cut); power += cut;
    if (!digits) return { key: '0', noisy: false };
    if (m[1] === '-') neg = !neg;
    return { key: (neg ? '-' : '') + digits + 'e' + power, noisy: !!noisy };
  }
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  function year(y) {
    if (y.length === 4) return +y;
    var n = +y + (+y < 69 ? 2000 : 1900), latest = new Date().getFullYear() + 10;
    return n > latest ? n - 100 : n <= latest - 100 ? n + 100 : n;
  }
  function date(v) {
    var s = text(v).replace(/Z$/, ''), m, y, mo, d, t = '';
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}:\d{1,2}:\d{1,2}(?:\.\d{1,6})?))?$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; t = m[4]; }
    else if ((m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?: (\d{1,2}:\d{1,2}(?::\d{1,2})?)( [AP]M)?)?$/i.exec(s))) { mo = +m[1]; d = +m[2]; y = year(m[3]); t = (m[4] || '') + (m[5] || ''); }
    else if ((m = /^(\d{1,2})-([a-z]{3})-(\d{4}|\d{2})(?: (\d{1,2}\.\d{1,2}\.\d{1,2})\.\d{1,6}( [AP]M))?$/i.exec(s))) { d = +m[1]; mo = MONTHS[m[2].toLowerCase()]; y = year(m[3]); t = m[4] ? m[4].replace(/\./g, ':') + m[5] : ''; }
    else if ((m = /^([a-z]+) (\d{1,2}), (\d{4})$/i.exec(s))) { var w = m[1].toLowerCase(); mo = MONTHS[w] || FULL.indexOf(w) + 1; d = +m[2]; y = +m[3]; }
    else return null;
    if (!mo || mo > 12 || d < 1 || !y || d > new Date(Date.UTC(2000 + y % 400, mo, 0)).getUTCDate()) return null;
    var clock = 0;
    if (t) {
      var p = /^(\d+):(\d+)(?::([\d.]+))?(?: ([AP])M)?$/i.exec(t), h = +p[1];
      if (p[4]) { if (h < 1 || h > 12) return null; h = h % 12 + (/p/i.test(p[4]) ? 12 : 0); }
      if (h > 23 || +p[2] > 59 || +(p[3] || 0) >= 62) return null;
      clock = h * 3600 + p[2] * 60 + +(p[3] || 0);
    }
    return y + '-' + mo + '-' + d + ' ' + clock;
  }
  function leadingZero(v) { return /^0\d/.test(text(v)); }
  function round15(v) {
    var n = number(v);
    if (!n || n.noisy) return n && n.key;
    var m = /^(-?)(\d+)e(-?\d+)$/.exec(n.key);
    if (!m || m[2].length <= 15) return n.key;
    var up = Number(m[2].slice(0, 15) + '.' + m[2].slice(15)).toFixed(0), p = +m[3] + m[2].length - 15, z = up.length - up.replace(/0+$/, '').length;
    return m[1] + up.slice(0, up.length - z) + 'e' + (p + z);
  }
  function same(a, b, asText) {
    if (norm(a) === norm(b)) return true;
    if (asText) return false;
    if (!leadingZero(a) && !leadingZero(b)) {
      var x = number(a), y = number(b);
      if (x && y) return x.noisy || y.noisy ? round15(a) === round15(b) : x.key === y.key;
    }
    var p = date(a), q = p && date(b);
    return !!(p && q && p === q);
  }

  /* ---------- columns ---------- */
  function exactName(h) { return String(h).replace(/\s+/g, ' ').trim().toLowerCase(); }
  function looseName(h) { return exactName(h).replace(/[^a-z0-9]/g, '') + (/#/.test(h) ? '#' : ''); }
  function pairColumns(oldH, newH, oldKey, newKey) {
    var pairs = [], usedOld = {}, usedNew = {};
    usedOld[oldKey] = usedNew[newKey] = 1;
    [exactName, looseName].forEach(function (name) {
      function group(hs, used) {
        var g = new Map();
        hs.forEach(function (h, i) { if (!used[i]) { var k = name(h); g.has(k) ? g.get(k).push(i) : g.set(k, [i]); } });
        return g;
      }
      var right = group(newH, usedNew);
      group(oldH, usedOld).forEach(function (is, k) {
        var js = right.get(k);
        if (is.length === 1 && js && js.length === 1) { pairs.push([is[0], js[0]]); usedOld[is[0]] = usedNew[js[0]] = 1; }
      });
    });
    return { pairs: pairs,
      oldOnly: oldH.filter(function (h, i) { return !usedOld[i]; }),
      newOnly: newH.filter(function (h, i) { return !usedNew[i]; }) };
  }
  function keyOf(v) {
    var s = text(v).toUpperCase();
    return isBlank(s) ? '' : s;
  }
  function looseKey(k) {
    if (!/^\d+(?:\.0+)?$/.test(k)) return k;
    return k.replace(/^(\d+)\.0+$/, '$1').replace(/^0+/, '') || '0';
  }

  // The likeliest record ID: a column on both sides, nearly always filled and unique, whose values overlap most.
  function suggestKey(a, b) {
    var best = null;
    a.headers.forEach(function (h, i) {
      var j = b.headers.findIndex(function (g) { return exactName(g) === exactName(h); });
      if (j < 0) j = b.headers.findIndex(function (g) { return looseName(g) === looseName(h); });
      if (j < 0) return;
      var left = new Set(), right = new Set(), hits = 0;
      a.records.forEach(function (r) { var k = keyOf(r.cells[i]); if (k) left.add(looseKey(k)); });
      b.records.forEach(function (r) { var k = keyOf(r.cells[j]); if (k) right.add(looseKey(k)); });
      if (left.size < a.records.length * 0.9 || right.size < b.records.length * 0.9) return;
      left.forEach(function (k) { if (right.has(k)) hits++; });
      var score = hits / Math.max(left.size, 1) + (/\b(id|no|number|code|sku|key|tag|ident|handle)\b|#/i.test(h.replace(/_/g, ' ')) ? 0.05 : 0) - i * 1e-4;
      if (hits && (!best || score > best.score)) best = { oldKey: i, newKey: j, score: score };
    });
    return best;
  }

  /* ---------- compare ---------- */
  function index(records, col) {
    var map = new Map(), dups = [], blanks = [], repeated = new Set(), candidates = new Map();
    records.forEach(function (r) {
      var k = keyOf(r.cells[col]);
      if (!k) { blanks.push(r.row); return; }
      // Null marks a collision, including two copies of the very same ID.
      var group = looseKey(k);
      candidates.set(group, candidates.has(group) ? null : k);
      if (map.has(k)) { dups.push([k, r.row]); repeated.add(k); }
      else map.set(k, r);
    });
    return { map: map, dups: dups, blanks: blanks, repeated: repeated, candidates: candidates };
  }
  function compare(a, b, oldKey, newKey) {
    var out = [], S = index(a.records, oldKey), T = index(b.records, newKey), cols = pairColumns(a.headers, b.headers, oldKey, newKey);
    function add(key, field, issue, from, to, row) { out.push({ key: key, field: field, issue: issue, from: text(from), to: text(to), row: row || null }); }
    S.blanks.forEach(function (n) { add('old file row ' + n, RECORD, 'BLANK_KEY_SOURCE', '', '', n); });
    T.blanks.forEach(function (n) { add('new file row ' + n, RECORD, 'BLANK_KEY_TARGET', '', '', n); });
    S.dups.forEach(function (d) { add(d[0], RECORD, 'DUPLICATE_KEY_SOURCE', '', '', d[1]); });
    T.dups.forEach(function (d) { add(d[0], RECORD, 'DUPLICATE_KEY_TARGET', '', '', d[1]); });
    // Never let row order decide which quantity, price or asset to compare.
    // Match original IDs first. Relax numeric formatting only for one-to-one groups
    // across both complete files, including IDs that already have an exact match.
    var pairs = [], taken = new Set();
    S.map.forEach(function (r, k) {
      if (T.map.has(k)) {
        taken.add(k);
        if (!S.repeated.has(k) && !T.repeated.has(k)) pairs.push([k, r, T.map.get(k)]);
        return;
      }
      var group = looseKey(k), tk = T.candidates.get(group);
      if (tk === undefined) { add(k, RECORD, 'MISSING_IN_TARGET', k, ''); return; }
      if (tk === null || S.candidates.get(group) === null) {
        add(k, RECORD, 'AMBIGUOUS_KEY_SOURCE', '', '', r.row);
        return;
      }
      taken.add(tk);
      add(k, RECORD, 'KEY_FORMAT', r.cells[oldKey], T.map.get(tk).cells[newKey]);
      pairs.push([k, r, T.map.get(tk)]);
    });
    T.map.forEach(function (r, k) {
      if (taken.has(k)) return;
      if (S.candidates.has(looseKey(k))) add(k, RECORD, 'AMBIGUOUS_KEY_TARGET', '', '', r.row);
      else add(k, RECORD, 'EXTRA_IN_TARGET', '', r.cells[newKey]);
    });
    cols.pairs.forEach(function (p) {
      var asText = a.records.some(function (r) { return /^0\d+$/.test(text(r.cells[p[0]])); });
      pairs.forEach(function (x) {
        var sv = x[1].cells[p[0]], tv = x[2].cells[p[1]];
        if (sv === tv) return;
        var sb = isBlank(sv), tb = isBlank(tv), issue;
        if (sb && tb) return;
        if (tb) issue = 'VALUE_DROPPED';
        else if (sb) issue = 'VALUE_ADDED';
        else if (same(sv, tv, asText)) return;
        else {
          var st = norm(sv), tt = norm(tv);
          issue = tt.length < st.length && st.indexOf(tt) === 0 && !number(sv) && !date(sv) ? 'TRUNCATED' : 'VALUE_MISMATCH';
        }
        add(x[0], a.headers[p[0]], issue, sv, tv);
      });
    });
    var counts = {};
    out.forEach(function (e) { counts[e.issue] = (counts[e.issue] || 0) + 1; });
    return { findings: out, counts: counts, oldRecords: a.records.length, newRecords: b.records.length, matched: pairs.length,
      compared: cols.pairs.map(function (p) { return a.headers[p[0]]; }), oldOnly: cols.oldOnly, newOnly: cols.newOnly };
  }
  return { parse: parse, compare: compare, suggestKey: suggestKey, same: same, number: number, date: date, RECORD: RECORD };
});
