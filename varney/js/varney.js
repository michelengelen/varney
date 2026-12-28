// The browser half of Varney: applies the DOM edits Blood writes and reports events back.
// Op numbers match varney/ops.blood, call numbers match varney/web.blood.

const OPEN = 0, EVENT = 1, MESSAGE = 2, UPDATE = 3, READ = 4, STATS = 5
const NONE = 0xffffffff, SAME = 0xffffffff, SKIP_BIT = 0x80000000
const SVG = 'http://www.w3.org/2000/svg'
const ready = new WeakSet()            // instances that have run before
// These never bubble, so the container has to catch them on the way down.
const NO_BUBBLE = new Set(['focus', 'blur', 'scroll', 'load', 'error', 'mouseenter', 'mouseleave'])
// Same list as NAMES in varney/ops.blood.
const NAMES = ('div span p a button input label ul li h1 h2 h3 table tbody thead tr td th form section main header footer nav ' +
  'svg img strong em code pre select option textarea class id style title href type value placeholder role aria-label ' +
  'disabled checked hidden click').split(' ')

/**
 * Mounts a Varney app.
 * @param {string | URL | Response | Promise<Response> | BufferSource | WebAssembly.Module | WebAssembly.Instance} app
 *   the built app or where it is; an instance can be mounted many times and shares its memory
 * @param {Element} container where to draw; anything in it is removed
 * @param {{ entry?: string, onMessage?: (name: string, payload: string) => void, onUpdate?: (stats: object) => void }} options
 *   `entry` is the app's `@export` name, for a file that holds several
 * @returns {Promise<{ send(name: string, payload?: string): void, html(): string }>}
 */
