/* Import check: compares an old system's export with the new system's export, record by record.
   No network access. Works in a browser (window.ImportCheck) and in Node (require).
   For flat text exports (CSV, TSV, ; or |). Duplicate IDs cannot establish a pair. */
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
    var candidates = Object.keys(counts).filter(function (d) { return counts[d]; });
    if (candidates.length > 1) throw new Error('The header uses several separators. Quote field names containing separators and try again.');
    return candidates[0] || ',';
  }
  function parse(input) {
    var s = String(input).replace(/^\uFEFF/, '');
    if (/[\0\uFFFD]/.test(s)) throw new Error('Unreadable characters found. Export the file as UTF-8 CSV and try again.');
    var start = s.search(/[^ \t\r\n]/);
    var skip = start < 0 ? s.length : Math.max(s.lastIndexOf('\n', start), s.lastIndexOf('\r', start)) + 1;
    var d = delimiter(s.slice(skip)), row = [], cell = '', q = false, closed = false, i = skip;
    var n = (s.slice(0, skip).match(/\r\n|\n|\r/g) || []).length, headers, records = [];
    function endCell() { row.push(cell); cell = ''; closed = false; }
    function endRow() {
      n++;
      if (!row.length && !text(cell) && !closed) { cell = ''; return; }
      endCell();
      if (!headers) {
        var seen = new Set();
        row.forEach(function (h) {
          var name = exactName(h);
          if (!name || name === RECORD || seen.has(name)) throw new Error('Give each column a unique, nonblank name. The name "(record)" is reserved.');
          seen.add(name);
        });
        headers = row;
      } else {
        if (row.length !== headers.length) throw new Error('Record ' + n + ' has ' + row.length + (row.length === 1 ? ' field' : ' fields') + '. The header has ' + headers.length + '. Check the separator, quotes and any missing cells, then select the export again.');
        records.push({ cells: row, row: n });
      }
      row = [];
    }
    for (; i < s.length; i++) {
      var c = s[i];
      if (q) {
        if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else { q = false; closed = true; } }
        else cell += c;
      } else if (c === d) endCell();
      else if (c === '\n') endRow();
      else if (c === '\r') { if (s[i + 1] === '\n') i++; endRow(); }
      else if (closed || (c === '"' && cell !== '')) throw new Error('Invalid quoting in row ' + (n + 1) + '. Export it again as CSV.');
      else if (c === '"') q = true;
      else cell += c;
    }
    if (q) throw new Error('A quoted cell in this file never closes. Export it again as CSV.');
    if (cell !== '' || row.length || closed) endRow();
    if (!headers) throw new Error('This file needs a header row and at least one record.');
    if (!records.length) throw new Error('This file has a header row and no records.');
    return { headers: headers, records: records };
  }

  /* ---------- values ---------- */
  // A number as sign, digits and power of ten, so 0.10 equals .1 and long numbers keep every digit.
  function number(v) {
    var s = text(v), neg = /^\(.*\)$/.test(s), pct;
    if (neg) s = s.slice(1, -1);
    s = s.replace(/^([+-]?)\$\s*/, '$1');
    if (neg && /^[+-]/.test(s)) return null;
    pct = /%$/.test(s);
    if (pct) s = s.slice(0, -1);
    if (s.indexOf(',') >= 0) {
      if (!/^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) return null;
      s = s.replace(/,/g, '');
    }
    var m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s);
    if (!m || !(m[2] || m[3])) return null;
    var digits = ((m[2] || '') + (m[3] || '')).replace(/^0+/, ''), power = -(m[3] || '').length - (pct ? 2 : 0);
    var cut = digits.length - digits.replace(/0+$/, '').length;
    digits = digits.slice(0, digits.length - cut); power += cut;
    if (!digits) return { key: '0', noisy: false };
    if (m[1] === '-') neg = !neg;
    return { key: (neg ? '-' : '') + digits + 'e' + power, noisy: false };
  }
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  function year(y) {
    if (y.length === 4) return +y;
    var n = +y + (+y < 69 ? 2000 : 1900), latest = new Date().getFullYear() + 10;
    return n > latest ? n - 100 : n <= latest - 100 ? n + 100 : n;
  }
  function date(v) {
    var s = text(v), m, y, mo, d, t = '';
    var zone = /T\d{1,2}:\d{1,2}:\d{1,2}(?:\.\d{1,6})?Z$/.test(s) ? 'Z' : '';
    if (zone) s = s.slice(0, -1);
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
    return y + '-' + mo + '-' + d + ' ' + clock + zone;
  }
  function leadingZero(v) { return /^0\d/.test(text(v)); }
  function same(a, b, asText) {
    if (norm(a) === norm(b)) return true;
    if (asText) return false;
    if (!leadingZero(a) && !leadingZero(b)) {
      var x = number(a), y = number(b);
      if (x && y) return x.key === y.key;
    }
    var p = date(a), q = p && date(b);
    return !!(p && q && p === q);
  }

  /* ---------- columns ---------- */
  function exactName(h) { return String(h).replace(/\s+/g, ' ').trim().toLowerCase(); }
  function looseName(h) { return exactName(h).replace(/[\s_-]/g, ''); }
  function pairColumns(oldH, newH, oldKey, newKey) {
    var pairs = [], usedOld = {}, usedNew = {};
    usedOld[oldKey] = usedNew[newKey] = 1;
    [exactName, looseName].forEach(function (name) {
      function group(hs) {
        var g = new Map();
        hs.forEach(function (h, i) {
          var k = name(h);
          if (k) g.has(k) ? g.get(k).push(i) : g.set(k, [i]);
        });
        return g;
      }
      var right = group(newH);
      group(oldH).forEach(function (is, k) {
        var js = right.get(k);
        if (is.length === 1 && js && js.length === 1 && !usedOld[is[0]] && !usedNew[js[0]]) {
          pairs.push([is[0], js[0]]); usedOld[is[0]] = usedNew[js[0]] = 1;
        }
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
    return /^\d+(?:\.0+)?$/.test(k) ? k.split('.')[0].replace(/^0+(?=\d)/, '') : k;
  }

  // Never silently replace an ID with an amount or description when a duplicate appears.
  function suggestKey(a, b) {
    var best = null;
    pairColumns(a.headers, b.headers, -1, -1).pairs.forEach(function (pair) {
      var i = pair[0], j = pair[1], h = a.headers[i];
      var title = h.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ');
      if (!/\b(id|no|number|code|sku|key|tag|ident|handle|identifier|upc|ean|gtin)\b|#|^(?:part|asset|item|product|customer|order|record|material)id$/i.test(title)) return;
      var left = new Set(), right = new Set(), hits = 0;
      a.records.forEach(function (r) { var k = keyOf(r.cells[i]); if (k) left.add(looseKey(k)); });
      b.records.forEach(function (r) { var k = keyOf(r.cells[j]); if (k) right.add(looseKey(k)); });
      left.forEach(function (k) { if (right.has(k)) hits++; });
      var score = hits / Math.max(a.records.length, b.records.length, 1) +
        (/\b(id|sku|identifier)\b/i.test(title) ? 0.15 : 0) - i * 1e-4;
      if (!best || score > best.score) best = { oldKey: i, newKey: j, score: score };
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
    if (!Number.isInteger(oldKey) || !Number.isInteger(newKey) || oldKey < 0 || newKey < 0 ||
        oldKey >= a.headers.length || newKey >= b.headers.length) throw new Error('Choose a record ID column in each file.');
    var out = [], S = index(a.records, oldKey), T = index(b.records, newKey), cols = pairColumns(a.headers, b.headers, oldKey, newKey);
    function add(key, field, issue, from, to, row) { out.push({ key: key, field: field, issue: issue, from: text(from), to: text(to), row: row || null }); }
    S.blanks.forEach(function (n) { add('old file row ' + n, RECORD, 'BLANK_KEY_SOURCE', '', '', n); });
    T.blanks.forEach(function (n) { add('new file row ' + n, RECORD, 'BLANK_KEY_TARGET', '', '', n); });
    S.dups.forEach(function (d) { add(d[0], RECORD, 'DUPLICATE_KEY_SOURCE', '', '', d[1]); });
    T.dups.forEach(function (d) { add(d[0], RECORD, 'DUPLICATE_KEY_TARGET', '', '', d[1]); });
    // Exact IDs win. Looser formats require one candidate on each side, including already matched IDs.
    var pairs = [], taken = new Set();
    S.map.forEach(function (r, k) {
      if (T.map.has(k)) {
        taken.add(k);
        if (!S.repeated.has(k) && !T.repeated.has(k)) {
          var other=T.map.get(k);
          if (r.cells[oldKey] !== other.cells[newKey]) {
            add(k, RECORD, 'KEY_FORMAT', JSON.stringify(r.cells[oldKey]), JSON.stringify(other.cells[newKey]), r.row);
          }
          pairs.push([k, r, other]);
        }
        return;
      }
      var group = looseKey(k), tk = T.candidates.get(group);
      if (tk === undefined) { add(k, RECORD, 'MISSING_IN_TARGET', r.cells[oldKey], '', r.row); return; }
      if (tk === null || S.candidates.get(group) === null) {
        add(k, RECORD, 'AMBIGUOUS_KEY_SOURCE', '', '', r.row);
        return;
      }
      taken.add(tk);
      add(k, RECORD, 'KEY_FORMAT', r.cells[oldKey], T.map.get(tk).cells[newKey], r.row);
      pairs.push([k, r, T.map.get(tk)]);
    });
    T.map.forEach(function (r, k) {
      if (taken.has(k)) return;
      if (S.candidates.has(looseKey(k))) add(k, RECORD, 'AMBIGUOUS_KEY_TARGET', '', '', r.row);
      else add(k, RECORD, 'EXTRA_IN_TARGET', '', r.cells[newKey], r.row);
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
