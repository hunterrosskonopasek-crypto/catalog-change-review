(function (root, build) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = build(require('./import-totals.js'));
  else root.InventoryValue = build(root.ImportTotals);
})(typeof self !== 'undefined' ? self : this, function (totals) {
  'use strict';
  // Use the same six-place input rules as the quantity comparison. Products have twelve places.
  const scale = 1000000000000n;
  const abs = x => x < 0n ? -x : x;
  function format(x, signed = false) {
    const digits = (abs(x) % scale).toString().padStart(12,'0').replace(/0+$/,'').padEnd(2,'0');
    return (x < 0n ? '−' : signed && x ? '+' : '') + (abs(x) / scale).toLocaleString('en-US') + '.' + digits;
  }
  const name = s => s.toLowerCase().replace(/[\s_-]/g,'');
  const cost = /^(unitcost|costperunit|unitcostusd|costperunitusd)$/;
  const quantity = /^(qty|quantity|onhand|quantityonhand|qtyonhand|onhandqty|onhandquantity|unitsonhand|stockqty|stockquantity|inventoryqty|inventoryquantity|units|stock)$/;
  const currency = /^(currency|currencycode|costcurrency|unitcostcurrency|currencyiso|isocurrencycode)$/;
  const basis = /^(uom|unit|unitofmeasure|unitofmeasurement|(?:qty|quantity|base)uom|(?:order|price|selling)(?:unit|uom)|stockuom|inventoryuom|costuom|purchaseuom|pack|packsize|packqty|packcount|unitspercase|unitsperpack|casepack|piecespercase)$/;
  function positions(table, rule) {
    return table.headers.map((s,i) => rule.test(name(s)) ? i : -1).filter(i => i >= 0);
  }
  const sameHeader = (a,b,i,j) => name(a.headers[i]) === name(b.headers[j]);
  function analyze(a,b,ka,kb,pair,result) {
    if (!pair || !quantity.test(name(a.headers[pair[0]])) || !sameHeader(a,b,...pair)) return null;
    const left = positions(a,cost), right = positions(b,cost);
    if (!left.length && !right.length) return null;
    if (left.length !== 1 || right.length !== 1 || !sameHeader(a,b,left[0],right[0]) ||
        ka === left[0] || kb === right[0] || !result.compared.includes(a.headers[left[0]]) ||
        !result.compared.includes(a.headers[pair[0]])) return {hold:'cost'};
    const ca=left[0], cb=right[0];
    if (!a.records.length || a.records.length !== b.records.length || result.matched !== a.records.length ||
        result.counts.KEY_FORMAT) return {hold:'keys'};
    const currencies = [positions(a,currency),positions(b,currency)];
    if (currencies[0].length !== currencies[1].length || currencies[0].length > 1) return {hold:'currency'};
    const lookup = new Map();
    for (const {cells} of b.records) {
      const id=cells[kb];
      if (!id.trim() || lookup.has(id)) return {hold:'keys'};
      lookup.set(id,cells);
    }
    const selected=positions(a,basis), targets=positions(b,basis);
    const units=selected.map(i=>[i,targets.filter(j=>sameHeader(a,b,i,j))]);
    if (selected.length !== targets.length || units.some(([,js])=>js.length!==1) ||
        new Set(units.map(([,js])=>js[0])).size !== targets.length) return {hold:'basis'};
    let code=name(a.headers[ca]).endsWith('usd')?'USD':'';
    let before=0n, after=0n, qtyEffect=0n, costEffect=0n, changed=0, offset=0;
    const top=[];
    for (const {cells:x} of a.records) {
      const id=x[ka], y=lookup.get(id);
      if (!y) return {hold:'keys'};
      lookup.delete(id);
      if (currencies[0].length) {
        const first=x[currencies[0][0]].trim().toUpperCase(), second=y[currencies[1][0]].trim().toUpperCase();
        if (!/^[A-Z]{3}$/.test(first) || first!==second || (code && first!==code)) return {hold:'currency'};
        code=first;
      }
      for (const [i,[j]] of units) {
        if (!x[i].trim() || /^(?:null|none|#?n\/a|--?)$/i.test(x[i].trim()) || x[i].trim()!==y[j].trim()) return {hold:'basis'};
      }
      const q0=totals.units(x[pair[0]]), q1=totals.units(y[pair[1]]);
      const c0=totals.units(x[ca]), c1=totals.units(y[cb]);
      if (q0===null || q1===null || c0===null || c1===null || c0<0n || c1<0n) return {hold:'numbers'};
      // Apply the quantity movement first, then reprice the new quantity.
      const qty=(q1-q0)*c0, reprice=q1*(c1-c0), delta=qty+reprice;
      before+=q0*c0; after+=q1*c1; qtyEffect+=qty; costEffect+=reprice;
      if (q0===q1 && c0===c1) continue;
      changed++;
      if (delta===0n) offset++;
      if (top.length<5 || abs(delta)>abs(top[top.length-1].delta)) {
        top.push({id,qty,reprice,delta});
        top.sort((u,v)=>abs(u.delta)>abs(v.delta)?-1:abs(u.delta)<abs(v.delta)?1:0);
        if (top.length>5) top.pop();
      }
    }
    return {code,before,after,qtyEffect,costEffect,net:after-before,changed,offset,top,
            quantity:a.headers[pair[0]],cost:a.headers[ca]};
  }
  return {analyze,format};
});