export async function mount(app, container, { entry = 'varney', onMessage = () => {}, onUpdate = null } = {}) {
  const { exports: blood } = await start(app)
  if (!ready.has(blood)) { ready.add(blood); blood.__wasm_call_ctors?.() }

  const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', { ignoreBOM: true })
  const names = [...NAMES]
  const nodes = [container]          // DOM id -> node
  const shapes = []                  // elements to copy
  const shown = new WeakMap()        // form field -> the value Blood wants
  const outbox = []                  // messages to the page, sent once drawing is done
  let buffer = 0, room = 0           // memory shared for data in either direction
  let ran = 0, edits = 0, dead = false, drawing = false

  function reserve(size) {
    if (size <= room) return
    if (room) blood.blood_free(buffer, room)
    room = Math.max(size, room * 2, 4096)
    buffer = blood.blood_alloc(room, 16) >>> 0
  }

  function call(op) {
    if (dead) return 0n
    try {
      return BigInt.asUintN(64, blood[entry](root, op, buffer, room))
    } catch (error) {
      dead = true
      throw new Error(`varney app stopped${trapPlace(blood)}`, { cause: error })
    }
  }

  // Numbers, then texts with their length in front.
  function send(op, head, texts) {
    let most = head.length * 4
    for (const text of texts) most += 4 + text.length * 3
    reserve(most)
    const view = new DataView(blood.memory.buffer, buffer, most)
    let at = 0
    for (const word of head) { view.setUint32(at, word, true); at += 4 }
    for (const text of texts) {
      const size = text ? encoder.encodeInto(text, new Uint8Array(blood.memory.buffer, buffer + at + 4, text.length * 3)).written : 0
      view.setUint32(at, size, true)
      at += 4 + size
    }
    return update(op)
  }

  // Has the app do something and brings the page up to date, all in one call. Returns what the
  // handlers said.
  function update(op) {
    const answer = call(op), high = Number(answer >> 30n), chars = Number(answer & 0x3fffffffn), words = high % 0x40000000
    if (words) {
      if (words + chars > room) { reserve(words + chars); call(READ) }
      draw(words, chars)
    }
    if (onUpdate) {
      const stats = call(STATS)
      const now = { ran: Number(stats >> 32n), edits: Number(stats & 0xffffffffn) }
      onUpdate({ ran: now.ran - ran, edits: now.edits - edits })
      ran = now.ran
      edits = now.edits
    }
    return Math.floor(high / 0x40000000)
  }

  // Last, so that nothing the page does with a message gets in the way.
  function tell() { if (outbox.length) for (const message of outbox.splice(0)) onMessage(...message) }

  function draw(words, chars) {
    // Moving a node takes its focus away. Give it back, and keep the app from hearing about it.
    const focused = document.activeElement
    drawing = true
    try {
      apply(new Uint32Array(blood.memory.buffer, buffer, words / 4), chars ? decoder.decode(new Uint8Array(blood.memory.buffer, buffer + words, chars)) : '')
      if (focused !== document.activeElement && container.contains(focused)) focused.focus({ preventScroll: true })
    } finally {
      drawing = false
    }
  }

  function apply(ops, text) {
    const end = ops.length
    let at = 0, from = 0
    let node = null                  // the selected node
    let parent = null, before = null // where new nodes go
    const places = []                // and where they went before that
    const selects = []
    const chars = n => text.substring(from, from += n)

    // An element word by word, up to its closing word.
    function build() {
      let x = null
      for (;;) switch (ops[at++]) {
        case 1: case 2: {
          const child = ops[at - 1] === 2 ? document.createElementNS(SVG, names[ops[at++]]) : document.createElement(names[ops[at++]])
          if (x) x.appendChild(child)
          x = child
          break
        }
        case 3: { const name = names[ops[at++]]; attribute(x, name, chars(ops[at++]), selects); break }
        case 4: x.appendChild(document.createTextNode(chars(ops[at++]))); break
        case 5: if (!x.parentNode) return x; x = x.parentNode
      }
    }

    while (at < end) {
      switch (ops[at++]) {
        case 6: { // Copies of a shape. The original gets the new values, then all of it is copied
          // in one call and goes straight to its place. Nothing is looked up in the copy.
          const shape = shapes[ops[at++]], { model, slots } = shape, wide = slots.length
          for (let k = ops[at++]; k; k--) {
            const id = ops[at++]
            for (let d = 0; d < wide; d++) {
              const size = ops[at++]
              if (size === SAME) continue
              const slot = slots[d]
              if (slot.name === null) slot.node.data = text.substring(from, from += size)
              else attribute(slot.node, slot.name, chars(size), selects)
            }
            const copy = model.cloneNode(true)
            copy.$varney = id
            nodes[id] = copy
            parent.insertBefore(copy, before)
          }
          break
        }
        case 7: { // one value of a copy
          const top = nodes[ops[at++]], slot = shapes[ops[at++]].values[ops[at++]]
          const x = slot.find(top), value = chars(ops[at++])
          if (slot.name === null) x.data = value
          else attribute(x, slot.name, value, selects)
          break
        }
        case 8: { places.push(parent, before); parent = nodes[ops[at++]]; const id = ops[at++]; before = id ? nodes[id] : null; break }
        case 9: before = places.pop(); parent = places.pop(); break
        case 10: node = nodes[ops[at++]]; break
        case 11: { // walk from a node with an id
          node = nodes[ops[at++]]
          for (let steps = ops[at++]; steps; steps--) { let k = ops[at++]; node = node.firstChild; while (k--) node = node.nextSibling }
          break
        }
        case 12: name_it(node, ops[at++]); break
        case 13: node.data = chars(ops[at++]); break
        case 14: { const name = names[ops[at++]]; attribute(node, name, chars(ops[at++]), selects); break }
        case 15: drop(node, names[ops[at++]]); break
        case 16: places.push(parent, before); parent = node; before = node.firstChild; break
        case 17: for (let k = ops[at++]; k; k--) before = before.nextSibling; break
        case 3: { const id = ops[at++], x = build(); name_it(x, id); parent.insertBefore(x, before); break }
        case 24: { const id = ops[at++], x = nodes[id] = document.createTextNode(chars(ops[at++])); parent.insertBefore(x, before); break }
        case 18: { // give the children of a node ids
          let x = nodes[ops[at++]].firstChild
          for (let k = ops[at++]; k; k--) x = x.nextSibling
          for (let word; (word = ops[at++]) !== NONE;) {
            if (word >= SKIP_BIT) { for (let k = word - SKIP_BIT; k; k--) x = x.nextSibling; continue }
            name_it(x, word)
            x = x.nextSibling
          }
          break
        }
        case 19: nodes[ops[at++]].remove(); break
        case 20: nodes[ops[at++]].textContent = ''; break
        case 21: { const first = ops[at++], count = ops[at++]; nodes.fill(undefined, first, first + count); break }
        case 22: { const x = nodes[ops[at++]], host = nodes[ops[at++]], id = ops[at++]; host.insertBefore(x, id ? nodes[id] : null); break }
        case 4: { const id = ops[at++]; shapes[id] = { model: build(), slots: [], values: [] }; break }
        case 5: { // where a value of a shape is
          const shape = shapes[ops[at++]], number = ops[at++], name = ops[at++], count = ops[at++]
          const find = way(ops.slice(at, at += count), shape.model, name === NONE)
          const slot = { node: find(shape.model), name: name === NONE ? null : names[name], find }
          shape.slots.push(slot)
          shape.values[number] = slot
          break
        }
        case 1: { const id = ops[at++]; names[id] = chars(ops[at++]); break }
        case 2: { const id = ops[at++]; listen(names[id], id); break }
        case 23: { const name = chars(ops[at++]); outbox.push([name, chars(ops[at++])]); break }
        default: throw new Error(`varney: unknown op ${ops[at - 1]}; varney.js and the app are from different versions`)
      }
    }
    for (const [select, value] of selects) select.value = value
    texts.currentNode = document    // or it would keep a removed page alive
  }

  function name_it(node, id) {
    nodes[id] = node
    if (node.nodeType === 1) node.$varney = id
  }

  function attribute(node, name, value, selects) {
    if (name === 'class' && node.className !== undefined && typeof node.className === 'string') { node.className = value; return }
    // Handlers belong in Blood. An inline one could only come from untrusted attribute names.
    if (/^on/i.test(name)) return
    if ((name === 'href' || name === 'src') && /^[\s\0-\x1f]*javascript:/i.test(value)) return
    if (name === 'value' && 'value' in node) {
      shown.set(node, value)
      // A select can only show an option that is already in it.
      if (node.tagName === 'SELECT') selects.push([node, value])
      else if (node.value !== value) node.value = value
    } else if (name === 'checked') { shown.set(node, true); node.checked = true }
    else node.setAttribute(name, value)
  }

  function drop(node, name) {
    if (name === 'value' && 'value' in node) { shown.delete(node); node.value = '' }
    else if (name === 'checked') { shown.set(node, false); node.checked = false }
    else node.removeAttribute(name)
  }

  // One listener per event type on the container. Blood finds the handlers, from the target
  // outwards, and everything they change is drawn once.
  function listen(type, id) {
    const direct = NO_BUBBLE.has(type)
    container.addEventListener(type, event => {
      if (drawing || dead) return
      // Most nodes have no id. Go up to the first that has, and note the way back down.
      const steps = []
      let node = event.target
      if (node.nodeType !== 1) node = node.parentNode
      while (node !== container && node.$varney === undefined) {
        let index = 0
        for (let x = node.previousSibling; x; x = x.previousSibling) index++
        steps.push(index)
        node = node.parentNode
      }
      if (node === container) return
      const flags = event.target.checked | event.shiftKey << 1 | event.ctrlKey << 2 | event.altKey << 3 | event.metaKey << 4 | direct << 5
      const answer = send(EVENT, [node.$varney, steps.length, ...steps.reverse(), flags, id, event.type === 'scroll' ? event.target.scrollTop : 0], [String(event.target.value ?? ''), event.key ?? ''])
      if (!(answer & 4)) return
      if (answer & 1) event.preventDefault()
      if (answer & 2) event.stopPropagation()
      hold(event.target)
      tell()
    }, direct)
  }

  // The app may refuse what was typed; then the field goes back to what the app says.
  function hold(node) {
    if (!shown.has(node)) return
    const want = shown.get(node)
    if (typeof want === 'boolean') { if (node.checked !== want) node.checked = want }
    else if (node.value !== want) node.value = want
  }

  reserve(4096)
  let root = 0n
  root = call(OPEN)
  container.replaceChildren()
  update(UPDATE)
  tell()
  return {
    send(name, payload = '') { send(MESSAGE, [], [name, payload]); tell() },
    /** What the app thinks the page is. Only for apps with a `varney_html` export, see `varney.serve_html`. */
    html() {
      const read = () => Number(blood[`${entry}_html`](root, buffer, room))
      const size = read()
      if (size > room) { reserve(size); read() }
      return decoder.decode(new Uint8Array(blood.memory.buffer, buffer, size))
    },
  }
}

