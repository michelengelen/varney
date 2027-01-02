# Quick start

Build two counters, put them on a page, and see that clicking one leaves the other alone. You need Blood 0.0.23 (0.0.29 works too), Clang 16 or later and `wasm-ld`.

## 1. Add Varney

```sh
blood new hello
cd hello
blood pkg add github:michelengelen/varney@v0.5.0-alpha.1 --path varney
```

Then let the browser call your app. Add this line to `package.blood`:

```blood skip
ffi: Ffi { symbols: ["varney"] }
```

## 2. Write a component

Add this to `main.blood`. The struct holds the props, and `draw` says what is on the page.

```blood
@derive(bind.Pack) pub struct Counter { name: str }

impl varney.Component for Counter {
    fn name() -> str { "Counter" }
    fn draw(c: Counter, mut ui: varney.Ui) {
        let count = ui.use_state(0i64)

        ui.div(class: "counter") { mut ui =>
            ui.p("${c.name} is at ${count.value}")
            ui.button("Add one") { mut ui =>
                count.set(mut ui, count.value + 1)
            }
        }
    }
}
```

> [!rule] **Hooks go first.** Call `use_state` and the others at the top of `draw`, in the same order every time. Anything else stops the app.

## 3. Hand it to the browser

Put two counters in an app, and export it. This goes in `main.blood` too.

```blood
@derive(bind.Pack) struct App {}

impl varney.Component for App {
    fn name() -> str { "App" }
    fn draw(_c: App, mut ui: varney.Ui) {
        ui.put(Counter { name: "A" })
        ui.put(Counter { name: "B" })
    }
}

@export("varney")
pub fn export(root: u64, op: u32, mut data: [u8]) -> u64 {
    varney.serve(root, op, mut data, App {}) { mut c =>
        c.add<Counter>()
    }
}
```

> [!tip] **List every component.** `c.add` names each type your app uses besides the first. If one is missing, the app stops.

## 4. Put it on the page

Build the app:

```sh
blood build hello --release --cdylib \
  --target wasm32-unknown-unknown -o app.wasm
```

Save [varney.js](../../varney/js/varney.js) next to it, and add an `index.html`:

```html
<div id="app"></div>
<script type="module">
  import { mount } from './varney.js'
  await mount('app.wasm', document.querySelector('#app'))
</script>
```

Browsers only load modules from a server, so start one in that folder, for example with `npx serve`.

If you use a bundler, run `npm install @varney/browser@0.5.0-alpha.1` instead of saving the file, and import `mount` from there. Keep both halves at the same version.

## If you know React

| In React | In Varney |
|---|---|
| `<Row key={id} id={id} />` | `ui.put(Row { id }, key: id)` |
| `memo(Row)` | Always on |
| `useState(0)` | `ui.use_state(0i64)` |
| `setN(5)` | `n.set(mut ui, 5)` |
| `setN(n => n + 1)` | `n.update(mut ui) { mut n => n += 1 }` |
| `useEffect(f, [a, b])` | `ui.use_effect((a, b)) { mut ui => .. }` |
| `useMemo(f, [a])` | `ui.use_memo(a) { => .. }` |
| `renderToString(<App />)` | `varney.Root.new(App {}).html()` |
