// Builds the website into docs/: node pack.mjs counters && node site/build.mjs [--url https://example.org]
// Everything in docs/ is plain files with relative links, so any web server can serve it from anywhere.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Marked } from 'marked'

const here = import.meta.dirname, root = join(here, '..'), out = join(root, 'docs')
const url = process.argv[process.argv.indexOf('--url') + 1 || Infinity]?.replace(/\/$/, '')
const read = file => readFileSync(join(root, file), 'utf8')
const PAGES = [
  ['quick-start', 'Quick start'], ['state', 'State and signals'], ['lists', 'Lists'], ['long-lists', 'Very long lists'],
  ['effects', 'Effects and messages'], ['elements', 'Elements'], ['html-and-tests', 'HTML and tests'], ['gaps', 'What is missing'],
]
const REPO = 'https://github.com/michelengelen/varney'

const escape = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const plain = html => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
const slug = text => plain(text).toLowerCase().replace(/^\d+\.\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// Colors for code: comments, strings, keywords, types.
const KEYWORDS = {
  blood: /^(pub|struct|impl|for|in|fn|let|mut|if|else|return|test|assert)$/,
  js: /^(import|from|const|let|await|async|if|for|of|new)$/,
}
KEYWORDS.html = KEYWORDS.js
const TYPES = /^(str|bool|[iu](8|16|32|64))$/
function color(code, lang) {
  if (!KEYWORDS[lang]) return escape(code)
  return code.replace(/(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'[^'\n]*'|`[^`]*`)|(@?[A-Za-z_]\w*)|([\s\S])/g, (all, comment, string, word) => {
    const kind = comment ? 'c' : string ? 's' : word && KEYWORDS[lang].test(word) ? 'k' : word && lang === 'blood' && (word[0] === '@' || TYPES.test(word)) ? 't' : null
    return kind ? `<span class="${kind}">${escape(all)}</span>` : escape(all)
  })
}
const block = (code, lang, copy = true) =>
  `<div class="code"><pre tabindex="0"><code>${color(code.replace(/^<!-- given: .* -->\n/gm, '').trimEnd(), lang)}</code></pre>${copy ? '<button class="copy" type="button">Copy</button>' : ''}</div>\n`

const NOTES = { rule: ['scorched', 84, 93], tip: ['bat', 96, 54] }
function render(source) {
  const toc = []
  const marked = new Marked({
    renderer: {
      code({ text, lang = '' }) {
        const [name, kind] = lang.split(' ')
        return kind === 'hidden' ? '' : block(text, name)
      },
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens)
        if (depth !== 2) return `<h${depth}>${html}</h${depth}>\n`
        const id = slug(html)
        toc.push({ id, title: plain(html).replace(/^\d+\.\s*/, '') })
        return `<h2 id="${id}">${html}</h2>\n`
      },
      blockquote({ tokens }) {
        const html = this.parser.parse(tokens), [, kind, rest] = html.match(/^<p>\[!(\w+)\]\s*([\s\S]*)<\/p>\s*$/)
        const [art, w, h] = NOTES[kind]
        return `<div class="note"><img src="art/${art}.svg" alt="" width="${w}" height="${h}"><p>${rest}</p></div>\n`
      },
    },
  })
  return { html: marked.parse(source).replaceAll('<table>', '<div class="wide" tabindex="0"><table>').replaceAll('</table>', '</table></div>').replaceAll('<th>', '<th scope="col">'), toc }
}

const FLIP = '<button class="flip" type="button"><span class="away">Switch to </span><span class="in-night">Day</span><span class="in-day">Night</span></button>'
const page = ({ file, title, about, body, head = '' }) => `<!doctype html>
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
<script src="site.js" defer></script>
</head>
<body>
${body}
</body>
</html>
`

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const write = (file, text) => writeFileSync(join(out, file), text)
for (const [from, to] of [['art', 'art'], ['site/scene', 'scene'], ['site/fonts', 'fonts'], ['site/style.css', 'style.css'], ['site/site.js', 'site.js'], ['varney/js/varney.js', 'varney.js']]) cpSync(join(root, from), join(out, to), { recursive: true })
if (!existsSync(join(root, 'dist/counters.wasm'))) throw new Error('Build the counters first: node pack.mjs counters')
cpSync(join(root, 'dist/counters.wasm'), join(out, 'counters.wasm'))
write('.nojekyll', '')

