#!/usr/bin/env node
/* Whole-store pack check. Reads every page of a Shopify store's public product list (the free
   page stops at 2,500 products), runs the same comparison rules as the page (packcheck.js), then
   re-reads product data for up to 600 price candidates. Creates a CSV, plain-text summary
   and coverage JSON for the reviewer. Remaining products stay in the review queue.

   Usage: node tools/whole_store_check.js yourstore.com [--out DIR] [--max-pages N] [--no-recheck]
          [--no-collections] [--max-requests N]

   Some stores stop pagination before the end. A fallback checks the
   store's public collections. It reads public data only and changes nothing in the store. No dependencies beyond Node 18+. */
'use strict';
const fs = require('fs');
const path = require('path');
const P = require(fs.existsSync(path.join(__dirname, '..', 'packcheck.js')) ? '../packcheck.js' : './packcheck.js');

const AGENT = 'catalog-change-review whole_store_check (public product feed reader)';
const PRICE_KINDS = ['same_price', 'costs_less', 'unit_price_up'];
const MAX_WAIT = 120000; // the longest wait a store can ask for before the read stops
const sleep = ms => new Promise(done => setTimeout(done, ms));

function cents(value) {
  const n = Math.round(parseFloat(String(value)) * 100);
  return Number.isFinite(n) ? n : NaN;
}

/* What the bigger pack would cost at the smaller pack's per-unit rate, minus what it is listed
   at. Positive: the bigger pack is listed for less than the smaller pack's rate (the store gives
   units away). Negative: the bigger pack is listed for more (buyers do better with small packs). */
function gapCents(small, big) {
  if (!(small && big && small.price > 0 && big.price > 0 && small.qty > 0 && big.qty > 0)) return NaN;
  return Math.round(small.price / small.qty * big.qty - big.price);
}

