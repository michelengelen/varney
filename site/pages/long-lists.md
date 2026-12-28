# Very long lists

A hundred thousand rows don't have to be on the page at once. A window keeps only the ones you can see, plus a few above and below.

```blood
@derive(bind.Pack) struct Log { line: str }

@derive(bind.Pack) struct Logs {}

impl varney.Component for Logs {
    fn name() -> str { "Logs" }
    fn draw(_c: Logs, mut ui: varney.Ui) {
        let logs = ui.use_list<Log>([])
        let win = ui.use_window(logs, row: 32, height: 480)

        ui.window(win, class: "logs") { log => LogRow { log } }
    }
}

@derive(bind.Pack) struct LogRow { log: varney.Item<Log> }

impl varney.Component for LogRow {
    fn name() -> str { "LogRow" }
    fn draw(c: LogRow, mut ui: varney.Ui) {
        let log = c.log.get(mut ui)
        ui.div(class: "log") { mut ui => ui.text(log.line) }
    }
}
```

`use_window` is a hook, so it goes at the top with the others. `row` is the height of one row and `height` the height of the scrolling box, both in CSS pixels. The box is 480 pixels high here and shows 15 rows at a time.

## Make the heights match

Every row needs the same height, and your CSS has to agree with `row`:

```css
.log {
  height: 32px;
  overflow: hidden;
  white-space: nowrap;
}
```

> [!rule] **Keep what matters in the list.** A row leaves the page when it scrolls out of sight, and state it keeps itself goes with it. What should last belongs in the item.

## Scroll faster

Varney keeps 8 spare rows above and below. With more of them, fast scrolling draws less often, but there is more on the page:

```blood draw
<!-- given: let logs = ui.use_list<Log>([]) -->
let win = ui.use_window(logs, row: 32, height: 480, spare: 20)
```

## Show a part yourself

`each_in` shows some of a list, from a place on. When the part moves, rows that are in both the old and the new one stay as they are. That makes it a good fit for pages of results:

```blood draw
<!-- given: let logs = ui.use_list<Log>([]) -->
let page = ui.use_state(0u32)

ui.div() { mut ui =>
    ui.each_in(logs, page.value * 20, 20) { log => LogRow { log } }
}
ui.button("Next") { mut ui => page.set(mut ui, page.value + 1) }
```
