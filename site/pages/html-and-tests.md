# HTML and tests

An app doesn't need a browser. On a server or in a test, `Root` runs it and gives you the page as HTML.

## Make HTML

```blood
@derive(bind.Pack) struct Hello { name: str }

impl varney.Component for Hello {
    fn name() -> str { "Hello" }
    fn draw(c: Hello, mut ui: varney.Ui) { ui.h1("Hello ${c.name}") }
}

fn page(name: str) -> str {
    let root = varney.Root.new(Hello { name: name.clone() })
    root.html()
}
```

Text and attributes are escaped, so a name like `<b>` stays a name.

This website is made that way. Varney draws each page once, while the site is built, and your browser gets plain HTML.

> [!rule] **There is no hydration.** When Varney mounts, it replaces what is in the container. Server HTML is good for a first look and for search engines, but the app starts over in the browser. That is why only the search, the buttons and the town on the home page are mounted here, and not whole pages.

## Test a component

`Root` can click and send messages too. This is how Varney tests itself:

```blood
@derive(bind.Pack) struct Counter {}

impl varney.Component for Counter {
    fn name() -> str { "Counter" }
    fn draw(_c: Counter, mut ui: varney.Ui) {
        let count = ui.use_state(0i64)
        ui.p("At ${count.value}")
        ui.button("Add one") { mut ui =>
            count.set(mut ui, count.value + 1)
        }
    }
}

test "a click counts" {
    let root = varney.Root.new(Counter {})
    assert root.click("Add one")
    assert root.html().contains("At 1")
}
```

`click` takes the text of the element, and tells you whether there was one with a handler. Run the tests with `blood test`.

| Method | What it does |
|---|---|
| `root.html()` | The page as HTML |
| `root.click(text)` | Clicks the element with that text |
| `root.fire(event, text, e)` | Sends it any event. `e` is a `varney.Event` |
| `root.message(name, payload)` | Sends a message, as your page would |
| `root.draws()` | How many times a component has run so far |
| `root.edits()` | How many changes to the page there were |

## Test that little happens

`draws` lets you check that a click only runs what it should:

```blood
test "one click runs one component" {
    let root = varney.Root.new(Counter {})
    let before = root.draws()
    let _ = root.click("Add one")
    assert root.draws() == before + 1
}
```

```blood hidden
test "names are escaped" { assert page("<b>").contains("&lt;b&gt;") && !page("<b>").contains("<b>") }
```
