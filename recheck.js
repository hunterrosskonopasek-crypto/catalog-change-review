/* Compare three in-memory tables, using exact IDs and exact text throughout.
 * first = cleared + open. corrected = open + added.
 * These are tracked issues, including earlier issues that cannot yet be verified.
 * A missing ID counts once. It clears only if the entire row returns correctly.
 * If a previously visible row disappears, prior field issues stay open and the
 * missing row is a new issue. New mismatches on a returning row are counted too.
 * Extra IDs count once each, regardless of values. They clear when removed.
 * All values are untrusted literal text. Escape for the destination on display/export.
 */
(function (factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else window.HWCRecheck = factory();
})(function () {
  'use strict';

  const RECORD = '(record)';
  const MISSING = '(record missing)';
  const invalidText = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd\ufffe\uffff\ud800-\udfff]/u;
  const hidden = /[\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\t\r\n]/u;

  function label(value, header, where) {
    const kind = header ? 'header' : 'ID';
    if (!value || value.trim() !== value || hidden.test(value)) {
      throw new Error(where + ' has a blank, padded or invisible ' + kind + '. Use clear, unpadded text.');
    }
    const limit = header ? 100 : 240;
    if (value.length > limit) throw new Error(where + ' has a long ' + kind + '. Limit it to ' + limit + ' characters.');
  }

  function table(input, name, reference) {
    if (!Array.isArray(input) || input.length < 2 || input.length > 3001) {
      throw new Error(name + ' needs one header and 1 to 3,000 data rows.');
    }
    const headers = input[0];
    if (!Array.isArray(headers) || headers.length < 2 || headers.length > 32) {
      throw new Error(name + ' needs 2 to 32 columns, with the ID first.');
    }
    const columns = new Map(), data = new Map(), names = new Set(), ids = new Set();
    let total = 0;
    for (let i = 0; i < input.length; i++) {
      const row = input[i], where = name + ' row ' + (i + 1);
      if (!Array.isArray(row) || row.length !== headers.length) {
        throw new Error(where + ' must have the same number of columns as its header.');
      }
      for (let j = 0; j < headers.length; j++) {
        const value = row[j];
        if (typeof value !== 'string') throw new Error(where + ' must contain only text. Keep IDs and numbers as strings.');
        if (value.length > 12000) throw new Error(where + ' exceeds 12,000 characters in a cell.');
        total += value.length;
        if (total > 4000000) throw new Error(name + ' exceeds 4,000,000 characters. Use a smaller export.');
        if (invalidText.test(value)) throw new Error(where + ' has unreadable text. Check the file encoding.');
        if (i === 0) {
          label(value, true, where);
          // Canonical forms only detect conflicting labels. They are never match keys.
          const key = value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toUpperCase();
          if (names.has(key) || key === '(RECORD)') {
            throw new Error(name + ' has duplicate or ambiguous headers. Give each column a unique name. "(record)" is reserved.');
          }
          names.add(key);
          columns.set(value, j);
        }
      }
      if (i === 0) {
        if (reference && (headers[0] !== reference[0] || headers.length !== reference.length ||
            reference.some(h => !columns.has(h)))) {
          throw new Error(name + ' must use the exact baseline headers with the same ID column first.');
        }
      } else {
        const id = row[0];
        label(id, false, where);
        const canonical = id.normalize('NFC');
        if (ids.has(canonical)) throw new Error(where + ' has a duplicate or ambiguous ID. Use one row per ID.');
        ids.add(canonical);
        data.set(id, row);
      }
    }
    return { headers, columns, data };
  }

  function review(baseline, first, corrected) {
    const source = table(baseline, 'Baseline');
    const initial = table(first, 'First export', source.headers);
    const final = table(corrected, 'Corrected export', source.headers);
    const result = { rows: source.data.size, first: 0, corrected: 0, cleared: 0, open: 0, added: 0, issues: [] };

    function issue(id, field, status, before, after, expected) {
      result.issues.push({ id, field, status, before, after, expected });
      if (status === 'new') result.added++;
      else if (status === 'open') result.open++;
      else result.cleared++;
    }

    const fields = source.headers.slice(1);
    for (const [id, row] of source.data) {
      const prior = initial.data.get(id), later = final.data.get(id);
      if (!prior) {
        const returnedWrong = later && fields.some((field, j) => later[final.columns.get(field)] !== row[j + 1]);
        const after = !later ? 'missing' : returnedWrong ? 'present with differences' : 'present';
        issue(id, RECORD, after === 'present' ? 'cleared' : 'open', 'missing', after, 'present');
      } else if (!later) {
        issue(id, RECORD, 'new', 'present', 'missing', 'present');
      }
      for (let j = 0; j < fields.length; j++) {
        const field = fields[j], expected = row[j + 1];
        const before = prior ? prior[initial.columns.get(field)] : MISSING;
        const after = later ? later[final.columns.get(field)] : MISSING;
        if (prior && before !== expected) {
          issue(id, field, later && after === expected ? 'cleared' : 'open', before, after, expected);
        } else if (later && after !== expected) {
          issue(id, field, 'new', before, after, expected);
        }
      }
    }
    for (const id of initial.data.keys()) {
      if (source.data.has(id)) continue;
      const kept = final.data.has(id);
      issue(id, RECORD, kept ? 'open' : 'cleared', 'present', kept ? 'present' : 'missing', 'missing');
    }
    for (const id of final.data.keys()) {
      if (!source.data.has(id) && !initial.data.has(id)) {
        issue(id, RECORD, 'new', 'missing', 'present', 'missing');
      }
    }
    result.first = result.cleared + result.open;
    result.corrected = result.open + result.added;
    return result;
  }

  return Object.freeze({ review });
});
