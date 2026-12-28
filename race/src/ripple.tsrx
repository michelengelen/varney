import { track, flushSync, mount } from 'ripple';
import { build } from './data.js';

let api: any;

function App() @{
	const mk = (n: number) => build(n).map((r: any) => ({ id: r.id, label: track(r.label) }));
	const rows = track([] as any[]);
	const sel = track(0);
	api = {
		run(n: number) { rows.value = mk(n); sel.value = 0; },
		add(n: number) { rows.value = [...rows.value, ...mk(n)]; },
		update() { const d = rows.value; for (let i = 0; i < d.length; i += 10) d[i].label.value += ' !!!'; },
		swap() { const d = [...rows.value]; const x = d[1]; d[1] = d[998]; d[998] = x; rows.value = d; },
		clear() { rows.value = []; },
	};
	<table class="table"><tbody>
		@for (const row of rows.value; key row.id) {
			<tr class={sel.value === row.id ? 'danger' : ''}>
				<td class="col-md-1">{row.id}</td>
				<td class="col-md-4"><a onClick={() => { sel.value = row.id; }}>{row.label.value}</a></td>
				<td class="col-md-1"><a onClick={() => { rows.value = rows.value.filter((x: any) => x !== row); }}><span class="glyphicon glyphicon-remove" aria-hidden="true" /></a></td>
				<td class="col-md-6" />
			</tr>
		}
	</tbody></table>
}

export function start(host: any) {
	mount(App, { target: host });
	flushSync();
	const out: any = { flush: () => flushSync() };
	for (const k in api) out[k] = (n: number) => { api[k](n); flushSync(); };
	return out;
}
