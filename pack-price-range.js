'use strict'
function parseValue(text, units = false) {
  if (typeof text !== 'string') return null
  const s = text.trim()
  if (!(units ? /^\d{1,7}$/ : /^\d{1,8}(?:\.\d{1,2})?$/).test(s)) return null
  const [whole, decimal = ''] = s.split('.')
  return units ? BigInt(whole) : 100n * BigInt(whole) + BigInt(decimal.padEnd(2,'0'))
}
function calculate(input) {
  const values = {}
  const errors = []
  const labels = {small:'Units per small pack',large:'Units per case',price:'Small pack price',listed:'Current case price',cost:'Case cost',margin:'Minimum margin',discount:'Unit discount'}
  for (const key of Object.keys(labels)) {
    const count = key === 'small' || key === 'large'
    const pct = key === 'margin' || key === 'discount'
    const n = parseValue(input[key],count)
    const fail = n === null || (pct ? n >= 10000n : key !== 'cost' && n === 0n)
    if (fail) errors.push([key,labels[key]+(count ? ' must be a positive whole number up to 9,999,999.' : pct ? ' must be 0 to 99.99%.' : ' needs a '+(key==='cost'?'nonnegative':'positive')+' amount with up to 8 digits and 2 decimal places. Omit commas and symbols.')])
    values[key] = n
  }
  if (errors.length) return {errors}
  const {small,large,price,listed,cost,margin,discount} = values
  if (small >= large) return {errors:[['large','Enter more units per case than per small pack.']]}
  const rate = 10000n-margin
  const floor = (cost*10000n+rate-1n)/rate || 1n
  const ceiling = price*large*(10000n-discount)/(10000n*small)
  const equal = (price*large*2n+small)/(2n*small)
  const maxCost = ceiling*rate/10000n
  return {errors:[],floor,ceiling,equal,maxCost,listed,cost,margin,discount}
}
if (typeof module !== 'undefined') module.exports = {calculate,parseValue}
if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id)
  const money = n => '$'+(n/100n).toLocaleString('en-US')+'.'+String(n%100n).padStart(2,'0')
  const fields = Array.from(document.querySelectorAll('input'))
  const show = (key,value) => { $(key).textContent = value }
  function render(example) {
    const r = calculate(Object.fromEntries(fields.map(f=>[f.id,f.value])))
    fields.forEach(f=>f.setAttribute('aria-invalid',String(r.errors.some(row=>row[0]===f.id))))
    show('mode', example?'Fictional example from our study with sample costs.':'Your comparison. Adjust any figure to recalculate.')
    $('details').hidden=!!r.errors.length
    if (r.errors.length) {
      show('caption','Check the highlighted fields')
      show('result','Calculation paused')
      show('action',r.errors.map(e=>e[1]).join(' '))
      return
    }
    const {floor,ceiling,equal,maxCost,listed,cost}=r
    const gap=floor>ceiling
    show('caption',gap?'Targets conflict':'Case price range')
    show('result',gap?'No price fits':floor===ceiling?money(floor):money(floor)+' to '+money(ceiling))
    show('action',gap ? (ceiling===0n?'The discount leaves less than one cent for the whole case. Check the unit counts or lower the discount.':'The lowest price for your margin exceeds the discount limit by '+money(floor-ceiling)+'.') :
      listed>ceiling ? 'The current case price is '+money(listed-ceiling)+' above the highest price that gives the requested discount.' :
      listed<floor ? 'The current case price is '+money(floor-listed)+' below the lowest price that meets your margin.' :
      'Your current case price meets both targets.')
    show('equal',money(equal))
    show('low',money(floor))
    show('high',money(ceiling))
    show('current',((Number(listed-cost)*100)/Number(listed)).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+'%')
    show('costline',ceiling===0n?'No positive case price meets the discount.':gap?'At '+money(ceiling)+', case cost would need to fall by '+money(cost-maxCost)+' to '+money(maxCost)+' or less.':'At '+money(ceiling)+', you have '+money(ceiling-cost)+' left after the case cost you entered.')
  }
  fields.forEach(f=>f.addEventListener('input',()=>render(false)))
  $('reset').onclick=()=>{fields.forEach(f=>{f.value=f.defaultValue});render(true)}
  $('print').onclick=()=>window.print()
  render(true)
}
