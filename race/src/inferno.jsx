import { render, linkEvent, rerender } from 'inferno'
import { build } from './data.js'
let rows = [], sel = null, at
const pick = id => { sel = id; draw() }
const drop = id => { rows = rows.filter(r => r.id !== id); draw() }
const cross = <span className="glyphicon glyphicon-remove" aria-hidden="true" />
const Row = ({ d, id, label }) => <tr className={d ? 'danger' : null}><td className="col-md-1" $HasTextChildren>{id}</td><td className="col-md-4"><a onClick={linkEvent(id, pick)} $HasTextChildren>{label}</a></td><td className="col-md-1"><a onClick={linkEvent(id, drop)} $HasVNodeChildren>{cross}</a></td><td className="col-md-6" /></tr>
const should = (a, b) => a.d !== b.d || a.label !== b.label
const draw = () => render(<table className="table"><tbody $HasKeyedChildren>{rows.map(r => <Row key={r.id} id={r.id} label={r.label} d={r.id === sel} onComponentShouldUpdate={should} />)}</tbody></table>, at)
export function start(host) {
  at = host; draw()
  const f = g => n => { g(n); draw() }
  return { run: f(n => { rows = build(n); sel = null }), add: f(n => { rows = [...rows, ...build(n)] }), update: f(() => { rows = rows.map((r, i) => i % 10 ? r : { id: r.id, label: r.label + ' !!!' }) }), swap: f(() => { rows = [...rows]; [rows[1], rows[998]] = [rows[998], rows[1]] }), clear: f(() => { rows = [] }), flush: rerender }
}
