# State and signals

A component runs again when a value it read changes. There are two ways to keep such a value: state for one component, and signals for several.

## State

`use_state` works as in React. Read it with `value`, change it with `set` or `update`:

```blood draw
let open = ui.use_state(false)

ui.button(if open.value { "Hide" } else { "Show" }) { mut ui =>
    open.set(mut ui, !open.value)
}
if open.value { ui.p("Here it is.") }
```

`value` is what this draw saw, and it stays the same while a handler runs. To build on the latest value, use `update`:

```blood draw
let n = ui.use_state(0i64)

ui.button("Add two") { mut ui =>
    n.update(mut ui) { mut n => n += 1 }
    n.update(mut ui) { mut n => n += 1 }
}
```

However many changes a handler makes, the component runs once, after the handler is done. Setting a value that is already there does nothing.

State can be anything with `@derive(bind.Pack)`, such as your own structs.

## Signals

`use_signal` gives you a handle that you can pass down in props. Reading it subscribes the component that reads, not the one that made it.

```blood
@derive(bind.Pack) struct Picker {}

impl varney.Component for Picker {
    fn name() -> str { "Picker" }
    fn draw(_c: Picker, mut ui: varney.Ui) {
        let picked = ui.use_signal(0u64)

        ui.ul() { mut ui =>
            for id in 0u64..1000 {
                ui.put(Choice { id, picked }, key: id)
            }
        }
    }
}

@derive(bind.Pack)
struct Choice { id: u64, picked: varney.Signal<u64> }

impl varney.Component for Choice {
    fn name() -> str { "Choice" }
    fn draw(c: Choice, mut ui: varney.Ui) {
        let mine = c.picked.is(mut ui, c.id)

        ui.li(class: if mine { "picked" } else { "" }) { mut ui =>
            ui.button("Row ${c.id}") { mut ui =>
                c.picked.set(mut ui, c.id)
            }
        }
    }
}
```

Pick another row here and two components run: the one that was picked and the one that is now. That is what `is` does. It only runs a component again when the answer to its question changes.

| Method | What it does |
|---|---|
| `s.get(mut ui)` | The value. Runs this component when it changes |
| `s.is(mut ui, x)` | Whether the value is `x`. Runs this component when that answer changes |
| `s.set(mut ui, x)` | Replaces the value |
| `s.update(mut ui) { mut v => .. }` | Changes the latest value in place |

## Values that take work

`use_memo` keeps a result until what it depends on changes:

```blood draw
let limit = ui.use_state(1000u64)
let sum = ui.use_memo(limit.value) { =>
    let sum = 0u64
    for n in 0u64..limit.value { sum += n }
    sum
}

ui.p("They add up to $sum")
```

## Three rules

- Hooks go at the top of a component, in the same order every time, and outside its elements.
- Attributes and handlers of an element come before its children.
- State changes only in handlers and effects, never while drawing.

> [!rule] **Breaking a rule stops the app.** You get an error instead of a page that is quietly wrong.

```blood hidden
test "picking another row runs two components" {
    let root = varney.Root.new(Picker {})
    assert root.click("Row 7")
    let before = root.draws()
    assert root.click("Row 900") && root.draws() == before + 2
    assert std.text.split(root.html(), "class=\"picked\"").len() == 2
    // The value that is already there.
    assert root.click("Row 900") && root.draws() == before + 2
}

test "two changes in a handler, one run" {
    let root = varney.Root.new(Drawn2 {})
    let before = root.draws()
    assert root.click("Add two") && root.draws() == before + 1
}
```
