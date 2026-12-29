// The browser half of Varney: applies the DOM edits Blood writes and reports events back.
// Op numbers match varney/ops.blood, call numbers match varney/web.blood.

const OPEN = 0, EVENT = 1, MESSAGE = 2, UPDATE = 3, READ = 4, STATS = 5
const NONE = 0xffffffff, SAME = 0xffffffff, SKIP_BIT = 0x80000000
const TEXT = 0, CLASS = 1, ATTRIBUTE = 2   // what a varying value of a shape is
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
  let bytes = null, words32 = null   // all of the app's memory, see `look`
  let ran = 0, edits = 0, dead = false, drawing = false
  // An answer has 64 bits. Read back as two numbers, which is much quicker than BigInt arithmetic.
  const answer = new BigUint64Array(1), half = new Uint32Array(answer.buffer)

  function reserve(size) {
    if (size <= room) return
    if (room) blood.blood_free(buffer, room)
    room = Math.max(size, room * 2, 4096)
    buffer = blood.blood_alloc(room, 16) >>> 0
  }

  // Views of the memory are kept, since making one for every event takes longer than using it.
  // When the memory grows, the old ones are of no use.
  function look() {
    if (bytes === null || bytes.buffer !== blood.memory.buffer) {
      bytes = new Uint8Array(blood.memory.buffer)
      words32 = new Uint32Array(blood.memory.buffer)
    }
  }

  // Leaves the answer in `half`.
  function call(op) {
    if (dead) { answer[0] = 0n; return }
    try {
      answer[0] = run(root, op, buffer, room)
    } catch (error) {
      dead = true
      throw new Error(`varney app stopped${trapPlace(blood)}`, { cause: error })
    }
  }

  // Puts a text with its length in front at `at`. Returns where it ends.
  function put(text, at) {
    let size = text.length
    // Most are empty or a few plain letters, which take longer to hand to the encoder than to write.
    let k = 0
    if (size < 24) for (let c; k < size && (c = text.charCodeAt(k)) < 128; k++) bytes[at + 4 + k] = c
    if (k < size) size = encoder.encodeInto(text, bytes.subarray(at + 4, at + 4 + size * 3)).written
    bytes[at] = size; bytes[at + 1] = size >> 8; bytes[at + 2] = size >> 16; bytes[at + 3] = size >> 24
    return at + 4 + size
  }

  // Has the app do something and brings the page up to date, all in one call. Returns what the
  // handlers said.
  function update(op) {
    call(op)
    const low = half[0], high = half[1]
    const chars = low & 0x3fffffff, words = (high & 0xfffffff) * 4 + (low >>> 30)
    if (words) {
      if (words + chars > room) { reserve(words + chars); call(READ) }
      draw(words, chars)
    }
    if (onUpdate) {
      call(STATS)
      const now = { ran: half[1], edits: half[0] }
      onUpdate({ ran: now.ran - ran, edits: now.edits - edits })
      ran = now.ran
      edits = now.edits
    }
    return high >>> 28
  }

  // Last, so that nothing the page does with a message gets in the way.
  function tell() { if (outbox.length) for (const message of outbox.splice(0)) onMessage(...message) }

  let ops = null, at = 0             // the edits, and the next one
  let text = '', from = 0            // their texts in one piece, and where the next one starts
  let focused = null                 // what had the focus before the first move
  const places = []                  // where nodes went before the current place
  const selects = []                 // selects to set once their options are there

  function draw(words, chars) {
    look()
    drawing = true
    try {
      text = chars ? decoder.decode(bytes.subarray(buffer + words, buffer + words + chars)) : ''
      ops = words32
      at = buffer / 4
      from = 0
      apply(at + words / 4)
      if (selects.length) for (const [select, value] of selects) select.value = value
      // Moving a node takes its focus away. Give it back, and keep the app from hearing about it.
      if (focused && focused !== document.activeElement && container.contains(focused)) focused.focus({ preventScroll: true })
    } finally {
      drawing = false
      text = ''
      focused = null
      if (places.length) places.length = 0
      if (selects.length) selects.length = 0
      // Or it would keep a removed page alive.
      if (strayed) { texts.currentNode = document; strayed = false }
    }
  }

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
      case 3: { const name = names[ops[at++]]; attribute(x, name, chars(ops[at++])); break }
      case 4: x.appendChild(document.createTextNode(chars(ops[at++]))); break
      case 5: if (!x.parentNode) return x; x = x.parentNode
    }
  }

  function apply(end) {
    let node = null                  // the selected node
    let parent = null, before = null // where new nodes go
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
              set(slots[d], slots[d].node, text.substring(from, from += size))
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
          set(slot, slot.find(top), chars(ops[at++]))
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
        case 14: { const name = names[ops[at++]]; attribute(node, name, chars(ops[at++])); break }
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
        case 22: { focused ??= document.activeElement; const x = nodes[ops[at++]], host = nodes[ops[at++]], id = ops[at++]; host.insertBefore(x, id ? nodes[id] : null); break }
        case 4: { const id = ops[at++]; shapes[id] = { model: build(), slots: [], values: [] }; break }
        case 5: { // where a value of a shape is
          const shape = shapes[ops[at++]], number = ops[at++], name = ops[at++], count = ops[at++]
          const find = way(Array.from(ops.subarray(at, at += count)), shape.model, name === NONE)
          const target = find(shape.model), kind = name === NONE ? TEXT : names[name] === 'class' && typeof target.className === 'string' ? CLASS : ATTRIBUTE
          const slot = { node: target, name: name === NONE ? null : names[name], kind, find }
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
  }

  // Gives a varying value of a shape to a node.
  function set(slot, node, value) {
    if (slot.kind === TEXT) node.data = value
    else if (slot.kind === CLASS) node.className = value
    else attribute(node, slot.name, value)
  }

  function name_it(node, id) {
    nodes[id] = node
    if (node.nodeType === 1) node.$varney = id
  }

  function attribute(node, name, value) {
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
      const value = String(event.target.value ?? ''), key = String(event.key ?? '')
      reserve(28 + steps.length * 4 + (value.length + key.length) * 3)
      look()
      let to = buffer / 4
      words32[to++] = node.$varney
      words32[to++] = steps.length
      for (let k = steps.length; k--;) words32[to++] = steps[k]
      words32[to++] = event.target.checked | event.shiftKey << 1 | event.ctrlKey << 2 | event.altKey << 3 | event.metaKey << 4 | direct << 5
      words32[to++] = id
      words32[to++] = type === 'scroll' ? event.target.scrollTop : 0
      put(key, put(value, to * 4))
      const said = update(EVENT)
      if (!(said & 4)) return
      if (said & 1) event.preventDefault()
      if (said & 2) event.stopPropagation()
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
  const run = blood[entry]
  let root = 0n
  call(OPEN)
  root = answer[0]
  container.replaceChildren()
  update(UPDATE)
  tell()
  return {
    send(name, payload = '') {
      name = String(name)
      payload = String(payload)
      reserve(8 + (name.length + payload.length) * 3)
      look()
      put(payload, put(name, buffer))
      update(MESSAGE)
      tell()
    },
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
let strayed = false                    // the walker is at a node of the page
function way(steps, model, toText) {
  if (steps.length === 0) return x => x
  const walk = x => { for (let k of steps) { x = x.firstChild; while (k--) x = x.nextSibling } return x }
  if (!toText) return walk
  const target = walk(model)
  let nth = 1
  strayed = true
  for (texts.currentNode = model; texts.nextNode() !== target;) nth++
  if (nth >= steps.reduce((sum, k) => sum + k + 1, 0)) return walk
  return x => { strayed = true; texts.currentNode = x; for (let k = nth; k; k--) x = texts.nextNode(); return x }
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
