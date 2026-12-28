// 500 apps on one page that share one instance: node test/many.mjs
import assert from 'node:assert/strict'
import { open } from './serve.mjs'
const { page, errors, close } = await open('page.html?app=demo')
assert.deepEqual(await page.evaluate(async () => {
  const { mount } = await import('../varney/js/varney.js')
  const { instance } = await WebAssembly.instantiateStreaming(fetch('../dist/demo.wasm'), {})
  const boxes = []
  for (let i = 0; i < 500; i++) { const box = document.createElement('div'); document.body.append(box); await mount(instance, box); boxes.push(box) }
  const plus = i => [...boxes[i].querySelectorAll('button')].find(b => b.textContent === '+')
  for (let i = 0; i < 500; i++) for (let k = 0; k < i % 7; k++) plus(i).click()
  return boxes.filter((box, i) => box.querySelector('.amount').textContent !== String(1 + i % 7)).length
}), 0)
assert.deepEqual(errors, [])
console.log('500 apps on one page keep apart')
await close()
