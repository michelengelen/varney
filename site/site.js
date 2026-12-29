// Mounts the live parts of the page: the day and night button, search, the copy buttons and the
// counters. All of them are Varney components, see `parts/`. A component can't reach the clipboard
// or load a file, so it sends a message, and the answer is here. The pages can be read without this.
import { mount } from './varney.js'

const near = file => new URL(file, import.meta.url)
const wait = ms => new Promise(done => setTimeout(done, ms))

let index
const load = async () => {
  const answer = await fetch(near('search.txt'))
  if (!answer.ok) throw new Error(`The search index is missing: ${answer.status}`)
  return answer.text()
}

// What each part may ask for. `box` is where it is on the page.
const ANSWERS = {
  flip: {
    flip() {
      const root = document.documentElement, now = root.classList.contains('night') ? 'day' : 'night'
      root.className = now
      try { localStorage.setItem('varney-theme', now) } catch { /* It just won't be remembered. */ }
    },
  },
  copy: {
    async copy(app, box) {
      await navigator.clipboard.writeText(box.parentElement.querySelector('code').textContent)
      app.send('copied', 'yes')
      await wait(1500)
      app.send('copied', 'no')
    },
  },
  search: {
    async left(app, box) {
      await wait(0)
      if (!box.contains(document.activeElement)) app.send('close')
    },
    open(app, box, payload) {
      const [id, ...keys] = payload.split(' '), held = key => keys.includes(key)
      document.getElementById(id).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, metaKey: held('meta'), ctrlKey: held('ctrl'), shiftKey: held('shift') }))
    },
    async load(app) {
      index ??= load()
      try { app.send('index', await index) } catch (error) { index = null; throw error }
    },
    go(app, box, href) { location.href = href },
    show(app, box, id) { document.getElementById(id)?.scrollIntoView({ block: 'nearest' }) },
  },
}

async function start() {
  const answer = await fetch(near('live.wasm'))
  if (!answer.ok) throw new Error(`The live parts are missing: ${answer.status}`)
  // Some servers don't know the type, and then the browser refuses to compile while it loads.
  const streams = answer.headers.get('content-type')?.startsWith('application/wasm')
  return (await (streams ? WebAssembly.instantiateStreaming(answer, {}) : WebAssembly.instantiate(await answer.arrayBuffer(), {}))).instance
}

const boxes = [...document.querySelectorAll('[data-live]')], apps = {}
let instance
try { instance = await start() } catch (error) {
  // Day and night can do without. What can't work is better not there.
  for (const box of boxes) {
    if (box.dataset.live === 'flip') { box.addEventListener('click', ANSWERS.flip.flip); box.inert = false }
    if (['copy', 'search'].includes(box.dataset.live)) box.hidden = true
  }
  throw error
}
let clicked = false
for (const box of boxes) {
  const entry = box.dataset.live
  const app = apps[entry] = await mount(instance, box, {
    entry,
    onMessage(name, payload) { return ANSWERS[entry][name](app, box, payload) },
    // The line below the counters says how little a click takes.
    onUpdate: entry !== 'counters' ? null : ({ ran, edits }) => { if (clicked) apps.ran.send('ran', `${ran} ${edits}`) },
  })
  if (entry === 'counters') box.addEventListener('click', event => { clicked = event.target.closest('button') !== null }, true)
  box.inert = false
}
