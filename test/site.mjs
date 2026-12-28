// Opens every page of the built website, below a folder as on GitHub Pages, and tries what can be clicked.
import { createServer } from 'node:http'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright')

const docs = new URL('../docs/', import.meta.url), types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', wasm: 'application/wasm', woff2: 'font/woff2' }
const server = createServer((q, r) => {
  const path = decodeURIComponent(q.url.split('?')[0]).replace(/^\/(varney\/)?/, '') || 'index.html'
  try { r.setHeader('content-type', types[path.split('.').pop()] ?? ''); r.end(readFileSync(new URL(path, docs))) }
  catch { r.statusCode = 404; r.setHeader('content-type', 'text/html'); r.end(readFileSync(new URL('404.html', docs))) }
}).listen(0)
const home = `http://localhost:${server.address().port}/`, base = home + 'varney/', shots = process.argv[2]
const browser = await chromium.launch(), wrong = []
let passed = 0
const check = async (name, f) => { await f(); console.log('ok  ' + name); passed++ }
const open = async (file, options = {}) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 850 }, ...options })).newPage()
  page.on('pageerror', e => wrong.push(`${file}: ${e.message}`))
  page.on('console', m => m.type() === 'error' && wrong.push(`${file}: ${m.text()} ${m.location().url}`))
  page.on('request', q => q.url().startsWith(home) || q.url().startsWith('data:') || wrong.push(`${file} asks ${q.url()}`))
  await page.goto(base + file)
  return page
}
const pages = readdirSync(docs).filter(f => f.endsWith('.html') && f !== '404.html')

await check(`${pages.length} pages load without errors, fit a phone, and every link leads somewhere`, async () => {
  const links = new Set(), ids = new Map()
  for (const file of pages) for (const width of [1280, 390]) for (const colorScheme of ['dark', 'light']) {
    const page = await open(file, { viewport: { width, height: 850 }, colorScheme, reducedMotion: 'reduce' })
    await page.waitForLoadState('networkidle')
    const seen = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length,
      broken: [...document.images].filter(i => i.complete && !i.naturalWidth && i.offsetParent).map(i => i.src),
      ids: [...document.querySelectorAll('[id]')].map(e => e.id), links: [...document.links].map(a => a.href),
    }))
    assert.equal(seen.over, 0, `${file} at ${width} is ${seen.over} px too wide`)
    assert.deepEqual(seen.broken, []); assert.equal(seen.h1, 1); assert.equal(new Set(seen.ids).size, seen.ids.length, `${file} has an id twice`)
    ids.set(base + file, seen.ids); seen.links.forEach(l => links.add(l))
    if (shots) await page.screenshot({ path: `${shots}/${file.replace('.html', '')}-${width}-${colorScheme}.png`, fullPage: true })
    await page.context().close()
  }
  for (const link of links) {
    if (!link.startsWith(base)) continue
    const [to, id] = link.split('#')
    if (to.endsWith('.js')) continue
    assert(ids.has(to), `nothing at ${to}`)
    if (id) assert(ids.get(to).includes(id), `nothing at ${link}`)
  }
  console.log('    outside links: ' + [...links].filter(l => !l.startsWith(base)).join(' '))
})
await check('the counters on the home page run on Varney', async () => {
  const page = await open('index.html')
  await page.locator('#counters button:enabled').nth(1).click()
  await page.locator('#counters button').nth(1).click()
  assert.deepEqual(await page.locator('#counters p').allInnerTexts(), ['A is at 0', 'B is at 2'])
  const said = await page.locator('#ran').innerText()
  console.log('    ' + said)
  assert.match(said, /ran 1 component /)
})
await check('day and night are remembered on other pages', async () => {
  const page = await open('index.html', { colorScheme: 'dark' })
  await page.getByRole('button', { name: 'Switch to Day' }).click()
  await page.getByRole('link', { name: 'Docs' }).click()
  await page.waitForURL('**/quick-start.html')
  assert.equal(await page.evaluate(() => document.documentElement.className), 'day')
})
await check('search finds headings and text, by keyboard too', async () => {
  const page = await open('gaps.html')
  await page.getByRole('searchbox').fill('hydration')
  await page.locator('.found a').first().waitFor()
  assert((await page.locator('.found').innerText()).includes('HTML and tests'))
  await page.getByRole('searchbox').fill('sort')
  await page.waitForFunction(() => document.querySelector('.found a')?.textContent.includes('Change a list'))
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
  await page.waitForURL('**/lists.html#change-a-list')
  await page.getByRole('searchbox').fill('zebra'); await page.getByText('Nothing found').waitFor()
  await page.keyboard.press('Escape'); assert(await page.locator('.found').isHidden())
})
await check('a wrong address shows the way back, however deep', async () => {
  const page = await open('a/b/c')
  await page.getByRole('link', { name: 'Open the quick start' }).click()
  await page.waitForURL(home + 'quick-start.html')
})
await check('the pages can be read without JavaScript', async () => {
  const page = await open('state.html', { javaScriptEnabled: false })
  assert((await page.locator('main').innerText()).includes('State and signals'))
})
// The wrong address itself is reported as an error, which is right.
assert.deepEqual([...new Set(wrong)].filter(w => !w.startsWith('a/b/c')), [])
console.log(`${passed} passed`)
await browser.close(); server.close()
