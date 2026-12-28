import { useState, useCallback, memo, createRoot, flushSync } from 'octane'
import { build } from './data.js'
function RowView({ item, selected, select, remove }: any) {
  return <tr className={selected ? 'danger' : ''}><td className="col-md-1">{item.id}</td><td className="col-md-4"><a onClick={() => select(item.id)}>{item.label}</a></td><td className="col-md-1"><a onClick={() => remove(item.id)}><span className="glyphicon glyphicon-remove" aria-hidden="true" /></a></td><td className="col-md-6" /></tr>
}
const Row = memo(RowView)
let api: any
function App() {
  const [rows, setRows] = useState<any[]>([]), [sel, setSel] = useState(0)
  const remove = useCallback((id: number) => setRows(d => d.filter(x => x.id !== id)), [])
  api = { setRows, setSel }
  return <table className="table"><tbody>{rows.map(r => <Row key={r.id} item={r} selected={sel === r.id} select={setSel} remove={remove} />)}</tbody></table>
}
export function start(host: any) {
  const root = createRoot(host); flushSync(() => root.render(<App />))
  const s = (f: any) => flushSync(() => api.setRows(f))
  return { run: (n: number) => flushSync(() => { api.setRows(build(n)); api.setSel(0) }), add: (n: number) => s((d: any) => [...d, ...build(n)]), update: () => s((d: any) => d.map((r: any, i: number) => i % 10 ? r : { ...r, label: r.label + ' !!!' })), swap: () => s((d: any) => { d = [...d]; [d[1], d[998]] = [d[998], d[1]]; return d }), clear: () => s([]), flush: () => flushSync(() => {}) }
}
