// Random edits and clicks in Chromium. After each one the page must equal a fresh render:
//   node test/fuzz.mjs [runs] [steps]
import { open } from './serve.mjs'
const runs = +(process.argv[2] ?? 200), steps = +(process.argv[3] ?? 25)
const { page, errors, close } = await open('page.html?app=fuzz')
const batch = async ({ first, runs, steps }) => {
  const escape = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const write = node => {
    if (node.nodeType === 3) return escape(node.data)
    const kids = [...node.childNodes].map(write).join('')
    if (node.id === 'root') return kids
    const attrs = [...node.attributes].map(a => [a.name, a.value])
    if (node.tagName === 'INPUT') attrs.push(['value', node.value])
    return `<${node.localName}${attrs.map(([k, v]) => ` ${k}="${escape(v)}"`).sort().join('')}>${kids}${node.localName === 'input' ? '' : `</${node.localName}>`}`
  }
  // Blood's own HTML, with each tag's attributes in the same order.
  const tidy = html => html.replace(/<([a-z]+)((?: [a-z-]+="[^"]*")+)>/g, (_, tag, attrs) => `<${tag}${attrs.match(/ [a-z-]+="[^"]*"/g).sort().join('')}>`)
  let clicks = 0, typed = 0, nodes = 0, kept = 0, moved = 0
  for (let run = first; run < first + runs; run++) {
    const root = document.createElement('div'); root.id = 'root'; document.body.append(root)
    const app = await window.start(root)
    let seed = run * 7919 + 13
    const rnd = n => (seed = (seed * 48271) % 2147483647) % n
    const trace = []
    for (let step = 0; step < steps; step++) {
      const targets = [...root.querySelectorAll('[data-id]')]
      const fields = root.querySelectorAll('input')
      const kind = rnd(4)
      let expect = null
      const before = new Map([...root.querySelectorAll('div[data-id]')].map(x => [x.dataset.id, x]))
      if (kind === 0 && targets.length) {
        let t = targets[rnd(targets.length)]; expect = t.dataset.id; trace.push('click ' + expect); clicks++
        if (t.firstElementChild && rnd(2) && !t.firstElementChild.closest('[data-id]').isSameNode(t)) t = t; else if (t.localName === 'i') t = t.firstElementChild
        t.click()
      } else if (kind === 1 && fields.length) {
        const f = fields[rnd(fields.length)]; expect = 'typed' + step; trace.push('type'); typed++
        f.value = expect; f.dispatchEvent(new Event('input', { bubbles: true }))
      } else { const s = rnd(1e9); trace.push('step ' + s); try { app.send('step', String(s)) } catch (e) { return { failed: `run ${run} step ${step}: ${trace.slice(-3).join(', ')}: ${e.message}`, stack: String(e.cause?.stack).replace(/_[0-9a-f]{20,}|\$[0-9a-f]{20,}|wasm-function\[\d+\]:0x[0-9a-f]+/g, '').slice(0, 900) } } }
      const have = write(root), want = tidy(app.html())
      if (have !== want) return { failed: `run ${run} step ${step}: ${trace.slice(-3).join(', ')}`, have: have.slice(0, 1500), want: want.slice(0, 1500) }
      // Every view of the list shows the list.
      const all = root.querySelector('#list').textContent.split(' ').slice(0, -1), part = root.querySelector('#part')
      const [first, count] = part.title.split(' ').map(Number)
      for (const view of [...root.querySelectorAll('[title=all]'), part]) {
        const shown = [...view.querySelectorAll('[data-v]')].map(x => x.dataset.v).join(' ')
        const want = (view === part ? all.slice(first, first + count) : all).filter(x => x !== '-').join(' ')
        if (shown !== want) return { failed: `run ${run} step ${step}: ${trace.slice(-3).join(', ')}: the list is shown as ${shown} but is ${want}` }
      }
      if (/>(\d+)=(?!\1<)\d+</.test(have)) return { failed: `run ${run} step ${step}: state went to another component` }
      if (expect !== null && root.querySelector('#hit').textContent !== expect) return { failed: `run ${run} step ${step}: ${trace.at(-1)} ran the handler of ${root.querySelector('#hit').textContent}`, have }
      for (const s of root.querySelectorAll('svg, svg *')) if (s.namespaceURI !== 'http://www.w3.org/2000/svg') return { failed: 'svg made as html' }
      for (const x of root.querySelectorAll('div[data-id]')) if (before.has(x.dataset.id)) { moved++; if (before.get(x.dataset.id) === x) kept++ }
      nodes += root.querySelectorAll('*').length
    }
    root.remove()
    // Every run has its own copy of the app, and the browser only has room for so many.
    if (run % 25 === 24) { await new Promise(done => setTimeout(done)); gc() }
  }
  return { runs, steps: runs * steps, clicks, typed, elements: nodes, keyedMoved: moved, keyedKept: kept }
}
const total = {}
let failed = false
for (let first = 0; first < runs && !failed; first += 250) {
  if (first) { await page.reload(); await page.waitForFunction('window.ready') }
  const result = await page.evaluate(batch, { first, runs: Math.min(250, runs - first), steps })
  if (result.failed) { console.log(result); failed = true } else for (const k in result) total[k] = (total[k] ?? 0) + result[k]
}
console.log(total, errors.slice(0, 3))
await close()
process.exit(failed || errors.length ? 1 : 0)
