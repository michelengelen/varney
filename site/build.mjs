// Builds the website into docs/: npm run site, or with an address: npm run site -- --url https://example.org
// Everything in docs/ is plain files with relative links, so any web server can serve it from anywhere.
//
// The pages are Varney components, see `html/`. This script reads the texts, has them drawn, and
// puts the head of the page around them, since Varney only draws what is in the body.
//
// A text can have a title, headings with ##, paragraphs, lists with -, tables, code, and the notes
// `> [!rule]` and `> [!tip]`. In them: **bold**, *italics*, `code` and links. Anything else stops the build.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { lexer } from 'marked'

const here = import.meta.dirname, root = join(here, '..'), out = join(root, 'docs')
const url = process.argv[process.argv.indexOf('--url') + 1 || Infinity]?.replace(/\/$/, '')
const read = file => readFileSync(join(root, file), 'utf8')
const PAGES = [
  ['quick-start', 'Quick start'], ['state', 'State and signals'], ['lists', 'Lists'], ['long-lists', 'Very long lists'],
  ['effects', 'Effects and messages'], ['elements', 'Elements'], ['html-and-tests', 'HTML and tests'], ['gaps', 'What is missing'],
]
const REPO = 'https://github.com/michelengelen/varney'

const escape = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const slug = text => text.toLowerCase().replace(/^\d+\.\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// Colors for code: `c` for comments, `s` strings, `k` keywords, `t` types.
const KEYWORDS = {
  blood: /^(pub|struct|impl|for|in|fn|let|mut|if|else|return|test|assert)$/,
  js: /^(import|from|const|let|await|async|if|for|of|new)$/,
}
KEYWORDS.html = KEYWORDS.js
const TYPES = /^(str|bool|[iu](8|16|32|64))$/
const piece = (kind, text, inside = [], href = '') => ({ kind, text, href, inside })
function color(code, lang) {
  if (!KEYWORDS[lang]) return [piece('', code)]
  const pieces = []
  for (const [all, comment, string, word] of code.matchAll(/(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'[^'\n]*'|`[^`]*`)|(@?[A-Za-z_]\w*)|[\s\S]/g)) {
    const kind = comment ? 'c' : string ? 's' : word && KEYWORDS[lang].test(word) ? 'k' : word && lang === 'blood' && (word[0] === '@' || TYPES.test(word)) ? 't' : ''
    if (!kind && pieces.at(-1)?.kind === '') pieces.at(-1).text += all
    else pieces.push(piece(kind, all))
  }
  return pieces
}

// The pages link to files of the repository, so that their links also work on GitHub. Here each one
// gets its address on the site.
const PLACES = { '../../varney/js/varney.js': 'varney.js' }
function address(href) {
  if (/^(https?:|#)/.test(href)) return href
  const [file, id] = href.split('#'), name = file.replace(/\.md$/, '')
  const to = PLACES[file] ?? (name !== file && PAGES.some(([page]) => page === name) ? `${name}.html` : null)
  if (!to) throw new Error(`A page links to ${href}. Link to another page as name.md, or add the file to PLACES.`)
  return id ? `${to}#${id}` : to
}

// Markdown to the blocks that `html/docs.blood` draws. Only what the pages use, and anything else is an error.
const unknown = token => { throw new Error(`The site can't show this yet: ${token.type} in "${token.raw.trim()}". See the top of site/build.mjs for what it can.`) }
const block = (kind, text = [], rows = [], id = '') => ({ kind, id, text, rows })
const inline = tokens => tokens.flatMap(token => {
  switch (token.type) {
    case 'text':
      if (token.tokens) return inline(token.tokens)
      // Would be shown as it is written.
      if (/&(#\d+|#x[\da-f]+|[a-z]\w*);/i.test(token.text)) unknown(token)
      return piece('', token.text)
    case 'escape': return piece('', token.text)
    case 'codespan': return piece('code', token.text)
    case 'strong': case 'em': return piece(token.type, '', inline(token.tokens))
    case 'link': return piece('link', '', inline(token.tokens), address(token.href))
    default: return unknown(token)
  }
})
function blocks(source) {
  return lexer(source).flatMap(token => {
    switch (token.type) {
      case 'space': return []
      case 'paragraph': return block('p', inline(token.tokens))
      case 'heading': {
        if (token.depth > 2) unknown(token)
        const text = inline(token.tokens)
        return block(`h${token.depth}`, text, [], token.depth === 2 ? slug(said(text)) : '')
      }
      case 'list':
        if (token.ordered || token.items.some(item => item.task || item.loose)) unknown(token)
        return block('ul', [], token.items.map(item => [inline(item.tokens)]))
      case 'table': return block('table', [], [token.header, ...token.rows].map(row => row.map(cell => inline(cell.tokens))))
      case 'code': {
        const [lang, kind] = (token.lang ?? '').split(' ')
        return kind === 'hidden' ? [] : block('code', color(token.text.replace(/^<!-- given: .* -->\n/gm, '').trimEnd(), lang))
      }
      case 'blockquote': {
        const [only, more] = token.tokens
        if (more || only.type !== 'paragraph') unknown(token)
        const [start, ...others] = inline(only.tokens)
        const [, kind, text] = start.text.match(/^\[!(rule|tip)\]\s*([\s\S]*)$/) ?? unknown(token)
        return block(kind, [...text ? [piece('', text)] : [], ...others])
      }
      default: return unknown(token)
    }
  })
}
const said = pieces => pieces.map(p => p.text + said(p.inside)).join('')
const plain = ({ text, rows }) => [text, ...rows.flat()].map(said).join(' ')

// The parts are built before this runs. An old one would quietly bring back an old site. Blood leaves
// a file alone that would stay the same, so `npm run site` gives it a new date itself.
const changed = Math.max(...['varney', 'site/parts', 'site/live', 'site/html'].flatMap(folder => readdirSync(join(root, folder)).filter(f => f.endsWith('.blood')).map(f => statSync(join(root, folder, f)).mtimeMs)))
for (const app of ['live', 'html']) {
  const file = join(root, `dist/${app}.wasm`)
  if (!existsSync(file) || statSync(file).mtimeMs < changed) throw new Error(`dist/${app}.wasm is missing or older than its source: npm run site`)
}

// The drawings. `html.wasm` has an export for each kind of page.
const { exports: html } = (await WebAssembly.instantiate(readFileSync(join(root, 'dist/html.wasm')), {})).instance
html.__wasm_call_ctors?.()
let room = 1 << 20, at = Number(html.blood_alloc(room, 16))
function draw(kind, data) {
  const json = new TextEncoder().encode(JSON.stringify(data))
  for (;;) {
    let size = 0
    if (json.length <= room) {
      new Uint8Array(html.memory.buffer).set(json, at)
      size = Number(html[kind](BigInt(json.length), at, room))
      if (!size) throw new Error(`The data for a ${kind} page does not fit the type in site/html`)
      if (size <= room) return new TextDecoder().decode(new Uint8Array(html.memory.buffer, at, size))
    }
    html.blood_free(at, room)
    room = Math.max(size, json.length, room * 2)
    at = Number(html.blood_alloc(room, 16))
  }
}

// With `live`, the page has parts that do something.
const page = ({ file, title, about, body, head = '', live = true }) => `<!doctype html>
<html lang="en" class="night">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(about)}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(about)}">
${url ? `<link rel="canonical" href="${url}/${file === 'index.html' ? '' : file}">\n` : ''}${head}<script>
var t; try { t = localStorage.getItem('varney-theme') } catch (e) {}
document.documentElement.className = t === 'day' || t === 'night' ? t : matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day'
</script>
<link rel="icon" href="art/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="style.css">
${live ? '<link rel="preload" href="live.wasm" as="fetch" type="application/wasm" crossorigin>\n<link rel="modulepreload" href="varney.js">\n<script src="site.js" type="module"></script>\n' : ''}</head>
<body>
${body}
</body>
</html>
`

// Everything is made before docs/ is touched, so that a mistake in a text leaves the old site as it is.
const files = new Map([['.nojekyll', '']]), write = (file, text) => files.set(file, text)

// Home. The components and the numbers come from where they are really used.
const source = name => color(read('site/parts/town.blood').match(new RegExp(`@derive\\(bind\\.Pack\\)\\s+pub struct ${name} [\\s\\S]*?\\nimpl varney\\.Component for ${name} [\\s\\S]*?\\n}\\n`))[0].trimEnd(), 'blood')
const cells = line => line.split('|').slice(2, -1).map(cell => cell.trim())
const table = read('README.md').split('\n'), names = cells(table.find(line => line.startsWith('| | Plain JS')))
const times = cells(table.find(line => line.startsWith('| **Average, against plain JS**'))).map(parseFloat), most = Math.max(...times)
const race = names.map((name, i) => ({ name: name.replace(/ [\d.]+$/, ''), time: times[i].toFixed(2), share: (times[i] / most).toFixed(4) })).filter(({ name }) => name !== 'Tuned JS')
write('index.html', page({
  file: 'index.html', title: 'Varney, a UI library for Blood',
  about: 'Write components for the Blood language the way you would in React. Only the ones whose data changed run again.',
  body: draw('home', { repo: REPO, town: source('Town'), window: source('Window'), race }),
}))

// Docs.
const search = []
const pages = PAGES.map(([name, text]) => ({ text, href: `${name}.html` }))
PAGES.forEach(([name, title], i) => {
  const file = `${name}.html`, toc = []
  let all
  try { all = blocks(read(`site/pages/${name}.md`)) } catch (error) { throw new Error(`site/pages/${name}.md: ${error.message}`) }
  if (all[0].kind !== 'h1' || all[1].kind !== 'p') throw new Error(`${name}.md has to start with its title and a paragraph`)
  // One entry for the start of the page and one for each heading, with everything up to the next.
  let entry
  for (const b of all) {
    if (b.id) {
      if (toc.some(({ href }) => href === `#${b.id}`)) throw new Error(`${name}.md has two headings that become #${b.id}`)
      toc.push({ text: plain(b).replace(/^\d+\.\s*/, ''), href: `#${b.id}` })
    }
    if (b.id || !entry) search.push(entry = b.id ? [title, toc.at(-1).text, `${file}#${b.id}`, title] : [title, title, file, title])
    entry[3] += ` ${plain(b)}`
  }
  write(file, page({
    file, title: `${title} | Varney`, about: plain(all[1]),
    body: draw('docs', { at: i, pages, repo: REPO, source: `${REPO}/blob/main/site/pages/${name}.md`, blocks: all, toc }),
  }))
})
// Read by `parts/search.blood`: a line for each entry, with tabs between its texts.
write('search.txt', search.map(([title, heading, href, find]) => [title, heading, href, find.toLowerCase()].map(text => text.replace(/\s+/g, ' ').trim()).join('\t')).join('\n') + '\n')

// A host shows this page for any address, however deep, so it needs to know where the site starts.
write('404.html', page({
  file: '404.html', title: 'Page not found | Varney', about: 'This page moved or never existed.', live: false,
  head: `<meta name="robots" content="noindex">\n<script>document.write('<base href="' + (location.hostname.endsWith('.github.io') ? '/' + location.pathname.split('/')[1] + '/' : '/') + '">')</script>\n`,
  body: draw('lost', {}),
}))
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const [from, to] of [['art', 'art'], ['site/scene', 'scene'], ['site/fonts', 'fonts'], ['site/style.css', 'style.css'], ['site/site.js', 'site.js'], ['varney/js/varney.js', 'varney.js'], ['dist/live.wasm', 'live.wasm']]) cpSync(join(root, from), join(out, to), { recursive: true })
for (const [file, text] of files) writeFileSync(join(out, file), text)
console.log(`built ${PAGES.length + 2} pages into docs/`)
