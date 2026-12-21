const test = require('node:test');
const assert = require('node:assert/strict');
const {build, file} = require('../brief.js');

function make(overrides) {
  return build({products:20, variants:100, flagged:4, ...overrides});
}

test('scope uses variants instead of flagged products and distinguishes a partial read', () => {
  for (const [variants, partial, quote] of [[500,false,false],[501,false,true],[80,true,true]]) {
    const b = make({variants, partial, feed:partial});
    assert.equal(b.quote, quote);
    assert.match(b.message, quote ? /quote the scope/ : /\$750 catalog audit/);
    if (partial) assert.match(b.limits, /Only part/);
    const url = new URL(b.href);
    assert.equal(url.origin + url.pathname, 'https://form.jotform.com/263065301224041');
    assert.equal(url.searchParams.get('whatIs'), 'Catalog');
    assert.equal(url.searchParams.get('q4_textarea2'), b.message);
    assert.equal(url.searchParams.size, 2);
  }
});

test('counts and instructions stay distinct, identifier strings never enter the request or file', () => {
  const b = make({revised:true, held:1, hits:3, skipped:2, weights:5, shared:2, patterns:1,
    persists:2, cleared:4, unresolved:1, store:'private-shop.example', product:'private-row', sku:'private-id'});
  assert.equal(b.actions.length,8);
  assert.match(b.scope,/Revised export/);
  assert.match(b.limits,/removed and renamed/);
  assert.match(b.limits,/skipped.*2/);
  assert.match(b.message,/Pack counts on hold: 1/);
  assert.match(b.message,/reference prices: 4/);
  assert.ok(b.href.length < 1500);
  assert.doesNotMatch(JSON.stringify(b)+file(b), /private-/);
  assert.doesNotMatch(file(b),/<script|<img|<iframe|<form|onload=/i);
  assert.throws(() => make({hits:'<h1>private-row'}),TypeError);
});

test('fictional data stays out of inquiry links and empty results do not claim a pass', () => {
  const sample = make({example:true, revised:true, prices:8, hits:4});
  assert.match(sample.scope,/Fictional/);
  assert.doesNotMatch(sample.message,/Fictional|flagged|variants|warnings|Revised/);
  assert.match(file(sample),/Listed price warnings/);
  assert.match(file(make({flagged:0})),/Verify coverage/);
  assert.doesNotMatch(file(make({flagged:0})),/All clear/);
});
