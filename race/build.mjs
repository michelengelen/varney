// Builds the same table app for every library into dist/. Run `npm install --legacy-peer-deps` first,
// and pack the Varney one: node pack.mjs table
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
await mkdir('dist', { recursive: true })
import { build } from 'vite'
const one = async (name, file, plugins) => { try { await build({ configFile: false, logLevel: 'error', plugins, define: { 'process.env.NODE_ENV': '"production"' }, build: { outDir: 'dist', emptyOutDir: false, minify: true, target: 'esnext', lib: { entry: file, formats: ['es'], fileName: () => name + '.js' } } }); console.log('built', name) } catch (e) { console.log('FAILED', name, String(e.message).slice(0, 900)) } }
const only = process.argv[2], want = n => !only || only === n
if (want('vanilla')) await one('vanilla', 'src/vanilla.js', [])
if (want('react')) { const react = (await import('@vitejs/plugin-react')); await one('react', 'src/react.jsx', [react.default()]) }
if (want('solid')) await one('solid', 'src/solid.jsx', [(await import('vite-plugin-solid')).default()])
if (want('svelte')) await one('svelte', 'src/svelte.js', [(await import('@sveltejs/vite-plugin-svelte')).svelte()])
if (want('octane')) await one('octane', 'src/octane.tsx', [(await import('@octanejs/vite-plugin')).octane()])

if (want('tuned')) await one('tuned', 'src/tuned.js', [])
if (want('ripple')) await one('ripple', 'src/ripple.tsrx', [(await import('@ripple-ts/vite-plugin')).ripple({ ssr: false })])
if (want('ivi')) await one('ivi', 'src/ivi.js', [(await import('@ivi/vite-plugin')).ivi()])
if (want('vapor')) await one('vapor', 'src/vapor.js', [(await import('@vitejs/plugin-vue')).default()])
if (want('inferno')) { const { transformAsync } = await import('@babel/core'); await one('inferno', 'src/inferno.jsx', [{ name: 'inferno', enforce: 'pre', async transform(code, id) { if (!id.endsWith('inferno.jsx')) return; const r = await transformAsync(code, { plugins: [['babel-plugin-inferno', { imports: true }]], filename: id, configFile: false }); return { code: r.code, map: null } } }]) }

if (want('varney')) {
  await copyFile('../varney/js/varney.js', 'dist/varney-js.js')
  await copyFile('../dist/table.wasm', 'dist/varney.wasm')
  await writeFile('dist/varney.js', `import { mount } from './varney-js.js'
export async function start(host) {
  const app = await mount('/dist/varney.wasm', host), out = {}
  for (const k of ['run', 'add', 'update', 'swap', 'clear']) out[k] = n => app.send(k, String(n ?? ''))
  return out
}
`)
  console.log('copied varney')
}
