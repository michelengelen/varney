import { build } from './data.js'
const t = document.createElement('template')
t.innerHTML = '<tr><td class="col-md-1"> </td><td class="col-md-4"><a> </a></td><td class="col-md-1"><a><span class="glyphicon glyphicon-remove" aria-hidden="true"></span></a></td><td class="col-md-6"></td></tr>'
export function start(host) {
  host.innerHTML = '<table class="table"><tbody></tbody></table>'
  const body = host.querySelector('tbody'); let sel = null
  const add = rows => { const f = document.createDocumentFragment(); for (const r of rows) { const tr = t.content.firstChild.cloneNode(true); tr.firstChild.firstChild.data = r.id; tr.firstChild.nextSibling.firstChild.firstChild.data = r.label; f.append(tr) } body.append(f) }
  body.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; const tr = a.closest('tr'); if (a.parentNode === tr.children[1]) { if (sel) sel.className = ''; (sel = tr).className = 'danger' } else tr.remove() })
  return {
    run(n) { body.textContent = ''; sel = null; add(build(n)) }, add(n) { add(build(n)) },
    update() { const r = body.children; for (let i = 0; i < r.length; i += 10) r[i].children[1].firstChild.firstChild.data += ' !!!' },
    swap() { const a = body.children[1], b = body.children[998], n = a.nextSibling; body.insertBefore(a, b); body.insertBefore(b, n) },
    clear() { body.textContent = ''; sel = null },
  }
}
