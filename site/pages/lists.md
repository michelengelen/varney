# Lists

A Varney list knows what happens to it. Change one item and one component runs. Swap two and two move, however long the list is.

## Show a list

Make the list with `use_list`, and show it with `each`. Every item goes to a component of its own:

```blood
@derive(bind.Pack) struct Todo { name: str, done: bool = false }

@derive(bind.Pack) struct Todos {}

impl varney.Component for Todos {
    fn name() -> str { "Todos" }
    fn draw(_c: Todos, mut ui: varney.Ui) {
        let todos = ui.use_list<Todo>([Todo { name: "Bread" }])

        ui.ul() { mut ui =>
            ui.each(todos) { todo => TodoRow { todo } }
        }
        ui.button("Add milk") { mut ui =>
            todos.push(mut ui, Todo { name: "Milk" })
        }
    }
}

@derive(bind.Pack) struct TodoRow { todo: varney.Item<Todo> }

impl varney.Component for TodoRow {
    fn name() -> str { "TodoRow" }
    fn draw(c: TodoRow, mut ui: varney.Ui) {
        let t = c.todo.get(mut ui)

        ui.li(class: if t.done { "done" } else { "" }) { mut ui =>
            ui.span(t.name)
            ui.button("Done") { mut ui =>
                c.todo.update(mut ui) { mut t => t.done = true }
            }
            ui.button("Remove") { mut ui => c.todo.remove(mut ui) }
        }
    }
}
```

You don't need keys. An item stays the same item wherever it moves, and state inside its row moves with it.

## Change a list

These all work in handlers and effects:

| On the list | What it does |
|---|---|
| `push`, `append` | Adds one item or several at the end |
| `insert(mut ui, place, x)` | Adds an item before the one at `place` |
| `update(mut ui, place) { mut x => .. }` | Changes the item at `place` |
| `remove(mut ui, place)` | Removes the item at `place` |
| `swap(mut ui, a, b)` | Swaps two items |
| `retain(mut ui) { x => .. }` | Keeps the items you say yes to |
| `sort_by(mut ui) { a, b => .. }` | Sorts |
| `reverse(mut ui)`, `clear(mut ui)` | Turns the list around, or empties it |
| `set(mut ui, items)` | Replaces everything |

An item can also change itself, as in `TodoRow` above: `item.update` and `item.remove`.

## Read a whole list

`len` runs a component again when the number of items changes. `get` returns every item and runs it after any change, so use it for totals and not for showing rows:

```blood
@derive(bind.Pack) struct Left { todos: varney.List<Todo> }

impl varney.Component for Left {
    fn name() -> str { "Left" }
    fn draw(c: Left, mut ui: varney.Ui) {
        let all = c.todos.get(mut ui)
        let left = all.filter({ t => !t.done }).len()

        ui.p("$left of ${all.len()} left")
    }
}
```

> [!tip] **Give totals their own component.** `Left` runs after every change, but the list and its rows don't have to.

## Loops

For a few things that aren't a list of their own, a loop is fine. Give each component a `key`, so that it keeps its state when the order changes:

```blood draw
<!-- given: let names = ["Ada", "Grace"] -->
for name in names {
    ui.put(Hello { name: name.clone() }, key: varney.key_of(name))
}
```

`key_of` turns text into a key. Numbers can be used as they are.

```blood hidden
@derive(bind.Pack) struct Hello { name: str }
impl varney.Component for Hello {
    fn name() -> str { "Hello" }
    fn draw(c: Hello, mut ui: varney.Ui) { ui.p("Hello ${c.name}") }
}
```

```blood hidden
test "changing one item runs one row" {
    let root = varney.Root.new(Todos {})
    assert root.click("Add milk")
    let before = root.draws()
    assert root.click("Done") && root.draws() == before + 1 && root.html().contains("class=\"done\"")
    assert root.click("Remove") && !root.html().contains("Bread") && root.html().contains("Milk")
}
```
