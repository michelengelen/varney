// Drives the demo in Chromium: node test/browser.mjs
import assert from 'node:assert/strict'
import { open } from './serve.mjs'
const { page, errors, close } = await open('page.html?app=demo')
const names = () => page.locator('li label span').allTextContents()
const last = () => page.evaluate('window.stats.at(-1)')
const row = name => page.locator('li', { hasText: name })
let passed = 0
const check = async (title, f) => { await f(); passed++; console.log('ok  ' + title) }

await check('draws the list', async () => {
  assert.deepEqual(await names(), ['Rye bread', 'Apples', 'Oat milk', 'Coffee'])
  assert.equal(await row('Oat milk').locator('input').isChecked(), true)
  assert.deepEqual(await page.evaluate('window.log'), ['title=3 left to buy'])
})
await check('a click in one row runs one component', async () => {
  await row('Apples').getByText('+').click()
  await row('Apples').getByText('+').click()
  assert.equal(await row('Apples').locator('.amount').textContent(), '3')
  assert.deepEqual(await last(), { ran: 1, edits: 1 })
})
await check('reordering keeps DOM nodes, focus and row state, and runs no row', async () => {
  await page.evaluate(() => { window.kept = [...document.querySelectorAll('li')] })
  await row('Coffee').locator('input').focus()
  await page.evaluate(() => document.querySelector('.tools button').click())
  assert.deepEqual(await names(), ['Coffee', 'Oat milk', 'Apples', 'Rye bread'])
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('li')].every((li, i) => li === window.kept[3 - i])), true)
  assert.equal(await row('Apples').locator('.amount').textContent(), '3')
  assert.equal(await row('Coffee').locator('input').evaluate(el => el === document.activeElement), true)
  assert.deepEqual(await last(), { ran: 1, edits: 3 })
})
await check('typing runs only the form', async () => {
  const field = page.getByPlaceholder('Add something')
  assert.equal(await page.getByText('Add', { exact: true }).isDisabled(), true)
  await field.pressSequentially('Käse <b>🧀')
  assert.equal((await last()).ran, 1)
  await field.press('Enter')
  assert.equal((await names()).at(-1), 'Käse <b>🧀')
  assert.equal(await field.inputValue(), '')
  assert.match(page.url(), /page\.html\?app=demo$/)
})
await check('checking an item updates the count and runs the effect', async () => {
  await row('Apples').locator('input').check()
  assert.equal(await page.locator('.head p').textContent(), '3 of 5 left')
  assert.equal(await page.evaluate('window.log.at(-1)'), 'title=3 left to buy')
  assert.equal(await row('Apples').getAttribute('class'), 'done')
})
await check('sorting and clearing', async () => {
  await page.getByText('Sort A to Z').click()
  assert.deepEqual(await names(), ['Apples', 'Coffee', 'Käse <b>🧀', 'Oat milk', 'Rye bread'])
  await page.getByText('Clear bought').click()
  assert.deepEqual(await names(), ['Coffee', 'Käse <b>🧀', 'Rye bread'])
})
await check('a message from the page reaches one component', async () => {
  await page.evaluate(() => { window.app.send('tick'); window.app.send('tick') })
  assert.equal(await page.locator('.clock').textContent(), 'open for 2 s')
  assert.deepEqual(await last(), { ran: 1, edits: 1 })
})
assert.deepEqual(errors, [])
console.log(`${passed} passed`)
await close()
