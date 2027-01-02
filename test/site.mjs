// Opens every page of the built website, below a folder as on GitHub Pages, and tries what can be clicked.
import { createServer } from 'node:http'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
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
// Parts that do something are inert until they are mounted.
const awake = page => page.waitForFunction(() => document.querySelector('[data-live]') && !document.querySelector('[inert]'))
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
    if (!to.endsWith('.html')) { assert(existsSync(new URL(to.slice(base.length), docs)), `nothing at ${to}`); continue }
    assert(ids.has(to), `nothing at ${to}`)
    if (id) assert(ids.get(to).includes(id), `nothing at ${link}`)
  }
  console.log('    outside links: ' + [...links].filter(l => !l.startsWith(base)).join(' '))
})
await check('links between the page sources work on GitHub too', async () => {
  const sources = new URL('../site/pages/', import.meta.url)
  // As GitHub names headings. The site leaves out the number in front, so a link to a numbered one would work in one place only.
  const headings = file => [...readFileSync(file, 'utf8').matchAll(/^## (.+)$/gm)].map(([, h]) => h.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s/g, '-'))
  for (const file of readdirSync(sources)) for (const [, link] of readFileSync(new URL(file, sources), 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^https?:/.test(link)) continue
    const [to, id] = link.split('#'), target = new URL(to || file, sources)
    assert(existsSync(target), `${file} links to ${link}, which is not in the repository`)
    if (id) assert(headings(target).includes(id), `${file} links to ${link}, but there is no such heading`)
  }
})
await check('nothing in the page sources got lost on the way', async () => {
  const sources = new URL('../site/pages/', import.meta.url)
  for (const file of readdirSync(sources)) {
    const page = await open(file.replace('.md', '.html'), { javaScriptEnabled: false }), count = selector => page.locator(`.text ${selector}`).count()
    // Code first, since it may look like the rest.
    const all = readFileSync(new URL(file, sources), 'utf8'), code = [...all.matchAll(/^```(.*)\n([\s\S]*?)^```$/gm)].filter(([, info]) => !info.endsWith('hidden'))
    const text = all.replace(/^```.*\n[\s\S]*?^```$/gm, ''), lines = start => text.split('\n').filter(l => start.test(l)).length
    const want = { h2: lines(/^## /), li: lines(/^- /), '.note': lines(/^> \[!/), tr: lines(/^\|/) - lines(/^\|-/), '.code': code.length }
    for (const [selector, n] of Object.entries(want)) assert.equal(await count(selector), n, `${file} has ${n} times ${selector}`)
    const words = s => s.replace(/<!-- given: .* -->/g, '').replace(/\]\([^)]*\)/g, '').replace(/\[!\w+\]/g, '').match(/[A-Za-z]{3,}/g).sort().join(' ')
    const shown = await page.locator('.text').evaluate(x => { for (const b of x.querySelectorAll('.copy')) b.remove(); return [...x.querySelectorAll('h1, h2, p, li, th, td, pre')].map(e => e.textContent).join('\n') })
    assert.equal(words(shown), words(text + code.map(([, , c]) => c).join('\n')), `${file} has other words than its source`)
    await page.context().close()
  }
})
await check('a move in the town runs two components, with the mouse, the keys and a finger', async () => {
  const page = await open('index.html'), town = page.locator('.town'), said = async () => (await page.locator('.tally').innerText()).replace(/\s+/g, ' ')
  const at = () => page.evaluate(() => { const all = [...document.querySelectorAll('.town i')], here = all.filter(i => i.className === 'here'); return here.length === 1 && all.length === 1000 ? all.indexOf(here[0]) : null })
  await awake(page)
  assert.equal(await said(), 'One move runs 2 components. React without memo: 1,001')
  for (const n of [7, 404, 999]) { await town.locator('i').nth(n).hover(); assert.equal(await at(), n) }
  assert.equal(await said(), '3 moves ran 6 components. React without memo: 3,003')
  // Out of the town, and back to where he is.
  await page.locator('h1').hover(); await town.locator('i').nth(999).hover()
  assert.match(await said(), /^3 moves/, 'a move to nowhere counts')
  await town.focus(); await page.keyboard.press('ArrowRight'); assert.equal(await at(), 0)
  await page.keyboard.press('ArrowLeft'); assert.equal(await at(), 999)
  console.log('    ' + await said())
  assert.equal(await said(), '5 moves ran 10 components. React without memo: 5,005')
  // While he flies he covers no window but his own, and he is in full size when he stays.
  await town.locator('i').nth(404).hover()
  const sizes = await page.evaluate(() => {
    const here = document.querySelector('.town .here'), land = document.querySelector('.town').getAnimations({ subtree: true }).find(a => a.animationName === 'land')
    const size = () => { const s = getComputedStyle(here, '::after'); return parseFloat(s.width) * (s.scale === 'none' ? 1 : +s.scale) }
    land.pause(); land.currentTime = 200; const flies = size(); land.finish()
    return [flies <= here.offsetWidth + 1, size()]
  })
  assert.deepEqual(sizes, [true, 40])
  // The page shows the code that runs.
  const source = readFileSync(new URL('../site/parts/town.blood', import.meta.url), 'utf8'), shown = await page.locator('#town pre').allTextContents()
  assert.equal(shown.length, 2)
  for (const [k, name] of ['Town', 'Window'].entries()) assert(source.includes(shown[k]) && shown[k].includes(`struct ${name} `) && shown[k].endsWith('\n    }\n}') && shown[k].includes(`impl varney.Component for ${name} `), `the code of ${name} is not whole`)
  for (const pre of await page.locator('#town pre').all()) assert(await pre.evaluate(x => x.scrollWidth <= x.clientWidth), 'the code is cut off')
  // All houses in a row on a wide screen, and five and five on a phone.
  const rows = p => p.evaluate(() => Object.values(Object.groupBy(document.querySelectorAll('.house'), h => Math.round(h.getBoundingClientRect().bottom))).map(r => r.length))
  for (const [width, want] of [[1280, [10]], [820, [10]], [560, [10]], [480, [5, 5]], [390, [5, 5]], [320, [5, 5]]]) { await page.setViewportSize({ width, height: 850 }); assert.deepEqual(await rows(page), want, `houses at ${width}`) }
  // The numbers grow, and nothing below them moves.
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 850 }); await page.reload(); await awake(page)
    const height = () => page.locator('.tally').evaluate(x => x.offsetHeight), before = await height()
    for (let n = 0; n < 12; n++) await town.locator('i').nth(n * 7).hover()
    assert.match(await said(), /^12 moves/); assert.equal(await height(), before, `the tally grows at ${width}`)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' }); assert.equal(await town.locator('i').first().evaluate(x => getComputedStyle(x).transitionDuration), '0s')
  assert.equal(await page.evaluate(() => document.querySelector('.town').getAnimations({ subtree: true }).length), 0)
  const phone = await open('index.html', { viewport: { width: 390, height: 850 }, hasTouch: true, isMobile: true })
  await awake(phone); await phone.locator('.town i').nth(640).tap()
  assert.match((await phone.locator('.tally').innerText()).replace(/\s+/g, ' '), /^1 move ran 2 components\./)
})
await check('day and night are remembered on other pages', async () => {
  const page = await open('index.html', { colorScheme: 'dark' })
  await page.getByRole('button', { name: 'Switch to Day' }).click()
  await page.getByRole('link', { name: 'Docs' }).click()
  await page.waitForURL('**/quick-start.html')
  assert.equal(await page.evaluate(() => document.documentElement.className), 'day')
  await page.getByRole('button', { name: 'Switch to Night' }).click()
  assert.equal(await page.evaluate(() => document.documentElement.className), 'night')
})
await check('a copy button copies the code next to it, and says so', async () => {
  const page = await open('state.html', { permissions: ['clipboard-read', 'clipboard-write'] })
  const code = page.locator('.code').nth(1), button = code.getByRole('button')
  await code.hover(); await button.click()
  await page.waitForFunction(() => document.querySelectorAll('.copy')[1].textContent === 'Copied')
  assert.deepEqual(await page.locator('.copy', { hasText: 'Copied' }).count(), 1)
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await code.locator('code').textContent())
  await page.waitForFunction(() => document.querySelectorAll('.copy')[1].textContent === 'Copy')
})
await check('search finds headings and text, by keyboard too', async () => {
  const page = await open('gaps.html'), field = page.getByRole('combobox', { name: 'Search the docs' }), results = page.getByRole('option')
  await field.fill('hydration')
  await page.locator('.found a').first().waitFor()
  assert((await page.locator('.found').innerText()).includes('HTML and tests'))
  await field.fill('list')
  await results.nth(7).waitFor()
  const chosen = () => results.evaluateAll(all => all.map(a => a.ariaSelected === 'true' ? a.id : '').join(''))
  for (const [key, id] of [['ArrowDown', 'found-1'], ['ArrowDown', 'found-2'], ['ArrowUp', 'found-1'], ['ArrowUp', '']]) {
    await page.keyboard.press(key)
    assert.equal(await chosen(), id); assert.equal(await field.getAttribute('aria-activedescendant'), id)
  }
  for (let k = 0; k < 9; k++) await page.keyboard.press('ArrowDown')
  assert.equal(await chosen(), 'found-8')
  await page.waitForFunction(() => { const list = document.querySelector('.found').getBoundingClientRect(), last = document.querySelector('#found-8').getBoundingClientRect(); return last.bottom <= list.bottom + 1 })
  assert.equal(await page.evaluate(() => document.activeElement.id), 'find')
  await field.fill('sort')
  await page.waitForFunction(() => document.querySelector('.found a')?.textContent.includes('Change a list'))
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
  await page.waitForURL('**/lists.html#change-a-list')
  await field.fill('zebra'); await page.getByText('Nothing found').waitFor()
  await page.keyboard.press('Escape'); assert(await page.locator('.found').isHidden())
  await field.fill('show a list'); await results.first().click()
  await page.waitForURL('**/lists.html#show-a-list')
  await page.locator('.found').waitFor({ state: 'hidden' })
  await field.fill('effect'); await results.first().waitFor()
  await page.locator('h1').click(); await page.locator('.found').waitFor({ state: 'hidden' })
  // Back in the field, Enter still goes to the best result.
  await field.fill('make html'); await results.first().waitFor(); await page.locator('h1').click(); await page.locator('.found').waitFor({ state: 'hidden' })
  await field.focus(); await page.keyboard.press('Enter'); await page.waitForURL('**/html-and-tests.html#make-html')
})
await check('search keeps out of the way', async () => {
  const page = await open('gaps.html', { viewport: { width: 1280, height: 600 } }), field = page.locator('#find'), found = page.locator('.found'), results = page.locator('.found a')
  // A list that scrolls is no stop for the Tab key.
  await field.fill('list'); await results.nth(7).waitFor()
  assert(await found.evaluate(list => list.scrollHeight > list.clientHeight))
  await page.keyboard.press('Tab'); await found.waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(() => document.activeElement.className), 'flip')
  // A screen reader may put the focus on a result.
  await field.fill('list'); await results.first().waitFor(); await results.nth(1).evaluate(a => a.focus()); await page.waitForTimeout(50)
  assert(await found.isVisible())
  await page.locator('h1').click(); await found.waitFor({ state: 'hidden' })
  await field.fill('sort\u00a0list'); await results.first().waitFor()
  // A new tab, as with any link.
  await page.keyboard.press('ArrowDown')
  const [tab] = await Promise.all([page.context().waitForEvent('page', { timeout: 5000 }), page.keyboard.press('ControlOrMeta+Enter')])
  assert.match(tab.url(), /lists\.html#/); assert.match(page.url(), /gaps\.html$/); await tab.close()
  const took = await field.evaluate(input => { input.value = 'the list and a state '.repeat(100); const from = performance.now(); input.dispatchEvent(new InputEvent('input', { bubbles: true })); return performance.now() - from })
  assert(took < 100, `a long text takes ${took} ms`)
})
await check('the site works with a server that does not know WebAssembly, and can be read when the file is missing', async () => {
  for (const missing of [false, true]) {
    const page = await (await browser.newContext({ colorScheme: 'dark' })).newPage()
    await page.route('**/live.wasm', async route => missing ? route.fulfill({ status: 500 }) : route.fulfill({ body: readFileSync(new URL('live.wasm', docs)), contentType: 'application/octet-stream' }))
    await page.goto(base + 'state.html')
    await page.waitForFunction(() => !document.querySelector('[data-live=flip]').inert)
    await page.locator('.flip').click()
    assert.equal(await page.evaluate(() => document.documentElement.className), 'day')
    assert.equal(await page.locator('#find').isVisible(), !missing)
    await page.context().close()
  }
})
await check('a wrong address shows the way back, however deep', async () => {
  const page = await open('a/b/c')
  await page.getByRole('link', { name: 'Open the quick start' }).click()
  await page.waitForURL(home + 'quick-start.html')
})
await check('the pages can be read without JavaScript', async () => {
  const page = await open('state.html', { javaScriptEnabled: false })
  assert((await page.locator('main').innerText()).includes('State and signals'))
  assert.equal(await page.locator('[data-live]:not([inert])').count(), 0, 'a button that does nothing can be clicked')
})
// The wrong address itself is reported as an error, which is right.
assert.deepEqual([...new Set(wrong)].filter(w => !w.startsWith('a/b/c')), [])
console.log(`${passed} passed`)
await browser.close(); server.close()
