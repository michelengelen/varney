let seed = 1, nextId = 1
const A = ['pretty','large','big','small','tall','short','long','handsome','plain','quaint','clean','elegant','easy','angry','crazy','helpful','mushy','odd','unsightly','adorable','important','inexpensive','cheap','expensive','fancy']
const C = ['red','yellow','blue','green','pink','brown','purple','brown','white','black','orange']
const N = ['table','chair','house','bbq','desk','car','pony','cookie','sandwich','burger','pizza','mouse','keyboard']
// Exactly what table/words.blood does, so every library shows the same rows.
export const build = n => { seed = nextId * 7919 + 1; const next = m => (seed = (seed * 48271) % 2147483647) % m; return Array.from({ length: n }, () => { const a = next(25), c = next(11), k = next(13); return { id: nextId++, label: `${A[a]} ${C[c]} ${N[k]}` } }) }
