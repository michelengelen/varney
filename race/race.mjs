// Times each library on the same table in Chromium: node race.mjs [libraries] [rounds] [passes]
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright')
const types = { html: 'text/html', js: 'text/javascript', wasm: 'application/wasm' }
// These two headers give the page a clock of 5 instead of 100 microseconds.
const server = createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; try { const b = await readFile("." + p); r.writeHead(200, { "content-type": types[p.split(".").pop()], "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" }).end(b) } catch { r.writeHead(404).end() } }).listen(0)
const libs = (process.argv[2] ?? 'vanilla,tuned,varney,vapor,ripple,solid,ivi,svelte,inferno,octane,react').split(','), rounds = +(process.argv[3] ?? 12), passes = +(process.argv[4] ?? 2)
const all = {}
const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] })
for (let p = 0; p < passes; p++) for (const lib of p % 2 ? [...libs].reverse() : libs) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
  page.on('pageerror', e => console.log(lib, String(e)))
  await page.goto(`http://localhost:${server.address().port}/race.html?lib=${lib}`)
  await page.waitForFunction('window.ready', null, { timeout: 15000 })
  await page.evaluate('race(4)')
  const got = await page.evaluate(`race(${rounds})`)
  for (const k in got) ((all[lib] ??= {})[k] ??= []).push(...got[k])
  await page.close()
}
await browser.close(); server.close()
const med = a => { a = [...a].sort((x, y) => x - y); return a[a.length >> 1] }
const ops = Object.keys(all[libs[0]])
for (const [i, title] of [[0, 'script ms (median)'], [1, 'script + style + layout ms']]) {
  console.log('\n' + title.padEnd(26) + libs.map(l => l.padStart(9)).join(''))
  for (const op of ops) console.log(op.padEnd(26) + libs.map(l => med(all[l][op].map(v => v[i])).toFixed(3).padStart(9)).join(''))
  const geo = l => Math.exp(ops.reduce((s, op) => s + Math.log(Math.max(.005, med(all[l][op].map(v => v[i]))) / Math.max(.005, med(all[libs[0]][op].map(v => v[i])))), 0) / ops.length)
  console.log(`geo. mean vs ${libs[0]}`.padEnd(26) + libs.map(l => (geo(l).toFixed(2) + 'x').padStart(9)).join(''))
}
await writeFile('dist/last.json', JSON.stringify(all))
