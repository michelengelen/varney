// Builds apps for production: node pack.mjs [--small] demo table
//
// Blood's checks (list bounds, overflow, assertions) each carry code that notes where they failed.
// That is worth having while you work on an app, and a third of the download. Here the checks stay
// and only the notes go: a failed check still stops the app, without saying where.
// `--small` takes about a fifth off the download again and makes Blood's part about 40% slower.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import binaryen from 'binaryen'

const args = process.argv.slice(2), small = args.includes('--small')
const NOTES = /^(__blood_trap_\w+|__blood_rt_trap|\.L__blood_wasm_record_trap\w*)$/
// What current browsers have. With everything allowed, binaryen uses features they do not.
const F = binaryen.Features
const FEATURES = F.BulkMemory | F.MutableGlobals | F.NontrappingFPToInt | F.SignExt | F.Multivalue | F.ReferenceTypes | F.SIMD128 | (F.BulkMemoryOpt ?? 0)

mkdirSync('dist', { recursive: true })
for (const app of args.filter(a => !a.startsWith('-'))) {
  const file = `dist/${app}.wasm`
  execFileSync('blood', ['build', app, '--release', '--lto', 'full', ...(small ? ['--opt', 'z'] : []), '--symbols', '--cdylib', '--target', 'wasm32-unknown-unknown', '-o', file], { stdio: ['ignore', 'ignore', 'inherit'] })
  const before = readFileSync(file), module = binaryen.readBinary(before)
  module.setFeatures(FEATURES)
  for (let k = 0; k < module.getNumFunctions(); k++) {
    const f = module.getFunctionByIndex(k)
    if (NOTES.test(binaryen.getFunctionInfo(f).name)) binaryen.Function.setBody(f, module.unreachable())
  }
  binaryen.setOptimizeLevel(3)
  binaryen.setShrinkLevel(0)
  binaryen.setDebugInfo(false)
  let bytes = before
  for (let last = Infinity; bytes.length < last;) { last = bytes.length; module.optimize(); bytes = module.emitBinary() }
  module.runPasses(['strip-debug', 'strip-producers', 'strip-target-features'])
  bytes = module.emitBinary()
  if (!WebAssembly.validate(bytes)) throw new Error(`${app}: the packed file is not valid`)
  writeFileSync(file, bytes)
  const kb = b => (b.length / 1000).toFixed(1) + ' KB'
  console.log(`${file}: ${kb(bytes)}, ${kb(gzipSync(bytes, { level: 9 }))} with gzip, ${kb(brotliCompressSync(bytes))} with brotli`)
}
