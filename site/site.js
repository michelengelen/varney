// Day and night, copying code, and search. The pages work without it.
document.querySelector('.flip')?.addEventListener('click', () => {
  const root = document.documentElement, now = root.classList.contains('night') ? 'day' : 'night'
  root.className = now
  try { localStorage.setItem('varney-theme', now) } catch { /* It just won't be remembered. */ }
})

for (const button of document.querySelectorAll('.copy')) {
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(button.parentElement.querySelector('code').textContent)
    button.textContent = 'Copied'
    setTimeout(() => { button.textContent = 'Copy' }, 1500)
  })
}

const input = document.querySelector('#find'), found = document.querySelector('.found')
if (input) {
  let entries
  const load = () => entries ??= fetch('search.json').then(answer => answer.json())
  const close = () => { found.hidden = true }
  input.addEventListener('focus', load, { once: true })
  input.addEventListener('input', async () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean), asked = input.value
    if (!words.length) return close()
    const all = await load()
    if (input.value !== asked) return
    // A match in the heading counts more than one in the text.
    const hits = all
      .map(entry => ({ entry, score: words.every(w => entry.find.includes(w)) ? words.filter(w => `${entry.page} ${entry.title}`.toLowerCase().includes(w)).length + 1 : 0 }))
      .filter(hit => hit.score).sort((a, b) => b.score - a.score).slice(0, 8)
    found.replaceChildren(...hits.map(({ entry }) => {
      const item = document.createElement('li'), link = document.createElement('a'), page = document.createElement('small')
      link.href = entry.href
      page.textContent = entry.page
      link.append(entry.title, page)
      item.append(link)
      return item
    }))
    if (!hits.length) {
      const item = document.createElement('li'), none = document.createElement('p')
      none.textContent = 'Nothing found. Try a shorter word.'
      item.append(none)
      found.append(item)
    }
    found.hidden = false
  })
  const box = input.closest('.search')
  box.addEventListener('submit', event => { event.preventDefault(); found.querySelector('a')?.click() })
  box.addEventListener('keydown', event => {
    const links = [...found.querySelectorAll('a')], at = links.indexOf(document.activeElement)
    if (event.key === 'Escape') { close(); input.focus() }
    if (event.key === 'ArrowDown' && links.length) { event.preventDefault(); links[Math.min(at + 1, links.length - 1)].focus() }
    if (event.key === 'ArrowUp' && at >= 0) { event.preventDefault(); (links[at - 1] ?? input).focus() }
  })
  box.addEventListener('focusout', event => { if (!box.contains(event.relatedTarget)) close() })
  found.addEventListener('click', close)
}
