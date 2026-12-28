# Effects and messages

Drawing only says what is on the page. Everything else, such as setting the title or loading data, happens in effects, and goes through your page's own JavaScript.

## Effects

`use_effect` runs after the page is up to date: the first time, and whenever the value you give it changed.

```blood draw
let count = ui.use_state(0i64)
ui.use_effect(count.value) { mut ui =>
    ui.send("title", "${count.value} so far")
}

ui.button("Add one") { mut ui => count.set(mut ui, count.value + 1) }
```

For several values, pass a tuple: `ui.use_effect((a, b)) { mut ui => .. }`.

| Hook | When it runs |
|---|---|
| `ui.use_effect(deps) { mut ui => .. }` | After the first draw, and when `deps` changed |
| `ui.use_mount { mut ui => .. }` | Once, after the component first appears |
| `ui.use_unmount { mut ui => .. }` | When the component leaves the page |

> [!rule] **Effects don't clean up between runs.** There is no function to return, as there is in React. `use_unmount` runs once, at the end.

## Talk to your page

Varney has no `fetch` and no timers. It sends messages to your page, and your page answers.

- `ui.send(name, payload)` goes from Blood to JavaScript.
- `app.send(name, payload)` goes from JavaScript to Blood, and reaches every `ui.on_message(name)`.

Here is a clock. The component asks for nothing and waits for a tick:

```blood
@derive(bind.Pack) struct Clock {}

impl varney.Component for Clock {
    fn name() -> str { "Clock" }
    fn draw(_c: Clock, mut ui: varney.Ui) {
        let seconds = ui.use_state(0u64)
        ui.on_message("tick") { mut ui, _ =>
            seconds.update(mut ui) { mut s => s += 1 }
        }

        ui.p("Open for ${seconds.value} s")
    }
}
```

The page sends one every second:

```js
const app = await mount('app.wasm', container)
setInterval(() => app.send('tick'), 1000)
```

## Load something

Ask for it when the component appears, and take the answer as a message:

```blood
@derive(bind.Pack) struct Profile { id: str }

impl varney.Component for Profile {
    fn name() -> str { "Profile" }
    fn draw(c: Profile, mut ui: varney.Ui) {
        let name = ui.use_state("Loading")
        ui.use_effect(c.id) { mut ui => ui.send("load-name", c.id) }
        ui.on_message("name") { mut ui, text =>
            name.set(mut ui, text.clone())
        }

        ui.h2(name.value)
    }
}
```

```js
const app = await mount('app.wasm', container, {
  async onMessage(name, payload) {
    if (name === 'load-name') {
      const id = encodeURIComponent(payload)
      const answer = await fetch(`/names/${id}`)
      app.send('name', await answer.text())
    }
    if (name === 'title') document.title = payload
  },
})
```

> [!tip] **Payloads are text.** For more than one value, send JSON and take it apart on the other side.

```blood hidden
test "messages arrive" {
    let root = varney.Root.new(Clock {})
    root.message("tick", "")
    root.message("tick", "")
    assert root.html().contains("Open for 2 s")
    let root = varney.Root.new(Profile { id: "7" })
    root.message("name", "Ada")
    assert root.html().contains("<h2>Ada</h2>")
}
```
