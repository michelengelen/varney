# What is missing

Varney is an experiment, written for Blood 0.0.23, which is an early pre-alpha itself. Both will change. Here is what to know before you build on it.

## Compared with React

- There is no context, and there are no refs, portals, error boundaries or Suspense.
- There is no hydration. Mounting replaces what is in the container.
- Effects clean up only when the component leaves, not between runs.
- There is no `fetch` and there are no timers. Both go through [messages](effects.md#talk-to-your-page).

## In the browser

- An error in Blood stops the whole app, not one component.
- Every component type has to be listed in the export. If one is missing, the app stops.
- Each app that is mounted from a URL gets its own memory, and Chromium has room for about 120 of those on a page. To mount more, make one instance and share it:

```js
const file = fetch('app.wasm')
const { instance } = await WebAssembly.instantiateStreaming(file, {})

for (const box of document.querySelectorAll('.app')) {
  await mount(instance, box)
}
```

## Size

The table app from the benchmark is a 73 KB download, just under React's 77 KB. Ripple needs 11 KB for the same app. Most of that is Varney and Blood themselves: an app with nothing but two counters already takes about 60 KB.

Blood notes for each check where it failed, and that is a third of the file. For production, `pack.mjs` from the [repository](https://github.com/michelengelen/varney) keeps the checks and drops the notes. A failed check still stops the app, but the error no longer says where.

## In Blood itself

A plain function that calls itself inside a block is refused by Blood 0.0.23. Make it a component, or use `begin` and `end` instead of the block:

```blood
fn tree(mut ui: varney.Ui, depth: u32) {
    if ui.begin("li") {
        ui.text("Level $depth")
        if depth > 0 { tree(mut ui, depth - 1) }
        ui.end()
    }
}
```

> [!tip] **Found something else?** [Open an issue](https://github.com/michelengelen/varney/issues) and say what you tried.
