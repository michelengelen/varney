// Compiles every Blood example on the site and runs the tests among them: node site/check.mjs
//
// A code block marked `blood` is taken as it is, one marked `blood draw` goes into a component's
// `draw`. `blood hidden` is compiled but not shown, `blood skip` is shown but not compiled. Inside a
// block, `<!-- given: .. -->` adds a line that readers do not see.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const here = import.meta.dirname, work = mkdtempSync(join(tmpdir(), 'varney-site-'))
cpSync(join(here, '../varney'), join(work, 'varney'), { recursive: true })

const members = ['varney']
let blocks = 0
for (const file of readdirSync(join(here, 'pages')).sort()) {
  const name = 'page_' + file.replace(/\.md$/, '').replaceAll('-', '_')
  const parts = [`namespace ${name}`]
  let drawn = 0, exported = false
  for (const [, info, code] of readFileSync(join(here, 'pages', file), 'utf8').matchAll(/^```blood([^\n]*)\n([\s\S]*?)^```$/gm)) {
    const kind = info.trim()
    if (kind === 'skip') continue
    blocks++
    const full = code.replace(/^<!-- given: (.*) -->$/gm, '$1')
    exported ||= full.includes('@export("varney")')
    if (kind !== 'draw') { parts.push(full); continue }
    const type = `Drawn${++drawn}`
    parts.push(`@derive(bind.Pack) struct ${type} {}\nimpl varney.Component for ${type} {\n    fn name() -> str { "${type}" }\n    fn draw(_c: ${type}, mut ui: varney.Ui) {\n${full.replace(/^(?=.)/gm, '        ')}    }\n}\ntest "example ${drawn} draws" { let _ = varney.Root.new(${type} {}).html() }`)
  }
  mkdirSync(join(work, name))
  writeFileSync(join(work, name, 'page.blood'), parts.join('\n\n') + '\n')
  writeFileSync(join(work, name, 'package.blood'), `Package { name: "${name}", deps: [Dep { name: "varney", caps: [] }]${exported ? ', ffi: Ffi { symbols: ["varney"] }' : ''} }\n`)
  members.push(name)
}
writeFileSync(join(work, 'workspace.blood'), `Workspace { members: ${JSON.stringify(members)} }\n`)

try {
  execFileSync('blood', ['test', ...members.slice(1)], { cwd: work, stdio: 'inherit' })
} catch { console.error(`\nThe examples are in ${work}`); process.exit(1) }
console.log(`${blocks} examples on ${members.length - 1} pages compile and run`)
