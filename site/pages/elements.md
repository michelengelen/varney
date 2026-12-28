# Elements

Elements are functions on `ui`. Some hold text, others take a block with what goes inside.

```blood draw
ui.section(class: "card", id: "intro") { mut ui =>
    ui.h2("Hello")
    ui.p("This is a paragraph.")
    ui.a("Read more", href: "/more") { _ => }
}
```

| Function | What it makes |
|---|---|
| `h1`, `h2`, `p`, `span` | Elements that hold text |
| `div`, `section`, `ul`, `li`, `tr`, `td` | Elements that hold others |
| `a`, `button` | A link or a button, with its click handler |
| `input`, `checkbox` | A field, with a handler for what was entered |
| `text` | Text without an element around it |
| `leaf(tag, text)` | Any other element that holds text |
| `el(tag) { mut ui => .. }` | Any other element that holds others |

```blood draw
ui.el("article") { mut ui =>
    ui.leaf("h3", "Any tag works")
    ui.text("Text on its own.")
}
```

## Attributes

Attributes are typed, so a typo is an error when you build. Every element takes `key`, `class`, `id` and `style`. Some take more:

| Element | Also takes |
|---|---|
| `a` | `href`, `title`, `label` |
| `button` | `title`, `label`, `kind`, `disabled` |
| `input`, `checkbox` | `label`, `placeholder`, `kind`, `value`, `checked`, `disabled` |

Two names differ from HTML: `label` is `aria-label`, and `kind` is `type`.

Set anything else with `attr`, before the element's children:

```blood draw
ui.el("nav") { mut ui =>
    ui.attr("aria-label", "Main")
    ui.a("Home", href: "/") { _ => }
}
```

## Events

Buttons, links and fields take their handler as the block. For everything else there is `on_click`, `on_input`, `on_submit`, and `on` for any event by name:

```blood draw
let last = ui.use_state("nothing")

ui.div() { mut ui =>
    ui.attr("tabindex", "0")
    ui.on("keydown") { mut ui, e =>
        if e.key == "Escape" { ui.stop_propagation() }
        last.set(mut ui, e.key.clone())
    }
    ui.p("You pressed ${last.value}")
}
```

An event has `value`, `key`, `checked`, `shift`, `ctrl`, `alt`, `meta` and `top`, which is how far the element is scrolled. Use `ui.prevent_default()` and `ui.stop_propagation()` as you would in JavaScript.

> [!rule] **Handlers come before children.** The same goes for `attr`. Once an element has a child, neither can be added.

## Forms

Fields always show the value you give them, as controlled inputs do in React. `on_submit` keeps the browser from loading a new page.

```blood draw
let draft = ui.use_state("")
let empty = draft.value.trim().len() == 0

ui.el("form") { mut ui =>
    ui.on_submit { mut ui =>
        if empty { return }
        ui.send("save", draft.value)
        draft.set(mut ui, "")
    }
    let shown = draft.value.clone()
    ui.input(value: shown, label: "Name") { mut ui, text =>
        draft.set(mut ui, text.clone())
    }
    ui.button("Save", kind: "submit", disabled: empty) { _ => }
}
```
