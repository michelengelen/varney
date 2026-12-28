<script setup vapor>
import { shallowRef } from 'vue'
import { api } from './vue-api.js'
import { build } from './data.js'
const rows = shallowRef([]), sel = shallowRef(0)
const mk = n => build(n).map(r => ({ id: r.id, label: shallowRef(r.label) }))
Object.assign(api, {
  run(n) { rows.value = mk(n); sel.value = 0 }, add(n) { rows.value = [...rows.value, ...mk(n)] },
  update() { const d = rows.value; for (let i = 0; i < d.length; i += 10) d[i].label.value += ' !!!' },
  swap() { const d = [...rows.value]; [d[1], d[998]] = [d[998], d[1]]; rows.value = d }, clear() { rows.value = [] },
})
const drop = id => { rows.value = rows.value.filter(r => r.id !== id) }
</script>
<template><table class="table"><tbody><tr v-for="row of rows" :key="row.id" :class="sel === row.id ? 'danger' : ''"><td class="col-md-1">{{ row.id }}</td><td class="col-md-4"><a @click="sel = row.id">{{ row.label.value }}</a></td><td class="col-md-1"><a @click="drop(row.id)"><span class="glyphicon glyphicon-remove" aria-hidden="true"></span></a></td><td class="col-md-6"></td></tr></tbody></table></template>
