<script>
  import { build } from './data.js'
  let rows = $state.raw([]), sel = $state(0)
  class R { id; label = $state(''); constructor(r) { this.id = r.id; this.label = r.label } }
  const mk = n => build(n).map(r => new R(r))
  export const api = {
    run(n) { rows = mk(n); sel = 0 }, add(n) { rows = [...rows, ...mk(n)] }, update() { for (let i = 0; i < rows.length; i += 10) rows[i].label += ' !!!' },
    swap() { const d = [...rows]; [d[1], d[998]] = [d[998], d[1]]; rows = d }, clear() { rows = [] } }
</script>
<table class="table"><tbody>{#each rows as row (row.id)}<tr class={sel === row.id ? 'danger' : ''}><td class="col-md-1">{row.id}</td><td class="col-md-4"><a onclick={() => sel = row.id}>{row.label}</a></td><td class="col-md-1"><a onclick={() => rows = rows.filter(x => x !== row)}><span class="glyphicon glyphicon-remove" aria-hidden="true"></span></a></td><td class="col-md-6"></td></tr>{/each}</tbody></table>