// A URL is compiled while it downloads.
async function start(app) {
  if (app instanceof WebAssembly.Instance) return app
  if (typeof app === 'string' || app instanceof URL) app = fetch(app)
  if (app instanceof Promise) app = await app
  if (app instanceof WebAssembly.Module) return WebAssembly.instantiate(app, {})
  if (typeof Response === 'function' && app instanceof Response) {
    if (!app.ok) throw new Error(`varney: ${app.url} answered ${app.status}`)
    const streams = app.headers.get('content-type')?.startsWith('application/wasm')
    return (await (streams ? WebAssembly.instantiateStreaming(app, {}) : WebAssembly.instantiate(await app.arrayBuffer(), {}))).instance
  }
  return (await WebAssembly.instantiate(app, {})).instance
}

// The way from an element to a node in it: so many children in, level by level. Every node that is
// touched on the way costs something, so for a text the browser's own walk from text to text is
// used where that is shorter.
const texts = globalThis.document?.createTreeWalker(document, NodeFilter.SHOW_TEXT)   // no document when a server only imports this
function way(steps, model, toText) {
  if (steps.length === 0) return x => x
  const walk = x => { for (let k of steps) { x = x.firstChild; while (k--) x = x.nextSibling } return x }
  if (!toText) return walk
  const target = walk(model)
  let nth = 1
  for (texts.currentNode = model; texts.nextNode() !== target;) nth++
  if (nth >= steps.reduce((sum, k) => sum + k + 1, 0)) return walk
  return x => { texts.currentNode = x; for (let k = nth; k; k--) x = texts.nextNode(); return x }
}

// Blood leaves the place of the last trap in memory: kind, expression, function name.
function trapPlace(blood) {
  const at = blood.__blood_last_trap_ptr?.() >>> 0
  if (!at) return ''
  const view = new DataView(blood.memory.buffer, at, 16)
  const name = view.getUint32(8, true), size = view.getUint32(12, true)
  if (!size) return ''
  return ` in ${new TextDecoder().decode(new Uint8Array(blood.memory.buffer, name, size))}`
}
