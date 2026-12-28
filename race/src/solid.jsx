import { createSignal, createProjection, For, flush } from 'solid-js'
import { render } from '@solidjs/web'
import { build } from './data.js'
const mk = n => build(n).map(r => { const [label, setLabel] = createSignal(r.label); return { id: r.id, label, setLabel } })
export function start(host) {
  const [rows, setRows] = createSignal([]), [sel, setSel] = createSignal(null)
  const isSel = createProjection((s) => { const id = sel(), prev = s.last; if (prev !== undefined && prev !== id) delete s[prev]; if (id !== null) s[id] = true; s.last = id }, {})
  render(() => <table class="table"><tbody><For each={rows()}>{row => <tr class={isSel[row.id] ? 'danger' : ''}><td class="col-md-1">{row.id}</td><td class="col-md-4"><a onClick={() => setSel(row.id)}>{row.label()}</a></td><td class="col-md-1"><a onClick={() => setRows(d => d.filter(x => x.id !== row.id))}><span class="glyphicon glyphicon-remove" aria-hidden="true" /></a></td><td class="col-md-6" /></tr>}</For></tbody></table>, host)
  const f = g => { g(); flush() }
  return { run: n => f(() => { setRows(mk(n)); setSel(null) }), add: n => f(() => setRows(d => [...d, ...mk(n)])), update: () => f(() => { const d = rows(); for (let i = 0; i < d.length; i += 10) d[i].setLabel(l => l + ' !!!') }), swap: () => f(() => setRows(d => { d = [...d]; [d[1], d[998]] = [d[998], d[1]]; return d })), clear: () => f(() => setRows([])), flush }
}