function csvCell(v) {
  v = v === null || v === undefined ? '' : String(v);
  // A leading =, +, - or @ would run as a formula when the file is opened in a spreadsheet.
  if (/^[\s\x00-\x1f\u200b-\u200f]*[=+@＝＋＠－-]|^[\t\r\n]/.test(v)) v = "'" + v;
  return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

function dollars(c) { return Number.isFinite(c) ? (c / 100).toFixed(2) : ''; }

/* Flatten analyze() output to spreadsheet rows. `checked` maps handle -> 'confirmed' | 'changed'
   | 'unread' for products re-read from their product page; weight and SKU rows are not re-read. */
function toRows(result, domain, checked, context = P.priceContext(result)) {
  const rows = [];
  const status = new Map(context.groups.map(g => [g.small, g.status]));
  function put(items, listed) {
    items.forEach(it => it.issues.forEach(f => {
      const isPrice = PRICE_KINDS.includes(f.kind);
      const gap = isPrice ? gapCents(f.small, f.big) : NaN;
      rows.push({
        store: domain, product: it.product, product_url: it.url, variant_group: it.variantGroup, check: f.label,
        smaller_pack: f.small.label, smaller_units: f.small.qty, smaller_price: dollars(f.small.price),
        smaller_weight_lb: f.small.grams ? (f.small.grams / 453.59237).toFixed(2) : '', smaller_sku: f.small.sku,
        bigger_pack: f.big.label, bigger_units: f.big.qty, bigger_price: dollars(f.big.price),
        bigger_weight_lb: f.big.grams ? (f.big.grams / 453.59237).toFixed(2) : '', bigger_sku: f.big.sku,
        bigger_pack_at_smaller_rate: isPrice && f.small.price > 0 ? dollars(Math.round(f.small.price / f.small.qty * f.big.qty)) : '',
        gap_per_bigger_pack: Number.isFinite(gap) ? dollars(Math.abs(gap)) : '',
        gap_direction: !Number.isFinite(gap) || gap === 0 ? '' : gap > 0 ? 'bigger pack listed below the smaller pack rate' : 'bigger pack listed above the smaller pack rate',
        what_the_store_shows: f.text, listed,
        live_recheck: isPrice ? (checked[it.handle] || 'unread') : listed.startsWith('hold:') ? 'on hold' : 'not re-read (weight or SKU row)',
        _kind: f.kind, _gap: Number.isFinite(gap) ? Math.abs(gap) : 0, _handle: it.handle,
        _priceContext: isPrice ? status.get(f.small) : undefined
      });
    }));
  }
  put(result.items, 'to check');
  (result.holds || []).forEach(g => put(g.items, 'hold: ' + g.label));
  (result.setAside || []).forEach(g => put(g.items, 'set aside: on ' + g.products + ' of ' + g.of + ' multi-pack products, likely store setup'));
  return rows;
}

const COLUMNS = ['store', 'product', 'product_url', 'variant_group', 'check', 'smaller_pack', 'smaller_units', 'smaller_price',
  'smaller_weight_lb', 'smaller_sku', 'bigger_pack', 'bigger_units', 'bigger_price', 'bigger_weight_lb', 'bigger_sku',
  'bigger_pack_at_smaller_rate', 'gap_per_bigger_pack', 'gap_direction', 'what_the_store_shows', 'listed', 'live_recheck'];

function toCsv(rows) {
  return [COLUMNS.join(',')].concat(rows.map(r => COLUMNS.map(c => csvCell(r[c])).join(','))).join('\r\n') + '\r\n';
}

/* True when every variant of the feed's product still has the same price and availability on
   the live product page. Variants are matched by id. */
function sameAsLive(feedProduct, liveProduct) {
  if (!feedProduct || !liveProduct || !Array.isArray(liveProduct.variants) ||
      !Array.isArray(feedProduct.variants) || !feedProduct.variants.length ||
      feedProduct.variants.length !== liveProduct.variants.length) return false;
  const live = new Map(liveProduct.variants.map(v => [String(v.id),v]));
  if (live.size !== feedProduct.variants.length) return false;
  const blank = n => n == null || n === '';
  return feedProduct.variants.every(v => {
    const id = String(v.id), l = live.get(id);
    if (!l || !/^[1-9]\d*$/.test(id)) return false;
    live.delete(id);
    const ref = v.compare_at_price, current = l.compare_at_price;
    return (blank(ref) ? blank(current) : !blank(current) &&
      /^\d{1,10}(\.\d{1,2})?$/.test(String(ref)) && Number(current) === cents(ref)) &&
      ['option1','option2','option3'].every((key,i) => {
        if (key in l) return (l[key] || '') === (v[key] || '');
        return !Array.isArray(l.options) || (l.options[i] || '') === (v[key] || '');
      }) &&
      Number(l.price) === cents(v.price) && Boolean(l.available) === (v.available !== false);
  });
}

/* Milliseconds a store asked us to wait (Retry-After: seconds or a date), or 0 if it named none. */
function askedWait(res) {
  const value = (res.headers.get('retry-after') || '').trim();
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return ms > 0 ? ms : 0;
}

async function getJson(url, tries) {
  const last = (tries || 3) - 1;
  let answer = 'no connection';
  for (let attempt = 0; attempt <= last; attempt++) {
    let res;
    try { res = await fetch(url, { headers: { 'User-Agent': AGENT, Accept: 'application/json' }, redirect: 'follow' }); }
    catch (err) { answer = 'no connection'; if (attempt < last) await sleep(1500 * (attempt + 1)); continue; }
    if (res.status === 429 || res.status >= 500) {
      answer = 'HTTP ' + res.status;
      const asked = askedWait(res);
      if (asked > MAX_WAIT) throw new Error('The store asked for a wait of ' + Math.round(asked / 1000) + ' seconds (' + answer + '): ' + url);
      if (attempt < last) await sleep(Math.max(asked, 4000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) { const e = new Error('HTTP ' + res.status + ' for ' + url); e.status = res.status; throw e; }
    try { return await res.json(); } catch (err) { throw new Error('Not JSON: ' + url); }
  }
  throw new Error('No answer after retries (last answer: ' + answer + '): ' + url);
}

async function findHost(domain) {
  const candidates = [domain, domain.startsWith('www.') ? domain.slice(4) : 'www.' + domain];
  for (const host of candidates) {
    try {
      const meta = await getJson('https://' + host + '/meta.json', 2);
      if (meta && meta.myshopify_domain) return { host, meta };
    } catch (err) { /* try the next spelling */ }
  }
  return { host: domain, meta: null };
}

function identity(id) {
  if (Number.isSafeInteger(id) && id>0) return String(id);
  return typeof id==='string' && /^[1-9]\d*$/.test(id) ? id : null;
}

function inspectPage(batch, known, allowOverlap=false) {
  if (!Array.isArray(batch) || batch.length>250) return 'invalid product page';
  const products=new Map(),variants=new Set(),handles=new Set();
  for(const p of batch){
    const id=identity(p && p.id);
    if(!id || typeof p.handle!=='string' || !p.handle.trim() || !Array.isArray(p.variants) || !p.variants.length)
      return 'missing product or variant identity';
    if(products.has(id) || handles.has(p.handle)) return 'duplicate product in page';
    if(known.products.has(id)){
      if(!allowOverlap) return 'repeated product across pages';
      if(JSON.stringify(p)!==JSON.stringify(known.products.get(id))) return 'product changed across collections';
    }else if(known.handles.has(p.handle)) return 'product handle conflict';
    handles.add(p.handle); products.set(id,p);
    for(const v of p.variants){
      const key=identity(v && v.id);
      if(!key || variants.has(key) || (!known.products.has(id) && known.variants.has(key)))return 'invalid or repeated variant';
      variants.add(key);
    }
  }
  for(const [k,p] of products)known.products.set(k,p);
  for(const k of handles)known.handles.add(k);
  for(const k of variants)known.variants.add(k);
  return null;
}
function inventory() {return {products:new Map(),handles:new Set(),variants:new Set()};}

async function readAll(host, maxPages, log, published=null, request=getJson, wait=sleep) {
  const known=inventory();
  const expected=/^(0|[1-9]\d*)$/.test(String(published)) && Number.isSafeInteger(Number(published)) ? Number(published) : null;
  function finish(pages,terminal,stopped){
    const products=Array.from(known.products.values());
    if(terminal && expected!==null && expected!==products.length)stopped='published count mismatch';
    if(terminal && !products.length)stopped='empty public listing';
    return {products,complete:terminal && !stopped,stopped:stopped||null,pages,terminal,expected,variants:known.variants.size};
  }
  for(let page=1;page<=maxPages;page++){
    let data;
    try { data=await request('https://'+host+'/products.json?limit=250&page='+page); }
    catch(err) {
      if(!known.products.size)throw err;
      if(log)log('Stopped at page '+page+': '+err.message);
      return finish(page-1,false,err.status===400?'list limit':'no answer');
    }
    const issue=inspectPage(data && data.products,known);
    if(issue)return finish(page-1,false,issue);
    if(log)log('page '+page+': '+data.products.length+' products ('+known.products.size+' so far)');
    if(data.products.length<250)return finish(page,true,null);
    if(page<maxPages)await wait(1200);
  }
  return finish(maxPages,false,'page limit');
}

/* Add the products of `batch` that are not in `seen` (a Set of product ids). Returns how many. */
function addUnseen(products, batch, seen) {
  let added = 0;
  (batch || []).forEach(p => { if (p && !seen.has(p.id)) { seen.add(p.id); products.push(p); added++; } });
  return added;
}

// Collections can add evidence but cannot prove that no unlisted products are missing.
async function readCollections(host, products, budget, log, request=getJson, wait=sleep) {
  const prior=new Set(products.map(p=>identity(p.id)));
  const known=inventory(), collections=new Map(), start=products.length;
  let requests=0,read=0,reason=null,terminal=false;
  function done(problem){
    return {added:products.length-start,read,total:collections.size,requests,finished:!problem && terminal && read===collections.size,reason:problem||null};
  }
  if(!Number.isSafeInteger(budget) || budget<1)return done('invalid budget');
  for(let i=0;i<products.length;i+=250){
    const error=inspectPage(products.slice(i,i+250),known);
    if(error)return done(error);
  }
  for(let page=1;page<=20;page++){
    if(requests>=budget)return done('request limit');
    let data;
    try{requests++;data=await request('https://'+host+'/collections.json?limit=250&page='+page);}
    catch(err){return done('collection list unavailable');}
    if(!data || !Array.isArray(data.collections) || data.collections.length>250)return done('malformed collection list');
    for(const c of data.collections){
      if(!c || typeof c.handle!=='string'||!c.handle.trim()||collections.has(c.handle))return done('invalid or repeated collection');
      collections.set(c.handle,c);
    }
    if(data.collections.length<250){terminal=true;break;}
    await wait(1200);
  }
  if(!terminal)reason='collection page limit';
  for(const c of collections.values()){
    const ids=new Set();
    for(let page=1;page<=100;page++){
      if(requests>=budget)return done('request limit');
      let data;
      try{requests++;data=await request('https://'+host+'/collections/'+encodeURIComponent(c.handle)+'/products.json?limit=250&page='+page);}
      catch(err){return done('collection unavailable');}
      const batch=data && data.products;
      const error=inspectPage(batch,known,true);
      if(error)return done(error);
      for(const item of batch){
        const key=identity(item.id);
        if(ids.has(key))return done('repeated collection page');
        ids.add(key);
        if(known.products.get(key)===item && !prior.has(key)){products.push(item);prior.add(key);}
      }
      if(batch.length<250){
        if(c.products_count!=null && Number(c.products_count)!==ids.size)return done('collection count mismatch');
        read++;break;
      }
      if(page===100)return done('collection product limit');
      await wait(1200);
    }
    if(log)log('collection '+c.handle+': '+products.length+' products so far');
  }
  return done(reason);
}

/* One plain sentence on how much of the store was read. */
function coverageLine(o) {
  const n = o.count.toLocaleString('en-US');
  if (o.stopped) return 'Products read: ' + n + ' (partial or unknown coverage, ' + o.stopped + ').' +
    (o.collections ? ' Added ' + o.collections.added + ' products from collections. Coverage outside the collections is unknown.' : '');
  if (o.complete) return 'Products read: ' + n + ' (public feed reached its end)';
  const c = o.collections;
  if (c && c.total) {
    return 'Products read: ' + n + '. The store\'s main public list stops at ' + (o.count - c.added).toLocaleString('en-US') +
      ' products, so ' + c.added.toLocaleString('en-US') + ' more were read through ' + c.read + ' of its ' + c.total + ' public collections. ' +
      (c.finished ? 'A product past that point that sits in no collection would not be seen.' : 'Not every collection could be read, so some products are missing.');
  }
  return 'Products read: ' + n + ' (coverage unknown)';
}

function summaryText(o) {
  const lines = [];
  const priceRows = o.rows.filter(r => PRICE_KINDS.includes(r._kind) && r.listed === 'to check');
  const confirmed = priceRows.filter(r => r.live_recheck === 'confirmed');
  const byCheck = {};
  o.rows.filter(r => r.listed === 'to check').forEach(r => { byCheck[r.check] = (byCheck[r.check] || 0) + 1; });
  lines.push('Whole-store pack and price check: ' + (o.meta && o.meta.name ? o.meta.name + ' (' + o.host + ')' : o.host));
  lines.push('Read ' + o.readAt + ' UTC from the public product list. Nothing in the store was changed.');
  lines.push('');
  lines.push(coverageLine({ count: o.stats.products, complete: o.complete, collections: o.collections, stopped:o.stopped }));
  if (o.coverage) {
    lines.push('Published count from store metadata: ' + (o.coverage.publishedCount ?? 'unavailable'));
    lines.push('Price products awaiting a matching second data read: ' + o.coverage.pendingDataHandles.length);
    lines.push('A data match is not a shopper-page confirmation. Review selectable options and sale terms before counting rows.');
    if (!o.coverage.feedComplete || o.coverage.pendingDataHandles.length) lines.push('HOLD: incomplete catalog or price evidence. Resolve before final review.');
  }
  lines.push('Products sold in more than one pack size that could be compared: ' + o.stats.multiPack.toLocaleString('en-US'));
  lines.push('Rows to check: ' + o.rows.filter(r => r.listed === 'to check').length);
  if (o.context) {
    const c = P.productCounts(o.context);
    lines.push('Distinct products with listed-price warnings: ' + c.total);
    lines.push('All warnings clear at reference prices: ' + c.allClear);
    lines.push('At least one warning remains at reference prices: ' + c.stillFlagged);
    lines.push('No conclusive reference comparison: ' + c.unresolved);
    lines.push('Counts use the feed snapshot. Verify sale terms, selected options and purchase quantities before drawing a conclusion.');
  }
  Object.keys(byCheck).forEach(k => lines.push('  ' + k + ': ' + byCheck[k]));
  if (o.recheck) lines.push('Price rows matching a second read of the product data: ' + confirmed.length + ' of ' + priceRows.length +
    (priceRows.length > confirmed.length ? ' (the rest changed after the read, or could not be re-read, and are marked in the file)' : ''));
  if (o.recheck) lines.push('Verify that a shopper can select each option. Product data alone cannot establish order terms.');
  const held = o.rows.filter(r => r.listed.startsWith('hold:')).length;
  if (held) lines.push('Price comparisons on hold for quantity review: ' + held);
  const setAside = o.rows.filter(r => r.listed.startsWith('set aside:')).length;
  if (setAside) lines.push('Rows set aside as likely store setup (the same thing on half or more of your multi-pack products): ' + setAside);
  lines.push('');
  const top = confirmed.filter(r => r._priceContext === 'persists' || r._priceContext === 'none')
    .sort((a, b) => b._gap - a._gap).slice(0, 10);
  if (top.length) {
    lines.push('Largest prorated gaps for review, excluding warnings that clear or lack usable data. Blank or zero compare-at fields have no reference check.');
    top.forEach((r, i) => lines.push((i + 1) + '. ' + r.product + (r.variant_group ? ' (' + r.variant_group + ')' : '') + ': ' + r.what_the_store_shows +
      ' Gap $' + Number(r.gap_per_bigger_pack).toLocaleString('en-US', { minimumFractionDigits: 2 }) + ', ' + r.gap_direction + '.'));
    lines.push('');
  }
  lines.push('How to read the file: each row compares one pack size with the next smaller one in the same size or colour.');
  lines.push('"gap_per_bigger_pack" is the difference between the bigger pack\'s listed price and what the same units cost at the smaller pack\'s rate.');
  lines.push('Limits: this reads the public listing only. It cannot see quantity rules, wholesale price lists, discounts, bundle apps or draft products.');
  lines.push('Some stores price a case row per unit on purpose. Read each row as a question to check, not a verdict.');
  return lines.join('\n') + '\n';
}

function coverageReceipt(domain, host, meta, feed, collections, products, handles, checked, readAt) {
  const pendingDataHandles=handles.filter(h=>checked[h]!=='confirmed');
  return {requested:domain,host,market:meta?.country || null,currency:meta?.currency || null,
    startedUTC:readAt,finishedUTC:new Date().toISOString(),method:collections?'public product feed and collections':'public product feed',
    mainPages:feed.pages,validTerminalPage:feed.terminal,stopped:feed.stopped,publishedCount:feed.expected,
    feedComplete:feed.complete,collections,uniqueProducts:products.length,uniqueVariants:products.reduce((n,p)=>n+p.variants.length,0),
    candidateHandles:handles.length,attemptedDataReads:Object.keys(checked).length,matchedDataReads:handles.length-pendingDataHandles.length,
    pendingDataHandles,renderedPageConfirmations:null,renderedReviewRequired:handles,release:'pending page verification and final review'};
}

async function run(argv) {
  const args = argv.slice(2);
  const domain = P.normalizeDomain(args.find(a => !a.startsWith('--')) || '');
  if (!domain) { console.error('Usage: node tools/whole_store_check.js yourstore.com [--out DIR] [--max-pages N] [--no-recheck]'); process.exit(2); }
  const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const outDir = opt('--out') || '.';
  const maxPages = parseInt(opt('--max-pages') || '400', 10);
  const recheck = !args.includes('--no-recheck');
  const log = msg => console.error(msg);

  const { host, meta } = await findHost(domain);
  log('Store: ' + host + (meta ? ' (' + meta.name + ', ' + meta.published_products_count + ' published products)' : ' (no meta.json)'));
  const readAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const feed = await readAll(host, maxPages, log, meta?.published_products_count);
  const { products, complete, stopped } = feed;
  let collections = null;
  if (!complete && stopped === 'list limit' && !args.includes('--no-collections')) {
    log('Reading the rest through the store\'s public collections');
    collections = await readCollections(host, products, parseInt(opt('--max-requests') || '1500', 10), log);
  }
  const result = P.analyze(products, host);

  const checked = Object.create(null);
  const handles = [...new Set(result.items.filter(it => it.issues.some(f => PRICE_KINDS.includes(f.kind))).map(it => it.handle))];
  if (recheck) {
    const byHandle = Object.create(null);
    products.forEach(p => { byHandle[p.handle] = p; });
    log('Re-reading ' + Math.min(handles.length,600) + ' product pages with price rows');
    for (const handle of handles.slice(0, 600)) {
      try {
        const live = await getJson('https://' + host + '/products/' + encodeURIComponent(handle) + '.js', 2);
        checked[handle] = sameAsLive(byHandle[handle], live) ? 'confirmed' : 'changed since the read';
      } catch (err) { checked[handle] = 'unread'; }
      await sleep(700);
    }
  }

  const context = P.priceContext(result);
  const rows = toRows(result, host, checked, context).sort((a, b) => (a.listed === 'to check' ? 0 : 1) - (b.listed === 'to check' ? 0 : 1) || b._gap - a._gap);
  fs.mkdirSync(outDir, { recursive: true });
  const stem = path.join(outDir, host.replace(/[^a-z0-9.-]/gi, '_') + '-pack-check');
  fs.writeFileSync(stem + '.csv', '\ufeff' + toCsv(rows));
  fs.writeFileSync(stem + '-price-context.csv', P.priceContextCsv(context));
  const coverage=coverageReceipt(domain,host,meta,feed,collections,products,handles,checked,readAt);
  fs.writeFileSync(stem + '-coverage.json',JSON.stringify(coverage,null,2)+'\n');
  const summary = summaryText({ host, meta, readAt, stats: result.stats, complete, collections, rows, recheck, context, stopped, coverage });
  fs.writeFileSync(stem + '-summary.txt', summary);
  process.stdout.write(summary);
  log('Wrote ' + stem + '.csv and ' + stem + '-summary.txt');
}

module.exports = { coverageReceipt, getJson, gapCents, csvCell, toRows, toCsv, sameAsLive, cents, summaryText, addUnseen, coverageLine, PRICE_KINDS,
  findHost, readAll, readCollections };
if (require.main === module) run(process.argv).catch(err => { console.error('Stopped: ' + err.message); process.exit(1); });
