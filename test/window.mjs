// Scrolls through 100,000 rows in Chromium: node test/window.mjs
import assert from 'node:assert/strict'
import { open } from './serve.mjs'
const { page, errors, close } = await open('page.html?app=demo&entry=rows')
await page.addStyleTag({ content: '.row{height:44px;overflow:hidden;font:12px sans-serif}' })
const result = await page.evaluate(async () => {
  const app = window.app, box = document.querySelector('.many')
  const frame = () => new Promise(done => requestAnimationFrame(() => setTimeout(done)))
  const t = performance.now(); app.send('fill', '100000'); const fill = performance.now() - t
  const press = name => [...document.querySelectorAll('.tools button')].find(b => b.textContent === name).click()
  let most = 0, seed = 7
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n
  // What is really visible at the top, middle and bottom of the box, by asking the browser.
  const at = y => { const r = box.getBoundingClientRect(); return document.elementFromPoint(r.left + 20, r.top + y)?.closest('.row')?.firstChild.textContent }
  const check = (count, id, say) => {
    for (const y of [1, 200, 390]) {
      const place = Math.floor((box.scrollTop + y) / 44)
      const want = place < count ? String(id(place)) : undefined
      if (at(y) !== want) throw new Error(`${say}: at ${box.scrollTop}+${y} is row ${at(y)}, not ${want}`)
    }
    most = Math.max(most, box.querySelectorAll('.row').length)
  }
  await frame(); check(100000, p => p + 1, 'top')
  let draws = 0, steps = 0
  for (let i = 0; i < 150; i++) { box.scrollTop = i % 3 ? box.scrollTop + rnd(300) - 100 : rnd(4400000); const n = window.stats.length; await frame(); await frame(); check(100000, p => p + 1, 'scroll ' + i); steps++; draws += window.stats.slice(n).reduce((s, x) => s + x.ran, 0) }
  press('Reverse all'); await frame(); check(100000, p => 100000 - p, 'reversed')
  box.scrollTop = 4399000; await frame(); await frame(); check(100000, p => 100000 - p, 'near the end')
  app.send('keep', '50'); await frame(); await frame(); await frame(); check(50, p => 50 - p, 'cut to 50')
  app.send('keep', '3'); await frame(); await frame(); await frame(); check(3, p => 3 - p, 'cut to 3')
  app.send('keep', '0'); await frame(); check(0, p => p, 'empty')
  app.send('fill', '100000'); await frame()
  box.scrollTop = 0; await frame(); await frame()
  const timed = async name => { const c = performance.now(); press(name); const t = performance.now() - c; await frame(); return +t.toFixed(1) }
  const sort = await timed('Sort by name'), reverse = await timed('Reverse all'), half = await timed('Remove every other')
  if (at(1) !== '99999') throw new Error('sorted and reversed, the first row is ' + at(1))
  const s = performance.now(); for (let i = 0; i < 200; i++) { box.scrollTop = i * 100; box.dispatchEvent(new Event('scroll')) } const scroll = (performance.now() - s) / 200
  return { fillMs: fill.toFixed(1), rowsOnPage: most, componentsPerScroll: (draws / steps).toFixed(1), sortMs: sort, reverseMs: reverse, removeHalfMs: half, scrollMs: scroll.toFixed(3) }
})
console.log(result)
assert.deepEqual(errors, [])
await close()
