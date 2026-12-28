import { createRoot, update, component, invalidate, dirtyCheck, List, html, useState, shallowEq, defineRoot, eventDispatcher } from 'ivi'
import { build } from './data.js'
let rows = [], sel = null
const key = r => r.id
let root
const draw = () => update(root, Table())
const Row = component(c => ({ row, label, on }) => html`
  <tr class=${on ? 'danger' : ''}>
    <td class="col-md-1" .textContent=${row.id} />
    <td class="col-md-4"><a @click=${() => { sel = row; draw() }} .textContent=${label} /></td>
    <td class="col-md-1"><a @click=${() => { rows = rows.filter(x => x !== row); draw() }}><span class="glyphicon glyphicon-remove" aria-hidden="true" /></a></td>
    <td class="col-md-6" />
  </tr>`, shallowEq)
const Table = () => html`<table class="table"><tbody>${List(rows, key, r => Row({ row: r, label: r.label, on: r === sel }))}</tbody></table>`
export function start(host) {
  root = createRoot(host); draw()
  const f = g => n => { g(n); draw() }
  return { run: f(n => { rows = build(n); sel = null }), add: f(n => { rows = [...rows, ...build(n)] }), update: f(() => { rows = [...rows]; for (let i = 0; i < rows.length; i += 10) rows[i] = { id: rows[i].id, label: rows[i].label + ' !!!' } }), swap: f(() => { rows = [...rows]; [rows[1], rows[998]] = [rows[998], rows[1]] }), clear: f(() => { rows = [] }) }
}
