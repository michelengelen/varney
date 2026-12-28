import { useState, useCallback, memo } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { build } from './data.js'
function RowView({ item, selected, select, remove }) {
  return <tr className={selected ? 'danger' : ''}><td className="col-md-1">{item.id}</td><td className="col-md-4"><a onClick={() => select(item.id)}>{item.label}</a></td><td className="col-md-1"><a onClick={() => remove(item.id)}><span className="glyphicon glyphicon-remove" aria-hidden="true" /></a></td><td className="col-md-6" /></tr>
}
const Row = memo(RowView)
let api
function App() {
  const [rows, setRows] = useState([]), [sel, setSel] = useState(0)
  const remove = useCallback(id => setRows(d => d.filter(x => x.id !== id)), [])
  api = { setRows, setSel }
  return <table className="table"><tbody>{rows.map(r => <Row key={r.id} item={r} selected={sel === r.id} select={setSel} remove={remove} />)}</tbody></table>
}
export function start(host) {
  const root = createRoot(host); flushSync(() => root.render(<App />))
  const s = f => flushSync(() => api.setRows(f))
  return { run: n => flushSync(() => { api.setRows(build(n)); api.setSel(0) }), add: n => s(d => [...d, ...build(n)]), update: () => s(d => d.map((r, i) => i % 10 ? r : { ...r, label: r.label + ' !!!' })), swap: () => s(d => { d = [...d]; [d[1], d[998]] = [d[998], d[1]]; return d }), clear: () => s([]), flush: () => flushSync(() => {}) }
}
