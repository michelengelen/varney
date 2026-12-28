# @varney/browser

The browser half of [Varney](https://github.com/michelengelen/varney), a UI library for the [Blood](https://github.com/anomalyco/blood) programming language. You write components in Blood the way you would in React, and only the ones whose data changed run again.

This package mounts an app that was built with Varney and compiled to WebAssembly:

```js
import { mount } from '@varney/browser'

await mount('app.wasm', document.querySelector('#app'))
```

It does nothing without such an app. The [main readme](https://github.com/michelengelen/varney#readme) shows how to write one. Early and experimental.
