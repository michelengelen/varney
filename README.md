<p align="center"><img src="art/idle.svg" width="144" height="168" alt="Varney, a small smiling vampire in a red hood shaped like a drop of blood"></p>

# Varney

A UI library for [Blood](https://github.com/anomalyco/blood) with React's syntax and Meteor's tracking: a component runs again when a value it read changes, and nothing else does. The [documentation](https://michelengelen.github.io/varney/) has a live demo and a quick start.

> **This is an alpha.** The API will change, and so will Blood: Varney is written for Blood 0.0.23, which is itself early pre-alpha. Do not use it in production. Read [what is missing](https://michelengelen.github.io/varney/gaps.html) before you build on it.

```blood
@derive(bind.Pack) pub struct Counter { name: str }

impl varney.Component for Counter {
    fn name() -> str { "Counter" }
    fn draw(c: Counter, mut ui: varney.Ui) {
        let count = ui.use_state(0i64)
        ui.use_effect(count.value) { mut ui => ui.send("title", "${c.name}: ${count.value}") }

        ui.div(class: "counter") { mut ui =>
            ui.p("${c.name} is at ${count.value}")
            ui.button("Add one") { mut ui => count.set(mut ui, count.value + 1) }
        }
    }
}
```

Put it on the page from another component with `ui.put(Counter { name: "A" })`.

## Install

```sh
blood pkg add github:michelengelen/varney@v0.5.0-alpha.1 --path varney
```

Let the browser call your app by adding this to its `package.blood`:

```blood
ffi: Ffi { symbols: ["varney"] }
```

For the browser half, run `npm install @varney/browser@0.5.0-alpha.1`, or copy the one file `varney/js/varney.js` next to your page. Keep both halves at the same version.

## Coming from React

| React | Varney |
|---|---|
| `function Row({ id }) { .. }` | `struct Row { id: u64 }` and `impl varney.Component for Row` |
| `<Row key={id} id={id} />` | `ui.put(Row { id }, key: id)` |
| `memo(Row)` | Always on. Props are compared by value |
| `const [n, setN] = useState(0)` | `let n = ui.use_state(0i64)`, then `n.value` |
| `setN(5)` | `n.set(mut ui, 5)` |
| `setN(n => n + 1)` | `n.update(mut ui) { mut n => n += 1 }` |
| `useEffect(f, [a, b])` | `ui.use_effect((a, b)) { mut ui => .. }` |
| `useMemo(f, [a])` | `ui.use_memo(a) { => .. }` |
| `onClick`, `onChange`, `onKeyDown` | `ui.on_click`, `ui.on_input`, `ui.on("keydown") { mut ui, e => .. }` |
| `renderToString` | `varney.Root.new(App {}).html()` |

Attributes are typed per element, as in React's typings: `key`, `class`, `id` and `style` everywhere, `href` on `ui.a`, `disabled` on `ui.button`, `value` on `ui.input` and so on. Anything else is `ui.attr("aria-hidden", "true")`.

## Lists

`use_list` is a list that knows what happens to it. Each item is stored on its own and knows which component shows it, so changing one item runs one component and swapping two moves two, however long the list is.

```blood
let todos = ui.use_list<Todo>([])
ui.ul() { mut ui => ui.each(todos) { todo => TodoRow { todo } } }

let t = c.todo.get(mut ui)                               // in TodoRow, whose prop is `todo: varney.Item<Todo>`
c.todo.update(mut ui) { mut t => t.done = true }         // runs this row
c.todo.remove(mut ui)
todos.push(mut ui, Todo { name: "Milk" })                // also append, insert, swap, reverse, sort_by, retain, set, clear
```

No keys are needed: an item stays the same item wherever it moves. `todos.len(mut ui)` and `todos.get(mut ui)` read the length and everything.

For very long lists, `use_window` keeps only the rows in sight on the page. All rows need the same height:

```blood
let win = ui.use_window(todos, row: 32, height: 480)     // at the top, with the other hooks
ui.window(win) { todo => TodoRow { todo } }
```

## Signals

`use_signal` gives a handle that can be passed down in props. Reading it subscribes the component that reads, not the one that owns it.

```blood
let picked = ui.use_signal(0u64)          // in the list
c.picked.get(mut ui)                      // the value; run me when it changes
c.picked.is(mut ui, c.id)                 // run me only when this answer changes
c.picked.set(mut ui, c.id)                // in a handler
```

With `is`, picking another row out of a thousand runs two components.

## Rules

- Hooks go at the top of a component, in the same order every time, outside its elements.
- Attributes and handlers of an element come before its children.
- State changes only in handlers and effects.

Breaking one stops the app with a trap instead of showing something wrong.

## Speed

The same table app in each library, in headless Chromium on one two-core Linux machine. Script time in milliseconds, median of 96 runs after a warm-up (24 for 10,000 rows). Lower is better. Varney is packed with `pack.mjs`.

| | Plain JS | Tuned JS | Varney 0.4 | Vue Vapor 3.6 | Ripple 0.6 | Solid 2.0 | Inferno 10 | ivi 5.1 | Svelte 5 | Octane 0.45 | React 19 |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| create 1,000 | 3.88 | 3.17 | 3.68 | 4.89 | 4.79 | 5.50 | 5.07 | 4.81 | 5.79 | 9.00 | 10.6 |
| replace all | 6.86 | 6.26 | 7.36 | 8.62 | 8.50 | 10.4 | 8.57 | 8.68 | 10.0 | 13.1 | 18.0 |
| update every 10th | 0.300 | 0.280 | 0.383 | 0.260 | 0.205 | 0.305 | 0.555 | 0.530 | 0.350 | 0.548 | 1.16 |
| select row | 0.008 | 0.008 | 0.023 | 0.011 | 0.016 | 0.031 | 0.107 | 0.131 | 0.268 | 0.239 | 0.342 |
| swap rows | 0.060 | 0.060 | 0.075 | 0.185 | 0.237 | 0.210 | 0.275 | 0.300 | 0.335 | 0.197 | 7.78 |
| remove row | 0.060 | 0.068 | 0.127 | 0.210 | 0.322 | 0.298 | 0.235 | 0.292 | 0.335 | 0.295 | 0.810 |
| append 1,000 | 3.81 | 3.25 | 3.74 | 4.85 | 5.06 | 5.41 | 5.08 | 4.84 | 5.79 | 8.63 | 14.6 |
| clear | 7.47 | 7.26 | 6.83 | 7.87 | 8.03 | 9.15 | 7.46 | 7.85 | 8.43 | 9.15 | 15.8 |
| create 10,000 | 45.2 | 37.0 | 43.0 | 69.3 | 58.9 | 72.8 | 59.9 | 63.8 | 73.2 | 100.7 | 386.2 |
| **Average, against plain JS** | 1.00x | 0.94x | 1.27x | 1.52x | 1.64x | 1.95x | 2.22x | 2.34x | 2.70x | 3.07x | 8.08x |
| **With style and layout** | 1.00x | 1.04x | 1.04x | 1.06x | 1.08x | 1.15x | 1.17x | 1.32x | 1.36x | 1.51x | 2.32x |
| Download, KB after gzip | 1 | 1 | 73 | 23 | 11 | 26 | 10 | 5 | 18 | 33 | 77 |
| Start to ten rows, ms | 11 | | 26 | 20 | 16 | 23 | | 13 | 20 | 23 | 33 |

The averages are geometric means of the ratios. Single races put Varney between 1.20x and 1.42x and Vue Vapor between 1.42x and 1.56x, since other work on the machine and Chromium's memory cleaning get in the way. Varney was ahead in all of them.

- Varney is first of the libraries at creating, replacing, appending, swapping, removing and clearing rows.
- It is not first at everything. Ripple, Vue Vapor, Solid and Svelte change every tenth row faster, and Ripple and Vue Vapor select a row faster. The others hold on to each text node from the start, which pays off here and costs time when rows are created.
- With style and layout included, the first five are within a tenth or so of each other. The browser's own work is most of the time then.
- It is still a large download, just under React, and starts slower than all but React. Chromium compiles each function when it first runs, and that is nearly all of it. The app's own start takes 0.05 ms. `node pack.mjs --small` makes it 58 KB and Blood's part about 40% slower.
- "Tuned JS" is this one table written by hand with Varney's own trick for copying rows. A library that does the same in JavaScript could be faster than Varney.

To repeat all this, see `race/`.

## How it works

- **A component is data plus a function that captures nothing.** Varney can store that and run one component without running anything around it. This is also why components can contain themselves.
- **Handlers are found, not stored.** Blood cannot store a closure that captures variables. When a click arrives, Varney runs that one component again without drawing, straight to the handler. It sees the values it was drawn with.
- **Shapes are learned.** The first drawing of a component becomes a shape: its elements, and the texts that turned out to vary. Every later draw is checked against it slot by slot while it runs, and leaves behind only the values that vary. A draw that does not fit is noted in full and compared the general way.
- **One real element per shape.** The browser keeps it, changes the texts that differ from the last copy, clones it and puts the clone straight on the page. Measured for 1,000 rows, that takes 2.1 ms, against 2.8 ms for the usual clone, fill and insert through a fragment.
- **Lists log their changes**, and each place that shows the list follows the log. Only after a sort, or many changes at once, are old and new order compared.
- **From the outside in.** What has to be drawn waits in a queue by depth, so nothing is drawn twice in one update.
- **One call per event.** JavaScript hands over the event, and the same call runs the handlers, updates and puts the edits where JavaScript reads them.
- **Plain memory.** Components, values and edits lie side by side in a few long arrays. Text crosses to the browser in one piece and is decoded once per update.

| File | What it does |
|---|---|
| `varney/component.blood` | What a component is |
| `varney/ui.blood` | Elements, attributes, events |
| `varney/signal.blood` | State, signals, effects |
| `varney/list.blood`, `varney/window.blood` | Lists, and lists that only show what is in sight |
| `varney/core.blood` | Running components, the update loop |
| `varney/shape.blood` | Checking a draw against a shape |
| `varney/patch.blood`, `varney/create.blood` | Drawings to DOM edits |
| `varney/root.blood` | Handlers, HTML, roots for tests and servers |
| `varney/ops.blood`, `varney/web.blood`, `varney/js/varney.js` | The browser bridge |

## Running it

Needs Blood 0.0.23, Clang 16+ and `wasm-ld`. The browser checks also need the `playwright` npm package.

```sh
blood test
npm install                   # Playwright for the browser tests, binaryen for packing
sh build.sh demo fuzz table
node test/browser.mjs         # the shopping list
node test/window.mjs          # scrolling through 100,000 rows
node test/many.mjs            # 500 apps on one page
node test/fuzz.mjs 2500 30    # random edits and clicks, each compared with a fresh render
node pack.mjs demo table      # for production; --small for the smallest file
cd race && npm install --legacy-peer-deps && node build.mjs && node race.mjs
```

The website is in `docs/`, built from `site/`, and is a Varney app itself. While it is built, the components in `site/html/` draw every page as HTML, so the pages open at once and can be read without JavaScript. Search, the buttons and the town in `site/parts/` are drawn along with them, and mounted again in the browser from one file, `live.wasm`.

```sh
npm run site                  # writes docs/
npm run site:check            # compiles every Blood example on the pages
node test/site.mjs            # opens every page, follows every link, clicks what can be clicked
```

`pack.mjs` builds an app for production. Blood's checks each note where they failed, which is a third of the download. Packing keeps the checks and drops the notes: a failed check still stops the app, but the error no longer says where.

An app needs one export that lists its components, and a few lines of JavaScript:

```blood
@export("varney")
pub fn export(root: u64, op: u32, mut data: [u8]) -> u64 {
    varney.serve(root, op, mut data, App {}) { mut c => c.add<Row>(); c.add<Clock>() }
}
```

```js
import { mount } from './varney.js'
const app = await mount('app.wasm', document.querySelector('#app'), {
  onMessage(name, payload) { if (name === 'title') document.title = payload },
})
app.send('tick')   // reaches every ui.on_message("tick")
```

## Known gaps

- Mounting from a URL gives every app its own memory, and Chromium has room for about 120 of those on a page. Pass one `WebAssembly.Instance` to mount more.
- Every component type has to be listed in the export. Leaving one out stops the app at once.
- Effects clean up only when the component leaves (`use_unmount`), not between runs.
- No context, refs, error boundaries, portals, Suspense or hydration.
- No fetch or timers of its own. They go through `ui.send` and `ui.on_message`.
- A plain function that calls itself inside a closure is refused by Blood 0.0.23. Use `if ui.begin("li") { ..; ui.end() }` there, or make it a component.
- A trap stops the whole app.

## License

MIT