// Home. The component and the numbers come from where they are really used.
const counter = read('site/counters/counters.blood').match(/@derive\(bind\.Pack\) pub struct Counter[\s\S]*?\n}\n\n(?=@derive)/)[0]
const cells = line => line.split('|').slice(2, -1).map(cell => cell.trim())
const table = read('README.md').split('\n'), names = cells(table.find(line => line.startsWith('| | Plain JS')))
const times = cells(table.find(line => line.startsWith('| **Average, against plain JS**'))).map(parseFloat), most = Math.max(...times)
const race = names.map((name, i) => [name.replace(/ [\d.]+$/, ''), times[i]]).filter(([name]) => name !== 'Tuned JS')
  .map(([name, time]) => `<li${name === 'Varney' ? ' class="us"' : ''}><span>${name}</span><i style="--of:${(time / most).toFixed(4)}"></i>${time.toFixed(2)}</li>`).join('\n')
write('index.html', page({
  file: 'index.html', title: 'Varney, a UI library for Blood',
  about: 'Write components for the Blood language the way you would in React. Only the ones whose data changed run again.',
  body: read('site/home.html').replace('{{flip}}', FLIP).replace('{{counter}}', () => block(counter, 'blood', false)).replace('{{race}}', race).trimEnd(),
}))

// Docs.
const search = []
PAGES.forEach(([name, title], i) => {
  const { html, toc } = render(read(`site/pages/${name}.md`)), file = `${name}.html`
  const about = plain(html.match(/<\/h1>\s*<p>([\s\S]*?)<\/p>/)[1])
  const parts = html.split(/(?=<h2 id=)/)
  parts.forEach((part, k) => search.push({ page: title, title: k ? toc[k - 1].title : title, href: k ? `${file}#${toc[k - 1].id}` : file, find: `${title} ${plain(part)}`.toLowerCase().replace(/copy(?=\n|$)/g, '').replace(/\s+/g, ' ') }))
  const links = PAGES.map(([n, t]) => `<a href="${n}.html"${n === name ? ' aria-current="page"' : ''}>${t}</a>`).join('\n') + `\n<a href="${REPO}">GitHub</a>`
  const before = PAGES[i - 1], after = PAGES[i + 1]
  const end = i === 0
    ? '<div class="done"><img src="art/sip.svg" alt="Varney sipping from a juice box" width="135" height="140"><div><p><strong>Both counters count? Nice.</strong><a href="state.html">Next, get to know state and signals</a>, or go straight to <a href="lists.html">lists</a>.</p></div></div>'
    : `<nav class="around" aria-label="Next pages">${before ? `<a href="${before[0]}.html">Back: ${before[1]}</a>` : ''}${after ? `<a href="${after[0]}.html">Next: ${after[1]}</a>` : ''}</nav>`
  write(file, page({
    file, title: `${title} | Varney`, about,
    body: `<a class="away skip" href="#main">Skip to the text</a>
<header class="docs-top"><div>
<a class="home" href="index.html" aria-label="Varney home"><img src="art/icon.svg" alt="" width="48" height="48"><img class="wordmark in-night" src="art/wordmark-light.svg" alt=""><img class="wordmark in-day" src="art/wordmark-dark.svg" alt=""></a>
<form class="search" role="search"><label class="away" for="find">Search the docs</label><input id="find" type="search" placeholder="Search the docs" autocomplete="off"><ul class="found" aria-label="Results" hidden></ul></form>
${FLIP}
</div></header>
<details class="menu"><summary>All pages</summary><nav class="pages" aria-label="All pages">
${links}
</nav></details>
<div class="docs">
<nav class="pages" aria-label="Docs">
${links}
</nav>
<main id="main">
<article class="text">
${html.trimEnd()}
</article>
${end}
<p class="source"><a href="${REPO}/blob/main/site/pages/${name}.md">Improve this page</a></p>
</main>
<nav class="toc" aria-label="On this page">
<p>On this page</p>
${toc.map(({ id, title }) => `<a href="#${id}">${escape(title)}</a>`).join('\n')}
<img class="in-day" src="art/shades.svg" alt=""><img class="in-night" src="art/idle.svg" alt="">
</nav>
</div>`,
  }))
})
write('search.json', JSON.stringify(search))

// A host shows this page for any address, however deep, so it needs to know where the site starts.
write('404.html', page({
  file: '404.html', title: 'Page not found | Varney', about: 'This page moved or never existed.',
  head: `<meta name="robots" content="noindex">\n<script>document.write('<base href="' + (location.hostname.endsWith('.github.io') ? '/' + location.pathname.split('/')[1] + '/' : '/') + '">')</script>\n`,
  body: `<main class="lost"><div>
<img src="art/asleep.svg" alt="Varney asleep, hanging upside down from the top of the page" width="248" height="240">
<div>
<h1>Nobody's up at this address</h1>
<p>The page moved or never existed. Check the link, or start again from the docs.</p>
<p class="hero-links"><a class="button" href="quick-start.html">Open the quick start</a><a class="plain" href="index.html">Go to the home page</a></p>
</div>
</div></main>`,
}))
console.log(`built ${PAGES.length + 2} pages into docs/`)
