// Serves the project folder and opens Chromium. Needs the `playwright` npm package.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright')
const types = { html: 'text/html', js: 'text/javascript', wasm: 'application/wasm' }
export async function open(path) {
  const server = createServer(async (req, res) => {
    const file = new URL(req.url, 'http://x').pathname
    try { const body = await readFile(new URL('..' + file, import.meta.url)); res.writeHead(200, { 'content-type': types[file.split('.').pop()] ?? 'text/plain' }).end(body) } catch { res.writeHead(404).end() }
  }).listen(0)
  const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] }), page = await browser.newPage(), errors = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto(`http://localhost:${server.address().port}/test/${path}`)
  await page.waitForFunction('window.ready', null, { timeout: 15000 })
  return { page, errors, async close() { await browser.close(); server.close() } }
}
