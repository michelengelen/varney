import { createVaporApp, nextTick } from 'vue'
import Table from './VaporTable.vue'
import { api } from './vue-api.js'
export function start(host) { createVaporApp(Table).mount(host); return { ...api, later: nextTick } }
