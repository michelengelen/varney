import { mount, flushSync } from 'svelte'
import App from './App.svelte'
export function start(host) { const { api } = mount(App, { target: host }); flushSync(); const o = { flush: flushSync }; for (const k in api) o[k] = n => { api[k](n); flushSync() }; return o }
